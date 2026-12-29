/* Who handles what (2026-12-29) — the account holder's first-visit setup.
   Home opens it until it's saved; Skip asks again in 14 days (vendor-api
   "setup_save"). The same choices are on the Team logins page any time.
   One role per person; several people can share a role. Nobody can be made
   an account holder here: that comes from the application Leeward approves. */
(function () {
    "use strict";
    const { t, esc } = VP;
    const ROLES = ["company", "bidding", "accounting", "field"];
    VP.ROLES = ROLES;

    VP.roleSelect = (name, value, chosen) => `<select name="${name}">
        ${chosen === false || !value ? `<option value="" selected>${esc(t("role.pick"))}</option>` : ""}
        ${ROLES.map(r => `<option value="${r}" ${chosen !== false && r === value ? "selected" : ""}>${esc(t(`role.${r}`))}</option>`).join("")}</select>`;

    VP.openSetup = async function (onDone) {
        const res = await VP.api("vendor-api", "profile");
        if (!res.ok || !res.is_holder) return;
        let team = res.team.filter(m => m.role !== "holder");
        const holder = res.team.find(m => m.is_me) || {};
        const picks = {};                       // id -> role
        team.forEach(m => { if (m.access_chosen) picks[m.id] = m.access; });
        let all = Boolean(res.contact_for_all), adding = null,   // null, or { role } while the invite form is open
            typed = {}, busy = false, message = null;

        const overlay = document.createElement("div");
        overlay.className = "popup-overlay popup-overlay--blur";
        document.body.appendChild(overlay);
        document.body.classList.add("popup-active");
        const close = () => { overlay.remove(); if (!document.querySelector(".popup-overlay:not(.hidden)")) document.body.classList.remove("popup-active"); };

        const names = r => team.filter(m => picks[m.id] === r).map(m => m.name || m.email).join(", ");
        function draw() {
            overlay.innerHTML = `
            <div class="popup workbook-popup vp-setup" role="dialog" aria-modal="true" aria-labelledby="setupTitle">
                <h2 id="setupTitle">${esc(t("setup.title", { company: res.company.friendly_name || res.company.legal_name }))}</h2>
                <p class="auth-inline-copy" style="margin:0 0 14px">${esc(t("setup.intro"))}</p>
                <label class="vp-check"><input type="checkbox" id="setupAll" ${all ? "checked" : ""}> <span>${esc(t("setup.all"))}</span></label>
                <div class="vp-setup__roles">${ROLES.map(r => `<div class="vp-row"><span class="vp-row__text"><strong>${esc(t(`role.${r}`))}</strong><small>${esc(t(`role.${r}Desc`))}</small></span>
                    <span class="vp-setup__who"><span>${esc(all ? holder.name || holder.email || "" : names(r) || t("setup.you"))}</span>
                        <button type="button" class="vp-linkbtn" data-s="add" data-role="${r}" aria-label="${esc(`${t("setup.invite")}: ${t(`role.${r}`)}`)}">${esc(t("setup.invite"))}</button></span></div>`).join("")}</div>
                <h3 class="vp-setup__h">${esc(t("setup.team"))}</h3>
                ${team.length ? team.map(m => `<label class="vp-setup__person"><span><strong>${esc(m.name || m.email)}</strong><small>${esc(m.email)}</small></span>${VP.roleSelect(`role:${esc(m.id)}`, picks[m.id])}</label>`).join("") : `<p class="auth-inline-copy" style="margin:0">${esc(t("setup.noTeam"))}</p>`}
                ${adding ? `<form class="auth-form vp-doc-form" id="setupAdd" novalidate>
                    <p class="company-form-section-title">${esc(t("setup.inviteTitle"))}</p>
                    <p class="auth-inline-copy" style="margin:0">${esc(t("setup.inviteSub"))}</p>
                    <div class="wizard-field-grid">
                        <label class="auth-field">${esc(t("team.name"))}<input type="text" name="name" maxlength="120" autocomplete="off"></label>
                        <label class="auth-field">${esc(t("team.email"))}<input type="email" name="email" maxlength="200" autocomplete="off"></label>
                    </div>
                    <label class="auth-field">${esc(t("role.label"))}${VP.roleSelect("access", adding.role)}</label>
                    <div class="popup-buttons"><button type="button" class="auth-button auth-button--secondary" data-s="cancelAdd">${esc(t("cancel"))}</button><button type="submit" class="auth-button">${esc(t("team.send"))}</button></div>
                </form>` : `<button type="button" class="auth-button auth-button--secondary vp-setup__add" data-s="add">${esc(t("setup.inviteBtn"))}</button>`}
                <p class="auth-message ${message ? message.type : "hidden"}" role="status">${esc(message ? message.text : "")}</p>
                <div class="popup-buttons">
                    <button type="button" class="auth-button auth-button--secondary" data-s="skip">${esc(t("setup.skip"))}</button>
                    <button type="button" class="auth-button" data-s="save">${esc(t("setup.save"))}</button>
                </div>
                <p class="auth-inline-copy" style="margin:8px 0 0">${esc(t("setup.later"))}</p>
            </div>`;
            message = null;
            const f = overlay.querySelector("#setupAdd");
            if (f) Object.entries(typed).forEach(([k, v]) => { f.elements[k].value = v; });   // keep what's typed when the popup redraws
        }
        draw();

        overlay.addEventListener("input", e => { if (e.target.closest("#setupAdd") && e.target.type !== "select-one") typed[e.target.name] = e.target.value; });

        overlay.addEventListener("change", e => {
            if (e.target.name === "access" && adding) { adding.role = e.target.value; return; }
            if (e.target.id === "setupAll") { all = e.target.checked; draw(); }
            const m = /^role:(.+)$/.exec(e.target.name || "");
            if (m) { if (e.target.value) picks[m[1]] = e.target.value; else delete picks[m[1]]; draw(); }
        });
        overlay.addEventListener("submit", async e => {
            e.preventDefault();
            if (busy) return;
            const f = e.target;
            const body = { name: f.elements.name.value.trim(), email: f.elements.email.value.trim(), access: f.elements.access.value };
            const missing = Object.keys(body).filter(k => !body[k]);
            const say = text => { const el = overlay.querySelector(".auth-message[role=status]"); VP.setMessage(el, text, "error"); };
            if (missing.length) { VP.markFields(f, missing); say(VP.errText("missing_fields")); return; }
            busy = true;
            const r = await VP.api("vendor-api", "team_add", body);
            busy = false;
            if (!r.ok) { VP.markFields(f, r.fields || []); say(VP.errText(r.error)); return; }
            const now = await VP.api("vendor-api", "profile");
            if (now.ok) { team = now.team.filter(m => m.role !== "holder"); team.forEach(m => { if (m.access_chosen && !(m.id in picks)) picks[m.id] = m.access; }); }
            adding = null; typed = {};
            message = { type: "success", text: t(r.emailed ? "team.added" : "team.addedNoEmail", { name: body.name }) };
            draw();
        });
        overlay.addEventListener("click", async e => {
            const act = e.target.closest("[data-s]")?.dataset.s;
            if (!act || busy) return;
            if (act === "add" || act === "cancelAdd") { adding = act === "add" ? { role: e.target.closest("[data-s]").dataset.role || "" } : null;
                if (!adding) typed = {};
                draw();
                if (adding) { const f = overlay.querySelector("#setupAdd"); f.scrollIntoView({ block: "center" }); f.elements.name.focus(); }
                return;
            }
            busy = true;
            const r = await VP.api("vendor-api", "setup_save", act === "skip" ? { skip: true }
                : { contact_for_all: all, roles: Object.entries(picks).map(([id, access]) => ({ id, access })) });
            busy = false;
            if (!r.ok) { message = { type: "error", text: VP.errText(r.error) }; draw(); return; }
            VP.forgetMe();
            close();
            if (typeof onDone === "function") onDone(act);
        });
        overlay.querySelector("#setupAll").focus();
    };
})();
