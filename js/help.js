/* Vendor Help Center (2026-12-08; redesigned 2026-12-14).
   Topics as rows; each opens topic.html with its articles (2026-12-17). Articles are written in the staff portal
   (IT Tools › Vendor Help Center) and come from vendor-auth "help";
   until that's set up, the built-in list below shows instead. The Vendor
   FAQ is an article written in the builder too (slug vendor-faq); the
   built-in list links the old faq.html instead.
   Search looks through article titles, summaries and words, and every
   FAQ question, and links straight to the question (faq.html#q5).
   help.html?q=word opens with that search (the article page uses it). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    if (VP.getSession()) {
        const me = await VP.requireMe({ allowPending: true });
        if (me.error) VP.renderPublicShell(); else VP.renderShell("account");
    } else VP.renderPublicShell();

    const { ICON } = VP_HELP;
    const FAQ_COUNT = 17;
    let server = null; // topics from vendor-auth "help", or null
    const model = () => VP_HELP.model(server);

    // 2026-12-17: topics only (no article pills). Each topic opens its own
    // page (topic.html) with every article and its details.
    function renderTopics() {
        $("helpTopics").innerHTML = model().map(tp => {
            const live = tp.articles.filter(a => a.live).length;
            const soon = tp.articles.length - live;
            const count = [live ? t(live === 1 ? "help.countOne" : "help.count", { n: live }) : "", soon ? t("help.countSoon", { n: soon }) : ""].filter(Boolean).join(" · ");
            return `<a class="vp-hc-topic vp-hc-topic--link" href="topic.html?t=${encodeURIComponent(tp.slug)}">
                <span class="vp-hc-topic__icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[tp.icon] || ICON.start}</svg></span>
                <span class="vp-hc-topic__text"><span class="vp-hc-topic__name">${esc(tp.name)}</span>${tp.summary ? `<span class="vp-hc-topic__sum">${esc(tp.summary)}</span>` : ""}<span class="vp-hc-topic__count">${esc(count)}</span></span>
                <svg class="vp-hc-topic__go" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>
            </a>`;
        }).join("");
    }

    function search() {
        const q = $("helpSearch").value.trim();
        const box = $("helpResults");
        $("helpBrowse").classList.toggle("hidden", Boolean(q));
        box.classList.toggle("hidden", !q);
        if (!q) { box.innerHTML = ""; return; }
        const words = q.toLowerCase().split(/\s+/);
        const hit = s => { const l = String(s || "").toLowerCase(); return words.every(w => l.includes(w)); };
        const arts = [];
        model().forEach(tp => tp.articles.forEach(a => { if (hit(`${a.title} ${a.words}`)) arts.push({ ...a, topic: tp.name }); }));
        const faq = [];
        for (let n = 1; n <= (server ? 0 : FAQ_COUNT); n++) {
            const body = (VP.tHtml(`faq.a${n}Html`) || "").replace(/<[^>]+>/g, " ");
            if (hit(t(`faq.q${n}`)) || hit(body)) faq.push(n);
        }
        const row = (href, title, where, live) => live
            ? `<a class="vp-hc-hit" href="${esc(href)}"><strong>${esc(title)}</strong><span>${esc(where)}</span></a>`
            : `<div class="vp-hc-hit is-soon"><strong>${esc(title)}</strong><span>${esc(where)} · ${esc(t("help.soon"))}</span></div>`;
        box.innerHTML = `<h2 class="vp-hc-h2">${esc(t("help.results"))}</h2>`
            + (arts.length || faq.length
                ? arts.map(a => row(a.href, a.title, a.topic, Boolean(a.href))).join("")
                    + faq.map(n => row(`faq.html#q${n}`, t(`faq.q${n}`), t("help.inFaq"), true)).join("")
                : `<p class="vp-hc-none">${esc(t("help.noResults", { q }))}</p>`);
    }

    $("helpSearch").addEventListener("input", search);
    document.addEventListener("vp:lang", () => { renderTopics(); search(); });
    renderTopics();

    const startQ = new URLSearchParams(location.search).get("q");
    if (startQ) { $("helpSearch").value = startQ; search(); }

    const topics = await VP_HELP.load();
    if (topics) {
        server = topics;
        renderTopics();
        search();
    }
})();
