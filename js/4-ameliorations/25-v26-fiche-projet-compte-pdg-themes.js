// Version 1 (lot du 02/11, suite) : fiche de décharge au modèle exact, bénéficiaires dans l’onglet décharge,
// fiche projet modifiable (point, étapes, BC, facture), formules personnelles avec variables et constantes, thème contrasté.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const FO = (id, vars, repli) => (L.formuleOu ? L.formuleOu(id, vars, repli) : repli);
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const totalLigne = r => FO('decharge_total', { quantite: U.n0(r.quantite), valeur: U.n0(r.valeur) }, U.n0(r.quantite) * U.n0(r.valeur));

  // ---------- Fiche de décharge : mise en forme du modèle Word ----------
  const refFiche = m => String(S.param('dech_ref', 'DC/AD/FDCC-{mm}-{aaaa}')).replace(/\{mm\}/g, m.slice(5)).replace(/\{aaaa\}/g, m.slice(0, 4));
  // « DGA (M. SIMO) » s’écrit sur deux lignes comme dans le modèle
  const nomDeuxLignes = n => { const s = String(n || ''); const i = s.indexOf('('); return i > 0 ? esc(s.slice(0, i).trim()) + '<br>' + esc(s.slice(i).trim()) : esc(s); };
  P.dechFicheHtml = function (m, b) {
    const lignes = b.lignes.length ? b.lignes : [{ quantite: '', ref_coupons: '', valeur: '' }];
    const n = lignes.length;
    const corps = lignes.map((r, i) => `<tr class="dc-l">${i === 0 ? `<td class="dc-u" rowspan="${n}">${nomDeuxLignes(b.nom)}</td><td class="dc-d" rowspan="${n}">${f(b.dotation || b.coupons)}</td>` : ''}<td>${f(r.quantite)}</td><td class="dc-ref">${esc(r.ref_coupons || '')}</td><td>${f(r.valeur)}</td><td>${r.quantite === '' ? '' : f(totalLigne(r))}</td></tr>`).join('');
    return `<div class="dech-page">
      <table class="dc-h"><colgroup><col style="width:29%"><col style="width:46%"><col style="width:25%"></colgroup>
        <tr><td class="dc-logo" rowspan="3"><img src="img/logo-dc.png" alt="Downstream Consulting S.A."></td><td class="dc-fiche" rowspan="3">FICHE</td><td>REF : ${esc(refFiche(m))}</td></tr>
        <tr><td>${esc(S.param('dech_version', 'Version 01 du 29/07/2026'))}</td></tr><tr><td>Page 1/1</td></tr></table>
      <div class="dc-t">FICHE DE DECHARGE DES COUPONS</div>
      <div class="dc-m">Mois ${esc(mLong(m))}</div>
      <table class="dc-tb"><colgroup><col style="width:18.5%"><col style="width:14.1%"><col style="width:12.5%"><col style="width:23.6%"><col style="width:15.5%"><col style="width:15.8%"></colgroup>
        <thead><tr><th>UTILISATEUR</th><th>DOTATION AUTORISEE</th><th>QUANTITE</th><th class="dc-th-ref">REF.COUPONS</th><th>VALEUR FACIALE</th><th>TOTAL COUPONS (FCFA)</th></tr></thead>
        <tbody>${corps}<tr class="dc-tot"><td>TOTAL (FCFA)</td><td colspan="4"></td><td>${f(b.total)}</td></tr></tbody></table>
      <table class="dc-rp"><colgroup><col style="width:17%"><col style="width:83%"></colgroup>
        <tr class="dc-rp1"><th>REMIS PAR :</th><td>${esc(S.param('dech_remis_par', ''))}</td></tr><tr class="dc-rp2"><th>DATE ET SIGNATURE :</th><td></td></tr></table>
      <table class="dc-us"><tr><th>DATE ET SIGNATURE DE L’UTILISATEUR</th></tr><tr><td></td></tr></table>
    </div>`;
  };

  // ---------- Onglet décharge : bénéficiaires modifiables ----------
  P.dechAjouterMois = async function (m) {
    const benef = S.all('dotations').filter(r => r.actif !== 'Non');
    const dejà = new Set(P.etatDotations(m).L.map(r => U.norm(r.utilisateur || '')));
    const libres = benef.filter(r => !dejà.has(U.norm(r.utilisateur || ''))).map(r => r.utilisateur);
    const v = await UI.modal('Ajouter un bénéficiaire en ' + mLong(m), UI.formHtml([
      { key: 'utilisateur', label: 'Utilisateur (nom et fonction)', value: '', required: true, help: libres.length ? 'Déjà dans la liste de départ : ' + libres.slice(0, 6).join(', ') + (libres.length > 6 ? '…' : '') : 'Exemple : DGA (M. SIMO)' },
      { key: 'dotation', label: 'Dotation autorisée (FCFA)', type: 'money', value: '' },
      { key: 'coupons', label: 'Coupons remis ce mois (FCFA)', type: 'money', value: '' },
      { key: 'liste', label: 'Ajouter aussi à la liste de départ des mois suivants', type: 'select', options: ['Oui', 'Non'], value: 'Oui' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Ajouter', value: 'form', primary: true }], { onOpen: ov => { const i = ov.querySelector('[name="utilisateur"]'); if (i && libres.length) { const dl = document.createElement('datalist'); dl.id = 'dl-dech-benef'; dl.innerHTML = libres.map(x => `<option value="${esc(x)}">`).join(''); ov.appendChild(dl); i.setAttribute('list', dl.id); i.oninput = () => { const r = benef.find(x => x.utilisateur === i.value); if (r) { const d = ov.querySelector('[name="dotation"]'), c = ov.querySelector('[name="coupons"]'); d.value = U.fmtNum(r.dotation || 0); if (!c.value) c.value = U.fmtNum(r.dotation || 0); } }; } } });
    if (!v || U.isBlank(v.utilisateur)) return;
    const dot = U.num(v.dotation) || 0, cou = U.num(v.coupons) === null ? dot : U.num(v.coupons);
    await UI.act('Bénéficiaire ajouté', async () => {
      await S.insert('dotations_mois', { mois: m, utilisateur: v.utilisateur.trim(), dotation: dot, coupons: cou, especes: 0, ordre: P.etatDotations(m).L.length + 1 });
      if (v.liste === 'Oui' && !benef.some(r => U.norm(r.utilisateur || '') === U.norm(v.utilisateur))) await S.insert('dotations', { utilisateur: v.utilisateur.trim(), dotation: dot, repartition: 'Coupons', actif: 'Oui', ordre: S.all('dotations').length + 1 });
    }, 'Bénéficiaire ajouté');
    P.dechSel = v.utilisateur.trim();
  };
  const dd0 = P.dotDecharge;
  P.dotDecharge = function (box, C, m) {
    dd0.apply(this, arguments);
    const tb = box.querySelector('.toolbar');
    if (tb && !tb.querySelector('[data-addb]')) {
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.addb = '1';
      b.innerHTML = UI.lu('user-plus') + ' Ajouter un bénéficiaire';
      b.onclick = () => P.dechAjouterMois(m);
      tb.insertBefore(b, tb.querySelector('[data-all]'));
    }
    // Montants du mois de la personne choisie, modifiables ici
    const sel = (P.dechBenef(m) || []).find(x => U.norm(x.nom) === U.norm(P.dechSel || ''));
    const main = box.querySelector('.dech-main');
    if (sel && sel.ligne && main) {
      const r = sel.ligne;
      const c = document.createElement('div'); c.className = 'dech-mt';
      c.innerHTML = `<label>Utilisateur <input type="text" name="utilisateur" value="${esc(r.utilisateur || '')}"></label><label>Dotation autorisée <input type="text" data-num name="dotation" value="${f(r.dotation)}"></label><label>Coupons du mois <input type="text" data-num name="coupons" value="${f(r.coupons)}"></label><label>Espèces <input type="text" data-num name="especes" value="${f(r.especes)}"></label>`;
      c.querySelectorAll('input').forEach(inp => inp.onchange = async () => {
        const k = inp.name, val = k === 'utilisateur' ? inp.value.trim() : (U.num(inp.value) || 0);
        if (k === 'utilisateur' && !val) return;
        const ancien = r.utilisateur;
        await UI.act('Bénéficiaire modifié', async () => {
          await S.update('dotations_mois', r.id, { [k]: val });
          if (k === 'utilisateur') for (const x of P.dechLignes(m, ancien)) await S.update('coupons_remises', x.id, { utilisateur: val });
        }, 'Modifié');
        if (k === 'utilisateur') P.dechSel = val;
      });
      const h = main.querySelector('.card');
      if (h) h.appendChild(c);
    }
    // Liste de départ des bénéficiaires (tous les mois)
    if (CFG.dotBenef && !box.querySelector('.dech-benef')) {
      const det = document.createElement('details'); det.className = 'card dech-benef';
      det.open = !!P.dechBenefOuvert;
      det.innerHTML = `<summary><b>${UI.lu('users')} Bénéficiaires des coupons (liste de départ de chaque mois)</b> <span class="muted">${S.all('dotations').length} personne(s) · ajouter, modifier, désactiver</span></summary><div class="card-b"></div>`;
      det.ontoggle = () => { P.dechBenefOuvert = det.open; };
      box.appendChild(det);
      UI.grid(det.querySelector('.card-b'), CFG.dotBenef(C));
    }
  };

  // ---------- Études & Projets : les cartes projet en premier ----------
  const pr0 = P.projets;
  P.projets = function (el) {
    pr0.apply(this, arguments);
    const pv = el.querySelector('.section.pv'); if (!pv) return;
    const cartes = pv.querySelector('.card.pv-cartes'), rap = pv.querySelector('.pv-rap');
    if (cartes) { if (rap) rap.after(cartes); else pv.prepend(cartes); }
  };

  // ---------- Fiche projet : faire le point directement (étapes, points, BC, facture) ----------
  const ETU = [
    { k: 'pb', nom: 'Permis de bâtir (Commune / CU)', etape: 'etape_commune', liste: 'etapes_commune', point: 'point_commune', pct: 'pCommune' },
    { k: 'ai', nom: 'Autorisation d’implantation (MINEE)', etape: 'etape_minee', liste: 'etapes_minee', point: 'point_minee', pct: 'pMinee' },
    { k: 'eies', nom: 'EIES (MINEPDED)', etape: 'etape_eies', liste: 'etapes_eies', point: 'point_eies', pct: 'pEies' },
    { k: 'eval', nom: 'Évaluation de site', etape: 'etape_eval', liste: 'etapes_eval', point: 'point_eval', pct: 'pEval' }
  ];
  const lv = n => (S.listValues ? S.listValues(n) : []);
  const sel = (name, liste, v) => { const opts = lv(liste); if (v && !opts.includes(v)) opts.push(v); return `<select name="${name}"><option value=""></option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; };
  const pc = v => (v === null || v === undefined ? '—' : Math.round(v * 100) + ' %');
  P.ficheProjetLecture = P.ficheProjet;
  P.ficheProjet = async function (id) {
    const C = App.C, o = C.projets.find(x => x.id === id);
    if (!o) return;
    const r = o.row, b = o.bc || S.all('bons_commande').find(x => U.norm(x.projet || '') === U.norm(r.nom || '')) || null;
    const devis = S.all('devis').filter(d => U.norm(d.projet || '') === U.norm(r.nom)).map(d => P.devisInfo ? P.devisInfo(d, C.today) : { row: d });
    const histo = S.all('historique_projets').filter(h => U.norm(h.projet || '') === U.norm(r.nom)).sort((a, c) => String(c.date_point || '').localeCompare(String(a.date_point || ''))).slice(0, 5);
    const et = P.projEtat ? P.projEtat(o, devis) : { raisons: [], ton: 'green' };
    const nbPj = UI.attachCount('projets', id) + (b ? UI.attachCount('bons_commande', b.id) : 0);
    const html = `<div class="fpe">
      <div class="fp-top t-${et.ton}"><b>${esc(o.situation || '')}</b> · avancement ${pc(o.global)} · dernier point ${r.date_point ? esc(U.fmtDate(r.date_point)) : 'jamais'}${et.raisons.length ? '<ul>' + et.raisons.map(z => `<li>${esc(z)}</li>`).join('') + '</ul>' : ''}</div>
      <div class="fpe-g">
        <label>Situation ${sel('statut_projet', 'statuts_projet', r.statut_projet || '')}</label>
        <label>Facturé (projet) ${sel('facture', 'facturation_projet', r.facture || o.facture || '')}</label>
        <label class="w2">Point bloquant <textarea name="point_bloquant" rows="2">${esc(r.point_bloquant || '')}</textarea></label>
        <label class="w2">Prochaine action <textarea name="prochaine_action" rows="2">${esc(r.prochaine_action || '')}</textarea></label>
      </div>
      <table class="fpe-t"><thead><tr><th>Étude</th><th>Étape</th><th>Point</th><th>BC reçu</th><th>N° commande</th><th>Observation</th><th>Facturé</th></tr></thead><tbody>
        ${ETU.map(e => `<tr><td><b>${esc(e.nom)}</b><div class="bar sm"><span style="width:${Math.round((o[e.pct] || 0) * 100)}%"></span><b>${pc(o[e.pct])}</b></div></td>
          <td>${sel(e.etape, e.liste, r[e.etape] || '')}</td>
          <td><textarea name="${e.point}" rows="3">${esc(r[e.point] || '')}</textarea></td>
          <td>${sel('bc:' + e.k + '_bc', 'reponses_bc', b ? b[e.k + '_bc'] || '' : '')}</td>
          <td><input type="text" name="bc:${e.k}_num" value="${esc(b ? b[e.k + '_num'] || '' : '')}"></td>
          <td>${sel('bc:' + e.k + '_obs', 'observations_bc', b ? b[e.k + '_obs'] || '' : '')}</td>
          <td>${sel('bc:' + e.k + '_fact', 'facturation_volet', b ? b[e.k + '_fact'] || '' : '')}</td></tr>`).join('')}
      </tbody></table>
      <p class="help">${b ? 'Les colonnes BC et Facturé sont celles de la page Bons de commande : un changement ici s’y retrouve aussitôt.' : 'Ce projet n’a pas encore de ligne dans Bons de commande : elle sera créée dès que tu remplis un BC.'} Changer une étape ou un point met la date du point à aujourd’hui.</p>
      <details class="fpe-x"><summary>Devis (${devis.length}) · points archivés (${histo.length}) · pièces jointes (${nbPj})</summary>
        ${devis.length ? `<table class="evlist"><thead><tr><th>Envoyé le</th><th>Prestation</th><th>N°</th><th class="num">Montant</th><th>État</th></tr></thead><tbody>${devis.map(d => `<tr><td>${esc(U.fmtDate(d.row.date_envoi) || '')}</td><td>${esc(d.row.prestation || '')}</td><td>${esc(d.row.numero || '')}</td><td class="num">${d.row.montant ? U.fmtNum(d.row.montant) : ''}</td><td>${esc(d.etat || d.row.statut || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucun devis.</p>'}
        ${histo.length ? `<table class="evlist"><thead><tr><th>Point du</th><th>Avancement</th><th>Point bloquant</th><th>Prochaine action</th></tr></thead><tbody>${histo.map(h => `<tr><td>${esc(U.fmtDate(h.date_point))}</td><td>${pc(U.num(h.avancement))}</td><td>${esc(h.point_bloquant || '')}</td><td>${esc(h.prochaine_action || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Pas encore de point archivé.</p>'}
        <p><button class="btn" data-pjp>${UI.lu('paperclip')} Pièces jointes du projet</button> ${b ? `<button class="btn" data-pjb>${UI.lu('paperclip')} Pièces jointes du BC</button>` : ''}</p>
      </details>
    </div>`;
    const lire = ov => { const v = {}; ov.querySelectorAll('.fpe [name]').forEach(x => { v[x.name] = x.value; }); return v; };
    let choix = null, vals = null, printHtml = '';
    await UI.modal('Fiche projet · ' + r.nom, html, [
      { label: 'Fermer', value: null },
      { label: 'Imprimer', value: 'print', validate: ov => { const c = ov.querySelector('.fpe').cloneNode(true); c.querySelectorAll('select, textarea, input').forEach(x => { const sp = document.createElement('span'); sp.textContent = x.value; x.replaceWith(sp); }); c.querySelectorAll('button').forEach(x => x.remove()); const d = c.querySelector('details'); if (d) d.open = true; printHtml = c.outerHTML; choix = 'print'; return true; } },
      { label: 'Enregistrer et archiver le point', value: 'arch', validate: ov => { vals = lire(ov); choix = 'arch'; return true; } },
      { label: 'Enregistrer', value: 'save', primary: true, validate: ov => { vals = lire(ov); choix = 'save'; return true; } }
    ], { wide: true, onOpen: ov => {
      ov.querySelector('.modal').classList.add('fpe-modal');
      const a = ov.querySelector('[data-pjp]'); if (a) a.onclick = () => UI.attachments('projets', id, r.nom);
      const c = ov.querySelector('[data-pjb]'); if (c) c.onclick = () => UI.attachments('bons_commande', b.id, r.nom);
    } }).then(v => { if (v === 'print') choix = 'print'; });
    if (choix === 'print') { UI.printDoc('Fiche projet · ' + r.nom, printHtml, true); return; }
    if (!vals || (choix !== 'save' && choix !== 'arch')) return;
    await P.ficheProjetEnregistrer(id, vals, choix === 'arch');
  };
  P.ficheProjetEnregistrer = async function (id, v, archiver) {
    const p = S.get('projets', id); if (!p) return;
    const pp = {}, pb = {};
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('bc:')) { const kk = k.slice(3); pb[kk] = val; continue; }
      if ((p[k] || '') !== (val || '')) pp[k] = val || null;
    }
    const pointChange = Object.keys(pp).some(k => /^(etape_|point_)|prochaine_action/.test(k));
    if (pointChange) pp.date_point = U.iso(U.todayReal());
    const factProjet = 'facture' in pp ? pp.facture : undefined; delete pp.facture;
    await UI.act('Point du projet · ' + p.nom, async () => {
      if (Object.keys(pp).length) await S.update('projets', id, pp);
      let b = S.all('bons_commande').find(x => U.norm(x.projet || '') === U.norm(p.nom || ''));
      const diff = {}; for (const [k, val] of Object.entries(pb)) if (((b && b[k]) || '') !== (val || '')) diff[k] = val || null;
      if (Object.keys(diff).length) {
        if (b) await S.update('bons_commande', b.id, diff);
        else if (Object.values(diff).some(x => x)) { const res = await S.insert('bons_commande', Object.assign({ projet: p.nom, ordre: S.all('bons_commande').length + 1 }, diff)); b = S.get('bons_commande', typeof res === 'object' && res ? res.id : res); }
      }
      if (factProjet !== undefined) await S.update('projets', id, { facture: factProjet });
      if (archiver) {
        const q = S.get('projets', id);
        const cur = (App.C.projets.find(x => x.id === id) || {});
        await S.insert('historique_projets', { date_point: U.iso(U.todayReal()), projet: q.nom, etape_minee: q.etape_minee, point_minee: q.point_minee, etape_commune: q.etape_commune, point_commune: q.point_commune, point_bloquant: q.point_bloquant, prochaine_action: q.prochaine_action, etape_eies: q.etape_eies, etape_eval: q.etape_eval, avancement: cur.global === undefined ? null : cur.global });
      }
    }, archiver ? 'Point enregistré et archivé' : 'Point enregistré');
  };

  // ---------- Thème contrasté proposé une fois aux anciens réglages ----------
  try {
    const a = JSON.parse(localStorage.getItem('tdb_apparence') || '{}');
    if (!localStorage.getItem('tdb_contraste_vu') && (!a.theme || a.theme === 'dc')) { a.theme = a.theme ? 'dcc' : 'net'; localStorage.setItem('tdb_apparence', JSON.stringify(a)); if (a.theme === 'net') document.documentElement.classList.add('theme-net'); else document.documentElement.classList.add('theme-dc', 'theme-contraste'); }
    localStorage.setItem('tdb_contraste_vu', '1');
  } catch (e) { /* réglage local indisponible */ }
})(window);

// Formules : constantes (réglages chiffrés) et variables du logiciel connues de toutes les formules ;
// « Mes formules » : ajouter ses propres calculs, affichés sur l’accueil.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const moisCourant = () => U.iso(U.todayReal()).slice(0, 7);
  // Constantes = réglages chiffrés (Paramètres > Réglages)
  let cstCache = null, cstT = 0;
  L.formuleConstantes = function () {
    if (cstCache && Date.now() - cstT < 400) return cstCache;
    const o = {};
    for (const p of L.PARAMS || []) if (p.type === 'number' || p.type === 'money' || p.type === 'pct') { const v = S.paramNum ? S.paramNum(p.cle, p.def) : U.num(S.param(p.cle, p.def)); o[String(p.cle).toLowerCase()] = { v: v === null || v === undefined ? 0 : v, lib: p.libelle }; }
    o.coupons_par_carnet = { v: (S.paramNum ? S.paramNum('coupons_par_carnet', 10) : 10) || 10, lib: 'Coupons par carnet' };
    o.valeur_coupon = { v: U.num(S.param('dech_valeur', 5000)) || 5000, lib: 'Valeur faciale proposée d’un coupon' };
    cstCache = o; cstT = Date.now();
    return o;
  };
  // Variables = chiffres calculés par le logiciel à l’instant
  L.formuleVariables = function () {
    const C = App.C || {}, o = {}, put = (k, v, lib) => { o[k] = { v: isFinite(Number(v)) ? Number(v) : 0, lib }; };
    try {
      const pr = (C.projets || []).filter(x => x.row && x.row.nom && !x.fini);
      put('nb_projets', pr.length, 'Projets suivis'); put('nb_bloques', (C.counts || {}).nbBloq, 'Projets bloqués'); put('nb_a_mettre_a_jour', (C.counts || {}).nbMaj, 'Projets à mettre à jour');
      put('nb_sans_bc', (C.counts || {}).nbSansBc, 'Projets avec un volet sans BC'); put('nb_a_facturer', (C.counts || {}).nbAFact, 'Projets obtenus à facturer');
      put('avancement_moyen', U.avg(pr.map(x => x.global)) || 0, 'Avancement moyen des projets (0 à 1)');
      put('nb_urgences', C.nbUrgences, 'Urgences de l’accueil'); put('nb_priorites', C.nbPriorites, 'Priorités absolues');
      const st = C.stock || {}; put('stock_budget', st.budget, 'Budget d’achat du stock (FCFA)'); put('stock_ruptures', st.rupture, 'Articles en rupture'); put('stock_critiques', st.critique, 'Articles critiques'); put('stock_bas', st.bas, 'Articles en stock bas');
      if (P.etatDotations) { const e = P.etatDotations(moisCourant()); put('dotations_mois', e.aut, 'Dotations autorisées du mois (FCFA)'); put('coupons_mois', e.cou, 'Coupons distribués du mois (FCFA)'); put('especes_mois', e.esp, 'Espèces du mois (FCFA)'); }
      if (P.couponsBilan) { const B = P.couponsBilan(moisCourant()); put('coffre_fin', B.fin || 0, 'Coffre de coupons en fin de mois (FCFA)'); put('entrees_coupons', B.entrees, 'Entrées de coupons du mois (FCFA)'); }
      if (C.pdg) put('pdg_solde', C.pdg.solde !== undefined ? C.pdg.solde : 0, 'Solde du compte PDG (FCFA)');
      const D = S.all('devis').map(r => (P.devisInfo ? P.devisInfo(r, C.today) : {})); put('devis_envoyes', D.length, 'Devis enregistrés'); put('devis_obtenus', D.filter(d => d.obtenu).length, 'Devis avec BC obtenu'); put('devis_a_relancer', D.filter(d => d.du).length, 'Devis à relancer');
    } catch (e) { console.warn(e); }
    return o;
  };
  const tous = () => { const o = {}; const c = L.formuleConstantes(), v = L.formuleVariables(); for (const k in c) o[k] = c[k].v; for (const k in v) o[k] = v[k].v; return o; };
  // Toutes les formules connaissent les constantes (une variable propre au calcul garde la priorité)
  const ver0 = L.formuleVerifier;
  L.formuleVerifier = (texte, def) => ver0(texte, Object.assign({}, def, { vars: Object.assign({}, Object.fromEntries(Object.entries(L.formuleConstantes()).map(([k, x]) => [k, x.lib])), (def && def.vars) || {}) }));
  const ou0 = L.formuleOu;
  L.formuleOu = (id, vars, repli) => ou0(id, Object.assign({}, Object.fromEntries(Object.entries(L.formuleConstantes()).map(([k, x]) => [k, x.v])), vars || {}), repli);
  const calc0 = L.formuleCalc;
  L.formuleCalc = (texte, vars, def) => calc0(texte, Object.assign({}, Object.fromEntries(Object.entries(L.formuleConstantes()).map(([k, x]) => [k, x.v])), vars || {}), def);

  // ---------- Mes formules ----------
  const lirePerso = () => { try { const a = JSON.parse(S.param('formules_perso', '[]') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const ecrirePerso = a => S.setParams([['formules_perso', JSON.stringify(a), 'Formules personnelles']]);
  const defPerso = () => ({ vars: Object.fromEntries(Object.entries(Object.assign({}, L.formuleConstantes(), L.formuleVariables())).map(([k, x]) => [k, x.lib])) });
  L.formulePerso = fp => { try { return L.formuleCalc(fp.expr, tous(), defPerso()); } catch (e) { return null; } };
  const affiche = (v, u) => v === null ? '<span class="redtext">erreur</span>' : (u === '%' ? Math.round(v * (Math.abs(v) <= 1 ? 100 : 1)) + ' %' : U.fmtNum(Math.round(v * 100) / 100) + (u ? ' ' + esc(u) : ''));
  P.formulePersoEditer = async function (i) {
    const a = lirePerso(), x = i === undefined ? { nom: '', expr: '', unite: '', accueil: 'Oui' } : a[i];
    const v = await UI.modal(i === undefined ? 'Nouvelle formule' : 'Modifier la formule', UI.formHtml([
      { key: 'nom', label: 'Nom du calcul', value: x.nom, required: true, help: 'Exemple : Reste de la dotation du mois' },
      { key: 'expr', label: 'Formule', value: x.expr, required: true, help: 'Exemple : dotations_mois - coupons_mois - especes_mois. Les noms possibles sont listés plus bas dans la page.' },
      { key: 'unite', label: 'Unité affichée', value: x.unite, help: 'FCFA, %, jours… (vide = nombre seul)' },
      { key: 'accueil', label: 'Afficher sur l’accueil', type: 'select', options: ['Oui', 'Non'], value: x.accueil || 'Oui' }
    ]) + '<p class="fx-o" data-res></p>', [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const e = ov.querySelector('[name="expr"]').value, out = ov.querySelector('[data-res]');
      try { const r = L.formuleCalc(e, tous(), defPerso()); out.className = 'fx-o ok'; out.textContent = 'Résultat actuel : ' + U.fmtNum(Math.round(r * 100) / 100); return true; }
      catch (err) { out.className = 'fx-o err'; out.textContent = err.message; return false; }
    } }], { onOpen: ov => { const e = ov.querySelector('[name="expr"]'), out = ov.querySelector('[data-res]'); e.style.fontFamily = 'Consolas, monospace'; e.oninput = () => { try { const r = L.formuleCalc(e.value, tous(), defPerso()); out.className = 'fx-o ok'; out.textContent = 'Résultat actuel : ' + U.fmtNum(Math.round(r * 100) / 100); } catch (err) { out.className = 'fx-o err'; out.textContent = err.message; } }; e.oninput(); } });
    if (!v) return;
    const n = { nom: v.nom.trim(), expr: v.expr.trim(), unite: (v.unite || '').trim(), accueil: v.accueil || 'Oui' };
    if (i === undefined) a.push(n); else a[i] = n;
    await ecrirePerso(a); UI.toast('Formule enregistrée', 'ok'); App.render();
  };
  P.cardMesFormules = function (el) {
    const a = lirePerso();
    const box = P.card(el, 'Mes formules (calculs ajoutés)');
    box.innerHTML = `<p class="help">Ajoute tes propres calculs avec les variables et constantes ci-dessous. Le résultat se met à jour tout seul et peut s’afficher sur l’accueil.</p>
      ${a.length ? `<table class="evlist"><thead><tr><th>Nom</th><th>Formule</th><th class="num">Résultat</th><th>Accueil</th><th></th></tr></thead><tbody>${a.map((x, i) => `<tr><td><b>${esc(x.nom)}</b></td><td><code>${esc(x.expr)}</code></td><td class="num">${affiche(L.formulePerso(x), x.unite)}</td><td>${esc(x.accueil || 'Oui')}</td><td class="nowrap"><button class="btn sm" data-ed="${i}">Modifier</button> <button class="btn sm" data-rm="${i}">Supprimer</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucune formule ajoutée pour l’instant.</p>'}
      <div class="toolbar"><button class="btn primary" data-add>${UI.lu('plus')} Ajouter une formule</button></div>`;
    box.querySelector('[data-add]').onclick = () => P.formulePersoEditer();
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => P.formulePersoEditer(Number(b.dataset.ed)));
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const i = Number(b.dataset.rm); if (!(await UI.confirm('Supprimer la formule', 'Supprimer « ' + a[i].nom + ' » ?'))) return; a.splice(i, 1); await ecrirePerso(a); App.render(); });
  };
  P.cardVariables = function (el) {
    const c = L.formuleConstantes(), v = L.formuleVariables();
    const box = P.card(el, 'Variables et constantes du logiciel');
    const ligne = ([k, x]) => `<tr><td><code>${esc(k)}</code></td><td>${esc(x.lib)}</td><td class="num">${U.fmtNum(Math.round(x.v * 100) / 100)}</td></tr>`;
    box.innerHTML = `<p class="help">Ces noms s’écrivent tels quels dans une formule. Les constantes sont les réglages chiffrés (onglet Réglages) et servent dans toutes les formules. Les variables sont calculées par le logiciel à l’instant et servent dans « Mes formules ». Chaque formule du logiciel a en plus ses propres variables, listées sous elle.</p>
      <div class="fx-2c"><div><h3 class="fx-g">Variables (calculées)</h3><table class="evlist"><tbody>${Object.entries(v).map(ligne).join('')}</tbody></table></div>
      <div><h3 class="fx-g">Constantes (réglages)</h3><table class="evlist"><tbody>${Object.entries(c).map(ligne).join('')}</tbody></table></div></div>`;
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    if (P.paramTab !== 'fx' || !el.querySelector('.param-tabs')) return;
    const fx = [...el.querySelectorAll('.card')].find(c => /Formules et calculs/.test((c.querySelector('h2') || {}).textContent || ''));
    const tmp = document.createElement('div');
    P.cardMesFormules(tmp); P.cardVariables(tmp);
    const cards = [...tmp.children];
    if (fx) { fx.before(cards[0]); fx.after(cards[1]); } else cards.forEach(c => el.appendChild(c));
  };
  // Accueil : résultats des formules ajoutées
  const acc0 = P.accueil;
  if (acc0) P.accueil = function (el) {
    acc0.apply(this, arguments);
    const a = lirePerso().filter(x => x.accueil !== 'Non');
    if (!a.length || el.querySelector('.mes-fx')) return;
    const d = document.createElement('div'); d.className = 'section kpis small mes-fx';
    d.innerHTML = a.map(x => UI.kpi({ label: x.nom, value: affiche(L.formulePerso(x), x.unite) })).join('');
    const k = el.querySelector('.section.kpis');
    if (k) k.after(d); else { const h = el.querySelector('.page-head'); if (h) h.after(d); else el.prepend(d); }
  };
})(window);

// Compte PDG (Missions) : onglet « Vue d’ensemble » moderne, relié aux missions et voyages de l’agenda,
// et automatismes (mission chiffrée → ordre de mission au compte, mission → voyage relié).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '—' : U.fmtNum(v));
  const T = () => U.dn(U.iso(U.todayReal()));
  const auto = () => S.param('pdg_auto_compte', 'Oui') !== 'Non';
  const etat = r => {
    if (/annul/i.test(r.statut || '')) return 'Annulée';
    const t = T(), d = U.dn(r.depart), fi = U.dn(r.retour) ?? d;
    if (/termin/i.test(r.statut || '') || (fi !== null && fi < t)) return 'Terminée';
    if (d !== null && d <= t && fi >= t) return 'En cours';
    return 'Prévue';
  };
  const ton = e => (e === 'En cours' ? 'green' : e === 'Prévue' ? 'blue' : e === 'Annulée' ? '' : 'grey');
  const auCompte = r => !!(r.frais_id && S.get('frais_pdg', Number(r.frais_id)));
  const voyage = r => (r.lien_id ? S.get('missions_pdg', r.lien_id) : null);

  P.pdgARelier = function () {
    const M = S.all('missions_pdg').filter(r => (r.type || 'Mission') === 'Mission' && !/annul/i.test(r.statut || ''));
    const liees = new Set(S.all('missions_pdg').map(m => Number(m.frais_id)).filter(Boolean));
    return {
      sansMontant: M.filter(r => U.num(r.montant) === null),
      pasAuCompte: M.filter(r => U.num(r.montant) !== null && !auCompte(r)),
      sansVoyage: M.filter(r => !voyage(r) && etat(r) !== 'Terminée'),
      omSansMission: S.all('frais_pdg').filter(x => /ordre de mission/i.test(x.type || '') && !liees.has(x.id))
    };
  };
  P.pdgToutRelier = async function () {
    const A = P.pdgARelier();
    let n = 0;
    if (A.omSansMission.length && P.reprendreMissionsCompte) { await P.reprendreMissionsCompte(); n += A.omSansMission.length; }
    for (const r of P.pdgARelier().pasAuCompte) { if (P.missionVersCompte) { await P.missionVersCompte(S.get('missions_pdg', r.id)); n++; } }
    for (const r of P.pdgARelier().sansVoyage) { if (P.lierMissionVoyage) { await P.lierMissionVoyage(r.id, 'Voyage'); n++; } }
    UI.toast(n ? n + ' liaison(s) faite(s) entre missions, voyages et compte' : 'Tout est déjà relié', 'ok');
    App.render();
  };

  P.pdgVue = function (box, C) {
    const F = C.pdg, A = P.pdgARelier();
    const tout = S.all('missions_pdg').slice().sort((a, b) => String(a.depart || '').localeCompare(String(b.depart || '')));
    const t = T();
    const aVenir = tout.filter(r => ['Prévue', 'En cours'].includes(etat(r)) && (r.type || 'Mission') === 'Mission');
    const passees = tout.filter(r => etat(r) === 'Terminée' && (r.type || 'Mission') === 'Mission').slice(-6).reverse();
    const voy = tout.filter(r => r.type === 'Voyage' && ['Prévue', 'En cours'].includes(etat(r)));
    const nbAFaire = A.sansMontant.length + A.pasAuCompte.length + A.sansVoyage.length + A.omSansMission.length;
    // 1. À faire et automatismes
    const c1 = P.card(box, 'À faire (' + nbAFaire + ')', 'pdg-faire');
    c1.innerHTML = `<div class="pdg-auto"><label><input type="checkbox" data-auto ${auto() ? 'checked' : ''}> Une mission chiffrée passe seule au compte (ordre de mission) et reçoit son voyage</label><span class="grow"></span><button class="btn primary" data-relier ${nbAFaire ? '' : 'disabled'}>${UI.lu('link')} Tout relier maintenant</button></div>
      ${nbAFaire ? `<ul class="pv-todo">${A.sansMontant.map(r => `<li class="t-orange">Mission à chiffrer · ${esc(r.destination || r.objet || '')} (${esc(U.fmtDate(r.depart) || '')}) <button class="linkbtn" data-ouv="${r.id}">ouvrir</button></li>`).join('')}
        ${A.pasAuCompte.map(r => `<li class="t-red">Pas encore au compte · ${esc(r.destination || '')} · ${f(r.montant)} FCFA <button class="linkbtn" data-cpt="${r.id}">mettre au compte</button></li>`).join('')}
        ${A.sansVoyage.map(r => `<li class="t-orange">Mission sans voyage relié · ${esc(r.destination || '')} (${esc(U.fmtDate(r.depart) || '')}) <button class="linkbtn" data-voy="${r.id}">créer le voyage</button></li>`).join('')}
        ${A.omSansMission.length ? `<li class="t-orange">${A.omSansMission.length} ordre(s) de mission du compte absents de l’agenda <button class="linkbtn" data-rep>les reprendre</button></li>` : ''}
        ${F.attente !== null && F.attente >= 30 ? `<li class="t-red">Ligne non réglée depuis ${F.attente} jours : relancer la comptabilité</li>` : ''}</ul>` : '<p class="muted">Tout est relié et chiffré.</p>'}`;
    c1.querySelector('[data-auto]').onchange = e => S.setParams([['pdg_auto_compte', e.target.checked ? 'Oui' : 'Non', 'Compte PDG : missions chiffrées mises au compte automatiquement']]);
    c1.querySelector('[data-relier]').onclick = () => P.pdgToutRelier();
    c1.querySelectorAll('[data-ouv]').forEach(b => b.onclick = () => App.go('agenda', { table: 'missions_pdg', id: Number(b.dataset.ouv) }));
    c1.querySelectorAll('[data-cpt]').forEach(b => b.onclick = () => P.missionVersCompte(S.get('missions_pdg', Number(b.dataset.cpt))));
    c1.querySelectorAll('[data-voy]').forEach(b => b.onclick = () => P.lierMissionVoyage(Number(b.dataset.voy), 'Voyage').then(() => App.render()));
    const rp = c1.querySelector('[data-rep]'); if (rp) rp.onclick = () => P.reprendreMissionsCompte();
    // 2. Missions et voyages
    const carte = r => { const e = etat(r), v = voyage(r), j = U.dn(r.depart) === null ? null : U.dn(r.depart) - t;
      return `<div class="pdg-m t-${ton(e)}" data-mi="${r.id}"><div class="pdg-m-h"><b>${esc(r.destination || r.objet || 'Mission')}</b><span class="tag ${ton(e)}">${e}${e === 'Prévue' && j !== null && j >= 0 ? ' · J−' + j : ''}</span></div>
        <div class="pdg-m-d">${esc(U.fmtDate(r.depart) || '?')}${r.retour ? ' → ' + esc(U.fmtDate(r.retour)) : ''}${r.moyen ? ' · ' + esc(r.moyen) : ''}${r.chauffeur ? ' · ' + esc(r.chauffeur) : ''}</div>
        ${r.objet && r.destination ? `<div class="pdg-m-o">${esc(r.objet)}</div>` : ''}
        <div class="pdg-m-f"><span>${U.num(r.montant) === null ? '<span class="redtext">à chiffrer</span>' : f(r.montant) + ' FCFA'}</span><span class="${auCompte(r) ? 'ok' : 'ko'}">${auCompte(r) ? '✓ au compte' : '✗ hors compte'}</span><span class="${v ? 'ok' : 'ko'}">${v ? '✓ voyage' : '✗ sans voyage'}</span></div></div>`; };
    const c2 = P.card(box, 'Missions du PDG', 'pdg-mis');
    c2.innerHTML = `<h3 class="fx-g">En cours et à venir (${aVenir.length})</h3>${aVenir.length ? `<div class="pdg-grid">${aVenir.map(carte).join('')}</div>` : '<p class="muted">Aucune mission prévue.</p>'}
      ${voy.length ? `<h3 class="fx-g">Voyages prévus (${voy.length})</h3><div class="pdg-grid">${voy.map(carte).join('')}</div>` : ''}
      <h3 class="fx-g">Dernières missions</h3>${passees.length ? `<div class="pdg-grid">${passees.map(carte).join('')}</div>` : '<p class="muted">Aucune mission terminée.</p>'}
      <div class="toolbar"><button class="btn" data-newm>${UI.lu('plus')} Nouvelle mission</button><button class="btn" data-ag>${UI.lu('calendar-days')} Ouvrir Missions et voyages dans l’agenda</button></div>`;
    c2.querySelectorAll('[data-mi]').forEach(x => x.onclick = () => App.go('agenda', { table: 'missions_pdg', id: Number(x.dataset.mi) }));
    c2.querySelector('[data-ag]').onclick = () => { P.agTab = 'missions'; App.go('agenda'); };
    c2.querySelector('[data-newm]').onclick = () => P.pdgNouvelleMission();
    // 3. Évolution
    const c3 = P.card(box, '12 derniers mois : dû au PDG et payé', 'pdg-ch');
    c3.innerHTML = '<div class="chart-box"><canvas></canvas></div>';
    if (F.douze && UI.chart) UI.chart(c3.querySelector('canvas'), { type: 'bar', data: { labels: F.douze.map(x => U.fmtMonth(x.mois)), datasets: [{ label: 'Missions et dépenses dues', data: F.douze.map(x => x.du), backgroundColor: '#dc1d24' }, { label: 'Payé ou avancé', data: F.douze.map(x => x.paye), backgroundColor: '#666b70' }] }, options: { scales: { y: { ticks: { callback: v => U.fmtNum(v) } } } } });
  };
  P.pdgNouvelleMission = async function () {
    const v = await UI.modal('Nouvelle mission du PDG', UI.formHtml([
      { key: 'destination', label: 'Destination', required: true, value: '' },
      { key: 'objet', label: 'Objet', value: '' },
      { key: 'depart', label: 'Départ', type: 'date', value: U.iso(U.todayReal()), required: true },
      { key: 'retour', label: 'Retour', type: 'date', value: '' },
      { key: 'moyen', label: 'Moyen', type: 'select', options: ['Route', 'Avion', 'Train', 'Bateau'], value: 'Route' },
      { key: 'montant', label: 'Montant de l’ordre de mission (FCFA)', type: 'money', value: '', help: auto() ? 'Avec un montant, l’ordre de mission passe seul au compte.' : '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Ajouter', value: 'form', primary: true }]);
    if (!v) return;
    await S.insert('missions_pdg', { type: 'Mission', destination: v.destination, objet: v.objet || null, depart: v.depart, retour: v.retour || null, moyen: v.moyen || 'Route', montant: U.num(v.montant), statut: 'Prévue', ordre: S.all('missions_pdg').length + 1 });
    UI.toast('Mission ajoutée', 'ok');
  };

  // Automatisme : mission chiffrée → ordre de mission au compte
  let enAuto = false;
  const versCompte = async id => {
    if (enAuto || !auto()) return;
    const r = S.get('missions_pdg', id);
    if (!r || (r.type || 'Mission') !== 'Mission' || /annul/i.test(r.statut || '') || U.num(r.montant) === null || auCompte(r) || !P.missionVersCompte) return;
    enAuto = true;
    try { await P.missionVersCompte(r); } catch (e) { console.warn(e); } finally { enAuto = false; }
  };
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const res = await ins0.apply(this, arguments);
    if (t === 'missions_pdg') { const id = typeof res === 'object' && res ? res.id : res; setTimeout(() => versCompte(id), 50); }
    return res;
  };
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const res = await up0.apply(this, arguments);
    if (t === 'missions_pdg' && patch && 'montant' in patch) setTimeout(() => versCompte(id), 50);
    return res;
  };

  // Onglet « Vue d’ensemble » en premier
  P.pdgTab = 'vue';
  const pdg0 = P.pdg;
  P.pdg = function (el, C) {
    const vue = P.pdgTab === 'vue';
    if (vue) P.pdgTab = 'journal';
    pdg0.apply(this, arguments);
    if (vue) P.pdgTab = 'vue';
    const bar = el.querySelector('.section.tabs');
    if (bar && !bar.querySelector('[data-tab="vue"]')) {
      const b = document.createElement('button'); b.className = 'tab' + (vue ? ' on' : ''); b.dataset.tab = 'vue';
      b.innerHTML = UI.lu('layout-dashboard') + ' Vue d’ensemble';
      b.onclick = () => { P.pdgTab = 'vue'; App.render(); };
      bar.prepend(b);
      if (vue) bar.querySelectorAll('.tab').forEach(x => { if (x !== b) x.classList.remove('on'); });
    }
    if (vue) { const body = el.querySelector('.tab-body'); if (body) { body.innerHTML = ''; P.pdgVue(body, C); } }
    const h = el.querySelector('.page-head h1'); if (h && h.lastChild) h.lastChild.textContent = 'Compte PDG et missions';
  };
  // Une ligne précise du journal ouvre l’onglet Journal
  const go0 = App.go;
  App.go = function (page, hl) { if (page === 'pdg' && hl && hl.table === 'frais_pdg') P.pdgTab = 'journal'; return go0.apply(this, arguments); };
})(window);
