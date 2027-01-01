/* Notifications (2026-12-29) — what's new for this company, newest first.
   VP.notifications({ invites, projects, pos }) builds the list; Home shows
   the newest 4 and notifications.html shows all of it. The server only sends
   each role its own part, so the list is already theirs. No dollar amounts.
   Unread = newer than the last time they opened notifications.html
   (vendor_users.notes_seen_at, so it's the same on every device). */
(function () {
    "use strict";
    const { t, esc } = VP;
    const KEEP_DAYS = 60;
    const DAY = 86400000;
    const q = encodeURIComponent;

    VP.notifications = function ({ invites, projects, pos }) {
        const out = [];
        const seen = VP.me?.user?.notes_seen_at ? new Date(VP.me.user.notes_seen_at).getTime() : 0;
        const add = (at, title, sub, href, right, tone) => {
            const ms = at ? new Date(at).getTime() : NaN;
            if (!Number.isNaN(ms)) out.push({ at: ms, day: at, title, sub, href, right, tone, unread: ms > seen });
        };
        const since = Date.now() - KEEP_DAYS * DAY;
        const recent = (at, ...rest) => { if (at && new Date(at).getTime() >= since) add(at, ...rest); };

        VP.inviteGroups((invites || []).filter(i => i.open && !["awarded", "not_selected", "not_bidding"].includes(i.status))).forEach(g => {
            const href = `invite.html?id=${q(g.id)}`;
            const days = VP.daysLeft(g.due_at), name = g.items.length === 1 ? g.items[0].package_name : t("inv.scopes", { n: g.items.length });
            if (g.waiting) add(g.sent_at, t("note.invite", { name }), g.project_name, href, VP.daysLeftText(g.due_at), days != null && days <= 3 ? "is-urgent" : "is-warn");
            else add(g.sent_at, t("note.bidding", { name }), g.project_name, href, t("home.due", { when: VP.fmtDay(g.due_at, false) }));
        });

        const bid = VP.can("bidding"), company = VP.can("company");
        ((projects && projects.projects) || []).forEach(p => {
            const href = `project.html?id=${q(p.id)}`;
            const r = p.review || {};
            if (bid) {
                (p.scopes || []).forEach(sc => { if (sc.name) recent(sc.awarded_at, t("note.awarded", { name: sc.name }), p.name, href); });
                if (p.proposal_request) recent(p.proposal_request.reminded_at || p.proposal_request.requested_at, t("note.proposal"), p.name, href);
                recent(p.contract && p.contract.countersigned_at, t("note.countersigned"), p.name, href);
            }
            if (bid || company) {
                if (!p.locked) recent(r.decided_at, t("note.approved"), p.name, href);
                else if (Object.values(r.returned || {}).some(v => v != null)) recent(r.decided_at, t("note.returned"), p.name, href);
            }
            if (!company) return;
            const s = VP.coiStatus(p, projects);
            if (p.coi && p.coi.needed && s.key === "missing") recent(p.coi.requested_at, t("note.coiRequested"), p.name, "coi.html");
            // Dated the day the 30-day window opened / the day it ran out.
            if (s.key === "expiring" && !s.renewal) add(new Date(Date.parse(`${s.until}T12:00:00Z`) - 30 * DAY).toISOString(), t("note.coiExpiring", { date: VP.fmtDay(s.until) }), p.name, "coi.html");
            if (s.key === "expired" && s.until) add(`${s.until}T12:00:00Z`, t("note.coiExpired", { date: VP.fmtDay(s.until) }), p.name, "coi.html");
        });

        (pos || []).forEach(po => {
            const href = po.built ? `project.html?id=${q(po.project_id)}&tab=billing` : `po.html?id=${q(po.id)}`;
            if (po.status === "sov_sent") recent(po.sov_sent_at, t("note.sov", { po: po.po_number }), po.project_name, href);
            if (po.sent_back) recent(po.sent_back.at, t("home2.sentBack", { n: po.sent_back.number }), po.project_name, `${href}#bill`);
            if (po.last_paid) recent(po.last_paid.at, po.built ? t("due.paid", { amount: VP.fmtMoney(po.last_paid.amount), n: po.last_paid.check_number || "" }) : t("note.paid", { n: po.last_paid.number }), po.project_name, href);
        });
        return out.sort((a, b) => b.at - a.at);
    };

    VP.noteRow = n => `<a class="vp-row vp-noterow ${n.unread ? "is-unread" : ""}" href="${n.href}"><span class="vp-row__text"><strong>${n.unread ? `<span class="vp-dot" role="img" aria-label="${esc(t("note.new"))}"></span>` : ""}${esc(n.title)}</strong><small>${esc(n.sub)}</small></span>
        <span class="vp-row__right ${n.tone || ""}">${esc(n.right || VP.fmtDay(n.day, false))}</span></a>`;

    /* ---------- notifications.html ---------- */
    document.addEventListener("DOMContentLoaded", async () => {
        const box = document.getElementById("notesPage");
        if (!box) return;
        const me = await VP.requireMe();
        if (me.error) { box.innerHTML = `<p class="auth-message error">${esc(VP.errText(me.error))}</p>`; return; }
        VP.renderShell("home");
        const get = (ok, action) => (ok ? VP.api("vendor-api", action) : Promise.resolve({ ok: true }));
        const [inv, projects, pos] = await Promise.all([get(VP.can("bidding"), "invites"), get(true, "projects"), get(VP.can("accounting"), "pos")]);
        if (!projects.ok) { box.innerHTML = `<p class="auth-message error">${esc(VP.errText(projects.error))}</p>`; VP.ready(); return; }
        const render = () => {
            const list = VP.notifications({ invites: inv.invites, projects, pos: pos.pos });
            box.innerHTML = list.length ? list.map(VP.noteRow).join("") : `<p class="vp-card__text">${esc(t("note.empty"))}</p>`;
        };
        render();
        VP.ready();
        document.addEventListener("vp:lang", render);
        // Read now; the markers stay on this page until they leave it.
        if (!VP.isPreview()) { await VP.api("vendor-api", "notes_seen"); VP.forgetMe(); }
    });
})();
