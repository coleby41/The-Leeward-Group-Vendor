/* Billing tab: invoices without a purchase order (2026-12-29).
   Shows only when The Leeward Group turned on "Billing without a PO" on the
   vendor's page in the staff portal (Companies.CanBillWithoutPO). The vendor
   enters the invoice here, for this project: number, date, amount, PDF.
   vendor-api: no_po_invoices, no_po_upload_url, submit_no_po_invoice. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const id = new URLSearchParams(location.search).get("id") || "";
    const me = await VP.requireMe();
    if (me.error || !VP.can("accounting")) return;

    let data = await VP.api("vendor-api", "no_po_invoices");
    if (!data.ok || !data.allowed || !(data.projects || []).some(p => String(p.id) === id)) return;   // off, or the project isn't open yet
    let busy = false, flash = "";
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    const status = r => r.approval_status === "approved" ? [r.paid ? "paid" : "approved", "ok"] : r.approval_status === "pm_approved" ? ["pm_approved", ""] : r.approval_status === "rejected" ? ["rejected", "bad"] : ["submitted", ""];

    function render(keep) {
        const sent = data.invoices.filter(r => String(r.project_id) === id);
        $("invSec").classList.remove("hidden");
        $("invSec").innerHTML = `
            <h2 id="invH">${esc(t("inv3.title"))}</h2>
            <p class="auth-inline-copy" style="margin:0 0 14px">${esc(t("inv3.intro"))}</p>
            ${flash ? `<p class="auth-message success" role="status">${esc(flash)}</p>` : ""}
            <form class="auth-form vp-inv" id="invForm" novalidate>
                <div class="vp-inv__grid">
                    <label class="auth-field">${esc(t("nopo.number"))}<input type="text" name="invoice_number" maxlength="60" autocomplete="off"></label>
                    <label class="auth-field">${esc(t("nopo.date"))}<input type="date" name="invoice_date"></label>
                    <label class="auth-field">${esc(t("nopo.total"))}<input type="text" name="total" inputmode="decimal" placeholder="$0.00" autocomplete="off"></label>
                </div>
                <label class="auth-field">${esc(t("inv3.file"))}<input type="file" name="file" accept="application/pdf,.pdf"></label>
                <p class="auth-message hidden" id="invMsg" role="alert"></p>
                <button type="submit" class="auth-button" id="invBtn">${esc(t("nopo.submit"))}</button>
            </form>
            <h3 class="vp-inv__h">${esc(t("nopo.sent"))}</h3>
            ${sent.length ? sent.map(r => { const [key, tone] = status(r); return `<div class="vp-row"><span class="vp-row__text"><strong>${esc(r.invoice_number)}</strong><small>${esc(VP.fmtDay(r.invoice_date))}${r.approval_status === "rejected" && r.reject_note ? ` · ${esc(r.reject_note)}` : ""}</small></span>
                <span class="vp-row__end"><span class="vp-tag ${tone ? `vp-tag--${tone}` : ""}">${esc(t(`pr.status.${key}`))}</span><strong>${esc(money(r.total_due))}</strong></span></div>`; }).join("") : `<p class="auth-inline-copy" style="margin:0">${esc(t("nopo.none"))}</p>`}`;
        if (keep) Object.entries(keep).forEach(([k, v]) => { $("invForm").elements[k].value = v; });
    }

    $("invSec").addEventListener("submit", async e => {
        e.preventDefault();
        if (busy) return;
        const f = e.target, msg = $("invMsg"), btn = $("invBtn");
        const bad = (fields, code) => { VP.markFields(f, fields); VP.setMessage(msg, VP.errText(code), "error"); };
        const body = { project_id: id, invoice_number: f.elements.invoice_number.value.trim(), invoice_date: f.elements.invoice_date.value, total: f.elements.total.value.trim() };
        const amount = Number(body.total.replace(/[$,\s]/g, ""));
        const missing = [!body.invoice_number && "invoice_number", !body.invoice_date && "invoice_date", !(amount > 0) && "total"].filter(Boolean);
        if (missing.length) return bad(missing, "missing_fields");
        const file = f.elements.file.files[0];
        if (!file) return bad(["file"], "missing_file");
        if (!/\.pdf$/i.test(file.name)) return bad(["file"], "pdf_only");
        VP.markFields(f, []); VP.setMessage(msg, "");
        busy = true; btn.disabled = true; btn.textContent = t("docs.uploading");
        try {
            const slot = await VP.api("vendor-api", "no_po_upload_url", { project_id: id, file_name: file.name });
            if (!slot.ok) return bad([], slot.error);
            if (!(await VP.uploadToSlot(slot, file))) return bad([], "upload");
            const res = await VP.api("vendor-api", "submit_no_po_invoice", { ...body, path: slot.path, file_name: file.name });
            if (!res.ok) return bad(res.fields || [], res.error);
            const fresh = await VP.api("vendor-api", "no_po_invoices");
            if (fresh.ok) data = fresh;
            flash = t("nopo.done");
            render();
            flash = "";
        } finally {
            busy = false;
            if (btn.isConnected) { btn.disabled = false; btn.textContent = t("nopo.submit"); }
        }
    });
    document.addEventListener("vp:lang", () => {
        const f = $("invForm");
        render({ invoice_number: f.elements.invoice_number.value, invoice_date: f.elements.invoice_date.value, total: f.elements.total.value });
    });
    render();
})();
