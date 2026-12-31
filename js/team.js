/* Team logins (2026-12-29) — who at this company can sign in, and your own
   info. Moved off Company profile, plus: phone numbers, who hasn't signed in
   yet, editing a teammate and emailing them a new sign-in link.
   Only the account holder can change the team (vendor-api checks too), and
   nobody can make someone an account holder from here: that's set by the
   application The Leeward Group approves. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t, esc } = VP;

    const first = VP.swr("profile");
    const me = await VP.requireMe();
    if (me.error) return pageError(me.error);
    VP.renderShell("team");

    let prof = first.cached;
    let open = null;            // null | "add" | a teammate's id (editing)
    let confirmRemove = null;   // teammate id waiting for a second click
    let busy = false;
    const flashes = {};

    function pageError(code) { $("pageError").textContent = VP.errText(code); $("pageError").classList.remove("hidden"); VP.ready(); }
    async function load() {
        const res = await VP.api("vendor-api", "profile");
        if (!res.ok) { pageError(res.error); return false; }
        prof = res;
        return true;
    }
    const flashHtml = key => { const f = flashes[key]; delete flashes[key]; return f ? `<p class="auth-message ${f.type}" role="status">${esc(f.text)}</p>` : ""; };
    const holderName = () => (prof.team.find(m => m.role === "holder") || {}).name || "";

    function lastSignIn(iso) {
        const d = new Date(iso);
        if (d.toDateString() === new Date().toDateString()) return t("team.today");
        return VP.fmtDay(iso, d.getFullYear() !== new Date().getFullYear());
    }

    /* ---------- team ---------- */
    function personForm(m) {
        const v = k => esc((m && m[k]) || "");
        return `<form class="auth-form vp-doc-form" id="teamForm" novalidate>
            <p class="company-form-section-title">${esc(m ? t("teamp.editTitle", { name: m.name || m.email }) : t("team.addTitle"))}</p>
            <div class="wizard-field-grid">
                <label class="auth-field">${esc(t("team.name"))}<input type="text" name="name" maxlength="120" autocomplete="off" value="${v("name")}"></label>
                <label class="auth-field">${esc(t("apply.jobTitle"))}<input type="text" name="title" maxlength="120" placeholder="${esc(t("apply.jobTitlePh"))}" autocomplete="off" value="${v("title")}"></label>
            </div>
            <div class="wizard-field-grid">
                <label class="auth-field">${esc(t("team.email"))}<input type="email" name="email" maxlength="200" autocomplete="off" value="${v("email")}" ${m ? 'disabled class="vp-readonly"' : ""}></label>
                <label class="auth-field">${esc(t("apply.phone"))}<input type="tel" name="phone" maxlength="40" autocomplete="off" value="${v("phone")}"></label>
            </div>
            <label class="auth-field">${esc(t("role.label"))}${VP.roleSelect("access", m && m.access, m ? m.access_chosen : false)}</label>
            <p class="auth-inline-copy" style="margin:0">${esc(t("role.one"))}${m ? ` ${esc(t("teamp.emailNote"))}` : ""}</p>
            <p class="auth-message hidden" id="teamFormMsg" role="alert"></p>
            <div class="popup-buttons">
                <button type="button" class="auth-button auth-button--secondary" data-t="cancel">${esc(t("cancel"))}</button>
                <button type="submit" class="auth-button" id="teamSendBtn">${esc(t(m ? "save" : "team.send"))}</button>
            </div>
        </form>`;
    }

    function person(m) {
        const manage = prof.is_holder && !m.is_me && m.role !== "holder";
        if (manage && open === m.id) return `<div class="vp-tm">${personForm(m)}</div>`;
        const tel = m.phone ? `<a href="tel:${esc(String(m.phone).replace(/[^\d+]/g, ""))}">${esc(m.phone)}</a>` : "";
        return `<div class="vp-tm">
            <div class="vp-tm__who">
                <div><strong>${esc(m.name || m.email)}</strong>${m.role === "holder" ? ` <span class="vp-tag vp-tag--ok">${esc(t("team.holder"))}</span>` : ` <span class="vp-tag">${esc(m.access_chosen ? VP.roleName(m.access) : t("role.none"))}</span>`}${m.last_sign_in_at ? "" : ` <span class="vp-tag vp-tag--warn">${esc(t("teamp.pending"))}</span>`}</div>
                <span>${[esc(m.title || ""), m.is_me ? esc(t("team.you")) : ""].filter(Boolean).join(" · ")}</span>
                <span>${[`<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>`, tel].filter(Boolean).join(" · ")}</span>
                ${m.last_sign_in_at ? `<span>${esc(t("teamp.last", { when: lastSignIn(m.last_sign_in_at) }))}</span>` : ""}
            </div>
            ${manage ? `<div class="vp-tm__act">
                <button type="button" class="vp-linkbtn" data-t="resend" data-id="${esc(m.id)}">${esc(t("teamp.resend"))}</button>
                <button type="button" class="vp-linkbtn" data-t="edit" data-id="${esc(m.id)}">${esc(t("teamp.edit"))}</button>
                <button type="button" class="vp-linkbtn is-danger" data-t="remove" data-id="${esc(m.id)}">${esc(t(confirmRemove === m.id ? "team.confirm" : "team.remove"))}</button>
            </div>` : ""}
        </div>`;
    }

    function renderTeam(keep) {
        const can = prof.is_holder;
        const team = prof.team.slice().sort((a, b) => (b.role === "holder") - (a.role === "holder") || String(a.name || a.email).localeCompare(String(b.name || b.email)));
        $("teamCount").textContent = team.length === 1 ? t("teamp.countOne") : t("teamp.count", { n: team.length });
        $("teamBody").innerHTML = `
            ${flashHtml("team")}
            <div>${team.map(person).join("")}</div>
            ${can ? `<label class="vp-check vp-tm__all"><input type="checkbox" id="contactAll" ${prof.contact_for_all ? "checked" : ""}> <span>${esc(t("setup.all"))}<small>${esc(t("setup.allSub"))}</small></span></label>` : ""}
            ${can ? (open === "add" ? personForm(null) : `<div class="popup-buttons"><button type="button" class="auth-button" data-t="add">${esc(t("team.add"))}</button></div>`) : ""}
            <p class="auth-inline-copy">${esc(t(can ? "team.note" : "teamp.holderOnly", { name: holderName() }))}</p>
            <div class="vp-tm__roles"><h3>${esc(t("role.what"))}</h3>${VP.ROLES.map(r => `<p><strong>${esc(t(`role.${r}`))}:</strong> ${esc(t(`role.${r}Desc`))}</p>`).join("")}</div>`;
        restore($("teamForm"), keep);
    }

    const say = (text, type) => { flashes.team = { text, type }; };
    $("teamBody").addEventListener("click", async e => {
        const b = e.target.closest("[data-t]");
        if (!b || busy) return;
        const what = b.dataset.t, id = b.dataset.id;
        const m = prof.team.find(x => x.id === id);
        const name = m ? m.name || m.email : "";
        if (what !== "remove") confirmRemove = null;
        if (what === "add" || what === "edit") { open = what === "add" ? "add" : id; renderTeam(); $("teamForm").elements.name.focus(); return; }
        if (what === "cancel") { open = null; renderTeam(); return; }
        if (what === "remove" && confirmRemove !== id) { confirmRemove = id; renderTeam(); return; }
        if (VP.isPreview()) { confirmRemove = null; say(VP.errText("view_only"), "error"); renderTeam(); return; }
        busy = true; b.disabled = true;
        try {
            const res = await VP.api("vendor-api", what === "remove" ? "team_remove" : "team_resend", { id });
            confirmRemove = null;
            if (!res.ok) say(VP.errText(res.error), "error");
            else { say(t(what === "remove" ? "team.removed" : "teamp.resent", { name }), "success"); if (what === "remove") await load(); }
            renderTeam();
        } finally { busy = false; }
    });

    $("teamBody").addEventListener("submit", async e => {
        e.preventDefault();
        if (busy) return;
        const f = e.target, msg = $("teamFormMsg"), btn = $("teamSendBtn");
        const editing = open !== "add" ? open : null;
        const body = { name: f.elements.name.value.trim(), title: f.elements.title.value.trim(), email: f.elements.email.value.trim(), phone: f.elements.phone.value.trim(), access: f.elements.access.value };
        const missing = ["name", "email", "access"].filter(k => !body[k]);
        if (missing.length) { VP.markFields(f, missing); VP.setMessage(msg, VP.errText("missing_fields"), "error"); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) { VP.markFields(f, ["email"]); VP.setMessage(msg, VP.errText("bad_email"), "error"); return; }
        busy = true; btn.disabled = true; btn.textContent = t(editing ? "saving" : "team.sending");
        try {
            const res = editing
                ? await VP.api("vendor-api", "team_update", { id: editing, name: body.name, title: body.title, phone: body.phone, access: body.access })
                : await VP.api("vendor-api", "team_add", body);
            if (!res.ok) { VP.markFields(f, res.fields || []); VP.setMessage(msg, VP.errText(res.error), "error"); return; }
            open = null;
            await load();
            say(t(editing ? "teamp.saved" : res.emailed ? "team.added" : "team.addedNoEmail", { name: body.name }), "success");
            renderTeam();
        } finally {
            busy = false;
            if (btn.isConnected) { btn.disabled = false; btn.textContent = t(editing ? "save" : "team.send"); }
        }
    });

    // "I am the contact information for all listed below": saved right away.
    $("teamBody").addEventListener("change", async e => {
        if (e.target.id !== "contactAll" || busy) return;
        if (VP.isPreview()) { e.target.checked = !e.target.checked; say(VP.errText("view_only"), "error"); renderTeam(); return; }
        const on = e.target.checked;
        busy = true;
        const res = await VP.api("vendor-api", "setup_save", { contact_for_all: on, roles: [] });
        busy = false;
        if (!res.ok) say(VP.errText(res.error), "error"); else { VP.forgetMe(); await load(); say(t("saved"), "success"); }
        renderTeam();
    });

    /* ---------- my info ---------- */
    function renderMe(keep) {
        const u = VP.me.user;
        $("meForm").innerHTML = `
            <label class="auth-field">${esc(t("apply.name"))}<input type="text" name="name" maxlength="120" autocomplete="name" value="${esc(u.name || "")}"></label>
            <label class="auth-field">${esc(t("apply.jobTitle"))}<input type="text" name="title" maxlength="120" autocomplete="organization-title" value="${esc(u.title || "")}"></label>
            <label class="auth-field">${esc(t("apply.phone"))}<input type="tel" name="phone" maxlength="40" autocomplete="tel" value="${esc(u.phone || "")}"></label>
            <label class="auth-field">${esc(t("profile.myEmail"))}<input type="email" value="${esc(u.email)}" disabled class="vp-readonly"></label>
            <p class="auth-message hidden" id="meMessage" role="alert"></p>
            ${flashHtml("me")}
            <div class="popup-buttons"><button type="submit" class="auth-button" id="meSaveBtn">${esc(t("save"))}</button></div>`;
        restore($("meForm"), keep);
    }

    $("meForm").addEventListener("submit", async e => {
        e.preventDefault();
        const f = e.target;
        const body = { name: f.elements.name.value.trim(), title: f.elements.title.value.trim(), phone: f.elements.phone.value.trim() };
        if (!body.name) { VP.markFields(f, ["name"]); VP.setMessage($("meMessage"), VP.errText("missing_fields"), "error"); return; }
        const btn = $("meSaveBtn");
        btn.disabled = true; btn.textContent = t("saving");
        const res = await VP.api("vendor-api", "update_me", body);
        btn.disabled = false; btn.textContent = t("save");
        if (!res.ok) { VP.setMessage($("meMessage"), VP.errText(res.error), "error"); return; }
        Object.assign(VP.me.user, body);
        await load();
        flashes.me = { text: t("saved"), type: "success" };
        renderMe(); renderTeam(snapshot($("teamForm")));
    });

    /* ---------- helpers ---------- */
    function snapshot(form) {
        const out = {};
        if (form) Array.from(form.elements).forEach(el => { if (el.name && !el.disabled) out[el.name] = el.value; });
        return form ? out : null;
    }
    function restore(form, keep) { if (form && keep) Object.entries(keep).forEach(([k, v]) => { if (form.elements[k]) form.elements[k].value = v; }); }
    function rerender() { const team = snapshot($("teamForm")), mine = $("meForm").elements.length ? snapshot($("meForm")) : null; renderTeam(team); renderMe(mine); }

    if (prof) { renderTeam(); renderMe(); $("teamGrid").classList.remove("hidden"); VP.ready(); }
    document.addEventListener("vp:lang", () => { if (prof) rerender(); });
    const res = await first.fresh;
    if (!res.ok) { if (!prof) pageError(res.error); return; }
    if (prof && VP.same(res, prof)) return;
    prof = res;
    rerender();
    $("teamGrid").classList.remove("hidden");
    VP.ready();
})();
