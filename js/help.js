/* Vendor Help Center (2026-12-08; redesigned 2026-12-14).
   Topics with their articles, as rows with article chips (the staff
   portal's Help Center look). Articles are written in the staff portal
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

    const ICON = {
        start: '<path d="M5 12h14M12 5l7 7-7 7"></path>',
        bid: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
        paper: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5M9 13h6M9 17h4"></path>',
        pay: '<rect x="2" y="6" width="20" height="13" rx="2"></rect><path d="M2 10h20M6 15h4"></path>',
        proj: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"></path>',
        help: '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"></path>',
    };
    // Built-in list: shown until the staff portal's Help Center is set up.
    const FALLBACK = [
        ["getting-started", "start", "help.cat.start", "help.cat.startSub", ["help.a.signin", "help.a.team", "help.a.spanish"]],
        ["bidding", "bid", "help.cat.bid", "help.cat.bidSub", ["help.a.respond", "help.a.pricing", "help.a.award"]],
        ["paperwork", "paper", "help.cat.paper", "help.cat.paperSub", ["help.a.coi", "help.a.renew", "help.a.sign", "help.a.w9"]],
        ["billing", "pay", "help.cat.pay", "help.cat.paySub", ["help.a.sov", "help.a.payreq", "help.a.retainage", "help.a.changes", "help.a.paid"]],
        ["projects", "proj", "help.cat.proj", "help.cat.projSub", ["help.a.files", "help.a.contacts"]],
    ];
    const FAQ_COUNT = 17;

    let server = null; // topics from vendor-auth "help", or null
    const es = () => VP.lang === "es";
    const pick = (en, sp) => (es() && sp ? sp : en);

    function model() {
        let list;
        if (server) {
            list = server.map(tp => ({
                slug: tp.slug, icon: tp.icon, name: pick(tp.name, tp.name_es), summary: pick(tp.summary, tp.summary_es),
                articles: tp.articles.map(a => ({
                    title: pick(a.title, a.title_es),
                    href: a.status === "published" ? `article.html?a=${encodeURIComponent(a.slug)}` : null,
                    words: [a.summary, pick(a.text, a.text_es)].filter(Boolean).join(" "),
                })),
            }));
        } else {
            list = FALLBACK.map(([slug, icon, name, sub, arts]) => ({
                slug, icon, name: t(name), summary: t(sub),
                articles: arts.map(k => ({ title: t(k), href: null, words: "" })),
            }));
        }
        // Built-in list only: the Vendor FAQ first under Getting started.
        // (Once the Help Center is set up, the FAQ is an article like any other.)
        if (!server) {
            const home = list.find(x => x.slug === "getting-started") || list[0];
            if (home) home.articles.unshift({ title: t("help.faqTitle"), href: "faq.html", words: t("help.faqBody") });
        }
        return list.filter(x => x.articles.length);
    }

    function chip(a) {
        return a.href
            ? `<a class="vp-hc-chip is-live" href="${esc(a.href)}">${esc(a.title)}</a>`
            : `<span class="vp-hc-chip">${esc(a.title)}<span class="vp-hc-chip__soon">· ${esc(t("help.soonShort"))}</span></span>`;
    }

    function renderTopics() {
        $("helpTopics").innerHTML = model().map(tp => `
            <section class="vp-hc-topic" aria-labelledby="ht-${esc(tp.slug)}">
                <div class="vp-hc-topic__head">
                    <span class="vp-hc-topic__icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[tp.icon] || ICON.start}</svg></span>
                    <div><h3 id="ht-${esc(tp.slug)}">${esc(tp.name)}</h3>${tp.summary ? `<p>${esc(tp.summary)}</p>` : ""}</div>
                </div>
                <div class="vp-hc-chips">${tp.articles.map(chip).join("")}</div>
            </section>`).join("");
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

    const res = await VP.api("vendor-auth", "help");
    if (res && res.ok && Array.isArray(res.topics) && res.topics.length) {
        server = res.topics;
        renderTopics();
        search();
    }
})();
