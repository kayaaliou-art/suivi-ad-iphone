// Version 31 (02/11/2026) : page « Achats » selon la procédure des achats DC (v03 du 29/11/2024).
// Besoins des unités et état global, circuit des bons de commande, réception reliée au stock,
// fiches de stock aux modèles DC et inventaire mensuel, matériel durable codifié, fournisseurs
// (évaluation tous les 6 mois), contrôle de fin de mois et rapport mensuel des achats pour le PDG.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const auj = () => U.iso(U.todayReal());
  const T0 = () => U.dn(auj());
  const ym = d => String(d || '').slice(0, 7);
  const n = s => U.norm ? U.norm(String(s || '')).trim() : String(s || '').toLowerCase().trim();
  const FO = (id, v, d) => (L.formuleOu ? L.formuleOu(id, v, d) : d);
  const O = () => P.syOutils || { entete: t => '<h2>' + esc(t) + '</h2>', carte: (a, b) => `<div>${a} ${b}</div>`, signatures: () => '' };
  const moisLong = m => { const [y, k] = String(m).split('-').map(Number); return (U.MOIS_LONG[k - 1] || '') + ' ' + y; };
  const moisPrec = m => { const [y, k] = m.split('-').map(Number); return k === 1 ? (y - 1) + '-12' : y + '-' + String(k - 1).padStart(2, '0'); };
  const sansEntete = multi => { const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); if (multi) z.dataset.multi = '1'; } };
  const parseJ = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

  // Icônes manquantes
  const ICO = {
    'shopping-cart': '<circle cx="8" cy="21" r="1" /> <circle cx="19" cy="21" r="1" /> <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /> <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />',
    lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /> <path d="M9 18h6" /> <path d="M10 22h4" />'
  };
  if (G.LUCIDE) for (const k in ICO) if (!G.LUCIDE[k]) G.LUCIDE[k] = ICO[k];

  // ================= RÉGLAGES, FORMULES, DROITS =================
  const STATUTS_BESOIN = ['Exprimé', 'Validé', 'Commandé', 'Reçu', 'Refusé'];
  const URGENCES = ['Normale', 'Urgente', 'Exceptionnelle'];
  const CATS_DURABLE = [['Mobilier', 'MOB'], ['Climatisation', 'CLI'], ['Électroménager', 'ELM'], ['Matériel informatique', 'INF'], ['Téléphonie', 'TEL'], ['Matériel de bureau', 'BUR'], ['Groupe électrogène', 'GEL'], ['Outillage', 'OUT'], ['Autre', 'DIV']];
  const ETATS_DURABLE = ['Bon', 'Moyen', 'Mauvais', 'À réparer', 'En stock', 'Réformé'];
  const POINTS_CONTROLE = [
    ['delais', 'Les délais de traitement des besoins et des BC sont respectés'],
    ['fractionnement', 'Pas de fractionnement d’achats pour passer sous un seuil'],
    ['contrats', 'Les contrats et conventions en cours sont respectés'],
    ['surpaiement', 'Pas de paiement au-delà du montant du BC ou du contrat'],
    ['vises', 'Tous les BC du mois sont visés par le PDG'],
    ['conflits', 'Pas de conflit d’intérêts avec les fournisseurs retenus'],
    ['effectivite', 'Chaque prestation payée a bien été livrée ou réalisée'],
    ['agrees', 'Les fournisseurs utilisés sont agréés (évalués)']
  ];
  if (L.PARAMS) {
    const add = p => { if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
    add({ cle: 'achats_eval_jours', libelle: 'Achats : évaluer chaque fournisseur tous les (jours)', def: 182, type: 'number', aide: 'Procédure des achats : tous les 6 mois avec le DFC' });
    add({ cle: 'achats_budget_mois', libelle: 'Achats : budget mensuel (FCFA, 0 = non suivi)', def: 0, type: 'money' });
    add({ cle: 'achats_seuil_fractionnement', libelle: 'Achats : seuil pour repérer un fractionnement (FCFA)', def: 1000000, type: 'money' });
    add({ cle: 'achats_delai_livraison', libelle: 'Achats : relancer un BC non livré après (jours)', def: 30, type: 'number' });
  }
  const NOUV = [
    { id: 'achats_a_acheter', groupe: 'Achats (procédure)', nom: 'Quantité à acheter pour un besoin', def: 'max(0; besoin - stock)', vars: { besoin: 'quantité demandée par les unités', stock: 'stock disponible' }, exemple: { besoin: 12, stock: 5 } },
    { id: 'fournisseur_note', groupe: 'Achats (procédure)', nom: 'Note globale d’un fournisseur (sur 5)', def: '(qualite + delais + prix + conformite + service) / 5', vars: { qualite: 'qualité (1 à 5)', delais: 'respect des délais', prix: 'prix', conformite: 'conformité au BC', service: 'service et suivi' }, exemple: { qualite: 4, delais: 3, prix: 4, conformite: 5, service: 4 } },
    { id: 'inventaire_ecart', groupe: 'Achats (procédure)', nom: 'Écart d’inventaire', def: 'physique - theorique', vars: { physique: 'quantité comptée', theorique: 'stock du logiciel' }, exemple: { physique: 8, theorique: 10 } }
  ];
  for (const d of NOUV) if (L.FORMULES && !L.FORMULES.some(x => x.id === d.id)) L.FORMULES.push(d);
  if (P.SAISIES) for (const t of ['achats_besoins', 'achats_receptions', 'achats_evaluations', 'achats_inventaires', 'achats_controles']) if (!P.SAISIES.includes(t)) P.SAISIES.push(t);

  // ================= OUTILS DE CALCUL =================
  const estBC = r => /commande|^bc\b/i.test(r.type || '') || /^\d{3}\d{8}$/.test(String(r.numero || '').trim());
  const lignesBC = r => (parseJ(r.lignes) || []).filter(l => l && (l.lib || l.qte || l.pu || l.montant));
  const mtLigne = l => { const m = U.num(l.montant); const q = U.num(l.qte), p = U.num(l.pu); if (q !== null && p !== null) return FO('bc_montant_ligne', { qte: q, pu: p }, Math.round(q * p)); return m || 0; };
  P.achatsMontantBC = r => { const L1 = lignesBC(r); return L1.length ? U.sum(L1.map(mtLigne)) : U.n0(r.montant); };
  P.achatsBCs = () => S.all('prestataire_docs').filter(estBC);
  const stockDe = des => { const C = App.C; const a = C && C.stock && (C.stock.articles || C.stock.rows || []); const list = Array.isArray(a) ? a : []; const o = list.find(x => x.row && n(x.row.designation) === n(des)); return o || null; };
  const artStock = des => S.all('stock_articles').find(a => n(a.designation) === n(des)) || null;
  // Étape du circuit d’un BC
  P.achatsEtape = r => {
    if (r.circuit_facture_transmise) return ['Facture transmise', 'ok', 6];
    if (r.circuit_facture_recue) return ['Facture reçue, à transmettre', 'warn', 5];
    if (r.circuit_livre) return [r.circuit_livraison === 'Partielle' ? 'Livré en partie' : 'Livré, attendre la facture', r.circuit_livraison === 'Partielle' ? 'warn' : 'info', 4];
    if (r.circuit_envoye) return ['Envoyé, livraison attendue', 'info', 3];
    if (r.circuit_valide_pdg) return ['Validé PDG, à envoyer', 'warn', 2];
    return ['À faire valider par le PDG', 'grey', 1];
  };
  // Tout le calcul de la page
  P.achatsCalc = function () {
    const T = T0(), mc = auj().slice(0, 7);
    const B = S.all('achats_besoins');
    const bcs = P.achatsBCs().map(r => ({ row: r, id: r.id, montant: P.achatsMontantBC(r), etape: P.achatsEtape(r) }));
    const recs = S.all('achats_receptions');
    const evals = S.all('achats_evaluations');
    const jEval = S.paramNum('achats_eval_jours', 182) || 182;
    // Fournisseurs : BC, montants, dernière évaluation
    const noms = [...new Set(S.all('prestataires').map(p => p.nom).filter(Boolean))];
    const fourn = noms.map(nom => {
      const mes = bcs.filter(b => n(b.row.prestataire) === n(nom));
      const ev = evals.filter(e => n(e.prestataire) === n(nom)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const der = ev[0] || null;
      const note = der ? FO('fournisseur_note', { qualite: U.n0(der.qualite), delais: U.n0(der.delais), prix: U.n0(der.prix), conformite: U.n0(der.conformite), service: U.n0(der.service) }, (U.n0(der.qualite) + U.n0(der.delais) + U.n0(der.prix) + U.n0(der.conformite) + U.n0(der.service)) / 5) : null;
      const actif = mes.some(b => U.dn(b.row.date_doc) !== null && T - U.dn(b.row.date_doc) <= 366);
      const prochaine = der && U.dn(der.date) !== null ? U.dn(der.date) + jEval : null;
      const aEvaluer = actif && (prochaine === null || prochaine <= T);
      const contrats = S.all('contrats').filter(c => n(c.prestataire) === n(nom)).length;
      return { nom, nbBC: mes.length, montant: U.sum(mes.map(b => b.montant)), montantAn: U.sum(mes.filter(b => String(b.row.date_doc || '').startsWith(mc.slice(0, 4))).map(b => b.montant)), der, note, actif, prochaine, aEvaluer, contrats, nbEval: ev.length };
    });
    // Délais
    const delais = [];
    for (const b of B) { if (!b.bc_numero) continue; const bc = bcs.find(x => String(x.row.numero || '').trim() === String(b.bc_numero).trim()); if (bc && U.dn(b.date) !== null && U.dn(bc.row.date_doc) !== null) delais.push(U.dn(bc.row.date_doc) - U.dn(b.date)); }
    const delaisLiv = bcs.filter(b => b.row.circuit_livre && b.row.date_doc).map(b => U.dn(b.row.circuit_livre) - U.dn(b.row.date_doc)).filter(x => isFinite(x) && x >= 0);
    // Fractionnement : même fournisseur, plusieurs BC du mois sous le seuil dont la somme le dépasse
    const seuil = S.paramNum('achats_seuil_fractionnement', 1000000) || 0;
    const fraction = [];
    if (seuil) {
      const parFM = {};
      for (const b of bcs) { const k = n(b.row.prestataire) + '|' + ym(b.row.date_doc); (parFM[k] = parFM[k] || []).push(b); }
      for (const k in parFM) { const L1 = parFM[k].filter(b => b.montant < seuil); if (L1.length >= 2 && U.sum(L1.map(b => b.montant)) >= seuil) fraction.push({ prestataire: L1[0].row.prestataire, mois: ym(L1[0].row.date_doc), nb: L1.length, total: U.sum(L1.map(b => b.montant)) }); }
    }
    const delaiLiv = S.paramNum('achats_delai_livraison', 30) || 30;
    return {
      T, mc, B, bcs, recs, evals, fourn, fraction, seuil,
      besoinsAValider: B.filter(b => b.statut === 'Exprimé' || !b.statut),
      besoinsACommander: B.filter(b => b.statut === 'Validé'),
      bcAValider: bcs.filter(b => b.etape[2] === 1 && b.row.statut !== 'Annulé'),
      bcAEnvoyer: bcs.filter(b => b.etape[2] === 2),
      bcEnRetard: bcs.filter(b => b.etape[2] === 3 && U.dn(b.row.circuit_envoye) !== null && T - U.dn(b.row.circuit_envoye) > delaiLiv),
      factATransmettre: bcs.filter(b => b.etape[2] === 5),
      aEvaluer: fourn.filter(x => x.aEvaluer),
      delaiMoyen: delais.length ? U.sum(delais) / delais.length : null,
      delaiLivMoyen: delaisLiv.length ? U.sum(delaisLiv) / delaisLiv.length : null
    };
  };

  // ================= ÉTAT GLOBAL DES BESOINS =================
  P.achatsEtatGlobal = function (mois) {
    const B = S.all('achats_besoins').filter(b => (!mois || ym(b.date) === mois) && b.statut !== 'Refusé');
    const par = {};
    for (const b of B) {
      const k = n(b.article); if (!k) continue;
      const x = par[k] = par[k] || { article: b.article, unites: new Set(), qte: 0, lignes: [] };
      x.qte += U.n0(b.quantite); if (b.unite) x.unites.add(b.unite); x.lignes.push(b);
    }
    return Object.values(par).map(x => {
      const st = stockDe(x.article), a = artStock(x.article);
      const dispo = st && st.actuel !== undefined ? Math.max(0, st.actuel) : null;
      const acheter = Math.max(0, Math.round(FO('achats_a_acheter', { besoin: x.qte, stock: dispo || 0 }, Math.max(0, x.qte - (dispo || 0)))));
      const prix = a ? U.num(a.prix) : null;
      return { article: x.article, unites: [...x.unites].join(', '), qte: x.qte, dispo, acheter, prix, montant: prix !== null ? acheter * prix : null, lignes: x.lignes };
    }).sort((p, q) => String(p.article).localeCompare(String(q.article), 'fr'));
  };
  P.achatsEtatGlobalHtml = function (mois) {
    const E = P.achatsEtatGlobal(mois), o = O();
    const tot = U.sum(E.map(x => x.montant || 0));
    return `<div class="sy">${o.entete('ÉTAT GLOBAL DES BESOINS', 'Unités et agences · ' + (mois ? moisLong(mois) : 'toutes périodes') + ' · procédure des achats, article 7')}
      <div class="sy-ks">${o.carte('Articles demandés', E.length, 'lignes regroupées')}${o.carte('Couverts par le stock', E.filter(x => x.acheter === 0).length, 'rien à acheter')}${o.carte('À acheter', E.filter(x => x.acheter > 0).length, 'articles')}${o.carte('Montant estimé', f(tot), 'FCFA (prix du stock)', 'main')}</div>
      <table class="sy-tb"><thead><tr><th>N°</th><th>Désignation</th><th>Unités demandeuses</th><th>Qté demandée</th><th>Stock disponible</th><th>À acheter</th><th>Prix unitaire</th><th>Montant estimé</th></tr></thead><tbody>
      ${E.map((x, i) => `<tr><td class="r">${i + 1}</td><td>${esc(x.article)}</td><td>${esc(x.unites)}</td><td class="r">${f(x.qte)}</td><td class="r">${x.dispo === null ? '<i>hors stock</i>' : f(x.dispo)}</td><td class="r"><b>${f(x.acheter)}</b></td><td class="r">${f(x.prix)}</td><td class="r">${f(x.montant)}</td></tr>`).join('') || '<tr><td colspan="8">Aucun besoin pour cette période.</td></tr>'}
      <tr class="tot"><td></td><td colspan="6"><b>Total estimé</b></td><td class="r"><b>${f(tot)}</b></td></tr></tbody></table>
      <p class="sy-note">Document à viser par l’Attaché de Direction, puis à transmettre au Responsable du budget et au DFC. L’original est gardé par l’AD (articles 7 et 10).</p>
      ${o.signatures('L’Attaché de Direction', 'Le Responsable du budget / Le DFC')}</div>`;
  };
  P.achatsEtatGlobalImprimer = function (mois) { UI.printDoc('État global des besoins · ' + (mois ? moisLong(mois) : ''), P.achatsEtatGlobalHtml(mois), true); sansEntete(true); };

  // Besoins proposés par le logiciel (stock, encres, EPI)
  P.achatsPropositions = function () {
    const ouverts = new Set(S.all('achats_besoins').filter(b => !['Reçu', 'Refusé'].includes(b.statut)).map(b => n(b.article)));
    const out = [];
    const C = App.C || {};
    const arts = (C.stock && (C.stock.articles || C.stock.rows)) || [];
    for (const o of (Array.isArray(arts) ? arts : [])) if (o.row && o.qte && o.statut !== 'DÉFAILLANT' && !ouverts.has(n(o.row.designation))) out.push({ article: o.row.designation, quantite: o.qte, justification: 'Stock ' + o.statut.toLowerCase() + ' (' + f(o.actuel) + ' en stock)', source: 'Stock' });
    if (P.encresCalc) for (const c of P.encresCalc().aCommander) { const a = (c.row.designation || c.ref); if (c.aCommander && !ouverts.has(n(a))) out.push({ article: a, quantite: c.aCommander, justification: 'Encre ' + c.statut.toLowerCase() + ' (' + f(c.stock) + ' en stock)', source: 'Encres' }); }
    if (P.epiStock) for (const r of P.epiStock().aCommander) { const a = r.row.equipement + (r.row.taille ? ' (' + r.row.taille + ')' : ''); if (r.aCommander && !ouverts.has(n(a))) out.push({ article: a, quantite: r.aCommander, justification: 'EPI ' + r.statut.toLowerCase() + ' (' + f(r.stock) + ' en stock)', source: 'EPI' }); }
    return out;
  };
  P.achatsAjouterPropositions = async function () {
    const L1 = P.achatsPropositions();
    if (!L1.length) { UI.toast('Rien à proposer : le stock, les encres et les EPI sont au-dessus des seuils', 'ok'); return; }
    const v = await UI.modal('Besoins proposés par le logiciel', `<p class="help">Ces articles sont sous leur seuil. Coche ceux à ajouter comme besoins des Moyens généraux.</p>
      <table class="evlist"><thead><tr><th><input type="checkbox" data-all checked></th><th>Article</th><th class="num">Qté</th><th>Pourquoi</th><th>Source</th></tr></thead><tbody>${L1.map((x, i) => `<tr><td><input type="checkbox" data-i="${i}" checked></td><td><b>${esc(x.article)}</b></td><td class="num"><input class="mini-in" data-q="${i}" value="${x.quantite}" size="4"></td><td>${esc(x.justification)}</td><td>${UI.chip(x.source)}</td></tr>`).join('')}</tbody></table>`,
      [{ label: 'Annuler', value: null }, { label: 'Ajouter les besoins cochés', value: 'ok', primary: true }], { wide: true, onOpen: ov => { const a = ov.querySelector('[data-all]'); a.onchange = () => ov.querySelectorAll('[data-i]').forEach(c => { c.checked = a.checked; }); ov._lire = () => [...ov.querySelectorAll('[data-i]')].filter(c => c.checked).map(c => { const i = Number(c.dataset.i); return Object.assign({}, L1[i], { quantite: U.num(ov.querySelector(`[data-q="${i}"]`).value) || L1[i].quantite }); }); } });
    if (v !== 'ok') return;
    const ov = document.querySelector('.modal-ov'); void ov;
    const choisis = P._achatsChoix || L1;
    P._achatsChoix = null;
    const rows = choisis.map((x, i) => ({ date: auj(), unite: 'Moyens généraux', demandeur: 'Attaché(e) de Direction', article: x.article, quantite: x.quantite, justification: x.justification, urgence: /rupture/i.test(x.justification) ? 'Urgente' : 'Normale', statut: 'Exprimé', source: x.source, ordre: S.all('achats_besoins').length + i + 1 }));
    await S.batchInsert('achats_besoins', rows);
    UI.toast(rows.length + ' besoin(s) ajouté(s)', 'ok'); P.achTab = 'besoins'; App.render();
  };
  // Retient le choix au moment du clic (la fenêtre se ferme avant la suite)
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.modal-ov .btn.primary'); if (!b) return; const ov = b.closest('.modal-ov'); if (ov && ov._lire) P._achatsChoix = ov._lire(); }, true);

  // Bon de commande préparé à partir des besoins validés (prix du stock), puis besoins reliés
  P.achatsFaireBC = async function () {
    const L1 = S.all('achats_besoins').filter(b => b.statut === 'Validé');
    if (!L1.length) { UI.toast('Aucun besoin validé à commander', 'err'); return; }
    if (!P.creerBC) return;
    const par = {}; L1.forEach(b => { const k = n(b.article); (par[k] = par[k] || { lib: b.article, qte: 0, ids: [] }); par[k].qte += U.n0(b.quantite); par[k].ids.push(b.id); });
    const lignes = Object.values(par).map(x => { const a = artStock(x.lib); return { lib: x.lib, cond: '', qte: x.qte, pu: a && U.num(a.prix) !== null ? U.num(a.prix) : '', montant: '' }; });
    const id = await P.creerBC({ prestataire: '', objet: 'Besoins validés des unités', lignes: JSON.stringify(lignes) }, true);
    if (!id) return;
    const bc = S.get('prestataire_docs', id);
    if (bc) await S.undoable('Besoins reliés au BC', async () => { for (const b of L1) await upd0(('achats_besoins'), b.id, { bc_numero: bc.numero || '', statut: 'Commandé' }); });
    UI.toast('BC ' + ((bc && bc.numero) || '') + ' créé et relié à ' + L1.length + ' besoin(s). Fais-le viser par le PDG (onglet Circuit des BC).', 'ok');
    P.achTab = 'circuit'; App.go('achats');
  };

  // ================= GRILLES =================
  CFG.achatsBesoins = () => ({
    id: 'achats_besoins', table: 'achats_besoins', title: 'Besoins des unités',
    rows: () => S.all('achats_besoins').map(r => { const st = stockDe(r.article); return { row: r, id: r.id, dispo: st && st.actuel !== undefined ? st.actuel : null }; }).sort((a, b) => STATUTS_BESOIN.indexOf(a.row.statut) - STATUTS_BESOIN.indexOf(b.row.statut) || String(b.row.date || '').localeCompare(String(a.row.date || ''))),
    statusKey: o => o.row.statut, newRow: () => ({ date: auj(), statut: 'Exprimé', urgence: 'Normale', ordre: S.all('achats_besoins').length + 1 }),
    help: 'Chaque unité ou agence exprime ses besoins. L’AD les regroupe dans l’état global (bouton « État global »), compare au stock, puis les fait valider. « Commandé » se met tout seul quand un BC est relié.',
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'unite', label: 'Unité / agence', combo: true, options: () => [...new Set(['Moyens généraux', 'DFC', 'DRHJ', 'DG', 'Direction technique', 'Agence'].concat(S.all('achats_besoins').map(b => b.unite)).filter(Boolean))] },
      { key: 'demandeur', label: 'Demandeur', width: 130 },
      { key: 'article', label: 'Article ou prestation', width: 200, cellCls: 'strong', combo: true, options: () => S.all('stock_articles').map(a => a.designation).filter(Boolean) },
      { key: 'quantite', label: 'Qté', type: 'number' },
      { key: 'dispo', label: 'En stock', calc: true, type: 'int', get: o => o.dispo, tone: (o, v) => (v !== null && v !== undefined && U.n0(o.row.quantite) <= v ? 'green' : '') },
      { key: 'justification', label: 'Justification', type: 'longtext', width: 200 },
      { key: 'urgence', label: 'Urgence', options: URGENCES },
      { key: 'statut', label: 'Statut', options: STATUTS_BESOIN, status: true },
      { key: 'bc_numero', label: 'N° BC relié', combo: true, options: () => P.achatsBCs().map(b => b.numero).filter(Boolean) },
      { key: 'note', label: 'Note', type: 'longtext', width: 150 }
    ]
  });
  CFG.achatsCircuit = A => ({
    id: 'achats_circuit', table: 'prestataire_docs', title: 'Circuit des bons de commande', canAdd: false, canDelete: false, noAttach: false,
    rows: () => A.bcs.slice().sort((a, b) => a.etape[2] - b.etape[2] || String(b.row.date_doc || '').localeCompare(String(a.row.date_doc || ''))),
    statusKey: o => o.etape[0], statusLabel: 'Toutes les étapes',
    help: 'Les BC viennent de Prestataires (onglet Documents). Note ici les dates du circuit : visa du PDG, envoi au fournisseur, livraison (remplie par la réception), facture reçue puis transmise à la comptabilité (articles 13 à 16).',
    columns: [
      { key: 'numero', label: 'N° BC', cellCls: 'nowrap strong', edit: false },
      { key: 'date_doc', label: 'Date', type: 'date', edit: false },
      { key: 'prestataire', label: 'Fournisseur', width: 150, edit: false },
      { key: 'objet', label: 'Objet', width: 200, edit: false },
      { key: 'mt', label: 'Montant', calc: true, type: 'money', get: o => o.montant },
      { key: 'circuit_valide_pdg', label: 'Visé PDG le', type: 'date' },
      { key: 'circuit_envoye', label: 'Envoyé le', type: 'date' },
      { key: 'circuit_livre', label: 'Livré le', type: 'date' },
      { key: 'circuit_livraison', label: 'Livraison', options: ['Complète', 'Partielle'] },
      { key: 'circuit_facture_recue', label: 'Facture reçue le', type: 'date' },
      { key: 'circuit_facture_transmise', label: 'Facture transmise le', type: 'date' },
      { key: 'etape', label: 'Étape', calc: true, status: true, get: o => o.etape[0] }
    ],
    actions: [{ label: 'Réception', icon: 'package-check', text: 'Réception', title: 'Enregistrer la livraison de ce BC', run: o => P.achatsReception(o.id) }, { label: 'BC', icon: 'printer', title: 'Imprimer le BC', run: o => { if (P.bcHtml) UI.printDoc('Bon de commande ' + (o.row.numero || ''), P.bcHtml(o.row), true); } }]
  });
  CFG.achatsReceptions = () => ({
    id: 'achats_receptions', table: 'achats_receptions', title: 'Réceptions (contrôle BC, BL et facture)', canAdd: false,
    rows: () => S.all('achats_receptions').slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id).map(r => ({ row: r, id: r.id, reste: Math.max(0, U.n0(r.qte_commandee) - U.n0(r.qte_recue)) })),
    statusKey: o => o.row.conforme, statusLabel: 'Toutes',
    help: 'Le bouton « Nouvelle réception » reprend les lignes du BC. Ce qui n’est pas conforme est refusé ; une livraison partielle est notée sur le BC. Les articles reconnus entrent dans le stock tout seuls.',
    columns: [
      { key: 'date', label: 'Reçu le', type: 'date' },
      { key: 'bc_numero', label: 'N° BC', cellCls: 'nowrap strong' },
      { key: 'fournisseur', label: 'Fournisseur', width: 140 },
      { key: 'bl_numero', label: 'N° BL' },
      { key: 'facture_numero', label: 'N° facture' },
      { key: 'article', label: 'Article', width: 180 },
      { key: 'qte_commandee', label: 'Commandé', type: 'number' },
      { key: 'qte_recue', label: 'Reçu', type: 'number' },
      { key: 'reste', label: 'Reste', calc: true, type: 'int', get: o => o.reste || '', tone: (o, v) => (v ? 'orange' : '') },
      { key: 'conforme', label: 'Conforme', options: ['Oui', 'Non', 'Partiel'], status: true },
      { key: 'en_stock', label: 'Entré au stock', options: ['Oui', 'Non'] },
      { key: 'observations', label: 'Observations', type: 'longtext', width: 180 }
    ]
  });
  CFG.achatsDurable = () => ({
    id: 'materiel_durable', table: 'materiel_durable', title: 'Matériel durable codifié',
    rows: () => S.all('materiel_durable').map(r => ({ row: r, id: r.id })).sort((a, b) => String(a.row.code || '').localeCompare(String(b.row.code || ''), 'fr', { numeric: true })),
    statusKey: o => o.row.etat, statusLabel: 'Tous les états',
    newRow: () => ({ etat: 'Bon', date_acquisition: auj(), ordre: S.all('materiel_durable').length + 1 }),
    help: 'Chaque bien durable reçoit un code (DC-catégorie-numéro) à coller sur l’objet, puis une fiche d’affectation signée par l’unité et l’utilisateur, validée par le PDG (articles 37 et 38). Les ordinateurs et imprimantes ont leurs propres pages.',
    columns: [
      { key: 'code', label: 'Code', cellCls: 'nowrap strong' },
      { key: 'designation', label: 'Désignation', width: 200, cellCls: 'strong' },
      { key: 'categorie', label: 'Catégorie', options: CATS_DURABLE.map(c => c[0]) },
      { key: 'marque', label: 'Marque / modèle', width: 140 },
      { key: 'numero_serie', label: 'N° de série' },
      { key: 'date_acquisition', label: 'Acquis le', type: 'date' },
      { key: 'valeur', label: 'Valeur', type: 'money' },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'unite', label: 'Unité' },
      { key: 'utilisateur', label: 'Utilisateur', width: 150 },
      { key: 'emplacement', label: 'Emplacement' },
      { key: 'date_affectation', label: 'Affecté le', type: 'date' },
      { key: 'etat', label: 'État', options: ETATS_DURABLE, status: true },
      { key: 'note', label: 'Note', type: 'longtext', width: 150 }
    ],
    actions: [{ label: 'Affecter', icon: 'user', title: 'Affecter et imprimer la fiche d’affectation', run: o => P.durableAffecter(o.id) }, { label: 'Fiche', icon: 'printer', title: 'Fiche d’affectation', run: o => P.durableFiche(o.id) }]
  });
  CFG.achatsInventaire = mois => ({
    id: 'achats_inventaires', table: 'achats_inventaires', title: 'Inventaire mensuel · ' + moisLong(mois), canAdd: false,
    rows: () => S.all('achats_inventaires').filter(r => r.mois === mois).map(r => { const ec = U.num(r.physique) === null ? null : FO('inventaire_ecart', { physique: U.n0(r.physique), theorique: U.n0(r.theorique) }, U.n0(r.physique) - U.n0(r.theorique)); return { row: r, id: r.id, ecart: ec }; }).sort((a, b) => String(a.row.article || '').localeCompare(String(b.row.article || ''), 'fr')),
    statusKey: o => (o.ecart === null ? 'à compter' : (o.ecart === 0 ? 'juste' : 'écart')), statusLabel: 'Toutes les lignes',
    help: 'Compte avec la comptabilité, au magasin et chez les chefs d’unité (article 40). Écris la quantité comptée ; l’écart se calcule. « Appliquer les écarts » corrige le stock par une entrée ou une sortie « Inventaire ».',
    columns: [
      { key: 'article', label: 'Article', width: 220, cellCls: 'strong', edit: false },
      { key: 'theorique', label: 'Stock du logiciel', type: 'number', edit: false },
      { key: 'physique', label: 'Compté', type: 'number' },
      { key: 'ecart', label: 'Écart', calc: true, type: 'int', get: o => o.ecart, tone: (o, v) => (v === null || v === undefined ? '' : v < 0 ? 'red' : v > 0 ? 'orange' : 'green') },
      { key: 'observation', label: 'Observation', type: 'longtext', width: 220 },
      { key: 'applique', label: 'Appliqué', options: ['Oui', 'Non'] }
    ]
  });

  // ================= ACTIONS =================
  P.achatsReception = async function (bcId) {
    const bcs = P.achatsBCs();
    let bc = bcId ? S.get('prestataire_docs', bcId) : null;
    if (!bc) {
      const ouverts = bcs.filter(b => !b.circuit_livre || b.circuit_livraison === 'Partielle');
      if (!ouverts.length) { UI.toast('Aucun BC en attente de livraison', 'err'); return; }
      const v = await UI.modal('Quel bon de commande est livré ?', UI.formHtml([{ key: 'bc', label: 'Bon de commande', type: 'select', options: ouverts.map(b => (b.numero || '?') + ' · ' + (b.prestataire || '') + ' · ' + (b.objet || '')), required: true }]), [{ label: 'Annuler', value: null }, { label: 'Continuer', value: 'form', primary: true }]);
      if (!v) return;
      bc = ouverts.find(b => ((b.numero || '?') + ' · ' + (b.prestataire || '') + ' · ' + (b.objet || '')) === v.bc);
      if (!bc) return;
    }
    const deja = S.all('achats_receptions').filter(r => String(r.bc_numero || '') === String(bc.numero || ''));
    const recuDe = lib => U.sum(deja.filter(r => n(r.article) === n(lib)).map(r => U.n0(r.qte_recue)));
    const L1 = lignesBC(bc).map(l => ({ lib: l.lib || '', qte: U.num(l.qte), pu: U.num(l.pu), deja: recuDe(l.lib), art: artStock(l.lib) }));
    if (!L1.length) L1.push({ lib: bc.objet || '', qte: 1, pu: U.num(bc.montant), deja: recuDe(bc.objet), art: artStock(bc.objet) });
    const optsArt = ['(hors stock)'].concat(S.all('stock_articles').map(a => a.designation).filter(Boolean));
    const html = `<div class="form">${UI.formHtml([{ key: 'date', label: 'Date de réception', type: 'date', value: auj() }, { key: 'bl', label: 'N° du bordereau de livraison (BL)' }, { key: 'facture', label: 'N° de la facture' }]).replace(/^<div class="form">|<\/div>$/g, '')}</div>
      <p class="help">Contrôle chaque ligne contre le BC, le BL et la facture : quantité comptée, spécifications. Refuse le non conforme et le surplus (articles 27 à 31).</p>
      <table class="evlist ach-rec"><thead><tr><th>Article du BC</th><th class="num">Commandé</th><th class="num">Déjà reçu</th><th class="num">Reçu ce jour</th><th>Conforme</th><th>Article du stock</th><th>Observation</th></tr></thead><tbody>
      ${L1.map((l, i) => `<tr><td><b>${esc(l.lib)}</b></td><td class="num">${f(l.qte)}</td><td class="num">${f(l.deja) || '0'}</td><td class="num"><input class="mini-in" data-q="${i}" value="${Math.max(0, U.n0(l.qte) - U.n0(l.deja))}" size="4"></td><td><select data-c="${i}"><option>Oui</option><option>Non</option><option>Partiel</option></select></td><td><select data-a="${i}">${optsArt.map(a => `<option ${l.art && a === l.art.designation ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></td><td><input data-o="${i}" placeholder="non conforme, surplus…"></td></tr>`).join('')}</tbody></table>
      <label class="chk"><input type="checkbox" data-stock checked> Entrer au stock les quantités conformes (articles choisis)</label>`;
    let lu = null;
    const v = await UI.modal('Réception du BC ' + (bc.numero || '') + ' · ' + (bc.prestataire || ''), html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer la réception', value: 'ok', primary: true, validate: ov => { lu = { date: ov.querySelector('[name="date"]').value || auj(), bl: ov.querySelector('[name="bl"]').value.trim(), facture: ov.querySelector('[name="facture"]').value.trim(), stock: ov.querySelector('[data-stock]').checked, lignes: L1.map((l, i) => ({ l, q: U.num(ov.querySelector(`[data-q="${i}"]`).value) || 0, c: ov.querySelector(`[data-c="${i}"]`).value, a: ov.querySelector(`[data-a="${i}"]`).value, o: ov.querySelector(`[data-o="${i}"]`).value.trim() })) }; return true; } }], { wide: true });
    if (v !== 'ok' || !lu) return;
    let complet = true, nbStock = 0;
    await S.undoable('Réception du BC ' + (bc.numero || ''), async () => {
      for (const x of lu.lignes) {
        if (x.q <= 0 && x.c === 'Oui') { if (U.n0(x.l.qte) > U.n0(x.l.deja)) complet = false; continue; }
        const qOk = x.c === 'Non' ? 0 : x.q;
        if (U.n0(x.l.deja) + qOk < U.n0(x.l.qte)) complet = false;
        let mvt = null;
        if (lu.stock && qOk > 0 && x.a && x.a !== '(hors stock)') {
          mvt = await S.insert('stock_mouvements', { date: lu.date, article: x.a, sens: 'Entrée', quantite: qOk, reference: 'BC ' + (bc.numero || '') + (lu.bl ? ' · BL ' + lu.bl : ''), prix: x.l.pu, note: 'Réception ' + (bc.prestataire || '') });
          nbStock++;
        }
        await S.insert('achats_receptions', { date: lu.date, bc_numero: bc.numero || '', fournisseur: bc.prestataire || '', bl_numero: lu.bl, facture_numero: lu.facture, article: x.l.lib, qte_commandee: x.l.qte, qte_recue: qOk, conforme: x.c, en_stock: mvt ? 'Oui' : 'Non', observations: x.o, stock_mvt_id: mvt ? mvt.id : null, ordre: S.all('achats_receptions').length + 1 });
      }
      const patch = { circuit_livre: lu.date, circuit_livraison: complet ? 'Complète' : 'Partielle' };
      if (lu.facture && !bc.circuit_facture_recue) patch.circuit_facture_recue = lu.date;
      if (!complet) patch.note = String(bc.note || '').replace(/\s*Livraison partielle.*$/, '') + ' Livraison partielle au ' + U.fmtDate(lu.date) + '.';
      await S.update('prestataire_docs', bc.id, patch);
      // Les besoins reliés à ce BC passent à « Reçu »
      for (const b of S.all('achats_besoins').filter(b => String(b.bc_numero || '') === String(bc.numero || '') && b.statut !== 'Reçu')) if (complet) await S.update('achats_besoins', b.id, { statut: 'Reçu' });
    });
    UI.toast('Réception enregistrée' + (nbStock ? ', ' + nbStock + ' entrée(s) au stock' : '') + (complet ? '' : ' · livraison partielle notée sur le BC'), 'ok');
    P.achTab = 'reception'; App.render();
  };
  P.achatsEvaluer = async function (nom) {
    const crit = [['qualite', 'Qualité des produits ou travaux'], ['delais', 'Respect des délais'], ['prix', 'Prix'], ['conformite', 'Conformité au BC'], ['service', 'Service et suivi']];
    const opts = ['5 · Très bien', '4 · Bien', '3 · Moyen', '2 · Insuffisant', '1 · Mauvais'];
    const v = await UI.modal('Évaluer · ' + nom, `<p class="help">Évaluation semestrielle avec le DFC (procédure des achats, partie V). Une note sous 2,5 sur 5 propose de chercher un autre fournisseur.</p>` + UI.formHtml(crit.map(([k, l]) => ({ key: k, label: l, type: 'select', options: opts, value: '4 · Bien' })).concat([{ key: 'date', label: 'Date', type: 'date', value: auj() }, { key: 'evaluateur', label: 'Évalué par', value: 'AD et DFC' }, { key: 'commentaire', label: 'Commentaire', type: 'textarea' }])), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    const row = { prestataire: nom, date: v.date || auj(), evaluateur: v.evaluateur, commentaire: v.commentaire, ordre: S.all('achats_evaluations').length + 1 };
    crit.forEach(([k]) => { row[k] = Number(String(v[k] || '3').charAt(0)) || 3; });
    row.note = Math.round(FO('fournisseur_note', row, (row.qualite + row.delais + row.prix + row.conformite + row.service) / 5) * 10) / 10;
    await S.insert('achats_evaluations', row);
    UI.toast('Évaluation enregistrée : ' + String(row.note).replace('.', ',') + ' / 5' + (row.note < 2.5 ? ' · fournisseur à remplacer' : ''), row.note < 2.5 ? 'err' : 'ok');
    App.render();
  };
  // Matériel durable
  const prefixe = cat => (CATS_DURABLE.find(c => c[0] === cat) || ['', 'DIV'])[1];
  P.durableCode = cat => { const p = 'DC-' + prefixe(cat) + '-'; const max = Math.max(0, ...S.all('materiel_durable').map(r => String(r.code || '')).filter(c => c.startsWith(p)).map(c => parseInt(c.slice(p.length), 10) || 0)); return p + String(max + 1).padStart(3, '0'); };
  P.durableFiche = function (id, d) { const r = S.get('materiel_durable', id); if (!r || !P.ficheAffectationHtml) return; UI.printDoc('Fiche d’affectation · ' + (r.code || ''), P.ficheAffectationHtml({ type: r.designation, marque: r.marque, serie: r.numero_serie, code_machine: r.code, unite: r.unite, utilisateur: r.utilisateur, affecte_le: r.date_affectation }, d), true); sansEntete(false); };
  P.durableAffecter = async function (id) {
    const r = S.get('materiel_durable', id); if (!r) return;
    const v = await UI.modal('Affecter · ' + (r.code || r.designation), UI.formHtml([{ key: 'utilisateur', label: 'Utilisateur', value: r.utilisateur, required: true }, { key: 'unite', label: 'Unité', value: r.unite }, { key: 'emplacement', label: 'Emplacement', value: r.emplacement }, { key: 'date', label: 'Date', type: 'date', value: auj() }]), [{ label: 'Annuler', value: null }, { label: 'Affecter et imprimer la fiche', value: 'form', primary: true }]);
    if (!v) return;
    await S.update('materiel_durable', id, { utilisateur: v.utilisateur, unite: v.unite, emplacement: v.emplacement, date_affectation: v.date || auj(), etat: r.etat === 'En stock' ? 'Bon' : r.etat });
    P.durableFiche(id);
  };
  // Code donné tout seul à l’ajout et quand la catégorie change
  const ins0 = S.insert;
  S.insert = async function (t, row) { if (t === 'materiel_durable' && row && !row.code) row = Object.assign({}, row, { code: P.durableCode(row.categorie || 'Autre') }); return ins0.apply(this, [t, row].concat([...arguments].slice(2))); };
  const upd0 = S.update;
  S.update = async function (t, id, patch) {
    if (t === 'materiel_durable' && patch && patch.categorie) { const r = S.get(t, id); if (r && (!r.code || !String(r.code).startsWith('DC-' + prefixe(patch.categorie) + '-'))) patch = Object.assign({}, patch, { code: P.durableCode(patch.categorie) }); }
    const res = await upd0.apply(this, [t, id, patch].concat([...arguments].slice(3)));
    // Un besoin relié à un BC passe à « Commandé »
    if (t === 'achats_besoins' && patch && patch.bc_numero) { const b = S.get(t, id); if (b && ['Exprimé', 'Validé'].includes(b.statut)) await upd0.call(this, t, id, { statut: 'Commandé' }); }
    return res;
  };
  P.durableEtiquettes = function () {
    const R = S.all('materiel_durable').filter(r => r.code);
    UI.printDoc('Étiquettes du matériel durable', `<div class="ach-etq">${R.map(r => `<div><img src="img/logo-dc.png" alt=""><b>${esc(r.code)}</b><span>${esc(r.designation || '')}</span></div>`).join('') || '<p>Aucun matériel codifié.</p>'}</div>`, true); sansEntete(true);
  };
  // Inventaire mensuel
  P.achatsPreparerInventaire = async function (mois) {
    const C = App.C || {}, arts = ((C.stock && (C.stock.articles || C.stock.rows)) || []).filter(o => o.row && o.row.designation);
    const deja = new Set(S.all('achats_inventaires').filter(r => r.mois === mois).map(r => n(r.article)));
    const rows = arts.filter(o => !deja.has(n(o.row.designation))).map((o, i) => ({ mois, article: o.row.designation, theorique: o.actuel, applique: 'Non', ordre: i + 1 }));
    if (!rows.length) { UI.toast('L’inventaire de ' + moisLong(mois) + ' est déjà préparé', 'ok'); return; }
    await S.batchInsert('achats_inventaires', rows); UI.toast(rows.length + ' article(s) à compter', 'ok'); App.render();
  };
  P.achatsAppliquerEcarts = async function (mois) {
    const R = S.all('achats_inventaires').filter(r => r.mois === mois && U.num(r.physique) !== null && r.applique !== 'Oui');
    const L1 = R.map(r => ({ r, e: U.n0(r.physique) - U.n0(r.theorique) })).filter(x => x.e !== 0);
    if (!L1.length) { UI.toast('Aucun écart à appliquer', 'ok'); return; }
    if (!(await UI.confirm('Appliquer les écarts', L1.length + ' article(s) ont un écart. Le stock sera corrigé par une entrée ou une sortie « Inventaire de ' + moisLong(mois) + ' ». Continuer ?'))) return;
    await S.undoable('Écarts d’inventaire', async () => {
      for (const x of L1) { await S.insert('stock_mouvements', { date: auj(), article: x.r.article, sens: x.e > 0 ? 'Entrée' : 'Sortie', quantite: Math.abs(x.e), reference: 'Inventaire ' + mois, pour_qui: x.e < 0 ? 'Écart d’inventaire' : '', note: 'Correction d’inventaire' }); await S.update('achats_inventaires', x.r.id, { applique: 'Oui' }); }
      for (const r of R) if (r.applique !== 'Oui' && !L1.some(x => x.r.id === r.id)) await S.update('achats_inventaires', r.id, { applique: 'Oui' });
    });
    UI.toast('Stock corrigé (' + L1.length + ' article(s))', 'ok'); App.render();
  };
  P.achatsInventaireHtml = function (mois) {
    const R = S.all('achats_inventaires').filter(r => r.mois === mois).sort((a, b) => String(a.article || '').localeCompare(String(b.article || ''), 'fr')), o = O();
    return `<div class="sy">${o.entete('FICHE D’INVENTAIRE DU MATÉRIEL ET DES FOURNITURES', moisLong(mois) + ' · procédure des achats, article 40')}
      <table class="sy-tb"><thead><tr><th>N°</th><th>Désignation</th><th>Stock théorique</th><th>Stock physique</th><th>Écart</th><th>Observations</th></tr></thead><tbody>${R.map((r, i) => { const e = U.num(r.physique) === null ? null : U.n0(r.physique) - U.n0(r.theorique); return `<tr><td class="r">${i + 1}</td><td>${esc(r.article)}</td><td class="r">${f(r.theorique)}</td><td class="r">${f(r.physique)}</td><td class="r">${e === null ? '' : (e > 0 ? '+' : '') + f(e)}</td><td>${esc(r.observation || '')}</td></tr>`; }).join('') || '<tr><td colspan="6">Inventaire non préparé.</td></tr>'}</tbody></table>
      ${o.signatures('L’Attaché de Direction', 'La Comptabilité')}</div>`;
  };
  // Fiches de stock aux modèles DC
  const sortiesDe = (unite, d1, d2) => S.all('stock_mouvements').filter(m => /sortie/i.test(m.sens || '') && !m.annule && (!unite || n(m.unite || m.pour_qui) === n(unite) || n(m.pour_qui) === n(unite)) && String(m.date || '') >= d1 && String(m.date || '') <= d2).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  P.ficheTransmissionHtml = function (unite, d1, d2) {
    const R = sortiesDe(unite, d1, d2), o = O();
    return `<div class="sy dc-fa">${o.entete('FICHE DE TRANSMISSION DES FOURNITURES', 'Unité : ' + esc(unite || 'toutes') + ' · du ' + U.fmtDate(d1) + ' au ' + U.fmtDate(d2) + ' · article 34')}
      <table class="sy-tb"><thead><tr><th>N°</th><th>Date</th><th>Désignation</th><th>Quantité</th><th>Bénéficiaire</th><th>Émargement</th></tr></thead><tbody>${R.map((m, i) => `<tr><td class="r">${i + 1}</td><td>${U.fmtDate(m.date)}</td><td>${esc(m.article)}</td><td class="r">${f(m.quantite)}</td><td>${esc(m.pour_qui || '')}</td><td style="min-width:120px"></td></tr>`).join('')}${'<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 8 - R.length))}</tbody></table>
      ${o.signatures('L’Attaché de Direction (magasin)', 'Le Chef d’unité')}</div>`;
  };
  P.ficheSortieHtml = function (unite, d1, d2) {
    const R = sortiesDe(unite, d1, d2), o = O();
    return `<div class="sy dc-fa">${o.entete('FICHE DE SORTIE DES FOURNITURES', 'Unité : ' + esc(unite || '……………') + ' · article 35')}
      <table class="fa-id"><tr><td>DATE :</td><td>${U.fmtDate(d2)}</td></tr><tr><td>UNITÉ :</td><td>${esc(unite || '')}</td></tr></table>
      <table class="sy-tb"><thead><tr><th>N°</th><th>Désignation</th><th>Quantité</th><th>Utilisateur</th><th>Observation</th></tr></thead><tbody>${R.map((m, i) => `<tr><td class="r">${i + 1}</td><td>${esc(m.article)}</td><td class="r">${f(m.quantite)}</td><td>${esc(m.pour_qui || '')}</td><td>${esc(m.note || '')}</td></tr>`).join('')}${'<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 8 - R.length))}</tbody></table>
      ${o.signatures('L’utilisateur', 'Visa du Chef d’unité')}</div>`;
  };
  P.ficheSuiviStockHtml = function (article, d1, d2) {
    const a = artStock(article) || {}, o = O();
    const mv = S.all('stock_mouvements').filter(m => n(m.article) === n(article) && !m.annule).sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')) || x.id - y.id);
    let s = U.n0(a.stock_initial);
    for (const m of mv.filter(m => String(m.date || '') < d1)) s += (/entr/i.test(m.sens) ? 1 : -1) * U.n0(m.quantite);
    const debut = s;
    const lignes = mv.filter(m => String(m.date || '') >= d1 && String(m.date || '') <= d2).map(m => { const e = /entr/i.test(m.sens); s += (e ? 1 : -1) * U.n0(m.quantite); return { m, e, s }; });
    return `<div class="sy dc-fa">${o.entete('FICHE DE SUIVI DE STOCK', esc(article) + ' · du ' + U.fmtDate(d1) + ' au ' + U.fmtDate(d2) + ' · article 32')}
      <table class="sy-tb"><thead><tr><th>Date</th><th>Libellé / référence</th><th>Entrée</th><th>Sortie</th><th>Stock</th><th>Bénéficiaire</th></tr></thead><tbody><tr><td>${U.fmtDate(d1)}</td><td><i>Stock au début</i></td><td></td><td></td><td class="r"><b>${f(debut) || '0'}</b></td><td></td></tr>
      ${lignes.map(x => `<tr><td>${U.fmtDate(x.m.date)}</td><td>${esc(x.m.reference || x.m.note || '')}</td><td class="r">${x.e ? f(x.m.quantite) : ''}</td><td class="r">${x.e ? '' : f(x.m.quantite)}</td><td class="r"><b>${f(x.s) || '0'}</b></td><td>${esc(x.m.pour_qui || '')}</td></tr>`).join('')}</tbody></table>
      <p class="sy-note">Stock à la fin : <b>${f(s) || '0'}</b> · seuil d’alerte : ${f(a.seuil) || '—'}. Copie gardée par l’AD, original à la comptabilité (article 33).</p>
      ${o.signatures('L’Attaché de Direction', 'La Comptabilité')}</div>`;
  };
  P.achatsFiche = async function (type) {
    const unites = [...new Set(S.all('stock_mouvements').map(m => m.unite || m.pour_qui).filter(Boolean))].sort();
    const m0 = auj().slice(0, 7) + '-01';
    const champs = type === 'suivi' ? [{ key: 'x', label: 'Article', type: 'select', options: S.all('stock_articles').map(a => a.designation).filter(Boolean), required: true }] : [{ key: 'x', label: 'Unité ou bénéficiaire', type: 'select', options: unites }];
    const v = await UI.modal({ transmission: 'Fiche de transmission', sortie: 'Fiche de sortie', suivi: 'Fiche de suivi de stock' }[type], UI.formHtml(champs.concat([{ key: 'd1', label: 'Du', type: 'date', value: m0 }, { key: 'd2', label: 'Au', type: 'date', value: auj() }])), [{ label: 'Annuler', value: null }, { label: 'Imprimer', value: 'form', primary: true }]);
    if (!v) return;
    const d1 = v.d1 || m0, d2 = v.d2 || auj();
    const html = type === 'transmission' ? P.ficheTransmissionHtml(v.x, d1, d2) : type === 'sortie' ? P.ficheSortieHtml(v.x, d1, d2) : P.ficheSuiviStockHtml(v.x, d1, d2);
    UI.printDoc({ transmission: 'Fiche de transmission', sortie: 'Fiche de sortie', suivi: 'Fiche de suivi de stock' }[type] + ' · ' + (v.x || ''), html, true); sansEntete(true);
  };

  // ================= FIN DE MOIS =================
  P.achatsControleAuto = function (A, mois) {
    const bm = A.bcs.filter(b => ym(b.row.date_doc) === mois);
    return {
      delais: A.bcEnRetard.length || A.besoinsACommander.some(b => U.dn(b.date) !== null && A.T - U.dn(b.date) > 15) ? 'À vérifier : ' + A.bcEnRetard.length + ' BC non livré(s) à temps' : 'OK d’après le logiciel',
      fractionnement: A.fraction.filter(x => x.mois === mois).length ? 'À vérifier : ' + A.fraction.filter(x => x.mois === mois).map(x => x.prestataire + ' (' + x.nb + ' BC, ' + f(x.total) + ')').join(', ') : 'Aucun cas repéré',
      vises: bm.filter(b => !b.row.circuit_valide_pdg).length ? bm.filter(b => !b.row.circuit_valide_pdg).length + ' BC sans date de visa PDG' : 'OK (' + bm.length + ' BC)',
      effectivite: bm.filter(b => b.row.circuit_facture_recue && !b.row.circuit_livre).length ? bm.filter(b => b.row.circuit_facture_recue && !b.row.circuit_livre).length + ' facture(s) sans réception' : 'OK d’après les réceptions',
      agrees: A.aEvaluer.length ? A.aEvaluer.length + ' fournisseur(s) à évaluer' : 'OK'
    };
  };
  P.achatsControle = async function (mois) {
    const A = P.achatsCalc(), auto = P.achatsControleAuto(A, mois);
    const c = S.all('achats_controles').find(r => r.mois === mois) || null;
    const pts = (c && parseJ(c.points)) || {};
    const v = await UI.modal('Contrôle de fin de mois · ' + moisLong(mois), `<p class="help">Liste de contrôle de la procédure des achats (partie VI). Le logiciel pré-remplit ce qu’il sait vérifier.</p>
      <table class="evlist"><tbody>${POINTS_CONTROLE.map(([k, l]) => `<tr><td><label class="chk"><input type="checkbox" data-pt="${k}" ${pts[k] ? 'checked' : ''}> ${esc(l)}</label></td><td><small class="${auto[k] && /vérifier|sans|à évaluer|sans réception/i.test(auto[k]) ? 't-red' : 'muted'}">${esc(auto[k] || 'à vérifier à la main')}</small></td></tr>`).join('')}</tbody></table>
      ${UI.formHtml([{ key: 'economies', label: 'Économies obtenues ce mois (FCFA)', type: 'money', value: c ? c.economies : '' }, { key: 'observations', label: 'Observations', type: 'textarea', value: c ? c.observations : '' }])}`,
      [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => { ov._pts = Object.fromEntries([...ov.querySelectorAll('[data-pt]')].map(x => [x.dataset.pt, x.checked])); P._ctlPts = ov._pts; return true; } }], { wide: true });
    if (!v) return;
    const p2 = P._ctlPts || {};
    const row = { mois, points: JSON.stringify(p2), economies: U.num(v.economies), observations: v.observations, date: auj(), statut: POINTS_CONTROLE.every(([k]) => p2[k]) ? 'Fait' : 'En cours' };
    if (c) await S.update('achats_controles', c.id, row); else await S.insert('achats_controles', row);
    UI.toast('Contrôle de ' + moisLong(mois) + ' enregistré', 'ok'); App.render();
  };
  P.achatsRapportHtml = function (mois) {
    const A = P.achatsCalc(), o = O();
    const bm = A.bcs.filter(b => ym(b.row.date_doc) === mois);
    const tot = U.sum(bm.map(b => b.montant));
    const budget = S.paramNum('achats_budget_mois', 0) || 0;
    const c = S.all('achats_controles').find(r => r.mois === mois) || {};
    const pts = parseJ(c.points) || {};
    const parF = {}; bm.forEach(b => { const k = b.row.prestataire || '—'; parF[k] = (parF[k] || 0) + b.montant; });
    const top = Object.entries(parF).sort((a, b) => b[1] - a[1]);
    const recM = A.recs.filter(r => ym(r.date) === mois);
    const ch = top.length && o.imageGraphique ? o.imageGraphique({ type: 'bar', data: { labels: top.slice(0, 6).map(x => x[0].slice(0, 18)), datasets: [{ data: top.slice(0, 6).map(x => x[1]), backgroundColor: o.ROUGE }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } }, 640, Math.min(220, 50 + 26 * Math.min(6, top.length))) : '';
    const fd = v => (v === null ? '—' : U.fmtNum(Math.round(v)) + ' j');
    return `<div class="sy">${o.entete('RAPPORT MENSUEL DES ACHATS', moisLong(mois) + ' · au PDG, par le DFC · procédure des achats, partie VI')}
      <div class="sy-ks sy-ks5">${o.carte('Total des dépenses', f(tot), bm.length + ' BC', 'main')}${o.carte('Dépenses couvertes', budget ? Math.round(tot / budget * 100) + ' %' : '—', budget ? 'du budget de ' + f(budget) : 'budget non saisi')}${o.carte('Économies', f(c.economies) || '0', 'FCFA')}${o.carte('Fournisseurs du mois', top.length, A.fourn.filter(x => x.actif).length + ' actifs sur 12 mois')}${o.carte('Délais moyens', fd(A.delaiMoyen), 'besoin → BC · livraison ' + fd(A.delaiLivMoyen))}</div>
      ${ch ? `<h3 class="sy-h">Dépenses par fournisseur</h3>${ch}` : ''}
      <h3 class="sy-h">Bons de commande du mois</h3>
      <table class="sy-tb"><thead><tr><th>N° BC</th><th>Date</th><th>Fournisseur</th><th>Objet</th><th>Montant</th><th>Étape</th></tr></thead><tbody>${bm.map(b => `<tr><td>${esc(b.row.numero || '')}</td><td>${U.fmtDate(b.row.date_doc)}</td><td>${esc(b.row.prestataire || '')}</td><td>${esc(b.row.objet || '')}</td><td class="r">${f(b.montant)}</td><td>${esc(b.etape[0])}</td></tr>`).join('') || '<tr><td colspan="6">Aucun BC ce mois.</td></tr>'}<tr class="tot"><td colspan="4"><b>Total</b></td><td class="r"><b>${f(tot)}</b></td><td></td></tr></tbody></table>
      <h3 class="sy-h">Contrôle de fin de mois</h3>
      <table class="sy-tb"><tbody>${POINTS_CONTROLE.map(([k, l]) => `<tr><td>${pts[k] ? '☑' : '☐'} ${esc(l)}</td></tr>`).join('')}</tbody></table>
      <p class="sy-note">Réceptions du mois : ${recM.length} ligne(s), ${recM.filter(r => r.conforme !== 'Oui').length} non conforme(s) ou partielle(s). ${A.fraction.filter(x => x.mois === mois).length ? 'Fractionnement à vérifier : ' + A.fraction.filter(x => x.mois === mois).map(x => esc(x.prestataire)).join(', ') + '. ' : ''}${c.observations ? 'Observations : ' + esc(c.observations) : ''}</p>
      ${o.signatures('L’Attaché de Direction', 'Le Directeur Financier et Comptable')}</div>`;
  };
  P.achatsRapport = mois => { UI.printDoc('Rapport mensuel des achats · ' + moisLong(mois), P.achatsRapportHtml(mois), true); sansEntete(true); };

  // ================= PAGE =================
  P.achTab = P.achTab || 'vue';
  P.achMois = P.achMois || null;
  P.achats = function (el) {
    const A = P.achatsCalc();
    const mois = P.achMois || A.mc;
    P.head(el, 'Achats', 'Procédure des achats DC : besoins des unités, bons de commande, réception, stock, matériel durable, fournisseurs et contrôle de fin de mois.', [
      { label: '＋ Besoin', primary: true, run: () => { P.achTab = 'besoins'; App.render(); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="achats_besoins"] [data-add]'); if (b) b.click(); }, 50); } },
      { label: 'Nouvelle réception', run: () => P.achatsReception() },
      { label: 'État global des besoins', run: () => P.achatsEtatGlobalImprimer(mois) },
      { label: 'Rapport mensuel (A4)', run: () => P.achatsRapport(moisPrec(A.mc)) }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Besoins à traiter', value: A.besoinsAValider.length + A.besoinsACommander.length, sub: A.besoinsAValider.length + ' à valider · ' + A.besoinsACommander.length + ' à commander', tone: A.besoinsACommander.length ? 'orange' : '' }),
      UI.kpi({ label: 'BC en cours', value: A.bcAValider.length + A.bcAEnvoyer.length + A.bcs.filter(b => b.etape[2] === 3).length, sub: A.bcAValider.length + ' à viser · ' + A.bcAEnvoyer.length + ' à envoyer', tone: A.bcEnRetard.length ? 'red' : '' }),
      UI.kpi({ label: 'Livraisons en retard', value: A.bcEnRetard.length, sub: 'plus de ' + (S.paramNum('achats_delai_livraison', 30) || 30) + ' j après l’envoi', tone: A.bcEnRetard.length ? 'red' : 'green' }),
      UI.kpi({ label: 'Factures à transmettre', value: A.factATransmettre.length, sub: 'à la comptabilité', tone: A.factATransmettre.length ? 'orange' : 'green' }),
      UI.kpi({ label: 'Fournisseurs à évaluer', value: A.aEvaluer.length, sub: 'tous les 6 mois', tone: A.aEvaluer.length ? 'orange' : 'green' })
    ].join('');
    const nbInv = S.all('achats_inventaires').filter(r => r.mois === mois).length;
    const tabs = [['vue', 'layout-dashboard', 'Vue d’ensemble'], ['besoins', 'clipboard-list', 'Besoins (' + A.B.length + ')'], ['circuit', 'send', 'Circuit des BC (' + A.bcs.length + ')'], ['reception', 'package-check', 'Réception'], ['stock', 'boxes', 'Fiches et inventaire'], ['durable', 'tag', 'Matériel durable (' + S.all('materiel_durable').length + ')'], ['fournisseurs', 'truck', 'Fournisseurs'], ['fin', 'calendar-check', 'Fin de mois']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, ic, l]) => `<button class="tab ${P.achTab === id ? 'on' : ''}" data-tab="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.achTab = b.dataset.tab; App.render(); });
    const body = P.section(el, 'tab-body');
    const moisSel = () => `<label class="ach-m">Mois <input type="month" value="${mois}" data-mois></label>`;
    const lierMois = x => { const m = x.querySelector('[data-mois]'); if (m) m.onchange = () => { P.achMois = m.value || null; App.render(); }; };

    if (P.achTab === 'besoins') {
      const t = P.section(body, 'toolbar ach-tb');
      const nbP = P.achatsPropositions().length;
      t.innerHTML = `<button class="btn primary" data-prop>${UI.lu('sparkles')} Besoins proposés par le logiciel${nbP ? ' (' + nbP + ')' : ''}</button><button class="btn" data-eg>${UI.lu('printer')} État global des besoins</button><button class="btn" data-val>${UI.lu('check')} Valider les besoins exprimés</button><button class="btn" data-bc>${UI.lu('file-check')} Faire le BC des besoins validés</button>${moisSel()}`;
      t.querySelector('[data-prop]').onclick = () => P.achatsAjouterPropositions();
      t.querySelector('[data-eg]').onclick = () => P.achatsEtatGlobalImprimer(mois);
      t.querySelector('[data-val]').onclick = async () => { const L1 = S.all('achats_besoins').filter(b => b.statut === 'Exprimé' || !b.statut); if (!L1.length) { UI.toast('Aucun besoin à valider', 'ok'); return; } if (P.estUtilisateur && P.estUtilisateur() && P.demanderAdmin && !(await P.demanderAdmin('Valider les besoins'))) return; if (!(await UI.confirm('Valider les besoins', 'Valider les ' + L1.length + ' besoin(s) exprimé(s) (visa du Responsable du budget et du DFC) ?'))) return; await S.undoable('Validation des besoins', async () => { for (const b of L1) await S.update('achats_besoins', b.id, { statut: 'Validé' }); }); App.render(); };
      t.querySelector('[data-bc]').onclick = () => P.achatsFaireBC();
      lierMois(t);
      UI.grid(P.section(body), CFG.achatsBesoins()); return;
    }
    if (P.achTab === 'circuit') { UI.grid(P.section(body), CFG.achatsCircuit(A)); return; }
    if (P.achTab === 'reception') {
      const t = P.section(body, 'toolbar ach-tb');
      t.innerHTML = `<button class="btn primary" data-rec>${UI.lu('package-check')} Nouvelle réception</button><span class="muted">${A.bcs.filter(b => b.etape[2] === 3).length} BC envoyé(s) attendent leur livraison.</span>`;
      t.querySelector('[data-rec]').onclick = () => P.achatsReception();
      UI.grid(P.section(body), CFG.achatsReceptions()); return;
    }
    if (P.achTab === 'stock') {
      const c = P.card(body, 'Fiches aux modèles de la procédure');
      c.innerHTML = `<div class="ach-fiches">
        <button class="ach-f" data-f="transmission">${UI.lu('send')}<b>Fiche de transmission</b><span>Fournitures remises à une unité, avec émargement (article 34)</span></button>
        <button class="ach-f" data-f="sortie">${UI.lu('package-minus')}<b>Fiche de sortie</b><span>Sortie côté unité, visée par le chef d’unité (articles 35 et 36)</span></button>
        <button class="ach-f" data-f="suivi">${UI.lu('history')}<b>Fiche de suivi de stock</b><span>Entrées, sorties et solde d’un article sur une période (article 32)</span></button>
        <button class="ach-f" data-f="inv">${UI.lu('printer')}<b>Fiche d’inventaire</b><span>Théorique, physique et écarts du mois (article 40)</span></button></div>`;
      c.querySelectorAll('[data-f]').forEach(b => b.onclick = () => (b.dataset.f === 'inv' ? (UI.printDoc('Fiche d’inventaire · ' + moisLong(mois), P.achatsInventaireHtml(mois), true), sansEntete(true)) : P.achatsFiche(b.dataset.f)));
      const t = P.section(body, 'toolbar ach-tb');
      t.innerHTML = `${moisSel()}<button class="btn primary" data-prep>${UI.lu('list-checks')} Préparer l’inventaire du mois</button><button class="btn" data-app>${UI.lu('check')} Appliquer les écarts au stock</button><span class="muted">${nbInv ? S.all('achats_inventaires').filter(r => r.mois === mois && U.num(r.physique) !== null).length + ' / ' + nbInv + ' article(s) comptés' : 'Inventaire du mois pas encore préparé'}</span>`;
      lierMois(t);
      t.querySelector('[data-prep]').onclick = () => P.achatsPreparerInventaire(mois);
      t.querySelector('[data-app]').onclick = () => P.achatsAppliquerEcarts(mois);
      if (nbInv) UI.grid(P.section(body), CFG.achatsInventaire(mois));
      return;
    }
    if (P.achTab === 'durable') {
      const t = P.section(body, 'toolbar ach-tb');
      t.innerHTML = `<button class="btn" data-etq>${UI.lu('tag')} Imprimer les étiquettes</button><span class="muted">Ordinateurs : ${S.all('parc_info').length} (page Parc informatique) · Imprimantes : ${S.all('imprimantes').length} (page Encres et imprimantes)</span>`;
      t.querySelector('[data-etq]').onclick = () => P.durableEtiquettes();
      UI.grid(P.section(body), CFG.achatsDurable()); return;
    }
    if (P.achTab === 'fournisseurs') {
      const c = P.card(body, 'Fournisseurs : volume, contrats et évaluation');
      const L1 = A.fourn.slice().sort((a, b) => (b.aEvaluer - a.aEvaluer) || (b.montant - a.montant) || a.nom.localeCompare(b.nom, 'fr'));
      const etoiles = v => v === null ? '<span class="muted">jamais évalué</span>' : `<span class="ach-st ${v < 2.5 ? 'bad' : v < 3.5 ? 'mid' : 'ok'}">${'★'.repeat(Math.round(v))}${'☆'.repeat(5 - Math.round(v))}</span> ${String(Math.round(v * 10) / 10).replace('.', ',')}`;
      c.innerHTML = `<p class="help">Évaluation tous les ${S.paramNum('achats_eval_jours', 182)} jours avec le DFC, pour les fournisseurs qui ont eu un BC dans l’année. Un exemplaire de chaque contrat annuel est gardé par l’AD (page Contrats).</p>
        <div class="grid-scroll"><table class="grid"><thead><tr><th class="tl">Fournisseur</th><th class="num">BC</th><th class="num">Montant (toutes années)</th><th class="num">Cette année</th><th class="num">Contrats</th><th class="tl">Dernière note</th><th>Prochaine évaluation</th><th></th></tr></thead><tbody>
        ${L1.map(x => `<tr class="${x.aEvaluer ? 'row-warn' : ''}"><td class="tl"><b>${esc(x.nom)}</b>${x.actif ? '' : ' <small class="muted">inactif</small>'}</td><td class="num">${x.nbBC || ''}</td><td class="num">${f(x.montant)}</td><td class="num">${f(x.montantAn)}</td><td class="num">${x.contrats || ''}</td><td class="tl">${etoiles(x.note)}</td><td class="tc">${x.aEvaluer ? '<b class="t-red">à faire</b>' : (x.prochaine !== null ? U.fmtDate(U.iso(x.prochaine)) : '')}</td><td><button class="btn sm" data-ev="${esc(x.nom)}">${UI.lu('star')} Évaluer</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">Ajoute d’abord tes fournisseurs dans Prestataires.</td></tr>'}</tbody></table></div>`;
      c.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => P.achatsEvaluer(b.dataset.ev));
      return;
    }
    if (P.achTab === 'fin') {
      const mp = P.achMois || moisPrec(A.mc);
      const t = P.section(body, 'toolbar ach-tb');
      t.innerHTML = `<label class="ach-m">Mois <input type="month" value="${mp}" data-mois></label><button class="btn primary" data-ctl>${UI.lu('list-checks')} Faire le contrôle de fin de mois</button><button class="btn" data-rap>${UI.lu('printer')} Rapport mensuel au PDG (A4)</button>`;
      lierMois(t);
      t.querySelector('[data-ctl]').onclick = () => P.achatsControle(mp);
      t.querySelector('[data-rap]').onclick = () => P.achatsRapport(mp);
      const auto = P.achatsControleAuto(A, mp), c0 = S.all('achats_controles').find(r => r.mois === mp), pts = (c0 && parseJ(c0.points)) || {};
      const c = P.card(body, 'Contrôle de ' + moisLong(mp) + (c0 ? ' · ' + c0.statut : ' · pas encore fait'));
      c.innerHTML = `<table class="evlist">${POINTS_CONTROLE.map(([k, l]) => `<tr><td>${pts[k] ? UI.lu('circle-check') : '<span class="ach-v">○</span>'} ${esc(l)}</td><td><small class="${auto[k] && /vérifier|sans|à évaluer/i.test(auto[k]) ? 't-red' : 'muted'}">${esc(auto[k] || '')}</small></td></tr>`).join('')}</table>`;
      const fr = P.card(body, 'Rapport mensuel : aperçu');
      fr.innerHTML = `<div class="ach-prev">${P.achatsRapportHtml(mp)}</div>`;
      return;
    }
    // Vue d’ensemble : le parcours d’un achat et ce qui attend à chaque étape
    const etapes = [
      ['besoins', 'clipboard-list', 'Besoins', A.besoinsAValider.length + A.besoinsACommander.length, A.besoinsAValider.length + ' à valider, ' + A.besoinsACommander.length + ' à commander'],
      ['circuit', 'file-check', 'Visa PDG', A.bcAValider.length, 'BC à faire viser'],
      ['circuit', 'send', 'Envoi', A.bcAEnvoyer.length, 'BC visés à envoyer'],
      ['reception', 'package-check', 'Réception', A.bcs.filter(b => b.etape[2] === 3).length, A.bcEnRetard.length + ' en retard'],
      ['circuit', 'receipt', 'Facture', A.factATransmettre.length, 'à transmettre à la compta'],
      ['fournisseurs', 'star', 'Évaluation', A.aEvaluer.length, 'fournisseurs à évaluer']
    ];
    const v = P.card(body, 'Parcours d’un achat');
    v.innerHTML = `<div class="ach-flow">${etapes.map(([tab, ic, l, nb, sub], i) => `<button class="ach-step ${nb ? 'on' : ''}" data-go="${tab}"><span class="ach-i">${UI.lu(ic)}</span><b>${nb}</b><span class="l">${i + 1}. ${esc(l)}</span><small>${esc(sub)}</small></button>`).join('<span class="ach-arrow">' + UI.lu('arrow-right') + '</span>')}</div>`;
    v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { P.achTab = b.dataset.go; App.render(); });
    const props = P.achatsPropositions();
    const s = P.card(body, 'Suggestions');
    const sug = [];
    if (props.length) sug.push(['sparkles', props.length + ' article(s) sous le seuil (stock, encres, EPI) peuvent devenir des besoins.', 'Voir et ajouter', () => P.achatsAjouterPropositions()]);
    if (A.besoinsACommander.length) sug.push(['shopping-cart', A.besoinsACommander.length + ' besoin(s) validé(s) attendent un bon de commande.', 'Ouvrir les besoins', () => { P.achTab = 'besoins'; App.render(); }]);
    if (A.bcEnRetard.length) sug.push(['triangle-alert', 'Relancer ' + A.bcEnRetard.map(b => b.row.prestataire).filter(Boolean).slice(0, 3).join(', ') + ' : livraison en retard.', 'Voir les BC', () => { P.achTab = 'circuit'; App.render(); }]);
    if (A.factATransmettre.length) sug.push(['receipt', A.factATransmettre.length + ' facture(s) reçue(s) à transmettre à la comptabilité.', 'Voir', () => { P.achTab = 'circuit'; App.render(); }]);
    if (A.fraction.length) sug.push(['search', 'Possible fractionnement : ' + A.fraction.map(x => x.prestataire + ' en ' + moisLong(x.mois)).join(', ') + '.', 'Contrôle', () => { P.achTab = 'fin'; App.render(); }]);
    if (A.aEvaluer.length) sug.push(['star', A.aEvaluer.length + ' fournisseur(s) à évaluer : ' + A.aEvaluer.slice(0, 3).map(x => x.nom).join(', ') + (A.aEvaluer.length > 3 ? '…' : '') + '.', 'Évaluer', () => { P.achTab = 'fournisseurs'; App.render(); }]);
    if (!S.all('achats_inventaires').some(r => r.mois === A.mc) && U.ymd(U.todayReal()).d >= 20) sug.push(['list-checks', 'Inventaire mensuel de ' + moisLong(A.mc) + ' à préparer avec la comptabilité.', 'Préparer', () => { P.achTab = 'stock'; App.render(); }]);
    if (!S.all('achats_controles').some(r => r.mois === moisPrec(A.mc))) sug.push(['calendar-check', 'Contrôle de fin de mois et rapport de ' + moisLong(moisPrec(A.mc)) + ' à faire.', 'Faire', () => { P.achTab = 'fin'; P.achMois = moisPrec(A.mc); App.render(); }]);
    s.innerHTML = sug.length ? `<div class="sug-l">${sug.map(([ic, t], i) => `<div class="sug">${UI.lu(ic)}<span>${esc(t)}</span><button class="btn sm" data-sg="${i}">${esc(sug[i][2])}</button></div>`).join('')}</div>` : `<p class="muted">${UI.lu('circle-check')} Rien en attente : tous les achats sont à jour.</p>`;
    s.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => sug[Number(b.dataset.sg)][3]());
  };

  // ================= RAPPELS (URGENCES) =================
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const A = P.achatsCalc(); C.achats = A;
      const t = A.T;
      for (const b of A.besoinsACommander) if (U.dn(b.date) !== null && t - U.dn(b.date) > 7) ev({ date: U.dn(b.date) + 7, quoi: 'Besoin validé sans BC : ' + (b.article || '') + ' (' + (b.unite || '') + ')', statut: 'à faire', sujet: 'Achats', page: 'achats', table: 'achats_besoins', rowId: b.id, ord: 150, bloc: 2 });
      for (const b of A.bcAEnvoyer) ev({ date: U.dn(b.row.circuit_valide_pdg) || t, quoi: 'Envoyer le BC ' + (b.row.numero || '') + ' à ' + (b.row.prestataire || ''), statut: 'à faire', sujet: 'Achats', page: 'achats', table: 'prestataire_docs', rowId: b.id, ord: 151, bloc: 1 });
      for (const b of A.bcEnRetard) ev({ date: U.dn(b.row.circuit_envoye) + (S.paramNum('achats_delai_livraison', 30) || 30), quoi: 'Relancer ' + (b.row.prestataire || '') + ' : BC ' + (b.row.numero || '') + ' non livré', statut: 'EN RETARD', sujet: 'Achats', page: 'achats', table: 'prestataire_docs', rowId: b.id, ord: 152, bloc: 1 });
      for (const b of A.factATransmettre) ev({ date: U.dn(b.row.circuit_facture_recue) || t, quoi: 'Transmettre à la comptabilité la facture du BC ' + (b.row.numero || '') + ' (' + (b.row.prestataire || '') + ')', statut: t - (U.dn(b.row.circuit_facture_recue) || t) > 3 ? 'EN RETARD' : 'à faire', sujet: 'Achats', page: 'achats', table: 'prestataire_docs', rowId: b.id, ord: 153, bloc: 1 });
      if (A.aEvaluer.length) ev({ date: t, quoi: 'Évaluer ' + A.aEvaluer.length + ' fournisseur(s) avec le DFC (tous les 6 mois)', statut: 'à faire', sujet: 'Achats', page: 'achats', ord: 154, bloc: 2 });
      const d = U.ymd(U.todayReal());
      if (d.d <= 10 && S.all('prestataire_docs').some(estBC) && !S.all('achats_controles').some(r => r.mois === moisPrec(A.mc) && r.statut === 'Fait')) ev({ date: U.dn(A.mc + '-01'), quoi: 'Contrôle de fin de mois et rapport des achats de ' + moisLong(moisPrec(A.mc)), statut: d.d > 5 ? 'EN RETARD' : 'à faire', sujet: 'Achats', page: 'achats', ord: 155, bloc: 1 });
      if (d.d >= 25 && S.all('stock_articles').length && !S.all('achats_inventaires').some(r => r.mois === A.mc)) ev({ date: t, quoi: 'Inventaire mensuel du stock de ' + moisLong(A.mc) + ' avec la comptabilité', statut: 'à faire', sujet: 'Achats', page: 'achats', ord: 156, bloc: 2 });
    } catch (e) { console.warn('Achats', e); }
  };

  // ================= MENU, CRÉER, RECHERCHE, BADGES =================
  const g = (App.MENU || []).find(x => x.group === 'Finances et achats') || (App.MENU || []).find(x => /financ/i.test(x.group || ''));
  if (g && !g.items.some(i => i[0] === 'achats')) g.items.unshift(['achats', 'Achats', 'shopping-cart']);
  if (App.CREER) { const cg = App.CREER.find(x => /financ/i.test(x[0])) || App.CREER[0]; if (cg) cg[1].push(['Besoin d’achat', 'clipboard-list', () => { P.achTab = 'besoins'; App.go('achats'); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="achats_besoins"] [data-add]'); if (b) b.click(); }, 80); }], ['Réception de BC', 'package-check', () => P.achatsReception()]); }
  const badge0 = App.badge;
  App.badge = (id, C) => (id === 'achats' ? [C.achats ? C.achats.bcEnRetard.length + C.achats.factATransmettre.length + C.achats.bcAEnvoyer.length : 0, C.achats && C.achats.bcEnRetard.length ? 'red' : 'orange'] : badge0(id, C));
  const idx0 = App.searchIndex;
  if (idx0) App.searchIndex = function () {
    const idx = idx0();
    for (const r of S.all('achats_besoins')) idx.push({ label: 'Besoin · ' + (r.article || ''), detail: (r.unite || '') + ' · ' + (r.statut || ''), page: 'achats', table: 'achats_besoins', id: r.id, txt: U.norm([r.article, r.unite, r.demandeur, 'besoin achat'].join(' ')) });
    for (const r of S.all('materiel_durable')) idx.push({ label: (r.code || '') + ' · ' + (r.designation || ''), detail: 'Matériel durable · ' + (r.utilisateur || 'sans utilisateur'), page: 'achats', table: 'materiel_durable', id: r.id, txt: U.norm([r.code, r.designation, r.marque, r.numero_serie, r.utilisateur, 'matériel durable'].join(' ')) });
    return idx;
  };
  const go0 = App.go;
  App.go = function (page, hl) {
    if (page === 'achats' && hl && hl.table) P.achTab = { achats_besoins: 'besoins', prestataire_docs: 'circuit', achats_receptions: 'reception', materiel_durable: 'durable', achats_inventaires: 'stock' }[hl.table] || P.achTab;
    return go0.apply(this, arguments);
  };
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => ({ achats_besoins: 'Besoins d’achat', achats_receptions: 'Réceptions', achats_evaluations: 'Évaluations fournisseurs', achats_inventaires: 'Inventaires mensuels', achats_controles: 'Contrôles de fin de mois', materiel_durable: 'Matériel durable' })[t] || n0(t); }
})(window);
