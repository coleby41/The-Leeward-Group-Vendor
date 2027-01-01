/* My Dashboard (2026-12-17) — the person's own page, not tied to any company.
   Design canvas: "Vendor Portal — multiple companies" › Home as a dashboard.
   - vendor-api "dashboard" returns every company this login is on (each
     with its invites, projects and purchase orders) and the saved widget
     order. Pending companies come back with status "pending".
   - Every item names its company. Clicking one calls VP.openCompany(),
     which points the session at that company, then opens the page.
   - Widgets move only in Edit layout: drag and drop on a computer, up/down
     arrows on a phone. The order is saved per person (save_layout). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const phone = () => window.matchMedia("(max-width: 820px)").matches;

    const req = VP.swr("dashboard");
    const me = await VP.requireMe({ allowPending: true });
    if (me.error) { $("widgets").innerHTML = `<p class="auth-message error">${esc(VP.errText(me.error))}</p>`; return; }
    // One company only: no dashboard, straight to that company's Home (2026-12-17).
    if (me.company && !VP.hasManyCompanies()) { location.replace("home.html"); return; }
    VP.renderShell("dashboard");

    const WIDGETS = ["companies", "actions", "invites", "pay", "projects"];
    const state = { companies: null, order: null, defaults: WIDGETS.slice(), editing: false, dragId: null, saved: null };

    /* ---------- data helpers ---------- */
    const active = () => (state.companies || []).filter(c => c.status === "active");
    const needsAnswer = inv => inv.open && (inv.status === "sent" || inv.status === "viewed");
    const isOpen = inv => inv.open && !["awarded", "not_selected", "not_bidding"].includes(inv.status);
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    const hasTotals = c => Array.isArray(c.pos) && c.pos.every(p => "waiting" in p);

    // Same list as a company's Home page (js/home.js), for one company.
    function actionsFor(c) {
        const out = [];
        const add = (kind, title, sub, href) => out.push({ company: c, kind, title, sub, href });
        (c.pos || []).forEach(po => {
            if (po.sent_back) add(t("home2.kindBilling"), t("home2.sentBack", { n: po.sent_back.number }), po.project_name, `po.html?id=${encodeURIComponent(po.id)}#bill`);
            else if (po.status === "sov_sent") add(t("home2.kindBilling"), t("home2.sovReview"), po.project_name, `po.html?id=${encodeURIComponent(po.id)}`);
        });
        (c.due || []).forEach(d => add(t("home2.kindBilling"), VP.dueText(d), d.project_name, `draw.html?id=${encodeURIComponent(d.po_id)}`));
        (c.invites || []).filter(needsAnswer).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).forEach(inv => {
            add(t("home.kindBid"), t("home.respondTo", { name: inv.package_name }), `${inv.project_name} · ${t("home.due", { when: VP.fmtDay(inv.due_at, false) })}`, `invite.html?id=${encodeURIComponent(inv.id)}`);
        });
        let w9 = false;
        (c.projects || []).forEach(p => {
            if (!p.locked) return;
            const d = VP.myTodo(p, c.access);
            const href = `project.html?id=${encodeURIComponent(p.id)}`;
            if (d.proposal) add(t("home.kindContract"), t("home.proposalNeeded"), p.name, href);
            if (d.sign) add(t("home.kindContract"), t("home.signContract"), p.name, href);
            if (d.coi) add(t("home.kindInsurance"), t("home.coiNeeded"), p.name, href);
            if (d.w9) w9 = true;
        });
        if (w9) add(t("home.kindCompany"), t("home.w9Needed"), "", "profile.html");
        return out;
    }

    /* ---------- rows ---------- */
    // A row that opens a page inside one company.
    function row({ companyId, href, tag, title, sub, pill, pillKind, amount, disabled }) {
        return `<button type="button" class="vp-wrow" ${disabled ? "disabled" : `data-co="${esc(companyId)}" data-href="${esc(href)}"`}>
            <span class="vp-wrow__text">${tag ? `<span class="vp-wrow__tag">${esc(tag)}</span>` : ""}<strong>${esc(title)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
            ${pill ? `<span class="vp-pill vp-pill--${pillKind || "info"}">${esc(pill)}</span>` : ""}
            ${amount ? `<span class="vp-wrow__amt">${esc(amount)}</span>` : ""}
        </button>`;
    }
    const empty = key => `<p class="vp-widget__empty">${esc(t(key))}</p>`;
    const many = () => active().length > 1;
    const tagOf = c => (many() ? c.name : "");

    const BODY = {
        companies() {
            return (state.companies || []).map(c => {
                if (c.status !== "active") return row({ title: c.name || t("w.pending"), sub: t("w.pendingSub"), pill: t("w.pending"), pillKind: "muted", disabled: true });
                const n = actionsFor(c).length;
                const projects = (c.projects || []).length;
                const sub = c.role === "holder" ? (projects === 1 ? t("w.holderSubOne") : t("w.holderSub", { n: projects })) : VP.roleName(c.access);
                return row({ companyId: c.company_id, href: "home.html", title: c.name, sub,
                    pill: n ? (n === 1 ? t("w.oneToDo") : t("w.toDo", { n })) : t("w.nothing"), pillKind: n ? "warn" : "muted" });
            }).join("") || empty("w.noProjects");
        },
        actions() {
            const list = active().flatMap(actionsFor);
            return list.map(a => row({
                companyId: a.company.company_id, href: a.href, tag: [tagOf(a.company), a.kind].filter(Boolean).join(" · "),
                title: a.title, sub: a.sub, pill: "",
            })).join("") || empty("w.noActions");
        },
        invites() {
            const list = active().flatMap(c => (c.invites || []).filter(isOpen).map(inv => ({ c, inv })))
                .sort((a, b) => new Date(a.inv.due_at) - new Date(b.inv.due_at));
            return list.map(({ c, inv }) => {
                const days = VP.daysLeft(inv.due_at);
                return row({ companyId: c.company_id, href: `invite.html?id=${encodeURIComponent(inv.id)}`, tag: tagOf(c),
                    title: inv.project_name, sub: inv.package_name,
                    pill: needsAnswer(inv) ? VP.daysLeftText(inv.due_at) : `${t("w.bidding")} · ${VP.fmtDay(inv.due_at, false)}`,
                    pillKind: needsAnswer(inv) && days != null && days <= 5 ? "warn" : "info" });
            }).join("") || empty("w.noInvites");
        },
        pay() {
            const list = active().filter(hasTotals).map(c => {
                const waiting = c.pos.reduce((s, po) => s + (Number(po.waiting) || 0), 0);
                const count = c.pos.filter(po => Number(po.waiting) > 0).length;
                return { c, waiting, count };
            }).filter(x => x.waiting > 0);
            return list.map(({ c, waiting, count }) => row({ companyId: c.company_id, href: "projects.html", title: c.name,
                sub: count === 1 ? t("w.payCountOne") : t("w.payCount", { n: count }), amount: money(waiting) })).join("") || empty("w.noPay");
        },
        projects() {
            const list = active().flatMap(c => (c.projects || []).map(p => ({ c, p })));
            return list.map(({ c, p }) => {
                const waiting = VP.waitingOnLeeward(p);
                return row({ companyId: c.company_id, href: `project.html?id=${encodeURIComponent(p.id)}`, tag: tagOf(c), title: p.name, sub: p.location || "",
                    pill: !p.locked ? t("w.approved") : waiting ? t("w.waitingLeeward") : t("w.paperwork"),
                    pillKind: !p.locked ? "ok" : waiting ? "muted" : "warn" });
            }).join("") || empty("w.noProjects");
        },
    };

    /* ---------- render ---------- */
    function renderBand() {
        const first = String(me.user?.name || "").trim().split(/\s+/)[0] || "";
        $("dashDate").textContent = new Date().toLocaleDateString(VP.lang === "es" ? "es-US" : "en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });
        $("dashTitle").textContent = first ? t("dash.welcome", { name: first }) : t("dash.welcomeNoName");
        if (!state.companies) { $("dashSub").innerHTML = "&nbsp;"; return; }
        const n = active().flatMap(actionsFor).length;
        const key = n === 0 ? null : many() ? (n === 1 ? "dash.subOneHtml" : "dash.subHtml") : (n === 1 ? "dash.subOneCoHtml" : "dash.subCoHtml");
        $("dashSub").innerHTML = key ? VP.tHtml(key, { n }) : esc(t("dash.subNone"));
    }

    function renderNotices() {
        const list = (state.companies || []).filter(c => c.new && c.status === "active");
        $("notices").innerHTML = list.map(c => `
            <div class="vp-dash-notice" role="status">
                <p>${esc(t("dash.notice", { who: c.added_by_name, company: c.name }))}</p>
                <button type="button" class="auth-button" data-welcome="${esc(c.company_id)}" data-open="1">${esc(t("dash.noticeOpen", { company: c.name }))}</button>
                <button type="button" class="is-link" data-welcome="${esc(c.company_id)}">${esc(t("dash.dismiss"))}</button>
            </div>`).join("");
    }

    function renderWidgets() {
        const box = $("widgets");
        box.classList.toggle("is-editing", state.editing);
        if (!state.companies) return;
        const order = state.order || state.defaults;
        box.innerHTML = order.map((id, i) => `
            <section class="vp-widget" data-w="${id}" draggable="${state.editing && !phone() ? "true" : "false"}" aria-labelledby="w-${id}">
                <div class="vp-widget__head">
                    <svg class="vp-widget__grip" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"></circle><circle cx="15" cy="6" r="1.6"></circle><circle cx="9" cy="12" r="1.6"></circle><circle cx="15" cy="12" r="1.6"></circle><circle cx="9" cy="18" r="1.6"></circle><circle cx="15" cy="18" r="1.6"></circle></svg>
                    <h2 id="w-${id}">${esc(t(`w.${id}`))}</h2>
                    <span class="vp-widget__move">
                        <button type="button" data-move="-1" aria-label="${esc(t("dash.up"))}" ${i === 0 ? "disabled" : ""}>↑</button>
                        <button type="button" data-move="1" aria-label="${esc(t("dash.down"))}" ${i === order.length - 1 ? "disabled" : ""}>↓</button>
                    </span>
                    <button type="button" class="vp-widget__remove" data-remove>${esc(t("dash.remove"))}</button>
                </div>
                ${BODY[id]()}
            </section>`).join("");
        $("editBtn").textContent = t(state.editing ? "dash.done" : "dash.edit");
        $("dashHint").textContent = t(state.editing ? (phone() ? "dash.hintEditPhone" : "dash.hintEdit") : "dash.hint");
        $("resetBtn").classList.toggle("hidden", !state.editing);
    }

    function render() { renderBand(); renderNotices(); renderWidgets(); renderAddList(); }

    /* ---------- edit layout ---------- */
    async function save() {
        const order = state.order || state.defaults;
        if (VP.isPreview() || JSON.stringify(order) === JSON.stringify(state.saved)) return;
        const res = await VP.api("vendor-api", "save_layout", { widgets: order });
        if (res.ok) state.saved = res.widgets; else alert(t("dash.saveFailed"));
    }
    function setOrder(next) { state.order = next; renderWidgets(); renderAddList(); }
    function move(from, to) {
        const order = (state.order || state.defaults).slice();
        const a = order.indexOf(from), b = order.indexOf(to);
        if (a < 0 || b < 0 || a === b) return;
        order.splice(a, 1);
        order.splice(order.indexOf(to) + (a < b ? 1 : 0), 0, from);
        setOrder(order);
    }

    $("editBtn").addEventListener("click", () => {
        state.editing = !state.editing;
        renderWidgets();
        if (!state.editing) save();
    });
    $("resetBtn").addEventListener("click", () => setOrder(state.defaults.slice()));

    const box = $("widgets");
    box.addEventListener("click", async e => {
        const w = e.target.closest(".vp-widget");
        if (state.editing && w) {
            const id = w.dataset.w;
            if (e.target.closest("[data-remove]")) setOrder((state.order || state.defaults).filter(x => x !== id));
            const mv = e.target.closest("[data-move]");
            if (mv) {
                const order = (state.order || state.defaults).slice();
                const i = order.indexOf(id), j = i + Number(mv.dataset.move);
                if (j >= 0 && j < order.length) { [order[i], order[j]] = [order[j], order[i]]; setOrder(order); }
            }
            return;
        }
        const r = e.target.closest(".vp-wrow[data-co]");
        if (!r) return;
        r.disabled = true;
        const res = await VP.openCompany(r.dataset.co, r.dataset.href);
        if (!res.ok) { r.disabled = false; alert(t("dash.openFailed")); }
    });
    box.addEventListener("dragstart", e => {
        const w = e.target.closest(".vp-widget");
        if (!state.editing || !w) { e.preventDefault(); return; }
        state.dragId = w.dataset.w;
        try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", state.dragId); } catch (x) { /* old browsers */ }
        requestAnimationFrame(() => w.classList.add("is-dragging"));
    });
    box.addEventListener("dragover", e => {
        if (!state.editing || !state.dragId) return;
        const w = e.target.closest(".vp-widget");
        if (!w) return;
        e.preventDefault();
        box.querySelectorAll(".is-over").forEach(x => { if (x !== w) x.classList.remove("is-over"); });
        if (w.dataset.w !== state.dragId) w.classList.add("is-over");
    });
    box.addEventListener("drop", e => {
        const w = e.target.closest(".vp-widget");
        if (!state.editing || !w || !state.dragId) return;
        e.preventDefault();
        const from = state.dragId;
        state.dragId = null;
        move(from, w.dataset.w);
    });
    box.addEventListener("dragend", () => {
        state.dragId = null;
        box.querySelectorAll(".is-over, .is-dragging").forEach(x => x.classList.remove("is-over", "is-dragging"));
    });

    /* ---------- add widget ---------- */
    function renderAddList() {
        const order = state.order || state.defaults;
        $("addList").innerHTML = WIDGETS.map(id => {
            const on = order.includes(id);
            return `<div class="vp-addw__row"><span><strong>${esc(t(`w.${id}`))}</strong><small>${esc(t(`w.${id}Desc`))}</small></span>
                <button type="button" class="auth-button ${on ? "auth-button--secondary" : ""}" data-add="${id}" ${on ? "disabled" : ""}>${esc(t(on ? "dash.added" : "dash.addOne"))}</button></div>`;
        }).join("");
    }
    const overlay = $("addOverlay");
    const closeAdd = () => { overlay.classList.add("hidden"); document.body.classList.remove("popup-active"); };
    $("addBtn").addEventListener("click", () => { renderAddList(); overlay.classList.remove("hidden"); document.body.classList.add("popup-active"); });
    $("addClose").addEventListener("click", closeAdd);
    overlay.addEventListener("click", e => {
        if (e.target === overlay) { closeAdd(); return; }
        const b = e.target.closest("[data-add]");
        if (!b) return;
        setOrder([...(state.order || state.defaults), b.dataset.add]);
        if (!state.editing) save();
    });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !overlay.classList.contains("hidden")) closeAdd(); });

    /* ---------- "<name> added you to <company>" ---------- */
    $("notices").addEventListener("click", async e => {
        const b = e.target.closest("[data-welcome]");
        if (!b) return;
        const id = b.dataset.welcome;
        const c = (state.companies || []).find(x => String(x.company_id) === id);
        if (c) c.new = false;
        renderNotices();
        if (!VP.isPreview()) await VP.api("vendor-api", "welcome_seen", { company_id: id });
        if (b.dataset.open) VP.openCompany(id, "home.html");
    });

    document.addEventListener("vp:lang", render);
    window.matchMedia("(max-width: 820px)").addEventListener?.("change", renderWidgets);

    /* ---------- load ---------- */
    function take(d) {
        if (!d || !d.ok) return false;
        state.companies = d.companies || [];
        state.defaults = (d.default_widgets || WIDGETS).filter(w => WIDGETS.includes(w));
        if (!state.editing) { state.order = (d.widgets || state.defaults).filter(w => WIDGETS.includes(w)); state.saved = state.order.slice(); }
        return true;
    }
    take(req.cached);
    render();
    if (state.companies) VP.ready();
    const fresh = await req.fresh;
    if (!take(fresh) && !state.companies) {
        $("widgets").innerHTML = `<p class="auth-message error">${esc(VP.errText(fresh.error))}</p>`;
        VP.ready();
        return;
    }
    // Only a waiting application and no company yet: the waiting screen.
    if (!active().length) { location.replace("pending.html"); return; }
    render();
    VP.ready();
})();
