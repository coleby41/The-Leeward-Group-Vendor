/* Help circles (2026-12-31): a small "i" next to the headings vendors ask about.
   Press it for a short answer. Add one by adding a line to TIPS: the i18n key
   of the heading, then the English and Spanish text. */
(function () {
    "use strict";
    const { t, esc } = VP;
    const TIPS = {
        "stat.due": ["Send your bid by this date. The invite closes after that. If you need more time, ask the Leeward contact listed on the invite.", "Envíe su cotización antes de esta fecha. Después se cierra la invitación. Si necesita más tiempo, pregunte al contacto de Leeward que aparece en la invitación."],
        "inv.which": ["Answer each scope on its own. Yes opens the plans. No is fine, and you stay on our list for other projects.", "Responda cada partida por separado. Con Sí se abren los planos. No también está bien, y sigue en nuestra lista para otros proyectos."],
        "inv.whichOne": ["Tell us if you're bidding. Even a No helps, because then we know to ask someone else. We'll still think of you for future projects.", "Díganos si va a cotizar. Un No también nos ayuda, porque así sabemos que debemos preguntar a alguien más. Lo tendremos en cuenta para futuros proyectos."],
        "invite.files": ["Everything you need to price the work. Check them all before you bid, because the price you send should cover what they show.", "Todo lo que necesita para cotizar el trabajo. Revíselos todos antes de cotizar, porque su precio debe cubrir lo que muestran."],
        "inv.your": ["Attach one PDF. It should list every cost code you're bidding with its own price, and match what you typed.", "Adjunte un solo PDF. Debe mostrar cada código de costo que cotiza con su propio precio, igual a lo que escribió."],
        "ov.paperwork": ["Your contract, W-9 and COI for this project. If one is missing or expired, fix it here so it doesn't hold you up.", "Su contrato, W-9 y COI de este proyecto. Si falta alguno o está vencido, corríjalo aquí para que no lo detenga."],
        "files.paperwork": ["Your contract, W-9 and COI for this project. If one is missing or expired, fix it here so it doesn't hold you up.", "Su contrato, W-9 y COI de este proyecto. Si falta alguno o está vencido, corríjalo aquí para que no lo detenga."],
        "files.shared": ["Files Leeward sent to your company for this project. Only you and Leeward see this list.", "Archivos que Leeward envió a su empresa para este proyecto. Solo usted y Leeward ven esta lista."],
        "bill.pos": ["A PO is Leeward's written order for your work, with the amount we agreed to. Open one to see what's on it and to bill it.", "Una orden de compra es el pedido por escrito de Leeward, con el monto que acordamos. Ábrala para ver qué incluye y para cobrar."],
        "inv3.title": ["Use this only for work that doesn't have a PO. Send one invoice at a time, with the PDF attached.", "Use esto solo para trabajo que no tiene orden de compra. Envíe una factura a la vez, con el PDF adjunto."],
        "b2.title": ["Ready to approve and Sent back need you. The others are with us, and each one says who has it.", "Listos para aprobar y Devueltos dependen de usted. Los demás los tenemos nosotros, y cada uno dice quién lo tiene."],
        "dp.draws": ["When the work on a draw is done, choose Approve. That is your request to be paid, so there is no invoice to send. We hold a percent of each draw as retainage, and it comes back to you as the last draw.", "Cuando termine el trabajo de un pago, elija Aprobar. Esa es su solicitud de pago, así que no tiene que enviar factura. Retenemos un porcentaje de cada pago y se lo devolvemos en el último."],
        "dp.where": ["Each draw goes to the project manager, then Accounting, then we send the check.", "Cada pago va con el gerente del proyecto, luego con Contabilidad, y después enviamos el cheque."],
        "dp.total": ["Everything this PO pays, for this building only. Signed VPOs change it.", "Todo lo que paga esta orden, solo para este edificio. Los cambios firmados la modifican."],
        "dp.paid": ["Draws we have sent a check for.", "Pagos por los que ya enviamos un cheque."],
        "dp.waiting": ["Draws you approved that we have not paid yet.", "Pagos que usted aprobó y que todavía no hemos pagado."],
        "dp.left": ["Draws you have not approved yet, plus retainage.", "Pagos que todavía no ha aprobado, más la retención."],
        "po.decision": ["Check every line and amount. If it's right, accept it. If something is off, leave a comment and we'll look at it before you bill.", "Revise cada renglón y monto. Si está bien, acéptelo. Si algo no está bien, deje un comentario y lo revisaremos antes de que cobre."],
        "po.payRequests": ["Every payment you've asked for on this PO and where each one stands.", "Cada pago que ha solicitado en esta orden de compra y en qué estado está."],
        "coip.active": ["Each COI has to show General Liability, Auto, Umbrella and Workers' Comp. When any one of them is close to its end date, upload the new COI here.", "Cada COI debe mostrar responsabilidad general, auto, umbrella y compensación laboral. Cuando alguna esté cerca de vencer, suba el COI nuevo aquí."],
        "role.what": ["Only the account holder can change roles. Pick the role that fits what the person does, and they'll see only those pages.", "Solo el titular de la cuenta puede cambiar las funciones. Elija la que corresponda a lo que hace la persona y verá solo esas páginas."],
        "sch.title": ["When Leeward expects your work to happen. Dates can move, so check back.", "Cuándo espera Leeward que se haga su trabajo. Las fechas pueden cambiar, así que revise seguido."],
    };
    const words = k => TIPS[k][VP.lang === "es" ? 1 : 0];
    const es = () => VP.lang === "es";
    const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join("").trim();
    let pop = null, owner = null, openedAt = 0;

    function close(focus) {
        if (!pop) return;
        pop.remove(); pop = null;
        if (owner) { owner.setAttribute("aria-expanded", "false"); if (focus && owner.isConnected) owner.focus(); }
        owner = null;
    }
    function open(btn) {
        close();
        owner = btn;
        btn.setAttribute("aria-expanded", "true");
        pop = document.createElement("div");
        pop.className = "vp-tip-pop"; pop.id = "vpTip"; pop.setAttribute("role", "status");
        pop.innerHTML = `<p>${esc(words(btn.dataset.tip))}</p><a href="help.html">${es() ? "Más en el Centro de ayuda" : "More in the Help Center"} ›</a>`;
        document.body.append(pop);
        openedAt = window.scrollY;
        place();
    }
    function place() {
        const b = owner.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, wide = document.documentElement.clientWidth;
        pop.style.left = `${Math.max(12, Math.min(b.left + b.width / 2 - w / 2, wide - w - 12))}px`;
        pop.style.top = `${b.bottom + 6 + h > window.innerHeight && b.top - h - 6 > 0 ? b.top - h - 6 : b.bottom + 6}px`;
    }

    function add() {
        const byText = new Map(Object.keys(TIPS).map(k => [t(k), k]));
        document.querySelectorAll("main :is(h2, h3, .stat-label, .company-form-section-title)").forEach(el => {
            const key = byText.get(ownText(el)), old = el.querySelector(".vp-tip");
            if (old && old.dataset.tip === key) return;
            if (old) old.remove();
            if (!key) return;
            const b = document.createElement("button");
            b.type = "button"; b.className = "vp-tip"; b.dataset.tip = key; b.textContent = "i";
            b.setAttribute("aria-expanded", "false");
            b.setAttribute("aria-label", `${es() ? "Ayuda" : "Help"}: ${t(key)}`);
            el.append(b);
        });
        if (owner && !owner.isConnected) close();
    }

    document.addEventListener("click", e => {
        const b = e.target.closest(".vp-tip");
        if (b) { e.preventDefault(); e.stopPropagation(); if (owner === b) close(); else { open(b); if (e.detail === 0) pop.querySelector("a").focus(); } return; }
        if (pop && !e.target.closest(".vp-tip-pop")) close();
    }, true);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && pop) { e.stopPropagation(); close(true); } }, true);
    window.addEventListener("scroll", () => { if (pop && Math.abs(window.scrollY - openedAt) > 60) close(); else if (pop) place(); }, { passive: true });
    window.addEventListener("resize", () => close());
    document.addEventListener("vp:lang", () => { close(); setTimeout(add, 0); });
    let waiting = false;
    new MutationObserver(() => { if (waiting) return; waiting = true; requestAnimationFrame(() => { waiting = false; add(); }); }).observe(document.querySelector("main") || document.body, { childList: true, subtree: true, characterData: true });
    add();
})();
