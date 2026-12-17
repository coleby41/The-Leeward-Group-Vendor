/* Vendor Help Center data (2026-12-17), shared by help.html and topic.html.
   Topics and articles come from the staff portal's Help Center builder
   (vendor-auth "help"); until that's set up, a built-in list shows.
   VP_HELP.model(server) → [{ slug, icon, name, summary, articles: [{ slug,
   title, summary, href, live, updated_at, minutes, words }] }]. */
(function () {
    "use strict";
    const ICON = {
        start: '<path d="M5 12h14M12 5l7 7-7 7"></path>',
        bid: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
        paper: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5M9 13h6M9 17h4"></path>',
        pay: '<rect x="2" y="6" width="20" height="13" rx="2"></rect><path d="M2 10h20M6 15h4"></path>',
        proj: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"></path>',
        help: '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"></path>',
    };
    const FALLBACK = [
        ["getting-started", "start", "help.cat.start", "help.cat.startSub", ["help.a.signin", "help.a.team", "help.a.spanish"]],
        ["bidding", "bid", "help.cat.bid", "help.cat.bidSub", ["help.a.respond", "help.a.pricing", "help.a.award"]],
        ["paperwork", "paper", "help.cat.paper", "help.cat.paperSub", ["help.a.coi", "help.a.renew", "help.a.sign", "help.a.w9"]],
        ["billing", "pay", "help.cat.pay", "help.cat.paySub", ["help.a.sov", "help.a.payreq", "help.a.retainage", "help.a.changes", "help.a.paid"]],
        ["projects", "proj", "help.cat.proj", "help.cat.projSub", ["help.a.files", "help.a.contacts"]],
    ];

    function model(server) {
        const t = VP.t, es = VP.lang === "es";
        const pick = (en, sp) => (es && sp ? sp : en);
        let list;
        if (server) {
            list = server.map(tp => ({
                slug: tp.slug, icon: tp.icon, name: pick(tp.name, tp.name_es), summary: pick(tp.summary, tp.summary_es),
                articles: tp.articles.map(a => {
                    const text = pick(a.text, a.text_es) || "";
                    const live = a.status === "published";
                    return {
                        slug: a.slug, title: pick(a.title, a.title_es), summary: a.summary || "",
                        href: live ? `article.html?a=${encodeURIComponent(a.slug)}` : null, live,
                        updated_at: a.updated_at || null,
                        minutes: live && text ? Math.max(1, Math.round(text.split(/\s+/).length / 200)) : null,
                        words: [a.summary, text].filter(Boolean).join(" "),
                    };
                }),
            }));
        } else {
            list = FALLBACK.map(([slug, icon, name, sub, arts]) => ({
                slug, icon, name: t(name), summary: t(sub),
                articles: arts.map(k => ({ slug: k, title: t(k), summary: "", href: null, live: false, updated_at: null, minutes: null, words: "" })),
            }));
            // Built-in list only: the Vendor FAQ first under Getting started.
            const home = list.find(x => x.slug === "getting-started") || list[0];
            if (home) home.articles.unshift({ slug: "vendor-faq", title: t("help.faqTitle"), summary: t("help.faqBody"), href: "faq.html", live: true, updated_at: null, minutes: null, words: t("help.faqBody") });
        }
        return list.filter(x => x.articles.length);
    }

    let asked = null;
    function load() {
        if (!asked) asked = VP.api("vendor-auth", "help").then(res => (res && res.ok && Array.isArray(res.topics) && res.topics.length ? res.topics : null));
        return asked;
    }

    window.VP_HELP = { ICON, model, load };
})();
