/* COI status (2026-12-29) — one set of rules for the COI dashboard, the
   Home company card and Home's notifications.
   Same rules as the staff portal's COI coverage: only certificates The
   Leeward Group checked ("verified") count, by their General Liability
   dates, and only while the vendor is still working on the project.
   VP.coiStatus(project, res)  res = vendor-api "projects" answer
     -> { key, tone, ok, until, file, note, uploaded_at, renewal, canUpload }
   VP.compliance(profile, projectsRes) -> { ok, reasons, coi } */
(function () {
    "use strict";
    const { t } = VP;
    const SOON_DAYS = 30;

    // Today in Wilmington, as "2026-12-29".
    const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
    const daysTo = day => Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today()}T12:00:00Z`)) / 86400000);

    const TONE = { covered: "ok", expiring: "warn", expired: "bad", missing: "warn", returned: "bad", checking: "", waitingTpl: "", future: "warn", exempt: "ok", done: "" };
    const OK = new Set(["covered", "expiring", "exempt", "done", "waitingTpl"]);   // waitingTpl: nothing has been asked of the vendor yet

    const LINES = ["gl", "auto", "umb", "wc"];
    const older = c => LINES.every(k => k === "gl" || (!c[`${k}_effective_on`] && !c[`${k}_expires_on`]));
    function datesOf(c, k) {
        const x = older(c) ? "gl" : k;
        return c[`${x}_effective_on`] && c[`${x}_expires_on`] ? { from: c[`${x}_effective_on`], to: c[`${x}_expires_on`] } : null;
    }
    // One coverage today: { ok, to } or when it ended / starts. assumed = an
    // older COI's General Liability dates standing in for it.
    function lineOf(verified, key, day) {
        const all = verified.map(c => ({ ...datesOf(c, key), assumed: key !== "gl" && older(c) })).filter(d => d.from);
        const now = all.filter(d => d.from <= day && d.to >= day).sort((a, b) => b.to.localeCompare(a.to))[0];
        if (now) return { key, ok: true, to: now.to, assumed: now.assumed };
        return { key, ok: false, ended: all.map(d => d.to).filter(d => d < day).sort().pop() || null, starts: all.map(d => d.from).filter(d => d > day).sort()[0] || null };
    }

    function coiStatus(p, res) {
        const day = today();
        const coi = p.coi || {};
        const own = (coi.certificates || []).slice().sort((a, b) => String(b.uploaded_at).localeCompare(String(a.uploaded_at)));
        const all = own.concat((res && res.company_certificates) || []);
        const verified = all.filter(c => c.status === "verified");
        const lines = LINES.map(k => lineOf(verified, k, day));
        const covering = lines.every(l => l.ok);
        const until = covering ? lines.map(l => l.to).sort()[0] : null;
        const first = covering && lines.some(l => l.to !== until) ? lines.filter(l => l.to === until).map(l => l.key) : [];
        const off = lines.filter(l => !l.ok);
        const best = verified.find(c => LINES.some(k => { const d = datesOf(c, k); return d && d.from <= day && d.to >= day; })) || verified[0] || null;
        const newest = own[0] || null;
        const pending = newest && newest.status !== "verified" && newest.status !== "rejected" ? newest : null;
        const returnedNote = p.review && p.review.returned ? p.review.returned.coi : null;
        const fileOf = c => c && c.file_id ? { id: c.file_id, name: c.name || "COI.pdf" } : null;
        const out = (key, extra) => ({
            key, tone: TONE[key], ok: OK.has(key), until: null, first, off, lines: verified.length ? lines : [], note: "", uploaded_at: null, renewal: Boolean(pending && covering),
            file: fileOf(own.includes(best) ? best : null) || fileOf(newest) || coi.file || null,
            canUpload: Boolean(p.coi_template) && key !== "exempt" && key !== "done", ...extra,
        });

        if (p.work_completed_on && p.work_completed_on <= day) return out("done");
        if (res && res.coi_exempt && !coi.needed) return out("exempt");
        if (covering) return out(daysTo(until) <= SOON_DAYS ? "expiring" : "covered", { until });
        if (returnedNote != null) return out("returned", { note: returnedNote });
        if (pending) return out("checking", { uploaded_at: pending.uploaded_at });
        if (newest && newest.status === "rejected") return out("returned", { note: newest.reject_reason || "" });
        if (verified.length) {
            const starts = off.map(l => l.starts).filter(Boolean).sort();
            if (starts.length && off.every(l => l.starts && !l.ended)) return out("future", { until: starts[starts.length - 1] });
            const ended = off.map(l => l.ended).filter(Boolean).sort();
            return out("expired", { until: ended[ended.length - 1] || null });
        }
        if (newest || coi.file) return out("checking", { uploaded_at: (newest || coi.file).uploaded_at });
        return out(p.coi_template ? "missing" : "waitingTpl");
    }

    // The company card: Compliant = W-9 on file (or exempt) and every project
    // they're still working on has a checked, current COI (or doesn't need one).
    // A vendor with no projects only needs the W-9: COIs are asked for on award.
    function compliance(profile, res) {
        const c = profile.company;
        const projects = (res && res.projects) || [];
        const reasons = [];
        if (!c.w9.on_file && !c.w9.exempt) reasons.push(t("co.whyW9"));
        else if (projects.some(p => p.review && p.review.returned && p.review.returned.w9 != null)) reasons.push(t("co.whyW9Returned"));
        const list = projects.map(p => ({ p, s: coiStatus(p, res) }));
        list.filter(x => !x.s.ok).forEach(x => reasons.push(t("co.whyCoi", { project: x.p.name, status: t(`coip.${x.s.key}`) })));
        return { ok: !reasons.length, reasons };
    }

    const names = keys => keys.map(k => t(`cd.${k}Short`)).join(", ");

    // The four coverages and their dates, for the COI dashboard.
    function coiLinesHtml(s) {
        if (!s.lines.length || s.key === "exempt" || s.key === "done") return "";
        const soon = d => daysTo(d) <= SOON_DAYS;
        return `<span class="vp-coi__lines">${s.lines.map(l => {
            const text = l.ok ? (l.assumed ? t("coip.lineNext") : t("coip.lineTo", { date: VP.fmtDay(l.to) }))
                : l.ended ? t("coip.lineEnded", { date: VP.fmtDay(l.ended) }) : l.starts ? t("coip.lineStarts", { date: VP.fmtDay(l.starts) }) : t("coip.lineNone");
            const tone = !l.ok ? "is-bad" : l.assumed ? "" : soon(l.to) ? "is-warn" : "is-ok";
            return `<span class="${tone}"><strong>${VP.esc(t(`cd.${l.key}Short`))}</strong> ${VP.esc(text)}</span>`;
        }).join("")}</span>`;
    }

    function coiSub(s) {
        switch (s.key) {
            case "covered":
            case "expiring": return (s.first.length ? t("coip.subFirst", { names: names(s.first), date: VP.fmtDay(s.until) }) : t("coip.subCovered", { date: VP.fmtDay(s.until) })) + (s.renewal ? ` · ${t("coip.subRenewal")}` : "");
            case "expired": {
                const some = s.off.length < LINES.length;
                return (some ? t("coip.subNotCurrent", { names: names(s.off.map(l => l.key)) }) : t("coip.subExpired", { date: VP.fmtDay(s.until) })) + (s.canUpload ? "" : ` · ${t("coip.subTpl")}`);
            }
            case "future": return t("coip.subFuture", { date: VP.fmtDay(s.until) });
            case "returned": return s.note ? t("coip.subReturnedNote", { note: s.note }) : t("coip.subReturned");
            case "checking": return s.uploaded_at ? t("coip.subChecking", { date: VP.fmtDay(s.uploaded_at) }) : t("coip.subCheckingNoDate");
            case "missing": return t("coip.subMissing");
            case "waitingTpl": return t("coip.subTpl");
            case "exempt": return t("coip.exempt");
            default: return "";
        }
    }

    Object.assign(VP, { coiStatus, compliance, coiSub, coiLinesHtml });
})();
