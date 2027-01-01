/* One PO for one building (draw.html?id=…), 2027-01-01: its draws, where the money is, and everything said on it. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id), { t, esc } = VP, W = window.Draws;
    const id = new URLSearchParams(location.search).get("id") || "", first = VP.swr("draw_po", { id });
    const me = await VP.requireMe();
    const fail = c => { $("pageError").textContent = VP.errText(c); $("pageError").classList.remove("hidden"); VP.ready(); };
    if (me.error) return fail(me.error);
    VP.renderShell("projects");
    let D = null;

    function steps(d) {
        const wrong = d.state === "wrong_amount", names = wrong ? ["dp.s1w", "dp.s2", "dp.s3w", "dp.s4"] : ["dp.s1", "dp.s2", "dp.s3", "dp.s4"], on = { submitted: 1, wrong_amount: 1, pm_approved: 2, approved: 3 }[d.state], when = [d.asked_at, d.pm_at, d.acct_at, d.paid_at];
        const say = wrong ? "dp.sayWrong" : { submitted: "dp.sayPm", pm_approved: "dp.sayAcct", approved: D.insured ? "dp.sayNext" : "dp.sayHold" }[d.state];
        return `<article class="vp-track"><header><strong>${esc(W.drawName(d))}</strong><strong>${esc(W.money(d.asked_net))}</strong></header><ol>${names.map((n, i) => `<li class="${i < on ? "is-done" : i === on ? "is-now" : ""}"><b>${esc(t(n))}</b><span>${esc(i < on ? VP.fmtShort(when[i]) : t(i === on ? "dp.now" : "dp.notYet"))}</span></li>`).join("")}</ol><p>${esc(t(say))}</p>${d.state === "approved" && !D.insured ? `<a class="auth-button" href="coi.html">${esc(t("dp.coi"))}</a>` : ""}</article>`;
    }
    function render() {
        if (!D) return;
        const p = D.po, paid = W.sum(p.draws.filter(d => d.state === "paid"), d => d.asked_net), going = p.draws.filter(d => ["submitted", "pm_approved", "approved", "wrong_amount"].includes(d.state)), wait = W.sum(going.filter(d => d.state !== "wrong_amount"), d => d.asked_net), pct = Number((p.draws.find(d => !d.retention && Number(d.pct)) || {}).pct || 0);
        document.title = `${p.po_number} | Leeward Vendor Portal`;
        $("dpBack").href = `project.html?id=${encodeURIComponent(D.project.id)}&tab=billing`;
        $("dpName").textContent = p.po_number; $("dpSub").textContent = `${W.place(p)}, ${W.code(p)}`; $("dpProject").textContent = D.project.name;
        const stat = (k, n) => `<div class="stat-item"><p class="stat-label">${esc(t(k))}</p><p class="bid-stat-value">${esc(W.money(n))}</p></div>`;
        $("dpStats").innerHTML = stat("dp.total", p.total) + stat("dp.paid", paid) + stat("dp.waiting", wait) + stat("dp.left", (W.cents(p.total) - W.cents(paid) - W.cents(wait)) / 100);
        const sent = p.vpos.filter(v => v.status === "sent");
        $("dpBody").innerHTML = `${sent.map(v => W.vpoCard(p, v)).join("")}
            <section class="card"><dl class="vp-dinfo"><div><dt>${esc(t("dp.vendor"))}</dt><dd>${esc(D.company)}</dd></div><div><dt>${esc(t("dp.address"))}</dt><dd>${esc(D.project.address || "")}</dd></div><div><dt>${esc(t("dp.retainage"))}</dt><dd>${esc(pct ? t("dp.retPct", { n: pct }) : t("dp.retNone"))}</dd></div>${D.contact ? `<div><dt>${esc(t("dp.contact"))}</dt><dd>${esc(D.contact)}</dd></div>` : ""}</dl></section>
            <section class="card"><div class="card-header"><h2 class="card-title">${esc(t("dp.draws"))}</h2></div><p class="auth-message hidden" data-dmsg role="alert"></p>
                <table class="vp-dtable"><thead><tr><th scope="col">${esc(t("dp.draw"))}</th><th scope="col" class="vp-num">${esc(t("dp.full"))}</th><th scope="col" class="vp-num">${esc(t("dp.held", { n: pct }))}</th><th scope="col" class="vp-num">${esc(t("dp.get"))}</th><th scope="col">${esc(t("dp.status"))}</th></tr></thead><tbody>
                ${p.draws.map(d => `<tr><th scope="row">${esc(W.drawName(d))}</th><td class="vp-num" data-l="${esc(t("dp.full"))}">${d.retention ? "" : esc(W.money(d.full))}</td><td class="vp-num" data-l="${esc(t("dp.held", { n: pct }))}">${d.retention || !Number(d.held) ? "" : esc(W.money(d.held))}</td><td class="vp-num" data-l="${esc(t("dp.get"))}"><strong>${esc(W.money(d.net))}</strong></td><td class="vp-dstcell">${W.actions(p, d) && d.state === "ready" ? "" : W.note(p, d, D.insured)}${W.askBox(d) || W.actions(p, d)}</td></tr>`).join("")}</tbody>
                <tfoot><tr><th scope="row">${esc(t("b2.total"))}</th><td class="vp-num">${esc(W.money(W.sum(p.draws.filter(d => !d.retention), d => d.full)))}</td><td></td><td class="vp-num">${esc(W.money(W.sum(p.draws, d => d.net)))}</td><td></td></tr></tfoot></table></section>
            ${going.length ? `<section class="card vp-noprint"><div class="card-header"><h2 class="card-title">${esc(t("dp.where"))}</h2></div>${going.map(steps).join("")}</section>` : ""}
            <section class="card"><div class="card-header"><h2 class="card-title">${esc(t("dp.history"))}</h2></div><p class="auth-inline-copy">${esc(t("dp.historySub"))}</p><ul class="vp-dlog">${D.history.map(h => `<li><span>${esc(VP.fmtShort(h.at))}</span><b>${esc(h.side === "vendor" ? h.who || D.company : "Leeward")}</b><p>${esc(t(`h.${h.what}`, { draw: VP.lang === "es" ? String(h.draw || "").replace("Retainage", "Retención") : h.draw || "", amount: h.amount == null ? "" : W.money(h.amount), note: h.note || "" }))}</p></li>`).join("")}</ul></section>`;
        $("dpWrap").classList.remove("hidden");
    }
    async function reload() { const r = await VP.api("vendor-api", "draw_po", { id }); if (r.ok) D = r; render(); }
    $("dpPrint").addEventListener("click", () => window.print());
    W.wire($("dpBody"), render, reload);
    document.addEventListener("vp:lang", render);
    if (first.cached && first.cached.ok) { D = first.cached; render(); VP.ready(); }
    const r = await first.fresh;
    if (!r.ok && !D) return fail(r.error);
    if (r.ok && !W.typing()) { D = r; render(); }
    VP.ready();
})();
