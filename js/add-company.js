/* Add another company (2026-12-17). The person's details come from their
   login; they fill in the company, upload its W-9, accept the Terms of Use,
   and it goes to The Leeward Group as a new application (vendor-api
   "add_company"). Approval works like any new vendor. */
(async function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const { t } = VP;

    const me = await VP.requireMe({ allowPending: true });
    if (me.error) { VP.setMessage($("addMessage"), VP.errText(me.error), "error"); return; }
    VP.renderShell("addcompany");

    $("whoName").textContent = me.user?.name || "—";
    $("whoEmail").textContent = me.user?.email || "—";
    $("whoPhone").textContent = me.user?.phone || "—";

    const form = $("addForm");
    const btn = $("submitBtn");
    const value = name => String(form.elements[name]?.value || "").trim();
    let uploaded = null;
    let termsAccepted = false;

    function fail(code, fields) {
        btn.disabled = false;
        btn.textContent = t("addco.submit");
        VP.markFields(form, fields || []);
        VP.setMessage($("addMessage"), VP.errText(code), "error");
    }

    form.addEventListener("submit", async e => {
        e.preventDefault();
        if (VP.isPreview()) return VP.setMessage($("addMessage"), t("addco.previewOnly"), "error");
        const need = ["legal_name", "friendly_name", "business_type", "ssn_fid", "company_phone", "company_email", "street", "city", "state", "zip"]
            .filter(n => !value(n));
        const file = form.elements.w9.files[0];
        if (!file) need.push("w9");
        if (!form.elements.attest_authorized.checked) need.push("attest_authorized");
        if (!form.elements.attest_accurate.checked) need.push("attest_accurate");
        if (need.length) return fail("missing_fields", need);
        if (!/\.pdf$/i.test(file.name)) return fail("pdf_only", ["w9"]);
        VP.markFields(form, []);
        VP.setMessage($("addMessage"), "", "");

        if (!termsAccepted) {
            termsAccepted = await VP.termsDialog();
            if (!termsAccepted) return VP.setMessage($("addMessage"), t("terms.declined"), "error");
        }

        btn.disabled = true;
        if (!uploaded || uploaded.file !== file) {
            btn.textContent = t("addco.uploading");
            const slot = await VP.api("vendor-apply", "w9_upload_url", { file_name: file.name });
            if (!slot.ok) return fail(slot.error, ["w9"]);
            if (!(await VP.uploadToSlot(slot, file))) return fail("upload", ["w9"]);
            uploaded = { file, path: slot.path };
        }
        btn.textContent = t("addco.sending");
        const res = await VP.api("vendor-api", "add_company", {
            legal_name: value("legal_name"), friendly_name: value("friendly_name"), business_type: value("business_type"),
            ssn_fid: value("ssn_fid"), company_phone: value("company_phone"), company_email: value("company_email"),
            street: value("street"), suite: value("suite"), city: value("city"), state: value("state").toUpperCase(), zip: value("zip"),
            website: value("website"), w9_path: uploaded.path,
            attest_authorized: true, attest_accurate: true,
            terms_version: window.VP_TERMS?.VERSION || null,
        });
        if (!res.ok) {
            if (res.error === "w9_missing") uploaded = null;
            return fail(res.error, (res.fields || []).map(f => (f === "w9_path" ? "w9" : f)));
        }
        try { Object.keys(sessionStorage).filter(k => k.startsWith("vp-c:") || k.startsWith("vp-me")).forEach(k => sessionStorage.removeItem(k)); } catch (x) { /* ignore */ }
        $("doneText").textContent = t("addco.doneBody", { company: value("friendly_name") || value("legal_name") });
        form.classList.add("hidden");
        $("addDone").classList.remove("hidden");
        window.scrollTo(0, 0);
    });
})();
