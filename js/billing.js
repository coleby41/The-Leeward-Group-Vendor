/* Billing tab: every PO on this project, one for each building and cost code (2027-01-01).
   Approve a draw when the work is done. That's the request to be paid. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id), { t, esc } = VP, W = window.Draws;
    const id = new URLSearchParams(location.search).get("id") || "", root = $("billPos");
    const me = await VP.requireMe();
    if (me.error || !root || !VP.can("accounting")) return;
    const first = VP.swr("billing", { project_id: id });
    let D = null, show = "", F = { place: "", code: "", draw: "", q: "", sort: "building" }, limit = 30;
    const PILLS = [["", "b2.all"], ["ready", "b2.ready"], ["sentBack", "b2.sentBack"], ["pm", "b2.pm"], ["acct", "b2.acct"], ["next", "b2.next"], ["checking", "b2.checking"], ["paid", "b2.paid"]];

    function badge() {
        const n = D.pos.reduce((s, p) => s + p.draws.filter(d => d.state === "rejected").length + p.vpos.filter(v => v.status === "sent").length, 0), el = $("badgeBilling");
        if (n && el) { el.textContent = String(n); el.classList.remove("hidden"); }
    }
    function render() {
        if (!D) return;
        const old = $("billingBody");
        if (!D.pos.length) { root.innerHTML = old && old.textContent.trim() && !old.querySelector(".vp-empty") ? "" : `<section class="vp-sec"><h2>${esc(t("b2.title"))}</h2><p class="vp-empty">${esc(t("b2.none"))}</p></section>`; return; }
        const uniq = l => [...new Set(l)].sort((a, b) => a.localeCompare(b, "en", { numeric: true })), all = D.pos.flatMap(p => p.draws);
        const sel = (k, first, list) => `<select data-bf="${k}" aria-label="${esc(t(first))}"><option value="">${esc(t(first))}</option>${list.map(x => `<option value="${esc(x)}"${F[k] === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
        const q = F.q.trim().toLowerCase(), names = [...new Set(all.slice().sort((a, b) => a.retention - b.retention || a.step - b.step).map(d => (d.retention ? t("b2.retainage") : d.name)))];
        const keep = (p, d) => (!show || W.bucket(d) === show) && (!F.draw || (d.retention ? t("b2.retainage") : d.name) === F.draw);
        let pos = D.pos.filter(p => (!F.place || W.place(p) === F.place) && (!F.code || W.code(p) === F.code) && (!q || `${W.place(p)} ${p.po_number} ${W.code(p)}`.toLowerCase().includes(q)) && p.draws.some(d => keep(p, d)));
        if (F.sort === "new") pos = pos.slice().sort((a, b) => Math.max(...b.draws.map(d => +new Date(W.at(d) || 0))) - Math.max(...a.draws.map(d => +new Date(W.at(d) || 0))));
        if (F.sort === "big") pos = pos.slice().sort((a, b) => b.total - a.total);
        const sent = D.pos.flatMap(p => p.vpos.filter(v => v.status === "sent").map(v => [p, v])), stat = (k, n) => `<div class="vp-stat"><span>${esc(t(k))}</span><strong>${esc(W.money(n))}</strong></div>`;
        const paid = W.sum(all.filter(d => d.state === "paid"), d => d.asked_net), wait = W.sum(all.filter(d => ["submitted", "pm_approved", "approved"].includes(d.state)), d => d.asked_net), total = W.sum(D.pos, p => p.total);
        root.innerHTML = `${sent.map(([p, v]) => W.vpoCard(p, v)).join("")}
            <div class="vp-stats">${stat("dp.total", total)}${stat("dp.paid", paid)}${stat("dp.waiting", wait)}${stat("dp.left", (W.cents(total) - W.cents(paid) - W.cents(wait)) / 100)}</div>
            <section class="vp-sec"><h2>${esc(t("b2.title"))}</h2>
            <div class="vp-pills" role="group">${PILLS.map(([k, n]) => { const c = k ? all.filter(d => W.bucket(d) === k).length : all.length; return c || !k ? `<button type="button" class="vp-pill" data-show="${k}" aria-pressed="${show === k}">${esc(t(n))}${k ? ` ${c}` : ""}</button>` : ""; }).join("")}</div>
            <div class="vp-bfind"><input type="search" data-bf="q" value="${esc(F.q)}" placeholder="${esc(t("b2.search"))}" aria-label="${esc(t("b2.search"))}">${sel("place", "b2.building", uniq(D.pos.map(W.place)))}${sel("code", "b2.code", uniq(D.pos.map(W.code)))}${sel("draw", "b2.draw", names)}
                <select data-bf="sort" aria-label="${esc(t("b2.sort"))}">${[["building", "b2.byBuilding"], ["new", "b2.byNew"], ["big", "b2.byBig"]].map(([k, n]) => `<option value="${k}"${F.sort === k ? " selected" : ""}>${esc(t(n))}</option>`).join("")}</select></div>
            <p class="auth-message hidden" data-dmsg role="alert"></p>
            ${pos.slice(0, limit).map(p => `<article class="vp-bpo"><header><h3>${esc(W.place(p))}</h3><p>${esc(W.code(p))}</p><a class="vp-linkbtn" href="draw.html?id=${encodeURIComponent(p.id)}" aria-label="${esc(t("b2.open"))} ${esc(p.po_number)}">${esc(p.po_number)} ›</a></header>
                ${p.draws.filter(d => keep(p, d)).map(d => `<div class="vp-bdraw"><div><strong>${esc(W.drawName(d))}</strong></div><div class="vp-bamt">${esc(W.money(d.net))}</div><div class="vp-bst">${W.actions(p, d) && d.state === "ready" ? "" : W.note(p, d, D.insured)}${asking(d) || W.actions(p, d)}</div></div>`).join("")}
                <footer><span>${esc(t("b2.total"))}</span><strong>${esc(W.money(p.total))}</strong></footer></article>`).join("") || `<p class="vp-empty">${esc(t("b2.noMatch"))}</p>`}
            ${pos.length > limit ? `<button type="button" class="auth-button auth-button--secondary" data-more>${esc(t("b2.more", { n: pos.length - limit }))}</button>` : ""}</section>`;
        badge();
    }
    const asking = d => W.askBox(d);
    async function reload() { const r = await VP.api("vendor-api", "billing", { project_id: id }); if (r.ok) D = r; render(); }

    W.wire(root, render, reload);
    root.addEventListener("click", e => { const b = e.target.closest("[data-show]"); if (b) { show = b.dataset.show; limit = 30; render(); const n = root.querySelector(`[data-show="${show}"]`); if (n) n.focus(); } if (e.target.closest("[data-more]")) { limit += 60; render(); } });
    root.addEventListener("change", e => { const k = e.target.dataset.bf; if (k && k !== "q") { F[k] = e.target.value; limit = 30; render(); const n = root.querySelector(`[data-bf="${k}"]`); if (n) n.focus(); } });
    root.addEventListener("input", e => { if (e.target.dataset.bf !== "q") return; F.q = e.target.value; limit = 30; const p = e.target.selectionStart; render(); const n = root.querySelector('[data-bf="q"]'); n.focus(); n.setSelectionRange(p, p); });
    document.addEventListener("vp:lang", render);
    document.addEventListener("vp:oldbilling", render);   // project.js finished its older POs

    if (first.cached && first.cached.ok) { D = first.cached; render(); }
    const r = await first.fresh;
    if (r.ok) { if (!W.typing()) { D = r; render(); } } else if (!D) root.innerHTML = `<p class="auth-message error">${esc(VP.errText(r.error))}</p>`;
})();
