/* Shared files on a project page (2026-12-08).
   Files and folders The Leeward Group chose to share with this vendor on
   the staff Files page ("Vendor access"). View in the portal or download;
   no uploads, no emails. Files shared since the vendor last looked say New.
   Only on unlocked projects (vendor-api refuses otherwise). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const id = new URLSearchParams(location.search).get("id");
    if (!id || !$("sharedFilesCard")) return;
    // Plans, specs, permits: the account holder and Field (2026-12-29).
    const me = await VP.requireMe();
    if (me.error || !VP.can("field")) { $("sharedFilesCard").classList.add("hidden"); return; }

    const first = VP.swr("shared_files", { project_id: id });
    let data = first.cached;
    let seenNew = null;   // the first answer's New tags, kept while the page is open

    const ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path></svg>';

    function render() {
        const card = $("sharedFilesCard");
        if (!data || !data.ok || data.locked) { card.classList.add("hidden"); return; }
        // Project tabs (2026-12-10): the section stays, with "nothing shared yet" when empty.
        card.classList.remove("hidden");
        const isNew = f => (seenNew ? seenNew.has(f.id) : f.is_new);
        const total = data.folders.reduce((n, g) => n + g.files.length, 0);
        const fresh = data.folders.reduce((n, g) => n + g.files.filter(isNew).length, 0);
        const tabBadge = document.getElementById("badgeFiles");   // project tabs (2026-12-10)
        if (tabBadge) { tabBadge.textContent = fresh ? String(fresh) : ""; tabBadge.classList.toggle("hidden", !fresh); }
        $("sharedFilesNew").innerHTML = fresh ? `<span class="chip chip--info">${esc(t(fresh === 1 ? "sf.newOne" : "sf.new", { n: fresh }))}</span>` : "";
        $("sharedFilesBody").innerHTML = total ? `<p class="auth-inline-copy" style="margin:0 0 6px">${esc(t("sf.intro"))}</p>` + data.folders.map(g => `
            <div class="vp-sf-group">
                <span class="company-card-label">${esc(g.label)}</span>
                ${g.files.map(f => `<div class="bid-file-row">
                    <span class="vp-sf-icon">${ICON}</span>
                    <span class="bid-file-row-name">${esc(f.name)}${isNew(f) ? ` <span class="chip chip--info">${esc(t("sf.newTag"))}</span>` : ""}
                        <span class="bid-cell-sub">${esc(t("sf.shared", { date: VP.fmtDay(f.shared_at) }))}</span></span>
                    <button type="button" class="workbook-btn" style="flex:0 0 auto" data-sf-view="${esc(f.id)}">${esc(t("btn.view"))}</button>
                    <button type="button" class="workbook-btn workbook-btn--download" style="flex:0 0 auto" data-sf-dl="${esc(f.id)}">${esc(t("btn.download"))}</button>
                </div>`).join("")}
            </div>`).join("")
            : `<p class="auth-inline-copy" style="margin:0">${esc(t("sf.empty"))}</p>`;
    }

    function fileName(fid) {
        for (const g of data.folders) { const f = g.files.find(x => String(x.id) === String(fid)); if (f) return f.name; }
        return "";
    }
    function open(fid, download) {
        const name = fileName(fid);
        const sign = async dl => {
            const res = await VP.api("vendor-api", "shared_file_url", { project_id: id, file_id: fid, download: dl });
            if (!res.ok || !res.url) throw new Error(res.error || "generic");
            return res.url;
        };
        if (!download) { VP.preview({ name, getUrl: () => sign(false), getDownloadUrl: () => sign(true) }); return; }
        sign(true).then(url => VP.downloadUrl(url, name)).catch(() => { /* link expired or unshared: nothing to save */ });
    }
    document.addEventListener("click", e => {
        const v = e.target.closest("[data-sf-view]");
        if (v) { open(v.dataset.sfView, false); return; }
        const d = e.target.closest("[data-sf-dl]");
        if (d) open(d.dataset.sfDl, true);
    });
    document.addEventListener("vp:lang", render);

    render();
    const res = await first.fresh;
    if (!res || !res.ok) return;   // older vendor-api / setup not run: card stays hidden
    // The server marks the list seen when it answers, so keep this visit's New tags.
    seenNew = new Set(res.folders.flatMap(g => g.files.filter(f => f.is_new).map(f => f.id)));
    if (first.cached) first.cached.folders.forEach(g => g.files.forEach(f => { if (f.is_new) seenNew.add(f.id); }));
    data = res;
    render();
})();
