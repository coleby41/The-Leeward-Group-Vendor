/* Help Center topic page (2026-12-17): topic.html?t=<slug>.
   Every article in the topic with its summary, when it was last updated,
   about how long it takes to read, or "Coming soon" if it isn't written
   yet. Other topics on the side, and how to reach a person. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;
    const slug = new URLSearchParams(location.search).get("t") || "";

    if (VP.getSession()) {
        const me = await VP.requireMe({ allowPending: true });
        if (me.error) VP.renderPublicShell(); else VP.renderShell("account");
    } else VP.renderPublicShell();

    let server = null;
    const svg = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

    function render() {
        const list = VP_HELP.model(server);
        const tp = list.find(x => x.slug === slug);
        $("topicCrumbs").innerHTML = `<a href="help.html">${esc(t("help.heading"))}</a><span aria-hidden="true">›</span><span>${esc(tp ? tp.name : "")}</span>`;
        if (!tp) {
            $("topicName").textContent = t("help.topicMissing");
            $("topicSum").textContent = "";
            $("topicCount").textContent = "";
            $("topicArticles").innerHTML = `<p class="vp-hc-none"><a href="help.html">${esc(t("help.backToHelp"))}</a></p>`;
        } else {
            document.title = `${tp.name} – ${t("help.heading")}`;
            $("topicIcon").innerHTML = svg(VP_HELP.ICON[tp.icon] || VP_HELP.ICON.start);
            $("topicName").textContent = tp.name;
            $("topicSum").textContent = tp.summary || "";
            const live = tp.articles.filter(a => a.live).length, soon = tp.articles.length - live;
            $("topicCount").textContent = [live ? t(live === 1 ? "help.countOne" : "help.count", { n: live }) : "", soon ? t("help.countSoon", { n: soon }) : ""].filter(Boolean).join(" · ");
            $("topicArticles").innerHTML = tp.articles.map(a => {
                const meta = a.live
                    ? [a.updated_at ? t("help.updated", { date: VP.fmtDay(a.updated_at) }) : "", a.minutes ? t("help.minutes", { n: a.minutes }) : ""].filter(Boolean).join(" · ")
                    : "";
                const inner = `
                    <span class="vp-topic-art__text">
                        <strong>${esc(a.title)}</strong>
                        ${a.summary ? `<span class="vp-topic-art__sum">${esc(a.summary)}</span>` : ""}
                        ${a.live ? (meta ? `<span class="vp-topic-art__meta">${esc(meta)}</span>` : "") : `<span class="vp-help-soon">${esc(t("help.soon"))}</span>`}
                    </span>
                    ${a.live ? '<svg class="vp-hc-topic__go" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>' : ""}`;
                return a.live
                    ? `<a class="vp-topic-art" href="${esc(a.href)}">${inner}</a>`
                    : `<div class="vp-topic-art is-soon">${inner}</div>`;
            }).join("");
        }
        $("otherTopics").innerHTML = list.filter(x => x.slug !== slug).map(x =>
            `<a class="vp-topic-other" href="topic.html?t=${encodeURIComponent(x.slug)}"><span class="vp-topic-other__icon">${svg(VP_HELP.ICON[x.icon] || VP_HELP.ICON.start)}</span><span><strong>${esc(x.name)}</strong><small>${esc(t(x.articles.length === 1 ? "help.countAllOne" : "help.countAll", { n: x.articles.length }))}</small></span></a>`).join("");
    }

    document.addEventListener("vp:lang", render);
    render();
    const topics = await VP_HELP.load();
    if (topics) { server = topics; render(); }
})();
