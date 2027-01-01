/* POs for one building: where a draw stands, approving it, and signing a VPO (2027-01-01).
   Shared by the Billing tab (billing.js) and the page for one PO (draw.js).
   vendor-api: billing, draw_po, draw_ask, vpo_answer. */
window.Draws = (function () {
    "use strict";
    const { t, esc } = VP;
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    const cents = n => Math.round((Number(n) || 0) * 100), sum = (l, f) => l.reduce((s, x) => s + cents(f(x)), 0) / 100;
    const place = p => [p.part, p.building ? t("b2.buildingN", { n: String(p.building).replace(/^Bldg #?/, "") }) : ""].filter(Boolean).join(" - ") || t("b2.whole");
    const code = p => `${p.cost_code || ""} ${p.code_name || ""}`.trim();
    const drawName = d => (d.retention ? t("b2.retainage") : t("b2.drawN", { n: d.step, name: d.name }));
    const vpoNo = v => `VPO-${String(v.number).padStart(2, "0")}`;
    const CAN = ["ready", "rejected", "answered"];
    let asking = "", refusing = "", busy = false;

    // Which filter a draw falls under.
    const bucket = d => ({ ready: "ready", answered: "ready", rejected: "sentBack", submitted: "pm", pm_approved: "acct", approved: "next", wrong_amount: "checking", paid: "paid" }[d.state] || "later");
    const waitingVpo = (p, d) => (p.vpos || []).find(v => v.status === "sent" && v.line_id === d.id);
    const since = iso => (iso ? t("st.since", { when: VP.fmtShort(iso) }) : "");
    const at = d => ({ submitted: d.asked_at, wrong_amount: d.asked_at, pm_approved: d.pm_at, approved: d.acct_at, paid: d.paid_at, rejected: d.sent_back_at, answered: d.sent_back_at }[d.state] || null);

    function status(p, d, insured) {
        if (waitingVpo(p, d)) return ["st.vpo", "warn", ""];
        switch (d.state) {
            case "submitted": return ["st.pm", "info", since(at(d))];
            case "pm_approved": return ["st.acct", "info", since(at(d))];
            case "approved": return insured ? ["st.next", "ok", since(at(d))] : ["st.hold", "bad", since(at(d))];
            case "paid": return ["st.paid", "ok", VP.fmtShort(d.paid_at), { n: d.check || "" }];
            case "wrong_amount": return ["st.checking", "warn", since(at(d))];
            case "rejected": return ["st.sentBack", "bad", "", { note: d.note || "" }];
            case "answered": return ["st.answer", "warn", "", { note: d.note || "" }];
            case "later": return ["st.later", "", ""];
            default: return ["st.ready", "", ""];
        }
    }
    function actions(p, d) {
        if (!CAN.includes(d.state) || !(Number(d.net) > 0) || p.status !== "active" || waitingVpo(p, d)) return "";
        const off = VP.isPreview && VP.isPreview() ? " disabled" : "", what = `${drawName(d)}, ${place(p)}, ${money(d.net)}`;
        return `<div class="vp-dact"><button type="button" class="auth-button" data-dr="approve" data-id="${esc(d.id)}" aria-label="${esc(t("b2.approve"))}: ${esc(what)}"${off}>${esc(t(d.state === "rejected" ? "b2.again" : "b2.approve"))}</button><button type="button" class="auth-button auth-button--secondary" data-dr="wrong" data-id="${esc(d.id)}" aria-label="${esc(t("b2.wrong"))}: ${esc(what)}"${off}>${esc(t("b2.wrong"))}</button></div>`;
    }
    const askBox = d => (asking !== d.id ? "" : `<div class="vp-dask"><label class="auth-field">${esc(t("wr.label"))}<textarea rows="2" maxlength="1000" data-wr></textarea></label><div class="vp-dact"><button type="button" class="auth-button" data-dr="wrong-go" data-id="${esc(d.id)}">${esc(t("wr.send"))}</button><button type="button" class="auth-button auth-button--secondary" data-dr="wrong-no">${esc(t("wr.cancel"))}</button></div></div>`);
    const note = (p, d, insured) => { const [k, tone, when, v] = status(p, d, insured); return `<span class="vp-dst${tone ? ` vp-dst--${tone}` : ""}">${esc(t(k, v))}</span>${when ? `<small>${esc(when)}</small>` : ""}`; };

    function vpoCard(p, v) {
        const d = p.draws.find(x => x.id === v.line_id) || {}, no = refusing === v.id;
        return `<section class="card vp-ask" data-vpo="${esc(v.id)}"><h2 class="card-title">${esc(t("vp.title"))}: ${esc(vpoNo(v))}</h2><p class="auth-inline-copy">${esc(t("vp.on", { po: p.po_number, place: place(p), draw: `${d.step}, ${d.name}` }))}</p><blockquote class="vp-quote">${esc(v.what)}</blockquote>
            <p class="vp-price-total"><span>${esc(t("vp.amount"))}</span><strong>${Number(v.amount) > 0 ? "+" : ""}${esc(money(v.amount))}</strong></p>
            ${no ? `<label class="auth-field">${esc(t("vp.why"))}<textarea rows="2" maxlength="1000" data-vw></textarea></label><div class="vp-yn"><button type="button" class="auth-button" data-dr="vpo-no-go" data-id="${esc(v.id)}">${esc(t("vp.sendNo"))}</button><button type="button" class="auth-button auth-button--secondary" data-dr="vpo-back">${esc(t("wr.cancel"))}</button></div>`
            : `<label class="auth-field">${esc(t("vp.name"))}<input type="text" maxlength="120" autocomplete="name" data-vn></label><p class="auth-inline-copy">${esc(t("vp.note"))}</p><div class="vp-yn"><button type="button" class="auth-button" data-dr="vpo-sign" data-id="${esc(v.id)}">${esc(t("vp.sign"))}</button><button type="button" class="auth-button auth-button--secondary" data-dr="vpo-no">${esc(t("vp.no"))}</button></div>`}
            <p class="auth-message hidden" data-vm role="alert"></p></section>`;
    }

    // Every button on both pages. `redraw` paints again, `reload` asks the server.
    function wire(root, redraw, reload) {
        const say = (near, text) => { const el = near || root.querySelector("[data-dmsg]"); if (el) { VP.setMessage(el, text, "error"); el.classList.remove("hidden"); } };
        async function call(action, body, near) {
            if (busy) return; busy = true;
            root.querySelectorAll("[data-dr]").forEach(b => { b.disabled = true; });
            const res = await VP.api("vendor-api", action, body);
            busy = false;
            if (res.ok) { asking = refusing = ""; await reload(); return; }
            root.querySelectorAll("[data-dr]").forEach(b => { b.disabled = false; });
            say(near, VP.errText(res.error));
        }
        root.addEventListener("click", e => {
            const b = e.target.closest("[data-dr]"); if (!b) return;
            const a = b.dataset.dr, id = b.dataset.id, card = b.closest("[data-vpo]"), near = card && card.querySelector("[data-vm]");
            if (a === "approve") call("draw_ask", { draw_id: id });
            else if (a === "wrong") { asking = id; redraw(); const x = root.querySelector("[data-wr]"); if (x) x.focus(); }
            else if (a === "wrong-no") { asking = ""; redraw(); }
            else if (a === "wrong-go") { const x = root.querySelector("[data-wr]"); if (!x.value.trim()) { x.classList.add("is-invalid"); x.focus(); say(null, t("wr.need")); return; } call("draw_ask", { draw_id: id, wrong: true, comment: x.value.trim() }); }
            else if (a === "vpo-sign") { const x = card.querySelector("[data-vn]"); if (!x.value.trim()) { x.classList.add("is-invalid"); x.focus(); say(near, t("vp.needName")); return; } call("vpo_answer", { id, sign: true, name: x.value.trim() }, near); }
            else if (a === "vpo-no") { refusing = card.dataset.vpo; redraw(); const x = root.querySelector("[data-vw]"); if (x) x.focus(); }
            else if (a === "vpo-back") { refusing = ""; redraw(); }
            else if (a === "vpo-no-go") { const x = card.querySelector("[data-vw]"); if (!x.value.trim()) { x.classList.add("is-invalid"); x.focus(); say(near, t("wr.need")); return; } call("vpo_answer", { id, sign: false, comment: x.value.trim() }, near); }
        });
    }
    return { money, cents, sum, place, code, drawName, bucket, status, note, actions, askBox, vpoCard, wire, at, typing: () => !!(asking || refusing) };
})();
