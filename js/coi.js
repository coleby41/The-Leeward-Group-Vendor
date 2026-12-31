/* COI dashboard (2026-12-29) — the four coverages on every project,
   and one place to upload new or renewed COIs instead of opening each
   project. The rules live in js/coi-status.js. Uploads use the same
   vendor-api steps as the project page (project_coi_upload_url, then
   save_project_coi), so staff get and check them the same way. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    const first = VP.swr("projects");
    const me = await VP.requireMe();
    if (me.error) { $("coiBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(me.error))}</p>`; return; }
    VP.renderShell("coi");

    let data = first.cached;
    let flash = "";
    let busy = false;

    const ORDER = ["returned", "expired", "missing", "future", "expiring", "checking", "waitingTpl", "covered", "exempt", "done"];

    function row({ p, s }) {
        const tag = `<span class="vp-tag ${s.tone ? `vp-tag--${s.tone}` : ""}">${esc(t(s.key === "exempt" ? "coip.exemptTag" : s.key === "done" ? "coip.doneTag" : `coip.${s.key}`))}</span>`;
        const hasOne = Boolean(s.file);
        const strong = ["missing", "expired", "returned", "expiring", "future"].includes(s.key) && !s.renewal;
        return `<div class="vp-row vp-coi">
            <span class="vp-row__text"><strong><a href="project.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a></strong><small>${esc(VP.coiSub(s))}</small></span>
            <span class="vp-coi__tag">${tag}</span>
            <span class="vp-coi__act">
                ${p.coi_template && s.canUpload ? `<button type="button" class="vp-linkbtn" data-tpl="${esc(p.id)}">${esc(t("coip.template"))}</button>` : ""}
                ${s.file ? `<button type="button" class="vp-linkbtn" data-view="${esc(p.id)}">${esc(t("coip.view"))}</button>` : ""}
                ${["missing", "expired", "returned"].includes(s.key) ? `<a class="vp-linkbtn" href="${VP.COI_HELP}">${esc(t("coip.next"))}</a>` : ""}
                ${s.canUpload ? `<button type="button" class="${strong ? "auth-button auth-button--sm" : "vp-linkbtn"}" data-up="${esc(p.id)}">${esc(t(hasOne ? "coip.renew" : "coip.upload"))}</button>` : ""}
            </span>
            ${VP.coiLinesHtml(s)}
        </div>`;
    }

    function render() {
        if (!data) return;
        const msg = flash ? `<p class="auth-message success" role="status">${esc(flash)}</p>` : "";
        if (!data.projects.length) { $("coiBody").innerHTML = `${msg}<p class="vp-empty">${esc(t(data.coi_exempt ? "coip.exempt" : "coip.empty"))}</p>`; return; }
        const list = data.projects.map(p => ({ p, s: VP.coiStatus(p, data) }))
            .sort((a, b) => ORDER.indexOf(a.s.key) - ORDER.indexOf(b.s.key) || String(a.s.until || "").localeCompare(String(b.s.until || "")) || String(a.p.name).localeCompare(String(b.p.name)));
        const active = list.filter(x => x.s.key !== "done");
        const done = list.filter(x => x.s.key === "done");
        const n = keys => active.filter(x => keys.includes(x.s.key)).length;
        const stat = (key, value) => `<div class="vp-stat"><span>${esc(t(key))}</span><strong>${value}</strong></div>`;
        $("coiBody").innerHTML = `${msg}
            ${data.coi_exempt ? "" : `<div class="vp-stats vp-coi-stats">
                ${stat("coip.statNeeds", n(["missing", "expired", "returned", "future"]))}
                ${stat("coip.statExpiring", n(["expiring"]))}
                ${stat("coip.statChecking", n(["checking", "waitingTpl"]))}
                ${stat("coip.statCovered", n(["covered", "exempt"]))}
            </div>`}
            ${active.length ? `<section class="vp-sec" aria-labelledby="coiActive"><h2 id="coiActive">${esc(t("coip.active"))}</h2><div>${active.map(row).join("")}</div></section>` : ""}
            ${done.length ? `<section class="vp-sec" aria-labelledby="coiDone"><h2 id="coiDone">${esc(t("coip.done"))}</h2><p class="auth-inline-copy" style="margin:0 0 6px">${esc(t("coip.doneNote"))}</p><div>${done.map(row).join("")}</div></section>` : ""}`;
    }

    const find = id => data.projects.find(p => String(p.id) === String(id));

    function openFile(p, file) {
        const sign = async download => {
            const res = await VP.api("vendor-api", "project_file_url", { project_id: p.id, file_id: file.id, download });
            if (!res.ok || !res.url) throw new Error(res.error || "generic");
            return res.url;
        };
        VP.preview({ name: file.name, getUrl: () => sign(false), getDownloadUrl: () => sign(true) });
    }

    /* ---------- upload: PDF + policy dates in one popup ---------- */
    function openUpload(p) {
        if (busy) return;
        const overlay = document.createElement("div");
        overlay.className = "popup-overlay popup-overlay--blur";
        overlay.innerHTML = `
            <div class="popup workbook-popup vp-coi-popup" role="dialog" aria-modal="true" aria-labelledby="upTitle">
                <h2 id="upTitle">${esc(t("coip.popTitle"))}</h2>
                <form class="auth-form" id="upForm" novalidate>
                    <p class="auth-inline-copy" style="margin:0">${esc(t("coip.popIntro", { project: p.name }))} <button type="button" class="vp-linkbtn" data-pop="tpl">${esc(t("coip.popTpl"))}</button></p>
                    <label class="auth-field">${esc(t("coip.popFile"))}<input type="file" name="file" accept="application/pdf,.pdf"></label>
                    ${VP.coiDatesHtml()}
                    <p class="auth-message hidden" id="upMsg" role="alert"></p>
                    <div class="popup-buttons">
                        <button type="button" class="auth-button auth-button--secondary" data-pop="cancel">${esc(t("cancel"))}</button>
                        <button type="submit" class="auth-button" id="upBtn">${esc(t("coip.upload"))}</button>
                    </div>
                </form>
            </div>`;
        document.body.appendChild(overlay);
        document.body.classList.add("popup-active");
        const form = overlay.querySelector("#upForm");
        const msg = overlay.querySelector("#upMsg");
        const btn = overlay.querySelector("#upBtn");
        const previewOpen = () => Boolean(document.querySelector("#vpPreviewOverlay:not(.hidden)"));
        const close = () => {
            overlay.remove();
            document.removeEventListener("keydown", onKey, true);
            if (!document.querySelector(".popup-overlay:not(.hidden)")) document.body.classList.remove("popup-active");
        };
        // Escape closes the template preview first, then this popup.
        const onKey = e => { if (e.key === "Escape" && !busy && !previewOpen()) close(); };
        document.addEventListener("keydown", onKey, true);
        overlay.addEventListener("click", e => {
            if (e.target.closest('[data-pop="tpl"]')) { openFile(p, p.coi_template); return; }
            if (!busy && (e.target === overlay || e.target.closest('[data-pop="cancel"]'))) close();
        });
        const bad = (fields, code) => { VP.markFields(form, fields); VP.setMessage(msg, VP.errText(code), "error"); };

        form.addEventListener("submit", async e => {
            e.preventDefault();
            if (busy) return;
            const file = form.elements.file.files[0];
            if (!file) return bad(["file"], "missing_file");
            if (!/\.pdf$/i.test(file.name)) return bad(["file"], "pdf_only");
            const answer = VP.readCoiDates(form);
            if (answer.error) return bad(answer.fields, answer.error);
            VP.markFields(form, []); VP.setMessage(msg, "");
            busy = true; btn.disabled = true; btn.textContent = t("docs.uploading");
            try {
                const slot = await VP.api("vendor-api", "project_coi_upload_url", { project_id: p.id, file_name: file.name });
                if (!slot.ok) return bad([], slot.error);
                if (!(await VP.uploadToSlot(slot, file))) return bad([], "upload");
                const res = await VP.api("vendor-api", "save_project_coi", { project_id: p.id, path: slot.path, file_name: file.name, ...answer.dates });
                if (!res.ok) return bad(res.fields || [], res.error);
                flash = t("coip.saved", { project: p.name });
                const fresh = await VP.api("vendor-api", "projects");
                if (fresh.ok) data = fresh;
                close(); render();
                window.scrollTo({ top: 0, behavior: "smooth" });
                VP.refreshInviteBadge();
            } finally {
                busy = false;
                if (btn.isConnected) { btn.disabled = false; btn.textContent = t("coip.upload"); }
            }
        });
        form.elements.file.focus();
    }

    $("coiBody").addEventListener("click", e => {
        const b = e.target.closest("[data-up], [data-view], [data-tpl]");
        if (!b) return;
        const p = find(b.dataset.up || b.dataset.view || b.dataset.tpl);
        if (!p) return;
        if (b.dataset.up) openUpload(p);
        else if (b.dataset.tpl) openFile(p, p.coi_template);
        else openFile(p, VP.coiStatus(p, data).file);
    });
    document.addEventListener("vp:lang", () => { flash = ""; render(); });

    render();
    if (data) VP.ready();
    const res = await first.fresh;
    if (!res.ok) { VP.ready(); if (!data) $("coiBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(res.error))}</p>`; return; }
    if (data && VP.same(res, data)) return;
    data = res;
    render();
    VP.ready();
})();
