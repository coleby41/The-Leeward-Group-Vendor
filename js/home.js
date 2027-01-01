/* Vendor Home (2026-12-08) — the overview of everything for this vendor.
   Welcome band with totals, action items from every invite, project and
   purchase order, project cards with billing progress, notifications
   (2026-12-29), company status and a way into the Help Center.
   Data: vendor-api invites, projects, profile and pos, all asked for at
   once; each shows its remembered copy first and swaps in the fresh one. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    const reqs = { invites: VP.swr("invites"), projects: VP.swr("projects"), profile: VP.swr("profile"), pos: VP.swr("pos") };
    const data = await VP.requireMe();
    if (data.error) { $("projectsBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(data.error))}</p>`; return; }
    VP.renderShell("home");
    // Each role sees only its own cards (2026-12-29).
    const bids = VP.can("bidding"), company = VP.can("company");
    $("statInvitesBox").classList.toggle("hidden", !bids);
    $("companyCard").classList.toggle("hidden", !company);

    const state = { invites: bids ? null : [], projects: null, profile: null, pos: null };
    const pick = { invites: r => r.invites, projects: r => r, profile: r => r, pos: r => { state.due = r.due || []; return r.pos; } };

    const needsAnswer = inv => inv.open && (inv.status === "sent" || inv.status === "viewed");
    const isOpen = inv => inv.open && inv.status !== "awarded" && inv.status !== "not_selected" && inv.status !== "not_bidding";
    const inviteLink = inv => `invite.html?id=${encodeURIComponent(inv.id)}`;
    const projectLink = id => `project.html?id=${encodeURIComponent(id)}`;
    const poLink = (po, hash) => `po.html?id=${encodeURIComponent(po.id)}${hash || ""}`;
    const posFor = projectId => (state.pos || []).filter(p => p.project_id === projectId);

    /* ---------- action items ---------- */
    function item(kind, title, sub, btn, href) {
        return `<a class="vp-todo" href="${href}">
            <span class="vp-todo__text"><span class="vp-todo__kind">${esc(kind)}</span><strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</span>
            <span class="vp-todo__btn">${esc(btn)} ›</span>
        </a>`;
    }
    function actions() {
        const list = [];
        // Billing first: money waits on these.
        (state.pos || []).forEach(po => {
            const kind = `${t("home2.kindBilling")} · ${po.project_name}`;
            if (po.sent_back) {
                const sub = [po.sent_back.note ? `“${po.sent_back.note}”` : "", po.sent_back.at ? VP.fmtDay(po.sent_back.at, false) : ""].filter(Boolean).join(" · ");
                list.push(item(kind, t("home2.sentBack", { n: po.sent_back.number }), sub, t("home2.fixBtn"), poLink(po, "#bill")));
            } else if (po.status === "sov_sent") {
                list.push(item(kind, t("home2.sovReview"), po.po_number, t("home2.sovBtn"), poLink(po)));
            }
        });
        (state.due || []).forEach(d => list.push(item(`${t("home2.kindBilling")} · ${d.project_name}`, VP.dueText(d), d.note ? `“${d.note}”` : "", t(d.what === "vpo" ? "due.sign" : "due.open"), `draw.html?id=${encodeURIComponent(d.po_id)}`)));
        VP.inviteGroups((state.invites || []).filter(needsAnswer)).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).forEach(g => {
            const name = g.items.length === 1 ? g.items[0].package_name : t("inv.scopes", { n: g.items.length });
            list.push(item(`${t("home.kindBid")} · ${g.project_name}`, t("home.respondTo", { name }),
                t("home.due", { when: VP.fmtDateTime(g.due_at) }), t("home.openInvite"), inviteLink(g)));
        });
        let w9Needed = false;
        state.projects.projects.forEach(p => {
            if (!p.locked) return;
            const d = VP.myTodo(p);
            if (d.proposal) list.push(item(`${t("home.kindContract")} · ${p.name}`, t("home.proposalNeeded"), "", t("proposal.upload"), projectLink(p.id)));
            if (d.sign) list.push(item(`${t("home.kindContract")} · ${p.name}`, t("home.signContract"), "", t("home.signBtn"), projectLink(p.id)));
            if (d.coi) list.push(item(`${t("home.kindInsurance")} · ${p.name}`, t("home.coiNeeded"), "", t("project.coiUpload"), projectLink(p.id)));
            if (d.w9) w9Needed = true;
        });
        if (w9Needed) list.push(item(t("home.kindCompany"), t("home.w9Needed"), t("home.w9Body"), t("lock.w9Btn"), "profile.html"));
        return list;
    }

    /* ---------- pieces ---------- */
    function renderBand(count) {
        const first = String(data.user?.name || "").trim().split(/\s+/)[0] || "";
        $("homeTitle").textContent = first ? t("home.welcome", { name: first }) : t("home.welcomeNoName");
        $("homeSub").innerHTML = count == null ? "&nbsp;"
            : count === 0 ? esc(t("home.allClear"))
            : VP.tHtml(count === 1 ? "home.itemsOneHtml" : "home.itemsHtml", { n: count });
        $("statProjects").textContent = state.projects ? String(state.projects.projects.length) : "–";
        $("statInvites").textContent = state.invites ? String(VP.inviteGroups(state.invites.filter(isOpen)).length) : "–";
    }

    function renderProjects() {
        if (!state.projects) return;
        // Same card as the Projects page and the staff portal (js/project-card.js).
        const list = [...state.projects.projects].sort((a, b) => VP.projectOrder(a, posFor(a.id)) - VP.projectOrder(b, posFor(b.id))).slice(0, 4);
        $("projectsBody").innerHTML = list.length
            ? `<div class="vp-home-projs">${list.map(p => VP.projectCard(p, posFor(p.id), state.projects)).join("")}</div>`
            : `<div class="vp-card"><p class="vp-card__text">${esc(t("home2.noProjects"))}</p></div>`;
    }

    // Notifications (js/notifications.js): the newest 4, and See all.
    function renderNotes() {
        if (!state.invites || !state.projects) return;
        const list = VP.notifications(state);
        const unread = list.filter(n => n.unread).length;
        $("notesNew").textContent = unread ? t("note.unread", { n: unread }) : "";
        $("notesNew").classList.toggle("hidden", !unread);
        $("notesBody").innerHTML = list.length ? list.slice(0, 4).map(VP.noteRow).join("") : `<p class="vp-card__text">${esc(t("note.empty"))}</p>`;
    }

    // Company card (2026-12-29): Compliant / Not Compliant (js/coi-status.js), and why.
    function renderCompany() {
        const p = state.profile;
        if (!p || !state.projects || !company) return;
        const c = p.company;
        const s = VP.compliance(p, state.projects);
        const w9 = c.w9.on_file ? ["ok", t("docs.onFile")] : c.w9.exempt ? ["muted", t("docs.exempt")] : ["warn", t("docs.missing")];
        const team = p.team || [];
        const holder = team.find(m => m.role === "holder");
        const place = [c.street, [c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean);
        const tags = (c.tags || []).map(x => x.name);
        const trades = tags.slice(0, 3).join(", ") + (tags.length > 3 ? ` ${t("co.moreTrades", { n: tags.length - 3 })}` : "");
        const why = s.reasons.slice(0, 3).concat(s.reasons.length > 3 ? [t("co.whyMore", { n: s.reasons.length - 3 })] : []);
        const kv = (label, value, cls) => `<div class="vp-kv"><span>${esc(label)}</span><span class="${cls ? `is-${cls}` : ""}">${value}</span></div>`;
        $("companyBody").innerHTML = `
            <p class="vp-co-name"><strong>${esc(c.friendly_name || c.legal_name)}</strong>${c.friendly_name && c.friendly_name !== c.legal_name ? `<small>${esc(c.legal_name)}</small>` : ""}</p>
            ${kv(t("co.status"), `<span class="vp-tag vp-tag--${s.ok ? "ok" : "bad"}">${esc(t(s.ok ? "co.compliant" : "co.notCompliant"))}</span>`)}
            ${why.length ? `<p class="vp-co-why">${why.map(esc).join("<br>")}</p>` : ""}
            ${kv(t("docs.w9"), esc(w9[1]), w9[0])}
            ${place.length ? kv(t("co.address"), place.map(esc).join("<br>")) : ""}
            ${trades ? kv(t("co.trades"), esc(trades)) : ""}
            ${holder ? kv(t("co.holder"), esc(holder.name || holder.email)) : ""}
            ${kv(t("home2.teamLogins"), `<a href="team.html">${esc(team.length === 1 ? t("home2.person") : t("home2.people", { n: team.length }))}</a>`)}`;
    }

    function render() {
        const ready = state.invites && state.projects;
        const list = ready ? actions() : null;
        renderBand(list ? list.length : null);
        if (list) {
            $("actionCard").classList.toggle("hidden", list.length === 0);
            $("actionsBody").innerHTML = list.join("");
        }
        renderProjects();
        renderNotes();
        renderCompany();
    }

    document.addEventListener("vp:lang", render);

    Object.entries(reqs).forEach(([k, r]) => { if (r.cached) state[k] = pick[k](r.cached); });
    if (state.invites) VP.refreshInviteBadge(state.invites);
    render();
    // Everything remembered? Show it now. Otherwise the skeleton stays until all of it is in.
    if (state.invites && state.projects && (!company || state.profile) && (!VP.can("accounting") || state.pos)) VP.ready();

    const results = await Promise.all(Object.values(reqs).map(r => r.fresh));
    Object.keys(reqs).forEach((k, i) => { if (results[i] && results[i].ok) state[k] = pick[k](results[i]); });
    if (bids && !results[0].ok && !state.invites) $("notesBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(results[0].error))}</p>`;
    if (!results[1].ok && !state.projects) $("projectsBody").innerHTML = $("notesBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(results[1].error))}</p>`;
    if (company && !state.profile) $("companyBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(results[2].error))}</p>`;
    if (state.invites) VP.refreshInviteBadge(state.invites);
    render();
    VP.ready();
    if (data.setup_due && !VP.isPreview()) VP.openSetup();   // js/setup.js
})();
