// Version 1 (lot du 02/11) : formules modifiables, fiche de décharge des coupons,
// priorités automatiques, Études & Projets réorganisé (vue d’ensemble, fiche projet).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const FO = (id, vars, repli) => (L.formuleOu ? L.formuleOu(id, vars, repli) : repli);

  // ---------- Formules : raccourcis pour les pages ----------
  P.formuleOu = FO;
  P.formuleTexte = id => String(L.formuleTexte ? L.formuleTexte(id) : '').replace(/\s-\s/g, ' − ').replace(/\*/g, '×').replace(/_/g, ' ');

  // ---------- Paramètres > Formules et calculs ----------
  P.cardFormules = function (el) {
    const box = P.card(el, 'Formules et calculs');
    const groupes = [...new Set(L.FORMULES.map(x => x.groupe))];
    box.innerHTML = `<p class="help">Chaque calcul du logiciel est écrit ici comme dans Excel. Tu peux changer une formule, la tester, puis l’enregistrer. « Rétablir » remet le calcul d’origine. Si une formule a un souci, le logiciel garde le calcul d’origine.</p>
      <details class="fx-aide"><summary>Comment écrire une formule</summary>
        <ul><li>Signes : <code>+ - * /</code> et parenthèses <code>( )</code>. Nombres avec virgule ou point : <code>0,5</code>.</li>
        <li>Fonctions : <code>min(a; b)</code>, <code>max(a; b)</code>, <code>abs(x)</code>, <code>arrondi(x)</code>, <code>plancher(x)</code>, <code>plafond(x)</code>, <code>si(condition; si oui; si non)</code>. Séparateur : point-virgule.</li>
        <li>Comparaisons dans <code>si</code> : <code>&lt; &lt;= &gt; &gt;= = &lt;&gt;</code>. Exemple : <code>si(actuel &lt; seuil; seuil - actuel; 0)</code>.</li>
        <li>Une division par zéro donne 0.</li>
        <li>Les nombres simples (délais, seuils, rappels) se règlent dans l’onglet <button class="linkbtn" data-reg>Réglages</button>.</li></ul>
      </details>
      ${groupes.map(g => `<h3 class="fx-g">${esc(g)}</h3>${L.FORMULES.filter(x => x.groupe === g).map(d => {
        const t = L.formuleTexte(d.id), modif = t !== d.def;
        return `<div class="fx ${modif ? 'fx-mod' : ''}" data-fx="${d.id}">
          <div class="fx-h"><b>${esc(d.nom)}</b>${modif ? '<span class="tag orange">modifiée</span>' : ''}</div>
          <div class="fx-l"><input type="text" class="fx-in" value="${esc(t)}" spellcheck="false"><button class="btn" data-t>Tester</button><button class="btn primary" data-s>Enregistrer</button><button class="btn" data-r ${modif ? '' : 'disabled'}>Rétablir</button></div>
          <div class="fx-v">${Object.keys(d.vars).length ? Object.entries(d.vars).map(([k, v]) => `<span><code>${esc(k)}</code> ${esc(v)}</span>`).join('') : '<span>Nombre seul</span>'}</div>
          <div class="fx-r help">Origine : <code>${esc(d.def)}</code>${d.aide ? ' · ' + esc(d.aide) : ''}<span class="fx-o"></span></div>
        </div>`;
      }).join('')}`).join('')}`;
    const reg = box.querySelector('[data-reg]');
    if (reg) reg.onclick = () => { const b = el.querySelector('.param-tabs [data-pt="reglages"]') || el.querySelector('.param-tabs .tab'); if (b) b.click(); };
    box.querySelectorAll('[data-fx]').forEach(div => {
      const d = L.formuleDef(div.dataset.fx), inp = div.querySelector('.fx-in'), out = div.querySelector('.fx-o');
      const tester = () => {
        try {
          const r = L.formuleCalc(inp.value, d.exemple || {}, d);
          const ex = Object.entries(d.exemple || {}).map(([k, v]) => k + ' = ' + U.fmtNum(v)).join(', ');
          out.className = 'fx-o ok'; out.textContent = ' · Test' + (ex ? ' avec ' + ex : '') + ' : ' + U.fmtNum(Math.round(r * 100) / 100);
          return true;
        } catch (e) { out.className = 'fx-o err'; out.textContent = ' · ' + e.message; return false; }
      };
      div.querySelector('[data-t]').onclick = tester;
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); tester(); } });
      div.querySelector('[data-s]').onclick = async () => {
        if (!inp.value.trim()) { UI.toast('Écris une formule ou clique « Rétablir »', 'err'); return; }
        if (!tester()) { UI.toast('Formule non enregistrée : corrige d’abord le message en rouge', 'err'); return; }
        const v = inp.value.trim() === d.def ? '' : inp.value.trim();
        await S.setParams([['formule:' + d.id, v, 'Formule : ' + d.nom]]);
        UI.toast('Formule enregistrée : ' + d.nom, 'ok');
        App.render();
      };
      div.querySelector('[data-r]').onclick = async () => {
        if (!(await UI.confirm('Rétablir la formule', 'Remettre le calcul d’origine pour « ' + d.nom + ' » ?'))) return;
        await S.setParams([['formule:' + d.id, '', 'Formule : ' + d.nom]]);
        UI.toast('Calcul d’origine rétabli', 'ok');
        App.render();
      };
    });
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    const bar = el.querySelector('.param-tabs');
    if (!bar) return;
    const b = document.createElement('button'); b.className = 'tab' + (P.paramTab === 'fx' ? ' on' : ''); b.dataset.pt = 'fx';
    b.innerHTML = UI.lu('sigma') + ' Formules et calculs';
    b.onclick = () => { P.paramTab = 'fx'; App.render(); };
    bar.appendChild(b);
    if (P.paramTab === 'fx') {
      bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
      [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
      P.cardFormules(el);
    }
  };
})(window);

// Coupons carburant mois : onglet « Fiche de décharge » (modèle Word FICHE DE DECHARGE DES COUPONS),
// une fiche par bénéficiaire : quantité, références, valeur faciale, total, remis par, signatures.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const FO = (id, vars, repli) => (L.formuleOu ? L.formuleOu(id, vars, repli) : repli);
  const moisCourant = () => P.dotMois || U.iso(U.todayReal()).slice(0, 7);
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const moisDec = (m, d) => { const [y, mo] = m.split('-').map(Number); const x = new Date(y, mo - 1 + d, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
  const parCarnet = () => (P.couponsParCarnet ? P.couponsParCarnet() : (S.paramNum ? S.paramNum('coupons_par_carnet', 10) : 10)) || 10;
  const valeurDef = () => U.num(S.param('dech_valeur', 5000)) || 5000;
  const totalLigne = r => FO('decharge_total', { quantite: U.n0(r.quantite), valeur: U.n0(r.valeur) }, U.n0(r.quantite) * U.n0(r.valeur));
  const memeNom = (a, b) => U.norm(a || '') === U.norm(b || '');
  P.dechLignes = (m, u) => S.all('coupons_remises').filter(r => r.mois === m && memeNom(r.utilisateur, u)).sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre) || a.id - b.id);
  if (P.SAISIES && !P.SAISIES.includes('coupons_remises')) P.SAISIES.push('coupons_remises');

  // Bénéficiaires du mois : ceux de l’état avec des coupons, plus ceux qui ont déjà des lignes
  P.dechBenef = function (m) {
    const e = P.etatDotations(m);
    const res = [];
    for (const r of e.L) if (U.n0(r.coupons) > 0) res.push({ nom: r.utilisateur || '', dotation: U.n0(r.dotation), coupons: U.n0(r.coupons), ligne: r });
    for (const r of S.all('coupons_remises').filter(x => x.mois === m)) if (r.utilisateur && !res.some(x => memeNom(x.nom, r.utilisateur))) res.push({ nom: r.utilisateur, dotation: 0, coupons: 0, ligne: null });
    res.forEach(b => { b.lignes = P.dechLignes(m, b.nom); b.total = U.sum(b.lignes.map(totalLigne)); b.ecart = b.total - b.coupons; b.etat = !b.lignes.length ? 'à préparer' : (Math.abs(b.ecart) < 1 ? 'prête' : 'écart'); });
    return res;
  };
  // Découpe un montant en carnets complets puis en coupons isolés
  P.dechProposer = function (montant, valeur) {
    const par = parCarnet(), v = valeur || valeurDef();
    const n = Math.floor(montant / v), carnets = Math.floor(n / par), reste = n - carnets * par;
    const L2 = [];
    for (let i = 0; i < carnets; i++) L2.push({ quantite: par, valeur: v });
    if (reste) L2.push({ quantite: reste, valeur: v });
    return { lignes: L2, horsCoupons: montant - n * v };
  };
  P.dechPreparer = async function (m, b, remplacer) {
    if (b.lignes.length && !remplacer) return;
    if (b.lignes.length && !(await UI.confirm('Refaire les lignes', 'Remplacer les ' + b.lignes.length + ' ligne(s) de ' + b.nom + ' par une proposition calculée sur ' + f(b.coupons) + ' FCFA ?'))) return;
    const pr = P.dechProposer(b.coupons);
    await S.undoable('Fiche de décharge · ' + b.nom, async () => {
      for (const r of b.lignes) await S.remove('coupons_remises', r.id);
      await S.batchInsert('coupons_remises', pr.lignes.map((x, i) => ({ mois: m, utilisateur: b.nom, quantite: x.quantite, valeur: x.valeur, ref_coupons: '', ordre: i + 1 })));
    });
    if (pr.horsCoupons) UI.toast(f(pr.horsCoupons) + ' FCFA ne tombent pas juste en coupons de ' + f(valeurDef()) + ' : ajoute une ligne avec une autre valeur.', 'info');
  };

  // ---------- Impression : une page par bénéficiaire, sur le modèle Word ----------
  const refFiche = m => String(S.param('dech_ref', 'DC/AD/FDCC-{mm}-{aaaa}')).replace(/\{mm\}/g, m.slice(5)).replace(/\{aaaa\}/g, m.slice(0, 4));
  P.dechFicheHtml = function (m, b) {
    const lignes = b.lignes.length ? b.lignes : [{ quantite: '', ref_coupons: '', valeur: '' }];
    const n = lignes.length;
    const corps = lignes.map((r, i) => `<tr>${i === 0 ? `<td class="dc-u" rowspan="${n}">${esc(b.nom)}</td><td class="dc-d" rowspan="${n}">${f(b.dotation || b.coupons)}</td>` : ''}<td class="c">${f(r.quantite)}</td><td class="c">${esc(r.ref_coupons || '')}</td><td class="c">${f(r.valeur)}</td><td class="r">${r.quantite === '' ? '' : f(totalLigne(r))}</td></tr>`).join('');
    return `<div class="dech-page">
      <table class="dc-h"><tr><td class="dc-logo" rowspan="3"><img src="img/logo-dc.png" alt=""><div>${esc(S.param('dech_societe', 'Downstream Consulting S.A'))}</div></td><td class="dc-fiche" rowspan="3">FICHE</td><td>REF : ${esc(refFiche(m))}</td></tr>
        <tr><td>${esc(S.param('dech_version', 'Version 01 du 29/07/2026'))}</td></tr><tr><td>Page 1/1</td></tr></table>
      <h1 class="dc-t">FICHE DE DECHARGE DES COUPONS</h1>
      <div class="dc-m">Mois de ${esc(mLong(m))}</div>
      <table class="dc-tb"><thead><tr><th>UTILISATEUR</th><th>DOTATION AUTORISEE</th><th>QUANTITE</th><th>REF.COUPONS</th><th>VALEUR FACIALE</th><th>TOTAL COUPONS (FCFA)</th></tr></thead>
        <tbody>${corps}<tr class="dc-tot"><td colspan="5">TOTAL (FCFA)</td><td class="r">${f(b.total)}</td></tr></tbody></table>
      <table class="dc-sig"><tr><td>REMIS PAR : ${esc(S.param('dech_remis_par', ''))}</td></tr><tr><td class="dc-zone">DATE ET SIGNATURE :</td></tr></table>
      <table class="dc-sig dc-sig2"><tr><td class="dc-zone">DATE ET SIGNATURE DE L’UTILISATEUR</td></tr></table>
    </div>`;
  };
  P.dechImprimer = function (m, liste) {
    if (!liste.length) { UI.toast('Aucune fiche à imprimer pour ce mois', 'err'); return; }
    const html = `<div class="dech">${liste.map(b => P.dechFicheHtml(m, b)).join('')}</div>`;
    UI.printDoc('Fiche de décharge des coupons · ' + mLong(m) + (liste.length === 1 ? ' · ' + liste[0].nom : ''), html, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };
  P.dechReglages = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Réglages de la fiche de décharge'))) return;
    const v = await UI.modal('Réglages de la fiche de décharge', UI.formHtml([
      { key: 'dech_ref', label: 'Référence (en-tête)', value: S.param('dech_ref', 'DC/AD/FDCC-{mm}-{aaaa}'), help: '{mm} = mois, {aaaa} = année' },
      { key: 'dech_version', label: 'Version', value: S.param('dech_version', 'Version 01 du 29/07/2026') },
      { key: 'dech_societe', label: 'Nom sous le logo', value: S.param('dech_societe', 'Downstream Consulting S.A') },
      { key: 'dech_remis_par', label: 'Remis par (laisser vide pour écrire à la main)', value: S.param('dech_remis_par', '') },
      { key: 'dech_valeur', label: 'Valeur faciale proposée (FCFA)', type: 'number', value: valeurDef() }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await S.setParams([['dech_ref', v.dech_ref || '', 'Fiche de décharge : référence'], ['dech_version', v.dech_version || '', 'Fiche de décharge : version'], ['dech_societe', v.dech_societe || '', 'Fiche de décharge : société'], ['dech_remis_par', v.dech_remis_par || '', 'Fiche de décharge : remis par'], ['dech_valeur', U.num(v.dech_valeur) || 5000, 'Fiche de décharge : valeur faciale']]);
    UI.toast('Réglages enregistrés', 'ok');
  };

  P.dechSel = null;
  P.dotDecharge = function (box, C, m) {
    const B = P.dechBenef(m);
    const tb = P.card(box, '');
    tb.innerHTML = `<div class="toolbar"><button class="btn" data-mm="-1">${UI.lu('chevron-left')}</button><label>Mois : <input type="month" data-mi value="${m}"></label><button class="btn" data-mm="1">${UI.lu('chevron-right')}</button><span class="grow"></span>
      <button class="btn" data-all>${UI.lu('wand-sparkles')} Préparer les fiches vides</button><button class="btn primary" data-pall>${UI.lu('printer')} Imprimer toutes les fiches</button><button class="btn" data-reg>${UI.lu('settings')} Réglages</button></div>
      <p class="help">Une fiche par bénéficiaire qui reçoit des coupons dans l’état du mois. « Proposer » découpe le montant en carnets de ${parCarnet()} coupons de ${f(valeurDef())} FCFA. Note les références des coupons, puis imprime : chaque fiche tient sur une page, avec les cases de signature.</p>`;
    tb.querySelector('[data-mi]').onchange = ev => { P.dotMois = ev.target.value || null; App.render(); };
    tb.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { P.dotMois = moisDec(m, Number(b.dataset.mm)); App.render(); });
    tb.querySelector('[data-reg]').onclick = () => P.dechReglages().then(() => App.render());
    tb.querySelector('[data-pall]').onclick = () => P.dechImprimer(m, P.dechBenef(m));
    tb.querySelector('[data-all]').onclick = async () => {
      const vides = B.filter(b => !b.lignes.length && b.coupons > 0);
      if (!vides.length) { UI.toast('Toutes les fiches ont déjà leurs lignes', 'info'); return; }
      for (const b of vides) await P.dechPreparer(m, b, false);
      UI.toast(vides.length + ' fiche(s) préparée(s)', 'ok');
    };
    if (!B.length) { P.card(box, '').innerHTML = `<p class="muted">Aucun bénéficiaire avec des coupons en ${esc(mLong(m))}. Prépare d’abord l’état du mois (onglet État du mois).</p>`; return; }
    if (!P.dechSel || !B.some(b => memeNom(b.nom, P.dechSel))) P.dechSel = B[0].nom;
    const wrap = P.section(box, 'dech-wrap');
    const side = P.card(wrap, 'Bénéficiaires (' + B.length + ')', 'dech-side');
    const tot = U.sum(B.map(b => b.total)), totC = U.sum(B.map(b => b.coupons));
    side.innerHTML = `<table class="evlist dech-l"><thead><tr><th>Utilisateur</th><th class="num">Coupons</th><th class="num">Fiche</th><th></th></tr></thead><tbody>${B.map((b, i) => `<tr class="${memeNom(b.nom, P.dechSel) ? 'on' : ''}" data-i="${i}"><td>${esc(b.nom)}</td><td class="num">${f(b.coupons)}</td><td class="num">${f(b.total)}</td><td><span class="tag ${b.etat === 'prête' ? 'green' : b.etat === 'écart' ? 'red' : 'orange'}">${b.etat}</span></td></tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="num">${f(totC)}</td><td class="num">${f(tot)}</td><td></td></tr></tbody></table>`;
    side.querySelectorAll('[data-i]').forEach(tr => tr.onclick = () => { P.dechSel = B[Number(tr.dataset.i)].nom; App.render(); });
    const b = B.find(x => memeNom(x.nom, P.dechSel));
    const main = P.section(wrap, 'dech-main');
    const h = P.card(main, '');
    h.innerHTML = `<div class="toolbar"><b class="dech-n">${esc(b.nom)}</b><span class="muted">Dotation ${f(b.dotation)} · coupons à remettre ${f(b.coupons)} · fiche ${f(b.total)}${b.lignes.length && Math.abs(b.ecart) >= 1 ? ` · <span class="redtext">écart ${b.ecart > 0 ? '+' : ''}${f(b.ecart)}</span>` : ''}</span><span class="grow"></span>
      <button class="btn" data-prop>${UI.lu('wand-sparkles')} ${b.lignes.length ? 'Refaire la proposition' : 'Proposer les lignes'}</button><button class="btn primary" data-p1>${UI.lu('printer')} Imprimer cette fiche</button></div>`;
    h.querySelector('[data-prop]').onclick = () => P.dechPreparer(m, b, true);
    h.querySelector('[data-p1]').onclick = () => P.dechImprimer(m, [P.dechBenef(m).find(x => memeNom(x.nom, b.nom)) || b]);
    UI.grid(P.section(main), {
      id: 'coupons_remises', table: 'coupons_remises', title: 'Lignes de la fiche · ' + b.nom,
      rows: () => P.dechLignes(m, b.nom).map(r => ({ row: r, id: r.id, total: totalLigne(r) })),
      newRow: () => ({ mois: m, utilisateur: b.nom, quantite: parCarnet(), valeur: valeurDef(), ordre: P.dechLignes(m, b.nom).length + 1 }),
      help: 'Une ligne par carnet ou par lot de coupons. Total = ' + (P.formuleTexte ? P.formuleTexte('decharge_total') : 'quantité × valeur') + '.',
      columns: [
        { key: 'quantite', label: 'Quantité', type: 'int' },
        { key: 'ref_coupons', label: 'Réf. coupons', width: 200 },
        { key: 'valeur', label: 'Valeur faciale', type: 'money' },
        { key: 'total', label: 'Total coupons (FCFA)', calc: true, type: 'money', get: o => o.total },
        { key: 'note', label: 'Note', width: 180 }
      ]
    });
  };

  const dot0 = P.dotations;
  P.dotations = function (el, C) {
    const m = moisCourant();
    if (P.dotTab === 'decharge') {
      P.dotTab = 'etat';
      dot0.apply(this, arguments);
      P.dotTab = 'decharge';
      const body = el.querySelector('.tab-body');
      if (body) { body.innerHTML = ''; P.dotDecharge(body, C, m); }
    } else dot0.apply(this, arguments);
    const bar = el.querySelector('.section.tabs');
    if (bar && !bar.querySelector('[data-tab="decharge"]')) {
      const b = document.createElement('button');
      b.className = 'tab' + (P.dotTab === 'decharge' ? ' on' : ''); b.dataset.tab = 'decharge';
      b.innerHTML = UI.lu('signature') + ' Fiche de décharge';
      b.onclick = () => { P.dotTab = 'decharge'; App.render(); };
      const cmd = bar.querySelector('[data-tab="commande"]') || bar.querySelector('[data-tab="etat"]');
      if (cmd && cmd.nextSibling) bar.insertBefore(b, cmd.nextSibling); else bar.appendChild(b);
      if (P.dotTab === 'decharge') bar.querySelectorAll('.tab').forEach(x => { if (x !== b) x.classList.remove('on'); });
    }
  };
})(window);

// Priorité absolue : les échéances à moins de N jours (réglable dans Formules et calculs) y passent seules.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, L = G.L;
  const esc = U.esc;
  const pr0 = P.priorite;
  P.priorite = function (el, C) {
    pr0.apply(this, arguments);
    const auto = (C.events || []).filter(e => e.prioAuto);
    const n = L.formuleNombre ? L.formuleNombre('priorite_jours', 5) : 5;
    const box = P.card(el, 'Automatiques : échéance dans moins de ' + n + ' jours ou dépassée (' + auto.length + ')', 'prio-auto');
    box.innerHTML = auto.length ? `<p class="help">Ces lignes passent seules en priorité absolue. Elles en sortent dès que la tâche est faite dans sa page. Le délai se règle dans Paramètres, Formules et calculs.</p>
      <table class="evlist"><thead><tr><th>Échéance</th><th>Délai</th><th>Quoi</th><th>Sujet</th><th></th></tr></thead><tbody>${auto.map(e => `<tr class="${e.jours < 0 ? 'row-red' : ''}"><td>${esc(U.fmtDate(U.iso(e.date)))}</td><td>${esc(L.delaiTexte(e, C.today))}</td><td>${esc(e.quoi)}</td><td>${esc(e.sujet || '')}</td><td><button class="btn sm" data-ev="${C.events.indexOf(e)}">Ouvrir ›</button></td></tr>`).join('')}</tbody></table>`
      : `<p class="muted">Aucune échéance dans les ${n} prochains jours.</p>`;
    box.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => { const e = C.events[Number(b.dataset.ev)]; App.go(e.page, e.table && e.rowId ? { table: e.table, id: e.rowId } : null); });
    const card = box.closest('.card'); const head = el.querySelector('.page-head');
    if (card && head) head.after(card);
  };
})(window);

// Études & Projets : onglets « Vue d’ensemble » et « Point du jeudi », fiche projet complète.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const pct = v => (v === null || v === undefined ? '—' : Math.round(v * 100) + ' %');
  const ETUDES = [['pb', 'Permis de bâtir', 'etape_commune', 'etapes_commune', 'pCommune', 'point_commune'], ['ai', 'Autorisation d’implantation', 'etape_minee', 'etapes_minee', 'pMinee', 'point_minee'], ['eies', 'EIES', 'etape_eies', 'etapes_eies', 'pEies', 'point_eies'], ['eval', 'Évaluation de site', 'etape_eval', 'etapes_eval', 'pEval', 'point_eval']];
  P.projTab = 'vue';

  // Couleur et poids d’attention d’un projet
  P.projEtat = function (o, devis) {
    const raisons = [];
    let score = 0, ton = 'green';
    if (o.situation === 'BLOQUÉ') { raisons.push('Bloqué : ' + o.row.point_bloquant); score += 100; ton = 'red'; }
    if (o.maj === 'À METTRE À JOUR') { raisons.push('Point à mettre à jour'); score += 30; if (ton === 'green') ton = 'orange'; }
    if (o.bcManquants) { raisons.push('BC manquant : ' + o.bcManquants); score += 25; if (ton === 'green') ton = 'orange'; }
    if (o.aFacturer) { raisons.push('À facturer : ' + o.aFacturer); score += 20; if (ton === 'green') ton = 'orange'; }
    const rel = (devis || []).filter(d => d.du);
    if (rel.length) { raisons.push(rel.length + ' devis à relancer'); score += 10; if (ton === 'green') ton = 'orange'; }
    if (o.fini) { ton = 'grey'; score = -1; }
    return { raisons, score, ton };
  };
  const devisDe = (nom, T) => S.all('devis').filter(r => U.norm(r.projet || '') === U.norm(nom || '')).map(r => P.devisInfo ? P.devisInfo(r, T) : { row: r, id: r.id });

  P.projVue = function (box, C) {
    const T = C.today;
    const pr = C.projets.filter(o => o.row.nom && (P.voirFinis || !o.fini));
    const L2 = pr.map(o => Object.assign({ o, devis: devisDe(o.row.nom, T) }, {})).map(x => Object.assign(x, P.projEtat(x.o, x.devis)));
    L2.sort((a, b) => b.score - a.score || (a.o.rang || 0) - (b.o.rang || 0));
    // 1. À faire maintenant
    const af = [];
    L2.forEach(x => x.raisons.forEach(r => af.push({ x, r })));
    const devisLibres = S.all('devis').filter(r => !r.projet || !pr.some(o => U.norm(o.row.nom) === U.norm(r.projet))).map(r => P.devisInfo ? P.devisInfo(r, T) : null).filter(d => d && d.du);
    const c1 = P.card(box, 'À faire maintenant (' + (af.length + devisLibres.length) + ')', 'pv-faire');
    c1.innerHTML = af.length || devisLibres.length ? `<ul class="pv-todo">${af.slice(0, 14).map(({ x, r }) => `<li class="t-${x.ton}"><button class="linkbtn" data-fp="${x.o.id}">${esc(x.o.row.nom)}</button> · ${esc(r)}</li>`).join('')}${devisLibres.map(d => `<li class="t-orange">Devis à relancer · ${esc(d.row.client || d.row.objet || d.row.numero || '')}</li>`).join('')}</ul>${af.length > 14 ? `<p class="muted">… et ${af.length - 14} autre(s) point(s) dans les cartes plus bas.</p>` : ''}`
      : '<p class="muted">Rien d’urgent : tous les projets sont à jour.</p>';
    // 2. Pipeline par étude
    const c2 = P.card(box, 'Où en sont les études', 'pv-pipe');
    const groupes = {};
    c2.innerHTML = ETUDES.map(([id, nom, k, liste, pk]) => {
      const etapes = S.listValues ? S.listValues(liste) : [];
      const dans = pr.filter(o => !U.isBlank(o.row[k]));
      if (!dans.length) return '';
      const cols = etapes.map(e => ({ e, n: dans.filter(o => o.row[k] === e) })).filter(c => c.n.length);
      const autres = dans.filter(o => !etapes.includes(o.row[k]));
      if (autres.length) cols.push({ e: 'Autre étape', n: autres });
      groupes[id + '|*'] = { titre: nom, liste: dans, k };
      cols.forEach(c => { groupes[id + '|' + c.e] = { titre: nom + ' · ' + c.e, liste: c.n, k }; });
      return `<div class="pv-et"><button class="pv-et-h et-${id}" data-pe="${esc(id + '|*')}" title="Voir les projets de cette étude"><b>${esc(nom)}</b><span>${dans.length} projet(s) · moyenne ${pct(U.avg(dans.map(o => o[pk])))}</span></button><div class="pv-steps">${cols.map(c => `<button class="pv-step et-${id}" data-pe="${esc(id + '|' + c.e)}" title="${esc(c.n.map(o => o.row.nom).join(', '))}"><b>${c.n.length}</b><span>${esc(c.e)}</span></button>`).join('')}</div></div>`;
    }).join('') || '<p class="muted">Aucune étude en cours.</p>';
    // Clic sur une carte d’étape : liste des projets, chacun ouvre sa fiche
    c2.querySelectorAll('[data-pe]').forEach(x => x.onclick = async () => {
      const gq = groupes[x.dataset.pe]; if (!gq) return;
      if (gq.liste.length === 1) { P.ficheProjet(gq.liste[0].id); return; }
      const pr2 = UI.modal(gq.titre + ' (' + gq.liste.length + ')', `<p class="help">Clique sur un projet pour ouvrir sa fiche.</p><div class="pv-pick">${gq.liste.map(o => `<button class="pv-pick-it" data-fp2="${o.id}"><b>${esc(o.row.nom)}</b><span>${esc(o.row[gq.k] || '')}${o.situation ? ' · ' + esc(o.situation) : ''}</span>${UI.lu('chevron-right')}</button>`).join('')}</div>`, [{ label: 'Fermer', value: null }]);
      setTimeout(() => { const m = [...document.querySelectorAll('.modal-ov')].pop(); if (m) m.querySelectorAll('[data-fp2]').forEach(b => b.onclick = () => { const id = Number(b.dataset.fp2); const x2 = m.querySelector('.modal-f button, [data-x]'); if (x2) x2.click(); else m.remove(); setTimeout(() => P.ficheProjet(id), 150); }); }, 60);
      await pr2;
    });
    // 3. Cartes projet
    const c3 = P.card(box, 'Projets (' + L2.length + ') · rangés par ordre d’attention', 'pv-cartes');
    c3.innerHTML = `<div class="pv-leg"><span class="t-red">Bloqué</span><span class="t-orange">À traiter (point, BC, facturation, devis)</span><span class="t-green">À jour</span>${P.voirFinis ? '<span class="t-grey">Terminé ou arrêté</span>' : ''}<label><input type="checkbox" data-fin ${P.voirFinis ? 'checked' : ''}> voir les terminés et arrêtés</label></div>
      <div class="pv-grid">${L2.map(x => {
        const o = x.o, r = o.row;
        const etudes = ETUDES.filter(e => !U.isBlank(r[e[2]]));
        return `<div class="pv-card t-${x.ton}" data-fp="${o.id}" tabindex="0">
          <div class="pv-c-h"><b>${esc(r.nom)}</b><span class="tag ${x.ton === 'red' ? 'red' : x.ton === 'orange' ? 'orange' : x.ton === 'green' ? 'green' : ''}">${esc(o.situation || '')}</span></div>
          <div class="bar"><span style="width:${Math.round((o.global || 0) * 100)}%"></span><b>${pct(o.global)}</b></div>
          ${etudes.length ? `<div class="pv-c-et">${etudes.map(e => `<span class="et-${e[0]}" title="${esc(r[e[2]])}">${esc(e[1])} <b>${pct(o[e[4]])}</b></span>`).join('')}</div>` : '<div class="muted">Aucune étude renseignée</div>'}
          ${r.prochaine_action ? `<div class="pv-c-a">${UI.lu('arrow-right')} ${esc(r.prochaine_action)}</div>` : ''}
          ${x.raisons.length ? `<div class="pv-c-r">${x.raisons.map(z => esc(z)).join('<br>')}</div>` : ''}
          <div class="pv-c-f">Dernier point : ${r.date_point ? esc(U.fmtDate(r.date_point)) : 'jamais'}</div>
        </div>`;
      }).join('')}</div>`;
    const fin = c3.querySelector('[data-fin]'); if (fin) fin.onchange = e => { P.voirFinis = e.target.checked; App.render(); };
    box.querySelectorAll('[data-fp]').forEach(x => { x.onclick = () => P.ficheProjet(Number(x.dataset.fp)); x.onkeydown = e => { if (e.key === 'Enter') P.ficheProjet(Number(x.dataset.fp)); }; });
  };

  // Fiche projet : études, BC, devis, historique et pièces jointes au même endroit
  P.ficheProjet = async function (id) {
    const C = App.C, o = C.projets.find(x => x.id === id);
    if (!o) return;
    const r = o.row, T = C.today, devis = devisDe(r.nom, T), et = P.projEtat(o, devis);
    const b = o.bc;
    const histo = S.all('historique_projets').filter(h => U.norm(h.projet || '') === U.norm(r.nom)).sort((a, c) => String(c.date_point || '').localeCompare(String(a.date_point || ''))).slice(0, 6);
    const pj = S.all('pieces_jointes').filter(p => (p.table_name === 'projets' && p.row_id === id) || (b && p.table_name === 'bons_commande' && p.row_id === b.id));
    const vol = { pb: 'pb', ai: 'ai', eies: 'eies', eval: 'eval' };
    const html = `<div class="fp">
      <div class="fp-top t-${et.ton}"><div><b>${esc(o.situation || '')}</b> · avancement global ${pct(o.global)} · dernier point ${r.date_point ? esc(U.fmtDate(r.date_point)) : 'jamais'} (${esc(o.maj || '')})</div>
        ${et.raisons.length ? `<ul>${et.raisons.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : '<p>Rien à signaler.</p>'}</div>
      ${r.prochaine_action ? `<p><b>Prochaine action :</b> ${esc(r.prochaine_action)}</p>` : ''}
      <h4>Études</h4>
      <table class="evlist"><thead><tr><th>Étude</th><th>Étape</th><th>Avancement</th><th>Point</th><th>BC</th><th>Facturé</th></tr></thead><tbody>${ETUDES.map(([k, nom, ek, , pk, ptk]) => `<tr><td>${esc(nom)}</td><td>${esc(r[ek] || '—')}</td><td><div class="bar sm"><span style="width:${Math.round((o[pk] || 0) * 100)}%"></span><b>${pct(o[pk])}</b></div></td><td>${esc(r[ptk] || '')}</td><td>${b ? esc([b[vol[k] + '_bc'], b[vol[k] + '_num'] ? 'N° ' + b[vol[k] + '_num'] : ''].filter(Boolean).join(' · ') || '—') : 'pas de suivi'}</td><td>${b && L.estFacture && L.estFacture(b[vol[k] + '_fact']) ? 'Oui' : ''}</td></tr>`).join('')}</tbody></table>
      ${r.point_bloquant ? `<p class="redtext"><b>Point bloquant :</b> ${esc(r.point_bloquant)}</p>` : ''}
      <h4>Devis (${devis.length})</h4>
      ${devis.length ? `<table class="evlist"><thead><tr><th>Envoyé le</th><th>Prestation</th><th>N°</th><th class="num">Montant</th><th>État</th></tr></thead><tbody>${devis.map(d => `<tr><td>${esc(U.fmtDate(d.row.date_envoi) || '')}</td><td>${esc(d.row.prestation || '')}</td><td>${esc(d.row.numero || '')}</td><td class="num">${d.row.montant ? U.fmtNum(d.row.montant) : ''}</td><td>${esc(d.etat || d.row.statut || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucun devis pour ce projet.</p>'}
      <h4>Derniers points archivés</h4>
      ${histo.length ? `<table class="evlist"><thead><tr><th>Date</th><th>Avancement</th><th>Point bloquant</th><th>Prochaine action</th></tr></thead><tbody>${histo.map(h => `<tr><td>${esc(U.fmtDate(h.date_point))}</td><td>${pct(U.num(h.avancement))}</td><td>${esc(h.point_bloquant || '')}</td><td>${esc(h.prochaine_action || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Pas encore de point archivé (bouton « Archiver le point du jeudi »).</p>'}
      <h4>Pièces jointes (${pj.length})</h4>
      ${pj.length ? `<ul>${pj.map(p => `<li>${esc(p.nom || '')}</li>`).join('')}</ul>` : '<p class="muted">Aucune pièce jointe.</p>'}
    </div>`;
    const v = await UI.modal('Fiche projet · ' + r.nom, html, [{ label: 'Fermer', value: null }, ...(b ? [{ label: 'Bons de commande ›', value: 'bc' }] : []), { label: 'Point du jeudi ›', value: 'pj' }, { label: 'Imprimer', value: 'print', primary: true }], { wide: true });
    if (v === 'bc') App.go('bc', { table: 'bons_commande', id: b.id });
    else if (v === 'pj') { P.projTab = 'jeudi'; App.go('projets', { table: 'projets', id }); }
    else if (v === 'print') { UI.printDoc('Fiche projet · ' + r.nom, html, true); if (P.fitA4) P.fitA4(); }
  };

  const p0 = P.projets;
  P.projets = function (el, C) {
    p0.apply(this, arguments);
    const head = el.querySelector('.page-head h1');
    if (head) head.lastChild.textContent = 'Études & Projets';
    const k = el.querySelector('.section.kpis');
    const bar = document.createElement('div'); bar.className = 'section tabs pv-tabs';
    bar.innerHTML = [['vue', 'layout-dashboard', 'Vue d’ensemble'], ['jeudi', 'table', 'Point du jeudi (tableau)']].map(([id, ic, l]) => `<button class="tab ${P.projTab === id ? 'on' : ''}" data-pt="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { P.projTab = b.dataset.pt; App.render(); });
    if (k) k.after(bar); else { const h = el.querySelector('.page-head'); if (h) h.after(bar); else el.prepend(bar); }
    if (P.projTab === 'vue') {
      let n = bar.nextElementSibling;
      while (n) { const s = n.nextElementSibling; n.remove(); n = s; }
      P.projVue(P.section(el, 'pv'), C);
    }
  };
  // Un lien vers une ligne précise ouvre le tableau du jeudi
  const go0 = App.go;
  App.go = function (page, hl) { if (page === 'projets' && hl && hl.id) P.projTab = 'jeudi'; return go0.apply(this, arguments); };
})(window);

// Synthèse d’avancement de tous les projets (A4, plusieurs pages) : vue du portefeuille, puis une fiche par projet
// avec couleur (bloqué, à traiter, à jour), avancement, évolution depuis le point précédent, courbe des points archivés,
// études, point bloquant et prochaine action. Modèle inspiré des rapports d’état de projet (highlight report, RAG).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const pc = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
  const ETU = [['Permis de bâtir', 'etape_commune', 'pCommune'], ['Autorisation d’implantation', 'etape_minee', 'pMinee'], ['EIES', 'etape_eies', 'pEies'], ['Évaluation de site', 'etape_eval', 'pEval']];
  const TON = { red: '#dc1d24', orange: '#f0a030', green: '#3aa55b', grey: '#9aa0a6' };
  const LIB = { red: 'Bloqué', orange: 'À traiter', green: 'À jour', grey: 'Terminé / arrêté' };

  // Points archivés d’un projet + point du jour
  P.projSerie = function (o, today) {
    const pts = S.all('historique_projets').filter(h => U.norm(h.projet || '') === U.norm(o.row.nom || '') && h.date_point && U.num(h.avancement) !== null)
      .map(h => ({ d: h.date_point, v: U.num(h.avancement) })).sort((a, b) => a.d.localeCompare(b.d));
    const parDate = new Map(); pts.forEach(p => parDate.set(p.d, p.v));
    const auj = U.iso(today);
    if (o.global !== null && o.global !== undefined) parDate.set(auj, o.global);
    return [...parDate.entries()].map(([d, v]) => ({ d, v }));
  };

  P.syntheseProjetsHtml = function (C, avecFinis) {
    const O = P.syOutils, T = C.today;
    const pr = C.projets.filter(o => o.row.nom && (avecFinis || !o.fini));
    const L2 = pr.map(o => { const dv = S.all('devis').filter(r => U.norm(r.projet || '') === U.norm(o.row.nom)).map(r => P.devisInfo ? P.devisInfo(r, T) : { row: r }); const e = P.projEtat(o, dv); const serie = P.projSerie(o, T); const prev = serie.length > 1 ? serie[serie.length - 2].v : null; return Object.assign({ o, serie, delta: prev === null ? null : (o.global || 0) - prev }, e); })
      .sort((a, b) => b.score - a.score || (b.o.global || 0) - (a.o.global || 0));
    const nb = t => L2.filter(x => x.ton === t).length;
    const moy = U.avg(pr.map(o => o.global));
    // Courbe du portefeuille : moyenne des avancements à chaque point archivé
    const dates = [...new Set(S.all('historique_projets').map(h => h.date_point).filter(Boolean))].sort().slice(-12);
    const moyDates = dates.map(d => U.avg(S.all('historique_projets').filter(h => h.date_point === d && pr.some(o => U.norm(o.row.nom) === U.norm(h.projet || ''))).map(h => U.num(h.avancement)).filter(v => v !== null)));
    const lab = d => U.fmtDate(d).slice(0, 5);
    const gPort = dates.length > 1 ? O.imageGraphique({ type: 'line', data: { labels: dates.map(lab), datasets: [{ label: 'Avancement moyen', data: moyDates.map(v => v === null ? null : Math.round(v * 100)), borderColor: O.ROUGE, backgroundColor: 'rgba(235,34,39,.12)', fill: true, tension: .3, pointRadius: 3 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + ' %', font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }, 300, 170) : '';
    const gBar = L2.length ? O.imageGraphique({ type: 'bar', data: { labels: L2.map(x => String(x.o.row.nom).slice(0, 22)), datasets: [{ label: 'Avancement', data: L2.map(x => Math.round((x.o.global || 0) * 100)), backgroundColor: L2.map(x => TON[x.ton]) }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100, ticks: { callback: v => v + ' %', font: { size: 8 } } }, y: { ticks: { font: { size: 8 } } } } } }, 320, Math.min(300, Math.max(140, 9 * L2.length + 40))) : '';
    const fl = d => d === null ? '' : (d > 0.0005 ? '<span class="sp-up">▲ +' + Math.round(d * 100) + ' pts</span>' : d < -0.0005 ? '<span class="sp-dn">▼ ' + Math.round(d * 100) + ' pts</span>' : '<span class="sp-eq">= stable</span>');
    const fiche = x => {
      const o = x.o, r = o.row;
      const g = x.serie.length > 1 ? O.imageGraphique({ type: 'line', data: { labels: x.serie.map(p => lab(p.d)), datasets: [{ data: x.serie.map(p => Math.round(p.v * 100)), borderColor: TON[x.ton], backgroundColor: TON[x.ton] + '22', fill: true, tension: .3, pointRadius: 2.5 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { stepSize: 25, callback: v => v + '%', font: { size: 8 } } }, x: { ticks: { font: { size: 8 }, maxRotation: 0, autoSkip: true } } } } }, 250, 120) : '<div class="sp-nog">Courbe disponible après deux points archivés (« Archiver le point du jeudi »).</div>';
      const et = ETU.filter(e => r[e[1]]);
      return `<div class="sp-f" style="border-left-color:${TON[x.ton]}">
        <div class="sp-fh"><b>${esc(r.nom)}</b><span class="sp-rag" style="background:${TON[x.ton]}">${LIB[x.ton]}</span><span class="sp-pc">${pc(o.global)} ${fl(x.delta)}</span></div>
        <div class="sp-fb"><div class="sp-fg">${g}</div><div class="sp-fd">
          ${et.length ? `<table class="sp-et">${et.map(e => `<tr><td>${esc(e[0])}</td><td>${esc(r[e[1]])}</td><td class="sp-bar"><i style="width:${Math.round((o[e[2]] || 0) * 100)}%"></i><b>${pc(o[e[2]])}</b></td></tr>`).join('')}</table>` : '<div class="sy-vide">Aucune étude renseignée.</div>'}
          ${r.point_bloquant ? `<div class="sp-bl"><b>Point bloquant :</b> ${esc(r.point_bloquant)}</div>` : ''}
          ${r.prochaine_action ? `<div><b>Prochaine action :</b> ${esc(r.prochaine_action)}</div>` : ''}
          ${x.raisons.filter(z => !/^Bloqué/.test(z)).length ? `<div class="sp-rs">${x.raisons.filter(z => !/^Bloqué/.test(z)).map(esc).join(' · ')}</div>` : ''}
          <div class="sp-dp">Dernier point : ${r.date_point ? esc(U.fmtDate(r.date_point)) : 'jamais'} · ${x.serie.length} point(s) suivi(s)</div>
        </div></div></div>`;
    };
    return `<div class="sy sp">
      ${O.entete('SYNTHÈSE D’AVANCEMENT DES PROJETS', 'Point du jeudi · ' + pr.length + ' projet(s) · études permis de bâtir, autorisation d’implantation, EIES, évaluation de site')}
      <div class="sy-ks sy-auto">${O.carte('Projets suivis', pr.length, '', 'main')}${O.carte('Avancement moyen', pc(moy), '')}${O.carte('Bloqués', nb('red'), '', nb('red') ? 'red' : 'green')}${O.carte('À traiter', nb('orange'), 'point, BC, facture, devis', nb('orange') ? 'orange' : 'green')}${O.carte('À jour', nb('green'), '', 'green')}${O.carte('À facturer', pr.filter(o => o.aFacturer).length, 'études obtenues')}</div>
      <h2>Vue d’ensemble</h2>
      <div class="sy-2c"><div>${gBar}</div><div>${gPort ? '<h3>Évolution de l’avancement moyen</h3>' + gPort : '<p class="sy-vide">L’évolution moyenne apparaît après deux points archivés.</p>'}</div></div>
      <p class="sy-note">Rouge = bloqué · orange = point à mettre à jour, BC manquant, étude à facturer ou devis à relancer · vert = à jour. Évolution = écart avec le point archivé précédent.</p>
      <table class="sy-tb sp-tb"><thead><tr><th>Projet</th><th>État</th><th>Avancement</th><th>Évolution</th><th>Prochaine action</th></tr></thead><tbody>${L2.map(x => `<tr><td><b>${esc(x.o.row.nom)}</b></td><td><span class="sp-dot" style="background:${TON[x.ton]}"></span>${LIB[x.ton]}</td><td class="r">${pc(x.o.global)}</td><td class="r">${fl(x.delta)}</td><td>${esc(x.o.row.prochaine_action || '')}</td></tr>`).join('')}</tbody></table>
      <h2 class="sp-saut">Détail par projet</h2>
      ${L2.map(fiche).join('')}
      ${O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction'))}
    </div>`;
  };
  P.syntheseProjets = function () {
    const C = App.C;
    UI.printDoc('Synthèse d’avancement des projets', P.syntheseProjetsHtml(C, P.voirFinis), true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };
  const p1 = P.projets;
  P.projets = function (el) {
    p1.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('[data-synp]')) {
      const b = document.createElement('button'); b.className = 'btn primary'; b.dataset.synp = '1';
      b.innerHTML = UI.lu('chart-line') + ' Synthèse d’avancement (A4)';
      b.onclick = () => P.syntheseProjets();
      hb.prepend(b);
    }
  };
})(window);

// « Facturé » relié entre Suivi Projets & Études et Bons de commande : même valeur des deux côtés,
// à la saisie, à l’ajout d’une ligne, au changement de nom et au démarrage (remise en accord des anciennes lignes).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, S = G.S, U = G.U, L = G.L;
  const norm = v => (U.norm ? U.norm(v || '') : String(v || '').trim().toLowerCase());
  const valBc = b => b.facture || L.factureVolets(b) || '';
  let enCours = false;
  P.syncFacture = async function () {
    if (enCours) return 0;
    enCours = true; let n = 0;
    try {
      for (const p of S.all('projets').filter(x => !U.isBlank(x.nom))) {
        const bcs = S.all('bons_commande').filter(b => norm(b.projet) === norm(p.nom));
        if (!bcs.length) continue;
        const vb = valBc(bcs[0]);
        if (vb && vb !== (p.facture || '')) { await S.update('projets', p.id, { facture: vb }); n++; }
        else if (!vb && p.facture) { await S.update('bons_commande', bcs[0].id, { facture: p.facture }); n++; }
      }
    } catch (e) { console.warn('Lien Facturé :', e); }
    enCours = false;
    return n;
  };
  // Nouvelle ligne ou nouveau nom : reprend la facturation de l’autre côté
  const aligner = async (t, id) => {
    const r = S.get(t, id); if (!r) return;
    const nom = t === 'projets' ? r.nom : r.projet; if (U.isBlank(nom)) return;
    if (t === 'projets') { const b = S.all('bons_commande').find(x => norm(x.projet) === norm(nom)); if (b) { const vb = valBc(b); if (vb && vb !== (r.facture || '')) await S.update('projets', id, { facture: vb }); else if (!vb && r.facture) await S.update('bons_commande', b.id, { facture: r.facture }); } }
    else { const p = S.all('projets').find(x => norm(x.nom) === norm(nom)); if (p) { const vb = valBc(r); if (vb && vb !== (p.facture || '')) await S.update('projets', p.id, { facture: vb }); else if (!vb && p.facture) await S.update('bons_commande', id, { facture: p.facture }); } }
  };
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const res = await ins0.apply(this, arguments);
    if (t === 'projets' || t === 'bons_commande') { try { const id = typeof res === 'object' && res ? res.id : res; if (id) await aligner(t, id); } catch (e) { /* le lien n’empêche jamais l’enregistrement */ } }
    return res;
  };
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const res = await up0.apply(this, arguments);
    if (patch && ((t === 'projets' && 'nom' in patch) || (t === 'bons_commande' && 'projet' in patch))) { try { await aligner(t, id); } catch (e) { } }
    return res;
  };
  // La colonne « Facturé » des projets montre la valeur reliée
  const pj = CFG.projets;
  CFG.projets = C => { const c = pj(C); const col = c.columns.find(x => x.key === 'facture'); if (col) { col.get = o => o.facture || o.row.facture || ''; col.label = 'Facturé (relié aux BC)'; } return c; };
  // Remise en accord une fois au démarrage
  let fait = false;
  const r0 = App.render;
  App.render = function () {
    const r = r0.apply(this, arguments);
    if (!fait && S.all && S.all('projets').length) { fait = true; setTimeout(() => P.syncFacture().then(n => { if (n) App.render(); }), 400); }
    return r;
  };
})(window);

// Études & Projets : second rapport imprimable, « Rapport par étude » (une partie par étude : étapes, projets, BC, facturation).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const pc = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
  const E = [['pb', 'PERMIS DE BÂTIR (Commune / CU)', 'etape_commune', 'etapes_commune', 'pCommune', 'point_commune'], ['ai', 'AUTORISATION D’IMPLANTATION (MINEE)', 'etape_minee', 'etapes_minee', 'pMinee', 'point_minee'], ['eies', 'EIES (MINEPDED)', 'etape_eies', 'etapes_eies', 'pEies', 'point_eies'], ['eval', 'ÉVALUATION DE SITE', 'etape_eval', 'etapes_eval', 'pEval', 'point_eval']];
  P.rapportEtudesHtml = function (C) {
    const O = P.syOutils;
    const pr = C.projets.filter(o => o.row.nom && !o.fini);
    const parties = E.map(([k, nom, ek, liste, pk, ptk]) => {
      const dans = pr.filter(o => !U.isBlank(o.row[ek])).sort((a, b) => (b[pk] || 0) - (a[pk] || 0));
      if (!dans.length) return '';
      const etapes = S.listValues ? S.listValues(liste) : [];
      const comptes = etapes.map(e => [e, dans.filter(o => o.row[ek] === e).length]).filter(x => x[1]);
      const g = O.imageGraphique({ type: 'bar', data: { labels: comptes.map(x => String(x[0]).slice(0, 26)), datasets: [{ data: comptes.map(x => x[1]), backgroundColor: O.GRIS }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { stepSize: 1, font: { size: 8 } } }, y: { ticks: { font: { size: 8 } } } } } }, 300, Math.max(90, 16 * comptes.length + 30));
      const b = o => o.bc ? (o.bc[k + '_bc'] || '—') + (o.bc[k + '_num'] ? ' · N° ' + o.bc[k + '_num'] : '') : 'pas de suivi';
      const fa = o => o.bc && L.estFacture(o.bc[k + '_fact']) ? 'Oui' : '';
      return `<div class="sy-bloc"><h2>${esc(nom)}</h2>
        <div class="sy-2c"><div>${O.carte('Projets concernés', dans.length, 'moyenne ' + pc(U.avg(dans.map(o => o[pk]))), 'main')}${O.carte('Sans BC', dans.filter(o => !o.bc || !/^(oui|obt)/i.test(String(o.bc[k + '_bc'] || ''))).length, '')}</div><div>${g}</div></div>
        <table class="sy-tb sp-tb"><thead><tr><th>Projet</th><th>Étape</th><th>Avancement</th><th>BC</th><th>Facturé</th><th>Point</th></tr></thead><tbody>${dans.map(o => `<tr><td><b>${esc(o.row.nom)}</b></td><td>${esc(o.row[ek])}</td><td class="r">${pc(o[pk])}</td><td>${esc(b(o))}</td><td>${fa(o)}</td><td>${esc(o.row[ptk] || '')}</td></tr>`).join('')}</tbody></table></div>`;
    }).join('');
    return `<div class="sy sp">${O.entete('RAPPORT PAR ÉTUDE', 'Projets en cours rangés par étude · étapes, bons de commande et facturation')}${parties || '<p class="sy-vide">Aucune étude en cours.</p>'}${O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction'))}</div>`;
  };
  P.rapportEtudes = function () {
    UI.printDoc('Rapport par étude', P.rapportEtudesHtml(App.C), true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };
  const p2 = P.projets;
  P.projets = function (el) {
    p2.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns'), s = hb && hb.querySelector('[data-synp]');
    if (s && !hb.querySelector('[data-rapet]')) {
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.rapet = '1';
      b.innerHTML = UI.lu('layers') + ' Rapport par étude (A4)';
      b.onclick = () => P.rapportEtudes();
      s.after(b);
    }
    // Barre « Rapports » dans la vue d’ensemble
    const pv = el.querySelector('.section.pv');
    if (pv) {
      const r = document.createElement('div'); r.className = 'card pv-rap';
      r.innerHTML = `<div class="card-b"><div class="toolbar"><b>${UI.lu('printer')} Rapports imprimables</b><span class="muted">aperçu, puis impression ou export Word et Excel</span><span class="grow"></span>
        <button class="btn primary" data-r1>${UI.lu('chart-line')} Synthèse d’avancement de tous les projets</button><button class="btn" data-r2>${UI.lu('layers')} Rapport par étude</button><button class="btn" data-r3>${UI.lu('file-text')} Avancement (tableau du jeudi)</button></div></div>`;
      r.querySelector('[data-r1]').onclick = () => P.syntheseProjets();
      r.querySelector('[data-r2]').onclick = () => P.rapportEtudes();
      r.querySelector('[data-r3]').onclick = () => (P.rapportJeudi ? P.rapportJeudi() : null);
      pv.prepend(r);
    }
  };
})(window);

// Pièces jointes rangées automatiquement dans des dossiers lisibles du logiciel (Donnees\PiecesJointes\…) :
// Bons de commande\<projet>, Devis\<projet>, Décharges coupons\<mois>\<utilisateur>, Projets\<projet>.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const propre = v => String(v || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
  P.dossierPJ = function (table, id) {
    const r = S.get(table, id) || {};
    switch (table) {
      case 'bons_commande': return 'Bons de commande/' + (propre(r.projet) || 'Sans projet');
      case 'devis': return 'Devis/' + (propre(r.projet || r.client) || 'Sans projet');
      case 'projets': return 'Projets/' + (propre(r.nom) || 'Sans nom');
      case 'coupons_remises': case 'dotations_mois': return 'Decharges coupons/' + (r.mois || 'sans mois') + '/' + (propre(r.utilisateur) || 'Sans nom');
      default: return null;
    }
  };
  const call0 = API.call;
  API.call = function (op) {
    if (op && op.op === 'saveAttachment' && !op.folder) { try { const d = P.dossierPJ(op.table, op.rowId); if (d) op = Object.assign({}, op, { folder: d }); } catch (e) { } }
    return call0.apply(this, arguments.length > 1 ? [op].concat([].slice.call(arguments, 1)) : [op]);
  };
  // « Ouvrir le dossier » dans la fenêtre des pièces jointes
  const att0 = UI.attachments;
  UI.attachments = function (table, id) {
    const r = att0.apply(this, arguments);
    const d = P.dossierPJ(table, id);
    setTimeout(() => {
      const ov = [...document.querySelectorAll('.modal-ov')].pop(), drop = ov && ov.querySelector('.pj-drop');
      if (!drop || drop.querySelector('[data-dossier]')) return;
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.dossier = '1';
      b.innerHTML = UI.lu('folder-open') + ' Ouvrir le dossier';
      b.title = 'Donnees\\PiecesJointes\\' + (d ? d.replace(/\//g, '\\') : table);
      b.onclick = () => API.call({ op: 'openAttachFolder', folder: d || '' }).catch(e => UI.toast(e.message || String(e), 'err'));
      drop.appendChild(b);
      const h = ov.querySelector('.modal-b > p.help:last-child');
      if (h && d) h.innerHTML = 'Les fichiers sont copiés automatiquement dans le dossier du logiciel <b>Donnees\\PiecesJointes\\' + U.esc(d.replace(/\//g, '\\')) + '</b> et sauvegardés avec lui.';
    }, 30);
    return r;
  };
  // Fiche de décharge : joindre la fiche signée (scan) au bénéficiaire du mois
  const dd0 = P.dotDecharge;
  P.dotDecharge = function (box, C, m) {
    dd0.apply(this, arguments);
    const b = (P.dechBenef(m) || []).find(x => U.norm(x.nom) === U.norm(P.dechSel || ''));
    const bar = box.querySelector('.dech-main .toolbar');
    if (!b || !bar || bar.querySelector('[data-signee]')) return;
    const n = b.ligne ? UI.attachCount('dotations_mois', b.ligne.id) : 0;
    const bt = document.createElement('button'); bt.className = 'btn'; bt.dataset.signee = '1';
    bt.innerHTML = UI.lu('paperclip') + ' Fiche signée' + (n ? ' (' + n + ')' : '');
    bt.title = 'Joindre le scan de la fiche signée : rangé dans Donnees\\PiecesJointes\\Decharges coupons\\' + m;
    bt.onclick = () => { if (!b.ligne) { UI.toast('Ce bénéficiaire n’est pas dans l’état du mois : joins le scan sur une ligne de la fiche.', 'info'); return; } UI.attachments('dotations_mois', b.ligne.id, 'Fiche de décharge ' + b.nom + ' · ' + m); };
    bar.insertBefore(bt, bar.querySelector('[data-p1]'));
  };
})(window);

// Compression des pièces jointes, sans perte visible :
// 1. photos et scans en image (JPEG, BMP, WEBP, gros PNG sans transparence) : réenregistrés en JPEG qualité 90 et ramenés
//    au plus à 3 508 pixels de côté (A4 à 300 ppp), seulement si le fichier gagne au moins 15 % ;
// 2. tous les fichiers (PDF, Word, Excel…) : compression Windows du dossier (NTFS), sans aucune perte, le fichier s’ouvre normalement.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const esc = U.esc;
  const actif = () => S.param('pj_compression', 'Oui') !== 'Non';
  const qualite = () => Math.min(0.98, Math.max(0.6, (U.num(S.param('pj_qualite', 90)) || 90) / 100));
  const maxPx = () => U.num(S.param('pj_max_px', 3508)) || 3508;
  const mo = n => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
  const b64ToBytes = b => { const s = atob(b); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  const bytesToB64 = async blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(blob); });
  P.compresserImage = async function (name, base64) {
    const ext = (String(name).match(/\.([a-z0-9]+)$/i) || [])[1];
    const e = String(ext || '').toLowerCase();
    if (!['jpg', 'jpeg', 'jfif', 'bmp', 'webp', 'png'].includes(e)) return null;
    const avant = Math.floor(base64.length * 3 / 4);
    if (e === 'png' && avant < 1048576) return null; // petits PNG (captures, logos) : gardés tels quels
    if (avant < 150 * 1024) return null;
    const type = e === 'png' ? 'image/png' : e === 'bmp' ? 'image/bmp' : e === 'webp' ? 'image/webp' : 'image/jpeg';
    const bmp = await createImageBitmap(new Blob([b64ToBytes(base64)], { type }), { imageOrientation: 'from-image' });
    const k = Math.min(1, maxPx() / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    if (e === 'png') { // transparence : on garde le PNG
      cx.drawImage(bmp, 0, 0, w, h);
      const d = cx.getImageData(0, 0, Math.min(w, 400), Math.min(h, 400)).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { bmp.close && bmp.close(); return null; }
    }
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', qualite()));
    if (!blob || blob.size > avant * 0.85) return null;
    return { name: String(name).replace(/\.[a-z0-9]+$/i, '') + '.jpg', base64: await bytesToB64(blob), avant, apres: blob.size };
  };
  // Tailles réelles à noter dans la liste des pièces jointes
  const tailles = [];
  const call0 = API.call;
  API.call = async function (op) {
    if (op && op.op === 'saveAttachment' && actif() && op.base64) {
      try {
        const c = await P.compresserImage(op.name, op.base64);
        if (c) { op = Object.assign({}, op, { name: c.name, base64: c.base64 }); tailles.push(c.apres); UI.toast('Image allégée : ' + mo(c.avant) + ' → ' + mo(c.apres) + ' (qualité gardée)', 'ok'); }
      } catch (e) { console.warn('Compression image :', e); }
    }
    return call0.call(this, op);
  };
  const ins0 = S.insert;
  S.insert = function (t, row) {
    if (t === 'pieces_jointes' && row && tailles.length) { row = Object.assign({}, row, { taille: tailles.shift() }); if (row.chemin) row.nom = String(row.chemin).split(/[\\/]/).pop(); }
    return ins0.call(this, t, row);
  };
  // Mode du logiciel (Windows) aligné sur le réglage au démarrage
  setTimeout(() => { try { API.call({ op: 'attachCompressMode', on: actif() }).catch(() => {}); } catch (e) { } }, 3000);

  // Paramètres > Formules et calculs : carte « Pièces jointes : compression »
  P.cardCompression = function (el) {
    const box = P.card(el, 'Pièces jointes : compression');
    box.innerHTML = `<p class="help">Les photos et scans en image sont réenregistrés en JPEG de haute qualité et ramenés à la taille d’une page A4 à 300 ppp au plus : la différence ne se voit pas à l’écran ni à l’impression. Les PDF, Word et Excel ne sont pas modifiés : Windows les compresse dans le dossier, sans aucune perte, et ils s’ouvrent normalement.</p>
      <div class="form"><label class="fld"><span>Compression</span><select name="pj_compression"><option ${actif() ? 'selected' : ''}>Oui</option><option ${actif() ? '' : 'selected'}>Non</option></select></label>
      <label class="fld"><span>Qualité JPEG (60 à 98)</span><input type="text" data-num name="pj_qualite" value="${Math.round(qualite() * 100)}"><small>90 = sans différence visible</small></label>
      <label class="fld"><span>Côté maximum (pixels)</span><input type="text" data-num name="pj_max_px" value="${maxPx()}"><small>3 508 = A4 à 300 ppp</small></label></div>
      <div class="toolbar"><button class="btn primary" data-sv>Enregistrer</button><button class="btn" data-st>${UI.lu('hard-drive')} Place prise par les pièces jointes</button><button class="btn" data-cp>${UI.lu('archive')} Compresser les pièces déjà enregistrées</button><span class="muted" data-out></span></div>`;
    const out = box.querySelector('[data-out]');
    box.querySelector('[data-sv]').onclick = async () => {
      const v = n => box.querySelector(`[name="${n}"]`).value;
      await S.setParams([['pj_compression', v('pj_compression'), 'Pièces jointes : compression'], ['pj_qualite', U.num(v('pj_qualite')) || 90, 'Pièces jointes : qualité JPEG'], ['pj_max_px', U.num(v('pj_max_px')) || 3508, 'Pièces jointes : côté maximum']]);
      API.call({ op: 'attachCompressMode', on: v('pj_compression') !== 'Non' }).catch(() => {});
      UI.toast('Réglages de compression enregistrés', 'ok');
    };
    const stats = async comp => {
      try { const r = await API.call({ op: 'attachStats', compress: comp }); out.innerHTML = `${r.files} fichier(s) · ${mo(r.logical)} · sur le disque ${mo(r.disk)}${r.logical > r.disk ? ' (gain ' + Math.round((1 - r.disk / r.logical) * 100) + ' %)' : ''}${comp ? ' · compression lancée, elle continue en arrière-plan' : ''}`; }
      catch (e) { out.textContent = e.message || String(e); }
    };
    box.querySelector('[data-st]').onclick = () => stats(false);
    box.querySelector('[data-cp]').onclick = async () => { if (await UI.confirm('Compresser les pièces jointes', 'Windows va compresser tout le dossier des pièces jointes, sans perte. Les fichiers restent lisibles normalement. Continuer ?')) stats(true); };
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    if (P.paramTab === 'fx' && el.querySelector('.param-tabs')) P.cardCompression(el);
  };
})(window);

// Stock fournitures & matériel : supprimer une entrée ou une sortie propose deux choix.
// « Garder dans l’article » : la ligne quitte l’onglet, son effet passe dans le stock de l’inventaire (stock actuel inchangé).
// « Supprimer aussi de l’article » : la ligne disparaît et le stock actuel est recalculé sans elle.
(function (G) {
  const P = G.Pages, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  let enUndo = false;
  const undo0 = S.undoLast;
  if (undo0) S.undoLast = async function () { enUndo = true; try { return await undo0.apply(this, arguments); } finally { enUndo = false; } };
  const rm0 = S.remove;
  S.remove = async function (t, id) {
    if (t !== 'stock_mouvements' || enUndo || P._stockChoixFait) return rm0.apply(this, arguments);
    const m = S.get('stock_mouvements', id);
    const annule = m && (m.annule === 'Oui' || m.annule === 1 || m.annule === true || m.annule === '1');
    if (!m || annule || U.isBlank(m.article)) return rm0.apply(this, arguments);
    const art = S.all('stock_articles').find(a => U.norm(a.designation || '') === U.norm(m.article));
    if (!art) return rm0.apply(this, arguments);
    const entree = /^entr/i.test(U.norm(m.sens || '')), q = U.n0(m.quantite);
    const v = await UI.modal('Supprimer ' + (entree ? 'l’entrée' : 'la sortie'), `<p><b>${esc(m.article)}</b> · ${esc(m.sens || '')} de <b>${U.fmtNum(q)}</b>${m.date ? ' du ' + esc(U.fmtDate(m.date)) : ''}.</p>
      <p><b>Garder dans l’article</b> : la ligne quitte l’onglet, le stock actuel de l’article ne change pas (son stock d’inventaire passe de ${U.fmtNum(U.n0(art.stock_initial))} à ${U.fmtNum(U.n0(art.stock_initial) + (entree ? q : -q))}).</p>
      <p><b>Supprimer aussi de l’article</b> : la ligne disparaît et le stock actuel est recalculé sans elle (${entree ? '−' : '+'}${U.fmtNum(q)}).</p>`,
      [{ label: 'Annuler', value: null }, { label: 'Garder dans l’article', value: 'garder' }, { label: 'Supprimer aussi de l’article', value: 'tout', primary: true }]);
    if (!v) throw new Error('Suppression annulée');
    if (v === 'tout') return rm0.apply(this, arguments);
    const r = await rm0.call(S, t, id);
    await S.update('stock_articles', art.id, { stock_initial: U.n0(art.stock_initial) + (entree ? q : -q) });
    return r;
  };
})(window);
