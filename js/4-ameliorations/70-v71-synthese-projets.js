// Synthèse de tous les projets, refaite de A à Z (11/11 16h49), sur le modèle des rapports de portefeuille
// de projets (« project portfolio status report ») : une page de pilotage pour la Direction, en A4 paysage.
// 1. En-tête : date, nombre de projets actifs, en veille, terminés, météo globale.
// 2. Chiffres clés : avancement moyen, météo (au vert, à surveiller, critiques), devis, BC reçus, facturé, encaissé, reste dû.
// 3. Décisions attendues de la Direction et principaux blocages (5 au plus).
// 4. Tableau de bord : une ligne par projet (classement choisi), météo, % par étude, étape en cours,
//    prochaine action et date, retard, montants.
// 5. Graphiques : avancement moyen par étude, chaîne devis → facturé → encaissé, projets par météo.
// 6. Échéances des 30 prochains jours. 7. Ce qui a bougé depuis le dernier point. 8. Formations. 9. Projets en veille.
// Chaque partie peut être retirée de l’impression (« Parties à imprimer » dans l’aperçu).
// Réglages : groupe « Synthèse des projets ».
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const add = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Synthèse des projets' }); };
  add('syn_paysage', 'Synthèse des projets : imprimer en A4 paysage (oui / non)', 'oui');
  add('syn_horizon', 'Synthèse des projets : échéances montrées (nombre de jours à venir)', '30');
  add('syn_veille', 'Synthèse des projets : montrer les projets en veille en fin de rapport (oui / non)', 'oui');
  add('syn_graphiques', 'Synthèse des projets : montrer les graphiques (oui / non)', 'oui');
  add('syn_titre', 'Synthèse des projets : titre du rapport', 'SYNTHÈSE DE TOUS LES PROJETS');
  const oui = k => !/^n/i.test(String(S.param(k, 'oui') || 'oui'));
  const pc = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
  const mt = v => (U.n0(v) ? U.fmtNum(Math.round(U.n0(v))) : '—');
  const fd = v => (v === null || v === undefined || v === '' ? '—' : U.fmtDate(typeof v === 'number' ? U.iso(v) : v));
  const ETU = [['PB', 'Permis de bâtir', 'etape_commune', 'pCommune'], ['AI', 'Autorisation d’implantation', 'etape_minee', 'pMinee'], ['EIES', 'EIES', 'etape_eies', 'pEies'], ['ÉVAL', 'Évaluation de site', 'etape_eval', 'pEval']];
  const TON = { green: '#3aa55b', orange: '#f0a030', red: '#dc1d24', veille: '#9aa0a6', grey: '#9aa0a6' };
  const MET = { green: 'Au vert', orange: 'À surveiller', red: 'Critique', veille: 'En veille', grey: 'Terminé' };
  const point = t => `<span class="sx-dot" style="background:${TON[t] || '#ccc'}"></span>`;
  const meme = (a, b) => U.norm(a || '') === U.norm(b || '');

  P.syntheseProjetsHtml = function (C, avecFinis) {
    C = C || App.C; const T = C.today, O = P.syOutils;
    const tous = C.projets.filter(o => o.row.nom);
    const actifs = tous.filter(o => !o.fini);
    const veille = tous.filter(o => o.veille), termines = tous.filter(o => o.fini && !o.veille);
    const liste0 = avecFinis ? tous.filter(o => !o.veille) : actifs;
    const liste = P.trierProjets ? P.trierProjets(liste0) : liste0;
    const info = new Map(liste.map(o => {
      let s = null, e = { ton: 'green', raisons: [], score: 0 };
      try { s = P.suiviProjet ? P.suiviProjet(o, T) : null; } catch (er) { }
      try { e = P.etatProjet ? P.etatProjet(o) : e; } catch (er) { }
      const devis = S.all('devis').filter(d => meme(d.projet, o.row.nom));
      const bc = (C.bc || []).find(b => meme(b.row.projet, o.row.nom));
      const etapes = ETU.filter(x => !U.isBlank(o.row[x[2]])).map(x => ({ k: x[0], nom: x[1], etape: o.row[x[2]], p: o[x[3]] }));
      const cours = etapes.filter(x => (x.p || 0) < 1).sort((a, b) => (b.p || 0) - (a.p || 0))[0] || etapes[etapes.length - 1] || null;
      const retard = s ? Math.max(0, ...s.vol.map(v => v.retard || 0), s.da !== null && s.da < T ? T - s.da : 0) : 0;
      return [o.id, { s, e, devis, bc, etapes, cours, retard,
        montDevis: U.sum(devis.map(d => U.n0(d.montant))), fact: s ? U.n0(s.mf) : 0, enc: s ? U.n0(s.encaisse) : 0, reste: s ? U.n0(s.resteDu) : 0 }];
    }));
    const I = o => info.get(o.id) || {};
    const nbT = t => liste.filter(o => I(o).e && I(o).e.ton === t).length;
    const tot = k => U.sum(liste.map(o => I(o)[k] || 0));
    const bcRecus = (C.bc || []).filter(b => liste.some(o => meme(o.row.nom, b.row.projet))).reduce((t, b) => t + U.n0(b.recus), 0);
    const moy = U.avg(liste.map(o => o.global));
    const global = nbT('red') ? 'red' : nbT('orange') > liste.length / 3 ? 'orange' : 'green';

    // Décisions attendues et blocages
    const dec = [];
    for (const o of liste) {
      const x = I(o), r = o.row;
      if (r.point_bloquant) dec.push({ p: 0, o, t: 'Débloquer : ' + r.point_bloquant });
      if (x.bc && x.bc.aVerifier) dec.push({ p: 1, o, t: 'Vérifier ' + x.bc.aVerifier + ' N° de BC' });
      if (x.s) x.s.vol.filter(v => v.retard > 0).forEach(v => dec.push({ p: 2, o, t: 'Relance officielle ' + v.v.nom + ' (retard ' + v.retard + ' j)', n: v.retard }));
      if (x.s && x.s.relPaie) dec.push({ p: 3, o, t: 'Relancer le paiement (' + x.s.relPaie + ' j après la facture)', n: x.s.relPaie });
      if (o.bcManquants) dec.push({ p: 4, o, t: 'Demander le BC : ' + o.bcManquants });
      if (o.aFacturer) dec.push({ p: 5, o, t: 'Facturer : ' + o.aFacturer });
    }
    dec.sort((a, b) => a.p - b.p || (b.n || 0) - (a.n || 0));
    const H = Math.max(1, parseInt(S.param('syn_horizon', '30'), 10) || 30);
    const ech = (C.events || []).filter(e => ['projets', 'bc', 'formations'].includes(e.page) && e.date !== null && e.date !== undefined && e.date - T <= H && (e.date >= T || /retard/i.test(e.statut || ''))).sort((a, b) => a.date - b.date).slice(0, 14);
    let bouge = [];
    try { bouge = P.bougeDepuis ? P.bougeDepuis(C).liste.filter(x => liste.some(o => o.id === x.o.id)) : []; } catch (er) { }
    const F = P.formationsCalc ? P.formationsCalc(C).filter(f => f.statut !== 'Annulée') : [];

    // Graphiques
    let graph = '';
    if (oui('syn_graphiques') && O.imageGraphique) {
      const parEtude = ETU.map(x => { const d = liste.filter(o => !U.isBlank(o.row[x[2]])); return { l: x[0], n: d.length, v: d.length ? U.avg(d.map(o => o[x[3]] || 0)) : null }; }).filter(x => x.n);
      const g1 = parEtude.length ? O.imageGraphique({ type: 'bar', data: { labels: parEtude.map(x => x.l + ' (' + x.n + ')'), datasets: [{ data: parEtude.map(x => Math.round((x.v || 0) * 100)), backgroundColor: ['#2f5597', '#d9822b', '#3aa55b', '#8a6d1d'] }] }, options: { plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + ' %', font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }, 300, 170) : '';
      const ch = [['Devis', tot('montDevis')], ['Facturé', tot('fact')], ['Encaissé', tot('enc')], ['Reste dû', tot('reste')]];
      const g2 = ch.some(x => x[1]) ? O.imageGraphique({ type: 'bar', data: { labels: ch.map(x => x[0]), datasets: [{ data: ch.map(x => Math.round(x[1] / 1000)), backgroundColor: ['#9aa0a6', '#2f5597', '#3aa55b', '#dc1d24'] }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { callback: v => U.fmtNum(v) + ' k', font: { size: 9 } } }, y: { ticks: { font: { size: 10 } } } } } }, 300, 170) : '';
      const mets = ['green', 'orange', 'red'].map(t => [MET[t], nbT(t), TON[t]]).concat([['En veille', veille.length, TON.veille], ['Terminés', termines.length, '#2f5597']]).filter(x => x[1]);
      const g3 = mets.length ? O.imageGraphique({ type: 'doughnut', data: { labels: mets.map(x => x[0] + ' (' + x[1] + ')'), datasets: [{ data: mets.map(x => x[1]), backgroundColor: mets.map(x => x[2]), borderWidth: 2, borderColor: '#fff' }] }, options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 9 } } } } } }, 300, 170) : '';
      graph = `<div class="sy-bloc sx-g"><h2>Vue graphique</h2><div class="sx-3"><div><h3>Avancement moyen par étude</h3>${g1 || '<p class="sy-vide">Aucune étude.</p>'}</div><div><h3>Devis, facturé, encaissé (milliers de FCFA)</h3>${g2 || '<p class="sy-vide">Pas encore de montants.</p>'}</div><div><h3>Projets par météo</h3>${g3}</div></div></div>`;
    }

    const ligne = (o, i) => {
      const x = I(o), r = o.row, s = x.s;
      const cell = k => { const e = x.etapes.find(z => z.k === k); return e ? `<td class="r sx-p"><b>${pc(e.p)}</b><span class="sx-bar"><i style="width:${Math.round((e.p || 0) * 100)}%"></i></span></td>` : '<td class="r sx-na">·</td>'; };
      return `<tr><td class="r">${i + 1}</td><td><b>${esc(r.nom)}</b>${s && s.client ? `<div class="sx-m">${esc(s.client)}</div>` : ''}</td>
        <td>${point(x.e.ton)}${MET[x.e.ton] || ''}</td>${ETU.map(z => cell(z[0])).join('')}<td class="r"><b>${pc(o.global)}</b></td>
        <td>${x.cours ? `<span class="sx-m">${esc(x.cours.k)}</span> ${esc(x.cours.etape)}` : '—'}${r.point_bloquant ? `<div class="sx-bl">Bloqué : ${esc(r.point_bloquant)}</div>` : ''}</td>
        <td>${esc(r.prochaine_action || '—')}${r.date_action ? `<div class="sx-m ${s && s.da !== null && s.da < T ? 'sx-r' : ''}">pour le ${fd(r.date_action)}</div>` : ''}</td>
        <td class="r ${x.retard ? 'sx-r' : ''}">${x.retard ? x.retard + ' j' : '—'}</td>
        <td class="r">${mt(x.montDevis)}</td><td class="r">${mt(x.fact)}</td><td class="r ${x.reste ? 'sx-r' : ''}">${mt(x.reste)}</td></tr>`;
    };
    const tri = (P.TRIS_LIB || {})[String(S.param('tri_projets', 'priorites'))] || ({ priorites: 'priorités d’abord', az: 'de A à Z', plus: 'du plus avancé au moins avancé', moins: 'du moins avancé au plus avancé' })[String(S.param('tri_projets', 'priorites'))] || 'priorités d’abord';

    return `<div class="sy sx">
      ${O.entete(S.param('syn_titre', 'SYNTHÈSE DE TOUS LES PROJETS'), `${actifs.length} projet(s) actif(s) · ${veille.length} en veille · ${termines.length} terminé(s) ou arrêté(s) · météo globale : ${point(global)}<b>${MET[global]}</b>`)}
      <div class="sy-ks sy-auto sx-ks">${O.carte('Projets actifs', actifs.length, 'avancement moyen ' + pc(moy), 'main')}${O.carte('Au vert', nbT('green'), '', 'green')}${O.carte('À surveiller', nbT('orange'), '', nbT('orange') ? 'orange' : '')}${O.carte('Critiques', nbT('red'), '', nbT('red') ? 'red' : '')}${O.carte('Devis', mt(tot('montDevis')), 'FCFA')}${O.carte('BC reçus', bcRecus, 'études couvertes')}${O.carte('Facturé', mt(tot('fact')), 'FCFA')}${O.carte('Encaissé', mt(tot('enc')), 'FCFA', 'green')}${O.carte('Reste dû', mt(tot('reste')), 'FCFA', tot('reste') ? 'red' : '')}</div>
      <div class="sy-bloc sx-dec"><h2>Décisions attendues et principaux blocages</h2>${dec.length ? `<ol>${dec.slice(0, 6).map(d => `<li><b>${esc(d.o.row.nom)}</b> : ${esc(d.t)}</li>`).join('')}</ol>${dec.length > 6 ? `<p class="sy-note">${dec.length - 6} autre(s) point(s) dans le tableau ci-dessous.</p>` : ''}` : '<p class="sy-vide">Aucune décision attendue : tous les projets avancent.</p>'}</div>
      <div class="sy-bloc"><h2>Tableau de bord des projets (${liste.length}, ${esc(tri)})</h2>
        <table class="sy-tb sx-tb"><thead><tr><th>N°</th><th>Projet</th><th>Météo</th>${ETU.map(z => `<th title="${esc(z[1])}">${z[0]}</th>`).join('')}<th>Global</th><th>Étape en cours</th><th>Prochaine action</th><th>Retard</th><th>Devis</th><th>Facturé</th><th>Reste dû</th></tr></thead>
        <tbody>${liste.map(ligne).join('') || '<tr><td colspan="14">Aucun projet actif.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="7" class="r">Total</td><td class="r"><b>${pc(moy)}</b></td><td colspan="3"></td><td class="r">${mt(tot('montDevis'))}</td><td class="r">${mt(tot('fact'))}</td><td class="r">${mt(tot('reste'))}</td></tr></tfoot></table>
        <p class="sy-note">PB = permis de bâtir · AI = autorisation d’implantation · EIES = étude d’impact · ÉVAL = évaluation de site · · = étude non prévue · montants en FCFA · météo : critique = bloqué ou retard important, à surveiller = délai, BC, facture, paiement ou action à reprendre.</p></div>
      ${graph}
      <div class="fs-2 sx-2">
        <div class="sy-bloc"><h2>Échéances des ${H} prochains jours</h2>${ech.length ? `<table class="sy-tb sx-tb2"><tbody>${ech.map(e => `<tr><td class="${e.date < T ? 'sx-r' : ''}">${fd(e.date)}</td><td>${esc(e.quoi)}</td></tr>`).join('')}</tbody></table>` : '<p class="sy-vide">Aucune échéance.</p>'}</div>
        <div class="sy-bloc"><h2>Ce qui a bougé depuis le dernier point</h2>${bouge.length ? `<ul>${bouge.slice(0, 10).map(b => `<li><b>${esc(b.o.row.nom)}</b> : ${b.ch.slice(0, 2).map(esc).join(' · ')}</li>`).join('')}</ul>` : '<p class="sy-vide">Rien de nouveau depuis le dernier point archivé.</p>'}</div>
      </div>
      ${F.length ? `<div class="sy-bloc"><h2>Formations (${F.length})</h2><table class="sy-tb sx-tb2"><thead><tr><th>Formation</th><th>Client</th><th>Statut</th><th>Étape en cours</th><th>Théorie</th><th>Pratique</th><th>Avancement</th><th>Montant</th></tr></thead><tbody>${F.map(f => `<tr><td><b>${esc(f.row.intitule || '')}</b></td><td>${esc(f.row.client || '')}</td><td class="${f.retard.length ? 'sx-r' : ''}">${esc(f.statut)}</td><td>${f.cur ? esc(f.cur.nom) + (f.cur.ech !== null ? ' (' + fd(f.cur.ech) + ')' : '') : 'Toutes faites'}</td><td>${f.row.theorie_jours ? f.row.theorie_jours + ' j · ' + fd(f.row.theorie_debut) : '—'}</td><td>${f.row.pratique_jours ? f.row.pratique_jours + ' j · ' + fd(f.row.pratique_debut) : '—'}</td><td class="r">${pc(f.pct)}</td><td class="r">${mt(f.row.montant)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${veille.length && oui('syn_veille') ? `<div class="sy-bloc sx-veille"><h2>Projets en veille (${veille.length}, hors calculs)</h2><p>${veille.map(o => esc(o.row.nom) + (o.global ? ' (' + pc(o.global) + ')' : '')).join(' · ')}</p></div>` : ''}
      ${O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction'))}
    </div>`;
  };
  P.syntheseProjets = function () {
    UI.printDoc('Synthèse de tous les projets', P.syntheseProjetsHtml(App.C, P.voirFinis), true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print', 'sx-print'); z.dataset.multi = '1'; }
    if (oui('syn_paysage')) { if (z) z.style.width = '1050px'; const st = document.getElementById('printpage'); if (st) st.textContent = '@page { size: A4 landscape; margin: 9mm 9mm; } @media print { html { zoom: 1 !important; } } #printzone { width: 1050px !important; } #printzone .pbody { zoom: 1; }'; }
  };
})(window);

// Véhicules (11/11 16h58) : le nom de chaque véhicule est précédé de son numéro d’immatriculation, partout
// (Parc automobile, listes de choix, Entretien, Carburant, Personnel, Urgences, impressions) : « CE 420 OL · Prado du PDG (Douala) ».
// Le nom est mis à jour dans la fiche du véhicule et dans toutes les lignes qui le citent. Si l’immatriculation change,
// le nom suit. Réglages : « veh_immat_devant » (oui / non : non remet les noms sans immatriculation) et « veh_separateur ».
(function (G) {
  const App = G.App, S = G.S, U = G.U, L = G.L;
  const add = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Parc automobile' }); };
  add('veh_immat_devant', 'Véhicules : mettre le numéro d’immatriculation devant le nom partout (oui / non)', 'oui');
  add('veh_separateur', 'Véhicules : signe entre l’immatriculation et le nom', ' · ');
  const on = () => !/^n/i.test(String(S.param('veh_immat_devant', 'oui') || 'oui'));
  const sep = () => { const v = S.param('veh_separateur', ' · '); return U.isBlank(v) ? ' · ' : (/^\s/.test(v) ? v : ' ' + String(v).trim() + ' '); };
  const RE = /\b([A-Z]{2})\s*-?\s*(\d{3,4})\s*-?\s*([A-Z]{1,3})\b/i;
  const plaque = immat => {
    const s = String(immat || '').trim(); if (!s) return '';
    const m = RE.exec(s); if (m) return (m[1] + ' ' + m[2] + ' ' + m[3]).toUpperCase();
    return s.length <= 12 ? s.toUpperCase() : '';
  };
  const base = nom => { let n = String(nom || '').trim(); const m = new RegExp('^' + RE.source + '\\s*[·•\\-–—:|/]\\s*', 'i').exec(n); if (m) n = n.slice(m[0].length).trim(); return n; };
  const nomVoulu = (nom, immat) => { const b = base(nom); const p = plaque(immat); return on() && p && b ? p + sep() + b : (b || String(nom || '')); };
  G.Pages.vehNom = nomVoulu; G.Pages.vehPlaque = plaque;
  const upd0 = S.update.bind(S);
  // Toutes les lignes qui citent l’ancien nom (valeur exacte) prennent le nouveau
  const cascade = async (ancien, nouveau) => {
    if (!ancien || ancien === nouveau) return 0;
    let n = 0;
    for (const t of Object.keys(S.tables || {})) {
      if (t === 'vehicules' || t === 'parametres' || t === 'journal_modifs') continue;
      for (const r of S.all(t)) {
        const patch = {};
        for (const [k, v] of Object.entries(r)) {
          if (k === 'id' || typeof v !== 'string') continue;
          if (v.trim() === ancien) { patch[k] = nouveau; continue; }
          // listes « A ; B ; C » (véhicules d’un chauffeur, par exemple)
          if (/[;\n]/.test(v)) { const parts = v.split(/(\s*[;\n]\s*)/); let ch = false; for (let i = 0; i < parts.length; i += 2) if (parts[i].trim() === ancien) { parts[i] = nouveau; ch = true; } if (ch) patch[k] = parts.join(''); }
        }
        if (Object.keys(patch).length) { await upd0(t, r.id, patch); n++; }
      }
    }
    return n;
  };
  const renommer = async (v, voulu) => { const ancien = v.nom; await upd0('vehicules', v.id, { nom: voulu }); await cascade(ancien, voulu); if (ancien && base(ancien) !== ancien) await cascade(base(ancien), voulu); };
  // Mise en accord au démarrage (et quand le réglage change)
  let encours = false;
  G.Pages.vehMettreEnAccord = async function () {
    if (encours) return 0; encours = true; let n = 0;
    try {
      for (const v of S.all('vehicules')) {
        if (U.isBlank(v.nom)) continue;
        const voulu = nomVoulu(v.nom, v.immatriculation);
        if (voulu !== v.nom) { await renommer(v, voulu); n++; }
      }
      // lignes qui citent encore le nom sans immatriculation (saisies avant)
      if (on()) for (const v of S.all('vehicules')) { const b = base(v.nom); if (b && b !== v.nom) await cascade(b, v.nom); }
      if (n && App.C) App.C = L.compute();
    } catch (e) { console.warn('véhicules', e); } finally { encours = false; }
    return n;
  };
  const ed0 = App.ensureDefaults;
  App.ensureDefaults = async function () { const r = ed0 ? await ed0.apply(this, arguments) : undefined; await G.Pages.vehMettreEnAccord(); return r; };
  S.update = async function (t, id, patch) {
    if (t === 'vehicules' && patch && ('nom' in patch || 'immatriculation' in patch)) {
      const av = Object.assign({}, S.get('vehicules', id) || {});
      const nv = Object.assign({}, av, patch);
      const voulu = nomVoulu(nv.nom, nv.immatriculation);
      const r = await upd0(t, id, Object.assign({}, patch, { nom: voulu }));
      if (av.nom && av.nom !== voulu) await cascade(av.nom, voulu);
      return r;
    }
    return upd0.apply(S, arguments);
  };
  const ins0 = S.insert.bind(S);
  S.insert = async function (t, row) {
    if (t === 'vehicules' && row && !U.isBlank(row.nom)) row = Object.assign({}, row, { nom: nomVoulu(row.nom, row.immatriculation) });
    return ins0(t, row);
  };
  const sp0 = S.setParam && S.setParam.bind(S);
  if (sp0) S.setParam = async function (cle) { const r = await sp0.apply(S, arguments); if (cle === 'veh_immat_devant' || cle === 'veh_separateur') await G.Pages.vehMettreEnAccord(); return r; };
})(window);

// Suivi des projets et Bons de commande simplifiés (11/11 17h10 : « très compliqué, garder seulement l’essentiel ;
// tout doit être lié et modifiable »). Affichage simple par défaut :
// - Études et projets : 4 cartes (projets suivis, bloqués, sans BC, obtenus à facturer) + En veille s’il y en a ;
//   tableau du jeudi réduit à l’essentiel (projet, météo, étape et point de chaque étude, point bloquant, prochaine
//   action et date, BC manquants, avancement, situation) ; vue d’ensemble sans les indicateurs détaillés.
// - Bons de commande : par prestation, BC reçu, N° et facturé ; total des BC reçus et reste à facturer.
// Rien n’est supprimé : le bouton « Colonnes » remet n’importe quelle colonne, la fiche et le « Dossier » de chaque
// ligne gardent tout, et le bouton « Affichage complet » (ou le réglage « affichage_projets_bc ») remet tout.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'affichage_projets_bc')) L.PARAMS.push({ cle: 'affichage_projets_bc', libelle: 'Études et projets, Bons de commande : affichage simple (l’essentiel) ou complet (toutes les colonnes et cartes) : simple / complet', def: 'simple', type: 'text', groupe: 'Suivi des projets' });
  const simple = () => !/^c/i.test(String(S.param('affichage_projets_bc', 'simple') || 'simple'));
  const GARDE = {
    // le point de chaque étude s’affiche quand une seule étude est choisie (boutons « Études » au-dessus du tableau)
    projets: k => /^(nom|meteo|statut_projet|global|etape_(commune|minee|eies|eval)|point_bloquant|prochaine_action|date_action|xp_\d+)$/.test(k) || (/^point_(commune|minee|eies|eval)$/.test(k) && (P.etudesSel ? P.etudesSel().length <= 1 : false)),
    bc: k => /^(projet|situation|(eies|pb|eval|ai)_(bc|num)|facture|reste)$/.test(k),
    bc_prestations: k => !/^(obs|note)$/.test(k)
  };
  const cfgCols = {};
  const g0 = UI.grid;
  UI.grid = function (container, cfg) { if (cfg && GARDE[cfg.id]) cfgCols[cfg.id] = (cfg.columns || []).map(c => c.key); return g0.apply(this, arguments); };
  const h0 = UI.hiddenCols;
  UI.hiddenCols = function (id) {
    if (GARDE[id] && simple()) {
      const brut = S.param('colonnes:' + id, null);
      if (brut === null || brut === undefined || brut === '') return (cfgCols[id] || []).filter(k => !GARDE[id](k));
    }
    return h0 ? h0.apply(this, arguments) : [];
  };
  const bascule = (ou) => {
    if (!ou || ou.querySelector('.aff-sw')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'et aff-sw' + (simple() ? '' : ' on');
    b.innerHTML = UI.lu(simple() ? 'eye' : 'eye-off') + (simple() ? ' Affichage complet' : ' Affichage simple');
    b.title = simple() ? 'Voir toutes les colonnes, cartes et indicateurs' : 'Revenir à l’essentiel';
    b.onclick = async () => { await S.setParam('affichage_projets_bc', simple() ? 'complet' : 'simple'); App.render(); };
    ou.appendChild(b);
  };
  // Boutons du haut : l’essentiel reste visible, le reste passe dans « Plus »
  const plus = (el, garder) => {
    const hb = el.querySelector('.page-head .head-btns'); if (!hb) return;
    const aRanger = [...hb.children].filter(b => b.tagName === 'BUTTON' && !b.classList.contains('icon-only') && !b.classList.contains('ph-pin') && b.textContent.trim() && !garder.test(b.textContent.trim()));
    if (!aRanger.length) return;
    let w = hb.querySelector(':scope > .hb-plus');
    if (!w) {
      w = document.createElement('div'); w.className = 'hb-plus';
      w.innerHTML = `<button type="button" class="btn hb-plus-b" aria-haspopup="true" aria-expanded="false">${UI.lu('ellipsis') || '⋯'} Plus</button><div class="hb-menu" hidden></div>`;
      const m = w.querySelector('.hb-menu'), t = w.querySelector('.hb-plus-b');
      t.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); };
      const ico = hb.querySelector(':scope > .icon-only'); hb.insertBefore(w, ico || null);
    }
    const m = w.querySelector('.hb-menu');
    for (const b of aRanger) { b.classList.add('hb-item'); b.classList.remove('primary'); b.addEventListener('click', () => { m.hidden = true; }); m.appendChild(b); }
  };
  const KP = /^(projets suivis|bloqu|sans bc|obtenus à facturer|en veille)/i;
  const pp0 = P.projets;
  P.projets = function (el) {
    const out = pp0.apply(this, arguments);
    try {
      el.classList.toggle('aff-simple', simple());
      if (simple()) {
        el.querySelectorAll('.kpis .kpi').forEach(k => { const l = ((k.querySelector('.kpi-l') || k).textContent || '').trim(); const v = parseInt(((k.querySelector('.kpi-v') || {}).textContent || '').replace(/\D/g, ''), 10); k.style.display = KP.test(l) && !(/en veille/i.test(l) && !v) ? '' : 'none'; });
        el.querySelectorAll('.card').forEach(c => { const h = ((c.querySelector('h2') || {}).textContent || '').trim(); if (/Où en sont les études|Indicateurs du suivi/i.test(h)) c.style.display = 'none'; });
      }
      bascule(el.querySelector('.section.etudes'));
      if (simple()) plus(el, /^(archiver le point|synthèse d’avancement|plus)/i);
    } catch (e) { console.warn('affichage', e); }
    return out;
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page === 'projets' && simple()) document.querySelectorAll('#main .card').forEach(c => { const h = ((c.querySelector('h2') || {}).textContent || '').trim(); if (/Où en sont les études|Indicateurs du suivi/i.test(h)) c.style.display = 'none'; });
      if (App.page === 'projets') bascule(document.querySelector('#main .pv-tool'));
    } catch (e) { }
    return out;
  };
  const bc0 = P.bc;
  P.bc = function (el) {
    const out = bc0.apply(this, arguments);
    try {
      if (simple()) {
        const c = el.querySelector('#bc-synthese'); if (c) c.style.display = 'none';
        plus(el, /^(synthèse|nouveau projet|vérifier les bc|plus)/i);
        // le tableau des bons de commande d’abord, les prestations ajoutées en dessous
        const pa = el.querySelector(':scope > .section.bc-autres'); const secs = [...el.querySelectorAll(':scope > .section')]; const der = secs[secs.length - 1];
        if (pa && der && der !== pa) der.after(pa);
      }
      el.classList.toggle('aff-simple', simple()); bascule(el.querySelector('.section.etudes.bc-org') || el.querySelector('.section.tabs')); } catch (e) { }
    return out;
  };
})(window);
