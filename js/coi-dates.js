/* COI dates (2026-12-29) — start and expiration for each of the four
   coverages, with "My dates are the same for all coverages" and a link to
   the Help Center article on what to do about a missing one. Used by the COI
   dashboard's upload popup and the project page's COI step. The server
   checks the same eight dates (Staff-App _shared/coi-lines.ts).
   VP.coiDatesHtml(prefix) -> fields    VP.readCoiDates(root) -> { dates } | { error, fields } */
(function () {
    "use strict";
    const { t, esc } = VP;
    const LINES = ["gl", "auto", "umb", "wc"];
    const HELP = "article.html?a=coi-coverages";
    const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

    function html() {
        return `<div class="vp-cd" data-coi-dates>
            <p class="auth-inline-copy" style="margin:0">${esc(t("cd.ask"))}</p>
            <label class="vp-check"><input type="checkbox" data-coi-same> <span>${esc(t("cd.same"))}</span></label>
            ${LINES.map(k => `<fieldset class="vp-cd__row" data-line="${k}">
                <legend><span class="vp-cd__one">${esc(t(`cd.${k}`))}</span>${k === "gl" ? `<span class="vp-cd__all">${esc(t("cd.all"))}</span>` : ""}</legend>
                <label class="auth-field">${esc(t("cd.start"))}<input type="date" name="${k}_effective_on"></label>
                <label class="auth-field">${esc(t("cd.end"))}<input type="date" name="${k}_expires_on"></label>
            </fieldset>`).join("")}
            <p class="auth-inline-copy" style="margin:0">${esc(t("cd.missing"))} <a class="auth-link" href="${HELP}" target="_blank" rel="noopener">${esc(t("cd.learn"))}</a></p>
        </div>`;
    }

    function read(root) {
        const box = root.querySelector("[data-coi-dates]");
        const same = box.querySelector("[data-coi-same]").checked;
        const val = (k, end) => box.querySelector(`[name="${same ? "gl" : k}_${end}"]`).value;
        const dates = {}, missing = [], bad = [];
        LINES.forEach(k => {
            const from = val(k, "effective_on"), to = val(k, "expires_on");
            dates[`${k}_effective_on`] = from; dates[`${k}_expires_on`] = to;
            if (!day(from)) missing.push(`${k}_effective_on`);
            if (!day(to)) missing.push(`${k}_expires_on`);
            if (day(from) && day(to) && to <= from) bad.push(`${k}_expires_on`);
        });
        if (missing.length) return { error: "missing_dates", fields: same ? missing.filter(f => f.startsWith("gl_")) : missing };
        if (bad.length) return { error: "bad_dates", fields: same ? ["gl_expires_on"] : bad };
        return { dates };
    }

    document.addEventListener("change", e => {
        if (e.target.matches("[data-coi-same]")) e.target.closest("[data-coi-dates]").classList.toggle("is-same", e.target.checked);
    });

    Object.assign(VP, { COI_LINES: LINES, COI_HELP: HELP, coiDatesHtml: html, readCoiDates: read });
})();
