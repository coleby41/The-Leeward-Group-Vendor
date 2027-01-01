/* Project card (2026-12-08) — same look as the staff portal's Projects
   page card: inset cover photo with a glass status tag, name and place,
   a progress bar, three figures and a footer. Used on Home and Projects.
   VP.projectCard(project, posForThisProject, projectsAnswer) -> HTML. */
(function () {
    "use strict";
    const { t, esc } = VP;
    const STEPS = ["contract", "w9", "coi"];
    const money = n => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

    function initials(name) {
        const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
        return ((parts[0] || "L")[0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
    }

    // res = the vendor-api "projects" answer, for the COI rules (2026-12-29)
    // so a card never says Compliant when the company card says it isn't.
    function status(p, res) {
        if (p.locked && VP.waitingOnLeeward(p)) return ["info", t("projects.waiting")];
        const mine = Object.values(VP.myTodo(p)).some(Boolean);
        if (p.locked) return mine ? ["warn", t("projects.actionRequired")] : ["info", t("projects.inProgress")];
        if (p.coi?.needed) return ["warn", t("status.coi_needed")];
        if (!VP.can("company")) return ["ok", t("projects.open")];
        const s = VP.coiStatus && res ? VP.coiStatus(p, res) : null;
        if (s && !s.ok) return [s.key === "checking" ? "info" : "warn", `COI · ${t(`coip.${s.key}`)}`];
        return ["ok", t("projects.approved")];
    }

    function nextStep(p, pos) {
        if (p.locked) {
            const c = p.checklist || {};
            const d = VP.myTodo(p);
            if (!Object.values(d).some(Boolean) && Object.values(VP.projectTodo(p)).some(Boolean)) return [false, ""]; // someone else's step
            if (d.proposal) return [true, t("projects.nextProposal")];
            if (d.sign) return [true, t("projects.nextSign")];
            if (d.w9) return [true, t("projects.nextW9")];
            if (d.coi) return [true, t("projects.nextCoi")];
            if (!c.contract) return [false, t("projects.nextWaiting")];
            if (!c.coi) return [false, t("projects.nextWaitingTpl")];
            return [false, t("projects.nextReview")];
        }
        const back = pos.find(po => po.sent_back);
        if (back) return [true, t("home2.nextFix", { n: back.sent_back.number })];
        const due = pos.reduce((s, po) => s + (po.due || 0), 0);
        if (due) return [true, t(due === 1 ? "due.one" : "due.many", { n: due })];
        if (pos.some(po => po.status === "sov_sent")) return [true, t("home2.nextSov")];
        if (pos.some(po => po.open_requests)) return [false, t("home2.nextPaid")];
        if (!VP.can("accounting")) return [false, ""];
        if (pos.some(po => po.to_post)) return [false, t("due.toPost")];
        if (pos.some(po => po.status === "active")) return [false, t("home2.nextBill")];
        if (!pos.length) return [false, t("home2.nextPo")];
        return [false, ""];
    }

    function projectCard(p, pos, res) {
        pos = pos || [];
        const [tone, label] = status(p, res);
        const [mine, next] = nextStep(p, pos);
        const scope = (p.scopes || [])[0] || {};
        const more = (p.scopes || []).length > 1 ? ` ${t("projects.moreScopes", { n: p.scopes.length - 1 })}` : "";
        const meta = [scope.name ? scope.name + more : "", p.location].filter(Boolean).join(" · ");
        const contact = scope.contact_name || "The Leeward Group";
        const cover = p.cover_url ? ` style="background-image:url('${esc(p.cover_url).replace(/'/g, "%27")}')"` : "";

        let progress = "", stats = "";
        if (p.locked) {
            const c = p.checklist || {};
            const done = STEPS.filter(k => c[k]).length;
            progress = `<div class="vp-pcard__progress-head"><span>${esc(t("pcard.paperwork"))}</span><strong>${esc(t("lock.progress", { n: done, total: 3 }))}</strong></div>
                <div class="vp-pcard__steps" aria-hidden="true">${STEPS.map(k => `<span class="${c[k] ? "is-done" : ""}"></span>`).join("")}</div>`;
        } else {
            const total = pos.reduce((s, po) => s + (Number(po.current) || 0), 0);
            const billed = pos.reduce((s, po) => s + (Number(po.billed) || 0), 0);
            const paid = pos.reduce((s, po) => s + (Number(po.paid) || 0), 0);
            const pct = total > 0 ? Math.min(100, Math.round((billed / total) * 100)) : 0;
            if (VP.can("accounting")) progress = `<div class="vp-pcard__progress-head"><span>${esc(t("pcard.billed"))}</span><strong>${pct}%</strong></div>
                <div class="vp-pcard__bar" aria-hidden="true"><span style="width:${pct}%"></span></div>`;
            if (pos.length) stats = `<div class="vp-pcard__stats">
                <div><p>${esc(t("pcard.contract"))}</p><strong>${esc(money(total))}</strong></div>
                <div><p>${esc(t("pcard.billed"))}</p><strong>${esc(money(billed))}</strong></div>
                <div><p>${esc(t("pcard.paid"))}</p><strong>${"paid" in pos[0] ? esc(money(paid)) : "–"}</strong></div>
            </div>`;
        }

        return `<a class="vp-pcard" href="project.html?id=${encodeURIComponent(p.id)}">
            <span class="vp-pcard__sheen" aria-hidden="true"></span>
            <span class="vp-pcard__cover ${p.cover_url ? "" : "is-empty"}"${cover}><span class="vp-pcard__tag vp-pcard__tag--${tone}">${esc(label)}</span></span>
            <span class="vp-pcard__body">
                <span><span class="vp-pcard__name">${esc(p.name)}</span><span class="vp-pcard__meta">${esc(meta)}</span></span>
                <span class="vp-pcard__progress">${progress}</span>
                ${stats}
                <span class="vp-pcard__foot">
                    <span class="vp-pcard__pm"><span class="vp-pcard__avatar">${esc(scope.contact_name ? initials(contact) : "LG")}</span>${esc(contact)}</span>
                    ${next ? `<span class="vp-pcard__next ${mine ? "is-mine" : ""}">${esc(next)}</span>` : ""}
                </span>
            </span>
        </a>`;
    }

    // Cards needing the vendor first, then billing to fix, open, waiting on Leeward.
    function projectOrder(p, pos) {
        if (p.locked && Object.values(VP.myTodo(p)).some(Boolean)) return 0;
        if ((pos || []).some(po => po.sent_back || po.status === "sov_sent")) return 1;
        return p.locked ? 3 : 2;
    }

    VP.projectCard = projectCard;
    VP.projectOrder = projectOrder;
})();
