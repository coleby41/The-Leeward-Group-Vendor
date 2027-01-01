/* One project folder: the scopes awarded on it, this project's COI PDF and
   contract. Locked (checklist only) until the contract is signed, a W-9 is
   on file and the COI is uploaded. The contract is signed right here
   (sign_contract): typed name + drawn signature + "I agree".
   A contract made with Leeward's Contract Builder (contract.generated,
   2026-11-19) is initialed page by page first (every page, contract and
   exhibits), then signed; Leeward's Project Manager signs after the vendor. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const id = new URLSearchParams(location.search).get("id") || "";

    // Remembered copy shows instantly; the server's answer (asked for right
    // away, in parallel with requireMe) replaces it when it arrives.
    const first = VP.swr("project", { id });
    let prefetch = first.cached ? Promise.resolve(first.cached) : first.fresh;
    const me = await VP.requireMe();
    if (me.error) return pageError(me.error);
    const posReq = VP.can("accounting") ? VP.swr("pos") : null;   // Billing tab, asked for alongside the project
    // The shell (top + side nav) is added after the project loads, and only
    // if it isn't locked: the locked view is a page of its own, no nav.

    let state = null;     // { project, company_coi }
    let flash = null;
    let busy = false;

    function pageError(code) {
        $("pageError").textContent = VP.errText(code);
        $("pageError").classList.remove("hidden");
        VP.ready();
    }

    async function load() {
        const res = prefetch ? await prefetch : await VP.api("vendor-api", "project", { id });
        prefetch = null;
        if (!res.ok) { pageError(res.error); return false; }
        state = res;
        return true;
    }


    const check = ok => ok
        ? `<span class="chip chip--success">${esc(t("lock.done"))}</span>`
        : `<span class="chip chip--warning">${esc(t("lock.todo"))}</span>`;

    function contractActions(k) {
        if (k.status === "to_sign" && k.file) return `
            <button type="button" class="workbook-btn" style="flex:0 0 auto" data-view="${esc(k.file.id)}">${esc(t("contract.read"))}</button>
            <button type="button" class="auth-button auth-button--sm" style="flex:0 0 auto;margin:0" data-sign="1">${esc(t("lock.signBtn"))}</button>`;
        const f = k.countersigned_file || k.signed_file || k.file;
        if (k.status === "signed" && f) return `
            <button type="button" class="workbook-btn" style="flex:0 0 auto" data-view="${esc(f.id)}">${esc(t("btn.view"))}</button>
            <button type="button" class="workbook-btn workbook-btn--download" style="flex:0 0 auto" data-file="${esc(f.id)}">${esc(t("btn.download"))}</button>`;
        return "";
    }

    function contractLine(k) {
        if (k.status === "signed" && k.countersigned_file) return t("contract.bothSigned", { date: VP.fmtDay(k.countersigned_at) });
        if (k.status === "signed") return (k.signed_in_portal && k.signer_name
            ? t("contract.signedBy", { name: k.signer_name, date: VP.fmtDay(k.signed_at) })
            : t("contract.signed", { date: VP.fmtDay(k.signed_at) })) + (k.generated ? ` ${t("contract.leewardNext")}` : "");
        if (k.status === "to_sign") return t("contract.toSign");
        if (k.status === "not_needed") return t("contract.notNeeded");
        return t("lock.contractWaiting");
    }

    /* ---------- Locked view (2026-11-10 redesign) ----------
       Inside the normal portal (top bar + tabs). Navy header with a
       progress ring, then one step per requirement: green check = done,
       the first open one is highlighted with what to do (sign, go to the
       profile for a W-9, or drop the COI PDF right here). Then what opens
       once everything is in. */
    const ICON_OK = `<svg class="vp-step__icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#2E9E6B"/><path d="M7 12.4l3.3 3.3L17.2 8.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const ICON_LOCK = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`;
    const ICON_DOC = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><path d="M14 3v6h6"></path></svg>`;
    const ICON_WAIT = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 7v5l3 2"></path></svg>`;

    // The project's COI template (posted by Leeward staff on the project's Bid Invites page).
    // With a template: a row with View + Download. Without one: a clear notice, and the
    // COI upload stays closed until staff post it (vendor-api enforces this too).
    function templateBox(tpl) {
        if (!tpl) return `
            <div class="vp-tpl vp-tpl--missing" role="status">
                <span class="vp-tpl__icon">${ICON_WAIT}</span>
                <div class="vp-tpl__text">
                    <strong>${esc(t("lock.noTplTitle"))}</strong>
                    <span>${esc(t("lock.noTplBody"))}</span>
                </div>
            </div>`;
        // Template posted: the 4 steps, in order (2026-11-10), then the note
        // that Leeward can send back paperwork that doesn't meet them.
        const li = (n, title, body, extra) => `
                <li class="vp-coisteps__item">
                    <span class="vp-coisteps__num" aria-hidden="true">${n}</span>
                    <div class="vp-coisteps__text"><strong>${esc(title)}</strong><span>${esc(body)}</span>${extra || ""}</div>
                </li>`;
        return `
            <div class="vp-tpl vp-tpl--steps">
                <ol class="vp-coisteps" aria-label="${esc(t("coiSteps.label"))}">
                    ${li(1, t("coiSteps.s1"), t("coiSteps.s1b"), `
                        <div class="vp-coisteps__file">
                            <span class="vp-tpl__icon">${ICON_DOC}</span>
                            <span class="vp-coisteps__name">${esc(tpl.name)}</span>
                            <span class="vp-tpl__actions">
                                <button type="button" class="workbook-btn" data-view="${esc(tpl.id)}">${esc(t("btn.view"))}</button>
                                <button type="button" class="workbook-btn workbook-btn--download" data-file="${esc(tpl.id)}">${esc(t("btn.download"))}</button>
                            </span>
                        </div>`)}
                    ${li(2, t("coiSteps.s2"), t("coiSteps.s2b"))}
                    ${li(3, t("coiSteps.s3"), t("coiSteps.s3b"))}
                    ${li(4, t("coiSteps.s4"), t("coiSteps.s4b"))}
                </ol>
                <p class="vp-coisteps__note">${esc(t("coiSteps.reserve"))}</p>
            </div>`;
    }

    const ICON_UP = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"></path><path d="M7 9l5-5 5 5"></path><path d="M4 20h16"></path></svg>`;

    function step(done, current, num, title, help, actions, extra) {
        return `<li class="vp-step ${current ? "is-current" : ""}">
            <div class="vp-step__row">
                ${done ? ICON_OK : `<span class="vp-step__num" aria-hidden="true">${num}</span>`}
                <div class="vp-step__text">
                    <h2 class="vp-step__title">${esc(title)}<span class="hidden"> — ${esc(t(done ? "lock.ready" : "lock.notReady"))}</span></h2>
                    ${help ? `<p class="vp-step__help">${esc(help)}</p>` : ""}
                </div>
                <div class="vp-step__actions">${actions || ""}</div>
            </div>
            ${extra || ""}
        </li>`;
    }

    function renderLock(f) {
        const p = state.project;
        const c = p.checklist;
        const k = p.contract;
        const coi = p.coi;
        const tpl = p.coi_template;
        const exempt = state.company_coi.exempt && !coi.needed;
        const done = [c.contract, c.w9, c.coi];
        const doneCount = done.filter(Boolean).length;
        const left = 3 - doneCount;
        // Highlight the first step the vendor can act on (none when waiting on Leeward).
        const waiting = VP.waitingOnLeeward(p);
        const mine = VP.myTodo(p);
        const current = [mine.sign || mine.proposal, mine.w9, mine.coi].indexOf(true);
        // Someone else at their company handles this step (2026-12-29).
        const other = role => t("lock.otherRole", { role: VP.roleName(role) });
        // Leeward's review (2026-11-10): returned items carry a note; once
        // everything is in, the project waits on Leeward's approval.
        const review = p.review || { status: "open", returned: {} };
        const inReview = review.status === "in_review";
        const ret = key => review.returned && review.returned[key] != null
            ? `<p class="vp-returned" role="alert"><strong>${esc(t("lock.returnedTitle"))}</strong>${review.returned[key] ? ` ${esc(review.returned[key])}` : ""}</p>` : "";

        // 1. Contract. Leeward may first ask for the proposal to put in it
        //    (Contract Builder › Exhibit E, 2026-12-11): drop the PDF right here.
        const pr = p.proposal_request;
        const contractHelp = c.contract ? contractLine(k) : pr ? t("proposal.help") : (k.status === "to_sign" ? t("lock.fixContract") : t("lock.contractWaiting"));
        const s1 = step(c.contract, current === 0, 1, t("lock.contract"), !c.contract && !waiting && !VP.can("bidding") ? other("bidding") : contractHelp, contractActions(k), ret("contract") + (pr && VP.can("bidding") ? proposalForm(pr) : ""));

        // 2. W-9
        const s2 = step(c.w9, current === 1, 2, t("lock.w9"), !c.w9 && !VP.can("company") ? other("company") : t(c.w9 ? "lock.w9Done" : "lock.fixW9"),
            c.w9 || !VP.can("company") ? "" : `<a class="auth-button auth-button--sm" href="profile.html">${esc(t("lock.w9Btn"))}</a>`, ret("w9"));

        // 3. COI for this project
        let s3;
        if (c.coi) {
            const help = coi.file ? t("project.coiUploaded", { date: VP.fmtDay(coi.file.uploaded_at) }) : (exempt ? t("project.coiExempt") : "");
            const actions = coi.file ? `
                <button type="button" class="workbook-btn" data-view="${esc(coi.file.id)}">${esc(t("btn.view"))}</button>
                <button type="button" class="workbook-btn workbook-btn--download" data-file="${esc(coi.file.id)}">${esc(t("btn.download"))}</button>` : "";
            s3 = step(true, false, 3, t("lock.coi"), help, actions);
        } else if (!VP.can("company")) {
            s3 = step(false, false, 3, t("lock.coi"), other("company"), "");
        } else {
            // No template yet → no upload form, just the notice.
            const upload = ret("coi") + templateBox(tpl) + (tpl ? `
                <form id="coiForm" novalidate>
                    <label class="vp-drop" id="coiDrop">
                        <span class="vp-drop__icon">${ICON_UP}</span>
                        <span class="vp-drop__title">${VP.tHtml("lock.dropHtml")}</span>
                        <span class="vp-drop__hint">${esc(t("lock.dropHint"))}</span>
                        <span class="vp-drop__file hidden" id="coiFileName"></span>
                        <input type="file" name="file" accept="application/pdf,.pdf" aria-label="${esc(t("coi.file"))}">
                    </label>
                    <p class="auth-message hidden" id="coiMessage" role="alert"></p>
                    <button type="submit" class="auth-button" id="coiUploadBtn">${esc(t("project.coiUpload"))}</button>
                </form>` : "");
            s3 = step(false, current === 2, 3, t("lock.coi"), t(tpl ? "lock.fixCoi" : "lock.fixCoiNoTpl"), "", upload);
        }

        $("lockView").innerHTML = `
            <div class="vp-lockv">
                <a class="vp-back" href="projects.html">← ${esc(t("project.back"))}</a>
                <section class="vp-lockhead">
                    <div class="vp-ring" role="img" aria-label="${esc(t("lock.progress", { n: doneCount, total: 3 }))}" style="background: conic-gradient(#3FB37F 0 ${doneCount / 3 * 100}%, rgba(255,255,255,.18) ${doneCount / 3 * 100}% 100%)">
                        <span><strong>${doneCount}/3</strong><small>${esc(t("lock.readyWord"))}</small></span>
                    </div>
                    <div class="vp-lockhead__text">
                        <p class="vp-lockhead__eyebrow">${esc(p.name || "")}</p>
                        <h1>${esc(inReview ? t("lock.headReview") : waiting ? t("lock.headWaiting") : t(left === 1 ? "lock.headOne" : "lock.headMany", { n: left }))}</h1>
                        <p>${esc(t(inReview ? "lock.bodyReview" : waiting ? "lock.bodyWaiting" : "lock.body"))}</p>
                        ${(inReview || waiting) && VP.can("bidding", "company") ? updateBox(review) : ""}
                    </div>
                </section>
                ${f ? `<p class="auth-message ${f.type}" role="status">${esc(f.text)}</p>` : ""}
                ${review.note && !inReview ? `<div class="vp-returned vp-returned--note"><strong>${esc(t("lock.noteTitle"))}</strong> ${esc(review.note)}</div>` : ""}
                <ol class="vp-steps">${s1}${s2}${s3}</ol>
                <section class="vp-unlocks" aria-labelledby="unlocksTitle">
                    <h2 id="unlocksTitle">${esc(t("lock.unlocks"))}</h2>
                    <ul><li>${ICON_LOCK}${esc(t("lock.unlockScope"))}</li><li>${ICON_LOCK}${esc(t("lock.unlockDocs"))}</li><li>${ICON_LOCK}${esc(t("lock.unlockContacts"))}</li></ul>
                </section>
            </div>`;
        wireDrop();
        wireProposal();
        $("reqUpdateBtn")?.addEventListener("click", requestUpdate);
    }

    // "Request an update" (2026-12-10): when the vendor has nothing left to do
    // and is waiting on Leeward. Rings the bell for their Leeward contacts;
    // once a day per project (vendor-api "request_update").
    const UPDATE_REQUEST_MS = 24 * 3600 * 1000;
    function updateBox(review) {
        const asked = review.update_requested_at;
        if (asked && Date.now() - new Date(asked).getTime() < UPDATE_REQUEST_MS) {
            return `<div class="vp-update"><span class="vp-update__done" role="status">${esc(t("lock.updateSent", { date: VP.fmtDay(asked) }))}</span></div>`;
        }
        return `<div class="vp-update">
            <span class="vp-update__wrap">
                <button type="button" class="vp-update__btn" id="reqUpdateBtn" aria-describedby="reqUpdateTip">${esc(t("lock.updateBtn"))}</button>
                <span class="vp-update__tip" id="reqUpdateTip">${esc(t("lock.updateHelp"))}</span>
            </span>
        </div>`;
    }

    async function requestUpdate() {
        if (busy) return;
        const btn = $("reqUpdateBtn");
        busy = true;
        btn.disabled = true; btn.textContent = t("lock.updateSending");
        try {
            const res = await VP.api("vendor-api", "request_update", { project_id: id });
            if (!res.ok) {
                if (res.error === "already_open") { await load(); renderAll(); return; }
                flash = { text: VP.errText(res.error), type: "error" };
            } else {
                state.project.review = { ...(state.project.review || {}), update_requested_at: res.update_requested_at };
                flash = { text: t(res.already ? "lock.updateAlready" : "lock.updateDone"), type: "success" };
            }
            renderAll();
        } finally { busy = false; }
    }

    /* ---------- Proposal for the contract (2026-12-11) ---------- */
    function proposalForm(pr) {
        return `
            <form id="propForm" novalidate>
                <p class="vp-step__help" style="margin:0 0 10px">${esc(t("proposal.asked", { date: VP.fmtDay(pr.reminded_at || pr.requested_at) }))}</p>
                <label class="vp-drop" id="propDrop">
                    <span class="vp-drop__icon">${ICON_UP}</span>
                    <span class="vp-drop__title">${VP.tHtml("proposal.dropHtml")}</span>
                    <span class="vp-drop__hint">${esc(t("lock.dropHint"))}</span>
                    <span class="vp-drop__file hidden" id="propFileName"></span>
                    <input type="file" name="file" accept="application/pdf,.pdf" aria-label="${esc(t("proposal.file"))}">
                </label>
                <p class="auth-message hidden" id="propMessage" role="alert"></p>
                <button type="submit" class="auth-button" id="propUploadBtn">${esc(t("proposal.upload"))}</button>
            </form>`;
    }

    function wireProposal() {
        const form = $("propForm");
        if (!form) return;
        form.addEventListener("submit", uploadProposal);
        const drop = $("propDrop");
        const input = form.elements.file;
        const show = () => {
            const name = input.files[0]?.name || "";
            $("propFileName").textContent = name;
            $("propFileName").classList.toggle("hidden", !name);
        };
        input.addEventListener("change", show);
        ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("is-over"); }));
        ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("is-over"); }));
        drop.addEventListener("drop", e => {
            if (e.dataTransfer?.files?.length) { input.files = e.dataTransfer.files; show(); }
        });
    }

    async function uploadProposal(e) {
        e.preventDefault();
        if (busy) return;
        const form = $("propForm"), msg = $("propMessage");
        const file = form.elements.file.files[0];
        if (!file) { VP.markFields(form, ["file"]); VP.setMessage(msg, VP.errText("missing_file"), "error"); return; }
        if (!/\.pdf$/i.test(file.name)) { VP.markFields(form, ["file"]); VP.setMessage(msg, VP.errText("pdf_only"), "error"); return; }
        VP.markFields(form, []);
        VP.setMessage(msg, "");
        busy = true;
        const btn = $("propUploadBtn");
        btn.disabled = true; btn.textContent = t("docs.uploading");
        try {
            const slot = await VP.api("vendor-api", "proposal_upload_url", { project_id: id, file_name: file.name });
            if (!slot.ok) { VP.setMessage(msg, VP.errText(slot.error), "error"); return; }
            if (!(await VP.uploadToSlot(slot, file))) { VP.setMessage(msg, VP.errText("upload"), "error"); return; }
            const res = await VP.api("vendor-api", "save_proposal", { project_id: id, path: slot.path, file_name: file.name });
            if (!res.ok) { VP.setMessage(msg, VP.errText(res.error), "error"); return; }
            await load();
            flash = { text: t("proposal.done"), type: "success" };
            renderAll();
            VP.refreshInviteBadge();
        } finally {
            busy = false;
            if (document.body.contains(btn)) { btn.disabled = false; btn.textContent = t("proposal.upload"); }
        }
    }

    // The COI drop area: click to choose, or drag a PDF onto it.
    function wireDrop() {
        const form = $("coiForm");
        if (!form) return;
        form.addEventListener("submit", upload);
        const drop = $("coiDrop");
        const input = form.elements.file;
        const show = () => {
            const name = input.files[0]?.name || "";
            $("coiFileName").textContent = name;
            $("coiFileName").classList.toggle("hidden", !name);
        };
        input.addEventListener("change", show);
        ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("is-over"); }));
        ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("is-over"); }));
        drop.addEventListener("drop", e => {
            if (e.dataTransfer?.files?.length) { input.files = e.dataTransfer.files; show(); }
        });
    }

    /* ---------- Open project: four tabs, no cards (2026-12-10) ----------
       Overview · Billing · Files · Schedule. The tab is in the address
       (?tab=schedule) so emails and links can open one directly. */
    // Each role gets only its own tabs (2026-12-29); the account holder, all.
    const TABS = ["overview", "billing", "files", "schedule"];
    const MINE = { bidding: ["overview"], accounting: ["billing"], company: ["files"], field: ["files"] }[me.user.access] || TABS;
    let tab = new URLSearchParams(location.search).get("tab");
    if (!MINE.includes(tab)) tab = MINE[0];
    let billing = null;   // vendor-api "pos" for this project, loaded once

    function showTab(next) {
        tab = MINE.includes(next) ? next : MINE[0];
        TABS.forEach(k => {
            const on = k === tab;
            const btn = $(`tab-${k}`);
            btn.setAttribute("aria-selected", String(on));
            btn.tabIndex = on ? 0 : -1;
            btn.classList.toggle("is-on", on);
            btn.classList.toggle("hidden", !MINE.includes(k));
            $(`panel-${k}`).classList.toggle("hidden", !on);
        });
        const url = new URL(location.href);
        if (tab === MINE[0]) url.searchParams.delete("tab"); else url.searchParams.set("tab", tab);
        history.replaceState(null, "", url);
        if (tab === "billing") loadBilling();
    }

    function badge(el, text) {
        $(el).textContent = text || "";
        $(el).classList.toggle("hidden", !text);
    }

    function renderHead() {
        const p = state.project;
        $("projName").textContent = p.name;
        $("projSub").textContent = p.location || "";
        const amounts = p.scopes.map(sc => sc.amount).filter(a => a != null && a !== "");
        const total = amounts.reduce((sum, a) => sum + Number(a), 0);
        $("projGlass").innerHTML = amounts.length
            ? `<div class="vp-glass"><p class="vp-glass__label">${esc(t("project.contractValue"))}</p><p class="vp-glass__value">${esc(VP.fmtMoney(total))}</p></div>` : "";
    }

    // The newest certificate Leeward checked, for the "expires" lines.
    // With all four coverages: gl_expires_on here = the day the first one ends.
    function latestCert() {
        const s = VP.coiStatus(state.project, { coi_exempt: state.company_coi.exempt });
        return ["covered", "expiring", "expired"].includes(s.key) && s.until && s.file ? { file_id: s.file.id, gl_expires_on: s.until } : null;
    }
    const daysUntil = day => Math.round((new Date(`${day}T12:00:00`) - new Date()) / 86400000);
    const changes = () => (state.project.schedule && state.project.schedule.changes) || [];

    function attentionItems() {
        const p = state.project;
        const items = [];
        if (p.contract.status === "to_sign" && VP.can("bidding")) items.push({ title: t("att.sign"), sub: t("att.signSub"), sign: true });
        if (p.coi.needed && !state.company_coi.exempt) items.push({ title: t("att.coiNeeded"), sub: t("att.coiNeededSub"), href: "coi.html" });
        else {
            const cert = latestCert();
            if (cert && !state.company_coi.exempt && daysUntil(cert.gl_expires_on) <= 30) items.push({ title: t("att.coiExpiring", { date: VP.fmtDay(cert.gl_expires_on) }), sub: t("att.coiExpiringSub"), href: "coi.html" });
        }
        if (changes().length) items.push({ title: t("att.dates"), sub: t("att.datesSub"), go: "schedule" });
        if (billing && billing.some(po => po.needs_you)) items.push({ title: t("att.po"), sub: t("att.poSub"), go: "billing" });
        return items;
    }

    function renderAttention() {
        const items = attentionItems();
        $("attnSec").classList.toggle("hidden", !items.length);
        $("attnBody").innerHTML = items.map(a => a.href ? `
            <a class="vp-row vp-row--link" href="${esc(a.href)}">
                <span class="vp-row__text"><strong>${esc(a.title)}</strong><small>${esc(a.sub)}</small></span>
                <span class="vp-row__go">${esc(t("att.open"))}</span>
            </a>` : `
            <button type="button" class="vp-row vp-row--link" ${a.sign ? 'data-sign="1"' : `data-goto="${a.go}"`}>
                <span class="vp-row__text"><strong>${esc(a.title)}</strong><small>${esc(a.sub)}</small></span>
                <span class="vp-row__go">${esc(t("att.open"))}</span>
            </button>`).join("");
    }

    function renderScopes() {
        const p = state.project;
        $("scopesBody").innerHTML = p.scopes.map(sc => `
            <div class="vp-row">
                <span class="vp-row__text"><strong>${esc(sc.name || t("project.addedScope"))}</strong><small>${esc(t("project.awarded"))} ${esc(VP.fmtDay(sc.awarded_at))}</small></span>
                <span class="vp-row__end"><strong>${sc.amount != null && sc.amount !== "" ? esc(VP.fmtMoney(sc.amount)) : ""}</strong>
                ${sc.proposal ? `<button type="button" class="vp-linkbtn" data-view="${esc(sc.proposal.id)}">${esc(t("ov.proposal"))}</button>` : ""}</span>
            </div>`).join("");
    }

    const fmtRange = (a, b) => (a && b && a !== b) ? `${VP.fmtDay(a, false)} – ${VP.fmtDay(b, false)}` : VP.fmtDay(b || a, false);

    function renderNext() {
        const rows = ((state.project.schedule && state.project.schedule.rows) || []).filter(r => r.role === "mine" || r.role === "inspection");
        const today = new Date().toISOString().slice(0, 10);
        const upcoming = rows.filter(r => r.end >= today).sort((a, b) => String(a.start || a.end).localeCompare(String(b.start || b.end))).slice(0, 3);
        $("nextBody").innerHTML = upcoming.length
            ? upcoming.map(r => `<div class="vp-row"><span class="vp-row__text"><strong>${esc(r.name)}</strong>${r.role === "inspection" ? `<small>${esc(t("sch.insp"))}</small>` : ""}</span><span class="vp-row__end vp-muted">${esc(fmtRange(r.start, r.end))}</span></div>`).join("")
            : `<p class="vp-empty">${esc(t("ov.noDates"))}</p>`;
    }

    function renderNotes() {
        const n = state.project.notes || { items: [] };
        $("notesBody").innerHTML = n.items.length
            ? n.items.map(x => `<div class="vp-note"><span class="vp-tag">${esc(x.tag)}</span><span>${esc(x.text)}</span></div>`).join("") +
              (n.updated_at ? `<p class="vp-small">${esc(t("ov.notesUpdated", { date: VP.fmtDay(n.updated_at) }))}</p>` : "")
            : `<p class="vp-empty">${esc(t("ov.noNotes"))}</p>`;
    }

    function renderPaperwork() {
        const p = state.project;
        const k = p.contract;
        const kFile = k.countersigned_file || k.signed_file || k.file;
        const cert = latestCert();
        const coiFile = cert ? { id: cert.file_id } : p.coi.file;
        const coiLine = state.company_coi.exempt && !p.coi.needed ? t("pw.exempt")
            : cert ? t(daysUntil(cert.gl_expires_on) <= 30 ? "pw.coiExpires" : "pw.coiTo", { date: VP.fmtDay(cert.gl_expires_on) })
            : p.coi.file ? t("pw.coiPending") : t("pw.missing");
        const warn = cert && daysUntil(cert.gl_expires_on) <= 30;
        const line = (label, sub, fileId, isWarn) => `
            <div class="vp-row">
                <span class="vp-row__text"><strong>${esc(label)}</strong><small class="${isWarn ? "vp-warn" : ""}">${esc(sub)}</small></span>
                ${fileId ? `<button type="button" class="vp-linkbtn" data-view="${esc(fileId)}">${esc(t("btn.view"))}</button>` : ""}
            </div>`;
        $("pwBody").innerHTML =
            (k.status === "waiting" ? "" : line(t("pw.contract"), contractLine(k), kFile && kFile.id)) + (!VP.can("company") ? "" :
            line(t("pw.w9"), p.checklist.w9 ? t("pw.onFile") : t("pw.missing"), null) +
            line(t("pw.coi"), coiLine, coiFile && coiFile.id, warn));
    }

    // 2026-12-13: project contacts staff set on the staff portal's Project
    // Overview (notes.contacts: role / name / email-or-phone) come first, then
    // each scope's Leeward contact, with repeats dropped.
    function contactLinksHtml(phone, email) {
        const tel = phone ? `<a href="tel:${esc(String(phone).replace(/[^\d+]/g, ""))}">${esc(phone)}</a>` : "";
        const mail = email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : "";
        return [tel, mail].filter(Boolean).join(" · ");
    }

    function renderContacts() {
        const seen = new Set();
        const people = [];
        const add = (key, html) => { key = (key || "").toLowerCase().trim(); if (!key || seen.has(key)) return; seen.add(key); people.push(html); };

        ((state.project.notes && state.project.notes.contacts) || []).forEach(c => {
            const reach = String(c.reach || "").trim();
            const isEmail = reach.includes("@");
            add(reach || c.name, `
            <div class="vp-row vp-row--stack">
                <span><strong>${esc(c.name || reach)}</strong>${c.role ? ` <small class="vp-muted">${esc(c.role)}</small>` : ""}</span>
                ${reach ? `<span class="vp-contact-links">${contactLinksHtml(isEmail ? "" : reach, isEmail ? reach : "")}</span>` : ""}
            </div>`);
        });

        state.project.scopes.filter(sc => sc.contact_name || sc.contact_email).forEach(sc => {
            add(sc.contact_email || sc.contact_phone || sc.contact_name, `
            <div class="vp-row vp-row--stack">
                <strong>${esc(sc.contact_name || sc.contact_email)}</strong>
                <span class="vp-contact-links">${contactLinksHtml(sc.contact_phone, sc.contact_email)}</span>
            </div>`);
        });

        $("contactsBody").innerHTML = people.length ? people.join("") : `<p class="vp-empty">${esc(t("ov.noContacts"))}</p>`;
    }

    /* ---------- Billing tab: this project's purchase orders ---------- */
    async function loadBilling() {
        if (billing) return;
        const take = res => {
            billing = res.ok ? (res.pos || []).filter(po => !po.built && String(po.project_id) === String(id)) : [];
            renderBilling();
            renderAttention();
            badge("badgeBilling", billing.filter(po => po.needs_you).length ? String(billing.filter(po => po.needs_you).length) : "");
        };
        const known = posReq.cached;   // remembered copy first, then the fresh one
        if (known) take(known);
        else $("billingBody").innerHTML = `<p class="vp-empty">${esc(t("bill.loading"))}</p>`;
        const res = await posReq.fresh;
        if (!known || (res.ok && !VP.same(res, known))) take(res);
    }

    function renderBilling() {
        if (!billing) return;
        if (!billing.length) { $("billingBody").innerHTML = ""; document.dispatchEvent(new CustomEvent("vp:oldbilling")); return; }   // billing.js has the POs for each building
        // Schedules of values on their way to being POs, then any older POs that are still billing line by line.
        const all = billing, sovs = all.filter(po => po.status === "sov_sent" || po.to_post);
        const sovHtml = sovs.length ? `<section class="vp-sec"><h2>${esc(t("b2.sov"))}</h2>${sovs.map(po => `
                <a class="vp-row vp-row--link" href="po.html?id=${encodeURIComponent(po.id)}"><span class="vp-row__text"><strong>${esc(po.title || po.po_number || "")} · ${esc(VP.fmtMoney(po.current))}</strong><small>${esc(t(po.to_post ? "b2.sovOk" : "b2.sovSent"))}</small></span>
                    <span class="vp-row__end">${po.needs_you ? `<span class="vp-tag vp-tag--warn">${esc(t("bill.needsYou"))}</span>` : ""}<span class="vp-row__go">${esc(t("bill.open"))} ›</span></span></a>`).join("")}</section>` : "";
        const old = all.filter(po => !sovs.includes(po));
        document.dispatchEvent(new CustomEvent("vp:oldbilling"));
        if (!old.length) { $("billingBody").innerHTML = sovHtml; return; }
        const sum = key => old.reduce((s, po) => s + Number(po[key] || 0), 0);
        const stat = (label, value) => `<div class="vp-stat"><span>${esc(label)}</span><strong>${esc(VP.fmtMoney(value))}</strong></div>`;
        $("billingBody").innerHTML = sovHtml + `
            <div class="vp-stats">${stat(t("bill.value"), sum("current"))}${stat(t("bill.billed"), sum("billed"))}${stat(t("bill.paid"), sum("paid"))}${stat(t("bill.held"), sum("retainage_held"))}</div>
            <section class="vp-sec"><h2>${esc(t("bill.pos"))}</h2>
                ${old.map(po => `
                <a class="vp-row vp-row--link" href="po.html?id=${encodeURIComponent(po.id)}">
                    <span class="vp-row__text"><strong>${esc(t("po.poLabel"))} ${esc(po.po_number || "")}${po.title ? ` · ${esc(po.title)}` : ""}</strong>
                        <small>${esc(VP.fmtMoney(po.billed))} / ${esc(VP.fmtMoney(po.current))}${po.open_requests ? ` · ${esc(t("bill.withLeeward", { n: po.open_requests }))}` : ""}</small></span>
                    <span class="vp-row__end">${po.needs_you ? `<span class="vp-tag vp-tag--warn">${esc(t("bill.needsYou"))}</span>` : ""}<span class="vp-row__go">${esc(t("bill.open"))} ›</span></span>
                </a>`).join("")}
            </section>`;
    }

    /* ---------- Files tab: your paperwork (shared files: project-files-shared.js) ---------- */
    function certRows(c) {
        const certs = (c.certificates || []).filter(x => x.file_id);
        if (!certs.length && c.file) certs.push({ file_id: c.file.id, name: c.file.name, uploaded_at: c.file.uploaded_at, status: "pending" });
        const tagFor = x => x.status === "verified" ? `<span class="vp-tag vp-tag--ok">${esc(t("cert.verified"))}</span>`
            : x.status === "rejected" ? `<span class="vp-tag vp-tag--bad">${esc(t("cert.rejected"))}</span>`
            : `<span class="vp-tag">${esc(t("cert.pending"))}</span>`;
        const dates = x => {
            const range = k => x[`${k}_effective_on`] && x[`${k}_expires_on`] ? `${VP.fmtDay(x[`${k}_effective_on`])} – ${VP.fmtDay(x[`${k}_expires_on`])}` : "";
            const keys = VP.COI_LINES.filter(range);
            if (!keys.length) return t("cert.noDates");
            if (keys.length === VP.COI_LINES.length && keys.every(k => range(k) === range("gl"))) return `${t("cd.all")} ${range("gl")}`;
            return keys.map(k => `${t(`cd.${k}Short`)} ${range(k)}`).join(" · ");
        };
        return certs.map(x => fileRow(x.name || t("project.coiTitle"), `${dates(x)}${x.reject_reason ? ` · ${x.reject_reason}` : ""}`, x.file_id, tagFor(x))).join("");
    }

    function fileRow(name, sub, fileId, tagHtml) {
        return `<div class="vp-row vp-file">
            <span class="vp-row__text"><strong>${esc(name)} ${tagHtml || ""}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
            <span class="vp-row__end"><button type="button" class="vp-linkbtn" data-view="${esc(fileId)}">${esc(t("btn.view"))}</button><button type="button" class="vp-linkbtn" data-file="${esc(fileId)}">${esc(t("btn.download"))}</button></span>
        </div>`;
    }

    function renderDocs() {
        const p = state.project;
        const c = p.coi;
        const k = p.contract;
        const tpl = p.coi_template;
        const exempt = state.company_coi.exempt && !c.needed;
        const kFile = k.countersigned_file || k.signed_file || k.file;
        $("docsBody").innerHTML = `
            ${kFile ? fileRow(kFile.name || t("files.contract"), contractLine(k), kFile.id) : ""}
            ${exempt ? `<div class="vp-row"><span class="vp-row__text"><strong>${esc(t("project.coiTitle"))}</strong><small>${esc(t("project.coiExempt"))}</small></span></div>` : certRows(c)}
            <div class="vp-row"><span class="vp-row__text"><strong>${esc(t("pw.w9"))}</strong><small>${esc(p.checklist.w9 ? t("files.w9Sub") : t("pw.missing"))}</small></span><a class="vp-linkbtn" href="profile.html">${esc(t("home2.profile"))} ›</a></div>
            ${tpl ? fileRow(tpl.name || t("files.template"), t("files.templateSub"), tpl.id) : ""}
            ${flash ? `<p class="auth-message ${flash.type}" role="status">${esc(flash.text)}</p>` : ""}`;
        flash = null;
    }

    /* ---------- Schedule tab: read-only timeline ---------- */
    const DAY = 86400000;
    const toDate = s => new Date(`${s}T12:00:00`);
    function renderSchedule() {
        const sch = state.project.schedule || { rows: [], changes: [] };
        const rows = sch.rows || [];
        badge("badgeSchedule", changes().length ? String(changes().length) : "");
        if (!rows.length) {
            $("scheduleBody").innerHTML = `<section class="vp-sec"><h2>${esc(t("sch.title"))}</h2><p class="vp-empty">${esc(t("sch.empty"))}</p></section>`;
            return;
        }
        // Range: whole weeks (Monday start) around every row, plus today if close.
        const starts = rows.map(r => toDate(r.start || r.end));
        const ends = rows.map(r => toDate(r.end));
        let min = new Date(Math.min(...starts)), max = new Date(Math.max(...ends));
        min = new Date(min.getTime() - ((min.getDay() + 6) % 7) * DAY);
        max = new Date(max.getTime() + 7 * DAY);
        const span = Math.max(7, Math.round((max - min) / DAY));
        const pct = d => `${Math.max(0, Math.min(100, ((d - min) / DAY) / span * 100)).toFixed(2)}%`;
        const weeks = [];
        for (let d = new Date(min); d < max; d = new Date(d.getTime() + 7 * DAY)) weeks.push(d);
        const grid = weeks.map(w => `<span class="vp-gantt__line" style="left:${pct(w)}"></span>`).join("");
        const head = weeks.map(w => `<span class="vp-gantt__week" style="left:${pct(w)}">${esc(w.toLocaleDateString(VP.lang === "es" ? "es-US" : "en-US", { month: "short", day: "numeric" }))}</span>`).join("");
        const roleLabel = { mine: t("sch.mine"), before: t("sch.before"), after: t("sch.after"), other: t("sch.other"), inspection: t("sch.insp") };
        const changedIds = new Set(changes().map(c => String(c.task_id)));
        const now = new Date();
        const body = rows.map(r => {
            const done = r.status === "complete";
            const cls = r.role === "mine" ? "mine" : r.role === "other" ? "other" : done ? "done" : "ctx";
            const label = `<div class="vp-gantt__label"><strong>${esc(r.name)}</strong><small>${esc(roleLabel[r.role] || "")}${r.role === "mine" ? ` · ${esc(t(`sch.status.${r.status}`))}${r.progress ? ` · ${r.progress}%` : ""}` : ""}</small></div>`;
            const bar = r.milestone || !r.start
                ? `<span class="vp-gantt__diamond" style="left:${pct(toDate(r.end))}" aria-hidden="true"></span><span class="vp-gantt__mtext" style="left:${pct(toDate(r.end))}">${esc(VP.fmtDay(r.end, false))}</span>`
                : `<span class="vp-gantt__bar vp-gantt__bar--${cls}${changedIds.has(String(r.id)) ? " is-changed" : ""}" style="left:${pct(toDate(r.start))};width:calc(${pct(new Date(toDate(r.end).getTime() + DAY))} - ${pct(toDate(r.start))})" title="${esc(fmtRange(r.start, r.end))}">${esc(fmtRange(r.start, r.end))}</span>`;
            return `<div class="vp-gantt__row${r.role === "mine" ? " is-mine" : ""}">${label}<div class="vp-gantt__track">${grid}${bar}</div></div>`;
        }).join("");
        const todayLine = now >= min && now <= max ? `<span class="vp-gantt__today" style="left:calc(var(--gl) + (100% - var(--gl)) * ${(((now - min) / DAY) / span).toFixed(4)})" title="${esc(t("sch.today"))}"></span>` : "";
        const ch = changes();
        const legend = (cls, text) => `<span class="vp-gantt__key"><span class="vp-gantt__swatch vp-gantt__bar--${cls}"></span>${esc(text)}</span>`;
        $("scheduleBody").innerHTML = `
            <section class="vp-sec">
                <div class="vp-sec__head"><h2>${esc(t("sch.title"))}</h2><span class="vp-muted vp-small">${esc(t("sch.viewOnly"))}</span></div>
                ${ch.length ? `<div class="vp-changed" role="status"><div>${ch.map(c => `<p>${esc(t("sch.changed", { task: c.task_name || "", date: VP.fmtDay(c.changed_at), now: fmtRange(c.new_start, c.new_end), was: fmtRange(c.old_start, c.old_end) }))}</p>`).join("")}</div><button type="button" class="auth-button" id="schGotIt">${esc(t("sch.gotIt"))}</button></div>` : ""}
                <div class="vp-gantt__legend">${legend("mine", t("sch.mine"))}${legend("ctx", t("sch.legendCtx"))}${legend("done", t("sch.status.complete"))}${legend("other", t("sch.other"))}<span class="vp-gantt__key"><span class="vp-gantt__swatch vp-gantt__swatch--diamond"></span>${esc(t("sch.insp"))}</span></div>
                <div class="vp-gantt__scroll"><div class="vp-gantt">
                    <div class="vp-gantt__row vp-gantt__row--head"><div class="vp-gantt__label"></div><div class="vp-gantt__track">${head}</div></div>
                    <div class="vp-gantt__rows">${body}${todayLine}</div>
                </div></div>
                <p class="vp-small vp-muted">${esc(t("sch.foot"))}</p>
            </section>`;
        $("schGotIt")?.addEventListener("click", gotIt);
    }

    async function gotIt(e) {
        const btn = e.currentTarget;
        if (busy) return;
        busy = true; btn.disabled = true;
        try {
            const res = await VP.api("vendor-api", "schedule_seen", { project_id: id });
            if (!res.ok) { btn.disabled = false; pageError(res.error); return; }
            state.project.schedule.changes = [];
            renderSchedule(); renderAttention();
        } finally { busy = false; }
    }

    async function upload(e) {
        e.preventDefault();
        if (busy) return;
        const form = e.target;
        const msg = $("coiMessage");
        const file = form.elements.file.files[0];
        if (!file) { VP.markFields(form, ["file"]); VP.setMessage(msg, VP.errText("missing_file"), "error"); return; }
        if (!/\.pdf$/i.test(file.name)) { VP.markFields(form, ["file"]); VP.setMessage(msg, VP.errText("pdf_only"), "error"); return; }
        VP.markFields(form, []);
        VP.setMessage(msg, "");
        // Ask for the policy dates printed on this certificate.
        const answer = await askPolicyDates();
        if (!answer) return;
        const renewal = !state.project.locked;

        busy = true;
        const btn = $("coiUploadBtn");
        btn.disabled = true; btn.textContent = t("docs.uploading");
        try {
            const slot = await VP.api("vendor-api", "project_coi_upload_url", { project_id: id, file_name: file.name });
            if (!slot.ok) { VP.setMessage(msg, VP.errText(slot.error), "error"); return; }
            if (!(await VP.uploadToSlot(slot, file))) { VP.setMessage(msg, VP.errText("upload"), "error"); return; }
            const res = await VP.api("vendor-api", "save_project_coi", {
                project_id: id, path: slot.path, file_name: file.name,
                ...answer,
            });
            if (!res.ok) { VP.setMessage(msg, VP.errText(res.error), "error"); return; }
            await load();
            flash = { text: t(renewal ? "project.coiRenewalDone" : "project.coiDone"), type: "success" };
            if (state.project.locked || startedLocked) renderAll(); else renderDocs();
            VP.refreshInviteBadge();
        } finally {
            busy = false;
            if (document.body.contains(btn)) { btn.disabled = false; btn.textContent = t(state.project.coi.file ? "project.coiReplace" : "project.coiUpload"); }
        }
    }

    // Popup: the policy dates printed on this certificate, for all four
    // coverages. Leeward checks them against the PDF. Resolves the dates, or
    // null (cancelled).
    function askPolicyDates() {
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "popup-overlay popup-overlay--blur";
            overlay.id = "coiDateOverlay";
            overlay.innerHTML = `
                <div class="popup workbook-popup vp-coi-popup" role="dialog" aria-modal="true" aria-labelledby="coiDateTitle">
                    <h2 id="coiDateTitle">${esc(t("coiPop.title"))}</h2>
                    <form class="auth-form" id="coiDateForm" novalidate>
                        ${VP.coiDatesHtml()}
                        <p class="auth-message hidden" id="coiDateMessage" role="alert"></p>
                        <div class="popup-buttons">
                            <button type="button" class="auth-button auth-button--secondary" data-pop="cancel">${esc(t("cancel"))}</button>
                            <button type="submit" class="auth-button">${esc(t("coiPop.confirm"))}</button>
                        </div>
                    </form>
                </div>`;
            document.body.appendChild(overlay);
            document.body.classList.add("popup-active");
            const form = overlay.querySelector("#coiDateForm");
            const message = overlay.querySelector("#coiDateMessage");
            const close = result => {
                overlay.remove();
                if (!document.querySelector(".popup-overlay:not(.hidden)")) document.body.classList.remove("popup-active");
                document.removeEventListener("keydown", onKey);
                resolve(result);
            };
            const onKey = ev => { if (ev.key === "Escape") close(null); };
            document.addEventListener("keydown", onKey);
            overlay.addEventListener("click", ev => {
                if (ev.target === overlay || ev.target.closest('[data-pop="cancel"]')) close(null);
            });
            form.addEventListener("submit", ev => {
                ev.preventDefault();
                const answer = VP.readCoiDates(form);
                VP.markFields(form, answer.fields || []);
                VP.setMessage(message, answer.error ? VP.errText(answer.error) : "", "error");
                if (!answer.error) close(answer.dates);
            });
            form.querySelector("[data-coi-same]").focus();
        });
    }

    // "Spencer Dye" -> "SD"
    function initialsOf(name) {
        return String(name || "").split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 4).toUpperCase();
    }
    // Server page labels ("Page 3", "Exhibit B", "Exhibit D1 (page 2)") in the vendor's language.
    function pageLabel(label) {
        let m = /^Page (\d+)$/.exec(label);
        if (m) return t("init.page", { n: m[1] });
        m = /^Exhibit (\S+) \(page (\d+)\)$/.exec(label);
        if (m) return t("init.exhibitPage", { x: m[1], n: m[2] });
        m = /^Exhibit (\S+)$/.exec(label);
        if (m) return t("init.exhibit", { x: m[1] });
        return label;
    }

    // Sign the contract: typed name, optional title, drawn signature, "I agree".
    function openSign() {
        const k = state.project.contract;
        if (k.status !== "to_sign" || busy) return;
        const overlay = document.createElement("div");
        overlay.className = "popup-overlay popup-overlay--blur";
        overlay.id = "signOverlay";
        overlay.innerHTML = `
            <div class="popup workbook-popup vp-sign-popup" role="dialog" aria-modal="true" aria-labelledby="signTitle">
                <h2 id="signTitle">${esc(t("sign.title"))}</h2>
                <p class="auth-inline-copy" style="margin:0 0 12px">${esc(t("sign.intro", { name: k.file?.name || "" }))}</p>
                <form class="auth-form" id="signForm" novalidate>
                    ${k.generated ? `
                    <div class="vp-init" data-field="initialed">
                        <p class="auth-inline-copy" style="margin:0">${esc(t("init.intro"))}</p>
                        <label class="auth-field" data-field="initials">${esc(t("init.yours"))}<input type="text" name="initials" maxlength="6" autocomplete="off" value="${esc(initialsOf(me.user?.name || ""))}"></label>
                        <div class="vp-init-head"><span class="company-card-label" id="initCount"></span>
                            <button type="button" class="auth-link" data-init-read>${esc(t("contract.read"))}</button></div>
                        <ol class="vp-init-list" id="initList">${k.pages.map((label, i) => `
                            <li class="vp-init-row" data-page="${i}"><span class="vp-init-label">${esc(pageLabel(label))}</span>
                                <button type="button" class="workbook-btn vp-init-btn" data-init="${i}">${esc(t("init.btn"))}</button></li>`).join("")}</ol>
                    </div>` : ""}
                    <label class="auth-field">${esc(t("sign.name"))}<input type="text" name="name" autocomplete="name" value="${esc(me.user?.name || "")}"></label>
                    <label class="auth-field">${esc(t("sign.titleField"))}<input type="text" name="title" autocomplete="organization-title" value="${esc(me.user?.title || "")}"></label>
                    <div class="auth-field" data-field="signature">
                        <span>${esc(t("sign.pad"))}</span>
                        <canvas class="vp-sign-pad" id="signPad" aria-label="${esc(t("sign.pad"))}"></canvas>
                        <button type="button" class="auth-link vp-sign-clear" id="signClear">${esc(t("sign.clear"))}</button>
                    </div>
                    <label class="vp-sign-agree" data-field="agree"><input type="checkbox" name="agree"> <span>${esc(t("sign.agree"))}</span></label>
                    <p class="auth-message hidden" id="signMessage" role="alert"></p>
                    <div class="popup-buttons">
                        <button type="button" class="auth-button auth-button--secondary" data-pop="cancel">${esc(t("cancel"))}</button>
                        <button type="submit" class="auth-button" id="signSubmit">${esc(t("sign.submit"))}</button>
                    </div>
                </form>
            </div>`;
        document.body.appendChild(overlay);
        document.body.classList.add("popup-active");
        const form = overlay.querySelector("#signForm");
        const msg = overlay.querySelector("#signMessage");

        // Initials, page by page (Contract Builder contracts).
        const initialed = new Set();
        const syncInit = () => {
            if (!k.generated) return;
            const mark = (form.elements.initials.value.trim() || "").toUpperCase();
            overlay.querySelectorAll("[data-init]").forEach(b => {
                const on = initialed.has(Number(b.dataset.init));
                b.textContent = on ? mark || t("init.done") : t("init.btn");
                b.classList.toggle("is-initialed", on);
                b.setAttribute("aria-pressed", String(on));
            });
            overlay.querySelector("#initCount").textContent = t("init.count", { n: initialed.size, total: k.pages.length });
        };
        overlay.addEventListener("click", ev => {
            const b = ev.target.closest("[data-init]");
            if (b) {
                if (!form.elements.initials.value.trim()) { VP.markFields(form, ["initials"]); VP.setMessage(msg, t("init.needInitials"), "error"); form.elements.initials.focus(); return; }
                const i = Number(b.dataset.init);
                if (initialed.has(i)) initialed.delete(i); else initialed.add(i);
                syncInit();
                const next = overlay.querySelector(`[data-init="${i + 1}"]`);
                if (next && initialed.has(i)) next.focus();
                return;
            }
            if (ev.target.closest("[data-init-read]") && k.file) openFile(k.file.id, false);
        });

        // Signature pad (mouse, pen or finger).
        const canvas = overlay.querySelector("#signPad");
        const ctx2d = canvas.getContext("2d");
        let drawn = false, drawing = false, last = null;
        const size = () => {
            const r = canvas.getBoundingClientRect();
            const ratio = window.devicePixelRatio || 1;
            canvas.width = Math.round(r.width * ratio);
            canvas.height = Math.round(r.height * ratio);
            ctx2d.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx2d.lineWidth = 2.2; ctx2d.lineCap = "round"; ctx2d.lineJoin = "round"; ctx2d.strokeStyle = "#14263a";
            drawn = false;
        };
        const pos = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        canvas.addEventListener("pointerdown", e => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
        canvas.addEventListener("pointermove", e => {
            if (!drawing) return;
            const p2 = pos(e);
            ctx2d.beginPath(); ctx2d.moveTo(last.x, last.y); ctx2d.lineTo(p2.x, p2.y); ctx2d.stroke();
            last = p2; drawn = true;
        });
        const stop = () => { drawing = false; };
        canvas.addEventListener("pointerup", stop);
        canvas.addEventListener("pointercancel", stop);
        overlay.querySelector("#signClear").addEventListener("click", () => { ctx2d.clearRect(0, 0, canvas.width, canvas.height); drawn = false; });
        if (k.generated) { form.elements.initials.addEventListener("input", syncInit); syncInit(); }
        requestAnimationFrame(size);


        const close = () => {
            overlay.remove();
            if (!document.querySelector(".popup-overlay:not(.hidden)")) document.body.classList.remove("popup-active");
            document.removeEventListener("keydown", onKey);
        };
        const onKey = ev => { if (ev.key === "Escape" && !busy) close(); };
        document.addEventListener("keydown", onKey);
        overlay.addEventListener("click", ev => {
            if (busy) return;
            if (ev.target === overlay || ev.target.closest('[data-pop="cancel"]')) close();
        });
        form.addEventListener("submit", async ev => {
            ev.preventDefault();
            if (busy) return;
            const name = form.elements.name.value.trim();
            const initials = k.generated ? form.elements.initials.value.trim() : "";
            const allInit = !k.generated || initialed.size === k.pages.length;
            const missing = [k.generated && !initials ? "initials" : null, !allInit ? "initialed" : null, !name ? "name" : null, !drawn ? "signature" : null, !form.elements.agree.checked ? "agree" : null].filter(Boolean);
            if (missing.length) {
                VP.markFields(form, missing);
                VP.setMessage(msg, !allInit ? t("init.needAll", { n: k.pages.length - initialed.size }) : t(!drawn && name ? "sign.needSignature" : "err.missing_fields"), "error");
                return;
            }
            VP.markFields(form, []); VP.setMessage(msg, "");
            busy = true;
            const btn = overlay.querySelector("#signSubmit");
            btn.disabled = true; btn.textContent = t("sign.signing");
            try {
                const res = await VP.api("vendor-api", "sign_contract", {
                    project_id: id, name, title: form.elements.title.value.trim(), agree: true,
                    signature_png: canvas.toDataURL("image/png"),
                    ...(k.generated ? { initials, initialed: [...initialed] } : {}),
                });
                if (!res.ok) { VP.setMessage(msg, VP.errText(res.error), "error"); return; }
                busy = false;
                close();
                await load();
                flash = { text: t("sign.done"), type: "success" };
                renderAll();
            } finally {
                busy = false;
                if (document.body.contains(btn)) { btn.disabled = false; btn.textContent = t("sign.submit"); }
            }
        });
        form.elements.name.focus();
    }

    // View opens in the portal's preview; Download saves it. Never a new tab.
    function openFile(fileId, download) {
        const p = state.project;
        const certs = (p.coi.certificates || []).filter(x => x.file_id).map(x => ({ id: x.file_id, name: x.name }));
        const files = [p.coi.file, p.coi_template, p.contract?.file, p.contract?.signed_file, p.contract?.countersigned_file, ...certs, ...p.scopes.map(sc => sc.proposal)].filter(Boolean);
        const f = files.find(x => String(x.id) === String(fileId));
        const name = f ? f.name : "";
        const sign = async dl => {
            const res = await VP.api("vendor-api", "project_file_url", { project_id: id, file_id: fileId, download: dl });
            if (!res.ok || !res.url) throw new Error(res.error || "generic");
            return res.url;
        };
        if (!download) { VP.preview({ name, getUrl: () => sign(false), getDownloadUrl: () => sign(true) }); return; }
        sign(true).then(url => VP.downloadUrl(url, name)).catch(err => pageError(err.message));
    }
    document.addEventListener("click", e => {
        const tb = e.target.closest("[data-tab]");
        if (tb) { showTab(tb.dataset.tab); return; }
        const go = e.target.closest("[data-goto]");
        if (go) { showTab(go.dataset.goto); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
        if (e.target.closest("[data-sign]")) { openSign(); return; }
        const dl = e.target.closest("[data-file]");
        if (dl) { openFile(dl.dataset.file, true); return; }
        const view = e.target.closest("[data-view]");
        if (view) openFile(view.dataset.view, false);
    });

    if (!(await load())) { VP.renderShell("projects"); return; }
    const startedLocked = Boolean(state.project.locked);
    VP.renderShell("projects");

    function renderAll() {
        const p = state.project;
        const f = flash; flash = null;   // shown once, where the change happened
        $("lockView").classList.toggle("hidden", !p.locked);
        $("projHero").classList.toggle("hidden", Boolean(p.locked));
        if (p.locked) {
            $("projectGrid").classList.add("hidden");
            renderLock(f);
            return;
        }
        renderHead();
        renderAttention();
        renderScopes();
        renderNext();
        renderNotes();
        renderPaperwork();
        renderContacts();
        flash = f;
        renderDocs();
        renderBilling();
        renderSchedule();
        $("docsSec").classList.toggle("hidden", !VP.can("company"));
        $("nextSec").classList.toggle("hidden", me.user.role !== "holder");   // the Schedule tab is theirs
        $("projectGrid").classList.remove("hidden");
        showTab(tab);
    }
    renderAll();
    // For "Needs your attention" + the Billing badge. The page waits for it, unless it's remembered.
    if (!state.project.locked && posReq) {
        loadBilling();
        if (!posReq.cached) await posReq.fresh;
    }
    VP.ready();
    document.addEventListener("vp:lang", () => { renderAll(); if (billing) renderBilling(); });

    // Showed the remembered copy: swap in the fresh one if anything changed.
    if (first.cached) first.fresh.then(res => {
        if (!res || !res.ok || VP.same(res, first.cached)) return;
        state = res;
        renderAll();
    });
})();
