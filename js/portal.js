/* ===========================================================
   VENDOR PORTAL — shared code for every page
   - Talks only to the vendor Edge Functions (vendor-auth, vendor-api,
     vendor-apply). Vendors never get a Supabase login, so none of the
     staff tables are reachable from here.
   - Keeps the portal session token in localStorage ("vp-session").
   - English / Spanish (js/i18n.js) with the language circle.
   - Draws the top bar, footer and phone tab bar on signed-in pages.
=========================================================== */
(function () {
    "use strict";

    const CFG = window.VENDOR_PORTAL_CONFIG || {};
    const STR = window.VP_STRINGS || { en: {}, es: {} };
    const TZ = "America/New_York";

    /* ---------- storage (never throws) ---------- */
    const store = {
        get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    };

    /* ---------- language ---------- */
    let lang = store.get("vp-lang");
    if (lang !== "en" && lang !== "es") lang = /^es\b/i.test(navigator.language || "") ? "es" : "en";

    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    // Plain text. Use tHtml() for the keys ending in "Html".
    function t(key, vars) {
        let s = (STR[lang] && STR[lang][key]) ?? (STR.en && STR.en[key]) ?? key;
        if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? ""));
        return s;
    }
    function tHtml(key, vars) {
        let s = (STR[lang] && STR[lang][key]) ?? (STR.en && STR.en[key]) ?? esc(key);
        if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => esc(vars[k] ?? ""));
        return s;
    }

    function applyI18n(root) {
        const scope = root || document;
        scope.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
        scope.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = tHtml(el.dataset.i18nHtml); });
        scope.querySelectorAll("[data-i18n-ph]").forEach(el => { el.setAttribute("placeholder", t(el.dataset.i18nPh)); });
        scope.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
        document.documentElement.lang = lang;
        const titleKey = document.documentElement.dataset.title;
        if (titleKey) document.title = t(titleKey);
    }

    function setLang(next, { save = true } = {}) {
        if (next !== "en" && next !== "es") return;
        const changed = next !== lang;
        lang = next;
        store.set("vp-lang", lang);
        applyI18n(document);
        document.querySelectorAll('.lang-fab input[name="vendor-lang"]').forEach(i => { i.checked = i.value === lang; });
        document.querySelectorAll("[data-set-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.setLang === lang)));
        if (changed) document.dispatchEvent(new CustomEvent("vp:lang", { detail: { lang } }));
        // Their emails follow this too.
        if (save && changed && getSession() && !isPreview()) api("vendor-api", "set_language", { language: lang });
    }

    function mountLangFab() {
        if (document.querySelector(".lang-fab")) return;
        const fab = document.createElement("details");
        fab.className = "lang-fab";
        fab.innerHTML = `
            <summary aria-label="Language / Idioma">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"></path></svg>
                <span class="lang-fab__code"></span>
                <span class="lang-fab__hint">Change language · Cambiar idioma</span>
            </summary>
            <div class="lang-fab__menu" role="radiogroup" aria-label="Language">
                <p class="lang-fab__title">Language · Idioma</p>
                <label class="lang-fab__opt"><input type="radio" name="vendor-lang" value="en"><span>English</span><small>EN</small></label>
                <label class="lang-fab__opt"><input type="radio" name="vendor-lang" value="es"><span>Español</span><small>ES</small></label>
            </div>`;
        document.body.appendChild(fab);
        if (store.get("vp-lang-picked")) fab.classList.add("is-picked");
        fab.querySelectorAll("input").forEach(i => {
            i.checked = i.value === lang;
            i.addEventListener("change", () => {
                setLang(i.value);
                fab.open = false;
                store.set("vp-lang-picked", "1");
                fab.classList.add("is-picked");
            });
        });
        document.addEventListener("click", e => { if (fab.open && !fab.contains(e.target)) fab.open = false; });
        document.addEventListener("keydown", e => { if (e.key === "Escape") fab.open = false; });
    }

    /* ---------- formatting ---------- */
    const locale = () => (lang === "es" ? "es-US" : "en-US");

    function fmtDateTime(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleString(locale(), { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    }
    function fmtShort(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleString(locale(), { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    }
    // A date-only value like "2026-11-15".
    function fmtDay(value, withYear = true) {
        if (!value) return "";
        const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
        if (Number.isNaN(d.getTime())) return "";
        const opts = { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) opts.timeZone = TZ;
        return d.toLocaleDateString(locale(), opts);
    }
    function fmtMoney(n) {
        if (n == null || n === "") return "";
        return Number(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
    }
    function daysLeft(iso) {
        const ms = new Date(iso).getTime() - Date.now();
        if (!(ms > 0)) return null;
        return Math.ceil(ms / 86400000);
    }
    function daysLeftText(iso) {
        const ms = new Date(iso).getTime() - Date.now();
        if (!(ms > 0)) return "";
        if (ms < 86400000 && new Date(iso).toDateString() === new Date().toDateString()) return t("days.today");
        const n = Math.ceil(ms / 86400000);
        return n === 1 ? t("days.one") : t("days.left", { n });
    }

    /* ---------- session ---------- */
    // Staff "View as vendor" preview (2026-11-12): the staff portal opens the
    // portal in a frame at …#preview=<token>. That read-only token lives in
    // sessionStorage (this tab/frame only) and never touches a real vendor's
    // saved session.
    const PREVIEW_KEY = "vp-preview";
    const previewToken = () => { try { return window.sessionStorage.getItem(PREVIEW_KEY); } catch (e) { return null; } };
    (function takePreviewToken() {
        const m = /(?:^#|&)preview=([^&]+)/.exec(location.hash || "");
        if (!m) return;
        try {
            Object.keys(window.sessionStorage).forEach(k => window.sessionStorage.removeItem(k)); // fresh: no cached pages
            window.sessionStorage.setItem(PREVIEW_KEY, decodeURIComponent(m[1]));
        } catch (e) { /* storage blocked */ }
        history.replaceState(null, "", location.pathname + location.search);
    })();
    // One line for a draw or VPO that needs the vendor (Home and the company dashboard).
    const dueText = d => (d.what === "vpo" ? t("due.vpo", { n: String(d.number).padStart(2, "0") }) : t(d.what === "answered" ? "due.answered" : "due.back", { draw: d.draw ? t("due.draw", { n: d.draw }) : t("due.ret"), po: d.po_number }));
    const isPreview = () => Boolean(previewToken());
    const getSession = () => previewToken() || store.get("vp-session");
    const setSession = token => {
        if (isPreview()) { try { window.sessionStorage.removeItem(PREVIEW_KEY); } catch (e) { /* ignore */ } if (!token) return; }
        store.set("vp-session", token || null);
    };

    /* ---------- page data cache (instant pages) ----------
       Every page used to wait on the server before showing anything. Now
       each read (me, invites, invite, projects, project, profile) is
       remembered for this browser session; a page shows the remembered
       copy instantly and swaps in the fresh one when it arrives (usually
       identical, so nothing visibly changes). Same idea as the Staff
       Portal. Cleared on sign out; tied to the session token. */
    const READ_ACTIONS = new Set(["me", "invites", "invite", "invite_group", "projects", "project", "profile", "pos", "po", "billing", "draw_po", "dashboard"]);
    // Bump CACHE_VERSION whenever vendor-api's answers change shape (new or
    // renamed fields). Copies saved by an older version are thrown away, so
    // a page never flashes a stale copy that's missing the new fields.
    const CACHE_VERSION = "12"; // 12: invites grouped by project (2026-12-31); 11: roles (access), four coverages (2026-12-29); 10: projects carry COI certificates + work_completed_on (2026-12-29); 9: me carries memberships, My Dashboard (2026-12-17); 8: projects carry proposal_request (2026-12-11); 3: projects carry review (2026-11-10); 4: contract initials / Leeward signature (2026-11-19); 5: pos carry payment totals (2026-12-08); 6: review.update_requested_at (2026-12-10); 7: project notes + schedule tabs (2026-12-10)
    const CACHE_PREFIX = `vp-c:v${CACHE_VERSION}:`;
    const ME_KEY = `vp-me:v${CACHE_VERSION}`;
    // Drop copies left by older versions (they never match again anyway).
    try {
        Object.keys(window.sessionStorage)
            .filter(k => (k.startsWith("vp-c:") && !k.startsWith(CACHE_PREFIX)) || (k.startsWith("vp-me") && k !== ME_KEY))
            .forEach(k => window.sessionStorage.removeItem(k));
    } catch (e) { /* private mode */ }
    function cacheKey(fn, action, body) {
        const b = { ...body }; delete b.session;
        return `${CACHE_PREFIX}${fn}:${action}:${JSON.stringify(b)}`;
    }
    function peek(fn, action, body = {}) {
        try {
            const c = JSON.parse(window.sessionStorage.getItem(cacheKey(fn, action, body)) || "null");
            return c && c.s === getSession() && c.d && c.d.ok ? c.d : null;
        } catch (e) { return null; }
    }
    function remember(fn, action, body, data) {
        if (!data || !data.ok || !READ_ACTIONS.has(action)) return;
        try { window.sessionStorage.setItem(cacheKey(fn, action, body), JSON.stringify({ s: getSession(), d: data })); } catch (e) { /* full / private mode */ }
    }
    function clearCache() {
        try {
            Object.keys(window.sessionStorage).filter(k => k.startsWith("vp-c:")).forEach(k => window.sessionStorage.removeItem(k));
        } catch (e) { /* ignore */ }
    }
    // { cached, fresh }: cached = last copy (or null), fresh = promise of the server's answer.
    function swr(action, body = {}) {
        return { cached: peek("vendor-api", action, body), fresh: api("vendor-api", action, body) };
    }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    // Save an answer we already have (e.g. each project from the My Projects
    // list) as if the server had sent it, so that page opens instantly.
    function seed(action, body, data) { remember("vendor-api", action, body, data); }

    /* ---------- API ---------- */
    async function api(fn, action, body = {}) {
        if (!CFG.supabaseUrl) return { ok: false, error: "network" };
        const payload = { action, ...body };
        if (fn === "vendor-api") payload.session = getSession();
        let res;
        try {
            res = await fetch(`${CFG.supabaseUrl.replace(/\/$/, "")}/functions/v1/${fn}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: CFG.anonKey, Authorization: `Bearer ${CFG.anonKey}` },
                body: JSON.stringify(payload),
            });
        } catch (e) {
            return { ok: false, error: "network" };
        }
        let data = null;
        try { data = await res.json(); } catch (e) { /* not JSON */ }
        if (!data) return { ok: false, error: res.ok ? "generic" : "network" };
        if (data.ok === false && data.error === "signed_out" && fn === "vendor-api") {
            setSession(null);
            const next = encodeURIComponent(location.pathname.split("/").pop() + location.search);
            location.replace(`index.html?next=${next}`);
            return new Promise(() => {}); // page is leaving
        }
        remember(fn, action, body, data);
        return data;
    }

    function errText(code) {
        const key = `err.${code}`;
        const s = t(key);
        return s === key ? t("err.generic") : s;
    }

    /* ---------- uploads (straight to Storage with a one-time slot) ---------- */
    let storageClient = null;
    async function uploadToSlot(slot, file) {
        try {
            if (!storageClient) {
                if (!window.supabase || !window.supabase.createClient) throw new Error("supabase-js missing");
                storageClient = window.supabase.createClient(CFG.supabaseUrl, CFG.anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
            }
            const { error } = await storageClient.storage.from(slot.bucket).uploadToSignedUrl(slot.path, slot.token, file, { contentType: "application/pdf" });
            return !error;
        } catch (e) {
            console.error("Upload failed:", e);
            return false;
        }
    }

    /* ---------- file preview (in the portal — never a new tab) ---------- */
    let previewEl = null;
    let previewReq = null;

    function previewKind(name) {
        const n = String(name || "").toLowerCase();
        if (/\.pdf$/.test(n)) return "pdf";
        if (/\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/.test(n)) return "image";
        return "other";
    }

    function closePreview() {
        if (!previewEl) return;
        previewEl.classList.add("hidden");
        previewEl.querySelector(".file-preview-body").innerHTML = "";
        if (!document.querySelector(".popup-overlay:not(.hidden)")) document.body.classList.remove("popup-active");
        previewReq = null;
    }

    // preview({ name, getUrl, getDownloadUrl }) — both getters resolve to a URL.
    async function preview(req) {
        if (!previewEl) {
            previewEl = document.createElement("div");
            previewEl.className = "popup-overlay hidden";
            previewEl.id = "vpPreviewOverlay";
            previewEl.innerHTML = `
                <div class="popup popup--preview" role="dialog" aria-modal="true" aria-labelledby="vpPreviewTitle">
                    <div class="file-preview-header">
                        <h2 id="vpPreviewTitle"></h2>
                        <div style="display:flex;align-items:center;gap:8px;flex:0 0 auto">
                            <button type="button" class="workbook-btn workbook-btn--download" data-preview="download"></button>
                            <button type="button" class="file-preview-close-btn" data-preview="close">✕</button>
                        </div>
                    </div>
                    <div class="file-preview-body"></div>
                </div>`;
            document.body.appendChild(previewEl);
            previewEl.addEventListener("click", async e => {
                if (e.target === previewEl || e.target.closest('[data-preview="close"]')) { closePreview(); return; }
                if (e.target.closest('[data-preview="download"]') && previewReq) {
                    const r = previewReq;
                    const url = await r.getDownloadUrl().catch(() => null);
                    if (url) downloadUrl(url, r.name);
                }
            });
            document.addEventListener("keydown", e => { if (e.key === "Escape" && previewEl && !previewEl.classList.contains("hidden")) closePreview(); });
        }
        previewReq = req;
        const body = previewEl.querySelector(".file-preview-body");
        previewEl.querySelector("#vpPreviewTitle").textContent = req.name || "";
        previewEl.querySelector('[data-preview="download"]').textContent = t("btn.download");
        previewEl.querySelector('[data-preview="download"]').classList.toggle("hidden", !req.getDownloadUrl);
        previewEl.querySelector('[data-preview="close"]').setAttribute("aria-label", t("preview.close"));
        body.innerHTML = `<div class="file-preview-loading">${esc(t("preview.loading"))}</div>`;
        previewEl.classList.remove("hidden");
        document.body.classList.add("popup-active");
        const url = await req.getUrl().catch(() => null);
        if (previewReq !== req) return;
        if (!url) { body.innerHTML = `<div class="file-preview-error">${esc(t("preview.error"))}</div>`; return; }
        const kind = req.kind || previewKind(req.name);
        if (kind === "image") {
            body.innerHTML = `<img class="file-preview-image" alt="${esc(req.name || "")}">`;
            body.querySelector("img").src = url;
        } else if (kind === "pdf") {
            body.innerHTML = `<iframe class="file-preview-frame" title="${esc(req.name || "")}"></iframe>`;
            body.querySelector("iframe").src = url;
        } else {
            body.innerHTML = `<div class="file-preview-unsupported"><p>${esc(t("preview.unsupported"))}</p></div>`;
        }
    }

    // Saves a file without leaving the page (the URL is a signed "download" link).
    function downloadUrl(url, name) {
        const a = document.createElement("a");
        a.href = url;
        if (name) a.download = name;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    /* ---------- messages ---------- */
    function setMessage(el, text, type) {
        if (!el) return;
        el.textContent = text || "";
        el.className = `auth-message ${type || ""}`.trim();
        el.classList.toggle("hidden", !text);
    }

    function markFields(form, fields) {
        form.querySelectorAll(".is-invalid").forEach(el => el.classList.remove("is-invalid"));
        (fields || []).forEach(name => {
            const input = form.querySelector(`[name="${name}"]`);
            if (input) input.classList.add("is-invalid");
        });
        const first = form.querySelector(".is-invalid");
        if (first) first.focus();
    }

    /* ---------- signed-in shell ---------- */
    let me = null;

    // Who's signed in. The answer is cached for this browser tab session so
    // the header/sidebar draw instantly on every page; it's refreshed in the
    // background (and a signed-out session still sends them to sign in).
    function readMeCache() {
        try {
            const c = JSON.parse(window.sessionStorage.getItem(ME_KEY) || "null");
            return c && c.session === getSession() && c.data && c.data.ok ? c.data : null;
        } catch (e) { return null; }
    }
    function writeMeCache(data) {
        try { window.sessionStorage.setItem(ME_KEY, JSON.stringify({ session: getSession(), data })); } catch (e) { /* ignore */ }
    }

    async function requireMe({ allowPending = false } = {}) {
        if (!getSession()) {
            const next = encodeURIComponent(location.pathname.split("/").pop() + location.search);
            location.replace(`index.html?next=${next}`);
            return new Promise(() => {});
        }
        const cached = readMeCache();
        const fresh = api("vendor-api", "me").then(d => { if (d && d.ok) writeMeCache(d); return d; });
        // Waiting-for-approval vendors always re-check, so approval shows up right away.
        const data = cached && cached.company ? cached : await fresh;
        if (!data.ok) { window.VP.ready(); return { error: data.error }; }
        me = data;
        if (!data.company && !allowPending) {
            location.replace("pending.html");
            return new Promise(() => {});
        }
        const area = PAGE_AREA[(location.pathname.split("/").pop() || "").replace(/\.html$/i, "")];
        if (data.company && area && !can(area)) {
            // A role changed a minute ago? Trust the server, not the remembered copy.
            if (data === cached) { const now = await fresh; if (now.ok) { me = now; if (can(area)) return now; } }
            noAccess();
            return new Promise(() => {});
        }
        return data;
    }

    // After roles or setup change: ask the server again on the next page.
    function forgetMe() { try { window.sessionStorage.removeItem(ME_KEY); } catch (e) { /* ignore */ } }

    async function signOut() {
        const wasPreview = isPreview();
        const token = getSession();
        setSession(null);
        try { window.sessionStorage.removeItem(ME_KEY); } catch (e) { /* ignore */ }
        clearCache();
        if (token) await api("vendor-auth", "sign_out", { session: token });
        location.replace(wasPreview ? "index.html#preview-ended" : "index.html");
    }

    /* ---------- Signed-in shell (2026-11-10 redesign) ----------
       Light top bar with the Leeward mark, tabs (Home, Invites, Projects
       — 2026-12-08), and the account menu (Company profile, Team logins,
       Vendor Help Center, EN/ES, Sign out), the two brand
       waves as its bottom edge, a navy footer, and on phones a bottom tab
       bar. Replaces the staff-style dark sidebar. Styles: css/theme.css. */
    const ICONS = {
        home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"></path><path d="M5 10v10h14V10"></path><path d="M10 20v-6h4v6"></path></svg>',
        account: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6"></path></svg>',
        invites: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4z"></path><path d="M4 9h16"></path><path d="M9 13h6"></path></svg>',
        projects: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>',
        invoices: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h9l5 5v15H6z"></path><path d="M14 2v6h6"></path><path d="M9 13h6M9 17h4"></path></svg>',
        profile: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8l6 6v12z"></path><path d="M14 3v6h6"></path></svg>',
        faq: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"></path><path d="M12 17h.01"></path></svg>',
    };
    // Top bar (2026-12-08): Home, Invites, Projects. Company profile, team
    // logins and the Help Center moved into the account menu. Billing
    // (invoices.html, po.html) lives under Projects.
    const NAV = [
        { key: "home", href: "home.html", label: "tab.home" },
        { key: "invites", href: "invites.html", label: "tab.invites", badge: "invites" },
        { key: "projects", href: "projects.html", label: "tab.projects", badge: "projects" },
    ];
    /* ---------- roles (2026-12-29) ----------
       The account holder has everything; a teammate has one role and sees
       only that part. The server decides (vendor-api ROLE_ACTIONS); this just
       hides what they can't use. can("bidding") = me, on this company. */
    const accessIs = (access, areas) => access === "holder" || areas.includes(access);
    const myAccess = () => me?.user?.access || (me?.user?.role === "holder" ? "holder" : "field");
    const can = (...areas) => accessIs(myAccess(), areas);
    const roleName = access => t(access === "holder" ? "team.holder" : `role.${access || "field"}`);
    // Pages that belong to one role. Not listed = everyone (trimmed by role).
    const PAGE_AREA = { invites: "bidding", invite: "bidding", profile: "company", coi: "company", po: "accounting" };
    const NAV_AREA = { invites: "bidding", company: "company", coi: "company" };
    const navOk = n => !NAV_AREA[n.key] || can(NAV_AREA[n.key]);

    // Their role doesn't include this page: say so, and who can change it.
    function noAccess() {
        renderShell("none");
        const main = document.querySelector(".main-content");
        if (main) main.innerHTML = `<div class="vp-empty vp-noaccess"><strong>${esc(t("na.title"))}</strong><span>${esc(t("na.body", { role: roleName(myAccess()), holder: me?.holder_name || t("team.holder") }))}</span><a class="auth-button" href="home.html">${esc(t("na.home"))}</a></div>`;
        window.VP.ready();
    }

    // Company header tabs (2026-12-17): the company's own pages. Company
    // profile and Team moved here from the account menu.
    const CO_TABS = [
        ...NAV,
        { key: "company", href: "profile.html", label: "menu.company" },
        { key: "coi", href: "coi.html", label: "menu.coi" },        // 2026-12-29
        { key: "team", href: "team.html", label: "menu.team" },     // its own page since 2026-12-29
    ];
    const NAV_PARENT = { invite: "invites", project: "projects", invoices: "projects", po: "projects", profile: "company" };
    // Pages that belong to the person, not to one company: no company header.
    const ACCOUNT_PAGES = new Set(["dashboard", "account", "addcompany"]);  // only when they have 2+ companies
    const MENU_ICONS = {
        company: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"></path>',
        team: '<circle cx="9" cy="8" r="3"></circle><path d="M3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 1 0-1-5.8M21 20c0-2.2-1.6-4-4-4.6"></path>',
        coi: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M9 12l2 2 4-4"></path>',
        help: '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"></path>',
        out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"></path>',
        dash: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect>',
        add: '<circle cx="12" cy="12" r="9"></circle><path d="M12 8v8M8 12h8"></path>',
    };
    const svgIcon = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    // The account menu's links, shared by the top bar menu and the phone sheet.
    // 2026-12-17: the account menu belongs to the person (My Dashboard, Add
    // another company, Help, language, sign out). On phones it also carries
    // the company's profile and team, since there's no company tab row there.
    // One company only (2026-12-17): no My Dashboard, no switching — the
    // portal looks like it did before. It all comes back with a second company.
    function hasManyCompanies() {
        return (me?.memberships || []).filter(m => m.status === "active" && m.company_id != null).length > 1;
    }

    // Companies they've applied for that Leeward hasn't approved yet.
    function pendingCompanies() {
        return (me?.memberships || []).filter(m => m.status === "pending" && m.company_id == null);
    }

    // On a company's Home: "<company> is waiting for The Leeward Group's approval".
    function mountPendingNotice() {
        const list = pendingCompanies();
        const main = document.querySelector(".main-content");
        if (!list.length || !main || main.querySelector(".vp-pending-note")) return;
        const box = document.createElement("div");
        box.className = "vp-pending-note";
        box.setAttribute("role", "status");
        box.innerHTML = list.map(m => `<p><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>
            <span>${esc(t("menu.pendingNotice", { company: m.name || t("menu.pendingName") }))}${m.applied_at ? ` · ${esc(t("menu.appliedOn", { date: fmtDay(m.applied_at) }))}` : ""}</span></p>`).join("");
        const band = main.querySelector(".vp-home-band, .hero-section, .vp-dash-band");
        if (band) band.after(box); else main.prepend(box);
    }

    // "Your companies" (2026-12-17): switch between companies from any page.
    // The one you're in has a check; pending applications can't be opened yet.
    function companyList(currentId) {
        const list = (me?.memberships || []).filter(m => m.status === "active" || m.status === "pending");
        if (!list.length) return "";
        const check = '<svg class="vp-menu__check" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>';
        return `<div class="vp-menu__label" data-i18n="menu.companies"></div>
            ${list.map(m => m.status === "active" && m.company_id != null
                ? `<button type="button" class="vp-menu__co ${String(m.company_id) === String(currentId) ? "is-current" : ""}" role="menuitem" data-switch-co="${esc(m.company_id)}">
                        <span><span>${esc(m.name || "")}</span><small>${esc(roleName(m.access || (m.role === "holder" ? "holder" : "field")))}</small></span>
                        ${String(m.company_id) === String(currentId) ? check : ""}
                   </button>`
                : `<div class="vp-menu__co is-pending"><span><span>${m.name ? esc(m.name) : `<span data-i18n="menu.pendingName"></span>`}</span><small>${esc(t("menu.pendingCo"))}${m.applied_at ? ` · ${esc(t("menu.appliedOn", { date: fmtDay(m.applied_at) }))}` : ""}</small></span></div>`).join("")}`;
    }

    function accountMenu(user, email, withCompany, currentId, withLang) {
        const item = (href, icon, label, sub) => `<a href="${href}" role="menuitem"><span class="vp-menu__icon">${svgIcon(MENU_ICONS[icon])}</span><span><span data-i18n="${label}"></span><small data-i18n="${sub}"></small></span></a>`;
        const many = hasManyCompanies();
        return `<div class="vp-menu__who"><strong>${esc(user)}</strong><span>${esc(email)}</span></div>
            ${many || pendingCompanies().length ? `${companyList(currentId)}<div class="vp-menu__sep"></div>` : ""}
            ${many ? item("dashboard.html", "dash", "menu.dashboard", "menu.dashboardSub") : ""}
            ${withCompany && can("company") ? item("profile.html", "company", "menu.company", "menu.companySub") : ""}
            ${withCompany && can("company") ? item("coi.html", "coi", "menu.coi", "menu.coiSub") : ""}
            ${withCompany ? item("team.html", "team", "menu.team", "menu.teamSub") : ""}
            ${isPreview() ? "" : item("add-company.html", "add", "menu.addCompany", "menu.addCompanySub")}
            ${item("help.html", "help", "menu.help", "menu.helpSub")}
            ${withLang ? `<div class="vp-menu__lang"><span data-i18n="menu.language"></span>${langSwitch()}</div>` : ""}
            <button type="button" class="vp-signout" role="menuitem"><span class="vp-menu__icon">${svgIcon(MENU_ICONS.out)}</span><span data-i18n="nav.signout"></span></button>`;
    }
    const WAVES_STRIP = `<svg class="vp-top__waves" aria-hidden="true" viewBox="0 0 1440 14" preserveAspectRatio="none">
            <path d="M0 6 C 240 1, 480 12, 720 6 S 1200 1, 1440 6" fill="none" stroke="#29A9E1" stroke-width="1.5" opacity="0.7" vector-effect="non-scaling-stroke"></path>
            <path d="M0 10 C 260 5, 520 14, 780 9 S 1220 4, 1440 9" fill="none" stroke="#1F74BC" stroke-width="1.5" opacity="0.8" vector-effect="non-scaling-stroke"></path>
        </svg>`;
    const LOGO = "assets/leeward-mark.png";

    function langSwitch() {
        return `<div class="vp-lang" role="group" aria-label="Language / Idioma">
            <button type="button" data-set-lang="en" aria-pressed="${lang === "en"}">EN</button>
            <button type="button" data-set-lang="es" aria-pressed="${lang === "es"}">ES</button>
        </div>`;
    }

    function renderShell(active) {
        active = NAV_PARENT[active] || active;
        const many = hasManyCompanies();
        // With one company, Help / Add company still show that company's strip.
        const accountLevel = (ACCOUNT_PAGES.has(active) && many) || !me?.company;
        const email = me?.user?.email || "";
        const company = me?.company ? (me.company.friendly_name || me.company.name) : "";
        const user = me?.user?.name || me?.user?.email || "";
        const initial = (user.trim()[0] || "?").toUpperCase();
        document.body.classList.add("vp-shell");
        if (me?.preview) mountPreview(company);

        const header = document.createElement("header");
        header.className = "vp-top";
        header.innerHTML = `
            <div class="vp-top__inner">
                <a class="vp-brand" href="${many ? "dashboard.html" : "home.html"}">
                    <img src="${LOGO}" alt="" width="40" height="35">
                    <span class="vp-brand__text"><span class="vp-brand__name">The Leeward Group</span><span class="vp-brand__sub" data-i18n="brand.sub"></span></span>
                </a>
                <span class="vp-top__fill"></span>
                <div class="vp-top__right">
                    ${langSwitch()}
                    <details class="vp-account">
                        <summary aria-label="${esc(user || "Account")}">
                            <span class="vp-avatar" aria-hidden="true">${esc(initial)}</span>
                            <span class="vp-account__who"><span class="vp-account__name">${esc(user)} - ${accountLevel ? `<span class="vp-account__none" data-i18n="menu.noCompany"></span>` : `<span class="vp-account__co-inline">${esc(company)}</span>`}</span></span>
                            <svg class="vp-account__caret" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>
                        </summary>
                        <div class="vp-account__menu vp-menu" role="menu">${accountMenu(user, email, false, accountLevel ? null : me?.company?.id, false)}</div>
                    </details>
                </div>
            </div>
            ${WAVES_STRIP}`;

        // Second header (2026-12-17): the company you're in, and its tabs.
        let coband = null;
        if (!accountLevel) {
            coband = document.createElement("div");
            coband.className = "vp-coband-wrap";
            // Company strip (2026-12-17, "Fewer layers" option C): one thin dark
            // bar under the top bar with ← My Dashboard, the company name + role
            // (click to switch companies) and the company's tabs. Banner goes under it.
            const currentId = me?.company?.id;
            coband.innerHTML = `
                <div class="vp-costrip">
                    <div class="vp-costrip__in">
                        ${many ? `<a class="vp-costrip__back" href="dashboard.html">← <span data-i18n="co.back"></span></a>
                        <span class="vp-costrip__sep" aria-hidden="true"></span>` : ""}
                        <details class="vp-costrip__co ${many ? "" : "is-single"}">
                            <summary>
                                <span class="vp-costrip__name">${esc(company)}</span>
                                <span class="vp-costrip__role">${esc(roleName(myAccess()))}</span>
                                ${many ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#A9D8F2" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>' : ""}
                            </summary>
                            <div class="vp-account__menu vp-menu vp-costrip__menu" role="menu">
                                ${companyList(currentId)}
                                <div class="vp-menu__sep"></div>
                                <a href="dashboard.html" role="menuitem"><span class="vp-menu__icon">${svgIcon(MENU_ICONS.dash)}</span><span><span data-i18n="menu.dashboard"></span><small data-i18n="menu.dashboardSub"></small></span></a>
                                ${isPreview() ? "" : `<a href="add-company.html" role="menuitem"><span class="vp-menu__icon">${svgIcon(MENU_ICONS.add)}</span><span><span data-i18n="menu.addCompany"></span><small data-i18n="menu.addCompanySub"></small></span></a>`}
                            </div>
                        </details>
                        <span class="vp-costrip__fill"></span>
                        <nav class="vp-costrip__tabs" aria-label="${esc(company)}">
                            ${CO_TABS.filter(navOk).map(n => `<a class="${active === n.key ? "is-active" : ""}" href="${n.href}" ${active === n.key ? 'aria-current="page"' : ""}><span data-i18n="${n.label}"></span>${n.badge ? `<span class="vp-count ${n.badge === "projects" ? "vp-count--warn" : ""} hidden" data-badge="${n.badge}"></span>` : ""}</a>`).join("")}
                        </nav>
                    </div>
                </div>`;
            const coMenu = coband.querySelector(".vp-costrip__co");
            // One company: the name is just a label, nothing to switch to.
            if (!many) coMenu.querySelector("summary").addEventListener("click", e => e.preventDefault());
            document.addEventListener("click", e => { if (coMenu.open && !coMenu.contains(e.target)) coMenu.open = false; });
            document.addEventListener("keydown", e => { if (e.key === "Escape") coMenu.open = false; });
        }

        const footer = makeFooter(true);

        const tabbar = document.createElement("nav");
        tabbar.className = "vp-tabbar";
        tabbar.setAttribute("aria-label", "Main");
        const phoneTabs = accountLevel ? [{ key: "dashboard", href: "dashboard.html", label: "menu.dashboard" }] : NAV.filter(navOk);
        tabbar.classList.toggle("vp-tabbar--account", accountLevel);
        tabbar.innerHTML = phoneTabs.map(n => `<a href="${n.href}" class="${active === n.key ? "is-active" : ""}" ${active === n.key ? 'aria-current="page"' : ""}><span>${ICONS[n.key] || svgIcon(MENU_ICONS.dash)}</span><span data-i18n="${n.label}"></span>${n.badge ? `<span class="vp-count ${n.badge === "projects" ? "vp-count--warn" : ""} hidden" data-badge="${n.badge}"></span>` : ""}</a>`).join("")
            + `<button type="button" class="${active === "account" ? "is-active" : ""}" data-open-sheet aria-haspopup="dialog"><span>${ICONS.account}</span><span data-i18n="tab.account"></span></button>`;

        // Phone: the account menu opens as a bottom sheet from the tab bar.
        const sheet = document.createElement("div");
        sheet.className = "vp-sheet";
        sheet.hidden = true;
        sheet.innerHTML = `<div class="vp-sheet__panel vp-menu" role="dialog" aria-modal="true" aria-label="Account"><span class="vp-sheet__grip" aria-hidden="true"></span>${accountMenu(user, email, !accountLevel, accountLevel ? null : me?.company?.id, true)}</div>`;
        const closeSheet = () => { sheet.hidden = true; document.body.classList.remove("vp-sheet-open"); };
        tabbar.querySelector("[data-open-sheet]").addEventListener("click", () => { sheet.hidden = false; document.body.classList.add("vp-sheet-open"); });
        sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });
        document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

        document.body.prepend(header);
        if (coband) { header.classList.add("vp-top--joined"); header.after(coband); }
        placeBanner();   // under this header (2026-12-11)
        document.body.appendChild(footer);
        document.body.appendChild(tabbar);
        document.body.appendChild(sheet);

        [header, sheet].forEach(el => el.querySelector(".vp-signout").addEventListener("click", e => { e.preventDefault(); signOut(); }));
        [header, sheet, coband].forEach(el => el && el.addEventListener("click", async e => {
            const b = e.target.closest("[data-switch-co]");
            if (!b) return;
            b.disabled = true;
            const res = await openCompany(b.dataset.switchCo, "home.html");
            if (!res.ok) { b.disabled = false; alert(errText(res.error)); }
        }));
        const acct = header.querySelector(".vp-account");
        document.addEventListener("click", e => { if (acct.open && !acct.contains(e.target)) acct.open = false; });
        document.addEventListener("keydown", e => { if (e.key === "Escape") acct.open = false; });
        [header, sheet].forEach(el => el.addEventListener("click", e => {
            const b = e.target.closest("[data-set-lang]");
            if (!b) return;
            setLang(b.dataset.setLang);
            store.set("vp-lang-picked", "1");
        }));
        [header, footer, tabbar, sheet, coband].forEach(el => el && applyI18n(el));
        if (active !== "invites" && !accountLevel) refreshInviteBadge(); // the invites page passes its own list
        if (active === "home" || active === "dashboard") mountPendingNotice();
    }

    // Signed-out pages that still use the portal layout (Help Center, FAQ):
    // the same top bar with just the mark, EN/ES and a Sign in button.
    function renderPublicShell() {
        document.body.classList.add("vp-shell", "vp-shell--public");
        const header = document.createElement("header");
        header.className = "vp-top";
        header.innerHTML = `
            <div class="vp-top__inner">
                <a class="vp-brand" href="index.html">
                    <img src="${LOGO}" alt="" width="40" height="35">
                    <span class="vp-brand__text"><span class="vp-brand__name">The Leeward Group</span><span class="vp-brand__sub" data-i18n="brand.sub"></span></span>
                </a>
                <div class="vp-top__right">${langSwitch()}<a class="auth-button vp-top__signin" href="index.html" data-i18n="footer.signin"></a></div>
            </div>
            ${WAVES_STRIP}`;
        header.addEventListener("click", e => {
            const b = e.target.closest("[data-set-lang]");
            if (!b) return;
            setLang(b.dataset.setLang);
            store.set("vp-lang-picked", "1");
        });
        document.body.prepend(header);
        placeBanner();   // under this header (2026-12-11)
        document.body.appendChild(makeFooter(false));
        applyI18n(header);
        applyI18n(document.querySelector(".vp-footer"));
        document.querySelector(".lang-fab")?.remove();
    }

    // One entry per project, holding all of its scopes (2026-12-31).
    function inviteGroups(list) {
        const map = new Map();
        (list || []).forEach(i => {
            const key = i.project_id || i.id;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(i);
        });
        return [...map.values()].map(items => {
            const byDue = items.slice().sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
            const waiting = items.filter(i => i.status === "sent" || i.status === "viewed");
            return { id: byDue[0].id, project_name: items[0].project_name, items, due_at: (waiting.length ? byDue.find(i => waiting.includes(i)) : byDue[0]).due_at, walkthrough_at: (byDue.find(i => i.walkthrough_at) || {}).walkthrough_at || null, waiting: waiting.length, sent_at: items.map(i => i.sent_at).sort().pop() };
        });
    }

    async function refreshInviteBadge(list) {
        if (!document.querySelector("[data-badge]") || !can("bidding")) return;
        let invites = list;
        if (!invites) {
            const cached = peek("vendor-api", "invites");
            if (cached) { refreshInviteBadge(cached.invites); }
            const data = await api("vendor-api", "invites");
            if (!data.ok) return;
            invites = data.invites;
        }
        const n = inviteGroups(invites.filter(i => i.open && (i.status === "sent" || i.status === "viewed" || i.needs))).length;
        // Projects waiting on a COI PDF.
        const p = new Set(invites.filter(i => i.coi_needed).map(i => i.project_id)).size;
        document.querySelectorAll('[data-badge="invites"]').forEach(b => { b.textContent = String(n); b.classList.toggle("hidden", n === 0); });
        document.querySelectorAll('[data-badge="projects"]').forEach(b => { b.textContent = String(p); b.classList.toggle("hidden", p === 0); });
    }

    /* ---------- switching companies (2026-12-17) ----------
       One login can be on several companies. The session points at one at
       a time; opening another company re-points it on the server, then
       forgets every remembered page (they belonged to the other company). */
    async function openCompany(companyId, href) {
        const current = me?.company?.id ?? readMeCache()?.company?.id;
        if (current != null && String(current) === String(companyId)) { location.href = href || "home.html"; return { ok: true }; }
        const res = await api("vendor-api", "switch_company", { company_id: companyId });
        if (!res.ok) return res;
        try { window.sessionStorage.removeItem(ME_KEY); } catch (e) { /* ignore */ }
        clearCache();
        location.href = href || "home.html";
        return res;
    }

    /* ---------- project paperwork: whose turn is it? (2026-11-10) ---------- */
    // What the vendor can do right now on a locked project. A contract Leeward
    // hasn't sent yet, or a COI with no template posted, isn't the vendor's move.
    function projectTodo(p) {
        const c = (p && p.checklist) || {};
        return {
            sign: !c.contract && p?.contract?.status === "to_sign",
            // Leeward asked for their proposal to write the contract (2026-12-11).
            proposal: Boolean(p?.proposal_request),
            w9: !c.w9,
            coi: !c.coi && Boolean(p?.coi_template),
        };
    }
    // The same list, but only what this person's role can do (2026-12-29).
    function myTodo(p, access) {
        const d = projectTodo(p), a = access || myAccess();
        const bid = accessIs(a, ["bidding"]), co = accessIs(a, ["company"]);
        return { sign: d.sign && bid, proposal: d.proposal && bid, w9: d.w9 && co, coi: d.coi && co };
    }
    // Locked, but nothing left for the vendor to do: waiting on The Leeward Group.
    function waitingOnLeeward(p) {
        if (!p || !p.locked) return false;
        const d = projectTodo(p);
        return !d.sign && !d.proposal && !d.w9 && !d.coi;
    }

    /* ---------- staff preview: banner + view only (2026-11-12) ---------- */
    // The server refuses every change on a preview session (view_only); this
    // just makes that obvious and stops forms before they try.
    function mountPreview(company) {
        if (document.querySelector(".vp-preview-bar")) return;
        document.body.classList.add("vp-preview");
        const bar = document.createElement("div");
        bar.className = "vp-preview-bar";
        bar.setAttribute("role", "status");
        bar.innerHTML = `<strong>${esc(t("preview.title"))}</strong> <span>${esc(t("preview.body", { company }))}</span>`;
        document.body.prepend(bar);
        document.addEventListener("submit", e => {
            e.preventDefault();
            e.stopImmediatePropagation();
            previewToast();
        }, true);
        document.querySelectorAll('input[type="file"]').forEach(i => { i.disabled = true; });
        new MutationObserver(() => document.querySelectorAll('input[type="file"]:not([disabled])').forEach(i => { i.disabled = true; }))
            .observe(document.body, { childList: true, subtree: true });
    }
    let toastTimer = null;
    function previewToast() {
        let el = document.querySelector(".vp-preview-toast");
        if (!el) { el = document.createElement("div"); el.className = "vp-preview-toast"; el.setAttribute("role", "alert"); document.body.appendChild(el); }
        el.textContent = t("err.view_only");
        el.classList.add("is-on");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("is-on"), 3500);
    }

    /* ---------- footer: every page's links (2026-11-11) ---------- */
    // Signed in: the portal's pages. Signed out (sign-in, apply, FAQ, terms…):
    // the public pages. Both carry the Terms of Use.
    const FOOTER_LINKS = {
        signedIn: [["dashboard.html", "menu.dashboard"], ["home.html", "tab.home"], ["invites.html", "nav.invites"], ["projects.html", "nav.projects"], ["profile.html", "nav.profile"], ["coi.html", "menu.coi"], ["team.html", "menu.team"], ["help.html", "menu.help"], ["terms.html", "footer.terms"]],
        public: [["index.html", "footer.signin"], ["apply.html", "footer.apply"], ["help.html", "menu.help"], ["terms.html", "footer.terms"]],
    };
    function makeFooter(signedIn) {
        const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
        const footer = document.createElement("footer");
        footer.className = "vp-footer";
        footer.innerHTML = `
            <div class="vp-footer__inner">
                <div class="vp-footer__brand"><img src="${LOGO}" alt="" width="32" height="28"><span>The Leeward Group</span></div>
                <nav aria-label="Footer">${FOOTER_LINKS[signedIn ? "signedIn" : "public"].filter(([href]) => (href !== "dashboard.html" || hasManyCompanies()) && (!signedIn || !me?.company || !PAGE_AREA[href.replace(".html", "")] || can(PAGE_AREA[href.replace(".html", "")]))).map(([href, key]) =>
                    `<a href="${href}" data-i18n="${key}"${href === here ? ' aria-current="page"' : ""}></a>`).join("")}</nav>
                <span class="vp-footer__copy">© ${new Date().getFullYear()} The Leeward Group · Wilmington, NC</span>
            </div>`;
        return footer;
    }

    /* ---------- banner message (staff portal › IT Tools › Vendor settings, 2026-12-11) ----------
       Staff set the text, colour and pages; it always sits right under the
       page's header (or at the very top of the sign-in pages, which have
       none). vendor-auth { action: "banner" } is public, so it shows signed
       out too. Remembered for 5 minutes per tab. */
    const BANNER_PAGES = {   // page file -> the page name staff pick in Vendor settings
        index: "signin", auth: "signin", apply: "apply", pending: "pending", home: "home", notifications: "home",
        invites: "invites", invite: "invites", i: "invites", projects: "projects", project: "projects",
        po: "billing", invoices: "billing", profile: "profile", coi: "profile", team: "profile", help: "help", faq: "help", article: "help", topic: "help", terms: "terms",
        dashboard: "home", "add-company": "profile",
    };
    let bannerData;   // undefined = not asked yet; null = none
    let bannerAsk = null;
    function loadBanner() {
        if (bannerAsk) return bannerAsk;
        try {
            const hit = JSON.parse(sessionStorage.getItem("vp-banner") || "null");
            if (hit && Date.now() - hit.at < 5 * 60 * 1000) { bannerData = hit.banner; return (bannerAsk = Promise.resolve()); }
        } catch (e) { /* no storage */ }
        bannerAsk = api("vendor-auth", "banner").then(res => {
            bannerData = res && res.ok ? res.banner : null;
            try { sessionStorage.setItem("vp-banner", JSON.stringify({ at: Date.now(), banner: bannerData })); } catch (e) { /* ignore */ }
        });
        return bannerAsk;
    }
    function placeBanner() {
        loadBanner().then(() => {
            const b = bannerData;
            const page = BANNER_PAGES[(location.pathname.split("/").pop() || "index").replace(/\.html$/i, "") || "index"];
            let bar = document.querySelector(".vp-banner");
            if (!b || !page || (b.pages !== "all" && !(b.pages || []).includes(page))) { if (bar) bar.remove(); return; }
            if (!bar) {
                bar = document.createElement("div");
                bar.className = "vp-banner";
                bar.setAttribute("role", "status");
            }
            const hex = b.color.replace("#", "");
            const [r, g, bl] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
            const light = 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.4;
            bar.style.background = b.color;
            bar.style.color = light ? "#0B2545" : "#FFFFFF";
            bar.innerHTML = `<div class="vp-banner__in"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 11v5"></path><path d="M12 7.5h.01"></path></svg><p>${esc(b.text)}</p></div>`;
            // Company pages: under the company tabs, above the company name band.
            // Other pages: right under the top bar (2026-12-17).
            const header = document.querySelector(".vp-coband-wrap") || document.querySelector(".vp-top, .vp-ap-top, .vp-terms-top");
            if (header) { if (header.nextElementSibling !== bar) header.after(bar); }
            else if (document.body.firstElementChild !== bar) {
                // No header (sign-in pages): very top, under the staff preview bar if there is one.
                const preview = document.querySelector(".vp-preview-bar");
                if (preview) preview.after(bar); else document.body.prepend(bar);
            }
        });
    }

    /* ---------- boot ---------- */
    function boot() {
        // Pages with the Seahawk Cove photo background get its caption, top right (2026-11-11).
        const bg = document.querySelector(".vp-apply-bg");
        if (bg && !document.querySelector(".vp-photo-credit")) {
            const cap = document.createElement("p");
            cap.className = "vp-photo-credit";
            cap.setAttribute("data-i18n-html", "bg.creditHtml");
            bg.prepend(cap);
        }
        // Public pages that opt in with data-public-footer get the
        // public footer. Not the sign-in pages, the application form or the Terms.
        // Signed-in pages get theirs from renderShell.
        if (document.querySelector("[data-public-footer]") && !document.querySelector(".vp-footer")) {
            document.body.classList.add("vp-public");
            document.body.appendChild(makeFooter(false));
        }
        applyI18n(document);
        mountLangFab();
        placeBanner();
        document.querySelectorAll(".lang-fab input").forEach(i => { i.checked = i.value === lang; });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();

    window.VP = {
        t, tHtml, esc, applyI18n, inviteGroups, setLang, get lang() { return lang; },
        api, errText, uploadToSlot, setMessage, markFields, preview, closePreview, downloadUrl,
        getSession, setSession, requireMe, dueText,
        ready() {},   // js/skeleton.js replaces it on pages with a loading skeleton
        // True when this tab already knows the vendor is approved, so a page can
        // fetch its data in parallel with requireMe() instead of after it.
        approvedCached: () => Boolean(readMeCache()?.company), renderShell, renderPublicShell, refreshInviteBadge, signOut,
        peek, swr, same, seed,
        get me() { return me; },
        fmtDateTime, fmtShort, fmtDay, fmtMoney, daysLeft, daysLeftText,
        store, projectTodo, myTodo, waitingOnLeeward, can, accessIs, roleName, forgetMe, isPreview, openCompany, hasManyCompanies,
    };
})();
