/* Bid invites (2026-11-10 redesign; 2026-12-08: the greeting, action
   items and company panel moved to Home — js/home.js).
   Open invites as cards with a countdown, and past invites. Shows the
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

    const needsAnswer = inv => inv.open && (inv.status === "sent" || inv.status === "viewed");
    const isOpen = inv => inv.open && inv.status !== "awarded" && inv.status !== "not_selected";
    const link = inv => `invite.html?id=${encodeURIComponent(inv.id)}`;
    const projectLink = id => `project.html?id=${encodeURIComponent(id)}`;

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

        const open = state.invites.filter(isOpen).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
        const past = state.invites.filter(i => !isOpen(i)).sort((a, b) => (b.coi_needed - a.coi_needed) || (new Date(b.due_at) - new Date(a.due_at)));

        $("openCount").textContent = t("home.openCount", { n: open.length });
        $("openBody").innerHTML = open.length ? open.map(inv => {
            const days = VP.daysLeft(inv.due_at);
            return `<a class="vp-invite-card" href="${link(inv)}">
                <span class="vp-countdown ${days != null && days <= 3 ? "is-urgent" : ""}"><strong>${days == null ? "—" : esc(String(days))}</strong><span>${esc(t(days === 1 ? "home.dayLeft" : "home.daysLeft"))}</span></span>
                <span class="vp-invite-card__text">
                    <span class="vp-invite-card__title">${esc(inv.package_name)}</span>
                    <span class="vp-invite-card__sub">${esc(inv.project_name)}</span>
                    <span class="vp-invite-card__meta">${esc(t("home.due", { when: VP.fmtDateTime(inv.due_at) }))}${inv.walkthrough_at ? ` · ${esc(t("home.walk", { when: VP.fmtDateTime(inv.walkthrough_at) }))}` : ""}</span>
                </span>
                ${badge(inv)}
                ${CHEVRON}
            </a>`;
        }).join("") : `<div class="vp-empty">${WAVES}<strong>${esc(t("home.emptyTitle"))}</strong><span>${esc(t("home.emptyBody"))}</span></div>`;

        $("pastBody").innerHTML = past.length ? `
            <div class="vp-table-card"><div class="table-wrap">
              <table class="vp-invites-table">
                <thead><tr><th scope="col">${esc(t("col.package"))}</th><th scope="col">${esc(t("col.project"))}</th><th scope="col">${esc(t("col.closed"))}</th><th scope="col">${esc(t("col.result"))}</th><th scope="col"><span class="hidden">${esc(t("col.action"))}</span></th></tr></thead>
                <tbody>${past.map(inv => `<tr>
                    <td><strong>${esc(inv.package_name)}</strong><span class="bid-cell-sub vp-project-sub">${esc(inv.project_name)}</span></td>
                    <td>${esc(inv.project_name)}</td>
                    <td>${esc(VP.fmtDay(inv.due_at, false))}</td>
                    <td>${badge(inv)}</td>
                    <td><div class="bid-row-actions">${inv.status === "awarded"
                        ? `<a href="${projectLink(inv.project_id)}" class="auth-link" style="font-weight:700">${esc(t("home.openProject"))}</a>`
                        : `<a href="${link(inv)}" class="auth-link" style="font-weight:700">${esc(t("btn.view"))}</a>`}</div></td>
                </tr>`).join("")}</tbody>
              </table>
            </div></div>` : `<p class="auth-inline-copy">${esc(t("invites.emptyPast"))}</p>`;
    }

    document.addEventListener("vp:lang", render);

    // Remembered copies first (instant), then the fresh answers.
    if (reqs.invites.cached) state.invites = reqs.invites.cached.invites;
    if (state.invites) { VP.refreshInviteBadge(state.invites); render(); }

    const inv = await reqs.invites.fresh;
    if (!inv.ok && !state.invites) {
        $("openBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(inv.error))}</p>`;
        $("pastBody").innerHTML = "";
        return;
    }
    if (inv.ok) state.invites = inv.invites;
    VP.refreshInviteBadge(state.invites);
    render();
})();
