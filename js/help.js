/* Vendor Help Center (2026-12-08).
   Topics with their articles. The Vendor FAQ is live; the others are
   planned and show "Coming soon" until they're written (set href to
   publish one). Search looks through article titles and every FAQ
   question, and links straight to the question (faq.html#q5). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    if (VP.getSession()) {
        const me = await VP.requireMe({ allowPending: true });
        if (me.error) VP.renderPublicShell(); else VP.renderShell("account");
    } else VP.renderPublicShell();

    const ICON = {
        start: '<path d="M5 12h14M12 5l7 7-7 7"></path>',
        bid: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
        paper: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5M9 13h6M9 17h4"></path>',
        pay: '<rect x="2" y="6" width="20" height="13" rx="2"></rect><path d="M2 10h20M6 15h4"></path>',
        proj: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"></path>',
        stuck: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6"></path>',
    };
    // [title key, href] — href null = not written yet.
    const TOPICS = [
        ["start", [["help.faqTitle", "faq.html"], ["help.a.signin", null], ["help.a.team", null], ["help.a.spanish", null]]],
        ["bid", [["help.a.respond", null], ["help.a.pricing", null], ["help.a.award", null]]],
        ["paper", [["help.a.coi", null], ["help.a.renew", null], ["help.a.sign", null], ["help.a.w9", null]]],
        ["pay", [["help.a.sov", null], ["help.a.payreq", null], ["help.a.retainage", null], ["help.a.changes", null], ["help.a.nopo", null], ["help.a.paid", null]]],
        ["proj", [["help.a.files", null], ["help.a.contacts", null]]],
    ];
    const FAQ_COUNT = 17;

    function article([key, href]) {
        return href
            ? `<a class="vp-help-art is-live" href="${href}">${esc(t(key))}</a>`
            : `<span class="vp-help-art">${esc(t(key))}<span class="vp-help-soon">${esc(t("help.soon"))}</span></span>`;
    }
    function topic(id, body) {
        return `<section class="vp-card vp-help-topic" aria-labelledby="ht-${id}">
            <div class="vp-help-topic__head"><span class="vp-help-topic__icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg></span>
                <div><h2 id="ht-${id}">${esc(t(`help.cat.${id}`))}</h2><p>${esc(t(`help.cat.${id}Sub`))}</p></div></div>
            ${body}
        </section>`;
    }
    function renderGrid() {
        $("helpGrid").innerHTML = TOPICS.map(([id, arts]) => topic(id, arts.map(article).join("")))
            .concat(topic("stuck", `<p class="vp-card__text">${VP.tHtml("help.contactHtml")}</p>`)).join("");
    }

    function search() {
        const q = $("helpSearch").value.trim();
        const box = $("helpResults");
        $("helpBrowse").classList.toggle("hidden", Boolean(q));
        box.classList.toggle("hidden", !q);
        if (!q) { box.innerHTML = ""; return; }
        const words = q.toLowerCase().split(/\s+/);
        const hit = s => { const l = s.toLowerCase(); return words.every(w => l.includes(w)); };
        const arts = TOPICS.flatMap(([, list]) => list).filter(([k]) => hit(t(k)));
        const faq = [];
        for (let n = 1; n <= FAQ_COUNT; n++) {
            const body = (VP.tHtml(`faq.a${n}Html`) || "").replace(/<[^>]+>/g, " ");
            if (hit(t(`faq.q${n}`)) || hit(body)) faq.push(n);
        }
        box.innerHTML = `<h2>${esc(t("help.results"))}</h2>`
            + (arts.length || faq.length
                ? arts.map(article).join("") + faq.map(n => `<a class="vp-help-art is-live" href="faq.html#q${n}">${esc(t(`faq.q${n}`))}<span class="vp-help-soon vp-help-soon--faq">${esc(t("help.inFaq"))}</span></a>`).join("")
                : `<p class="vp-card__text">${esc(t("help.noResults", { q }))}</p>`);
    }

    $("helpSearch").addEventListener("input", search);
    document.addEventListener("vp:lang", () => { renderGrid(); search(); });
    renderGrid();
})();
