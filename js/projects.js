/* My Projects — one card per project The Leeward Group awarded this vendor
   (2026-12-08: the staff-style card from js/project-card.js). */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    const first = VP.swr("projects");
    const posReq = VP.swr("pos"); // refused unless they handle billing; the cards then skip the figures
    const data = await VP.requireMe();
    if (data.error) { $("projectsBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(data.error))}</p>`; return; }
    VP.renderShell("projects");

    let projects = null;
    let answer = null;   // the whole "projects" answer, for the card's COI status
    let exempt = false;

    // Purchase orders, for each card's billing figures (2026-12-08).
    let pos = [];
    const posFor = id => pos.filter(po => po.project_id === id);

    function render() {
        if (!projects) return;
        $("projectsBody").innerHTML = projects.length
            ? `<div class="vp-proj-grid vp-pcard-grid">${[...projects].sort((a, b) => VP.projectOrder(a, posFor(a.id)) - VP.projectOrder(b, posFor(b.id))).map(p => VP.projectCard(p, posFor(p.id), answer)).join("")}</div>`
            : `<div class="vp-empty"><svg viewBox="0 0 220 40" aria-hidden="true"><path d="M0 18 C 40 4, 75 32, 115 16 S 185 2, 220 12" fill="none" stroke="#29A9E1" stroke-width="2" opacity="0.8"></path><path d="M0 28 C 45 15, 85 40, 130 26 S 195 12, 220 22" fill="none" stroke="#1F74BC" stroke-width="2"></path></svg><strong>${esc(t("projects.emptyTitle"))}</strong><span>${esc(t("projects.empty"))}</span></div>`;
    }

    // Save every project from this list as its own page's answer (same shape
    // as vendor-api "project"), so clicking a folder opens it instantly; the
    // project page still checks the server in the background.
    function seedProjects(res) {
        if (!res || !res.ok || !res.company_coi) return; // older vendor-api: skip
        res.projects.forEach(p => VP.seed("project", { id: p.id }, { ok: true, project: p, company_coi: res.company_coi }));
    }

    document.addEventListener("vp:lang", render);
    // The cards and their billing figures show together (skeleton until then).
    let posIn = Boolean(posReq.cached) || !VP.can("accounting");
    const show = () => { if (projects && posIn) VP.ready(); };
    if (posReq.cached) pos = posReq.cached.pos || [];
    posReq.fresh.then(r => { if (r && r.ok && !VP.same(r.pos, pos)) { pos = r.pos; render(); } posIn = true; show(); });
    if (first.cached) { answer = first.cached; projects = first.cached.projects; exempt = first.cached.coi_exempt; render(); show(); seedProjects(first.cached); }
    const res = await first.fresh;
    seedProjects(res);
    if (!res.ok) { if (!first.cached) $("projectsBody").innerHTML = `<p class="auth-message error">${esc(VP.errText(res.error))}</p>`; VP.ready(); return; }
    if (first.cached && VP.same(res, first.cached)) return;
    answer = res;
    projects = res.projects;
    exempt = res.coi_exempt;
    render();
    show();
})();
