/* ===========================================================
   One purchase order (po.html?id=…) — 2026-12-05, groups 2026-12-06
   The SOV works like Leeward's Exhibit B workbook: groups (scope ×
   building type), numbered draw steps priced PER BUILDING with their own
   retainage %, and a Retention draw each building can bill once its other
   draws are 100%.
   - SOV waiting on the vendor: every group/draw, a comment box per line,
     Accept / Send comments.
   - Open PO: pick the buildings for each draw, enter % or $ (for one
     building), upload the invoice PDF, submit. Past pay requests below.
   Data: vendor-api po, sov_accept, sov_comment, pay_request_upload_url,
   submit_pay_request, pay_request_file_url.
=========================================================== */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const id = new URLSearchParams(location.search).get("id") || "";
    const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
    const num = v => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : 0; };
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
    const signed = n => (n < 0 ? "−" : "+") + money(Math.abs(n));
    const pct = n => Math.round((Number(n) || 0) * 100) + "%";
    const bl = b => b || t("po.allSite");

    const first = VP.swr("po", { id });
    const me = await VP.requireMe();
    if (me.error) { showError(me.error); return; }
    VP.renderShell("invoices");

    let D = null;
    const comments = {};
    const openComment = new Set();
    const entry = {};          // line id → { as: 'pct'|'amount', value, bldgs: Set }
    let file = null;
    let busy = false;

    function showError(code) { const el = $("pageError"); el.textContent = VP.errText(code); el.classList.remove("hidden"); VP.ready(); }

    function groups() {
        const out = [], by = new Map();
        D.lines.forEach(l => {
            if (!by.has(l.group_key)) { const g = { key: l.group_key, name: l.group_name || l.description, type: l.building_type || "", numbers: l.building_numbers || "", note: l.group_note || "", lines: [] }; by.set(l.group_key, g); out.push(g); }
            by.get(l.group_key).lines.push(l);
        });
        out.forEach(g => { g.qty = (g.lines[0] || {}).buildings ? g.lines[0].buildings.length : 1; g.buildings = (g.lines[0] || {}).buildings || [""]; });
        return out;
    }
    const gTitle = g => [g.name, g.type].filter(Boolean).join(" — ") + (g.numbers ? ` (${g.numbers})` : "");

    function render() {
        if (!D) return;
        const p = D.po;
        const badge = p.status === "sov_sent" ? ["po.status.sov_sent", "vp-hero-badge--warn"] : p.to_post ? ["po.status.toPost", ""] : p.waiting_on_leeward ? ["po.status.waiting", ""] : p.status === "active" ? ["po.status.active", ""] : ["po.status.closed", ""];
        $("poBadge").className = "vp-hero-badge " + badge[1];
        $("poBadge").textContent = t(badge[0]);
        $("poName").textContent = p.status === "sov_sent" ? t("po.sovTitle") : p.po_number;
        if (D.project) $("poBack").href = `project.html?id=${encodeURIComponent(D.project.id)}&tab=billing`; // billing is per project (2026-12-29)
        $("poSub").textContent = p.status === "sov_sent" ? t("po.sovIntro") : [D.project && D.project.name, p.title].filter(Boolean).join(" · ");
        $("poGlass").innerHTML = `
            <div class="vp-glass"><p class="vp-glass__label">${esc(t("po.poLabel"))}</p><p class="vp-glass__value">${esc(p.po_number)}</p></div>
            <div class="vp-glass"><p class="vp-glass__label">${esc(t(p.kind === "contract" ? "po.contractValue" : "po.poTotal"))}</p><p class="vp-glass__value">${esc(money(p.current))}</p></div>
            ${p.status !== "sov_sent" ? `<div class="vp-glass"><p class="vp-glass__label">${esc(t("po.billedBefore"))}</p><p class="vp-glass__value">${esc(money(p.billed))}</p></div>` : ""}`;
        $("poGrid").classList.remove("hidden");
        if (p.status === "sov_sent") renderSov(); else renderOpen();
    }

    /* ---------- SOV review ---------- */
    function renderSov() {
        const p = D.po;
        const gs = groups();
        $("poMain").innerHTML = `<div class="card">
            <div class="card-header"><h2 class="card-title">${esc(t("po.lines"))}</h2></div>
            <div class="vp-sov">
                ${gs.map(g => {
                    const perB = g.lines.filter(l => !l.is_retention).reduce((s, l) => s + l.unit_amount, 0);
                    return `<div class="vp-sov__group"><strong>${esc(gTitle(g))}</strong>${g.note ? `<span class="vp-po-muted"> · ${esc(g.note)}</span>` : ""}
                        <span class="vp-sov__qty">${esc(t("po.qtyTimes", { n: g.qty, amount: money(perB) }))}</span></div>
                    ${g.lines.map(l => {
                        const open = openComment.has(l.id), has = Boolean(comments[l.id] ?? l.vendor_comment);
                        return `<div class="vp-sov__row">
                            <div class="vp-sov__line"><span class="vp-po-muted">${l.is_retention ? esc(t("po.retShort")) : esc(t("po.draw", { n: l.step_no || "" }))}</span>
                                <strong>${esc(l.description)}</strong>
                                <span class="vp-num">${l.is_retention ? "" : esc(money(l.unit_amount)) + `<small class="vp-po-muted"> ${esc(t("po.perBldg"))}</small>`}</span>
                                <span class="vp-num vp-po-muted">${l.is_retention ? "" : esc(t("po.retPct", { pct: l.retainage_pct }))}</span>
                                <button type="button" class="vp-btn-ghost vp-btn-sm" data-c="${l.id}">${esc(t(open ? "po.removeComment" : has ? "po.editComment" : "po.comment"))}</button></div>
                            ${!open && l.vendor_comment ? `<p class="vp-sov__note">${esc(l.vendor_comment)}</p>` : ""}
                            ${open ? `<label class="vp-sov__field">${esc(t("po.yourComment"))}<textarea rows="2" maxlength="1000" data-ct="${l.id}" placeholder="${esc(t("po.commentPh"))}">${esc(comments[l.id] ?? l.vendor_comment ?? "")}</textarea></label>` : ""}
                        </div>`;
                    }).join("")}
                    <div class="vp-sov__gtotal"><span>${esc(t("po.groupTotal", { n: g.qty }))}</span><strong class="vp-num">${esc(money(g.lines.filter(l => !l.is_retention).reduce((s, l) => s + l.current, 0)))}</strong></div>`;
                }).join("")}
                <div class="vp-sov__total"><span>${esc(t("po.projectTotal"))}</span><span class="vp-num">${esc(money(p.current))}</span></div>
            </div></div>`;
        $("poSide").innerHTML = `<div class="card">
                <div class="card-header"><h2 class="card-title">${esc(t("po.decision"))}</h2></div>
                <div class="vendor-profile-body vp-stack">
                    <p style="margin:0">${esc(t("po.retNote"))}</p>
                    <label class="vp-sov__field">${esc(t("po.overall"))}<textarea rows="2" maxlength="2000" id="poOverall">${esc(p.vendor_comment || "")}</textarea></label>
                    <button type="button" class="auth-button" id="poAccept">${esc(t("po.accept"))}</button>
                    <button type="button" class="vp-btn-ghost" id="poSend">${esc(t("po.sendComments"))}</button>
                    <p class="auth-message hidden" id="poMsg" role="status"></p>
                </div></div>
            <div class="card"><div class="card-header"><h2 class="card-title">${esc(t("po.next"))}</h2></div>
                <ol class="vendor-profile-body vp-po-steps"><li>${esc(t("po.next1"))}</li><li>${esc(t("po.next2"))}</li><li>${esc(t("po.next3"))}</li></ol></div>`;
        if (VP.isPreview()) { $("poAccept").disabled = $("poSend").disabled = true; }
    }

    async function accept() {
        if (busy) return; busy = true;
        const res = await VP.api("vendor-api", "sov_accept", { id });
        busy = false;
        if (!res.ok) { VP.setMessage($("poMsg"), VP.errText(res.error), "error"); return; }
        await refresh();
        const box = document.createElement("p"); box.className = "auth-message success"; box.textContent = t("po.accepted"); $("poMain").prepend(box);
    }

    async function sendComments() {
        if (busy) return;
        const lines = D.lines.filter(l => openComment.has(l.id) || l.vendor_comment).map(l => ({ id: l.id, comment: openComment.has(l.id) ? (comments[l.id] ?? l.vendor_comment ?? "") : l.vendor_comment }));
        const comment = $("poOverall").value.trim();
        if (!comment && !lines.some(l => String(l.comment || "").trim())) { VP.setMessage($("poMsg"), t("po.commentsNeeded"), "error"); return; }
        busy = true;
        const res = await VP.api("vendor-api", "sov_comment", { id, comment, lines });
        busy = false;
        if (!res.ok) { VP.setMessage($("poMsg"), VP.errText(res.error), "error"); return; }
        openComment.clear();
        await refresh();
        VP.setMessage($("poMsg"), t("po.commentsSent"), "success");
    }

    /* ---------- open PO: bill draws by building ---------- */
    function ent(l) {
        if (!entry[l.id]) {
            // One unit only (site-wide / single building / manual item): pre-picked.
            entry[l.id] = { as: "pct", value: "", bldgs: new Set(l.buildings.length === 1 ? l.buildings : []) };
        }
        return entry[l.id];
    }
    const doneB = (l, b) => l.unit_amount > 0 && (l.billed_by[b] || 0) >= l.unit_amount - 0.01;

    function rowAmount(l) {
        const e = entry[l.id]; if (!e || !e.bldgs.size) return 0;
        if (l.is_retention) return r2([...e.bldgs].reduce((s, b) => s + ((l.release[b] || {}).held || 0), 0));
        if (String(e.value).trim() === "") return 0;
        const one = e.as === "pct" ? r2(l.unit_amount * num(e.value) / 100) : r2(num(e.value));
        return r2(one * e.bldgs.size);
    }
    function rowRetainage(l) { return l.is_retention ? 0 : r2(rowAmount(l) * (l.retainage_pct || 0) / 100); }

    function chips(l, canBill) {
        const e = ent(l);
        if (l.buildings.length === 1 && !l.is_retention) return "";
        return `<div class="vp-chips" role="group" aria-label="${esc(t("po.pickBldgs"))}">
            ${!l.is_retention && l.buildings.length > 1 ? `<button type="button" class="vp-chip vp-chip--all" data-all="${l.id}"${canBill ? "" : " disabled"}>${esc(t("po.allBldgs"))}</button>` : ""}
            ${l.buildings.map(b => {
                let dis = !canBill, note = "";
                if (l.is_retention) { const r = l.release[b] || {}; dis = dis || !r.ready; note = r.held ? money(r.held) : ""; }
                else { const p = l.unit_amount ? (l.billed_by[b] || 0) / l.unit_amount : 0; note = pct(p); dis = dis || doneB(l, b); }
                return `<button type="button" class="vp-chip" data-b="${esc(b)}" data-l="${l.id}" aria-pressed="${e.bldgs.has(b)}"${dis ? " disabled" : ""}>${esc(bl(b))}<small>${esc(note)}</small></button>`;
            }).join("")}
        </div>`;
    }

    function renderOpen() {
        const p = D.po, canBill = p.can_bill && !VP.isPreview();
        const gs = groups();
        const body = gs.map(g => `
            <tr class="vp-grp"><td colspan="${canBill ? 5 : 5}"><strong>${esc(gTitle(g))}</strong>${g.note ? ` <span class="vp-po-muted">· ${esc(g.note)}</span>` : ""}</td></tr>
            ${g.lines.map(l => {
                const e = ent(l);
                const amt = rowAmount(l);
                const share = l.current ? l.billed / l.current : 0;
                return `<tr>
                    <td><span class="vp-po-muted">${l.is_retention ? esc(t("po.retShort")) : esc(t("po.draw", { n: l.step_no || "" }))}</span><br><strong>${esc(l.description)}</strong>
                        ${l.change ? `<br><small class="vp-po-muted">${esc(t("po.changed", { orig: money(l.original_amount) }))} · ${esc(signed(l.change))}</small>` : ""}
                        ${l.is_retention ? `<br><small class="vp-po-muted">${esc(t("po.retHelp"))}</small>` : ""}
                        ${chips(l, canBill)}</td>
                    <td class="vp-num">${l.is_retention ? "" : esc(money(l.unit_amount)) + `<br><small class="vp-po-muted">${esc(t("po.retPct", { pct: l.retainage_pct }))}</small>`}</td>
                    <td class="vp-num vp-po-muted">${l.is_retention ? "" : esc(pct(share))}</td>
                    ${canBill ? `<td>${l.is_retention ? "" : `<div class="vp-pay-in">
                        <span class="vp-seg"><button type="button" data-as="pct" data-l="${l.id}" aria-pressed="${e.as === "pct"}">%</button><button type="button" data-as="amount" data-l="${l.id}" aria-pressed="${e.as === "amount"}">$</button></span>
                        <input type="text" inputmode="decimal" data-v="${l.id}" value="${esc(e.value)}" placeholder="—" aria-label="${esc(l.description)} ${esc(t("po.col.thisPeriod"))}">
                    </div><small class="vp-po-muted">${esc(t("po.perOneBldg"))}</small>`}</td>
                    <td class="vp-num"><strong data-amt="${l.id}">${amt ? esc(money(amt)) : "—"}</strong><br><small class="vp-po-muted" data-cnt="${l.id}">${e.bldgs.size > 1 ? esc(t("po.forN", { n: e.bldgs.size })) : ""}</small></td>`
                    : `<td class="vp-num">${esc(money(l.billed))}</td><td class="vp-num">${l.is_retention ? "" : esc(money(l.current - l.billed))}</td>`}
                </tr>`;
            }).join("")}`).join("");
        const head = canBill
            ? `<th>${esc(t("po.col.line"))}</th><th class="vp-num">${esc(t("po.col.perBldg"))}</th><th class="vp-num">${esc(t("po.col.billed"))}</th><th>${esc(t("po.col.thisPeriod"))}</th><th class="vp-num">${esc(t("po.col.amount"))}</th>`
            : `<th>${esc(t("po.col.line"))}</th><th class="vp-num">${esc(t("po.col.perBldg"))}</th><th class="vp-num">%</th><th class="vp-num">${esc(t("po.col.billed"))}</th><th class="vp-num">${esc(t("po.col.balance"))}</th>`;
        $("poMain").innerHTML = `<div class="card" id="bill">
            <div class="card-header"><h2 class="card-title">${esc(t(canBill ? "po.payTitle" : p.kind === "contract" ? "po.lines" : "po.items"))}</h2></div>
            ${canBill ? `<p class="vendor-profile-body vp-po-muted" style="padding-bottom:0">${esc(t("po.payIntro2"))}</p>` : ""}
            <div class="table-wrap"><table class="vp-po-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
            <p class="vp-po-warn hidden" id="poOver">${esc(t("po.over"))}</p>
            ${p.to_post ? `<p class="vendor-profile-body vp-po-muted">${esc(t("po.toPost"))}</p>` : ""}
            ${!canBill && p.waiting_on_leeward ? `<p class="vendor-profile-body vp-po-muted">${esc(t("po.waitingNote"))}</p>` : ""}
        </div>`;

        const prs = D.pay_requests.map(r => `<div class="vp-pr">
            <div><strong>${esc(t("po.req", { n: r.number }))}</strong><br><small class="vp-po-muted">${esc(t("po.reqSub", { date: VP.fmtDay(r.submitted_at), amount: money(r.gross) }))}</small>
            ${r.reject_note ? `<p class="vp-pr__note">${esc(t("po.sentBack", { note: r.reject_note }))}</p>` : ""}</div>
            <div class="vp-pr__right"><span class="vp-badge ${{ paid: "vp-badge--ok", rejected: "vp-badge--warn", approved: "vp-badge--ok" }[r.status] || "vp-badge--info"}">${esc(t("pr.status." + r.status))}</span>
            ${r.has_file ? `<button type="button" class="vp-link-btn" data-pr="${r.id}">PDF</button>` : ""}</div></div>`).join("");

        $("poSide").innerHTML = `${canBill ? `<div class="card"><div class="card-header"><h2 class="card-title">${esc(t("po.summary"))}</h2></div>
                <div class="vendor-profile-body vp-po-sum" id="poSum"></div></div>
            <div class="card"><div class="card-header"><h2 class="card-title">${esc(t("po.invoice"))}</h2></div>
                <div class="vendor-profile-body vp-stack">
                    <label class="vp-sov__field">${esc(t("po.invoiceNo"))}<input type="text" id="poInvNo" maxlength="60"></label>
                    <label class="vp-drop"><input type="file" accept="application/pdf" id="poFile" class="visually-hidden">
                        <strong id="poFileName">${esc(file ? file.name : t("po.upload"))}</strong><span id="poFileHint"></span></label>
                    <p class="vp-po-label">${esc(t("po.howPaid"))}</p>
                    <label class="vp-pay-opt is-on"><input type="radio" name="pay" checked> ${esc(t("po.check"))} <span>${esc(t("po.free"))}</span></label>
                    <label class="vp-pay-opt is-off"><input type="radio" name="pay" disabled> ${esc(t("po.deposit"))} <span>${esc(t("po.comingLate"))}</span></label>
                    <button type="button" class="auth-button" id="poSubmit">${esc(t("po.submit"))}</button>
                    <p class="auth-message hidden" id="poMsg" role="status"></p>
                    <p class="vp-po-muted" style="margin:0">${esc(t("po.submitNote"))}</p>
                </div></div>` : ""}
            <div class="card"><div class="card-header"><h2 class="card-title">${esc(t("po.payRequests"))}</h2></div>
                <div class="vendor-profile-body">${prs || `<p class="vp-po-muted">${esc(t("po.noRequests"))}</p>`}</div></div>`;
        refreshTotals();
        if (location.hash === "#bill" && canBill) { $("bill").scrollIntoView({ block: "start" }); history.replaceState(null, "", location.pathname + location.search); }
    }

    function calc() {
        const p = D.po;
        let net = 0, ret = 0, over = false;
        D.lines.forEach(l => {
            net += rowAmount(l); ret += rowRetainage(l);
            const e = entry[l.id];
            if (!l.is_retention && e && e.bldgs.size && String(e.value).trim() !== "") {
                const one = e.as === "pct" ? l.unit_amount * num(e.value) / 100 : num(e.value);
                e.bldgs.forEach(b => { if (l.unit_amount && ((l.billed_by[b] || 0) + one) / l.unit_amount > 1.0001) over = true; });
            }
        });
        net = r2(net); ret = r2(ret);
        const tax = p.kind === "manual" && p.tax_pct ? r2(net * p.tax_pct / 100) : 0;
        const gross = r2(net + tax);
        return { net, tax, gross, ret, due: r2(gross - ret), over };
    }
    function refreshTotals() {
        D.lines.forEach(l => {
            const a = rowAmount(l), e = entry[l.id];
            const ae = document.querySelector(`[data-amt="${l.id}"]`); if (ae) ae.textContent = a ? money(a) : "—";
            const ce = document.querySelector(`[data-cnt="${l.id}"]`); if (ce) ce.textContent = e && e.bldgs.size > 1 ? t("po.forN", { n: e.bldgs.size }) : "";
        });
        const x = calc(), p = D.po;
        if ($("poSum")) $("poSum").innerHTML = `<div><span>${esc(t("po.billedNow"))}</span><strong>${esc(money(x.net))}</strong></div>
            ${x.tax ? `<div><span>${esc(t("po.tax", { pct: p.tax_pct }))}</span><span>${esc(money(x.tax))}</span></div>` : ""}
            ${x.ret ? `<div><span>${esc(t("po.retHeld2"))}</span><span>−${esc(money(x.ret))}</span></div>` : ""}
            <div class="vp-po-sum__total"><span>${esc(t("po.youllBePaid"))}</span><strong>${esc(money(x.due))}</strong></div>`;
        if ($("poFileHint")) $("poFileHint").textContent = t("po.uploadHint", { total: money(x.gross) });
        if ($("poOver")) $("poOver").classList.toggle("hidden", !x.over);
    }

    async function submit() {
        if (busy) return;
        const msg = $("poMsg");
        const lines = [];
        D.lines.forEach(l => {
            const e = entry[l.id]; if (!e || !e.bldgs.size) return;
            if (l.is_retention) lines.push({ id: l.id, buildings: [...e.bldgs], entered_as: "retention" });
            else if (String(e.value).trim() !== "") lines.push({ id: l.id, buildings: [...e.bldgs], entered_as: e.as, value: e.value });
        });
        const typedNoBldg = D.lines.some(l => { const e = entry[l.id]; return e && !l.is_retention && String(e.value).trim() !== "" && !e.bldgs.size; });
        if (typedNoBldg) { VP.setMessage(msg, t("po.pickFirst"), "error"); return; }
        if (!lines.length) { VP.setMessage(msg, VP.errText("nothing_billed"), "error"); return; }
        if (!file) { VP.setMessage(msg, VP.errText("missing_file"), "error"); return; }
        busy = true; $("poSubmit").disabled = true; $("poSubmit").textContent = t("po.submitting");
        try {
            const slot = await VP.api("vendor-api", "pay_request_upload_url", { po_id: id, file_name: file.name });
            if (!slot.ok) throw slot.error;
            if (!(await VP.uploadToSlot(slot, file))) throw "upload";
            const res = await VP.api("vendor-api", "submit_pay_request", { po_id: id, invoice_number: $("poInvNo").value.trim(), path: slot.path, file_name: file.name, lines });
            if (!res.ok) throw res.error;
            Object.keys(entry).forEach(k => delete entry[k]); file = null;
            await refresh();
            const box = document.createElement("p"); box.className = "auth-message success"; box.textContent = t("po.submitted", { n: res.number });
            $("poMain").prepend(box);
        } catch (err) {
            VP.setMessage(msg, VP.errText(typeof err === "string" ? err : "generic"), "error");
            $("poSubmit").disabled = false; $("poSubmit").textContent = t("po.submit");
        } finally { busy = false; }
    }

    /* ---------- events ---------- */
    document.addEventListener("click", e => {
        let b;
        if ((b = e.target.closest("[data-c]"))) { const lid = b.dataset.c; if (openComment.has(lid)) { openComment.delete(lid); comments[lid] = ""; } else openComment.add(lid); render(); return; }
        if ((b = e.target.closest("[data-as]"))) { const l = D.lines.find(x => x.id === b.dataset.l); ent(l).as = b.dataset.as; b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); refreshTotals(); return; }
        if ((b = e.target.closest("[data-b]"))) {
            const l = D.lines.find(x => x.id === b.dataset.l), s = ent(l).bldgs, k = b.dataset.b;
            s.has(k) ? s.delete(k) : s.add(k); b.setAttribute("aria-pressed", String(s.has(k))); refreshTotals(); return;
        }
        if ((b = e.target.closest("[data-all]"))) {
            const l = D.lines.find(x => x.id === b.dataset.all), s = ent(l).bldgs;
            const open = l.buildings.filter(x => !doneB(l, x));
            const allOn = open.every(x => s.has(x));
            open.forEach(x => allOn ? s.delete(x) : s.add(x));
            b.closest(".vp-chips").querySelectorAll("[data-b]").forEach(c => c.setAttribute("aria-pressed", String(s.has(c.dataset.b))));
            refreshTotals(); return;
        }
        if ((b = e.target.closest("[data-pr]"))) {
            VP.preview({ name: "Invoice.pdf",
                getUrl: async () => { const r = await VP.api("vendor-api", "pay_request_file_url", { id: b.dataset.pr }); return r.ok ? r.url : null; },
                getDownloadUrl: async () => { const r = await VP.api("vendor-api", "pay_request_file_url", { id: b.dataset.pr, download: true }); return r.ok ? r.url : null; } });
            return;
        }
        if (e.target.id === "poAccept") accept();
        else if (e.target.id === "poSend") sendComments();
        else if (e.target.id === "poSubmit") submit();
    });
    document.addEventListener("input", e => {
        if (e.target.dataset.ct) comments[e.target.dataset.ct] = e.target.value;
        if (e.target.dataset.v) { const l = D.lines.find(x => x.id === e.target.dataset.v); ent(l).value = e.target.value; refreshTotals(); }
    });
    document.addEventListener("change", e => {
        if (e.target.id === "poFile") {
            const f = e.target.files && e.target.files[0];
            if (f && !/\.pdf$/i.test(f.name)) { VP.setMessage($("poMsg"), VP.errText("pdf_only"), "error"); e.target.value = ""; return; }
            file = f || null; $("poFileName").textContent = file ? file.name : t("po.upload");
        }
    });
    document.addEventListener("vp:lang", render);

    async function refresh() {
        const res = await VP.api("vendor-api", "po", { id });
        if (!res.ok) { showError(res.error); return; }
        D = res; render();
    }

    if (first.cached) { D = first.cached; VP.ready(); render(); }   // ready first: render may scroll to #bill
    const res = await first.fresh;
    if (!res.ok) { if (!first.cached) showError(res.error); return; }
    if (first.cached && VP.same(res, first.cached)) return;
    D = res;
    VP.ready();
    render();
})();
