// Version 27 (02/11/2026) : Moyens généraux > « Encres et imprimantes » et « Parc informatique ».
// Règles tirées de la procédure de gestion des impressions DC (v02 du 29/07/2025, articles 8a à 8e et 10f)
// et de la procédure des achats (v03 du 29/11/2024 : fiches de suivi de stock, d’inventaire et d’affectation).
// Aucun identifiant ni mot de passe d’imprimante n’est stocké ici (règle de la procédure).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(Math.round(v)));
  const ym = d => String(d || '').slice(0, 7);
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const mCourt = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_COURT[mo - 1] + ' ' + String(y).slice(2); };
  const moisAvant = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 - n, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const moisCourant = () => U.iso(U.todayReal()).slice(0, 7);
  const trim = m => 'T' + Math.ceil(Number(m.slice(5)) / 3);
  // Document qui a son propre en-tête : on masque celui de l’aperçu ; multi = plusieurs pages possibles
  const sansEntete = multi => { const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); if (multi) z.dataset.multi = '1'; } };
  const codes = s => String(s || '').split(/[,;/]+/).map(x => x.trim().toUpperCase()).filter(Boolean);

  // ---------- Icônes manquantes (Lucide, licence ISC) ----------
  const ICO = {
    laptop: '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z" /> <path d="M20.054 15.987H3.946" />',
    'package-plus': '<path d="M16 16h6" /> <path d="M19 13v6" /> <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" /> <path d="m7.5 4.27 9 5.15" /> <polyline points="3.29 7 12 12 20.71 7" /> <line x1="12" x2="12" y1="22" y2="12" />',
    'package-minus': '<path d="M16 16h6" /> <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" /> <path d="m7.5 4.27 9 5.15" /> <polyline points="3.29 7 12 12 20.71 7" /> <line x1="12" x2="12" y1="22" y2="12" />',
    'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1" /> <rect width="7" height="5" x="14" y="3" rx="1" /> <rect width="7" height="9" x="14" y="12" rx="1" /> <rect width="7" height="5" x="3" y="16" rx="1" />'
  };
  if (G.LUCIDE) for (const k in ICO) if (!G.LUCIDE[k]) G.LUCIDE[k] = ICO[k];

  // ---------- Listes ----------
  const ETATS_IMP = ['Bon', 'Moyen, à suivre', 'En panne', 'En réparation', 'Hors service'];
  const CONNEXION = ['Locale', 'Réseau'];
  const COULEURS = ['Noir', 'Cyan', 'Magenta', 'Jaune', 'Trois couleurs', 'Tambour', 'Autre'];
  const TECHNOS = ['Jet d’encre', 'Toner laser', 'Tambour', 'Autre'];
  const TYPES_MAINT = ['Maintenance trimestrielle', 'Panne signalée', 'Réparation', 'Intervention prestataire', 'Nettoyage', 'Autre'];
  const STATUTS_MAINT = ['À faire', 'En cours', 'Fait'];
  const ETATS_PC = ['Bon', 'Moyen, à suivre', 'Mauvais', 'À réparer', 'Secours', 'En stock', 'Hors service'];
  const TYPES_PC = ['Ordinateur portable', 'Ordinateur de bureau', 'Desktop', 'Écran', 'Tablette', 'Serveur', 'Autre'];
  const TYPES_SUIVI_PC = ['Affectation', 'Retour au stock', 'Panne', 'Réparation', 'Maintenance', 'Mise au rebut', 'Autre'];
  const OUI_NON = ['Oui', 'Non'];

  const TONES = { 'RUPTURE': 'red', 'BAS': 'orange', 'À COMMANDER': 'orange', 'En panne': 'red', 'En réparation': 'orange', 'Hors service': 'grey', 'Moyen, à suivre': 'orange', 'Mauvais': 'red', 'À réparer': 'red', 'Secours': 'blue', 'En stock': 'blue', 'À faire': 'orange', 'Fait': 'green', 'EN RETARD': 'red', 'à planifier': 'grey', 'Entrée': 'green', 'Sortie': 'blue', 'à confirmer': 'orange' };
  const tone0 = UI.tone;
  UI.tone = s => TONES[s] || tone0(s);

  // ---------- Réglages ----------
  const PARAMS = [
    { cle: 'encres_mois_couverture', libelle: 'Encres : quantité à commander pour couvrir (mois)', def: 2, type: 'number', aide: 'D’après la consommation moyenne des 3 derniers mois' },
    { cle: 'encres_jour_rapport', libelle: 'Encres : rappeler le rapport mensuel à partir du (jour du mois suivant)', def: 5, type: 'number', aide: 'La Cellule Informatique relève les statistiques du 1er mardi au vendredi du mois suivant' },
    { cle: 'imprimantes_periodicite', libelle: 'Imprimantes : maintenance tous les (jours)', def: 90, type: 'number', aide: 'Procédure impressions : maintenance trimestrielle' },
    { cle: 'info_age_renouv', libelle: 'Parc informatique : proposer de renouveler après (années)', def: 5, type: 'number' }
  ];
  if (L.PARAMS) for (const p of PARAMS) if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p);

  // Saisies courantes (l’utilisateur les ajoute) ; les mouvements d’encre s’annulent comme le stock
  if (P.SAISIES) for (const t of ['encres_mouvements', 'imprimantes_maint', 'encres_rapports', 'parc_info_suivi']) if (!P.SAISIES.includes(t)) P.SAISIES.push(t);
  if (P.ANNULABLES) P.ANNULABLES.encres_mouvements = 'mouvement d’encre';

  // ================= CALCULS =================
  P.encresCalc = function (T) {
    T = T === undefined ? U.todayReal() : T;
    const mc = U.iso(T).slice(0, 7);
    const derniers3 = [1, 2, 3].map(n => moisAvant(mc, n));
    const couv = S.paramNum('encres_mois_couverture', 2);
    const MV = S.all('encres_mouvements');
    const imps = S.all('imprimantes').slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
    const cart = S.all('encres_cartouches').map(r => {
      const ref = String(r.reference || '').trim();
      const mv = MV.filter(m => String(m.cartouche || '').trim() === ref);
      const E = U.sum(mv.filter(m => m.sens === 'Entrée').map(m => U.n0(m.quantite)));
      const So = U.sum(mv.filter(m => m.sens !== 'Entrée').map(m => U.n0(m.quantite)));
      const FO = (id, v, d) => (G.L.formuleOu ? G.L.formuleOu(id, v, d) : d);
      const stock = FO('encres_stock', { initial: U.n0(r.stock_initial), entrees: E, sorties: So }, U.n0(r.stock_initial) + E - So);
      const s3 = U.sum(mv.filter(m => m.sens !== 'Entrée' && derniers3.includes(ym(m.date))).map(m => U.n0(m.quantite)));
      const moy3 = FO('encres_conso_mois', { sorties_3mois: s3 }, s3 / 3);
      const seuil = U.n0(r.seuil);
      const aSaisir = U.num(r.stock_initial) === null && !mv.length;
      const statut = aSaisir ? 'à saisir' : (stock <= 0 ? 'RUPTURE' : (stock <= seuil ? 'BAS' : 'OK'));
      const besoin = moy3 > 0 ? Math.ceil(moy3 * couv) + seuil : seuil * 2;
      const aCommander = (statut === 'BAS' || statut === 'RUPTURE') ? Math.max(0, Math.round(FO('encres_a_commander', { moy3, couverture: couv, seuil, stock }, Math.max(0, besoin - stock)))) : 0;
      const couverture = moy3 > 0 ? stock / moy3 : null;
      // Pages par cartouche, à partir des compteurs relevés à chaque sortie
      const pages = [];
      const parImp = {};
      mv.filter(m => m.sens !== 'Entrée' && U.num(m.compteur) !== null && m.imprimante).sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).forEach(m => {
        const k = m.imprimante; if (parImp[k] !== undefined && U.num(m.compteur) > parImp[k]) pages.push(U.num(m.compteur) - parImp[k]); parImp[k] = U.num(m.compteur);
      });
      const pagesMoy = pages.length ? U.sum(pages) / pages.length : null;
      const rendementPct = pagesMoy !== null && U.num(r.rendement) ? pagesMoy / U.num(r.rendement) : null;
      return { row: r, id: r.id, ref, entrees: E, sorties: So, stock, moy3, statut, aCommander, couverture, valeur: FO('encres_valeur', { stock, prix: U.n0(r.prix) }, stock * U.n0(r.prix)), pagesMoy, rendementPct, compat: codes(r.imprimantes) };
    });
    const parRef = new Map(cart.map(c => [c.ref, c]));
    const prixDe = m => U.num(m.prix) !== null ? U.num(m.prix) : U.n0((parRef.get(String(m.cartouche || '').trim()) || { row: {} }).row.prix);
    const sorties = MV.filter(m => m.sens !== 'Entrée');
    const per = U.n0(S.paramNum('imprimantes_periodicite', 90)) || 90;
    const maints = S.all('imprimantes_maint');
    const imp = imps.map(r => {
      const so = sorties.filter(m => String(m.imprimante || '').toUpperCase() === String(r.code || '').toUpperCase());
      const dernSortie = so.map(m => m.date).filter(Boolean).sort().pop() || null;
      const mFaites = maints.filter(m => String(m.imprimante || '').toUpperCase() === String(r.code || '').toUpperCase() && m.statut === 'Fait' && /trimestr|nettoy|intervention|réparation/i.test(m.type || '')).map(m => m.date).filter(Boolean);
      const dern = [r.derniere_maint].concat(mFaites).filter(Boolean).sort().pop() || null;
      const FO = (id, v, d) => (G.L.formuleOu ? G.L.formuleOu(id, v, d) : d);
      const p = Math.round(FO('imprimante_maint_jours', { periodicite: U.num(r.periodicite_maint) || per }, U.num(r.periodicite_maint) || per));
      const prochaine = dern ? U.dn(dern) + p : null;
      const avant = FO('imprimante_maint_alerte', {}, 15);
      const maintStatut = r.etat === 'Hors service' ? '' : (prochaine === null ? 'à planifier' : (prochaine < T ? 'EN RETARD' : (prochaine - T <= avant ? 'bientôt' : 'OK')));
      const compat = cart.filter(c => c.compat.includes(String(r.code || '').toUpperCase()));
      const panne = maints.find(m => String(m.imprimante || '').toUpperCase() === String(r.code || '').toUpperCase() && m.statut !== 'Fait' && /panne|réparation/i.test(m.type || ''));
      return { row: r, id: r.id, code: r.code, sorties: so, dernSortie, dern, prochaine, maintStatut, compat, panne,
        qteMois: m => U.sum(so.filter(x => ym(x.date) === m).map(x => U.n0(x.quantite))),
        coutMois: m => U.sum(so.filter(x => ym(x.date) === m).map(x => U.n0(x.quantite) * prixDe(x))),
        compatStock: compat.map(c => c.ref + ' : ' + f(c.stock)).join(' · ') };
    });
    const sortiesMois = m => sorties.filter(x => ym(x.date) === m);
    const entreesMois = m => MV.filter(x => x.sens === 'Entrée' && ym(x.date) === m);
    return { T, mc, cart, parRef, imp, sorties, MV, prixDe, sortiesMois, entreesMois, couv,
      aCommander: cart.filter(c => c.statut === 'BAS' || c.statut === 'RUPTURE'), aSaisir: cart.filter(c => c.statut === 'à saisir'), maintAFaire: imp.filter(i => i.maintStatut === 'EN RETARD' || i.maintStatut === 'bientôt') };
  };

  // Stock d’une cartouche à une date (fin de mois) : pour le rapport
  const stockAu = (E, c, finIso) => U.n0(c.row.stock_initial) + U.sum(E.MV.filter(m => String(m.cartouche || '').trim() === c.ref && String(m.date || '') <= finIso).map(m => (m.sens === 'Entrée' ? 1 : -1) * U.n0(m.quantite)));

  P.parcInfoCalc = function (T) {
    T = T === undefined ? U.todayReal() : T;
    const age = S.paramNum('info_age_renouv', 5);
    const rows = S.all('parc_info').map(r => {
      const ms = U.dn(r.mise_service);
      const ans = ms === null ? null : (T - ms) / 365.25;
      const enStock = /stock/i.test(r.emplacement || '') && !r.utilisateur;
      const aTraiter = ['Mauvais', 'À réparer'].includes(r.etat);
      const renouv = r.etat !== 'Hors service' && ans !== null && !!(G.L.formuleOu ? G.L.formuleOu('parc_renouveler', { age: ans, age_max: age }, ans >= age ? 1 : 0) : ans >= age);
      return { row: r, id: r.id, ans, enStock, aTraiter, renouv };
    });
    return { rows, age, actifs: rows.filter(o => o.row.etat !== 'Hors service') };
  };

  // Urgences et rappels
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const E = P.encresCalc(T);
      C.encres = E;
      for (const c of E.aCommander) ev({ date: T, quoi: 'Encre ' + (c.row.designation || c.ref) + ' : stock ' + f(c.stock) + ' (seuil ' + f(c.row.seuil) + ')' + (c.aCommander ? ', commander ' + f(c.aCommander) : ''), statut: c.statut === 'RUPTURE' ? 'EN RETARD' : 'à faire', sujet: 'Encres et imprimantes', page: 'encres', table: 'encres_cartouches', rowId: c.id, ord: 140, bloc: 1 });
      if (E.aSaisir.length) ev({ date: T, quoi: 'Encres : saisir le stock de départ de ' + E.aSaisir.length + ' cartouche(s) (inventaire du magasin)', statut: 'à faire', sujet: 'Encres et imprimantes', page: 'encres', ord: 139, bloc: 2 });
      for (const i of E.imp) if (i.maintStatut === 'EN RETARD' || (i.maintStatut === 'bientôt' && i.prochaine - T <= X.horizon)) ev({ date: i.prochaine, quoi: 'Maintenance de l’imprimante ' + i.code + ' (' + (i.row.emplacement || i.row.modele || '') + ')', statut: i.maintStatut === 'EN RETARD' ? 'EN RETARD' : 'à suivre', sujet: 'Encres et imprimantes', page: 'encres', table: 'imprimantes', rowId: i.id, ord: 141, bloc: 2 });
      for (const i of E.imp) if (i.panne) ev({ date: U.dn(i.panne.date) || T, quoi: 'Imprimante ' + i.code + ' en panne : ' + (i.panne.description || i.panne.type || ''), statut: 'à suivre', sujet: 'Encres et imprimantes', page: 'encres', table: 'imprimantes_maint', rowId: i.panne.id, ord: 142, bloc: 1 });
      // Rapport mensuel du mois précédent
      const prec = moisAvant(E.mc, 1);
      const jr = S.paramNum('encres_jour_rapport', 5);
      const fait = S.all('encres_rapports').some(r => r.mois === prec && r.fait_le);
      const dDeb = U.dn(E.mc + '-' + String(Math.min(28, Math.max(1, jr))).padStart(2, '0'));
      if (!fait && S.all('encres_mouvements').length && T >= dDeb) ev({ date: dDeb, quoi: 'Rapport mensuel des encres et imprimantes de ' + mLong(prec), statut: T - dDeb > 7 ? 'EN RETARD' : 'à faire', sujet: 'Encres et imprimantes', page: 'encres', ord: 143, bloc: 1 });
      const I = P.parcInfoCalc(T);
      C.parcInfo = I;
      const nbT = I.rows.filter(o => o.aTraiter).length;
      if (nbT) ev({ date: T, quoi: 'Parc informatique : ' + nbT + ' ordinateur(s) en mauvais état ou à réparer', statut: 'à suivre', sujet: 'Parc informatique', page: 'informatique', ord: 144, bloc: 2 });
    } catch (e) { console.warn('Encres et parc informatique', e); }
  };

  // ================= GRILLES =================
  const impCodes = () => S.all('imprimantes').map(r => r.code).filter(Boolean).sort();
  const refs = () => S.all('encres_cartouches').map(r => r.reference).filter(Boolean);
  const nomCart = ref => { const r = S.all('encres_cartouches').find(x => String(x.reference || '').trim() === String(ref || '').trim()); return r ? (r.designation || r.reference) : (ref || ''); };
  const libImp = code => { const r = S.all('imprimantes').find(x => String(x.code || '').toUpperCase() === String(code || '').toUpperCase()); return r ? [r.code, [r.marque, r.modele].filter(Boolean).join(' '), r.emplacement].filter(Boolean).join(' · ') : (code || ''); };

  CFG.imprimantes = E => ({
    id: 'imprimantes', table: 'imprimantes', title: 'Inventaire des imprimantes', rows: () => E.imp, statusKey: o => o.row.etat, statusLabel: 'Tous les états',
    newRow: () => ({ code: 'IMP-' + String(S.all('imprimantes').length + 1).padStart(3, '0'), etat: 'Bon', connexion: 'Locale', ordre: S.all('imprimantes').length + 1 }),
    rowClass: o => (o.row.etat === 'En panne' ? 'row-red' : ''),
    columns: [
      { key: 'code', label: 'Code', cellCls: 'strong nowrap' },
      { key: 'marque', label: 'Marque', combo: true, options: ['HP', 'Canon', 'Epson', 'Brother', 'Kyocera'] },
      { key: 'modele', label: 'Modèle', width: 190 },
      { key: 'connexion', label: 'Connexion', options: CONNEXION },
      { key: 'emplacement', label: 'Emplacement', width: 150 },
      { key: 'utilisateur', label: 'Utilisateur', width: 150 },
      { key: 'departement', label: 'Unité' },
      { key: 'etat', label: 'État', options: ETATS_IMP, status: true },
      { key: 'compat', label: 'Cartouches (stock)', calc: true, get: o => o.compatStock, width: 220 },
      { key: 'dernSortie', label: 'Dernière cartouche', calc: true, type: 'date', get: o => o.dernSortie },
      { key: 'derniere_maint', label: 'Dernière maintenance', type: 'date' },
      { key: 'prochaine', label: 'Prochaine maintenance', calc: true, get: o => (o.prochaine === null ? '' : U.fmtDate(U.iso(o.prochaine))) },
      { key: 'maintStatut', label: 'Maintenance', calc: true, status: true, get: o => o.maintStatut },
      { key: 'mise_service', label: 'Mise en service', type: 'date' },
      { key: 'garantie', label: 'Garantie jusqu’au', type: 'date' },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });
  CFG.encresCartouches = E => ({
    id: 'encres_cartouches', table: 'encres_cartouches', title: 'Cartouches et toners', rows: () => E.cart, statusKey: o => o.statut, statusLabel: 'Tous les stocks',
    newRow: () => ({ seuil: 1, stock_initial: 0, confirme: 'Non', ordre: S.all('encres_cartouches').length + 1 }),
    rowClass: o => (o.statut === 'RUPTURE' ? 'row-red' : ''),
    columns: [
      { key: 'reference', label: 'Référence', cellCls: 'strong nowrap' },
      { key: 'designation', label: 'Désignation', width: 180 },
      { key: 'couleur', label: 'Couleur', options: COULEURS },
      { key: 'techno', label: 'Type', options: TECHNOS },
      { key: 'imprimantes', label: 'Imprimantes compatibles', width: 170, help: 'Codes séparés par des virgules (ex. IMP-003, IMP-004)' },
      { key: 'confirme', label: 'Confirmé par la CI', options: OUI_NON, render: (o, v) => (v === 'Oui' ? '✓ Oui' : '<span class="t-orange">à confirmer</span>') },
      { key: 'stock_initial', label: 'Stock de départ', type: 'int' },
      { key: 'entrees', label: 'Entrées', calc: true, type: 'int', get: o => o.entrees },
      { key: 'sorties', label: 'Sorties', calc: true, type: 'int', get: o => o.sorties },
      { key: 'stock', label: 'Stock', calc: true, get: o => (o.statut === 'à saisir' ? '' : f(o.stock)), cellCls: 'strong' },
      { key: 'seuil', label: 'Seuil d’alerte', type: 'int' },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'moy3', label: 'Conso / mois (3 mois)', calc: true, get: o => (o.moy3 ? U.fmtNum(Math.round(o.moy3 * 10) / 10) : '') },
      { key: 'couverture', label: 'Couvre (mois)', calc: true, get: o => (o.couverture === null ? '' : U.fmtNum(Math.round(o.couverture * 10) / 10)) },
      { key: 'aCommander', label: 'À commander', calc: true, type: 'int', get: o => o.aCommander || '' },
      { key: 'prix', label: 'Prix unitaire', type: 'money' },
      { key: 'valeur', label: 'Valeur du stock', calc: true, type: 'money', get: o => o.valeur || '' },
      { key: 'rendement', label: 'Rendement (pages)', type: 'int' },
      { key: 'pagesMoy', label: 'Pages réelles', calc: true, get: o => (o.pagesMoy === null ? '' : f(o.pagesMoy) + (o.rendementPct ? ' (' + Math.round(o.rendementPct * 100) + ' %)' : '')) },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });
  CFG.encresMouvements = E => ({
    id: 'encres_mouvements', table: 'encres_mouvements', title: 'Entrées et sorties d’encre', rows: () => S.all('encres_mouvements').slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(r => ({ row: r, id: r.id })), statusKey: o => o.row.sens, statusLabel: 'Entrées et sorties',
    newRow: () => ({ date: U.iso(U.todayReal()), sens: 'Sortie', quantite: 1, ordre: S.all('encres_mouvements').length + 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'sens', label: 'Sens', options: ['Entrée', 'Sortie'], status: true },
      { key: 'cartouche', label: 'Cartouche', options: refs, render: (o, v) => esc(v ? v + ' · ' + nomCart(v) : '') , width: 200 },
      { key: 'quantite', label: 'Qté', type: 'int' },
      { key: 'imprimante', label: 'Imprimante', options: impCodes, render: (o, v) => esc(v ? libImp(v) : ''), width: 200 },
      { key: 'demandeur', label: 'Demandeur', width: 140 },
      { key: 'unite', label: 'Unité', combo: true, options: ['DG', 'DFC', 'DRHJ', 'DCM', 'Secrétariat PDG', 'Comptabilité', 'Cellule Informatique', 'Agence Yaoundé'] },
      { key: 'demande_mail', label: 'Demande (mail du)', width: 120 },
      { key: 'valide_ci', label: 'Validé Chef CI', options: OUI_NON },
      { key: 'compteur', label: 'Compteur pages', type: 'int' },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'bc', label: 'N° BC' },
      { key: 'controle_ci', label: 'Contrôle CI à la livraison', options: OUI_NON },
      { key: 'prix', label: 'Prix unitaire', type: 'money' },
      { key: 'montant', label: 'Montant', calc: true, type: 'money', get: o => U.n0(o.row.quantite) * E.prixDe(o.row) || '' },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });
  CFG.imprimantesMaint = () => ({
    id: 'imprimantes_maint', table: 'imprimantes_maint', title: 'Maintenance et pannes', rows: () => S.all('imprimantes_maint').slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(r => ({ row: r, id: r.id })), statusKey: o => o.row.statut, statusLabel: 'Tous les statuts',
    newRow: () => ({ date: U.iso(U.todayReal()), type: 'Maintenance trimestrielle', statut: 'Fait', ordre: S.all('imprimantes_maint').length + 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'imprimante', label: 'Imprimante', options: impCodes, render: (o, v) => esc(v ? libImp(v) : ''), width: 220 },
      { key: 'type', label: 'Type', options: TYPES_MAINT },
      { key: 'description', label: 'Description', type: 'longtext', width: 240 },
      { key: 'prestataire', label: 'Prestataire', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'cout', label: 'Coût', type: 'money' },
      { key: 'statut', label: 'Statut', options: STATUTS_MAINT, status: true },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });

  // ================= SAISIES RAPIDES =================
  P.encresSortie = async function (imprimante) {
    const E = P.encresCalc();
    const impOpts = E.imp.map(i => i.code);
    const v = await UI.modal('Sortie d’encre', `<p class="help">Procédure 8d : sortie sur demande par mail, validée par l’AD et le Chef de la Cellule Informatique.</p>` + UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: U.iso(U.todayReal()), required: true },
      { key: 'imprimante', label: 'Imprimante', type: 'select', options: impOpts, value: imprimante || '', required: true },
      { key: 'cartouche', label: 'Cartouche', type: 'select', options: E.cart.map(c => c.ref), value: '', required: true, help: 'La liste montre les références ; le stock est vérifié à l’enregistrement' },
      { key: 'quantite', label: 'Quantité', type: 'number', value: 1, required: true },
      { key: 'demandeur', label: 'Demandeur', value: '' },
      { key: 'unite', label: 'Unité', value: '', list: ['DG', 'DFC', 'DRHJ', 'DCM', 'Secrétariat PDG', 'Comptabilité', 'Cellule Informatique', 'Agence Yaoundé'] },
      { key: 'demande_mail', label: 'Demande par mail du', value: '' },
      { key: 'valide_ci', label: 'Validée par le Chef CI', type: 'select', options: OUI_NON, value: 'Oui' },
      { key: 'compteur', label: 'Compteur de pages de l’imprimante (si affiché)', type: 'number', value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer la sortie', value: 'form', primary: true }]);
    if (!v) return;
    const c = E.parRef.get(v.cartouche);
    const q = U.n0(v.quantite);
    if (c && !c.compat.includes(String(v.imprimante).toUpperCase()) && c.compat.length) {
      if (!(await UI.confirm('Cartouche non compatible', '« ' + (c.row.designation || c.ref) + ' » n’est pas notée compatible avec ' + v.imprimante + ' (compatibles : ' + c.compat.join(', ') + '). Enregistrer quand même ?'))) return;
    }
    if (c && q > c.stock && !(await UI.confirm('Stock insuffisant', 'Il ne reste que ' + f(c.stock) + ' « ' + (c.row.designation || c.ref) + ' ». Enregistrer quand même ?'))) return;
    await S.undoable('Sortie d’encre', () => S.insert('encres_mouvements', { date: v.date, sens: 'Sortie', cartouche: v.cartouche, quantite: q, imprimante: v.imprimante, demandeur: v.demandeur || null, unite: v.unite || null, demande_mail: v.demande_mail || null, valide_ci: v.valide_ci || null, compteur: U.num(v.compteur), ordre: S.all('encres_mouvements').length + 1 }));
    UI.toastUndo ? UI.toastUndo('Sortie enregistrée') : UI.toast('Sortie enregistrée', 'ok');
    App.render();
  };
  P.encresEntree = async function (ref) {
    const E = P.encresCalc();
    const v = await UI.modal('Entrée d’encre', `<p class="help">Procédure 8b : la Cellule Informatique contrôle les cartouches et leur source à la livraison.</p>` + UI.formHtml([
      { key: 'date', label: 'Date de réception', type: 'date', value: U.iso(U.todayReal()), required: true },
      { key: 'cartouche', label: 'Cartouche', type: 'select', options: E.cart.map(c => c.ref), value: ref || '', required: true },
      { key: 'quantite', label: 'Quantité reçue', type: 'number', value: ref && E.parRef.get(ref) ? (E.parRef.get(ref).aCommander || 1) : 1, required: true },
      { key: 'prix', label: 'Prix unitaire (FCFA)', type: 'money', value: ref && E.parRef.get(ref) ? E.parRef.get(ref).row.prix : '' },
      { key: 'fournisseur', label: 'Fournisseur', value: '', list: P.prestNames ? P.prestNames() : [] },
      { key: 'bc', label: 'N° du bon de commande', value: '' },
      { key: 'controle_ci', label: 'Contrôlée par la Cellule Informatique', type: 'select', options: OUI_NON, value: 'Oui' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer l’entrée', value: 'form', primary: true }]);
    if (!v) return;
    await S.undoable('Entrée d’encre', () => S.insert('encres_mouvements', { date: v.date, sens: 'Entrée', cartouche: v.cartouche, quantite: U.n0(v.quantite), prix: U.num(v.prix), fournisseur: v.fournisseur || null, bc: v.bc || null, controle_ci: v.controle_ci || null, ordre: S.all('encres_mouvements').length + 1 }));
    const c = S.all('encres_cartouches').find(x => String(x.reference || '').trim() === v.cartouche);
    if (c && U.num(v.prix) !== null && U.num(c.prix) === null) await S.update('encres_cartouches', c.id, { prix: U.num(v.prix) });
    UI.toastUndo ? UI.toastUndo('Entrée enregistrée') : UI.toast('Entrée enregistrée', 'ok');
    App.render();
  };
  P.encresMaint = async function (imprimante, type) {
    const v = await UI.modal(type === 'Panne signalée' ? 'Signaler une panne' : 'Noter une maintenance', UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: U.iso(U.todayReal()), required: true },
      { key: 'imprimante', label: 'Imprimante', type: 'select', options: impCodes(), value: imprimante || '', required: true },
      { key: 'type', label: 'Type', type: 'select', options: TYPES_MAINT, value: type || 'Maintenance trimestrielle' },
      { key: 'description', label: 'Description', type: 'textarea', value: '' },
      { key: 'prestataire', label: 'Prestataire', value: '', list: P.prestNames ? P.prestNames() : [], help: 'Panne avancée (10f) : le Chef CI et l’AD proposent un prestataire au PDG, après avoir contacté le fournisseur de l’imprimante' },
      { key: 'cout', label: 'Coût (FCFA)', type: 'money', value: '' },
      { key: 'statut', label: 'Statut', type: 'select', options: STATUTS_MAINT, value: type === 'Panne signalée' ? 'À faire' : 'Fait' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await S.insert('imprimantes_maint', { date: v.date, imprimante: v.imprimante, type: v.type, description: v.description || null, prestataire: v.prestataire || null, cout: U.num(v.cout), statut: v.statut, ordre: S.all('imprimantes_maint').length + 1 });
    const imp = S.all('imprimantes').find(r => r.code === v.imprimante);
    if (imp) {
      if (v.type === 'Panne signalée' && v.statut !== 'Fait' && imp.etat !== 'En panne') await S.update('imprimantes', imp.id, { etat: 'En panne' });
      if (v.statut === 'Fait' && imp.etat === 'En panne' && /réparation|intervention/i.test(v.type)) await S.update('imprimantes', imp.id, { etat: 'Bon' });
    }
    UI.toast('Enregistré', 'ok');
    App.render();
  };

  // ================= RAPPORT MENSUEL =================
  P.encresRapportHtml = function (m) {
    const O = P.syOutils, E = P.encresCalc();
    const fin = m + '-' + String(U.lastDay(Number(m.slice(0, 4)), Number(m.slice(5)))).padStart(2, '0');
    const deb = m + '-01';
    const SO = E.sortiesMois(m), EN = E.entreesMois(m);
    const qS = U.sum(SO.map(x => U.n0(x.quantite))), cS = U.sum(SO.map(x => U.n0(x.quantite) * E.prixDe(x)));
    const qE = U.sum(EN.map(x => U.n0(x.quantite))), cE = U.sum(EN.map(x => U.n0(x.quantite) * E.prixDe(x)));
    const trois = [1, 2, 3].map(n => moisAvant(m, n));
    const lignesImp = E.imp.map(i => {
      const so = SO.filter(x => String(x.imprimante || '').toUpperCase() === String(i.code || '').toUpperCase());
      const q = U.sum(so.map(x => U.n0(x.quantite)));
      const moy = U.sum(trois.map(t => i.qteMois(t))) / 3;
      const det = {}; so.forEach(x => { det[x.cartouche] = (det[x.cartouche] || 0) + U.n0(x.quantite); });
      return { i, q, cout: U.sum(so.map(x => U.n0(x.quantite) * E.prixDe(x))), moy, det: Object.entries(det).map(([k, v]) => nomCart(k) + ' × ' + v).join(', ') };
    });
    const stocks = E.cart.map(c => {
      const d0 = stockAu(E, c, U.iso(U.dn(deb) - 1));
      const e = U.sum(EN.filter(x => String(x.cartouche || '').trim() === c.ref).map(x => U.n0(x.quantite)));
      const s = U.sum(SO.filter(x => String(x.cartouche || '').trim() === c.ref).map(x => U.n0(x.quantite)));
      const f1 = stockAu(E, c, fin);
      return { c, d0, e, s, f1, statut: c.statut === 'à saisir' ? 'à saisir' : (f1 <= 0 ? 'RUPTURE' : (f1 <= U.n0(c.row.seuil) ? 'BAS' : 'OK')) };
    });
    const maints = S.all('imprimantes_maint').filter(r => ym(r.date) === m).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const six = [5, 4, 3, 2, 1, 0].map(n => moisAvant(m, n));
    const g = O.imageGraphique({ type: 'bar', data: { labels: six.map(mCourt), datasets: [{ label: 'Cartouches sorties', data: six.map(x => U.sum(E.sortiesMois(x).map(y => U.n0(y.quantite)))), backgroundColor: O.ROUGE, borderRadius: 3 }, { label: 'Cartouches reçues', data: six.map(x => U.sum(E.entreesMois(x).map(y => U.n0(y.quantite)))), backgroundColor: O.GRIS, borderRadius: 3 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0, font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }, 640, 200);
    const aCmd = stocks.filter(x => x.statut === 'BAS' || x.statut === 'RUPTURE');
    const valeurFin = U.sum(stocks.map(x => x.f1 * U.n0(x.c.row.prix)));
    const rap = S.all('encres_rapports').find(r => r.mois === m);
    const actifs = lignesImp.filter(x => x.q || x.moy);
    return `<div class="sy enc-rap">
      ${O.entete('ENCRES ET IMPRIMANTES · RAPPORT MENSUEL', 'Mois de ' + esc(mLong(m)) + ' · Moyens généraux · montants en FCFA')}
      <div class="sy-ks sy-ks5">
        ${O.carte('Cartouches sorties', f(qS), cS ? f(cS) + ' FCFA' : SO.length + ' sortie(s)', 'main')}
        ${O.carte('Cartouches reçues', f(qE), cE ? f(cE) + ' FCFA' : EN.length + ' entrée(s)')}
        ${O.carte('Stock en fin de mois', f(U.sum(stocks.filter(x => x.statut !== 'à saisir').map(x => x.f1))), valeurFin ? f(valeurFin) + ' FCFA' : 'cartouches')}
        ${O.carte('À commander', aCmd.length, aCmd.length ? 'références sous le seuil' : 'aucune', aCmd.length ? 'red' : '')}
        ${O.carte('Interventions', maints.length, maints.filter(r => /panne/i.test(r.type || '')).length + ' panne(s)')}
      </div>
      <h2>Consommation par imprimante</h2>
      ${actifs.length ? `<table class="sy-tb"><thead><tr><th>Imprimante</th><th>Emplacement</th><th>Cartouches du mois</th><th>Qté</th><th>Moy. 3 mois</th><th>Coût</th></tr></thead><tbody>${actifs.map(x => `<tr><td><b>${esc(x.i.code)}</b> ${esc([x.i.row.marque, x.i.row.modele].filter(Boolean).join(' '))}</td><td>${esc(x.i.row.emplacement || '')}</td><td>${esc(x.det || '—')}</td><td class="r"><b>${f(x.q)}</b></td><td class="r">${x.moy ? U.fmtNum(Math.round(x.moy * 10) / 10) : ''}${x.moy && x.q > x.moy * 1.5 ? ' ▲' : ''}</td><td class="r">${x.cout ? f(x.cout) : ''}</td></tr>`).join('')}<tr class="tot"><td colspan="3">Total</td><td class="r">${f(qS)}</td><td></td><td class="r">${cS ? f(cS) : ''}</td></tr></tbody></table><p class="sy-note">▲ : consommation du mois supérieure de plus de 50 % à la moyenne des 3 mois précédents.</p>` : '<p class="sy-note">Aucune cartouche sortie ce mois.</p>'}
      <h2>Évolution sur 6 mois</h2><div class="sy-g1">${g}</div>
      <h2>État du stock (fiche de suivi des stocks)</h2>
      <table class="sy-tb"><thead><tr><th>Désignation</th><th>Référence</th><th>Début</th><th>Entrées</th><th>Sorties</th><th>Stock</th><th>Seuil</th><th>Observations</th></tr></thead><tbody>${stocks.map(x => `<tr><td>${esc(x.c.row.designation || '')}</td><td>${esc(x.c.ref)}</td><td class="r">${x.statut === 'à saisir' ? '' : f(x.d0)}</td><td class="r">${x.e ? f(x.e) : ''}</td><td class="r">${x.s ? f(x.s) : ''}</td><td class="r"><b>${x.statut === 'à saisir' ? '' : f(x.f1)}</b></td><td class="r">${f(x.c.row.seuil)}</td><td>${x.statut === 'OK' ? '' : x.statut === 'à saisir' ? '<i>stock de départ à saisir</i>' : `<b class="t-${x.statut === 'RUPTURE' ? 'red' : 'orange'}">${x.statut}</b>`}${(x.statut === 'BAS' || x.statut === 'RUPTURE') && x.c.aCommander ? ' · commander ' + f(x.c.aCommander) : ''}</td></tr>`).join('')}</tbody></table>
      ${EN.length ? `<h2>Entrées du mois</h2><table class="sy-tb"><thead><tr><th>Date</th><th>Cartouche</th><th>Qté</th><th>Fournisseur</th><th>BC</th><th>Contrôle CI</th><th>Montant</th></tr></thead><tbody>${EN.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map(x => `<tr><td>${esc(U.fmtDate(x.date))}</td><td>${esc(nomCart(x.cartouche))}</td><td class="r">${f(x.quantite)}</td><td>${esc(x.fournisseur || '')}</td><td>${esc(x.bc || '')}</td><td>${esc(x.controle_ci || '')}</td><td class="r">${E.prixDe(x) ? f(U.n0(x.quantite) * E.prixDe(x)) : ''}</td></tr>`).join('')}</tbody></table>` : ''}
      ${SO.length ? `<h2>Sorties du mois</h2><table class="sy-tb"><thead><tr><th>Date</th><th>Imprimante</th><th>Cartouche</th><th>Qté</th><th>Demandeur</th><th>Demande</th><th>Validé CI</th></tr></thead><tbody>${SO.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map(x => `<tr><td>${esc(U.fmtDate(x.date))}</td><td>${esc(x.imprimante || '')}</td><td>${esc(nomCart(x.cartouche))}</td><td class="r">${f(x.quantite)}</td><td>${esc([x.demandeur, x.unite].filter(Boolean).join(' · '))}</td><td>${esc(x.demande_mail || '')}</td><td>${esc(x.valide_ci || '')}</td></tr>`).join('')}</tbody></table>` : ''}
      <h2>Maintenance et pannes</h2>
      ${maints.length ? `<table class="sy-tb"><thead><tr><th>Date</th><th>Imprimante</th><th>Type</th><th>Description</th><th>Prestataire</th><th>Statut</th><th>Coût</th></tr></thead><tbody>${maints.map(r => `<tr><td>${esc(U.fmtDate(r.date))}</td><td>${esc(r.imprimante || '')}</td><td>${esc(r.type || '')}</td><td>${esc(r.description || '')}</td><td>${esc(r.prestataire || '')}</td><td>${esc(r.statut || '')}</td><td class="r">${r.cout ? f(r.cout) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="sy-note">Aucune intervention ce mois.</p>'}
      ${E.maintAFaire.length ? `<p class="sy-note"><b>Maintenances à prévoir :</b> ${E.maintAFaire.map(i => esc(i.code) + ' (' + (i.prochaine === null ? 'à planifier' : U.fmtDate(U.iso(i.prochaine))) + ')').join(', ')}.</p>` : ''}
      ${rap && rap.note ? `<h2>Observations</h2><p>${esc(rap.note)}</p>` : ''}
      ${O.signatures(S.param('enc_sig1', 'L’Attaché(e) de Direction'), S.param('enc_sig2', 'Le Chef de la Cellule Informatique'))}
    </div>`;
  };
  P.encresRapport = function (m) {
    UI.printDoc('Encres et imprimantes · rapport de ' + mLong(m), P.encresRapportHtml(m), true);
    sansEntete(true);
  };
  // Consommation par imprimante sur l’année, par mois ou par trimestre
  P.encresConsoHtml = function (y, mode, imprimer) {
    const E = P.encresCalc();
    const mois = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0'));
    const cols = mode === 'trim' ? ['T1', 'T2', 'T3', 'T4'].map(t => ({ l: t, ms: mois.filter(m => trim(m) === t) })) : mois.map(m => ({ l: U.MOIS_COURT[Number(m.slice(5)) - 1], ms: [m] }));
    const val = (fn, ms) => U.sum(ms.map(fn));
    const lignes = E.imp.map(i => ({ i, v: cols.map(c => val(i.qteMois, c.ms)), cout: val(i.coutMois, mois) })).filter(x => U.sum(x.v) || !imprimer);
    const tot = cols.map((c, k) => U.sum(lignes.map(x => x.v[k])));
    const cart = E.cart.map(c => ({ c, v: cols.map(col => U.sum(E.sorties.filter(s => String(s.cartouche || '').trim() === c.ref && col.ms.includes(ym(s.date))).map(s => U.n0(s.quantite)))) })).filter(x => U.sum(x.v));
    return `<table class="${imprimer ? 'sy-tb sy-tb12' : 'grid-t enc-mat'}"><thead><tr><th>Imprimante</th>${cols.map(c => `<th class="r">${c.l}</th>`).join('')}<th class="r">Total</th><th class="r">Coût</th></tr></thead><tbody>
      ${lignes.map(x => `<tr><td><b>${esc(x.i.code)}</b> <small class="muted">${esc(x.i.row.emplacement || x.i.row.modele || '')}</small></td>${x.v.map(v => `<td class="r">${v || ''}</td>`).join('')}<td class="r"><b>${U.sum(x.v) || ''}</b></td><td class="r">${x.cout ? f(x.cout) : ''}</td></tr>`).join('')}
      <tr class="tot"><td>Total</td>${tot.map(v => `<td class="r">${v || ''}</td>`).join('')}<td class="r">${U.sum(tot) || ''}</td><td class="r">${f(U.sum(lignes.map(x => x.cout))) || ''}</td></tr></tbody></table>
      ${cart.length ? `<h3 class="fx-g">Par cartouche</h3><table class="${imprimer ? 'sy-tb sy-tb12' : 'grid-t enc-mat'}"><thead><tr><th>Cartouche</th>${cols.map(c => `<th class="r">${c.l}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>${cart.map(x => `<tr><td>${esc(x.c.row.designation || x.c.ref)}</td>${x.v.map(v => `<td class="r">${v || ''}</td>`).join('')}<td class="r"><b>${U.sum(x.v)}</b></td></tr>`).join('')}</tbody></table>` : ''}`;
  };

  // ================= PAGE ENCRES ET IMPRIMANTES =================
  P.encTab = 'vue';
  P.encMois = null;
  P.encAnnee = null;
  P.encMode = 'mois';
  P.encres = function (el, C) {
    const E = C && C.encres ? C.encres : P.encresCalc();
    const mc = moisCourant();
    P.head(el, 'Encres et imprimantes', 'Stock des cartouches centralisé chez l’AD, sorties sur demande validée par le Chef de la Cellule Informatique, consommation par imprimante et maintenance (procédure impressions, articles 8 et 10).', [
      { label: '＋ Sortie d’encre', run: () => P.encresSortie() },
      { label: '＋ Entrée d’encre', run: () => P.encresEntree() },
      { label: '🖨 Rapport du mois', run: () => P.encresRapport(P.encMois || moisAvant(mc, 1)) }
    ]);
    const qMois = U.sum(E.sortiesMois(mc).map(x => U.n0(x.quantite)));
    const cMois = U.sum(E.sortiesMois(mc).map(x => U.n0(x.quantite) * E.prixDe(x)));
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Imprimantes', value: E.imp.length, sub: E.imp.filter(i => i.row.connexion === 'Réseau').length + ' en réseau · ' + E.imp.filter(i => i.row.etat === 'En panne').length + ' en panne', tone: E.imp.some(i => i.row.etat === 'En panne') ? 'orange' : '' }),
      UI.kpi({ label: 'Cartouches en stock', value: f(U.sum(E.cart.map(c => Math.max(0, c.stock)))), sub: E.cart.length + ' références' + (U.sum(E.cart.map(c => c.valeur)) ? ' · ' + f(U.sum(E.cart.map(c => c.valeur))) + ' FCFA' : '') }),
      UI.kpi({ label: 'À commander', value: E.aCommander.length, sub: E.aCommander.filter(c => c.statut === 'RUPTURE').length + ' en rupture', tone: E.aCommander.some(c => c.statut === 'RUPTURE') ? 'red' : (E.aCommander.length ? 'orange' : 'green') }),
      UI.kpi({ label: 'Sorties ce mois', value: f(qMois), sub: cMois ? f(cMois) + ' FCFA' : 'cartouches' }),
      UI.kpi({ label: 'Maintenances à faire', value: E.maintAFaire.length, sub: E.imp.filter(i => i.maintStatut === 'à planifier').length + ' à planifier', tone: E.imp.some(i => i.maintStatut === 'EN RETARD') ? 'red' : '' })
    ].join('');
    const tabs = [['vue', 'layout-dashboard', 'Vue d’ensemble'], ['imprimantes', 'printer', 'Imprimantes (' + E.imp.length + ')'], ['cartouches', 'droplet', 'Cartouches (' + E.cart.length + ')'], ['mouvements', 'history', 'Entrées et sorties'], ['conso', 'chart-column', 'Consommation'], ['maint', 'wrench', 'Maintenance'], ['rapport', 'file-check', 'Rapport mensuel']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, ic, l]) => `<button class="tab ${P.encTab === id ? 'on' : ''}" data-tab="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.encTab = b.dataset.tab; App.render(); });
    const body = P.section(el, 'tab-body');
    if (P.encTab === 'imprimantes') { const cfg = CFG.imprimantes(E); cfg.actions = [{ label: 'Sortie', icon: 'droplet', title: 'Sortie d’encre pour cette imprimante', run: o => P.encresSortie(o.row.code) }, { label: 'Panne', icon: 'wrench', title: 'Signaler une panne', run: o => P.encresMaint(o.row.code, 'Panne signalée') }]; UI.grid(body, cfg); return; }
    if (P.encTab === 'cartouches') { const cfg = CFG.encresCartouches(E); cfg.actions = [{ label: 'Entrée', icon: 'package-plus', title: 'Enregistrer une réception', run: o => P.encresEntree(o.ref) }]; UI.grid(body, cfg); return; }
    if (P.encTab === 'mouvements') { UI.grid(body, CFG.encresMouvements(E)); return; }
    if (P.encTab === 'maint') { const t = P.card(body, null, 'enc-tool'); t.innerHTML = `<div class="toolbar"><button class="btn" data-m>${UI.lu('wrench')} Noter une maintenance</button><button class="btn" data-p>${UI.lu('triangle-alert')} Signaler une panne</button><span class="help">Maintenance tous les ${S.paramNum('imprimantes_periodicite', 90)} jours (réglage dans Paramètres). Une maintenance « Fait » met à jour la prochaine date.</span></div>`; t.querySelector('[data-m]').onclick = () => P.encresMaint(); t.querySelector('[data-p]').onclick = () => P.encresMaint('', 'Panne signalée'); UI.grid(P.section(body), CFG.imprimantesMaint()); return; }
    if (P.encTab === 'conso') {
      const y = P.encAnnee || mc.slice(0, 4);
      const ans = [...new Set([mc.slice(0, 4)].concat(E.MV.map(m => String(m.date || '').slice(0, 4)).filter(Boolean)))].sort().reverse();
      const c = P.card(body, 'Consommation par imprimante · ' + y, 'enc-conso');
      c.innerHTML = `<div class="toolbar"><label>Année <select data-y>${ans.map(a => `<option ${a === y ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <div class="seg"><button class="btn ${P.encMode === 'mois' ? 'primary' : ''}" data-mode="mois">Par mois</button><button class="btn ${P.encMode === 'trim' ? 'primary' : ''}" data-mode="trim">Par trimestre</button></div><span class="grow"></span><button class="btn" data-pr>${UI.lu('printer')} Imprimer</button></div>
        <div class="chart-box"><canvas></canvas></div><div class="grid-scroll">${P.encresConsoHtml(y, P.encMode, false)}</div>`;
      c.querySelector('[data-y]').onchange = e => { P.encAnnee = e.target.value; App.render(); };
      c.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { P.encMode = b.dataset.mode; App.render(); });
      c.querySelector('[data-pr]').onclick = () => { UI.printDoc('Consommation d’encre par imprimante · ' + y, `<div class="sy">${P.syOutils.entete('CONSOMMATION D’ENCRE PAR IMPRIMANTE · ' + y, (P.encMode === 'trim' ? 'Par trimestre' : 'Par mois') + ' · nombre de cartouches sorties')}${P.encresConsoHtml(y, P.encMode, true)}</div>`, true); sansEntete(true); };
      const mois = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0'));
      const top = E.imp.map(i => ({ i, t: U.sum(mois.map(i.qteMois)) })).filter(x => x.t).sort((a, b) => b.t - a.t).slice(0, 6);
      const pal = ['#dc1d24', '#666b70', '#2f5597', '#f4a259', '#7fb069', '#9c6ade'];
      const tr = P.encMode === 'trim';
      const lab = tr ? ['T1', 'T2', 'T3', 'T4'] : U.MOIS_COURT;
      const serie = fn => (tr ? [0, 1, 2, 3].map(q => U.sum(mois.slice(q * 3, q * 3 + 3).map(fn))) : mois.map(fn));
      if (UI.chart) UI.chart(c.querySelector('canvas'), { type: 'bar', data: { labels: lab, datasets: top.length ? top.map((x, k) => ({ label: x.i.code, data: serie(x.i.qteMois), backgroundColor: pal[k], stack: 's' })) : [{ label: 'Cartouches sorties', data: lab.map(() => 0), backgroundColor: pal[0] }] }, options: { scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } } });
      return;
    }
    if (P.encTab === 'rapport') {
      const m = P.encMois || moisAvant(mc, 1);
      const choix = Array.from({ length: 12 }, (_, i) => moisAvant(mc, i));
      const rap = S.all('encres_rapports').find(r => r.mois === m);
      const c = P.card(body, null, 'enc-rap-tool');
      c.innerHTML = `<div class="toolbar"><label>Mois <select data-m>${choix.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${esc(mLong(x))}</option>`).join('')}</select></label>
        <button class="btn primary" data-pr>${UI.lu('printer')} Imprimer le rapport</button><button class="btn" data-obs>${UI.lu('pen')} Observations</button>
        <button class="btn" data-fait>${UI.lu('circle-check-big')} ${rap && rap.fait_le ? 'Transmis le ' + esc(U.fmtDate(rap.fait_le)) : 'Marquer comme transmis'}</button>
        <span class="help">Rapport à faire chaque mois à partir du ${S.paramNum('encres_jour_rapport', 5)} (rappel dans les urgences tant qu’il n’est pas marqué transmis).</span></div>
        <div class="rap-wrap"><div class="rap-a4 enc-apercu">${P.encresRapportHtml(m)}</div></div>`;
      c.querySelector('[data-m]').onchange = e => { P.encMois = e.target.value; App.render(); };
      c.querySelector('[data-pr]').onclick = () => P.encresRapport(m);
      const save = async patch => { const r = S.all('encres_rapports').find(x => x.mois === m); if (r) await S.update('encres_rapports', r.id, patch); else await S.insert('encres_rapports', Object.assign({ mois: m, ordre: S.all('encres_rapports').length + 1 }, patch)); App.render(); };
      c.querySelector('[data-obs]').onclick = async () => { const v = await UI.modal('Observations · ' + mLong(m), UI.formHtml([{ key: 'note', label: 'Observations (imprimées dans le rapport)', type: 'textarea', value: rap ? rap.note || '' : '' }]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]); if (v) await save({ note: v.note || null }); };
      c.querySelector('[data-fait]').onclick = async () => { const v = await UI.modal('Rapport transmis · ' + mLong(m), UI.formHtml([{ key: 'fait_le', label: 'Transmis le', type: 'date', value: rap && rap.fait_le ? rap.fait_le : U.iso(U.todayReal()) }, { key: 'transmis_a', label: 'Transmis à', value: rap ? rap.transmis_a || '' : '', list: ['PDG', 'DFC', 'Chef de la Cellule Informatique'] }]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]); if (v) await save({ fait_le: v.fait_le || null, transmis_a: v.transmis_a || null }); };
      return;
    }
    // Vue d’ensemble
    const c1 = P.card(body, 'À faire', 'enc-faire');
    const prec = moisAvant(mc, 1);
    const rapFait = S.all('encres_rapports').some(r => r.mois === prec && r.fait_le);
    const items = [];
    E.aCommander.forEach(c => items.push(`<li class="t-${c.statut === 'RUPTURE' ? 'red' : 'orange'}"><b>${esc(c.row.designation || c.ref)}</b> : ${c.statut === 'RUPTURE' ? 'rupture' : 'stock bas'} (${f(c.stock)} / seuil ${f(c.row.seuil)})${c.aCommander ? ', commander <b>' + f(c.aCommander) + '</b>' : ''} <button class="linkbtn" data-in="${esc(c.ref)}">réception</button></li>`));
    E.imp.filter(i => i.maintStatut === 'EN RETARD' || i.maintStatut === 'bientôt').forEach(i => items.push(`<li class="t-${i.maintStatut === 'EN RETARD' ? 'red' : 'orange'}">Maintenance <b>${esc(i.code)}</b> (${esc(i.row.emplacement || '')}) ${i.maintStatut === 'EN RETARD' ? 'en retard depuis le' : 'prévue le'} ${esc(U.fmtDate(U.iso(i.prochaine)))} <button class="linkbtn" data-mt="${esc(i.code)}">noter</button></li>`));
    E.imp.filter(i => i.panne).forEach(i => items.push(`<li class="t-red">Panne <b>${esc(i.code)}</b> : ${esc(i.panne.description || i.panne.type || '')} (depuis le ${esc(U.fmtDate(i.panne.date))})</li>`));
    if (E.aSaisir.length) items.push(`<li class="t-orange">Saisir le stock de départ de ${E.aSaisir.length} cartouche(s) : compte le magasin et note les quantités dans « Stock de départ » <button class="linkbtn" data-cart>saisir</button></li>`);
    if (!rapFait && E.MV.length) items.push(`<li class="t-orange">Rapport mensuel de ${esc(mLong(prec))} à imprimer et transmettre <button class="linkbtn" data-rap>ouvrir</button></li>`);
    const nonConf = E.cart.filter(c => c.row.confirme !== 'Oui').length;
    if (nonConf) items.push(`<li class="t-grey">${nonConf} référence(s) de cartouche à faire confirmer par la Cellule Informatique (procédure 8a) <button class="linkbtn" data-cart2>voir</button></li>`);
    const aPlan = E.imp.filter(i => i.maintStatut === 'à planifier').length;
    if (aPlan) items.push(`<li class="t-grey">${aPlan} imprimante(s) sans date de dernière maintenance <button class="linkbtn" data-imp>compléter</button></li>`);
    c1.innerHTML = items.length ? `<ul class="pv-todo">${items.join('')}</ul>` : '<p class="muted">Rien à faire : stock suffisant, maintenances à jour.</p>';
    c1.querySelectorAll('[data-in]').forEach(b => b.onclick = () => P.encresEntree(b.dataset.in));
    c1.querySelectorAll('[data-mt]').forEach(b => b.onclick = () => P.encresMaint(b.dataset.mt));
    const go = (sel, tab) => { const b = c1.querySelector(sel); if (b) b.onclick = () => { P.encTab = tab; App.render(); }; };
    go('[data-rap]', 'rapport'); go('[data-cart]', 'cartouches'); go('[data-cart2]', 'cartouches'); go('[data-imp]', 'imprimantes');
    // Cartes des imprimantes
    const c2 = P.card(body, 'Imprimantes et cartouches', 'enc-imps');
    c2.innerHTML = `<div class="enc-grid">${E.imp.map(i => {
      const pire = i.compat.find(c => c.statut === 'RUPTURE') || i.compat.find(c => c.statut === 'BAS');
      const t = i.row.etat === 'En panne' ? 'red' : (pire ? (pire.statut === 'RUPTURE' ? 'red' : 'orange') : (i.row.etat === 'Moyen, à suivre' ? 'orange' : 'green'));
      return `<div class="enc-c t-${t}"><div class="enc-c-h"><b>${esc(i.code)}</b><span class="tag ${UI.tone(i.row.etat) || ''}">${esc(i.row.etat || '')}</span></div>
        <div class="enc-c-m">${esc([i.row.marque, i.row.modele].filter(Boolean).join(' '))}</div>
        <div class="enc-c-d">${UI.lu('map-pin')} ${esc(i.row.emplacement || '—')}${i.row.connexion ? ' · ' + esc(i.row.connexion) : ''}</div>
        <div class="enc-c-k">${i.compat.length ? i.compat.map(c => `<span class="enc-k k-${c.statut === 'OK' ? 'ok' : (c.statut === 'RUPTURE' ? 'ko' : (c.statut === 'BAS' ? 'bas' : 'na'))}" title="${esc(c.row.designation || c.ref)}"><i class="dot-${esc(String(c.row.couleur || '').toLowerCase().replace(/\s+/g, '-'))}"></i>${esc(c.row.designation || c.ref)} : <b>${c.statut === 'à saisir' ? '?' : f(c.stock)}</b></span>`).join('') : '<span class="muted">Cartouches à renseigner</span>'}</div>
        <div class="enc-c-f"><span>${i.dernSortie ? 'Dernière cartouche ' + esc(U.fmtDate(i.dernSortie)) : 'Aucune sortie'}</span><button class="mini" data-so="${esc(i.code)}">${UI.lu('droplet')} Sortie</button></div></div>`;
    }).join('')}</div>`;
    c2.querySelectorAll('[data-so]').forEach(b => b.onclick = () => P.encresSortie(b.dataset.so));
    // Graphique 12 mois
    const c3 = P.card(body, '12 derniers mois : cartouches sorties et reçues', 'enc-ch');
    c3.innerHTML = '<div class="chart-box"><canvas></canvas></div>';
    const douze = Array.from({ length: 12 }, (_, i) => moisAvant(mc, 11 - i));
    if (UI.chart) UI.chart(c3.querySelector('canvas'), { type: 'bar', data: { labels: douze.map(mCourt), datasets: [{ label: 'Sorties', data: douze.map(m => U.sum(E.sortiesMois(m).map(x => U.n0(x.quantite)))), backgroundColor: '#dc1d24' }, { label: 'Entrées', data: douze.map(m => U.sum(E.entreesMois(m).map(x => U.n0(x.quantite)))), backgroundColor: '#666b70' }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    const c4 = P.card(body, 'Bonnes pratiques', 'enc-bp');
    c4.innerHTML = `<ul class="enc-bp-l"><li>Relever le <b>compteur de pages</b> à chaque changement de cartouche : le logiciel compare les pages réelles au rendement annoncé et repère le gaspillage.</li><li>Garder un <b>stock minimal</b> par référence (seuil) et commander pour ${E.couv} mois de consommation moyenne.</li><li>N’acheter que des cartouches <b>validées par la Cellule Informatique</b> et contrôlées à la livraison (8a, 8b).</li><li>Une imprimante qui consomme nettement plus que sa moyenne est signalée ▲ dans le rapport mensuel.</li></ul>`;
  };

  // ================= PARC INFORMATIQUE =================
  CFG.parcInfo = I => ({
    id: 'parc_info', table: 'parc_info', title: 'Ordinateurs et matériel informatique', rows: () => I.rows, statusKey: o => o.row.etat, statusLabel: 'Tous les états',
    newRow: () => ({ type: 'Ordinateur portable', etat: 'Bon', numero: String(S.all('parc_info').length + 1), ordre: S.all('parc_info').length + 1 }),
    rowClass: o => (o.row.etat === 'Hors service' ? 'row-grey' : (o.aTraiter ? 'row-red' : '')),
    columns: [
      { key: 'numero', label: 'N°', width: 50 },
      { key: 'code_machine', label: 'Code machine', cellCls: 'strong nowrap' },
      { key: 'type', label: 'Type', options: TYPES_PC },
      { key: 'marque', label: 'Marque', combo: true, options: ['DELL', 'HP', 'LENOVO', 'ACER', 'ASUS', 'APPLE'] },
      { key: 'modele', label: 'Modèle', width: 170 },
      { key: 'serie', label: 'N° de série' },
      { key: 'utilisateur', label: 'Utilisateur', width: 180 },
      { key: 'unite', label: 'Unité' },
      { key: 'emplacement', label: 'Emplacement', combo: true, width: 160 },
      { key: 'etat', label: 'État', options: ETATS_PC, status: true },
      { key: 'note_sur20', label: 'Note /20', type: 'int' },
      { key: 'observation', label: 'Observation', type: 'longtext', width: 220 },
      { key: 'mise_service', label: 'Mise en service', type: 'date' },
      { key: 'age', label: 'Âge', calc: true, get: o => (o.ans === null ? '' : U.fmtNum(Math.round(o.ans * 10) / 10) + ' an(s)'), cellCls: '' },
      { key: 'renouv', label: 'Renouveler', calc: true, status: true, get: o => (o.renouv ? 'à renouveler' : '') },
      { key: 'entree_stock', label: 'Entrée en stock', type: 'date' },
      { key: 'affecte_le', label: 'Affecté le', type: 'date' }
    ]
  });
  CFG.parcInfoSuivi = () => ({
    id: 'parc_info_suivi', table: 'parc_info_suivi', title: 'Historique (affectations, pannes, réparations)', rows: () => S.all('parc_info_suivi').slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(r => ({ row: r, id: r.id })), statusKey: o => o.row.type, statusLabel: 'Tous les types',
    newRow: () => ({ date: U.iso(U.todayReal()), type: 'Panne', statut: 'À faire', ordre: S.all('parc_info_suivi').length + 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'poste', label: 'Poste (code machine)', options: () => S.all('parc_info').map(r => r.code_machine || r.serie).filter(Boolean) },
      { key: 'type', label: 'Type', options: TYPES_SUIVI_PC, status: true },
      { key: 'utilisateur', label: 'Utilisateur', width: 170 },
      { key: 'unite', label: 'Unité' },
      { key: 'description', label: 'Description', type: 'longtext', width: 240 },
      { key: 'prestataire', label: 'Prestataire', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'cout', label: 'Coût', type: 'money' },
      { key: 'statut', label: 'Statut', options: STATUTS_MAINT, status: true }
    ]
  });
  const nomPoste = r => r.code_machine || r.serie || ('N° ' + (r.numero || r.id));
  // Fiche d’affectation de matériel (modèle de la procédure des achats, page 16)
  P.ficheAffectationHtml = function (r, d) {
    d = d || {};
    const lignes = [r].concat(d.autres || []);
    const vide = Math.max(0, 6 - lignes.length);
    return `<div class="dc-fa"><div class="sy-top"><img src="img/logo-dc.png" alt=""><div><div class="sy-t">FICHE D’AFFECTATION DE MATÉRIEL</div><div class="sy-st">Procédure des achats · article 38</div></div></div>
      <table class="fa-id"><tr><td>N° :</td><td>${esc(d.numero || '')}</td></tr><tr><td>DATE :</td><td>${esc(U.fmtDate(d.date || r.affecte_le || U.iso(U.todayReal())))}</td></tr><tr><td>UNITÉ :</td><td>${esc(d.unite || r.unite || r.emplacement || '')}</td></tr><tr><td>UTILISATEUR :</td><td>${esc(d.utilisateur || r.utilisateur || '')}</td></tr></table>
      <table class="sy-tb fa-t"><thead><tr><th>DÉSIGNATION</th><th>RÉFÉRENCE</th><th>CODIFICATION</th></tr></thead><tbody>${lignes.map(x => `<tr><td>${esc([x.type, x.marque, x.modele].filter(Boolean).join(' '))}</td><td>${esc(x.serie || '')}</td><td>${esc(x.code_machine || '')}</td></tr>`).join('')}${'<tr><td>&nbsp;</td><td></td><td></td></tr>'.repeat(vide)}</tbody></table>
      <div class="fa-sig"><div>Visa Utilisateur</div><div>Visa Chef d’Unité</div></div><div class="fa-pdg">Président Directeur Général</div></div>`;
  };
  P.ficheAffectation = function (r, d) { UI.printDoc('Fiche d’affectation · ' + nomPoste(r), P.ficheAffectationHtml(r, d), true); sansEntete(false); };
  P.affecterPoste = async function (r) {
    const v = await UI.modal('Affecter · ' + nomPoste(r), UI.formHtml([
      { key: 'utilisateur', label: 'Utilisateur', value: r.utilisateur || '', required: true },
      { key: 'unite', label: 'Unité', value: r.unite || '' },
      { key: 'emplacement', label: 'Emplacement', value: /stock/i.test(r.emplacement || '') ? '' : (r.emplacement || '') },
      { key: 'date', label: 'Date', type: 'date', value: U.iso(U.todayReal()) },
      { key: 'numero', label: 'N° de la fiche d’affectation', value: '' },
      { key: 'imprimer', label: 'Imprimer la fiche d’affectation', type: 'select', options: OUI_NON, value: 'Oui' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Affecter', value: 'form', primary: true }]);
    if (!v) return;
    await S.update('parc_info', r.id, { utilisateur: v.utilisateur, unite: v.unite || null, emplacement: v.emplacement || null, affecte_le: v.date || null });
    await S.insert('parc_info_suivi', { date: v.date, poste: nomPoste(r), type: 'Affectation', utilisateur: v.utilisateur, unite: v.unite || null, description: v.numero ? 'Fiche d’affectation N° ' + v.numero : null, statut: 'Fait', ordre: S.all('parc_info_suivi').length + 1 });
    if (v.imprimer === 'Oui') P.ficheAffectation(S.get('parc_info', r.id) || r, v);
    App.render();
  };
  P.retourPoste = async function (r) {
    if (!(await UI.confirm('Retour au stock', 'Remettre ' + nomPoste(r) + ' au stock (utilisateur actuel : ' + (r.utilisateur || '—') + ') ?'))) return;
    await S.insert('parc_info_suivi', { date: U.iso(U.todayReal()), poste: nomPoste(r), type: 'Retour au stock', utilisateur: r.utilisateur || null, statut: 'Fait', ordre: S.all('parc_info_suivi').length + 1 });
    await S.update('parc_info', r.id, { utilisateur: null, emplacement: 'STOCK', affecte_le: null });
    App.render();
  };
  // Fiche d’inventaire du matériel (modèle de la procédure des achats, page 12)
  P.inventaireParcHtml = function (empl) {
    const I = P.parcInfoCalc();
    const L2 = I.rows.filter(o => !empl || (o.row.emplacement || '') === empl).sort((a, b) => String(a.row.emplacement || '').localeCompare(String(b.row.emplacement || ''), 'fr') || String(a.row.code_machine || '').localeCompare(String(b.row.code_machine || '')));
    return `<div class="sy">${P.syOutils.entete('FICHE D’INVENTAIRE DU MATÉRIEL', 'Parc informatique' + (empl ? ' · ' + esc(empl) : '') + ' · ' + L2.length + ' poste(s)')}
      <table class="sy-tb"><thead><tr><th>Référence</th><th>Désignation</th><th>Utilisateur</th><th>Emplacement</th><th>Qté théorique</th><th>Qté physique</th><th>Écarts</th><th>Observations</th></tr></thead><tbody>${L2.map(o => `<tr><td>${esc(o.row.code_machine || o.row.serie || '')}</td><td>${esc([o.row.marque, o.row.modele].filter(Boolean).join(' '))}</td><td>${esc(o.row.utilisateur || '')}</td><td>${esc(o.row.emplacement || '')}</td><td class="r">1</td><td></td><td></td><td>${esc(o.row.etat || '')}</td></tr>`).join('')}</tbody></table>
      <p class="sy-note">Commentaires :</p>${P.syOutils.signatures('Visa Chef d’Unité', 'Visa Chef Comptable')}</div>`;
  };

  P.infoTab = 'vue';
  P.informatique = function (el, C) {
    const I = C && C.parcInfo ? C.parcInfo : P.parcInfoCalc();
    const R = I.rows;
    P.head(el, 'Parc informatique', 'Ordinateurs de DC : utilisateur, état, âge, affectations et pannes. Les fiches d’affectation et d’inventaire suivent les modèles de la procédure des achats.', [
      { label: '🖨 Fiche d’inventaire', run: async () => { const empl = [...new Set(R.map(o => o.row.emplacement).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')); const v = await UI.modal('Fiche d’inventaire', UI.formHtml([{ key: 'e', label: 'Emplacement', type: 'select', options: ['Tous'].concat(empl), value: 'Tous' }]), [{ label: 'Annuler', value: null }, { label: 'Imprimer', value: 'form', primary: true }]); if (v) { UI.printDoc('Fiche d’inventaire du matériel', P.inventaireParcHtml(v.e === 'Tous' ? '' : v.e), true); sansEntete(true); } } },
      { label: 'Exporter (Excel)', run: () => G.Exporter && Exporter.grid(CFG.parcInfo(I), 'Parc informatique') }
    ]);
    const n = e => R.filter(o => o.row.etat === e).length;
    const ages = R.map(o => o.ans).filter(a => a !== null);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Postes', value: R.length, sub: I.actifs.length + ' en service ou en stock' }),
      UI.kpi({ label: 'En bon état', value: n('Bon'), sub: n('Moyen, à suivre') + ' à suivre', tone: 'green' }),
      UI.kpi({ label: 'Panne ou mauvais état', value: R.filter(o => o.aTraiter).length, sub: 'à réparer ou mauvais', tone: R.some(o => o.aTraiter) ? 'red' : 'green' }),
      UI.kpi({ label: 'Hors service', value: n('Hors service'), sub: 'à sortir de l’inventaire' }),
      UI.kpi({ label: 'En stock', value: R.filter(o => o.enStock).length, sub: 'sans utilisateur' }),
      UI.kpi({ label: 'Âge moyen', value: ages.length ? U.fmtNum(Math.round(U.sum(ages) / ages.length * 10) / 10) + ' an(s)' : '—', sub: R.filter(o => o.renouv).length + ' de plus de ' + I.age + ' ans', tone: R.some(o => o.renouv) ? 'orange' : '' })
    ].join('');
    const tabs = [['vue', 'layout-dashboard', 'Vue d’ensemble'], ['postes', 'laptop', 'Postes (' + R.length + ')'], ['suivi', 'history', 'Historique (' + S.all('parc_info_suivi').length + ')']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, ic, l]) => `<button class="tab ${P.infoTab === id ? 'on' : ''}" data-tab="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.infoTab = b.dataset.tab; App.render(); });
    const body = P.section(el, 'tab-body');
    if (P.infoTab === 'postes') {
      const cfg = CFG.parcInfo(I);
      cfg.actions = [{ label: 'Affecter', icon: 'user', title: 'Affecter à un utilisateur et imprimer la fiche d’affectation', run: o => P.affecterPoste(o.row) }, { label: 'Fiche', icon: 'printer', title: 'Imprimer la fiche d’affectation', run: o => P.ficheAffectation(o.row) }, { label: 'Retour', icon: 'rotate-ccw', title: 'Retour au stock', run: o => P.retourPoste(o.row) }];
      UI.grid(body, cfg); return;
    }
    if (P.infoTab === 'suivi') { UI.grid(body, CFG.parcInfoSuivi()); return; }
    // Vue d’ensemble
    const c1 = P.card(body, 'À traiter (' + R.filter(o => o.aTraiter || o.row.etat === 'Hors service').length + ')', 'pi-faire');
    const lst = R.filter(o => o.aTraiter || o.row.etat === 'Hors service').sort((a, b) => (a.row.etat === 'Hors service') - (b.row.etat === 'Hors service'));
    c1.innerHTML = lst.length ? `<table class="mini-t">${lst.map(o => `<tr class="link" data-hl="${o.id}"><td><b>${esc(nomPoste(o.row))}</b><br><small class="muted">${esc([o.row.marque, o.row.modele].filter(Boolean).join(' '))}</small></td><td>${esc(o.row.utilisateur || '—')}<br><small class="muted">${esc(o.row.emplacement || '')}</small></td><td>${esc(o.row.observation || '')}</td><td>${UI.chip(o.row.etat)}</td></tr>`).join('')}</table>` : '<p class="muted">Aucun poste en panne.</p>';
    c1.querySelectorAll('[data-hl]').forEach(x => x.onclick = () => { P.infoTab = 'postes'; App.go('informatique', { table: 'parc_info', id: Number(x.dataset.hl) }); });
    const c2 = P.card(body, 'Répartition', 'pi-ch');
    c2.innerHTML = '<div class="pi-charts"><div class="chart-box"><canvas></canvas></div><div class="chart-box"><canvas></canvas></div></div>';
    const cv = c2.querySelectorAll('canvas');
    const etats = ETATS_PC.map(e => [e, n(e)]).filter(x => x[1]);
    const cols = { 'Bon': '#2e9e5b', 'Moyen, à suivre': '#f4a259', 'Mauvais': '#dc1d24', 'À réparer': '#c0392b', 'Secours': '#2f5597', 'En stock': '#5b9bd5', 'Hors service': '#9aa0a6' };
    if (UI.chart) UI.chart(cv[0], { type: 'doughnut', data: { labels: etats.map(x => x[0]), datasets: [{ data: etats.map(x => x[1]), backgroundColor: etats.map(x => cols[x[0]] || '#666b70'), borderWidth: 2, borderColor: '#fff' }] }, options: { cutout: '58%', plugins: { legend: { position: 'right' }, title: { display: true, text: 'Par état' } } } });
    const ans = {}; R.forEach(o => { const y = o.row.mise_service ? String(o.row.mise_service).slice(0, 4) : 'Inconnue'; ans[y] = (ans[y] || 0) + 1; });
    const ks = Object.keys(ans).sort();
    if (UI.chart) UI.chart(cv[1], { type: 'bar', data: { labels: ks, datasets: [{ label: 'Postes mis en service', data: ks.map(k => ans[k]), backgroundColor: ks.map(k => (k !== 'Inconnue' && Number(k) <= new Date().getFullYear() - I.age ? '#dc1d24' : '#666b70')) }] }, options: { plugins: { legend: { display: false }, title: { display: true, text: 'Par année de mise en service (rouge : à renouveler)' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    const parE = {}; R.forEach(o => { const k = o.row.emplacement || '—'; parE[k] = parE[k] || { n: 0, ko: 0 }; parE[k].n++; if (o.aTraiter || o.row.etat === 'Hors service') parE[k].ko++; });
    const c3 = P.card(body, 'Par emplacement', 'pi-emp');
    c3.innerHTML = `<table class="mini-t">${Object.entries(parE).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td class="num">${v.n} poste(s)</td><td class="num">${v.ko ? `<span class="t-red">${v.ko} à traiter</span>` : ''}</td></tr>`).join('')}</table>`;
    const ren = R.filter(o => o.renouv);
    if (ren.length) { const c4 = P.card(body, 'À renouveler (plus de ' + I.age + ' ans) · ' + ren.length, 'pi-ren'); c4.innerHTML = `<table class="mini-t">${ren.sort((a, b) => b.ans - a.ans).map(o => `<tr><td><b>${esc(nomPoste(o.row))}</b> ${esc(o.row.modele || '')}</td><td>${esc(o.row.utilisateur || '—')}</td><td class="num">${U.fmtNum(Math.round(o.ans * 10) / 10)} ans</td><td>${UI.chip(o.row.etat)}</td></tr>`).join('')}</table>`; }
  };

  // ================= MENU, CRÉER, RECHERCHE, BADGES =================
  const g = (App.MENU || []).find(x => x.group === 'Moyens généraux');
  if (g) {
    if (!g.items.some(i => i[0] === 'encres')) g.items.splice(1, 0, ['encres', 'Encres et imprimantes', 'printer']);
    if (!g.items.some(i => i[0] === 'informatique')) g.items.splice(2, 0, ['informatique', 'Parc informatique', 'laptop']);
  }
  if (App.CREER) { const cg = App.CREER.find(x => x[0] === 'Moyens généraux'); if (cg) cg[1].push(['Sortie d’encre', 'droplet', () => P.encresSortie()], ['Entrée d’encre', 'package-plus', () => P.encresEntree()], ['Panne d’imprimante', 'wrench', () => P.encresMaint('', 'Panne signalée')]); }
  const badge0 = App.badge;
  App.badge = (id, C) => (id === 'encres' ? [C.encres ? C.encres.aCommander.length : 0, C.encres && C.encres.aCommander.some(c => c.statut === 'RUPTURE') ? 'red' : 'orange'] : (id === 'informatique' ? [C.parcInfo ? C.parcInfo.rows.filter(o => o.aTraiter).length : 0, 'orange'] : badge0(id, C)));
  const idx0 = App.searchIndex;
  if (idx0) App.searchIndex = function () {
    const idx = idx0();
    for (const r of S.all('imprimantes')) idx.push({ label: r.code + ' · ' + [r.marque, r.modele].filter(Boolean).join(' '), detail: 'Imprimante · ' + (r.emplacement || '') + ' · ' + (r.etat || ''), page: 'encres', table: 'imprimantes', id: r.id, txt: U.norm([r.code, r.marque, r.modele, r.emplacement, r.utilisateur, 'imprimante'].join(' ')) });
    for (const r of S.all('encres_cartouches')) idx.push({ label: r.designation || r.reference, detail: 'Cartouche ' + (r.reference || '') + ' · ' + (r.imprimantes || ''), page: 'encres', table: 'encres_cartouches', id: r.id, txt: U.norm([r.reference, r.designation, r.imprimantes, 'cartouche encre toner'].join(' ')) });
    for (const r of S.all('parc_info')) idx.push({ label: nomPoste(r) + ' · ' + [r.marque, r.modele].filter(Boolean).join(' '), detail: 'Ordinateur · ' + (r.utilisateur || 'sans utilisateur') + ' · ' + (r.etat || ''), page: 'informatique', table: 'parc_info', id: r.id, txt: U.norm([r.code_machine, r.serie, r.marque, r.modele, r.utilisateur, r.emplacement, 'ordinateur pc'].join(' ')) });
    return idx;
  };
  const go0 = App.go;
  App.go = function (page, hl) {
    if (page === 'encres' && hl && hl.table) P.encTab = { imprimantes: 'imprimantes', encres_cartouches: 'cartouches', encres_mouvements: 'mouvements', imprimantes_maint: 'maint' }[hl.table] || P.encTab;
    if (page === 'informatique' && hl && hl.table) P.infoTab = hl.table === 'parc_info_suivi' ? 'suivi' : 'postes';
    return go0.apply(this, arguments);
  };

  // ================= DONNÉES DE DÉPART (annexes 9 et 10) =================
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    if (S.param('init_v27_parc', '') === 'oui') return;
    if (App.edition !== 'vide') {
      App.step && App.step('Imprimantes et parc informatique…');
      try {
        const j = await fetch('parc-informatique-2025-11.json').then(r => r.json());
        if (!S.all('imprimantes').length) await S.batchInsert('imprimantes', j.imprimantes.map((r, i) => Object.assign({}, r, { ordre: i + 1 })));
        if (!S.all('encres_cartouches').length) await S.batchInsert('encres_cartouches', j.cartouches.map((r, i) => Object.assign({}, r, { ordre: i + 1 })));
        if (!S.all('parc_info').length) await S.batchInsert('parc_info', j.ordinateurs.map((r, i) => Object.assign({}, r, { ordre: i + 1 })));
      } catch (e) { console.warn('Parc informatique de départ non chargé', e); }
    }
    await S.setParam('init_v27_parc', 'oui', 'Imprimantes, cartouches et parc informatique chargés');
  };
})(window);
