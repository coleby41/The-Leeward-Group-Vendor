/* Vendor Help Center article page (2026-12-14). article.html?a=<slug>
   Articles are written in the staff portal (IT Tools › Vendor Help
   Center) and come from vendor-auth "help_article". Left: the other
   articles in the same topic (a drop-down on phones). Right: breadcrumb,
   search (goes to help.html?q=), the title, who wrote it and when it was
   updated, Copy link, the article, related articles and how to reach a
   person. Spanish shows when the vendor picked Spanish and the article
   has been translated; otherwise English, with a short note.
   The article HTML is cleaned here again before it's shown. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    if (VP.getSession()) {
        const me = await VP.requireMe({ allowPending: true });
        if (me.error) VP.renderPublicShell(); else VP.renderShell("account");
    } else VP.renderPublicShell();

    const slug = (new URLSearchParams(location.search).get("a") || "").trim().toLowerCase();
    let data = null;

    /* ---------- cleaning (same rules as the staff builder) ---------- */
    const ALLOWED = {
        P: [], H2: [], H3: [], STRONG: [], B: [], EM: [], I: [], U: [], S: [], STRIKE: [], BR: [], HR: [],
        UL: [], OL: [], LI: [], BLOCKQUOTE: [], A: ["href"], IMG: ["src", "alt"], FIGURE: [],
        DIV: ["class"], DETAILS: ["class", "id"], SUMMARY: [], SPAN: [],
    };
    const OK_CLASSES = ["hc-callout", "hc-callout--warn", "hc-callout--tip", "hc-dropdown", "hc-dropdown__body"];
    function clean(html) {
        const doc = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
        const root = doc.body.firstElementChild;
        (function walk(node) {
            [...node.childNodes].forEach(el => {
                if (el.nodeType === 3) return;
                if (el.nodeType !== 1) { el.remove(); return; }
                const keep = ALLOWED[el.tagName];
                if (!keep) {
                    if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "TEMPLATE", "FORM", "INPUT"].includes(el.tagName)) { el.remove(); return; }
                    walk(el);
                    el.replaceWith(...el.childNodes);
                    return;
                }
                [...el.attributes].forEach(a => { if (!keep.includes(a.name)) el.removeAttribute(a.name); });
                if (el.hasAttribute("class")) {
                    const cls = el.getAttribute("class").split(/\s+/).filter(c => OK_CLASSES.includes(c));
                    if (cls.length) el.setAttribute("class", cls.join(" ")); else el.removeAttribute("class");
                }
                if (el.hasAttribute("id") && !/^[a-z][a-z0-9-]{0,40}$/i.test(el.getAttribute("id"))) el.removeAttribute("id");
                if (el.tagName === "A") {
                    const href = (el.getAttribute("href") || "").trim();
                    if (!/^(https?:|mailto:|tel:|#|[a-z0-9-]+\.html)/i.test(href)) el.removeAttribute("href");
                    else if (/^https?:/i.test(href) && !href.startsWith(location.origin)) { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
                }
                if (el.tagName === "IMG") {
                    if (!/^https:\/\//i.test(el.getAttribute("src") || "")) { el.remove(); return; }
                    el.setAttribute("loading", "lazy");
                }
                walk(el);
            });
        })(root);
        return root.innerHTML;
    }

    const es = () => VP.lang === "es";
    const pick = (en, sp) => (es() && sp ? sp : en);

    function initials(name) {
        const p = String(name || "").trim().split(/\s+/).filter(Boolean);
        return ((p[0] || "L")[0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
    }

    function render() {
        if (!data) return;
        const a = data.article;
        const translated = Boolean(a.body_es_html && a.body_es_html.trim());
        const title = pick(a.title, a.title_es);
        const topic = data.topic ? pick(data.topic.name, data.topic.name_es) : t("help.heading");
        document.title = `${title} – ${t("help.title")}`;

        $("artTopic").textContent = topic;
        $("artSideList").innerHTML = data.articles.map(s => {
            const label = esc(pick(s.title, s.title_es));
            if (s.slug === a.slug) return `<a class="vp-art-side__link is-on" aria-current="page" href="article.html?a=${encodeURIComponent(s.slug)}">${label}</a>`;
            if (s.status !== "published") return `<span class="vp-art-side__link is-soon">${label}<small>${esc(t("help.soonShort"))}</small></span>`;
            return `<a class="vp-art-side__link" href="article.html?a=${encodeURIComponent(s.slug)}">${label}</a>`;
        }).join("");

        $("artCrumbs").innerHTML = `<a href="help.html">${esc(t("help.heading"))}</a><span aria-hidden="true">›</span><span>${esc(topic)}</span>`;
        $("artTitle").textContent = title;

        const who = a.author_name || "The Leeward Group";
        const avatar = /^https:\/\//i.test(a.author_avatar_url || "")
            ? `<img src="${esc(a.author_avatar_url)}" alt="">`
            : `<span>${esc(a.author_name ? initials(a.author_name) : "LG")}</span>`;
        $("artByline").innerHTML = `<span class="vp-art-avatar" aria-hidden="true">${avatar}</span><strong>${esc(who)}</strong>`;
        $("artDate").textContent = t("art.updated", { date: VP.fmtDay(a.updated_at || a.published_at) });

        $("artLangNote").classList.toggle("hidden", !(es() && !translated));
        $("artBody").innerHTML = clean(es() && translated ? a.body_es_html : a.body_html);

        const related = data.articles.filter(s => s.slug !== a.slug && s.status === "published").slice(0, 4);
        $("artRelated").classList.toggle("hidden", !related.length);
        $("artRelatedList").innerHTML = related.map(s => `<a href="article.html?a=${encodeURIComponent(s.slug)}">${esc(pick(s.title, s.title_es))}</a>`).join("");

        $("artView").classList.remove("hidden");
        $("artMissing").classList.add("hidden");
        openHash();
    }

    // A link to one question (article.html?a=vendor-faq#q5) opens it.
    function openHash() {
        const id = (location.hash || "").slice(1);
        const el = /^[a-z][a-z0-9-]{0,40}$/i.test(id) && document.getElementById(id);
        if (el && el.tagName === "DETAILS" && $("artBody").contains(el)) { el.open = true; el.scrollIntoView({ block: "start" }); }
    }
    window.addEventListener("hashchange", openHash);

    function missing() {
        document.title = t("help.title");
        $("artView").classList.add("hidden");
        $("artMissing").classList.remove("hidden");
    }

    // Phones: the article list is a drop-down above the article.
    const side = $("artSide");
    const phone = window.matchMedia("(max-width: 820px)");
    const fitSide = () => { side.open = !phone.matches; };
    fitSide();
    phone.addEventListener?.("change", fitSide);

    $("artCopy").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(location.href); } catch { /* ignore */ }
        const label = $("artCopyLabel");
        label.textContent = t("art.copied");
        setTimeout(() => { label.textContent = t("art.copy"); }, 2000);
    });
    $("artSearch").addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        const q = e.target.value.trim();
        if (q) location.href = `help.html?q=${encodeURIComponent(q)}`;
    });
    document.addEventListener("vp:lang", render);

    if (!/^[a-z0-9-]{1,120}$/.test(slug)) { missing(); return; }
    const res = await VP.api("vendor-auth", "help_article", { slug });
    if (!res || !res.ok || !res.article) { missing(); return; }
    data = res;
    render();
})();
