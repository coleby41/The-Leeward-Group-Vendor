/* Bid invite: every scope Leeward asked about on one project (2026-12-31).
   Yes or No for each, one price per building, one proposal for all of them.
   vendor-api: invite_group, respond_group, bid_upload_url, submit_bids, file_url. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const params = new URLSearchParams(location.search), id = params.get("id") || "";
    let askNo = params.get("answer") === "no";
    if (askNo) history.replaceState(null, "", `invite.html?id=${encodeURIComponent(id)}`);

    const first = VP.swr("invite_group", { id });
    const me = await VP.requireMe();
    if (me.error) return showError(me.error);
    VP.renderShell("invites");

    let state = null, busy = false, sentNow = false;
    const typed = {};   // what they've typed, kept through re-draws: { "invite|area|code": text, notes, itemized }

    function showError(code) {
        $("pageError").textContent = VP.errText(code);
        $("pageError").classList.remove("hidden");
        VP.ready();
    }

    const YES = ["bidding", "bid_received"];
    const open = () => state.scopes.filter(s => s.can_bid);
    const yes = () => open().filter(s => YES.includes(s.status));
    const key = (s, l) => `${s.id}|${l ? `${l.area_id}|${l.cost_code}` : "total"}`;
    const price = text => {
        const c = String(text ?? "").replace(/[$,\s]/g, "");
        return c === "" ? null : /^\d+(\.\d{1,2})?$/.test(c) ? Number(c) : NaN;
    };
    const show = n => (n == null ? "" : Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }));
    const valueOf = (s, l) => typed[key(s, l)] ?? show(l ? l.amount : s.bid_amount);
    function totalOf(s) {
        if (!s.lines.length) { const n = price(valueOf(s)); return Number.isFinite(n) ? n : 0; }
        return s.lines.reduce((sum, l) => { const n = price(valueOf(s, l)); return sum + (Number.isFinite(n) ? n * (l.building_count || 1) : 0); }, 0);
    }

    function chip(s) {
        const map = {
            sent: ["warning", "status.needs"], viewed: ["warning", "status.needs"], bidding: ["info", "status.bidding"], not_bidding: ["muted", "status.not_bidding"],
            bid_received: ["success", "status.bid_received"], awarded: ["success", "status.awarded"], not_selected: ["muted", "status.not_selected"],
        };
        let [kind, label] = map[s.status] || ["muted", "status.closed"];
        if (!s.can_bid && (s.status === "sent" || s.status === "viewed")) [kind, label] = ["muted", "status.no_response"];
        return `<span class="chip chip--${kind}">${esc(t(label, { amount: VP.fmtMoney(s.bid_amount) }))}</span>`;
    }

    function renderTop() {
        const p = state.project, n = state.scopes.length;
        $("projName").textContent = p.name;
        $("projSub").textContent = [n === 1 ? state.scopes[0].name : t("inv.scopes", { n }), p.description, p.location].filter(Boolean).join(" · ");
        $("statDue").textContent = VP.fmtShort(state.due_at);
        $("statWalk").textContent = state.walkthrough_at ? VP.fmtShort(state.walkthrough_at) : "—";
        const days = VP.daysLeft(state.due_at);
        $("statDays").textContent = days == null ? "—" : String(days);

        const rows = [];
        if (p.description) rows.push([t("inv.projectRow"), esc(p.description)]);
        if (p.location) rows.push([t("invite.location"), esc(p.location)]);
        if (state.walkthrough_at) rows.push([t("stat.walk"), esc(VP.fmtDateTime(state.walkthrough_at)) + (state.walkthrough_location ? `<br>${esc(state.walkthrough_location)}` : "")]);
        if (state.questions_due_at) rows.push([t("invite.questions"), esc(VP.fmtDateTime(state.questions_due_at))]);
        rows.push([t("stat.due"), esc(VP.fmtDateTime(state.due_at))]);
        const c = state.contact || {};
        const bits = [c.name ? esc(c.name) : "", c.email ? `<a class="auth-link" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "", c.phone ? `<a class="auth-link" href="tel:${esc(String(c.phone).replace(/[^0-9+]/g, ""))}">${esc(c.phone)}</a>` : ""].filter(Boolean);
        if (bits.length) rows.push([t("invite.contact"), bits.join("<br>")]);
        $("details").innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("");

        const waiting = state.files_waiting, said = state.scopes.some(s => s.status !== "sent" && s.status !== "viewed" && s.status !== "not_bidding");
        $("files").innerHTML = state.files.map(f => `
            <div class="bid-file-row"><span class="bid-file-row-name">${esc(f.name)}</span>
                <span class="vp-file-btns"><button type="button" class="workbook-btn" data-view="${esc(f.id)}" aria-label="${esc(t("btn.view"))}: ${esc(f.name)}">${esc(t("btn.view"))}</button>
                <button type="button" class="workbook-btn workbook-btn--download" data-file="${esc(f.id)}" aria-label="${esc(t("btn.download"))}: ${esc(f.name)}">${esc(t("btn.download"))}</button></span></div>`).join("")
            + (!said ? `<p class="auth-inline-copy">${esc(t(waiting ? "inv.filesLocked" : "inv.noFiles"))}</p>`
                : waiting > 0 ? `<p class="auth-inline-copy">${esc(t(waiting === 1 ? "inv.filesMoreOne" : "inv.filesMore", { n: waiting }))}</p>`
                    : !state.files.length ? `<p class="auth-inline-copy">${esc(t("inv.noFiles"))}</p>` : "");
    }

    function renderScopes() {
        $("whichH").textContent = t(state.scopes.length === 1 ? "inv.whichOne" : "inv.which");
        const mixed = new Set(state.scopes.map(s => s.due_at)).size > 1;
        $("scopes").innerHTML = state.scopes.map(s => {
            const on = YES.includes(s.status), no = s.status === "not_bidding";
            const won = s.coi ? `<p class="auth-inline-copy"><a class="auth-link" href="project.html?id=${encodeURIComponent(state.project.id)}">${esc(t(s.coi.received_at ? "btn.openFolder" : "coi.goFolder"))} ›</a></p>` : "";
            return `<div class="vp-scope" data-scope="${esc(s.id)}">
                <div class="vp-scope__text"><h3 id="s-${esc(s.id)}">${esc(s.name)}</h3>${!s.can_bid || s.status === "bid_received" ? chip(s) : ""}
                    ${s.scope ? `<details><summary>${esc(t("inv.scopeOfWork"))}</summary><p>${esc(s.scope)}</p></details>` : ""}
                    ${mixed ? `<p class="auth-inline-copy">${esc(t("inv.due", { when: VP.fmtDateTime(s.due_at) }))}</p>` : ""}${won}
                    ${!s.can_bid && !s.ask && !["awarded", "not_selected"].includes(s.status) ? `<p class="auth-inline-copy">${esc(t("inv.closed"))}</p>` : ""}</div>
                ${s.can_bid ? `<div class="vp-yn" role="group" aria-labelledby="s-${esc(s.id)}">
                    <button type="button" class="vp-yn__btn" data-answer="bidding" aria-pressed="${on}">${esc(t("inv.yes"))}</button>
                    <button type="button" class="vp-yn__btn" data-answer="not_bidding" aria-pressed="${no}">${esc(t("inv.no"))}</button></div>` : ""}
            </div>`;
        }).join("");
        const o = open();
        if (o.length && o.every(s => s.status === "not_bidding")) say(t("inv.noneLeft"), "success");
    }

    function renderAskNo() {
        const box = $("askNo"), can = askNo && open().some(s => s.status !== "not_bidding");
        box.classList.toggle("hidden", !can);
        box.innerHTML = can ? `<h2 class="card-title" id="askNoH">${esc(t("inv.confirmNo"))}</h2><p class="auth-inline-copy">${esc(t("inv.confirmNoBody"))}</p>
            <div class="vp-yn"><button type="button" class="auth-button" id="noAll">${esc(t("inv.confirmNoYes"))}</button><button type="button" class="auth-button auth-button--secondary" id="noBack">${esc(t("inv.confirmNoBack"))}</button></div>` : "";
    }

    // Leeward picked this vendor for some of the buildings and asks if the price still works.
    let changing = "";
    function renderAsks() {
        const list = state.scopes.filter(s => s.ask), back = state.scopes.filter(s => s.sent_back && s.can_bid);
        $("asks").innerHTML = list.map(s => {
            const a = s.ask, total = a.lines.reduce((n, l) => n + Math.round(l.amount * 100) * l.building_count, 0) / 100, edit = changing === a.id;
            return `<section class="card vp-ask" data-ask="${esc(a.id)}" aria-labelledby="a-${esc(a.id)}">
                <h2 class="card-title" id="a-${esc(a.id)}">${esc(t("ask.title", { name: state.project.name }))}</h2>
                <p class="auth-inline-copy">${esc(t("ask.here", { name: s.name }))}</p>
                ${a.lines.map(l => `<dl class="vp-detail-list">
                    ${l.site_wide ? `<dt>${esc(t("ask.part"))}</dt><dd>${esc(l.area_name)}</dd>` : `<dt>${esc(t("ask.buildings"))}</dt><dd>${l.building_count} (${esc(l.area_name)})${l.building_numbers ? `<br><small>${esc(t("ask.numbers", { n: l.building_numbers }))}</small>` : ""}</dd>`}
                    <dt>${esc(t(l.site_wide ? "ask.price" : "ask.each"))}</dt><dd>${edit ? `<span class="bid-money-input"><span>$</span><input type="text" inputmode="decimal" autocomplete="off" data-new="${esc(l.area_id)}|${esc(l.cost_code)}" aria-label="${esc(t("ask.newFor", { name: l.area_name }))}" value="${esc(show(l.amount))}"></span>` : `<strong>${esc(VP.fmtMoney(l.amount))}</strong>`}</dd></dl>`).join("")}
                <p class="vp-price-total"><span>${esc(t("inv.total"))}</span><strong data-ask-total>${esc(VP.fmtMoney(total))}</strong></p>
                ${a.status === "asked" || edit ? `<h3 class="vp-ask__q">${esc(t(edit ? "ask.newQ" : "ask.q"))}</h3>` : `<p class="auth-message success" role="status">${esc(t(a.status === "works" ? "ask.saidYes" : "ask.saidNew"))}</p>`}
                <div class="vp-yn">${edit ? `<button type="button" class="auth-button" data-ask-do="send">${esc(t("ask.send"))}</button><button type="button" class="auth-button auth-button--secondary" data-ask-do="keep">${esc(t("ask.back"))}</button>`
                    : a.status === "asked" ? `<button type="button" class="auth-button" data-ask-do="yes">${esc(t("ask.yes"))}</button><button type="button" class="auth-button auth-button--secondary" data-ask-do="change">${esc(t("ask.change"))}</button>`
                    : `<button type="button" class="auth-button auth-button--secondary" data-ask-do="change">${esc(t("ask.change"))}</button>`}</div>
                <p class="auth-message hidden" data-ask-msg role="alert"></p></section>`;
        }).join("") + (back.length ? `<section class="card vp-ask" aria-labelledby="backH"><h2 class="card-title" id="backH">${esc(t("back.title"))}</h2>
            ${[...new Map(back.map(s => [s.sent_back.note, back.filter(x => x.sent_back.note === s.sent_back.note).map(x => x.name)]))].map(([note, names]) => `<p class="auth-inline-copy">${esc(names.join(", "))}</p><blockquote class="vp-quote">${esc(note)}</blockquote>`).join("")}
            <p class="auth-inline-copy">${esc(t("back.how"))}</p></section>` : "");
    }

    async function askDo(b) {
        const box = b.closest("[data-ask]"), ask = box.dataset.ask, what = b.dataset.askDo, msg = box.querySelector("[data-ask-msg]");
        if (busy) return;
        if (what === "change" || what === "keep") { changing = what === "change" ? ask : ""; renderAsks(); const i = document.querySelector(changing ? "[data-new]" : `[data-ask="${CSS.escape(ask)}"] button`); if (i) i.focus(); return; }
        const inputs = [...box.querySelectorAll("[data-new]")], bad = inputs.find(i => !(price(i.value) > 0));
        inputs.forEach(i => i.classList.remove("is-invalid"));
        if (bad) { bad.classList.add("is-invalid"); VP.setMessage(msg, VP.errText("bad_price"), "error"); bad.focus(); return; }
        busy = true; box.querySelectorAll("button").forEach(x => { x.disabled = true; });
        const res = await VP.api("vendor-api", "split_answer", { id, ask_id: ask, works: what === "yes", prices: inputs.map(i => ({ area_id: i.dataset.new.split("|")[0], cost_code: i.dataset.new.split("|")[1], amount: i.value })) });
        busy = false;
        if (res.ok || res.error === "closed") { changing = ""; await reload(); render(); VP.refreshInviteBadge(); if (!res.ok) say(VP.errText("closed"), "error"); return; }
        box.querySelectorAll("button").forEach(x => { x.disabled = false; });
        VP.setMessage(msg, VP.errText(res.error), "error");
    }

    function renderForm() {
        const list = yes(), form = $("bidForm");
        form.classList.toggle("hidden", !list.length);
        if (!list.length) return;
        const file = form.elements.file && form.elements.file.files.length ? form.elements.file : null;
        $("prices").innerHTML = list.map(s => `
            <section class="card vp-prices" aria-labelledby="p-${esc(s.id)}" data-price="${esc(s.id)}">
                <h2 class="card-title" id="p-${esc(s.id)}">${esc(t(s.lines.some(l => !l.site_wide) ? "inv.priceFor" : "inv.priceWhole", { name: s.name }))}</h2>
                ${s.lines.length ? `${s.lines.some(l => !l.site_wide) ? `<p class="auth-inline-copy">${esc(t("inv.perHint"))}</p>` : ""}${s.lines.map(l => `
                <label class="vp-price-line"><span>${esc(l.area_name)} <small>${esc(l.site_wide ? t("inv.site") : l.building_count === 1 ? t("inv.building") : t("inv.buildings", { n: l.building_count }))}${new Set(s.lines.map(x => x.cost_code)).size > 1 ? ` · ${esc(l.cost_code)} ${esc(l.description)}` : ""}</small></span>
                    <span class="bid-money-input"><span>$</span><input type="text" inputmode="decimal" autocomplete="off" data-key="${esc(key(s, l))}" value="${esc(valueOf(s, l))}"></span></label>`).join("")}`
                : `<label class="vp-price-line"><span>${esc(t("bid.amount"))}</span><span class="bid-money-input"><span>$</span><input type="text" inputmode="decimal" autocomplete="off" data-key="${esc(key(s))}" value="${esc(valueOf(s))}"></span></label>`}
                <p class="vp-scope-total"><span>${esc(t("inv.total"))}</span><strong data-total="${esc(s.id)}"></strong></p>
            </section>`).join("");
        const fix = list.some(s => s.sent_back), again = list.some(s => s.status === "bid_received"), prop = (list.find(s => s.proposal) || {}).proposal;
        $("sendCard").innerHTML = `
            <div class="card-header"><h2 class="card-title" id="sendH">${esc(t("inv.your"))}</h2></div>
            ${sentNow ? `<p class="auth-message success" role="status">${esc(t("inv.sent", { when: VP.fmtDateTime(state.due_at) }))}</p>` : ""}
            ${list.length > 1 ? `<p class="vp-price-total"><span>${esc(t("inv.grand"))}</span><strong id="grand"></strong></p>` : ""}
            <p class="auth-inline-copy">${esc(t(list.length > 1 ? "inv.oneProposal" : "inv.oneProposalOne"))}</p>
            ${prop ? `<div class="bid-file-row"><span class="bid-file-row-name">${esc(prop.file_name)}</span><button type="button" class="workbook-btn" data-view="${esc(prop.id)}">${esc(t("btn.view"))}</button></div><p class="auth-inline-copy">${esc(t("inv.sentNote"))}</p>` : ""}
            <label class="auth-field">${esc(t(fix ? "back.pdf" : "bid.pdf"))}<span id="fileSpot"></span></label>
            <label class="vp-check"><input type="checkbox" name="itemized" ${typed.itemized ? "checked" : ""}><span>${esc(t("inv.itemized"))}</span></label>
            <label class="auth-field">${esc(t("bid.notes"))}<textarea name="notes" rows="3" maxlength="2000">${esc(typed.notes ?? (list.find(s => s.bid_notes) || {}).bid_notes ?? "")}</textarea></label>
            <p class="auth-message hidden" id="sendMsg" role="alert"></p>
            <button type="submit" class="auth-button" id="sendBtn">${esc(fix ? t("back.send") : again ? t("inv.update") : list.length > 1 ? t("inv.sendAll", { n: list.length }) : t("inv.send"))}</button>`;
        const input = file || Object.assign(document.createElement("input"), { type: "file", name: "file", accept: "application/pdf,.pdf" });
        $("fileSpot").replaceWith(input);
        totals();
    }

    function totals() {
        let all = 0;
        yes().forEach(s => { const n = totalOf(s); all += n; const el = document.querySelector(`[data-total="${CSS.escape(s.id)}"]`); if (el) el.textContent = VP.fmtMoney(n); });
        if ($("grand")) $("grand").textContent = VP.fmtMoney(all);
    }

    function render() { renderTop(); renderAsks(); renderAskNo(); renderScopes(); renderForm(); }
    function say(text, type) { VP.setMessage($("answerMsg"), text, type); }
    async function reload() {
        const res = await VP.api("vendor-api", "invite_group", { id });
        if (res.ok) state = res;
        return res;
    }

    async function answer(list, focus) {
        if (busy) return;
        const back = list.filter(a => a.choice === "not_bidding").map(a => state.scopes.find(s => s.id === a.invite_id)).filter(s => s.status === "bid_received");
        if (back.length && !confirm(t("inv.withdraw", { name: back.map(s => s.name).join(", ") }))) return;
        busy = true; sentNow = false;
        document.querySelectorAll(".vp-yn button").forEach(b => { b.disabled = true; });
        say("");
        const res = await VP.api("vendor-api", "respond_group", { id, answers: list });
        const fresh = await reload();
        busy = false;
        if (res.ok) { askNo = false; back.forEach(s => Object.keys(typed).filter(k => k.startsWith(`${s.id}|`)).forEach(k => delete typed[k])); }
        render();
        if (!res.ok) say(VP.errText(res.error), "error");
        else if (!fresh.ok) say(VP.errText(fresh.error), "error");
        const el = focus && document.querySelector(focus);
        if (el) el.focus();
        VP.refreshInviteBadge();
    }

    async function send(e) {
        e.preventDefault();
        if (busy) return;
        const form = e.target, list = yes(), bad = [], msg = (c, type = "error") => VP.setMessage($("sendMsg"), c ? VP.errText(c) : "", type);
        form.querySelectorAll(".is-invalid").forEach(x => x.classList.remove("is-invalid"));
        form.querySelectorAll("[data-key]").forEach(x => { if (Number.isNaN(price(x.value))) { x.classList.add("is-invalid"); bad.push(x); } });
        if (bad.length) { msg("bad_price"); bad[0].focus(); return; }
        const empty = list.find(s => !(totalOf(s) > 0));
        if (empty) { const x = form.querySelector(`[data-price="${CSS.escape(empty.id)}"] input`); x.classList.add("is-invalid"); msg("scope_price"); x.focus(); return; }
        const file = form.elements.file.files[0];
        if (!file) { msg("missing_file"); form.elements.file.focus(); return; }
        if (!/\.pdf$/i.test(file.name)) { msg("pdf_only"); form.elements.file.focus(); return; }
        if (!form.elements.itemized.checked) { msg("not_itemized"); form.elements.itemized.focus(); return; }
        msg("");
        busy = true;
        const btn = $("sendBtn"), label = btn.textContent;
        btn.disabled = true; btn.textContent = t("bid.uploading");
        try {
            const slot = await VP.api("vendor-api", "bid_upload_url", { id: list[0].id, file_name: file.name });
            if (!slot.ok) return msg(slot.error);
            if (!(await VP.uploadToSlot(slot, file))) return msg("upload");
            btn.textContent = t("bid.sending");
            const bids = list.map(s => s.lines.length
                ? { invite_id: s.id, prices: s.lines.map(l => ({ area_id: l.area_id, cost_code: l.cost_code, amount: valueOf(s, l) })) }
                : { invite_id: s.id, amount: valueOf(s) });
            const res = await VP.api("vendor-api", "submit_bids", { id, bids, itemized: true, notes: form.elements.notes.value.trim(), path: slot.path, file_name: file.name });
            if (!res.ok) return msg(res.error);
            Object.keys(typed).forEach(k => delete typed[k]);
            form.elements.file.value = "";
            sentNow = true;
            await reload();
            render();
            $("sendCard").scrollIntoView({ block: "center" });
            VP.refreshInviteBadge();
        } finally {
            busy = false;
            if (btn.isConnected) { btn.disabled = false; btn.textContent = label; }
        }
    }

    function openFile(fileId, download) {
        const f = state.files.find(x => String(x.id) === String(fileId));
        const own = state.scopes.find(s => s.proposal && String(s.proposal.id) === String(fileId));
        const name = f ? f.name : own ? own.proposal.file_name : "", inviteId = f ? f.invite_id : own ? own.id : id;
        const sign = async dl => {
            const res = await VP.api("vendor-api", "file_url", { invite_id: inviteId, file_id: fileId, download: dl });
            if (!res.ok || !res.url) throw new Error(res.error || "generic");
            return res.url;
        };
        if (!download) { VP.preview({ name, getUrl: () => sign(false), getDownloadUrl: () => sign(true) }); return; }
        sign(true).then(url => VP.downloadUrl(url, name)).catch(err => say(VP.errText(err.message), "error"));
    }

    const res = first.cached || await first.fresh;
    if (!res.ok) return showError(res.error);
    state = res;
    render();
    $("inviteGrid").classList.remove("hidden");
    VP.ready();

    $("scopes").addEventListener("click", e => {
        const b = e.target.closest("[data-answer]");
        if (!b || b.getAttribute("aria-pressed") === "true") return;
        const sid = b.closest("[data-scope]").dataset.scope;
        answer([{ invite_id: sid, choice: b.dataset.answer }], `[data-scope="${CSS.escape(sid)}"] [data-answer="${b.dataset.answer}"]`);
    });
    $("askNo").addEventListener("click", e => {
        if (e.target.id === "noAll") answer(open().filter(s => s.status !== "not_bidding").map(s => ({ invite_id: s.id, choice: "not_bidding" })));
        if (e.target.id === "noBack") { askNo = false; renderAskNo(); document.querySelector("[data-answer]")?.focus(); }
    });
    $("asks").addEventListener("click", e => { const b = e.target.closest("[data-ask-do]"); if (b) askDo(b); });
    $("asks").addEventListener("input", e => {
        const box = e.target.closest("[data-ask]"), a = state.scopes.map(s => s.ask).find(x => x && x.id === box.dataset.ask);
        const sum = a.lines.reduce((n, l) => { const v = price(box.querySelector(`[data-new="${CSS.escape(`${l.area_id}|${l.cost_code}`)}"]`).value); return n + (v > 0 ? Math.round(v * 100) * l.building_count : 0); }, 0) / 100;
        box.querySelector("[data-ask-total]").textContent = VP.fmtMoney(sum);
    });
    $("bidForm").addEventListener("submit", send);
    $("bidForm").addEventListener("input", e => {
        if (e.target.dataset.key) { typed[e.target.dataset.key] = e.target.value; e.target.classList.remove("is-invalid"); totals(); }
        if (e.target.name === "notes") typed.notes = e.target.value;
    });
    $("bidForm").addEventListener("change", e => { if (e.target.name === "itemized") typed.itemized = e.target.checked; if (e.target.name === "itemized" || e.target.name === "file") VP.setMessage($("sendMsg"), ""); });
    document.addEventListener("click", e => {
        const dl = e.target.closest("[data-file]"), view = e.target.closest("[data-view]");
        if (dl) openFile(dl.dataset.file, true); else if (view) openFile(view.dataset.view, false);
    });
    document.addEventListener("vp:lang", render);

    // Showed the remembered copy: swap in the fresh one. What they've typed stays.
    if (first.cached) first.fresh.then(f => { if (f && f.ok && !busy && !changing && !VP.same(f, first.cached)) { state = f; render(); } });
})();
