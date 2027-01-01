/* Bid invites (2026-11-10 redesign; 2026-12-08: the greeting, action
   items and company panel moved to Home — js/home.js).
   Open invites as cards with a countdown (past ones removed 2026-12-29). Shows the
   remembered copy first and swaps in the fresh one when it arrives. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    // Ask for everything right away, in parallel with requireMe.
    const reqs = { invites: VP.swr("invites") };
    const data = await VP.requireMe();
    if (data.error) { $("openBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(data.error))}</p>`; return; }
    VP.renderShell("invites");

    const state = { invites: null };

    /* ---------- small pieces ---------- */
    const CHEVRON = '<svg class="vp-chevron" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>';
    const WAVES = `<svg viewBox="0 0 220 40" aria-hidden="true">
        <path d="M0 18 C 40 4, 75 32, 115 16 S 185 2, 220 12" fill="none" stroke="#29A9E1" stroke-width="2" opacity="0.8"></path>
        <path d="M0 28 C 45 15, 85 40, 130 26 S 195 12, 220 22" fill="none" stroke="#1F74BC" stroke-width="2"></path></svg>`;

    const isOpen = inv => inv.open && inv.status !== "awarded" && inv.status !== "not_selected";
    const link = inv => `invite.html?id=${encodeURIComponent(inv.id)}`;

    function badge(inv) {
        switch (inv.status) {
            case "sent":
            case "viewed": return inv.open ? `<span class="vp-badge vp-badge--warn">${esc(t("status.needs"))}</span>` : `<span class="vp-badge vp-badge--muted">${esc(t("status.no_response"))}</span>`;
            case "bidding": return `<span class="vp-badge vp-badge--info">${esc(t("status.bidding"))}</span>`;
            case "not_bidding": return `<span class="vp-badge vp-badge--muted">${esc(t("status.not_bidding"))}</span>`;
            case "bid_received": return `<span class="vp-badge vp-badge--ok">${esc(t("status.bid_received", { amount: VP.fmtMoney(inv.bid_amount) }))}</span>`;
            case "awarded": return inv.coi_needed
                ? `<span class="vp-badge vp-badge--warn">${esc(t("status.coi_needed"))}</span>`
                : `<span class="vp-badge vp-badge--ok">${esc(t("status.awarded"))}</span>`;
            case "not_selected": return `<span class="vp-badge vp-badge--muted">${esc(t("status.not_selected"))}</span>`;
            default: return `<span class="vp-badge vp-badge--muted">${esc(t("status.closed"))}</span>`;
        }
    }

    function render() {
        if (!state.invites) return;

        // One card per project, with all of its scopes (2026-12-31).
        const open = VP.inviteGroups(state.invites.filter(isOpen)).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));

        $("openCount").textContent = t("home.openCount", { n: open.length });
        $("openBody").innerHTML = open.length ? open.map(g => {
            const days = VP.daysLeft(g.due_at), one = g.items.length === 1 ? g.items[0] : null;
            const names = g.items.map(i => i.package_name);
            return `<a class="vp-invite-card" href="${link(g)}">
                <span class="vp-countdown ${days != null && days <= 3 ? "is-urgent" : ""}"><strong>${days == null ? "—" : esc(String(days))}</strong><span>${esc(t(days === 1 ? "home.dayLeft" : "home.daysLeft"))}</span></span>
                <span class="vp-invite-card__text">
                    <span class="vp-invite-card__title">${esc(g.project_name)}</span>
                    <span class="vp-invite-card__sub">${esc(names.slice(0, 4).join(", "))}${names.length > 4 ? ` +${names.length - 4}` : ""}</span>
                    <span class="vp-invite-card__meta">${esc(t("home.due", { when: VP.fmtDateTime(g.due_at) }))}${g.walkthrough_at ? ` · ${esc(t("home.walk", { when: VP.fmtDateTime(g.walkthrough_at) }))}` : ""}</span>
                </span>
                ${g.items.some(i => i.needs) ? `<span class="vp-badge vp-badge--warn">${esc(t(g.items.some(i => i.needs === "price") ? "ask.badge" : "back.badge"))}</span>` : one ? badge(one) : g.waiting ? `<span class="vp-badge vp-badge--warn">${esc(t(g.waiting === 1 ? "inv.answerOne" : "inv.answerN", { n: g.waiting }))}</span>` : groupBadge(g.items)}
                ${CHEVRON}
            </a>`;
        }).join("") : `<div class="vp-empty">${WAVES}<strong>${esc(t("home.emptyTitle"))}</strong><span>${esc(t("home.emptyBody"))}</span></div>`;
    }

    // Everything answered: still pricing some, all sent in, or No to all.
    function groupBadge(items) {
        if (items.some(i => i.status === "bidding")) return `<span class="vp-badge vp-badge--info">${esc(t("status.bidding"))}</span>`;
        const bids = items.filter(i => i.status === "bid_received");
        if (bids.length) return badge({ status: "bid_received", bid_amount: bids.reduce((s, i) => s + Number(i.bid_amount || 0), 0) });
        return badge({ status: "not_bidding" });
    }

    document.addEventListener("vp:lang", render);

    // Remembered copies first (instant), then the fresh answers.
    if (reqs.invites.cached) state.invites = reqs.invites.cached.invites;
    if (state.invites) { VP.refreshInviteBadge(state.invites); render(); VP.ready(); }

    const inv = await reqs.invites.fresh;
    if (!inv.ok && !state.invites) {
        $("openBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(inv.error))}</p>`;
        VP.ready();
        return;
    }
    if (inv.ok) state.invites = inv.invites;
    VP.refreshInviteBadge(state.invites);
    render();
    VP.ready();
})();
