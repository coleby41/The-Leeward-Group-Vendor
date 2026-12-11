/* Vendor Home (2026-12-08) — the overview of everything for this vendor.
   Welcome band with totals, action items from every invite, project and
   purchase order, project cards with billing progress, open invites,
   payments, company status and a way into the Help Center.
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

    const state = { invites: null, projects: null, profile: null, pos: null };
    const pick = { invites: r => r.invites, projects: r => r.projects, profile: r => r, pos: r => r.pos };

    const needsAnswer = inv => inv.open && (inv.status === "sent" || inv.status === "viewed");
    const isOpen = inv => inv.open && inv.status !== "awarded" && inv.status !== "not_selected" && inv.status !== "not_bidding";
    const inviteLink = inv => `invite.html?id=${encodeURIComponent(inv.id)}`;
    const projectLink = id => `project.html?id=${encodeURIComponent(id)}`;
    const poLink = (po, hash) => `po.html?id=${encodeURIComponent(po.id)}${hash || ""}`;
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    const posFor = projectId => (state.pos || []).filter(p => p.project_id === projectId);
    const hasTotals = () => Array.isArray(state.pos) && state.pos.every(p => "paid" in p);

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
        (state.invites || []).filter(needsAnswer).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).forEach(inv => {
            list.push(item(`${t("home.kindBid")} · ${inv.project_name}`, t("home.respondTo", { name: inv.package_name }),
                t("home.due", { when: VP.fmtDateTime(inv.due_at) }), t("home.openInvite"), inviteLink(inv)));
        });
        let w9Needed = false;
        (state.projects || []).forEach(p => {
            if (!p.locked) return;
            const d = VP.projectTodo(p);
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
        $("statProjects").textContent = state.projects ? String(state.projects.length) : "–";
        $("statInvites").textContent = state.invites ? String(state.invites.filter(isOpen).length) : "–";
        $("statPaid").textContent = hasTotals() ? money(state.pos.reduce((s, po) => s + po.paid_this_year, 0)) : "–";
    }

    function renderProjects() {
        if (!state.projects) return;
        // Same card as the Projects page and the staff portal (js/project-card.js).
        const list = [...state.projects].sort((a, b) => VP.projectOrder(a, posFor(a.id)) - VP.projectOrder(b, posFor(b.id))).slice(0, 4);
        $("projectsBody").innerHTML = list.length
            ? `<div class="vp-home-projs">${list.map(p => VP.projectCard(p, posFor(p.id))).join("")}</div>`
            : `<div class="vp-card"><p class="vp-card__text">${esc(t("home2.noProjects"))}</p></div>`;
    }

    function renderInvites() {
        if (!state.invites) return;
        const open = state.invites.filter(isOpen).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).slice(0, 5);
        $("invitesBody").innerHTML = open.length ? open.map(inv => {
            const days = VP.daysLeft(inv.due_at);
            const right = needsAnswer(inv)
                ? `<span class="vp-row__right ${days != null && days <= 3 ? "is-urgent" : "is-warn"}">${esc(VP.daysLeftText(inv.due_at))}</span>`
                : `<span class="vp-row__right">${esc(t("home2.bidding", { date: VP.fmtDay(inv.due_at, false) }))}</span>`;
            return `<a class="vp-row" href="${inviteLink(inv)}"><span><strong>${esc(inv.project_name)}</strong> · ${esc(inv.package_name)}</span>${right}</a>`;
        }).join("") : `<p class="vp-card__text">${esc(t("home2.noInvites"))}</p>`;
    }

    function renderPayments() {
        if (!state.pos) return;
        if (!hasTotals()) { $("paymentsBody").innerHTML = ""; return; } // older vendor-api
        const last = state.pos.filter(po => po.last_paid && po.last_paid.at)
            .map(po => ({ ...po.last_paid, project: po.project_name }))
            .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
        const waiting = state.pos.reduce((s, po) => s + po.waiting, 0);
        const held = state.pos.reduce((s, po) => s + po.retainage_held, 0);
        const lastSub = last ? t(last.check_number ? "home2.lastPaidCheck" : "home2.lastPaidNoCheck", { check: last.check_number, project: last.project, n: last.number }) : "";
        $("paymentsBody").innerHTML = `
            <div class="vp-stat-row"><span>${esc(t("home2.lastPaid"))}</span><strong>${last ? `${esc(money(last.amount))} · ${esc(VP.fmtDay(last.at, false))}` : esc(t("home2.noPayments"))}</strong>${lastSub ? `<small>${esc(lastSub)}</small>` : ""}</div>
            <div class="vp-stat-row"><span>${esc(t("home2.waiting"))}</span><strong>${esc(money(waiting))}</strong></div>
            <div class="vp-stat-row"><span>${esc(t("home2.retainage"))}</span><strong>${esc(money(held))}</strong></div>`;
    }

    function renderCompany() {
        const p = state.profile;
        if (!p) return;
        const c = p.company;
        const w9 = c.w9.on_file ? ["ok", t("docs.onFile")] : c.w9.exempt ? ["muted", t("docs.exempt")] : ["warn", t("docs.missing")];
        const today = new Date().toISOString().slice(0, 10);
        const coi = c.coi.exempt ? ["muted", t("docs.exempt")]
            : !c.coi.expires_on ? ["warn", t("home2.coiNone")]
            : c.coi.expires_on < today ? ["warn", t("docs.expired", { date: VP.fmtDay(c.coi.expires_on) })]
            : ["ok", t("home2.coiThrough", { date: VP.fmtDay(c.coi.expires_on) })];
        const team = (p.team || []).length;
        $("companyBody").innerHTML = `
            <div class="vp-kv"><span>${esc(t("docs.w9"))}</span><span class="is-${w9[0]}">${esc(w9[1])}</span></div>
            <div class="vp-kv"><span>${esc(t("home2.coi"))}</span><span class="is-${coi[0]}">${esc(coi[1])}</span></div>
            <div class="vp-kv"><span>${esc(t("home2.teamLogins"))}</span><span>${esc(team === 1 ? t("home2.person") : t("home2.people", { n: team }))}</span></div>`;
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
        renderInvites();
        renderPayments();
        renderCompany();
    }

    document.addEventListener("vp:lang", render);

    Object.entries(reqs).forEach(([k, r]) => { if (r.cached) state[k] = pick[k](r.cached); });
    if (state.invites) VP.refreshInviteBadge(state.invites);
    render();

    const results = await Promise.all(Object.values(reqs).map(r => r.fresh));
    Object.keys(reqs).forEach((k, i) => { if (results[i] && results[i].ok) state[k] = pick[k](results[i]); });
    if (!results[0].ok && !state.invites) $("invitesBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(results[0].error))}</p>`;
    if (!results[1].ok && !state.projects) $("projectsBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(results[1].error))}</p>`;
    if (!results[3].ok && !state.pos) $("paymentsBody").innerHTML = "";
    if (state.invites) VP.refreshInviteBadge(state.invites);
    render();
})();
