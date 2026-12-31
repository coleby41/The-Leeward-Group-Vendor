/* Loading skeleton (2026-12-30) — gray shapes in the layout of the page being
   opened, until everything that page needs has arrived. Then the whole page
   shows at once, instead of the header, then one card, then another.
   Each page includes this first thing in <body> and picks a layout:
     <script src="js/skeleton.js" data-skel="home"></script>
   The page's own script calls VP.ready() when it has everything (or an error
   to show). A remembered page is ready right away, so no skeleton appears.
   Styles: css/theme.css (vp-skel). */
(function () {
    "use strict";
    const kind = document.currentScript.dataset.skel || "list";
    const root = document.documentElement;

    const bar = (w, h = 14) => `<span class="vp-sk" style="width:${w};height:${h}px"></span>`;
    const many = (n, html) => Array(n).fill(html).join("");
    const row = `<div class="vp-skel__row"><div>${bar("46%", 16)}${bar("68%", 12)}</div>${bar("84px", 22)}</div>`;
    const card = rows => `<div class="vp-skel__card">${bar("38%", 18)}${many(rows, row)}</div>`;
    const form = n => `<div class="vp-skel__card">${bar("38%", 18)}${many(n, `<div class="vp-skel__field">${bar("30%", 12)}${bar("100%", 44)}</div>`)}</div>`;
    const project = `<div class="vp-skel__card vp-skel__card--project">${bar("100%", 150)}${bar("62%", 18)}${bar("44%", 12)}${bar("100%", 10)}</div>`;
    const head = `<div class="vp-skel__head">${bar("min(280px, 70%)", 34)}${bar("min(460px, 92%)", 14)}</div>`;
    const band = boxes => `<div class="vp-skel__band"><div>${bar("min(320px, 75%)", 32)}${bar("min(240px, 55%)", 14)}</div>${boxes ? `<div class="vp-skel__boxes">${many(boxes, bar("150px", 66))}</div>` : ""}</div>`;
    const split = (a, b) => `<div class="vp-skel__split"><div>${a}</div><div>${b}</div></div>`;

    const LAYOUT = {
        home: () => band(2) + split(`<div class="vp-skel__two">${many(2, project)}</div>${card(4)}`, card(4) + card(1)),
        dashboard: () => `<div class="vp-skel__band vp-skel__band--light"><div>${bar("160px", 12)}${bar("min(360px, 80%)", 38)}${bar("min(260px, 60%)", 16)}</div></div><div class="vp-skel__three">${many(3, card(3))}</div>`,
        projects: () => head + `<div class="vp-skel__grid">${many(3, project)}</div>`,
        project: () => band(2) + `<div class="vp-skel__tabs">${many(4, bar("84px", 18))}</div>` + split(card(2) + card(3), card(2) + card(2)),
        detail: () => band(3) + split(card(2) + card(3), form(2)),
        profile: () => band(0) + split(form(5), card(2)),
        team: () => head + split(card(4), form(3)),
        coi: () => head + `<div class="vp-skel__stats">${many(4, bar("100%", 54))}</div>` + card(4),
        list: () => head + card(4),
    };

    const el = document.createElement("div");
    el.className = "vp-skel";
    // The stand-in header steps aside as soon as the real one is there (CSS).
    el.innerHTML = `
        <p class="vp-skel__sr" role="status">${VP.esc(VP.t("loading"))}</p>
        <div aria-hidden="true">
            <div class="vp-skel__top"><div>${bar("40px", 36)}${bar("150px", 18)}<i></i>${bar("36px", 36)}</div></div>
            ${kind === "dashboard" ? "" : `<div class="vp-skel__strip"><div>${bar("170px", 16)}</div></div>`}
            <div class="vp-skel__main">${(LAYOUT[kind] || LAYOUT.list)()}</div>
        </div>`;
    root.classList.add("vp-loading");
    document.body.classList.add("vp-shell");   // renderShell adds it too; the page background needs it now
    document.body.prepend(el);

    let done = false;
    VP.ready = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        // Remembered pages are ready before portal.js fills in the headings: do it now.
        const main = document.querySelector(".main-content");
        if (main && document.readyState === "loading") VP.applyI18n(main);
        root.classList.remove("vp-loading");
        el.remove();
    };
    // Never leave someone on a skeleton: show the page if its script broke,
    // or if the server hasn't answered in 20 seconds.
    const timer = setTimeout(VP.ready, 20000);
    window.addEventListener("error", e => { if (e.error) VP.ready(); });
    window.addEventListener("unhandledrejection", VP.ready);
})();
