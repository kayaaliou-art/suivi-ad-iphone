// Version 1.7 : prestataires, documents du PDG, flotte DC, annuaires, chauffeurs et personnel.
(function (G) {
  const P = G.Pages;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const dn = s => (U.isBlank(s) ? null : U.dn(s));
  const norm = s => U.norm(String(s || '')).trim();
  const digits = s => String(s || '').replace(/\D/g, '');
  const money = v => (U.num(v) ? U.fmtNum(v) + ' FCFA' : '');

  // ---------- Couleurs des nouveaux statuts ----------
  const TONES = { 'En attente': 'orange', 'Envoyé': 'blue', 'Reçu': 'blue', 'À payer': 'orange', 'Livré': 'green', 'Payé': 'green', 'Classé': 'green',
    'Active': 'green', 'Suspendue': 'orange', 'Perdue ou volée': 'red', 'Non attribuée': 'grey', 'Doublon': 'red', 'Sans titulaire': 'orange',
    'En poste': 'green', 'En congé': 'blue', 'Absent': 'orange', 'Parti': 'grey', 'sans expiration': 'green' };
  const tone0 = UI.tone;
  UI.tone = s => TONES[s] || tone0(s);

  // ---------- Listes ----------
  const TYPES_DOC = ['Bon de commande envoyé', 'Facture reçue', 'Bordereau de livraison', 'Devis reçu', 'PV de réception', 'Contrat ou avenant', 'Courrier', 'Autre'];
  const STATUTS_DOC = ['En attente', 'Envoyé', 'Reçu', 'À payer', 'Livré', 'Payé', 'Classé'];
  const DOC_FINI = ['Livré', 'Payé', 'Classé'];
  const DOCS_PDG = ['Carte nationale d’identité (CNI)', 'Passeport', 'Passeport diplomatique ou de service', 'Permis de conduire', 'Visa', 'Carte de séjour', 'Carte d’assurance maladie', 'Carte de vaccination (fièvre jaune)', 'Carte grise (véhicule personnel)', 'Acte de naissance', 'Certificat de nationalité', 'Casier judiciaire', 'Autre'];
  const POSTES = ['Chauffeur PDG', 'Chauffeur', 'Agent d’entretien', 'Agent de ménage', 'Cuisinière', 'Gardien', 'Jardinier', 'Autre'];
  const LIEUX = ['Domicile du PDG (Douala)', 'Appartement du PDG (Yaoundé)', 'Siège Douala', 'Agence Yaoundé', 'Autre'];
  const TYPES_SUIVI = ['Prime de panier', 'Heures sup. (soir)', 'Congé', 'Absence', 'Permission', 'Retard', 'Mission', 'Avance sur salaire', 'Prime', 'Observation'];
  const OPERATEURS = ['Orange', 'MTN', 'Nexttel', 'CAMTEL', 'Autre'];
  const STATUTS_LIGNE = ['Active', 'Suspendue', 'Perdue ou volée', 'Non attribuée'];
  const CAT_FLOTTE = ['Siège', 'Filiale', 'Station-service', 'Autre'];

  // Opérateur d’après le début du numéro (Cameroun)
  P.operateur = function (num) {
    const d = digits(num).replace(/^237/, '');
    if (d.length !== 9) return '';
    const p2 = d.slice(0, 2), p3 = Number(d.slice(0, 3));
    if (p2 === '69' || (p3 >= 655 && p3 <= 659) || (p3 >= 685 && p3 <= 689) || (p3 >= 640 && p3 <= 649)) return 'Orange';
    if (p2 === '67' || (p3 >= 650 && p3 <= 654) || (p3 >= 680 && p3 <= 684)) return 'MTN';
    if (p2 === '66') return 'Nexttel';
    if (p2 === '62' || p2 === '24' || p2 === '22') return 'CAMTEL';
    return '';
  };
  P.fmtTel = function (s) { const d = digits(s); return d.length === 9 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : String(s || '').trim(); };
  P.matchName = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
  P.prestNames = () => S.all('prestataires').map(r => r.nom).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'));

  // ================= CALCULS (urgences comprises) =================
  L.extraCompute = function (C, ev, T, X) {
    const jDocs = S.paramNum('jours_docs_pdg', 90);
    // Documents du PDG
    C.docsPdg = S.all('docs_pdg').map(r => {
      const d = dn(r.expire_le);
      const j = d === null ? null : d - T;
      const statut = U.isBlank(r.document) ? '' : (d === null ? (/naissance|nationalit/i.test(r.document) ? 'sans expiration' : 'à saisir') : (j < 0 ? 'EXPIRÉ' : (j <= jDocs ? 'RENOUVELER' : (j <= jDocs * 2 ? 'préparer' : 'OK'))));
      if (statut === 'EXPIRÉ' || statut === 'RENOUVELER') ev({ date: d, quoi: r.document + ' du PDG' + (r.numero ? ' (N° ' + r.numero + ')' : '') + ' : ' + (j < 0 ? 'expiré' : 'à renouveler'), statut, sujet: 'Documents du PDG', page: 'docs_pdg', table: 'docs_pdg', rowId: r.id, ord: 120, bloc: 1 });
      return { row: r, id: r.id, jours: j, statut };
    });
    // Documents des prestataires (BC envoyés, factures reçues…)
    C.prestDocs = S.all('prestataire_docs').map(r => {
      const e = dn(r.echeance);
      const fini = DOC_FINI.includes(r.statut);
      const etat = fini ? 'OK' : (e === null ? '' : (e < T ? 'EN RETARD' : (e - T <= X.jUrg ? 'bientôt' : 'à suivre')));
      if (!fini && e !== null && e - T <= X.horizon) ev({ date: e, quoi: (r.type || 'Document') + (r.numero ? ' N° ' + r.numero : '') + ' · ' + (r.prestataire || '') + (r.statut === 'À payer' ? ' : à payer' : (/commande/i.test(r.type || '') ? ' : livraison attendue' : '')), montant: r.montant, statut: e < T ? 'EN RETARD' : 'à suivre', sujet: 'Prestataires', page: 'prestataires', table: 'prestataire_docs', rowId: r.id, ord: 121, bloc: 1 });
      return { row: r, id: r.id, etat, jours: e === null ? null : e - T };
    });
    // Personnel : congés en cours, permis des chauffeurs
    const suivi = S.all('personnel_suivi');
    C.personnel = S.all('personnel').map(r => {
      const conge = suivi.find(s => s.personne === r.nom && /congé|permission|absence/i.test(s.type || '') && dn(s.du || s.date) !== null && dn(s.du || s.date) <= T && (dn(s.au) === null ? dn(s.du || s.date) === T : dn(s.au) >= T));
      const situation = r.statut === 'Parti' ? 'Parti' : (conge ? (/congé/i.test(conge.type) ? 'En congé' : 'Absent') : 'En poste');
      const pe = dn(r.permis_exp);
      const pj = pe === null ? null : pe - T;
      const permis = U.isBlank(r.permis_num) && pe === null ? '' : (pe === null ? 'à saisir' : (pj < 0 ? 'EXPIRÉ' : (pj <= X.jRenouv * 2 ? 'RENOUVELER' : 'OK')));
      if (r.statut !== 'Parti' && (permis === 'EXPIRÉ' || permis === 'RENOUVELER')) ev({ date: pe, quoi: 'Permis de conduire · ' + r.nom, statut: permis, sujet: 'Personnel', page: 'personnel', table: 'personnel', rowId: r.id, ord: 122, bloc: 2 });
      return { row: r, id: r.id, situation, conge, permis, permisJours: pj };
    });
    C.suivi = suivi.map(r => ({ row: r, id: r.id }));
    // Flotte : doublons et lignes sans titulaire
    const seen = new Map();
    for (const r of S.all('flotte')) { const d = digits(r.numero); if (d) seen.set(d, (seen.get(d) || 0) + 1); }
    C.flotte = S.all('flotte').map(r => {
      const d = digits(r.numero);
      const op = r.operateur || P.operateur(r.numero);
      const alerte = d && seen.get(d) > 1 ? 'Doublon' : (U.isBlank(r.titulaire) && r.statut !== 'Non attribuée' ? 'Sans titulaire' : '');
      return { row: r, id: r.id, op, alerte };
    });
  };

  // ================= DONNÉES DE DÉPART (une seule fois) =================
  const ensure0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure0();
    if (S.param('init_v17', '') === 'oui') return;
    App.step && App.step('Annuaires, flotte, prestataires et personnel…');
    let ann = [];
    try { ann = await fetch('annuaire-initial.json').then(r => r.json()); } catch (e) { ann = []; }
    if (!S.all('annuaire').length && ann.length) await S.batchInsert('annuaire', ann);
    if (!S.all('flotte').length) {
      const rows = [];
      for (const a of ann) for (const n of String(a.flotte || '').split('/').map(x => x.trim()).filter(x => digits(x).length >= 8)) {
        rows.push({ numero: P.fmtTel(n), titulaire: a.nom, fonction: a.fonction === 'Station-service' ? 'Téléphone de la station' : a.fonction, categorie: a.categorie, service: a.direction, ville: a.ville, operateur: P.operateur(n), statut: 'Active', ordre: rows.length + 1 });
      }
      if (rows.length) await S.batchInsert('flotte', rows);
    }
    if (!S.all('prestataires').length) {
      const base = [['CHANAS / GMC', 'Assurance des véhicules'], ['DIGEX', 'Domaine et hébergement du site web'], ['GSEC', 'Tracking et caméras des véhicules'], ['Onyx Manpower', 'Entretien des bureaux'], ['Orange', 'Flotte téléphonique et téléphone'], ['CAMWATER', 'Eau'], ['SOCADEL', 'Électricité'], ['CAMTEL', 'Internet'], ['CANAL+', 'Abonnements télévision']];
      await S.batchInsert('prestataires', base.map(([nom, activite], i) => ({ nom, activite, ordre: i + 1 })));
    }
    if (!S.all('personnel').length) {
      const re = /chauffeur|entretien|ménage|menage|cuisin|appartement|gardien/i;
      const rows = ann.filter(a => a.direction === 'Direction générale' && re.test(a.fonction || '')).map((a, i) => ({
        nom: a.nom, poste: /chauffeur pdg/i.test(a.fonction) ? 'Chauffeur PDG' : (/chauffeur/i.test(a.fonction) ? 'Chauffeur' : (/cuisin/i.test(a.fonction) ? 'Cuisinière' : (/ménage/i.test(a.fonction) ? 'Agent de ménage' : 'Agent d’entretien'))),
        lieu: /yaound/i.test(a.ville + ' ' + a.fonction) ? 'Appartement du PDG (Yaoundé)' : 'Domicile du PDG (Douala)', telephone: a.flotte || a.perso, statut: 'En poste', note: a.fonction, ordre: i + 1 }));
      if (rows.length) await S.batchInsert('personnel', rows);
    }
    if (!S.all('docs_pdg').length) {
      const pdg = (ann.find(a => /président directeur/i.test(a.fonction || '')) || {}).nom || 'PDG';
      await S.batchInsert('docs_pdg', ['Carte nationale d’identité (CNI)', 'Passeport', 'Permis de conduire', 'Visa', 'Carte d’assurance maladie', 'Carte de vaccination (fièvre jaune)'].map((d, i) => ({ document: d, titulaire: pdg, ordre: i + 1 })));
    }
    await S.setParam('init_v17', 'oui', 'Données de départ v1.7 chargées');
  };

  // ================= PRESTATAIRES =================
  P.ficheId = null;
  P.prestTab = 'liste';
  P.openFiche = function (nomOuId) {
    let r = typeof nomOuId === 'number' ? S.get('prestataires', nomOuId) : S.all('prestataires').find(x => P.matchName(x.nom, nomOuId));
    if (!r && typeof nomOuId === 'string' && nomOuId.trim()) {
      UI.confirm('Fiche prestataire', '« ' + nomOuId + ' » n’a pas encore de fiche. La créer ?').then(async ok => {
        if (!ok) return;
        const res = await S.insert('prestataires', { nom: nomOuId.trim(), ordre: S.all('prestataires').length + 1 });
        P.ficheId = res.id; App.go('prestataires');
      });
      return;
    }
    if (!r) return;
    P.ficheId = r.id;
    App.go('prestataires');
  };
  const docCols = (withPrest) => [
    { key: 'date_doc', label: 'Date', type: 'date' },
    { key: 'type', label: 'Type de document', options: TYPES_DOC, width: 150 },
    withPrest ? { key: 'prestataire', label: 'Prestataire', width: 150, cellCls: 'strong', options: () => P.prestNames() } : null,
    { key: 'numero', label: 'N°' },
    { key: 'objet', label: 'Objet', width: 220 },
    { key: 'projet', label: 'Projet ou service', options: () => [''].concat(S.all('projets').map(p => p.nom).filter(Boolean)) },
    { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
    { key: 'echeance', label: 'Échéance (livraison ou paiement)', type: 'date' },
    { key: 'statut', label: 'Statut', options: STATUTS_DOC, status: true },
    { key: 'etat', label: 'Suivi', calc: true, status: true, get: o => o.etat },
    { key: 'note', label: 'Note', type: 'longtext', width: 180 }
  ].filter(Boolean);
  CFG.prestDocs = (C, nom) => ({
    id: nom ? 'pdocs-fiche' : 'pdocs', table: 'prestataire_docs', title: nom ? 'Documents archivés' : 'Tous les documents archivés',
    rows: () => (nom ? C.prestDocs.filter(o => P.matchName(o.row.prestataire, nom)) : C.prestDocs).slice().sort((a, b) => String(b.row.date_doc || '').localeCompare(String(a.row.date_doc || ''))),
    statusKey: o => o.row.type, statusLabel: 'Tous les types',
    newRow: () => ({ prestataire: nom || '', date_doc: U.iso(U.todayReal()), statut: 'En attente', ordre: S.all('prestataire_docs').length + 1 }),
    help: nom ? 'Le bouton trombone de chaque ligne garde le scan du document.' : null,
    columns: docCols(!nom),
    actions: [{ label: 'Classé', icon: 'badge-check', text: 'Classer', title: 'Marquer comme livré, payé ou classé', show: o => !DOC_FINI.includes(o.row.statut), run: o => S.update('prestataire_docs', o.id, { statut: /facture/i.test(o.row.type || '') ? 'Payé' : (/commande/i.test(o.row.type || '') ? 'Livré' : 'Classé') }) }]
      .concat(nom ? [] : [{ label: 'Fiche', icon: 'contact-round', text: 'Fiche', title: 'Tout sur ce prestataire', run: o => P.openFiche(o.row.prestataire) }])
  });
  CFG.prestataires = C => ({
    id: 'prestataires', table: 'prestataires', title: 'Prestataires et fournisseurs',
    rows: () => S.all('prestataires').map(r => {
      const docs = C.prestDocs.filter(o => P.matchName(o.row.prestataire, r.nom));
      return { row: r, id: r.id, nDocs: docs.length, attente: docs.filter(o => !DOC_FINI.includes(o.row.statut)).length, retard: docs.filter(o => o.etat === 'EN RETARD').length };
    }),
    statusKey: o => o.row.activite, statusLabel: 'Toutes les activités',
    newRow: () => ({ ordre: S.all('prestataires').length + 1 }),
    rowClass: o => (o.retard ? 'row-red' : ''),
    columns: [
      { key: 'nom', label: 'Prestataire', width: 170, cellCls: 'strong' },
      { key: 'activite', label: 'Activité', width: 190 },
      { key: 'contact', label: 'Contact (nom)', width: 150 },
      { key: 'telephone', label: 'Téléphone' },
      { key: 'email', label: 'Email', width: 170 },
      { key: 'nDocs', label: 'Documents', calc: true, type: 'int', get: o => o.nDocs },
      { key: 'attente', label: 'En attente', calc: true, type: 'int', get: o => o.attente || '' },
      { key: 'adresse', label: 'Adresse', width: 160 },
      { key: 'niu', label: 'NIU' },
      { key: 'rccm', label: 'RCCM' },
      { key: 'banque', label: 'Banque, RIB' },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ],
    actions: [{ label: 'Fiche', icon: 'contact-round', text: 'Fiche', title: 'Tout sur ce prestataire', run: o => P.openFiche(o.id) }]
  });
  P.noterDoc = async function (nom, type) {
    const C = App.C;
    const cfg = CFG.prestDocs(C, null);
    cfg.newRow = () => ({ prestataire: nom || '', type: type || 'Bon de commande envoyé', date_doc: U.iso(U.todayReal()), statut: /facture/i.test(type || '') ? 'À payer' : 'En attente', ordre: S.all('prestataire_docs').length + 1 });
    const cols = cfg.columns.filter(c => !c.calc);
    const r = await S.undoable('Document archivé', () => UI.addForm(cfg, cols));
    if (r) { UI.toastUndo && UI.toastUndo('Document archivé : ajoute le scan avec le trombone'); UI.highlight = { table: 'prestataire_docs', id: r.id, scroll: true }; App.render(); }
  };
  P.prestataires = function (el, C) {
    const hl = UI.highlight;
    if (hl && hl.table === 'prestataires') { P.ficheId = hl.id; UI.highlight = null; }
    if (hl && hl.table === 'prestataire_docs') { const d = S.get('prestataire_docs', hl.id); const p = d && S.all('prestataires').find(x => P.matchName(x.nom, d.prestataire)); if (p) P.ficheId = p.id; }
    if (P.ficheId && S.get('prestataires', P.ficheId)) return P.fiche(el, C, S.get('prestataires', P.ficheId));
    P.ficheId = null;
    const cfg = CFG.prestataires(C), cfgD = CFG.prestDocs(C, null);
    P.head(el, 'Prestataires', 'Archive des bons de commande envoyés, des factures reçues et des bordereaux de livraison, avec leurs scans. Le bouton « Fiche » (ou la recherche en haut) donne tout sur un prestataire.', [
      { label: '＋ Créer un bon de commande prestation', primary: true, run: () => P.creerBC() },
      { label: '＋ Archiver un BC (scan)', run: () => P.noterDoc('', 'Bon de commande envoyé') },
      { label: '＋ Facture reçue', run: () => P.noterDoc('', 'Facture reçue') },
      { label: '＋ Bordereau de livraison', run: () => P.noterDoc('', 'Bordereau de livraison') },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: cfg, sheet: 'Prestataires' }, { cfg: cfgD, sheet: 'Documents' }], 'Prestataires') }
    ]);
    const D = C.prestDocs, an = String(C.year);
    const thisYear = D.filter(o => String(o.row.date_doc || '').startsWith(an));
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Prestataires', value: S.all('prestataires').length, sub: 'fiches' }),
      UI.kpi({ label: 'BC envoyés ' + an, value: thisYear.filter(o => /commande/i.test(o.row.type || '')).length, sub: money(U.sum(thisYear.filter(o => /commande/i.test(o.row.type || '')).map(o => o.row.montant))) }),
      UI.kpi({ label: 'Factures reçues ' + an, value: thisYear.filter(o => /facture/i.test(o.row.type || '')).length, sub: money(U.sum(thisYear.filter(o => /facture/i.test(o.row.type || '')).map(o => o.row.montant))) }),
      UI.kpi({ label: 'Bordereaux de livraison', value: D.filter(o => /bordereau/i.test(o.row.type || '')).length, sub: 'archivés' }),
      UI.kpi({ label: 'En attente', value: D.filter(o => !DOC_FINI.includes(o.row.statut)).length, sub: D.filter(o => o.etat === 'EN RETARD').length + ' en retard', tone: D.some(o => o.etat === 'EN RETARD') ? 'red' : (D.some(o => !DOC_FINI.includes(o.row.statut)) ? 'orange' : 'green') })
    ].join('');
    const tabs = [['liste', 'Prestataires (' + S.all('prestataires').length + ')'], ['docs', 'Documents archivés (' + D.length + ')']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, l]) => `<button class="tab ${P.prestTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.prestTab = b.dataset.tab; App.render(); });
    UI.grid(P.section(el, 'tab-body'), P.prestTab === 'docs' ? cfgD : cfg);
  };
  P.fiche = function (el, C, p) {
    const docs = C.prestDocs.filter(o => P.matchName(o.row.prestataire, p.nom));
    const contrats = C.contrats.filter(o => P.matchName(o.row.prestataire, p.nom));
    const factures = C.factures.filter(o => P.matchName(o.row.fournisseur, p.nom));
    const contacts = S.all('contacts').filter(r => [r.nom, r.rubrique, r.role, r.note].some(x => P.matchName(x, p.nom)) || contrats.some(c => c.row.note && r.nom && norm(c.row.note).includes(norm(r.nom).replace(/^(m|mme)\.?\s+/, ''))));
    const pj = S.all('pieces_jointes').filter(x => (x.table_name === 'prestataires' && x.row_id === p.id) || (x.table_name === 'prestataire_docs' && docs.some(d => d.id === x.row_id)) || (x.table_name === 'contrats' && contrats.some(c => c.id === x.row_id)));
    P.head(el, p.nom, esc(p.activite || 'Activité à préciser') + (p.telephone ? ' · ' + esc(p.telephone) : '') + (p.email ? ' · ' + esc(p.email) : ''), [
      { label: '← Tous les prestataires', run: () => { P.ficheId = null; App.render(); } },
      { label: '＋ Créer un bon de commande prestation', primary: true, run: () => P.creerBC(p.nom) },
      { label: '＋ Ajouter un document', run: () => P.noterDoc(p.nom, 'Bon de commande envoyé') },
      { label: 'Modifier la fiche', run: () => P.editPrest(p) },
      { label: '🖨 Imprimer la fiche', run: () => UI.printNode('Fiche prestataire · ' + p.nom, el) }
    ]);
    const sum = re => U.sum(docs.filter(o => re.test(o.row.type || '')).map(o => o.row.montant));
    const n = re => docs.filter(o => re.test(o.row.type || '')).length;
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'BC envoyés', value: n(/commande/i), sub: money(sum(/commande/i)) }),
      UI.kpi({ label: 'Factures reçues', value: n(/facture/i), sub: money(sum(/facture/i)) }),
      UI.kpi({ label: 'Bordereaux de livraison', value: n(/bordereau/i), sub: 'archivés' }),
      UI.kpi({ label: 'En attente', value: docs.filter(o => !DOC_FINI.includes(o.row.statut)).length, sub: docs.filter(o => o.etat === 'EN RETARD').length + ' en retard', tone: docs.some(o => o.etat === 'EN RETARD') ? 'red' : '' }),
      UI.kpi({ label: 'Contrats', value: contrats.length, sub: contrats.map(c => c.statut).filter(Boolean).join(' · ') || '—', go: contrats.length ? 'contrats' : null }),
      UI.kpi({ label: 'Pièces jointes', value: pj.length, sub: 'scans et fichiers' })
    ].join('');
    const two = P.section(el, 'two');
    const info = P.card(two, 'Identité', 'grow1');
    const line = (l, v) => v ? `<tr><td class="muted">${esc(l)}</td><td>${esc(v)}</td></tr>` : '';
    info.innerHTML = `<table class="mini-t fiche-t">${line('Activité', p.activite)}${line('Contact', p.contact)}${line('Téléphone', p.telephone)}${line('Email', p.email)}${line('Adresse', p.adresse)}${line('NIU', p.niu)}${line('RCCM', p.rccm)}${line('Banque, RIB', p.banque)}${line('Note', p.note)}</table>
      ${[p.contact, p.telephone, p.email, p.adresse, p.niu].some(Boolean) ? '' : '<p class="help">Complète la fiche avec « Modifier la fiche ».</p>'}
      <div class="fiche-pj">${UI.attachBtn('prestataires', p.id)} <span class="help">Scans de la fiche (attestation, RCCM, NIU, RIB…)</span></div>`;
    const pjb = info.querySelector('[data-pj]'); if (pjb) pjb.onclick = () => UI.attachments('prestataires', p.id, p.nom);
    const eye = info.querySelector('[data-eye]'); if (eye) eye.onclick = e => { e.stopPropagation(); UI.attachMenu(eye, 'prestataires', p.id); };
    const side = P.card(two, 'Tous les scans (' + pj.length + ')', 'grow1');
    side.innerHTML = pj.length ? `<div class="scan-l">${pj.map(x => `<button class="pj-it" data-open="${x.id}">${UI.lu(/\.(png|jpe?g|gif|bmp|webp|tiff?)$/i.test(x.nom) ? 'file-image' : 'file-text')}<span><b>${esc(x.nom)}</b><small>${esc(x.table_name === 'prestataire_docs' ? ((S.get('prestataire_docs', x.row_id) || {}).type || 'Document') + ' ' + ((S.get('prestataire_docs', x.row_id) || {}).numero || '') : (x.table_name === 'contrats' ? 'Contrat' : 'Fiche'))} · ${U.fmtDate(x.ajoute_le)}</small></span>${UI.lu('external-link', 'go')}</button>`).join('')}</div>` : '<p class="help">Aucun scan pour l’instant. Le trombone de chaque document en ajoute.</p>';
    side.querySelectorAll('[data-open]').forEach(b => b.onclick = () => UI.openAttachment(Number(b.dataset.open)));
    UI.grid(P.section(el), CFG.prestDocs(C, p.nom));
    if (contrats.length || factures.length || contacts.length) {
      const lk = P.section(el, 'two');
      if (contrats.length) {
        const c = P.card(lk, 'Contrats', 'grow1');
        c.innerHTML = `<table class="mini-t">${contrats.map(o => `<tr class="link" data-hl="contrats:${o.id}"><td><b>${esc(o.row.objet || '')}</b><br><small class="muted">${esc([o.row.type, o.row.periodicite, o.row.montant].filter(Boolean).join(' · '))}</small></td><td class="nowrap">${o.fin ? 'fin ' + U.fmtDate(U.iso(o.fin)) : ''}</td><td>${UI.chip(o.statut)}</td></tr>`).join('')}</table>`;
      }
      if (factures.length) {
        const c = P.card(lk, 'Factures mensuelles', 'grow1');
        c.innerHTML = `<table class="mini-t">${factures.map(o => `<tr class="link" data-hl="factures:${o.id}"><td><b>${esc(o.row.ligne || '')}</b></td><td class="num">${U.fmtNum(o.row.montant)}</td><td class="nowrap">${o.row.jour_limite ? 'avant le ' + o.row.jour_limite : ''}</td><td>${UI.chip(o.statut)}</td></tr>`).join('')}</table>`;
      }
      if (contacts.length) {
        const c = P.card(lk, 'Contacts', 'grow1');
        c.innerHTML = `<table class="mini-t">${contacts.map(r => `<tr class="link" data-hl="contacts:${r.id}"><td><b>${esc(r.nom || '')}</b><br><small class="muted">${esc(r.role || '')}</small></td><td class="nowrap">${esc(r.telephone || '')}</td></tr>`).join('')}</table>`;
      }
      lk.querySelectorAll('[data-hl]').forEach(x => x.onclick = () => { const [t, id] = x.dataset.hl.split(':'); App.go(t, { table: t, id: Number(id) }); });
    }
    P.bindGo(el);
  };
  P.editPrest = async function (p) {
    const f = [['nom', 'Nom du prestataire', true], ['activite', 'Activité'], ['contact', 'Contact (nom)'], ['telephone', 'Téléphone'], ['email', 'Email'], ['adresse', 'Adresse'], ['niu', 'NIU'], ['rccm', 'RCCM'], ['banque', 'Banque, RIB']].map(([key, label, required]) => ({ key, label, type: 'text', required, value: p[key] || '' }))
      .concat([{ key: 'note', label: 'Note', type: 'longtext', value: p.note || '' }]);
    const r = await UI.modal('Fiche · ' + p.nom, UI.formHtml(f), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!r) return;
    await UI.act('Fiche prestataire', () => S.update('prestataires', p.id, r), 'Fiche enregistrée');
  };
  // Bouton « Fiche » sur les contrats et les factures
  const withFiche = (name, key) => {
    const f0 = CFG[name];
    if (!f0) return;
    CFG[name] = function () { const c = f0.apply(this, arguments); c.actions = (c.actions || []).concat([{ label: 'Fiche', icon: 'contact-round', text: 'Fiche', title: 'Fiche du prestataire', run: o => P.openFiche(o.row[key]) }]); return c; };
  };
  withFiche('contrats', 'prestataire');

  // ================= DOCUMENTS DU PDG =================
  CFG.docsPdg = C => ({
    id: 'docs_pdg', table: 'docs_pdg', title: 'Pièces et documents du PDG', rows: () => C.docsPdg, statusKey: o => o.statut,
    newRow: () => ({ titulaire: (S.all('docs_pdg')[0] || {}).titulaire || '', ordre: S.all('docs_pdg').length + 1 }),
    rowClass: o => (o.statut === 'EXPIRÉ' ? 'row-red' : ''),
    columns: [
      { key: 'document', label: 'Document', width: 210, cellCls: 'strong', options: () => DOCS_PDG },
      { key: 'titulaire', label: 'Titulaire' },
      { key: 'numero', label: 'Numéro' },
      { key: 'delivre_le', label: 'Délivré le', type: 'date' },
      { key: 'expire_le', label: 'Expire le', type: 'date' },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'lieu', label: 'Lieu de délivrance' },
      { key: 'original', label: 'Original rangé où ?', width: 160 },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });
  P.docs_pdg = function (el, C) {
    const cfg = CFG.docsPdg(C), D = C.docsPdg.filter(o => o.row.document);
    const j = S.paramNum('jours_docs_pdg', 90);
    P.head(el, 'Documents du PDG', `CNI, passeport, permis, visas… Un document passe « RENOUVELER » ${j} jours avant son expiration et apparaît dans les urgences. Le trombone garde le scan, l’œil l’ouvre.`, [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Documents du PDG') }]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Documents suivis', value: D.length }),
      UI.kpi({ label: 'À jour', value: D.filter(o => o.statut === 'OK' || o.statut === 'sans expiration').length, tone: 'green' }),
      UI.kpi({ label: 'À préparer', value: D.filter(o => o.statut === 'préparer').length, sub: 'dans moins de ' + (j * 2) + ' jours', tone: D.some(o => o.statut === 'préparer') ? 'orange' : '' }),
      UI.kpi({ label: 'À renouveler', value: D.filter(o => o.statut === 'RENOUVELER').length, sub: 'dans moins de ' + j + ' jours', tone: D.some(o => o.statut === 'RENOUVELER') ? 'red' : '' }),
      UI.kpi({ label: 'Expirés', value: D.filter(o => o.statut === 'EXPIRÉ').length, tone: D.some(o => o.statut === 'EXPIRÉ') ? 'red' : 'green' }),
      UI.kpi({ label: 'Date manquante', value: D.filter(o => o.statut === 'à saisir').length, sub: 'expiration à saisir' })
    ].join('');
    UI.grid(P.section(el), cfg);
  };

  // ================= FLOTTE DC =================
  CFG.flotte = C => ({
    id: 'flotte', table: 'flotte', title: 'Lignes de la flotte téléphonique', rows: () => C.flotte, statusKey: o => o.row.categorie, statusLabel: 'Toutes les catégories',
    newRow: () => ({ statut: 'Active', categorie: 'Siège', ordre: S.all('flotte').length + 1 }),
    rowClass: o => (o.alerte === 'Doublon' ? 'row-red' : ''),
    columns: [
      { key: 'numero', label: 'Numéro', cellCls: 'strong nowrap' },
      { key: 'titulaire', label: 'Titulaire', width: 190 },
      { key: 'fonction', label: 'Fonction', width: 200 },
      { key: 'categorie', label: 'Catégorie', options: CAT_FLOTTE },
      { key: 'service', label: 'Direction ou district', width: 170 },
      { key: 'ville', label: 'Ville' },
      { key: 'operateur', label: 'Opérateur', options: OPERATEURS, render: (o, v) => esc(v || o.op || '') },
      { key: 'forfait', label: 'Forfait' },
      { key: 'montant', label: 'Coût mensuel', type: 'money' },
      { key: 'statut', label: 'Statut', options: STATUTS_LIGNE, status: true },
      { key: 'alerte', label: 'Contrôle', calc: true, status: true, get: o => o.alerte },
      { key: 'attribue_le', label: 'Attribuée le', type: 'date' },
      { key: 'sim', label: 'N° SIM' },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });
  P.syncFlotte = async function () {
    const have = new Set(S.all('flotte').map(r => digits(r.numero)));
    const rows = [];
    for (const a of S.all('annuaire')) for (const n of String(a.flotte || '').split('/').map(x => x.trim()).filter(x => digits(x).length >= 8)) {
      if (have.has(digits(n))) continue;
      have.add(digits(n));
      rows.push({ numero: P.fmtTel(n), titulaire: a.nom, fonction: a.fonction, categorie: a.categorie, service: a.direction, ville: a.ville, operateur: P.operateur(n), statut: 'Active', ordre: S.all('flotte').length + rows.length + 1 });
    }
    if (!rows.length) { UI.toast('La flotte contient déjà tous les numéros des annuaires', 'ok'); return; }
    await S.undoable('Flotte mise à jour', () => S.batchInsert('flotte', rows));
    UI.toastUndo ? UI.toastUndo(rows.length + ' ligne(s) ajoutée(s) depuis les annuaires') : UI.toast(rows.length + ' ligne(s) ajoutée(s)', 'ok');
    App.render();
  };
  P.flotte = function (el, C) {
    const cfg = CFG.flotte(C), F = C.flotte;
    const act = F.filter(o => o.row.statut === 'Active');
    const op = n => act.filter(o => (o.row.operateur || o.op) === n).length;
    P.head(el, 'Flotte DC', 'Toutes les lignes de la flotte téléphonique : siège, filiales et stations-service. L’opérateur se déduit du numéro. Les doublons sont signalés en rouge.', [
      { label: 'Compléter depuis les annuaires', run: () => P.syncFlotte() },
      { label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Flotte DC') }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Lignes', value: F.length, sub: act.length + ' active(s)' }),
      UI.kpi({ label: 'Siège et filiales', value: F.filter(o => o.row.categorie === 'Siège' || o.row.categorie === 'Filiale').length }),
      UI.kpi({ label: 'Stations-service', value: F.filter(o => o.row.categorie === 'Station-service').length }),
      UI.kpi({ label: 'Opérateurs', value: op('Orange') + ' / ' + op('MTN'), sub: 'Orange / MTN' + (op('Nexttel') + op('CAMTEL') ? ' · autres ' + (op('Nexttel') + op('CAMTEL')) : '') }),
      UI.kpi({ label: 'Coût mensuel', value: U.fmtNum(U.sum(act.map(o => U.n0(o.row.montant) || U.n0(o.row.credit)))), sub: 'FCFA, lignes actives' }),
      UI.kpi({ label: 'À vérifier', value: F.filter(o => o.alerte).length, sub: 'doublons ou sans titulaire', tone: F.some(o => o.alerte === 'Doublon') ? 'red' : (F.some(o => o.alerte) ? 'orange' : 'green') })
    ].join('');
    UI.grid(P.section(el), cfg);
  };

  // ================= CONTACTS : SIÈGE, STATIONS, UTILES =================
  P.contTab = 'siege';
  CFG.annuaire = (C, cat) => ({
    id: 'annuaire-' + cat, table: 'annuaire', title: cat === 'stations' ? 'Stations-service du réseau' : 'Annuaire du siège et des filiales',
    rows: () => S.all('annuaire').filter(r => cat === 'stations' ? r.categorie === 'Station-service' : r.categorie !== 'Station-service').map(r => ({ row: r, id: r.id })).sort((a, b) => (a.row.ordre || 0) - (b.row.ordre || 0)),
    statusKey: o => o.row.direction, statusLabel: cat === 'stations' ? 'Tous les districts' : 'Toutes les directions',
    newRow: () => (cat === 'stations' ? { categorie: 'Station-service', fonction: 'Station-service', direction: 'District Douala', ordre: S.all('annuaire').length + 1 } : { categorie: 'Siège', ordre: S.all('annuaire').length + 1 }),
    columns: (cat === 'stations' ? [
      { key: 'nom', label: 'Station-service', width: 200, cellCls: 'strong' },
      { key: 'direction', label: 'District', options: () => [...new Set(['District Douala', 'District Yaoundé'].concat(S.all('annuaire').filter(r => r.categorie === 'Station-service').map(r => r.direction).filter(Boolean)))] },
      { key: 'ville', label: 'Ville' },
      { key: 'flotte', label: 'N° flotte', cellCls: 'nowrap' },
      { key: 'perso', label: 'Autre numéro', cellCls: 'nowrap' },
      { key: 'email', label: 'Email', width: 180 },
      { key: 'note', label: 'Gérant, note', type: 'longtext', width: 200 }
    ] : [
      { key: 'nom', label: 'Noms et prénoms', width: 220, cellCls: 'strong' },
      { key: 'fonction', label: 'Fonction', width: 240 },
      { key: 'direction', label: 'Direction', width: 180, options: () => [...new Set(S.all('annuaire').filter(r => r.categorie !== 'Station-service').map(r => r.direction).filter(Boolean))] },
      { key: 'categorie', label: 'Catégorie', options: ['Siège', 'Filiale'] },
      { key: 'ville', label: 'Ville' },
      { key: 'flotte', label: 'N° flotte', cellCls: 'nowrap' },
      { key: 'perso', label: 'N° personnel', cellCls: 'nowrap' },
      { key: 'email', label: 'Email', width: 200 },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ])
  });
  P.contacts = function (el, C) {
    const nS = S.all('annuaire').filter(r => r.categorie === 'Station-service').length;
    const nA = S.all('annuaire').length - nS;
    const tabs = [['siege', 'Siège et filiales (' + nA + ')'], ['stations', 'Stations-service (' + nS + ')'], ['utiles', 'Contacts utiles (' + S.all('contacts').length + ')']];
    const cfg = P.contTab === 'utiles' ? CFG.contacts(C) : CFG.annuaire(C, P.contTab);
    P.head(el, 'Contacts', 'Annuaires téléphoniques de Downstream Consulting (siège, filiales, stations-service) et contacts utiles. La recherche en haut trouve un nom, une fonction ou un numéro.', [
      { label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Contacts') },
      { label: 'Flotte DC', run: () => App.go('flotte') }
    ]);
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, l]) => `<button class="tab ${P.contTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.contTab = b.dataset.tab; App.render(); });
    UI.grid(P.section(el, 'tab-body'), cfg);
  };

  // ================= CHAUFFEURS ET PERSONNEL DU PDG =================
  P.persTab = 'equipe';
  P.hsMois = null;
  CFG.personnel = C => ({
    id: 'personnel', table: 'personnel', title: 'Chauffeurs et personnel de maison', rows: () => C.personnel, statusKey: o => o.row.poste, statusLabel: 'Tous les postes',
    newRow: () => ({ statut: 'En poste', ordre: S.all('personnel').length + 1 }),
    columns: [
      { key: 'nom', label: 'Nom', width: 200, cellCls: 'strong' },
      { key: 'poste', label: 'Poste', options: POSTES },
      { key: 'lieu', label: 'Lieu de travail', options: LIEUX },
      { key: 'telephone', label: 'Téléphone', cellCls: 'nowrap' },
      { key: 'mention_memo', label: 'Mention sur le mémo', width: 150 },
      { key: 'situation', label: 'Aujourd’hui', calc: true, status: true, get: o => o.situation },
      { key: 'vehicule', label: 'Véhicule confié', options: () => [''].concat(S.all('vehicules').map(v => v.nom).filter(Boolean)) },
      { key: 'embauche', label: 'Entrée le', type: 'date' },
      { key: 'permis_num', label: 'N° permis' },
      { key: 'permis_exp', label: 'Permis valable jusqu’au', type: 'date' },
      { key: 'permis', label: 'Permis', calc: true, status: true, get: o => o.permis },
      { key: 'statut', label: 'Statut', options: ['En poste', 'Parti'] },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });
  CFG.suivi = C => ({
    id: 'personnel_suivi', table: 'personnel_suivi', title: 'Journal : primes de panier, congés, absences, avances', rows: () => C.suivi.slice().sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || ''))),
    statusKey: o => o.row.type, statusLabel: 'Tous les types',
    newRow: () => ({ date: U.iso(U.todayReal()), type: 'Prime de panier', journees: 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'personne', label: 'Personne', width: 190, cellCls: 'strong', options: () => S.all('personnel').filter(r => r.statut !== 'Parti').map(r => r.nom) },
      { key: 'type', label: 'Type', options: TYPES_SUIVI, width: 150 },
      { key: 'journees', label: 'Journée(s)', type: 'number', dec: 1, title: '1 = journée entière, 0,5 = demi-journée' },
      { key: 'du', label: 'Du', type: 'date' },
      { key: 'au', label: 'Au', type: 'date' },
      { key: 'heures', label: 'Heures', type: 'number', dec: 1 },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
      { key: 'note', label: 'Motif, note', type: 'longtext', width: 220 }
    ]
  });
  const moisIso = () => P.hsMois || U.iso(U.todayReal()).slice(0, 7);
  // Primes de panier : une ligne par chauffeur et par jour, 1 journée ou ½ journée.
  // Les anciennes lignes « Heures sup. » comptent aussi (1 journée, ou ½ si moins de 5 h).
  const estPanier = r => /panier|heures sup/i.test(r.type || '');
  P.journees = r => { const j = U.num(r.journees); if (j !== null) return j; const h = U.num(r.heures); return (G.L.formuleOu || ((i, v, r) => r))('panier_journee', { heures: h || 0 }, h !== null && h > 0 && h < 5 ? 0.5 : 1); };
  // v64 (03/11) : la fiche se fait avant le 25 ; les jours après le 25 (réglable) comptent dans le mémo du mois suivant.
  // Une prime peut aussi être reportée à la main (colonne mois_memo = mois du mémo, AAAA-MM).
  if (G.L.PARAMS && !G.L.PARAMS.some(p => p.cle === 'panier_jour_coupure')) G.L.PARAMS.push({ cle: 'panier_jour_coupure', libelle: 'Primes de panier : les jours après le … du mois comptent dans le mémo du mois suivant (0 = pas de report)', def: 25, type: 'number', groupe: 'Moyens généraux' });
  const moisSuivant = m => { const [y, mo] = m.split('-').map(Number); return U.iso(U.make(y, mo + 1, 1)).slice(0, 7); };
  P.panierMoisSuivant = moisSuivant;
  P.panierCoupure = () => { const v = U.num(S.param('panier_jour_coupure', 25)); return v === null ? 25 : v; };
  P.panierMoisAuto = r => { const d = String(r.date || ''); if (d.length < 7) return ''; const m = d.slice(0, 7), j = Number(d.slice(8, 10)) || 0; const c = P.panierCoupure(); return c > 0 && j > c ? moisSuivant(m) : m; };
  P.panierMois = r => (r.mois_memo && /^\d{4}-\d{2}$/.test(r.mois_memo) ? r.mois_memo : P.panierMoisAuto(r));
  const hsRows = (mois) => S.all('personnel_suivi').filter(r => estPanier(r) && P.panierMois(r) === mois);
  P.chauffeurs = () => S.all('personnel').filter(r => /chauffeur/i.test(r.poste || '') && r.statut !== 'Parti').sort((a, b) => (U.n0(a.ordre) - U.n0(b.ordre)) || String(a.nom).localeCompare(String(b.nom), 'fr'));
  P.hsSynthese = function (mois) {
    const rows = hsRows(mois);
    const ch = P.chauffeurs();
    const noms = [...new Set(ch.map(r => r.nom).concat(rows.map(r => r.personne).filter(Boolean)))];
    return noms.map(nom => {
      const p = ch.find(r => r.nom === nom) || S.all('personnel').find(r => r.nom === nom) || {};
      const l = rows.filter(r => r.personne === nom).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const lignes = l.map(r => ({ id: r.id, date: r.date, j: P.journees(r), autreMois: String(r.date || '').slice(0, 7) !== mois, manuel: !!r.mois_memo, precision: r.note && !/^(samedi|dimanche|week-end)$/i.test(r.note.trim()) ? r.note : '' }));
      return { nom, mention: p.mention_memo || '', lignes, total: U.sum(lignes.map(x => x.j)), jours: lignes.length, dates: lignes.map(x => U.fmtDate(x.date).slice(0, 5) + ' (' + P.fmtJ(x.j) + ')').join(', ') };
    });
  };
  P.moisLabel = mois => { const [y, m] = mois.split('-').map(Number); const n = U.MOIS_LONG[m - 1]; return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + y; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  P.fmtJ = j => (j === 1 ? '01' : U.fmtNum(j, j % 1 ? 1 : 0).replace('.', ','));
  P.fmtTotal = t => U.fmtNum(t, t % 1 ? 1 : 0).replace('.', ',');
  P.jourLong = iso => { const d = U.dn(iso); if (d === null) return ''; const t = U.ymd(d); return U.JOURS[U.weekday(d)] + ' ' + t.d + ' ' + cap(U.MOIS_LONG[t.m - 1]) + ' ' + t.y; };
  // Réglages du mémo (gardés d’un mois à l’autre)
  const MEMO = [
    ['memo_de', 'De (initiateur)', 'Attaché de Direction, Resp. Moyens Généraux et des RP /intérim'],
    ['memo_a', 'À (destinataire principal)', 'CDFC'],
    ['memo_copies', 'Copies (divers concernés)', 'PDG, DGA, DRHJ, DFC'],
    ['memo_objet', 'Objet', 'Prime de panier des chauffeurs'],
    ['memo_bonjour', 'Formule d’appel', 'Bonjour,'],
    ['memo_signataire', 'Signataire', 'Ton nom'],
    ['memo_fonction', 'Fonction du signataire', 'Attaché de Direction, Responsable des Moyens Généraux et des Relations publiques /intérim']
  ];
  const memoVal = k => { const m = MEMO.find(x => x[0] === k); return S.param(k, m ? m[2] : ''); };
  const dateMemoDefaut = mois => { const [y, m] = mois.split('-').map(Number); return U.iso(U.make(y, m + 1, 1)); };
  P.memoHtml = function (mois, dateMemo) {
    const syn = P.hsSynthese(mois);
    const dm = U.dn(dateMemo || dateMemoDefaut(mois));
    const t = U.ymd(dm);
    const [y, m] = mois.split('-').map(Number);
    const ligne = (lab, v, it) => `<tr><td><b>${esc(lab)} :</b> ${it ? '<i>' + esc(v) + '</i>' : esc(v)}</td></tr>`;
    const corps = syn.map(s => {
      const nom = `<b>${esc(s.nom)}</b>${s.mention ? '<br><b>(' + esc(s.mention.replace(/^\(|\)$/g, '')) + ')</b>' : ''}`;
      if (!s.lignes.length) return `<tr><td class="mn">${nom}</td><td class="c">/</td><td class="c">/</td><td class="c">/</td></tr>`;
      return s.lignes.map((x, i) => `<tr>${i === 0 ? `<td class="mn" rowspan="${s.lignes.length}">${nom}</td>` : ''}<td>${esc(P.jourLong(x.date))}${x.precision ? '<br>(' + esc(x.precision.replace(/^\(|\)$/g, '')) + ')' : ''}</td><td class="c">${P.fmtJ(x.j)}</td>${i === 0 ? `<td class="c tj" rowspan="${s.lignes.length}"><b>${P.fmtTotal(s.total)}</b></td>` : ''}</tr>`).join('');
    }).join('');
    return `<div class="memo">
      <img class="doc-logo" src="img/logo-dc.png" alt="Downstream Consulting S.A.">
      <div class="memo-t">MEMO</div>
      <table class="memo-h">${ligne('Date', 'le ' + String(t.d).padStart(2, '0') + ' ' + U.MOIS_LONG[t.m - 1] + ' ' + t.y, true)}${ligne('De (initiateur)', memoVal('memo_de'), true)}${ligne('A (destinataire principal)', memoVal('memo_a'))}${ligne('Copies : (divers concernés)', memoVal('memo_copies'))}<tr><td class="obj"><b>Objet :</b>&nbsp; <b>${esc(memoVal('memo_objet'))}</b></td></tr></table>
      <p class="memo-b"><b>${esc(memoVal('memo_bonjour'))}</b></p>
      <p>Veuillez trouver ci-dessous les journées de travail supplémentaires des chauffeurs pour le mois de <b>${U.MOIS_LONG[m - 1]} ${y}</b>.</p>
      <table class="memo-g"><thead><tr><th>NOMS ET PRÉNOMS</th><th>DATE</th><th>JOURNÉE</th><th>TOTAL JOURNEES</th></tr></thead><tbody>${corps || '<tr><td colspan="4" class="c">Aucun chauffeur dans la liste du personnel</td></tr>'}</tbody></table>
      <div class="memo-sig"><b>${esc(memoVal('memo_signataire'))}</b><div class="memo-sp"></div><small>${esc(memoVal('memo_fonction'))}</small></div>
    </div>`;
  };
  // Bouton Imprimer : on vérifie l’en-tête puis on imprime le mémo du mois
  P.ficheHS = async function (mois) {
    const html = UI.formHtml([{ key: 'mois', label: 'Mois', type: 'text', value: mois, help: 'AAAA-MM, par exemple 2026-06' }, { key: 'date_memo', label: 'Date du mémo', type: 'date', value: dateMemoDefaut(mois) }]
      .concat(MEMO.map(([k, l]) => ({ key: k, label: l, type: 'text', value: memoVal(k), full: k === 'memo_fonction' || k === 'memo_de' }))));
    const r = await UI.modal('Imprimer le mémo des primes de panier', html, [{ label: 'Annuler', value: null }, { label: 'Imprimer', value: 'form', primary: true }], { wide: true });
    if (!r) return;
    const mo = /^\d{4}-\d{2}$/.test(String(r.mois || '').trim()) ? r.mois.trim() : mois;
    for (const [k] of MEMO) if (r[k] !== undefined && (r[k] || '') !== memoVal(k)) await S.setParam(k, r[k] || '', 'Mémo prime de panier');
    UI.printDoc('Mémo prime de panier des chauffeurs · ' + P.moisLabel(mo), P.memoHtml(mo, r.date_memo), true);
    if (P.fitA4) P.fitA4(); else { const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print'); }
  };
  // Noter les journées : une ou deux dates, et pour chaque chauffeur 1 journée ou ½ journée
  P.noterWeekend = async function () {
    const T = U.todayReal();
    const w = U.weekdayMon(T);
    const sat = w === 6 ? T : (w === 7 ? T - 1 : T - w - 1);
    const ch = P.chauffeurs();
    if (!ch.length) { UI.toast('Ajoute d’abord les chauffeurs dans l’onglet Équipe', 'err'); return; }
    const sel = (n) => `<select name="${n}"><option value="">—</option><option value="1">1 journée</option><option value="0.5">½ journée</option></select>`;
    const html = `<div class="form"><label class="fld"><span>1er jour</span><input type="date" name="d1" value="${U.iso(sat)}"></label><label class="fld"><span>2e jour (facultatif)</span><input type="date" name="d2" value="${U.iso(sat + 1)}"></label>
      <label class="fld full"><span>Précision (facultatif, ex. entre 18h - 3h)</span><input type="text" name="note" value=""></label></div>
      <table class="evlist pn-t"><thead><tr><th>Chauffeur</th><th>1er jour</th><th>2e jour</th></tr></thead><tbody>${ch.map((c, i) => `<tr><td><b>${esc(c.nom)}</b> <small class="muted">${esc(c.mention_memo || c.poste || '')}</small></td><td>${sel('a' + i)}</td><td>${sel('b' + i)}</td></tr>`).join('')}</tbody></table>
      <p class="help">Laisse « — » quand le chauffeur n’a pas travaillé ce jour-là.</p>`;
    const r = await UI.modal('Noter des primes de panier', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }], { wide: true });
    if (!r) return;
    const rows = [];
    ch.forEach((c, i) => {
      [['d1', 'a'], ['d2', 'b']].forEach(([dk, pk]) => {
        const j = U.num(r[pk + i]);
        if (j && r[dk]) rows.push({ date: r[dk], personne: c.nom, type: 'Prime de panier', journees: j, note: r.note || null });
      });
    });
    if (!rows.length) { UI.toast('Rien à enregistrer'); return; }
    const dup = rows.filter(x => S.all('personnel_suivi').some(s => estPanier(s) && s.personne === x.personne && s.date === x.date));
    if (dup.length && !(await UI.confirm('Déjà noté', dup.map(x => x.personne + ' le ' + U.fmtDate(x.date)).join(', ') + ' : déjà dans le journal. Ajouter quand même ?'))) return;
    await S.undoable('Primes de panier', () => S.batchInsert('personnel_suivi', rows));
    UI.toastUndo ? UI.toastUndo(rows.length + ' journée(s) notée(s)') : UI.toast('Primes de panier notées', 'ok');
    App.render();
  };
  P.personnel = function (el, C) {
    const cfgE = CFG.personnel(C), cfgJ = CFG.suivi(C);
    const mois = moisIso();
    const syn = P.hsSynthese(mois);
    const pers = C.personnel.filter(o => o.row.statut !== 'Parti');
    const T = C.today;
    const d25 = U.dn(mois + '-25');
    const tot = U.sum(syn.map(s => s.total));
    P.head(el, 'Chauffeurs et personnel du PDG', 'Chauffeurs, agents d’entretien et de ménage, cuisinière. Le journal garde les primes de panier (1 journée ou ½ journée), congés, absences et avances. Le mémo du mois se prépare tout seul.', [
      { label: '＋ Prime de panier', primary: true, run: () => P.noterWeekend() },
      { label: '🖨 Mémo du mois', run: () => P.ficheHS(mois) },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: cfgE, sheet: 'Personnel' }, { cfg: cfgJ, sheet: 'Journal' }], 'Personnel du PDG') }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Personnel en poste', value: pers.length, sub: pers.filter(o => /chauffeur/i.test(o.row.poste || '')).length + ' chauffeur(s) · ' + pers.filter(o => !/chauffeur/i.test(o.row.poste || '')).length + ' maison' }),
      UI.kpi({ label: 'En congé ou absent', value: pers.filter(o => o.situation !== 'En poste').length, sub: 'aujourd’hui', tone: pers.some(o => o.situation !== 'En poste') ? 'orange' : 'green' }),
      UI.kpi({ label: 'Primes de panier ' + P.moisLabel(mois), value: P.fmtTotal(tot) + ' j', sub: syn.filter(s => s.total).length + ' chauffeur(s)' }),
      UI.kpi({ label: 'Mémo des primes', value: d25 === null ? '' : U.fmtDate(U.iso(d25)).slice(0, 5), sub: d25 === null ? '' : (d25 < T ? 'date passée ce mois' : 'dans ' + (d25 - T) + ' jour(s)'), tone: d25 !== null && d25 >= T && d25 - T <= 3 ? 'orange' : '' }),
      UI.kpi({ label: 'Permis à renouveler', value: pers.filter(o => o.permis === 'RENOUVELER' || o.permis === 'EXPIRÉ').length, tone: pers.some(o => o.permis === 'EXPIRÉ') ? 'red' : (pers.some(o => o.permis === 'RENOUVELER') ? 'orange' : 'green') })
    ].join('');
    if (P.persTab === 'hs') P.persTab = 'panier';
    const tabs = [['equipe', 'Équipe (' + C.personnel.length + ')'], ['panier', 'Primes de panier du mois'], ['journal', 'Journal (' + C.suivi.length + ')']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, l]) => `<button class="tab ${P.persTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.persTab = b.dataset.tab; App.render(); });
    const box = P.section(el, 'tab-body');
    if (P.persTab === 'equipe') UI.grid(box, cfgE);
    else if (P.persTab === 'journal') UI.grid(box, cfgJ);
    else {
      const c = P.card(box, '');
      const [y, m] = mois.split('-').map(Number);
      const prev = U.iso(U.make(y, m - 1, 1)).slice(0, 7), next = U.iso(U.make(y, m + 1, 1)).slice(0, 7);
      c.innerHTML = `<div class="toolbar"><button class="btn" id="pnprev" title="Mois précédent">${UI.lu('chevron-left')}</button><label>Mois : <input type="month" id="hsm" value="${mois}"></label><button class="btn" id="pnnext" title="Mois suivant">${UI.lu('chevron-right')}</button><span class="grow"></span><button class="btn" id="hsadd">${UI.lu('plus')} Noter une prime de panier</button><button class="btn primary" id="hsprint">${UI.lu('printer')} Imprimer le mémo</button></div>
        <div class="pn-wrap"><div class="pn-list">${syn.map(s => `<div class="pn-ch"><div class="pn-n"><b>${esc(s.nom)}</b>${s.mention ? ' <small class="muted">(' + esc(s.mention.replace(/^\(|\)$/g, '')) + ')</small>' : ''}<span class="grow"></span><b class="pn-tot">${s.total ? P.fmtTotal(s.total) + ' j' : '/'}</b></div>${s.lignes.map(x => `<div class="pn-l"><span>${esc(P.jourLong(x.date))}${x.precision ? ' <small class="muted">(' + esc(x.precision) + ')</small>' : ''}</span>${x.autreMois ? ' <span class="pill ' + (x.manuel ? 'orange' : '') + '" title="' + (x.manuel ? 'Reportée à la main' : 'Après le ' + P.panierCoupure() + ' : comptée dans ce mois') + '">' + (x.manuel ? 'reportée' : 'après le ' + P.panierCoupure()) + '</span>' : ''}<span class="grow"></span><span class="pill ${x.j < 1 ? 'orange' : 'blue'}">${x.j < 1 ? '½ journée' : '1 journée'}</span><button class="icon-btn" data-report="${x.id}" title="Reporter au mémo du mois suivant">${UI.lu('arrow-right')}</button><button class="icon-btn" data-edit="${x.id}" title="Modifier">${UI.lu('pencil')}</button><button class="icon-btn" data-del="${x.id}" title="Retirer">${UI.lu('trash-2')}</button></div>`).join('')}</div>`).join('') || '<p class="muted">Aucun chauffeur. Ajoute-les dans l’onglet Équipe (poste « Chauffeur » ou « Chauffeur PDG »).</p>'}
        <p class="help">Pour la mention sous le nom sur le mémo (ex. Chauffeur DG, remplaçant SALI), remplis la colonne « Mention sur le mémo » dans l’onglet Équipe. Les lignes viennent du journal (type « Prime de panier »).${P.panierCoupure() > 0 ? ' Les jours après le ' + P.panierCoupure() + ' comptent dans le mémo du mois suivant (réglable dans Paramètres, groupe Moyens généraux).' : ''} La flèche reporte une prime au mois suivant ; le crayon la modifie.</p></div>
        <div class="pn-prev"><div class="pn-cap">Aperçu du mémo</div><div class="memo-screen">${P.memoHtml(mois)}</div></div></div>`;
      c.querySelector('#hsm').onchange = e => { P.hsMois = e.target.value || null; App.render(); };
      c.querySelector('#pnprev').onclick = () => { P.hsMois = prev; App.render(); };
      c.querySelector('#pnnext').onclick = () => { P.hsMois = next; App.render(); };
      c.querySelector('#hsadd').onclick = () => P.noterWeekend();
      c.querySelector('#hsprint').onclick = () => P.ficheHS(mois);
      c.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => P.modifierPanier(Number(b.dataset.edit)));
      c.querySelectorAll('[data-report]').forEach(b => b.onclick = async () => {
        const id = Number(b.dataset.report); const r = S.get('personnel_suivi', id); if (!r) return;
        const m2 = moisSuivant(P.panierMois(r));
        await S.undoable('Reporter une prime de panier', () => S.update('personnel_suivi', id, { mois_memo: m2 }));
        UI.toastUndo ? UI.toastUndo('Prime reportée au mémo de ' + P.moisLabel(m2)) : UI.toast('Prime reportée', 'ok');
        App.render();
      });
      c.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const id = Number(b.dataset.del);
        await S.undoable('Retirer une prime de panier', () => S.remove('personnel_suivi', id));
        UI.toastUndo ? UI.toastUndo('Journée retirée') : UI.toast('Journée retirée', 'ok');
        App.render();
      });
    }
  };

  // v64 (03/11) : modifier une prime de panier (date, chauffeur, 1 journée ou ½ journée, précision)
  P.modifierPanier = async function (id) {
    const r = S.get('personnel_suivi', id); if (!r) return;
    const ch = [...new Set(S.all('personnel').filter(x => /chauffeur/i.test(x.poste || '')).map(x => x.nom).concat(r.personne ? [r.personne] : []).filter(Boolean))];
    const DUREES = ['1 journée', '½ journée'];
    const f = await UI.modal('Modifier la prime de panier', UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: r.date || '', required: true },
      { key: 'personne', label: 'Chauffeur', type: 'select', options: ch, value: r.personne || '', required: true },
      { key: 'duree', label: 'Durée', type: 'select', options: DUREES, value: P.journees(r) < 1 ? DUREES[1] : DUREES[0], required: true },
      { key: 'note', label: 'Précision (facultatif)', value: r.note || '', full: true }
    ]) + `<label class="fld full"><span>Compter dans le mémo de</span><select name="mois_choix"><option value="">Automatique (jours après le ${P.panierCoupure()} : mois suivant)</option>${[-1, 0, 1, 2].map(k => { const m = String(r.date || U.iso(U.todayReal())).slice(0, 7); let x = m; if (k < 0) { const [y, mo] = m.split('-').map(Number); x = U.iso(U.make(y, mo - 1, 1)).slice(0, 7); } else for (let i = 0; i < k; i++) x = moisSuivant(x); return `<option value="${x}" ${r.mois_memo === x ? 'selected' : ''}>${esc(P.moisLabel(x))}</option>`; }).join('')}</select></label>`, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!f) return;
    await S.undoable('Modifier une prime de panier', () => S.update('personnel_suivi', id, { date: f.date, personne: f.personne, journees: f.duree === DUREES[1] ? 0.5 : 1, heures: null, note: f.note || null, mois_memo: f.mois_choix || null }));
    UI.toastUndo ? UI.toastUndo('Prime de panier modifiée') : UI.toast('Prime de panier modifiée', 'ok');
    App.render();
  };

  // ================= RECHERCHE GLOBALE =================
  const idx0 = App.searchIndex;
  App.searchIndex = function () {
    const idx = idx0(), C = App.C;
    const add = (label, detail, page, table, id, extra) => { if (!U.isBlank(label)) { const ex = String(extra || ''); idx.push({ label: String(label), detail: detail || '', page, table, id, txt: U.norm(label + ' ' + (detail || '') + ' ' + ex) + ' ' + digits(ex) + ' ' + digits(detail) }); } };
    for (const r of S.all('prestataires')) add(r.nom, 'Prestataire · ' + (r.activite || 'fiche complète'), 'prestataires', 'prestataires', r.id, [r.contact, r.telephone, r.email, r.niu, r.rccm, r.note].join(' '));
    for (const o of C.prestDocs || []) add((o.row.type || 'Document') + (o.row.numero ? ' N° ' + o.row.numero : '') + ' · ' + (o.row.prestataire || ''), 'Prestataires · ' + [U.fmtDate(o.row.date_doc), o.row.objet, o.row.statut, U.num(o.row.montant) ? U.fmtNum(o.row.montant) + ' FCFA' : ''].filter(Boolean).join(' · '), 'prestataires', 'prestataire_docs', o.id, [o.row.projet, o.row.note].join(' '));
    for (const o of C.docsPdg || []) add(o.row.document + (o.row.titulaire ? ' · ' + o.row.titulaire : ''), 'Docs Important · ' + (o.row.categorie || 'Documents PDG') + ' · ' + [o.row.numero ? 'N° ' + o.row.numero : '', o.row.expire_le ? 'expire le ' + U.fmtDate(o.row.expire_le) : '', o.statut].filter(Boolean).join(' · '), 'docs_pdg', 'docs_pdg', o.id, [o.row.numero, o.row.original, o.row.note, 'pdg'].join(' '));
    for (const o of C.flotte || []) add(o.row.numero + ' · ' + (o.row.titulaire || 'sans titulaire'), 'Flotte DC · ' + [o.row.fonction, o.row.operateur || o.op, o.row.statut].filter(Boolean).join(' · '), 'flotte', 'flotte', o.id, [o.row.service, o.row.ville, o.row.sim].join(' '));
    for (const r of S.all('annuaire')) {
      const st = r.categorie === 'Station-service';
      add(r.nom, (st ? 'Station-service · ' : 'Annuaire · ') + [st ? r.direction : r.fonction, r.flotte, r.perso].filter(Boolean).join(' · '), 'contacts', 'annuaire', r.id, [r.direction, r.ville, r.email, r.flotte, r.perso].join(' '));
    }
    for (const o of C.personnel || []) add(o.row.nom, 'Personnel du PDG · ' + [o.row.poste, o.situation, o.row.telephone].filter(Boolean).join(' · '), 'personnel', 'personnel', o.id, [o.row.lieu, o.row.vehicule, o.row.permis_num].join(' '));
    for (const r of S.all('personnel_suivi')) add((r.type || '') + ' · ' + (r.personne || ''), 'Personnel · ' + U.fmtDate(r.date) + (/panier|heures sup/i.test(r.type || '') ? ' · ' + P.fmtJ(P.journees(r)) + ' journée' : (r.heures ? ' · ' + U.fmtNum(r.heures, 1) + ' h' : '')), 'personnel', 'personnel_suivi', r.id, r.note);
    return idx;
  };
  // Un résultat de l’annuaire ouvre le bon onglet ; un prestataire ouvre sa fiche
  const go0 = App.go;
  App.go = function (page, hl) {
    if (hl && hl.table === 'annuaire') { const r = S.get('annuaire', hl.id); if (r) P.contTab = r.categorie === 'Station-service' ? 'stations' : 'siege'; }
    if (hl && hl.table === 'contacts') P.contTab = 'utiles';
    if (hl && hl.table === 'personnel_suivi') P.persTab = 'journal';
    if (hl && hl.table === 'personnel') P.persTab = 'equipe';
    if (hl && hl.table === 'prestataires') P.ficheId = hl.id;
    if (page === 'prestataires' && !hl && App.page !== 'prestataires' && !P.keepFiche) P.ficheId = P.ficheId || null;
    return go0.call(App, page, hl);
  };

  // Icônes des nouvelles cartes chiffrées
  const IC17 = [[/prestataire/i, 'truck'], [/bordereau/i, 'package-check'], [/en attente/i, 'clock'], [/documents? suivis|document/i, 'id-card'], [/lignes/i, 'smartphone'], [/siège/i, 'building-2'], [/station/i, 'fuel'], [/opérateur/i, 'phone'], [/coût/i, 'coins'], [/vérifier/i, 'triangle-alert'], [/personnel|congé/i, 'users'], [/heures sup|panier|mémo des primes/i, 'clock'], [/permis/i, 'id-card'], [/scan|pièces jointes/i, 'paperclip']];
  const icFor0 = UI.icFor;
  UI.icFor = l => { for (const [re, n] of IC17) if (re.test(l)) return n; return icFor0(l); };

  // ================= MENU CRÉER, RACCOURCIS, BADGES =================
  if (App.CREER) {
    const g = n => App.CREER.find(x => x[0] === n);
    const moy = g('Moyens généraux');
    if (moy) moy[1].push(
      ['Prestataire', 'truck', () => { App.go('prestataires'); P.ficheId = null; setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="prestataires"] [data-add]'); if (b) b.click(); }, 250); }],
      ['BC envoyé, facture, bordereau', 'file-input', () => { App.go('prestataires'); setTimeout(() => P.noterDoc('', 'Bon de commande envoyé'), 150); }],
      ['Ligne de la flotte', 'smartphone', () => { App.go('flotte'); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="flotte"] [data-add]'); if (b) b.click(); }, 250); }]);
    App.CREER.splice(App.CREER.length - 1, 0, ['PDG', [
      ['Document important', 'folder-open', () => { App.go('docs_pdg'); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="docs_pdg"] [data-add]'); if (b) b.click(); }, 250); }],
      ['Prime de panier (chauffeurs)', 'clock', () => { App.go('personnel'); setTimeout(() => P.noterWeekend(), 150); }],
      ['Congé, absence, avance', 'users', () => { P.persTab = 'journal'; App.go('personnel'); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="personnel_suivi"] [data-add]'); if (b) b.click(); }, 250); }]]]);
  }
  if (App.ALT) {
    Object.assign(App.ALT, { r: 'prestataires', l: 'flotte', x: 'docs_pdg', y: 'personnel' });
    if (App.RACCOURCIS && App.RACCOURCIS[2]) App.RACCOURCIS[2][1] = Object.keys(App.ALT).map(k => ['Alt + ' + k.toUpperCase(), App.title(App.ALT[k])]);
  }
  const badge0 = App.badge;
  App.badge = function (id, C) {
    if (id === 'docs_pdg') { const n = (C.docsPdg || []).filter(o => o.statut === 'EXPIRÉ' || o.statut === 'RENOUVELER').length; return [n, 'red']; }
    if (id === 'prestataires') { const n = (C.prestDocs || []).filter(o => o.etat === 'EN RETARD').length; return [n, 'red']; }
    if (id === 'flotte') { const n = (C.flotte || []).filter(o => o.alerte === 'Doublon').length; return [n, 'orange']; }
    if (id === 'personnel') { const n = (C.personnel || []).filter(o => o.row.statut !== 'Parti' && (o.permis === 'EXPIRÉ' || o.permis === 'RENOUVELER')).length; return [n, 'orange']; }
    return badge0(id, C);
  };
  // Réglage du délai des documents du PDG
  if (L.PARAMS && !L.PARAMS.some(p => p.cle === 'jours_docs_pdg')) L.PARAMS.push({ cle: 'jours_docs_pdg', libelle: 'Documents du PDG : renouveler à moins de (jours)', def: 90, type: 'number', aide: 'Passeport, CNI, visa… : il faut du temps pour les refaire' });
})(window);

// Bouton « Fait » des urgences pour les documents des prestataires
(function (G) {
  const P = G.Pages;
  const lab0 = P.doneLabel, run0 = P.doneRun;
  P.doneLabel = e => (e.ord === 121 && e.rowId ? (/payer/.test(e.quoi) ? '✓ Payé' : (/livraison/.test(e.quoi) ? '✓ Livré' : '✓ Classé')) : lab0(e));
  P.doneRun = async e => {
    if (e.ord === 121) { const r = S.get('prestataire_docs', e.rowId); if (r) await S.update('prestataire_docs', r.id, { statut: /facture/i.test(r.type || '') ? 'Payé' : (/commande/i.test(r.type || '') ? 'Livré' : 'Classé') }); return; }
    return run0(e);
  };
})(window);
