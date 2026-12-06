/* Invoices — every purchase order The Leeward Group sent this vendor (2026-12-05). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    const first = VP.swr("pos");
    const data = await VP.requireMe();
    if (data.error) { $("posBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(data.error))}</p>`; return; }
    VP.renderShell("invoices");

    let list = null;
    function card(p) {
        const href = `po.html?id=${encodeURIComponent(p.id)}`;
        const share = p.current ? p.billed / p.current : 0;
        let status, btn;
        if (p.status === "sov_sent") {
            status = `<span class="vp-badge vp-badge--warn">${esc(t("po.status.sov_sent"))}</span>`;
            btn = `<a class="auth-button" href="${href}">${esc(t("inv.reviewSov"))}</a>`;
        } else if (p.open_requests) {
            status = `<span class="vp-badge vp-badge--info">${esc(t("po.status.waiting"))}</span>`;
            btn = `<a class="vp-btn-ghost" href="${href}">${esc(t("inv.open"))}</a>`;
        } else if (p.status === "active") {
            status = `<span class="vp-badge vp-badge--ok">${esc(t("po.status.active"))}</span>`;
            btn = `<a class="auth-button" href="${href}#bill">${esc(t("inv.bill"))}</a>`;
        } else {
            status = `<span class="vp-badge vp-badge--muted">${esc(t("po.status.closed"))}</span>`;
            btn = `<a class="vp-btn-ghost" href="${href}">${esc(t("inv.open"))}</a>`;
        }
        return `<article class="vp-proj-card">
            <div class="vp-proj-card__band ${p.status === "sov_sent" ? "" : "is-open"}">${status}</div>
            <div class="vp-proj-card__body">
                <div>
                    <h2><a href="${href}">${esc(p.po_number)}</a></h2>
                    <p class="vp-proj-card__sub">${esc(p.project_name)}${p.title ? " · " + esc(p.title) : ""}</p>
                </div>
                <div class="vp-po-money"><strong>${esc(VP.fmtMoney(p.current))}</strong><span>${esc(t("inv.billed", { pct: Math.round(share * 100) + "%" }))}</span></div>
                <div class="vp-po-bar" aria-hidden="true"><span style="width:${Math.min(100, share * 100)}%"></span></div>
                ${btn}
            </div>
        </article>`;
    }
    function render() {
        if (!list) return;
        $("posBody").innerHTML = list.length
            ? `<div class="vp-proj-grid">${list.map(card).join("")}</div>`
            : `<div class="vp-empty"><strong>${esc(t("inv.title"))}</strong><span>${esc(t("inv.empty"))}</span></div>`;
    }
    /* ---------- invoices with no PO (2026-12-06) ---------- */
    let noPo = null, noPoFile = null, noPoBusy = false;
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    function renderNoPo() {
        const box = $("noPoSection");
        if (!noPo || !noPo.allowed) { box.classList.add("hidden"); return; }
        box.classList.remove("hidden");
        const status = r => r.approval_status === "approved" ? (r.paid ? "pr.status.paid" : "pr.status.approved") : r.approval_status === "pm_approved" ? "pr.status.pm_approved" : r.approval_status === "rejected" ? "pr.status.rejected" : "pr.status.submitted";
        box.innerHTML = `<div class="vp-page-head" style="margin-bottom:16px"><div><h2 style="margin:0">${esc(t("nopo.title"))}</h2><p>${esc(t("nopo.intro"))}</p></div></div>
            <div class="bid-review-grid">
            <div class="card"><div class="card-header"><h2 class="card-title">${esc(t("nopo.new"))}</h2></div>
                ${noPo.projects.length ? `<div class="vendor-profile-body vp-stack">
                    <label class="vp-sov__field">${esc(t("nopo.project"))}<select id="npProject">${noPo.projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
                    <label class="vp-sov__field">${esc(t("nopo.number"))}<input type="text" id="npNumber" maxlength="60"></label>
                    <label class="vp-sov__field">${esc(t("nopo.date"))}<input type="date" id="npDate"></label>
                    <label class="vp-sov__field">${esc(t("nopo.total"))}<input type="text" inputmode="decimal" id="npTotal" placeholder="$0.00"></label>
                    <label class="vp-drop"><input type="file" accept="application/pdf" id="npFile" class="visually-hidden"><strong id="npFileName">${esc(noPoFile ? noPoFile.name : t("po.upload"))}</strong></label>
                    <button type="button" class="auth-button" id="npSubmit">${esc(t("nopo.submit"))}</button>
                    <p class="auth-message hidden" id="npMsg" role="status"></p>
                </div>` : `<p class="vendor-profile-body vp-po-muted">${esc(t("nopo.noProjects"))}</p>`}</div>
            <div class="card"><div class="card-header"><h2 class="card-title">${esc(t("nopo.sent"))}</h2></div>
                <div class="vendor-profile-body">${noPo.invoices.length ? noPo.invoices.map(r => `<div class="vp-pr"><div><strong>${esc(r.invoice_number)}</strong> · ${esc(money(r.total_due))}<br><small class="vp-po-muted">${esc(r.project_name)} · ${esc(VP.fmtDay(r.invoice_date))}</small>${r.approval_status === "rejected" && r.reject_note ? `<p class="vp-pr__note">${esc(t("po.sentBack", { note: r.reject_note }))}</p>` : ""}</div>
                    <div class="vp-pr__right"><span class="vp-badge ${r.approval_status === "approved" ? "vp-badge--ok" : r.approval_status === "rejected" ? "vp-badge--warn" : "vp-badge--info"}">${esc(t(status(r)))}</span></div></div>`).join("") : `<p class="vp-po-muted">${esc(t("nopo.none"))}</p>`}</div></div>
            </div>`;
    }
    async function submitNoPo() {
        if (noPoBusy) return;
        const msg = $("npMsg");
        const body = { project_id: $("npProject").value, invoice_number: $("npNumber").value.trim(), invoice_date: $("npDate").value, total: $("npTotal").value };
        if (!body.invoice_number || !body.invoice_date || !(parseFloat(String(body.total).replace(/[^0-9.]/g, "")) > 0)) { VP.setMessage(msg, VP.errText("missing_fields"), "error"); return; }
        if (!noPoFile) { VP.setMessage(msg, VP.errText("missing_file"), "error"); return; }
        noPoBusy = true; $("npSubmit").disabled = true;
        try {
            const slot = await VP.api("vendor-api", "no_po_upload_url", { project_id: body.project_id, file_name: noPoFile.name });
            if (!slot.ok) throw slot.error;
            if (!(await VP.uploadToSlot(slot, noPoFile))) throw "upload";
            const res = await VP.api("vendor-api", "submit_no_po_invoice", { ...body, path: slot.path, file_name: noPoFile.name });
            if (!res.ok) throw res.error;
            noPoFile = null;
            noPo = await VP.api("vendor-api", "no_po_invoices");
            renderNoPo();
            VP.setMessage($("npMsg"), t("nopo.done"), "success");
        } catch (err) {
            VP.setMessage(msg, VP.errText(typeof err === "string" ? err : "generic"), "error");
            $("npSubmit").disabled = false;
        } finally { noPoBusy = false; }
    }
    document.addEventListener("click", e => { if (e.target.id === "npSubmit") submitNoPo(); });
    document.addEventListener("change", e => {
        if (e.target.id !== "npFile") return;
        const f = e.target.files && e.target.files[0];
        if (f && !/\.pdf$/i.test(f.name)) { VP.setMessage($("npMsg"), VP.errText("pdf_only"), "error"); e.target.value = ""; return; }
        noPoFile = f || null; $("npFileName").textContent = noPoFile ? noPoFile.name : t("po.upload");
    });
    VP.api("vendor-api", "no_po_invoices").then(r => { if (r && r.ok) { noPo = r; renderNoPo(); } });

    document.addEventListener("vp:lang", () => { render(); renderNoPo(); });
    if (first.cached) { list = first.cached.pos; render(); }
    const res = await first.fresh;
    if (!res.ok) { if (!first.cached) $("posBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(res.error))}</p>`; return; }
    if (first.cached && VP.same(res, first.cached)) return;
    list = res.pos;
    render();
})();
