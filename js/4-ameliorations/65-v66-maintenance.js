// Version 66 (10/11/2026) : Moyens généraux > « Maintenance et travaux ».
// Fiche de vie des équipements (climatiseurs, groupe électrogène, pompes…) et suivi de toutes les interventions
// de l’entreprise : climatisation, plomberie, électricité, peinture (site entier ou un bureau), menuiserie, etc.
// Sites de départ : siège DC Douala, bureaux DC Yaoundé, domiciles du PDG à Douala et Yaoundé (liste modifiable).
// Bonnes pratiques reprises de la GMAO : fiche d’identité + historique par équipement, plan d’entretien préventif
// par périodicité, coût cumulé, nombre de pannes, temps moyen entre pannes, délai moyen de réparation,
// avis de remplacement (âge, coût des réparations par rapport au prix d’achat, pannes répétées).
// Tout se règle dans Paramètres : Réglages (groupe « Maintenance ») et Listes de choix (catégories, sites, domaines…).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(Math.round(v)));
  const fc = v => f(v) + ' FCFA';
  const ym = d => String(d || '').slice(0, 7);
  const up = s => String(s || '').trim().toUpperCase();
  const auj = () => U.iso(U.todayReal());
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const sansEntete = multi => { const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); if (multi) z.dataset.multi = '1'; } };

  // ---------- Icône manquante (Lucide, licence ISC) ----------
  const ICO = { snowflake: '<path d="m10 20-1.25-2.5L6 18" /><path d="M10 4 8.75 6.5 6 6" /><path d="m14 20 1.25-2.5L18 18" /><path d="m14 4 1.25 2.5L18 6" /><path d="m17 21-3-6h-4" /><path d="m17 3-3 6 1.5 3" /><path d="M2 12h6.5L10 9" /><path d="m20 10-1.5 2 1.5 2" /><path d="M22 12h-6.5L14 15" /><path d="m4 10 1.5 2L4 14" /><path d="m7 21 3-6-1.5-3" /><path d="m7 3 3 6h4" />' };
  if (G.LUCIDE) for (const k in ICO) if (!G.LUCIDE[k]) G.LUCIDE[k] = ICO[k];

  // ---------- Listes de choix (Paramètres > Listes de choix) ----------
  const LISTES = {
    maint_sites: ['Siège DC Douala', 'Bureaux DC Yaoundé', 'Domicile du PDG Douala', 'Domicile du PDG Yaoundé', 'Autre site'],
    // nombre = entretien préventif tous les (jours) ; 0 = pas d’entretien programmé
    maint_categories: [['Climatiseur', 90], ['Groupe électrogène', 180], ['Pompe / surpresseur', 180], ['Chauffe-eau', 365], ['Réfrigérateur / congélateur', 180], ['Fontaine à eau', 90], ['Onduleur / régulateur', 180], ['Caméra / alarme', 180], ['Électroménager', 365], ['Autre', 0]],
    maint_domaines: ['Climatisation', 'Plomberie', 'Électricité', 'Peinture', 'Menuiserie', 'Maçonnerie', 'Toiture / étanchéité', 'Serrurerie', 'Vitrerie', 'Groupe électrogène', 'Sécurité incendie', 'Nettoyage / désinsectisation', 'Jardinage', 'Autre'],
    maint_types: ['Entretien préventif', 'Panne / dépannage', 'Réparation', 'Travaux', 'Installation', 'Remplacement', 'Contrôle / visite', 'Vérification des extincteurs', 'Recharge d’extincteur', 'Révision d’extincteur'],
    maint_statuts: ['Signalée', 'Devis demandé', 'Planifiée', 'En cours', 'Terminée', 'Annulée'],
    maint_etats: ['En service', 'En panne', 'Hors service', 'Réformé', 'En stock'],
    maint_priorites: ['Urgente', 'Normale', 'Peut attendre'],
    // nombre = jours entre deux rappels
    maint_frequences: [['Chaque mois', 30], ['Tous les 2 mois', 61], ['Chaque trimestre', 91], ['Chaque semestre', 182], ['Chaque année', 365]]
  };
  const LIB_LISTES = {
    maint_sites: 'Maintenance : sites (ville comprise)',
    maint_categories: 'Maintenance : catégories d’équipements',
    maint_domaines: 'Maintenance : domaines d’intervention',
    maint_types: 'Maintenance : types d’intervention',
    maint_statuts: 'Maintenance : statuts d’une intervention',
    maint_etats: 'Maintenance : états d’un équipement',
    maint_priorites: 'Maintenance : priorités',
    maint_frequences: 'Maintenance : fréquences des rappels (mois, 2 mois, trimestre, semestre, an)'
  };
  if (L.DEFAULT_LISTES) for (const [k, v] of Object.entries(LISTES)) if (!L.DEFAULT_LISTES[k]) L.DEFAULT_LISTES[k] = v.map(x => (Array.isArray(x) ? x : [x]));
  if (L.LISTES) for (const [k, v] of Object.entries(LIB_LISTES)) if (!L.LISTES[k]) L.LISTES[k] = v;
  if (L.LISTES_NOMBRE && !L.LISTES_NOMBRE.maint_categories) L.LISTES_NOMBRE.maint_categories = 'Entretien (jours)';
  if (L.LISTES_NOMBRE && !L.LISTES_NOMBRE.maint_frequences) L.LISTES_NOMBRE.maint_frequences = 'Jours';
  const liste = k => { try { const v = S.listValues(k); if (v && v.length) return v; } catch (e) { /* base pas prête */ } return LISTES[k].map(x => (Array.isArray(x) ? x[0] : x)); };
  const perCategorie = cat => { try { const x = S.list('maint_categories').find(l => l.valeur === cat); if (x) return U.n0(x.nombre); } catch (e) { /* */ } const d = LISTES.maint_categories.find(x => x[0] === cat); return d ? d[1] : 0; };
  // Fréquence choisie (« Chaque trimestre »…) en jours ; null si vide ou inconnue
  const joursFreq = fr => { if (U.isBlank(fr)) return null; try { const x = S.list('maint_frequences').find(l => l.valeur === fr); if (x && U.num(x.nombre)) return U.num(x.nombre); } catch (e) { /* */ } const d = LISTES.maint_frequences.find(x => x[0] === fr); return d ? d[1] : null; };
  const libFreq = j => { const d = (function () { try { return S.list('maint_frequences').map(l => [l.valeur, U.num(l.nombre)]); } catch (e) { return []; } })().concat(LISTES.maint_frequences).find(x => x[1] === j); return d ? d[0].toLowerCase() : 'tous les ' + j + ' jours'; };
  // Ville tirée du nom du site (Douala, Yaoundé ou autre)
  const villeDe = site => (/yaound/i.test(site || '') ? 'Yaoundé' : (/douala/i.test(site || '') ? 'Douala' : (U.isBlank(site) ? '—' : 'Autre')));
  P.maintVille = villeDe;
  // Domaine proposé d’après la catégorie de l’équipement
  const DOMAINE_DE = { 'Climatiseur': 'Climatisation', 'Groupe électrogène': 'Groupe électrogène', 'Pompe / surpresseur': 'Plomberie', 'Chauffe-eau': 'Plomberie', 'Fontaine à eau': 'Plomberie', 'Onduleur / régulateur': 'Électricité', 'Caméra / alarme': 'Électricité', 'Réfrigérateur / congélateur': 'Climatisation' };

  const TONES = { 'Signalée': 'orange', 'Devis demandé': 'orange', 'Planifiée': 'blue', 'En cours': 'blue', 'Terminée': 'green', 'Annulée': 'grey', 'En service': 'green', 'En panne': 'red', 'Hors service': 'grey', 'Réformé': 'grey', 'Urgente': 'red', 'à remplacer': 'red', 'sous garantie': 'green', 'garantie bientôt finie': 'orange' };
  const tone0 = UI.tone;
  UI.tone = s => TONES[s] || tone0(s);

  // ---------- Réglages (Paramètres > Réglages, groupe « Maintenance ») ----------
  const G_M = 'Maintenance';
  const PRM = [
    { cle: 'maint_alerte_jours', libelle: 'Maintenance : rappeler un entretien préventif (jours avant)', def: 15, type: 'number', groupe: G_M },
    { cle: 'maint_relance_jours', libelle: 'Maintenance : intervention ouverte en retard après (jours)', def: 7, type: 'number', groupe: G_M, aide: 'Une intervention « Urgente » est en retard dès le lendemain.' },
    { cle: 'maint_duree_vie', libelle: 'Maintenance : durée de vie par défaut d’un équipement (années)', def: 10, type: 'number', groupe: G_M, aide: 'Climatiseur split : 8 à 12 ans selon l’entretien. La durée saisie sur la fiche passe avant.' },
    { cle: 'maint_seuil_cout', libelle: 'Maintenance : proposer le remplacement quand les réparations dépassent (part du prix d’achat)', def: 0.5, type: 'pct', groupe: G_M },
    { cle: 'maint_pannes_an', libelle: 'Maintenance : proposer le remplacement à partir de (pannes en 12 mois)', def: 3, type: 'number', groupe: G_M },
    { cle: 'maint_garantie_jours', libelle: 'Maintenance : prévenir avant la fin de garantie (jours)', def: 30, type: 'number', groupe: G_M },
    { cle: 'maint_prefixe', libelle: 'Maintenance : préfixe du numéro d’intervention', def: 'INT', type: 'text', groupe: G_M },
    { cle: 'maint_titre_fiche', libelle: 'Maintenance : titre de la fiche de vie', def: 'FICHE DE VIE DE L’ÉQUIPEMENT', type: 'text', groupe: G_M },
    { cle: 'maint_titre_bon', libelle: 'Maintenance : titre du bon d’intervention', def: 'BON D’INTERVENTION', type: 'text', groupe: G_M },
    { cle: 'maint_visas', libelle: 'Maintenance : visas du bon d’intervention (séparés par ;)', def: 'Le prestataire;Le Responsable des Moyens Généraux;L’utilisateur du bureau', type: 'text', groupe: G_M },
    { cle: 'maint_types_correctifs', libelle: 'Maintenance : types comptés comme pannes (séparés par ;)', def: 'Panne / dépannage;Réparation', type: 'text', groupe: G_M },
    { cle: 'maint_types_preventifs', libelle: 'Maintenance : types qui remettent à zéro l’entretien préventif (séparés par ;)', def: 'Entretien préventif;Contrôle / visite', type: 'text', groupe: G_M }
  ];
  if (L.PARAMS) for (const p of PRM) if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p);
  if (L.PARAM_GROUPES_ORDRE && !L.PARAM_GROUPES_ORDRE.includes(G_M)) {
    const i = L.PARAM_GROUPES_ORDRE.indexOf('Moyens généraux');
    L.PARAM_GROUPES_ORDRE.splice(i < 0 ? L.PARAM_GROUPES_ORDRE.length : i + 1, 0, G_M);
  }
  // Délai commun des urgences (Paramètres › Alertes et urgences) : tout ce qui a une date y entre ce nombre de jours avant
  P.joursUrgence = () => { const v = U.num(S.param('jours_urgence', 7)); return v === null ? 7 : v; };
  const prm = k => { const d = PRM.find(x => x.cle === k); return d && (d.type === 'number' || d.type === 'pct') ? S.paramNum(k, d.def) : S.param(k, d ? d.def : ''); };
  const typesDe = k => String(prm(k) || '').split(';').map(x => x.trim().toLowerCase()).filter(Boolean);

  // Saisies courantes (l’utilisateur peut les ajouter)
  if (P.SAISIES) for (const t of ['interventions', 'equipements']) if (!P.SAISIES.includes(t)) P.SAISIES.push(t);
  if (P.TABLES_PAGES) Object.assign(P.TABLES_PAGES, { equipements: ['Équipements (fiches de vie)', 'maintenance'], interventions: ['Interventions et travaux', 'maintenance'] });

  // ================= CALCULS =================
  const estFini = r => /termin|annul/i.test(r.statut || '');
  const estAnnule = r => /annul/i.test(r.statut || '');
  P.maintCalc = function (T) {
    T = T === undefined ? U.todayReal() : T;
    const corr = typesDe('maint_types_correctifs'), prev = typesDe('maint_types_preventifs');
    const estCorr = r => corr.includes(String(r.type || '').trim().toLowerCase());
    const estPrev = r => prev.includes(String(r.type || '').trim().toLowerCase());
    const alerte = Math.max(prm('maint_alerte_jours'), P.joursUrgence ? P.joursUrgence() : 7), relance = prm('maint_relance_jours');
    const dvDef = prm('maint_duree_vie'), seuil = prm('maint_seuil_cout'), nbPannes = prm('maint_pannes_an'), garJ = prm('maint_garantie_jours');
    const INT = S.all('interventions').filter(r => !estAnnule(r));
    const eqs = S.all('equipements').map(r => {
      const code = up(r.code);
      const its = INT.filter(i => code && up(i.equipement) === code).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const prevFaits = its.filter(i => estPrev(i) && estFini(i)).map(i => i.date_fin || i.date).filter(Boolean);
      const dern = [r.derniere_maint].concat(prevFaits).filter(Boolean).sort().pop() || null;
      const per = joursFreq(r.frequence) || (U.num(r.periodicite) !== null ? U.num(r.periodicite) : perCategorie(r.categorie));
      const actif = !/hors service|réform|stock/i.test(r.etat || '');
      const base = dern || r.mise_service || null;
      const prochaine = per > 0 && actif && base ? U.dn(base) + per : null;
      const prevStatut = !(per > 0 && actif) ? '' : (prochaine === null ? 'à planifier' : (prochaine < T ? 'EN RETARD' : (prochaine - T <= alerte ? 'bientôt' : 'OK')));
      const ouvertes = its.filter(i => !estFini(i));
      const panne = ouvertes.find(estCorr);
      const situation = !actif ? (r.etat || 'Hors service') : (panne ? 'En panne' : (r.etat || 'En service'));
      const pannes = its.filter(estCorr);
      const pannes12 = pannes.filter(i => U.dn(i.date) !== null && U.dn(i.date) >= T - 365).length;
      const coutTotal = U.sum(its.map(i => U.n0(i.montant)));
      const coutRep = U.sum(pannes.map(i => U.n0(i.montant)));
      const d0 = U.dn(r.mise_service) !== null ? U.dn(r.mise_service) : U.dn(r.date_achat);
      const ans = d0 === null ? null : (T - d0) / 365.25;
      const dv = U.num(r.duree_vie) || dvDef;
      const prix = U.num(r.prix_achat);
      const ratio = prix ? coutRep / prix : null;
      const motifs = [];
      if (ans !== null && dv && ans >= dv) motifs.push('âge (' + U.fmtNum(Math.round(ans * 10) / 10) + ' ans sur ' + dv + ')');
      if (ratio !== null && ratio >= seuil) motifs.push('réparations ' + Math.round(ratio * 100) + ' % du prix d’achat');
      if (nbPannes && pannes12 >= nbPannes) motifs.push(pannes12 + ' pannes en 12 mois');
      const remplacer = actif && motifs.length > 0;
      // Temps moyen entre pannes et délai moyen de réparation (en jours)
      const dp = pannes.map(i => U.dn(i.date)).filter(x => x !== null).sort((a, b) => a - b);
      const ecarts = dp.slice(1).map((x, k) => x - dp[k]);
      const mtbf = ecarts.length ? U.sum(ecarts) / ecarts.length : null;
      const rep = pannes.filter(i => estFini(i) && U.dn(i.date_fin) !== null && U.dn(i.date) !== null).map(i => U.dn(i.date_fin) - U.dn(i.date));
      const mttr = rep.length ? U.sum(rep) / rep.length : null;
      const fg = U.dn(r.fin_garantie);
      const garantie = fg === null ? '' : (fg < T ? 'garantie finie' : (fg - T <= garJ ? 'garantie bientôt finie' : 'sous garantie'));
      return { row: r, id: r.id, code, its, dern, per, prochaine, prevStatut, ouvertes, panne, situation, pannes, pannes12, coutTotal, coutRep, ans, dv, ratio, motifs, remplacer, mtbf, mttr, garantie, fg, actif };
    });
    const parCode = new Map(eqs.map(e => [e.code, e]));
    const ints = S.all('interventions').map(r => {
      const d = U.dn(r.date);
      const ouvert = !estFini(r);
      const jours = d === null ? null : (ouvert ? T - d : (U.dn(r.date_fin) !== null ? U.dn(r.date_fin) - d : null));
      const retard = ouvert && d !== null && (T - d > relance || (/urgent/i.test(r.priorite || '') && T - d >= 1));
      return { row: r, id: r.id, eq: parCode.get(up(r.equipement)) || null, ouvert, jours, retard, correctif: estCorr(r), preventif: estPrev(r), annule: estAnnule(r) };
    });
    const valides = ints.filter(o => !o.annule);
    // Travaux à refaire (désinsectisation, peinture, vidange de fosse…) : la dernière intervention d’une même série donne la date du rappel
    const serie = r => [up(r.domaine), up(r.site), up(r.bureau), up(r.equipement), up(r.objet)].join('|');
    const dernieres = new Map();
    for (const o of valides) { const k = serie(o.row); const p = dernieres.get(k); if (!p || String(o.row.date || '') > String(p.row.date || '')) dernieres.set(k, o); }
    const recurrents = [...dernieres.values()].filter(o => joursFreq(o.row.recurrence)).map(o => {
      const base = U.dn(o.row.date_fin || o.row.date); const j = joursFreq(o.row.recurrence);
      o.prochaine = base === null ? null : base + j;
      o.recStatut = o.ouvert ? 'en cours' : (o.prochaine === null ? 'à planifier' : (o.prochaine < T ? 'EN RETARD' : (o.prochaine - T <= alerte ? 'bientôt' : 'OK')));
      return o;
    });
    const mc = U.iso(T).slice(0, 7), an = mc.slice(0, 4);
    return { T, mc, an, eqs, parCode, ints, valides, alerte,
      ouvertes: ints.filter(o => o.ouvert && !o.annule),
      enPanne: eqs.filter(e => e.situation === 'En panne'),
      aFaire: eqs.filter(e => ['EN RETARD', 'bientôt', 'à planifier'].includes(e.prevStatut)),
      enRetard: eqs.filter(e => e.prevStatut === 'EN RETARD'),
      aRemplacer: eqs.filter(e => e.remplacer),
      recurrents, aRefaire: recurrents.filter(o => o.recStatut === 'EN RETARD' || o.recStatut === 'bientôt'),
      duMois: m => valides.filter(o => ym(o.row.date) === m),
      deLAn: y => valides.filter(o => String(o.row.date || '').slice(0, 4) === String(y)) };
  };

  // ---------- Urgences et rappels ----------
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const M = P.maintCalc(T);
      C.maint = M;
      for (const e of M.eqs) if (e.prevStatut === 'EN RETARD' || (e.prevStatut === 'bientôt' && e.prochaine - T <= X.horizon)) ev({ date: e.prochaine, quoi: 'Entretien ' + (e.row.categorie ? e.row.categorie.toLowerCase() + ' ' : '') + (e.row.code || '') + ' (' + [e.row.site, e.row.bureau].filter(Boolean).join(' · ') + ')', statut: e.prevStatut === 'EN RETARD' ? 'EN RETARD' : 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'equipements', rowId: e.id, ord: 150, bloc: 2 });
      for (const o of M.ouvertes) ev({ date: U.dn(o.row.date) || T, quoi: 'Intervention ' + (o.row.numero || '') + ' : ' + (o.row.objet || o.row.domaine || '') + ' (' + [o.row.domaine, o.row.site, o.row.bureau].filter(Boolean).join(' · ') + ')' + (o.row.prestataire ? ', ' + o.row.prestataire : ''), statut: o.retard ? 'EN RETARD' : 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'interventions', rowId: o.id, ord: 151, bloc: /urgent/i.test(o.row.priorite || '') ? 1 : 2 });
      for (const o of M.aRefaire) if (o.recStatut === 'EN RETARD' || o.prochaine - T <= X.horizon) ev({ date: o.prochaine, quoi: 'À refaire (' + String(o.row.recurrence || '').toLowerCase() + ') : ' + (o.row.objet || o.row.domaine || '') + ' (' + [o.row.domaine, o.row.site, o.row.bureau].filter(Boolean).join(' · ') + ')' + (o.row.prestataire ? ', ' + o.row.prestataire : ''), statut: o.recStatut === 'EN RETARD' ? 'EN RETARD' : 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'interventions', rowId: o.id, ord: 151, bloc: 2 });
      for (const e of M.aRemplacer) ev({ date: T, quoi: 'Remplacer ' + (e.row.designation || e.row.code || '') + ' ? ' + e.motifs.join(', '), statut: 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'equipements', rowId: e.id, ord: 152, bloc: 2 });
      for (const e of M.eqs) if (e.garantie === 'garantie bientôt finie') ev({ date: e.fg, quoi: 'Fin de garantie de ' + (e.row.designation || e.row.code || '') + ' : faire vérifier avant la date', statut: 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'equipements', rowId: e.id, ord: 153, bloc: 2 });
    } catch (e) { console.warn('Maintenance', e); }
  };

  // ================= OUTILS =================
  const prestNames = () => (P.prestNames ? P.prestNames() : []);
  const codesEq = () => S.all('equipements').map(r => r.code).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b), 'fr'));
  const libEq = r => [r.code, r.designation || r.categorie, [r.site, r.bureau].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
  const prochainNumero = date => {
    const y = String(date || auj()).slice(0, 4), pre = (prm('maint_prefixe') || 'INT') + '-' + y + '-';
    const n = S.all('interventions').map(r => String(r.numero || '')).filter(x => x.startsWith(pre)).map(x => Number(x.slice(pre.length)) || 0);
    return pre + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
  };
  const prochainCode = cat => {
    const base = String(cat || 'EQ').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'EQ';
    const n = S.all('equipements').map(r => String(r.code || '')).filter(x => x.startsWith(base + '-')).map(x => Number(x.slice(base.length + 1)) || 0);
    return base + '-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
  };
  // Un prestataire saisi qui n’existe pas encore est ajouté à la page Prestataires
  const assurerPrestataire = async (nom, activite) => {
    const n = String(nom || '').trim(); if (!n) return;
    if (S.all('prestataires').some(p => U.norm(p.nom || '') === U.norm(n))) return;
    await S.insert('prestataires', { nom: n, activite: activite || 'Maintenance', ordre: S.all('prestataires').length + 1 });
  };
  const bureaux = () => [...new Set(S.all('interventions').map(r => r.bureau).concat(S.all('equipements').map(r => r.bureau)).filter(Boolean).map(x => String(x).trim()))].sort((a, b) => a.localeCompare(b, 'fr'));
  const jours = v => (v === null || v === undefined ? '' : Math.round(v) + ' j');

  // ================= GRILLES =================
  CFG.equipements = M => ({
    id: 'equipements', table: 'equipements', title: 'Équipements et fiches de vie', rows: () => M.eqs, statusKey: o => o.situation, statusLabel: 'Toutes les situations',
    newRow: () => ({ code: prochainCode('Climatiseur'), categorie: 'Climatiseur', etat: 'En service', site: liste('maint_sites')[0], ordre: S.all('equipements').length + 1 }),
    rowClass: o => (!o.actif ? 'row-grey' : (o.situation === 'En panne' || o.prevStatut === 'EN RETARD' ? 'row-red' : '')),
    columns: [
      { key: 'code', label: 'Code', cellCls: 'strong nowrap', width: 90 },
      { key: 'designation', label: 'Désignation', width: 190 },
      { key: 'categorie', label: 'Catégorie', options: () => liste('maint_categories') },
      { key: 'site', label: 'Site', options: () => liste('maint_sites'), width: 160 },
      { key: 'bureau', label: 'Bureau ou pièce', combo: true, options: bureaux, width: 150 },
      { key: 'situation', label: 'Situation', calc: true, status: true, get: o => o.situation },
      { key: 'etat', label: 'État (à modifier)', options: () => liste('maint_etats'), title: 'Change ici la situation de l’équipement' },
      { key: 'prochaine', label: 'Prochain entretien', calc: true, get: o => (o.prochaine === null ? (o.per > 0 && o.actif ? 'à planifier' : '') : U.fmtDate(U.iso(o.prochaine))) },
      { key: 'prevStatut', label: 'Entretien', calc: true, status: true, get: o => o.prevStatut },
      { key: 'marque', label: 'Marque', combo: true, options: () => UI.distinct('equipements', 'marque') },
      { key: 'modele', label: 'Modèle' },
      { key: 'numero_serie', label: 'N° de série' },
      { key: 'puissance', label: 'Puissance (BTU, CV, kVA)' },
      { key: 'fluide', label: 'Gaz ou fluide', combo: true, options: ['R410A', 'R32', 'R22', 'Gasoil', 'Essence'] },
      { key: 'date_achat', label: 'Achat', type: 'date' },
      { key: 'mise_service', label: 'Mise en service', type: 'date' },
      { key: 'fin_garantie', label: 'Fin de garantie', type: 'date' },
      { key: 'garantie', label: 'Garantie', calc: true, status: true, get: o => o.garantie },
      { key: 'fournisseur', label: 'Fournisseur ou installateur', combo: true, options: prestNames },
      { key: 'prestataire', label: 'Prestataire d’entretien', combo: true, options: prestNames },
      { key: 'prix_achat', label: 'Prix d’achat', type: 'money' },
      { key: 'frequence', label: 'Fréquence d’entretien', options: () => [''].concat(liste('maint_frequences')), title: 'Vide = fréquence de la catégorie (Paramètres > Listes de choix)' },
      { key: 'periodicite', label: 'Ou tous les (jours)', type: 'int', title: 'Pour une autre fréquence ; vide = valeur de la catégorie' },
      { key: 'derniere_maint', label: 'Dernier entretien (départ)', type: 'date' },
      { key: 'nb', label: 'Interventions', calc: true, get: o => o.its.length || '' },
      { key: 'pannes', label: 'Pannes', calc: true, get: o => o.pannes.length || '' },
      { key: 'cout', label: 'Coût cumulé', calc: true, get: o => (o.coutTotal ? f(o.coutTotal) : '') },
      { key: 'duree_vie', label: 'Durée de vie (ans)', type: 'int' },
      { key: 'remplacer', label: 'Remplacer', calc: true, status: true, get: o => (o.remplacer ? 'à remplacer' : '') },
      { key: 'note', label: 'Note', type: 'longtext', width: 200 },
      { key: 'source', label: 'Repris de', width: 200 }
    ]
  });
  CFG.interventions = M => ({
    id: 'interventions', table: 'interventions', title: 'Interventions et travaux', rows: () => M.ints.slice().sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || '')) || String(b.row.numero || '').localeCompare(String(a.row.numero || ''))), statusKey: o => o.row.statut, statusLabel: 'Tous les statuts',
    newRow: () => ({ numero: prochainNumero(), date: auj(), type: 'Panne / dépannage', statut: 'Signalée', priorite: 'Normale', site: liste('maint_sites')[0], ordre: S.all('interventions').length + 1 }),
    rowClass: o => (o.annule ? 'row-grey' : (o.retard ? 'row-red' : '')),
    columns: [
      { key: 'numero', label: 'N°', cellCls: 'strong nowrap', width: 110 },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'site', label: 'Site', options: () => liste('maint_sites'), width: 160 },
      { key: 'bureau', label: 'Bureau ou pièce', combo: true, options: () => ['Tout le site'].concat(bureaux()), width: 150 },
      { key: 'domaine', label: 'Domaine', options: () => liste('maint_domaines') },
      { key: 'type', label: 'Type', options: () => liste('maint_types') },
      { key: 'equipement', label: 'Équipement (code)', options: () => [''].concat(codesEq()) },
      { key: 'objet', label: 'Panne ou travaux demandés', type: 'longtext', width: 230 },
      { key: 'priorite', label: 'Priorité', options: () => liste('maint_priorites'), status: true },
      { key: 'statut', label: 'Statut', options: () => liste('maint_statuts'), status: true },
      { key: 'prestataire', label: 'Prestataire', combo: true, options: prestNames, width: 160 },
      { key: 'technicien', label: 'Technicien' },
      { key: 'montant', label: 'Montant', type: 'money' },
      { key: 'date_fin', label: 'Terminée le', type: 'date' },
      { key: 'recurrence', label: 'À refaire', options: () => [''].concat(liste('maint_frequences')), title: 'Rappel dans les urgences : chaque mois, 2 mois, trimestre, semestre ou année' },
      { key: 'prochaine', label: 'Prochaine fois', calc: true, get: o => (o.prochaine ? U.fmtDate(U.iso(o.prochaine)) : '') },
      { key: 'ville', label: 'Ville', calc: true, get: o => villeDe(o.row.site) },
      { key: 'duree', label: 'Durée', calc: true, get: o => jours(o.jours) },
      { key: 'cause', label: 'Cause', type: 'longtext', width: 180 },
      { key: 'travaux', label: 'Travaux réalisés', type: 'longtext', width: 220 },
      { key: 'pieces', label: 'Pièces changées', type: 'longtext', width: 160 },
      { key: 'piece_ref', label: 'N° devis, BC ou facture' },
      { key: 'paye', label: 'Payé', options: ['Oui', 'Non'] },
      { key: 'demandeur', label: 'Demandé par' },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });

  // ================= SAISIES =================
  P.maintIntervention = async function (pre) {
    pre = pre || {};
    const eq = pre.equipement ? S.all('equipements').find(r => up(r.code) === up(pre.equipement)) : null;
    const v = await UI.modal(pre.titre || 'Nouvelle intervention', UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: pre.date || auj(), required: true },
      { key: 'type', label: 'Type', type: 'select', options: liste('maint_types'), value: pre.type || 'Panne / dépannage' },
      { key: 'domaine', label: 'Domaine', type: 'select', options: liste('maint_domaines'), value: pre.domaine || (eq && DOMAINE_DE[eq.categorie]) || '' , required: true },
      { key: 'site', label: 'Site', type: 'select', options: liste('maint_sites'), value: pre.site || (eq && eq.site) || liste('maint_sites')[0], required: true },
      { key: 'bureau', label: 'Bureau ou pièce (« Tout le site » pour le siège entier)', value: pre.bureau || (eq && eq.bureau) || '', list: ['Tout le site'].concat(bureaux()) },
      { key: 'equipement', label: 'Équipement concerné (facultatif)', type: 'select', options: codesEq(), value: pre.equipement || '' },
      { key: 'objet', label: 'Panne constatée ou travaux demandés', type: 'textarea', value: pre.objet || '', required: true },
      { key: 'priorite', label: 'Priorité', type: 'select', options: liste('maint_priorites'), value: pre.priorite || 'Normale' },
      { key: 'statut', label: 'Statut', type: 'select', options: liste('maint_statuts'), value: pre.statut || 'Signalée' },
      { key: 'prestataire', label: 'Prestataire qui intervient', value: pre.prestataire || (eq && eq.prestataire) || '', list: prestNames() },
      { key: 'technicien', label: 'Technicien', value: pre.technicien || '' },
      { key: 'montant', label: 'Montant', type: 'money', value: pre.montant || '' },
      { key: 'date_fin', label: 'Terminée le', type: 'date', value: pre.date_fin || '' },
      { key: 'recurrence', label: 'À refaire (rappel)', type: 'select', options: liste('maint_frequences'), value: pre.recurrence || '' },
      { key: 'travaux', label: 'Travaux réalisés', type: 'textarea', value: pre.travaux || '' },
      { key: 'demandeur', label: 'Demandé par', value: pre.demandeur || '' },
      { key: 'piece_ref', label: 'N° devis, BC ou facture', value: pre.piece_ref || '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }], { wide: true });
    if (!v) return null;
    const row = { numero: prochainNumero(v.date), date: v.date, type: v.type || null, domaine: v.domaine || null, site: v.site || null, bureau: v.bureau || null, equipement: v.equipement || null, objet: v.objet || null, priorite: v.priorite || null, statut: v.statut || 'Signalée', prestataire: v.prestataire || null, technicien: v.technicien || null, montant: v.montant, date_fin: v.date_fin || (/termin/i.test(v.statut || '') ? v.date : null), travaux: v.travaux || null, demandeur: v.demandeur || null, piece_ref: v.piece_ref || null, recurrence: v.recurrence || null, ordre: S.all('interventions').length + 1 };
    await assurerPrestataire(v.prestataire, v.domaine);
    const res = await S.insert('interventions', row);
    UI.toast && UI.toast('Intervention ' + row.numero + ' enregistrée');
    App.render();
    return res;
  };
  P.maintPanne = eqRow => P.maintIntervention({ titre: 'Signaler une panne · ' + libEq(eqRow), equipement: eqRow.code, type: 'Panne / dépannage', statut: 'Signalée' });
  P.maintEntretienFait = async function (eqRow) {
    const v = await UI.modal('Entretien fait · ' + libEq(eqRow), UI.formHtml([
      { key: 'date', label: 'Date de l’entretien', type: 'date', value: auj(), required: true },
      { key: 'prestataire', label: 'Prestataire', value: eqRow.prestataire || '', list: prestNames() },
      { key: 'technicien', label: 'Technicien', value: '' },
      { key: 'montant', label: 'Montant', type: 'money', value: '' },
      { key: 'travaux', label: 'Travaux réalisés', type: 'textarea', value: eqRow.categorie === 'Climatiseur' ? 'Nettoyage des filtres et de l’unité intérieure, contrôle du gaz et de l’évacuation des condensats, nettoyage de l’unité extérieure' : '' },
      { key: 'piece_ref', label: 'N° devis, BC ou facture', value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await assurerPrestataire(v.prestataire, DOMAINE_DE[eqRow.categorie] || 'Maintenance');
    await S.insert('interventions', { numero: prochainNumero(v.date), date: v.date, date_fin: v.date, type: 'Entretien préventif', domaine: DOMAINE_DE[eqRow.categorie] || 'Autre', site: eqRow.site || null, bureau: eqRow.bureau || null, equipement: eqRow.code || null, objet: 'Entretien périodique', statut: 'Terminée', priorite: 'Normale', prestataire: v.prestataire || null, technicien: v.technicien || null, montant: v.montant, travaux: v.travaux || null, piece_ref: v.piece_ref || null, ordre: S.all('interventions').length + 1 });
    App.render();
  };
  P.maintTerminer = async function (r) {
    const v = await UI.modal('Terminer · ' + (r.numero || '') + ' ' + (r.objet || ''), UI.formHtml([
      { key: 'date_fin', label: 'Terminée le', type: 'date', value: r.date_fin || auj(), required: true },
      { key: 'prestataire', label: 'Prestataire', value: r.prestataire || '', list: prestNames() },
      { key: 'montant', label: 'Montant', type: 'money', value: r.montant === null || r.montant === undefined ? '' : r.montant },
      { key: 'cause', label: 'Cause de la panne', type: 'textarea', value: r.cause || '' },
      { key: 'travaux', label: 'Travaux réalisés', type: 'textarea', value: r.travaux || '' },
      { key: 'pieces', label: 'Pièces changées', value: r.pieces || '' },
      { key: 'piece_ref', label: 'N° devis, BC ou facture', value: r.piece_ref || '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Terminer', value: 'form', primary: true }], { wide: true });
    if (!v) return;
    await assurerPrestataire(v.prestataire, r.domaine);
    await S.update('interventions', r.id, { statut: 'Terminée', date_fin: v.date_fin, prestataire: v.prestataire || null, montant: v.montant, cause: v.cause || null, travaux: v.travaux || null, pieces: v.pieces || null, piece_ref: v.piece_ref || null });
    App.render();
  };
  P.maintEquipement = async function () {
    const cat0 = 'Climatiseur';
    const v = await UI.modal('Nouvel équipement', UI.formHtml([
      { key: 'categorie', label: 'Catégorie', type: 'select', options: liste('maint_categories'), value: cat0, required: true },
      { key: 'designation', label: 'Désignation (ex. Split 1,5 CV bureau DG)', value: '', required: true },
      { key: 'site', label: 'Site', type: 'select', options: liste('maint_sites'), value: liste('maint_sites')[0], required: true },
      { key: 'bureau', label: 'Bureau ou pièce', value: '', list: bureaux() },
      { key: 'marque', label: 'Marque', value: '', list: UI.distinct('equipements', 'marque') },
      { key: 'modele', label: 'Modèle', value: '' },
      { key: 'numero_serie', label: 'N° de série', value: '' },
      { key: 'puissance', label: 'Puissance (BTU, CV, kVA)', value: '' },
      { key: 'date_achat', label: 'Date d’achat', type: 'date', value: '' },
      { key: 'mise_service', label: 'Mise en service', type: 'date', value: '' },
      { key: 'fin_garantie', label: 'Fin de garantie', type: 'date', value: '' },
      { key: 'prix_achat', label: 'Prix d’achat', type: 'money', value: '' },
      { key: 'fournisseur', label: 'Fournisseur ou installateur', value: '', list: prestNames() },
      { key: 'prestataire', label: 'Prestataire d’entretien', value: '', list: prestNames() },
      { key: 'frequence', label: 'Fréquence d’entretien (vide = celle de la catégorie)', type: 'select', options: liste('maint_frequences'), value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }], { wide: true });
    if (!v) return;
    await assurerPrestataire(v.prestataire, DOMAINE_DE[v.categorie] || 'Maintenance');
    await S.insert('equipements', Object.assign({}, v, { code: prochainCode(v.categorie), etat: 'En service', ordre: S.all('equipements').length + 1 }));
    App.render();
  };

  // Modifier une ligne (équipement, intervention, extincteur) dans une fenêtre : tous les champs du tableau, y compris l’état
  // (10/11 17h09 : « permettre de modifier Équipements et fiches de vie, leur situation et autres »).
  P.maintModifier = async function (cfg, row) {
    if (!row) return;
    const sch = S.schema.tables[cfg.table] || {};
    const fake = { row: Object.assign({}, row), id: row.id };
    const cols = cfg.columns.filter(c => !c.calc && c.edit !== false && sch[c.key] !== undefined);
    const fields = cols.map(c => {
      const f = { key: c.key, label: c.label, value: row[c.key] === undefined ? null : row[c.key] };
      if (c.type === 'date') f.type = 'date';
      else if (c.type === 'money') f.type = 'money';
      else if (['number', 'int', 'pct'].includes(c.type)) f.type = 'number';
      else if (c.type === 'longtext') f.type = 'textarea';
      else if (c.combo) { f.type = 'text'; f.list = [...new Set(UI.optionsFor(c, fake).concat(UI.distinct(cfg.table, c.key)))].filter(Boolean); }
      else if (c.options || c.list) { f.type = 'select'; const o = UI.optionsFor(c, fake); f.options = row[c.key] && !o.includes(row[c.key]) ? [row[c.key]].concat(o) : o; }
      else f.type = 'text';
      if (c.key === 'etat' && cfg.table === 'equipements') f.help = 'Situation de l’équipement : en service, en panne, hors service, réformé, en stock (liste dans Paramètres).';
      return f;
    });
    const titre = cfg.table === 'equipements' ? 'Modifier l’équipement ' + (row.code || '') : cfg.table === 'extincteurs' ? 'Modifier l’extincteur ' + (row.code || '') : 'Modifier l’intervention ' + (row.numero || '');
    const v = await UI.modal(titre, UI.formHtml(fields), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }], { wide: true });
    if (!v) return;
    const maj = {};
    for (const c of cols) { let x = v[c.key]; if (x === undefined) continue; if (c.type === 'int' && x !== null) x = Math.round(x); if (x === '') x = null; if (String(x ?? '') !== String(row[c.key] ?? '')) maj[c.key] = x; }
    if (!Object.keys(maj).length) return;
    if (maj.prestataire) await assurerPrestataire(maj.prestataire, row.domaine || DOMAINE_DE[row.categorie] || 'Maintenance');
    await S.update(cfg.table, row.id, maj);
    // Équipement remis en service alors qu’une panne est encore ouverte : proposer de la terminer
    if (cfg.table === 'equipements' && maj.etat === 'En service') {
      const code = up(row.code);
      const corr = typesDe('maint_types_correctifs');
      const ouv = S.all('interventions').filter(i => code && up(i.equipement) === code && !estFini(i) && !estAnnule(i) && corr.includes(String(i.type || '').trim().toLowerCase()));
      for (const i of ouv) if (await UI.confirm('Panne encore ouverte', 'La panne ' + (i.numero || '') + ' (' + (i.objet || i.domaine || '') + ') est encore ouverte. La terminer maintenant ?')) await P.maintTerminer(i);
    }
    UI.toast('Modifications enregistrées', 'ok');
    App.render();
  };

  // Supprimer un équipement (et sa fiche de vie), une intervention ou un extincteur (10/11 17h11 : « surtout la suppression »).
  // Mot de passe administrateur demandé ; pour un équipement, ses interventions peuvent être gardées (historique) ou supprimées.
  P.maintSupprimer = async function (table, row) {
    if (!row) return;
    const nom = table === 'equipements' ? 'l’équipement ' + [row.code, row.designation].filter(Boolean).join(' · ') : table === 'extincteurs' ? 'l’extincteur ' + (row.code || '') : 'l’intervention ' + [row.numero, row.objet].filter(Boolean).join(' · ');
    if (P.demanderAdmin && !(await P.demanderAdmin('Supprimer ' + nom))) return;
    let avecInt = false;
    if (table === 'equipements') {
      const code = up(row.code);
      const its = code ? S.all('interventions').filter(i => up(i.equipement) === code) : [];
      const ch = await UI.modal('Supprimer ' + nom, `<p>La fiche de vie de cet équipement sera supprimée.</p>${its.length ? `<p>Il a ${its.length} intervention(s). Les garder dans l’historique (coûts de l’année, récapitulatif) ou les supprimer aussi ?</p>` : ''}`,
        [{ label: 'Annuler', value: null }].concat(its.length ? [{ label: 'Supprimer aussi les interventions', value: 'tout' }] : []).concat([{ label: its.length ? 'Supprimer l’équipement seulement' : 'Supprimer', value: 'eq', primary: true }]));
      if (!ch) return;
      avecInt = ch === 'tout';
      if (avecInt) for (const i of its) await S.remove('interventions', i.id);
      if (row.source) { const l = ignores(); if (!l.includes(row.source)) { l.push(row.source); await S.setParam('maint_ignores', JSON.stringify(l), 'Maintenance : appareils retirés (ne pas reprendre du stock)'); } }
    } else if (!(await UI.confirm('Supprimer', 'Supprimer ' + nom + ' ?'))) return;
    await S.remove(table, row.id);
    if (UI.toastUndo) UI.toastUndo('Supprimé'); else UI.toast('Supprimé', 'ok');
    App.render();
  };

  // ================= IMPRESSIONS =================
  const O = () => P.syOutils || { entete: t => '<h2>' + esc(t) + '</h2>', carte: (a, b) => `<div>${esc(a)} ${b}</div>`, signatures: () => '' };
  const ligneId = (a, b) => `<tr><td class="mt-l">${esc(a)}</td><td>${b === null || b === undefined || b === '' ? '' : esc(b)}</td></tr>`;
  P.ficheVieHtml = function (eqRow) {
    const M = P.maintCalc();
    const e = M.eqs.find(x => x.id === eqRow.id) || M.eqs.find(x => x.code === up(eqRow.code));
    if (!e) return '';
    const r = e.row, o = O();
    const d = v => (v ? U.fmtDate(v) : '');
    return `<div class="sy mt-fv">${o.entete(prm('maint_titre_fiche'), esc([r.code, r.designation || r.categorie].filter(Boolean).join(' · ')) + ' · montants en FCFA')}
      <div class="sy-2c"><div><h2>Identification</h2><table class="mt-id">${ligneId('Code', r.code)}${ligneId('Désignation', r.designation)}${ligneId('Catégorie', r.categorie)}${ligneId('Marque et modèle', [r.marque, r.modele].filter(Boolean).join(' '))}${ligneId('N° de série', r.numero_serie)}${ligneId('Puissance', r.puissance)}${ligneId('Gaz ou fluide', r.fluide)}${ligneId('État', e.situation)}</table></div>
      <div><h2>Emplacement et dates</h2><table class="mt-id">${ligneId('Site', r.site)}${ligneId('Bureau ou pièce', r.bureau)}${ligneId('Fournisseur', r.fournisseur)}${ligneId('Prestataire d’entretien', r.prestataire)}${ligneId('Achat', [d(r.date_achat), U.num(r.prix_achat) ? fc(r.prix_achat) : ''].filter(Boolean).join(' · '))}${ligneId('Mise en service', d(r.mise_service))}${ligneId('Fin de garantie', d(r.fin_garantie) + (e.garantie ? ' (' + e.garantie + ')' : ''))}${ligneId('Entretien', e.per > 0 ? libFreq(e.per) + ' · prochain le ' + (e.prochaine === null ? 'à planifier' : U.fmtDate(U.iso(e.prochaine))) : 'pas d’entretien programmé')}</table></div></div>
      <h2>Indicateurs</h2><div class="sy-ks">
        ${o.carte('Interventions', String(e.its.length), e.its.length ? 'depuis le ' + U.fmtDate(e.its[e.its.length - 1].date) : '', 'main')}
        ${o.carte('Pannes', String(e.pannes.length), e.pannes12 + ' sur les 12 derniers mois', e.pannes12 >= prm('maint_pannes_an') ? 'red' : '')}
        ${o.carte('Coût cumulé', f(e.coutTotal), 'dont réparations ' + f(e.coutRep) + (e.ratio !== null ? ' (' + Math.round(e.ratio * 100) + ' % du prix d’achat)' : ''))}
        ${o.carte('Âge', e.ans === null ? '—' : U.fmtNum(Math.round(e.ans * 10) / 10) + ' an(s)', 'durée de vie ' + e.dv + ' ans', e.ans !== null && e.ans >= e.dv ? 'orange' : '')}
        ${o.carte('Temps moyen entre pannes', e.mtbf === null ? '—' : Math.round(e.mtbf) + ' j', 'plus il est long, mieux c’est')}
        ${o.carte('Délai moyen de réparation', e.mttr === null ? '—' : Math.round(e.mttr) + ' j', 'de la panne à la fin des travaux')}
        ${o.carte('Dernier entretien', e.dern ? U.fmtDate(e.dern) : '—', e.prevStatut ? 'entretien : ' + e.prevStatut : '', e.prevStatut === 'EN RETARD' ? 'red' : '')}
        ${o.carte('Avis', e.remplacer ? 'À remplacer' : 'À garder', e.remplacer ? e.motifs.join(', ') : 'aucun seuil dépassé', e.remplacer ? 'red' : 'green')}
      </div>
      <h2>Historique des interventions</h2>
      <table class="sy-tb"><thead><tr><th>Date</th><th>N°</th><th>Type</th><th>Panne ou travaux</th><th>Prestataire</th><th class="r">Montant</th><th>Statut</th></tr></thead><tbody>${e.its.length ? e.its.map(i => `<tr><td>${esc(U.fmtDate(i.date))}</td><td>${esc(i.numero || '')}</td><td>${esc(i.type || '')}</td><td>${esc(i.objet || '')}${i.travaux ? '<br><small>' + esc(i.travaux) + '</small>' : ''}</td><td>${esc(i.prestataire || '')}</td><td class="r">${f(i.montant)}</td><td>${esc(i.statut || '')}</td></tr>`).join('') : '<tr><td colspan="7">Aucune intervention enregistrée.</td></tr>'}</tbody></table>
      ${r.note ? `<p class="sy-note">Note : ${esc(r.note)}</p>` : ''}
      ${o.signatures('Le Responsable des Moyens Généraux', 'Le prestataire d’entretien')}</div>`;
  };
  P.ficheVie = eqRow => { UI.printDoc('Fiche de vie · ' + (eqRow.code || ''), P.ficheVieHtml(eqRow), true); sansEntete(true); };
  P.bonInterventionHtml = function (r) {
    const o = O();
    const eq = r.equipement ? S.all('equipements').find(x => up(x.code) === up(r.equipement)) : null;
    const visas = String(prm('maint_visas') || '').split(';').map(x => x.trim()).filter(Boolean);
    return `<div class="sy mt-bon">${o.entete(prm('maint_titre_bon'), 'N° ' + esc(r.numero || '') + ' du ' + esc(U.fmtDate(r.date)))}
      <div class="sy-2c"><div><h2>Lieu</h2><table class="mt-id">${ligneId('Site', r.site)}${ligneId('Bureau ou pièce', r.bureau)}${ligneId('Demandé par', r.demandeur)}${ligneId('Priorité', r.priorite)}</table></div>
      <div><h2>Intervention</h2><table class="mt-id">${ligneId('Domaine', r.domaine)}${ligneId('Type', r.type)}${ligneId('Équipement', eq ? libEq(eq) : (r.equipement || ''))}${ligneId('Prestataire', r.prestataire)}${ligneId('Technicien', r.technicien)}</table></div></div>
      <h2>Panne constatée ou travaux demandés</h2><div class="mt-box">${esc(r.objet || '')}</div>
      <h2>Travaux réalisés</h2><div class="mt-box">${esc(r.travaux || '')}</div>
      <table class="mt-id mt-fin">${ligneId('Cause', r.cause)}${ligneId('Pièces changées', r.pieces)}${ligneId('Montant', U.num(r.montant) !== null ? fc(r.montant) : '')}${ligneId('N° devis, BC ou facture', r.piece_ref)}${ligneId('Terminée le', r.date_fin ? U.fmtDate(r.date_fin) : '')}</table>
      <div class="mt-visas">${visas.map(x => `<div>${esc(x)}<br><br>………………………………</div>`).join('')}</div></div>`;
  };
  P.bonIntervention = r => { UI.printDoc('Bon d’intervention · ' + (r.numero || ''), P.bonInterventionHtml(r), true); sansEntete(false); };
  const grouper = (L2, fn) => { const m = new Map(); for (const x of L2) { const k = fn(x) || '—'; const v = m.get(k) || { n: 0, c: 0 }; v.n++; v.c += U.n0(x.row.montant); m.set(k, v); } return [...m.entries()].sort((a, b) => b[1].c - a[1].c || b[1].n - a[1].n); };
  P.recapMaintHtml = function (an) {
    const M = P.maintCalc(), L2 = M.deLAn(an), o = O();
    const tb = (titre, g) => `<h3>${esc(titre)}</h3><table class="sy-tb"><thead><tr><th>${esc(titre.replace(/^Par /, ''))}</th><th class="r">Interventions</th><th class="r">Montant</th></tr></thead><tbody>${g.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${v.n}</td><td class="r">${f(v.c)}</td></tr>`).join('')}</tbody></table>`;
    const tot = U.sum(L2.map(x => U.n0(x.row.montant)));
    const mois = Array.from({ length: 12 }, (_, i) => an + '-' + String(i + 1).padStart(2, '0'));
    return `<div class="sy">${o.entete('MAINTENANCE ET TRAVAUX · RÉCAPITULATIF ' + an, 'Moyens généraux · montants en FCFA')}
      <div class="sy-ks">${o.carte('Interventions', String(L2.length), L2.filter(x => x.ouvert).length + ' encore ouverte(s)', 'main')}${o.carte('Montant de l’année', f(tot), 'toutes interventions')}${o.carte('Pannes', String(L2.filter(x => x.correctif).length), 'pannes et réparations')}${o.carte('Équipements suivis', String(M.eqs.length), M.enPanne.length + ' en panne · ' + M.aRemplacer.length + ' à remplacer')}</div>
      <div class="sy-2c"><div>${tb('Par ville', grouper(L2, x => villeDe(x.row.site)))}${tb('Par domaine', grouper(L2, x => x.row.domaine))}${tb('Par site', grouper(L2, x => x.row.site))}</div><div>${tb('Par prestataire', grouper(L2, x => x.row.prestataire))}
      <h3>Par mois</h3><table class="sy-tb"><thead><tr><th>Mois</th><th class="r">Interventions</th><th class="r">Montant</th></tr></thead><tbody>${mois.map(m => { const x = L2.filter(i => ym(i.row.date) === m); return x.length ? `<tr><td>${esc(mLong(m))}</td><td class="r">${x.length}</td><td class="r">${f(U.sum(x.map(i => U.n0(i.row.montant))))}</td></tr>` : ''; }).join('')}</tbody></table></div></div>
      ${(() => { const I = P.maintInfo(an); return I.im.length || I.pc.length ? `<p class="sy-note">Ordinateurs et imprimantes (pages dédiées) : ${I.im.length + I.pc.length} intervention(s), ${f(I.coutIm + I.coutPc)} FCFA en ${an}.</p>` : ''; })()}
      ${o.signatures('L’Attaché de Direction', 'Le Directeur Général Adjoint')}</div>`;
  };

  // ================= PAGE =================
  P.maintTab = 'vue';
  P.maintAn = null;
  const filtrer = (tab, grid, titre, pred) => { P.gridFiltre = {}; P.maintTab = tab; if (grid) P.gridFiltre[grid] = { titre, pred }; App.render(); setTimeout(() => { const g = document.querySelector('#main .grid-wrap'); if (g) g.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); };
  const brancherK = (root, regles) => root.querySelectorAll('.kpi').forEach((k, i) => { const r = regles[i]; if (!r) return; k.dataset.carte = '1'; k.classList.add('link', 'pi-k'); k.title = 'Voir et modifier ces éléments'; k.onclick = r; });

  // ================= EXTINCTEURS =================
  // Règles usuelles (règle APSAD R4, norme NF S 61-919, reprises par les prestataires) : vérification annuelle par un
  // prestataire qualifié, révision approfondie (maintenance additionnelle) tous les 10 ans, durée de vie 20 ans,
  // recharge après chaque utilisation ou plomb cassé. Tout est réglable dans Paramètres (groupe « Maintenance »).
  const LISTES_EXT = {
    // nombre = révision approfondie tous les (ans)
    maint_ext_types: [['Poudre ABC', 10], ['Poudre BC', 10], ['CO2 (feux électriques)', 10], ['Eau pulvérisée + additif', 10], ['Mousse', 10], ['Classe F (huiles de cuisine)', 10]],
    maint_ext_capacites: ['2 kg', '6 kg', '9 kg', '50 kg sur roues', '6 L', '9 L'],
    maint_ext_etats: ['Conforme', 'À recharger', 'Utilisé / vide', 'Endommagé', 'Manquant', 'Réformé']
  };
  const LIB_EXT = { maint_ext_types: 'Extincteurs : types (agent extincteur)', maint_ext_capacites: 'Extincteurs : capacités', maint_ext_etats: 'Extincteurs : états' };
  if (L.DEFAULT_LISTES) for (const [k, v] of Object.entries(LISTES_EXT)) if (!L.DEFAULT_LISTES[k]) L.DEFAULT_LISTES[k] = v.map(x => (Array.isArray(x) ? x : [x]));
  if (L.LISTES) for (const [k, v] of Object.entries(LIB_EXT)) if (!L.LISTES[k]) L.LISTES[k] = v;
  if (L.LISTES_NOMBRE && !L.LISTES_NOMBRE.maint_ext_types) L.LISTES_NOMBRE.maint_ext_types = 'Révision (ans)';
  Object.assign(LISTES, LISTES_EXT);
  const CLASSES_DE = { 'Poudre ABC': 'A, B, C', 'Poudre BC': 'B, C', 'CO2 (feux électriques)': 'B, électrique', 'Eau pulvérisée + additif': 'A, B', 'Mousse': 'A, B', 'Classe F (huiles de cuisine)': 'F' };
  const revisionAns = t => { try { const x = S.list('maint_ext_types').find(l => l.valeur === t); if (x && U.num(x.nombre)) return U.num(x.nombre); } catch (e) { /* */ } return 10; };
  const PRM_EXT = [
    { cle: 'ext_verif_mois', libelle: 'Extincteurs : vérification par le prestataire tous les (mois)', def: 12, type: 'number', groupe: G_M },
    { cle: 'ext_alerte_jours', libelle: 'Extincteurs : rappeler la vérification (jours avant)', def: 30, type: 'number', groupe: G_M },
    { cle: 'ext_vie_ans', libelle: 'Extincteurs : durée de vie (ans depuis la fabrication)', def: 20, type: 'number', groupe: G_M },
    { cle: 'ext_titre_registre', libelle: 'Extincteurs : titre du registre imprimé', def: 'REGISTRE DES EXTINCTEURS', type: 'text', groupe: G_M }
  ];
  for (const p of PRM_EXT) { PRM.push(p); if (L.PARAMS && !L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); }
  if (P.SAISIES && !P.SAISIES.includes('extincteurs')) P.SAISIES.push('extincteurs');
  if (P.TABLES_PAGES) P.TABLES_PAGES.extincteurs = ['Extincteurs', 'maintenance'];
  Object.assign(TONES, { 'Conforme': 'green', 'À recharger': 'orange', 'Utilisé / vide': 'red', 'Endommagé': 'red', 'Manquant': 'red', 'fin de vie': 'red' });

  P.extCalc = function (T) {
    T = T === undefined ? U.todayReal() : T;
    const mois = prm('ext_verif_mois'), alerte = Math.max(prm('ext_alerte_jours'), P.joursUrgence()), vie = prm('ext_vie_ans');
    const st = (d, a) => (d === null ? 'à planifier' : (d < T ? 'EN RETARD' : (d - T <= a ? 'bientôt' : 'OK')));
    const rows = S.all('extincteurs').map(r => {
      const actif = !/réform/i.test(r.etat || '');
      const bv = r.derniere_verif || r.mise_service || null;
      const prochVerif = bv ? U.dn(bv) + (joursFreq(r.frequence) || Math.round(mois * 365.25 / 12)) : null;
      const br = r.derniere_revision || r.date_fabrication || r.mise_service || null;
      const prochRev = br ? U.dn(br) + Math.round(revisionAns(r.type_agent) * 365.25) : null;
      const fab = U.dn(r.date_fabrication);
      const ans = fab === null ? null : (T - fab) / 365.25;
      const finVie = actif && ans !== null && ans >= vie;
      const nonConforme = actif && !U.isBlank(r.etat) && r.etat !== 'Conforme';
      return { row: r, id: r.id, actif, prochVerif, verifStatut: actif ? st(prochVerif, alerte) : '', prochRev, revStatut: actif ? st(prochRev, 90) : '', ans, finVie, nonConforme };
    });
    const actifs = rows.filter(o => o.actif);
    return { rows, actifs, mois, vie,
      aVerifier: actifs.filter(o => ['EN RETARD', 'bientôt', 'à planifier'].includes(o.verifStatut)),
      enRetard: actifs.filter(o => o.verifStatut === 'EN RETARD'),
      nonConformes: actifs.filter(o => o.nonConforme),
      revision: actifs.filter(o => o.finVie || o.revStatut === 'EN RETARD' || o.revStatut === 'bientôt') };
  };
  const ex1 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex1) ex1.apply(this, arguments);
    try {
      const E = P.extCalc(T);
      C.ext = E;
      const parSite = new Map();
      for (const o of E.aVerifier) { if (o.verifStatut === 'bientôt' && o.prochVerif - T > Math.max(X.horizon, prm('ext_alerte_jours'))) continue; const k = o.row.site || '—'; const v = parSite.get(k) || []; v.push(o); parSite.set(k, v); }
      for (const [site, L2] of parSite) { const retard = L2.some(o => o.verifStatut !== 'bientôt'); const d = Math.min(...L2.map(o => (o.prochVerif === null ? T : o.prochVerif))); ev({ date: d, quoi: 'Vérification des extincteurs · ' + site + ' : ' + L2.length + ' extincteur(s)' + (L2[0].row.prestataire ? ', ' + L2[0].row.prestataire : ''), statut: retard ? 'EN RETARD' : 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'extincteurs', ord: 154, bloc: retard ? 1 : 2 }); }
      for (const o of E.nonConformes) ev({ date: T, quoi: 'Extincteur ' + (o.row.code || '') + ' (' + [o.row.site, o.row.emplacement].filter(Boolean).join(' · ') + ') : ' + o.row.etat, statut: 'à faire', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'extincteurs', rowId: o.id, ord: 155, bloc: 1 });
      if (E.revision.length) ev({ date: T, quoi: 'Extincteurs : ' + E.revision.length + ' à réviser ou à remplacer (révision des 10 ans ou fin de vie)', statut: 'à suivre', sujet: 'Maintenance et travaux', page: 'maintenance', table: 'extincteurs', ord: 156, bloc: 2 });
    } catch (e) { console.warn('Extincteurs', e); }
  };
  const prochainCodeExt = () => { const n = S.all('extincteurs').map(r => String(r.code || '')).filter(x => /^EXT-\d+$/.test(x)).map(x => Number(x.slice(4))); return 'EXT-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0'); };
  const dateIso = d => (d === null ? '' : U.fmtDate(U.iso(d)));
  CFG.extincteurs = E => ({
    id: 'extincteurs', table: 'extincteurs', title: 'Liste des extincteurs', rows: () => E.rows.slice().sort((a, b) => String(a.row.site || '').localeCompare(String(b.row.site || ''), 'fr') || String(a.row.code || '').localeCompare(String(b.row.code || ''))), statusKey: o => o.row.site, statusLabel: 'Tous les sites',
    newRow: () => ({ code: prochainCodeExt(), site: liste('maint_sites')[0], type_agent: 'Poudre ABC', capacite: '6 kg', classes: 'A, B, C', etat: 'Conforme', ordre: S.all('extincteurs').length + 1 }),
    rowClass: o => (!o.actif ? 'row-grey' : (o.nonConforme || o.verifStatut === 'EN RETARD' || o.finVie ? 'row-red' : '')),
    columns: [
      { key: 'code', label: 'N°', cellCls: 'strong nowrap', width: 80 },
      { key: 'site', label: 'Site', options: () => liste('maint_sites'), width: 160 },
      { key: 'emplacement', label: 'Emplacement précis', combo: true, options: () => UI.distinct('extincteurs', 'emplacement'), width: 190 },
      { key: 'type_agent', label: 'Type', options: () => liste('maint_ext_types'), width: 150 },
      { key: 'capacite', label: 'Capacité', combo: true, options: () => liste('maint_ext_capacites') },
      { key: 'classes', label: 'Classes de feu', combo: true, options: Object.values(CLASSES_DE) },
      { key: 'etat', label: 'État', options: () => liste('maint_ext_etats'), status: true },
      { key: 'derniere_verif', label: 'Dernière vérification', type: 'date' },
      { key: 'prochVerif', label: 'Prochaine vérification', calc: true, get: o => dateIso(o.prochVerif) },
      { key: 'verifStatut', label: 'Vérification', calc: true, status: true, get: o => o.verifStatut },
      { key: 'frequence', label: 'Fréquence de vérification', options: () => [''].concat(liste('maint_frequences')), title: 'Vide = réglage général (12 mois)' },
      { key: 'prestataire', label: 'Prestataire', combo: true, options: prestNames, width: 160 },
      { key: 'marque', label: 'Marque', combo: true, options: () => UI.distinct('extincteurs', 'marque') },
      { key: 'numero_serie', label: 'N° de série' },
      { key: 'date_fabrication', label: 'Fabrication', type: 'date' },
      { key: 'mise_service', label: 'Mise en service', type: 'date' },
      { key: 'derniere_recharge', label: 'Dernière recharge', type: 'date' },
      { key: 'derniere_revision', label: 'Dernière révision (10 ans)', type: 'date' },
      { key: 'prochRev', label: 'Prochaine révision', calc: true, get: o => dateIso(o.prochRev) },
      { key: 'vie', label: 'Âge', calc: true, status: true, get: o => (o.finVie ? 'fin de vie' : (o.ans === null ? '' : Math.floor(o.ans) + ' an(s)')) },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });
  // Vérification annuelle de tous les extincteurs d’un site, en une seule intervention
  P.extVerification = async function (site0) {
    const E = P.extCalc();
    const sites = [...new Set(E.actifs.map(o => o.row.site).filter(Boolean))];
    const prest = (E.actifs.find(o => o.row.prestataire) || { row: {} }).row.prestataire || '';
    const v = await UI.modal('Vérification des extincteurs faite', UI.formHtml([
      { key: 'site', label: 'Site', type: 'select', options: ['Tous les sites'].concat(sites), value: site0 || (sites.length === 1 ? sites[0] : 'Tous les sites'), required: true },
      { key: 'date', label: 'Date de la vérification', type: 'date', value: auj(), required: true },
      { key: 'prestataire', label: 'Prestataire', value: prest, list: prestNames(), required: true },
      { key: 'montant', label: 'Montant', type: 'money', value: '' },
      { key: 'piece_ref', label: 'N° devis, BC ou facture', value: '' },
      { key: 'travaux', label: 'Observations du prestataire (extincteurs à recharger, à remplacer…)', type: 'textarea', value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    const L2 = E.actifs.filter(o => v.site === 'Tous les sites' || o.row.site === v.site);
    await assurerPrestataire(v.prestataire, 'Sécurité incendie');
    await S.insert('interventions', { numero: prochainNumero(v.date), date: v.date, date_fin: v.date, type: 'Vérification des extincteurs', domaine: 'Sécurité incendie', site: v.site === 'Tous les sites' ? null : v.site, bureau: 'Tout le site', objet: 'Vérification de ' + L2.length + ' extincteur(s) : ' + L2.map(o => o.row.code).filter(Boolean).join(', '), statut: 'Terminée', priorite: 'Normale', prestataire: v.prestataire || null, montant: v.montant, travaux: v.travaux || null, piece_ref: v.piece_ref || null, ordre: S.all('interventions').length + 1 });
    for (const o of L2) await S.update('extincteurs', o.id, { derniere_verif: v.date, prestataire: o.row.prestataire || v.prestataire || null });
    UI.toast && UI.toast(L2.length + ' extincteur(s) marqué(s) vérifié(s) le ' + U.fmtDate(v.date));
    App.render();
  };
  // Recharge ou révision d’un extincteur
  P.extOperation = async function (r, quoi) {
    const rev = quoi === 'revision';
    const v = await UI.modal((rev ? 'Révision · ' : 'Recharge · ') + (r.code || '') + ' ' + [r.site, r.emplacement].filter(Boolean).join(' · '), UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: auj(), required: true },
      { key: 'prestataire', label: 'Prestataire', value: r.prestataire || '', list: prestNames() },
      { key: 'montant', label: 'Montant', type: 'money', value: '' },
      { key: 'piece_ref', label: 'N° devis, BC ou facture', value: '' },
      { key: 'travaux', label: 'Observations', type: 'textarea', value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await assurerPrestataire(v.prestataire, 'Sécurité incendie');
    await S.insert('interventions', { numero: prochainNumero(v.date), date: v.date, date_fin: v.date, type: rev ? 'Révision d’extincteur' : 'Recharge d’extincteur', domaine: 'Sécurité incendie', site: r.site || null, bureau: r.emplacement || null, equipement: r.code || null, objet: (rev ? 'Révision' : 'Recharge') + ' de l’extincteur ' + (r.code || '') + ' (' + [r.type_agent, r.capacite].filter(Boolean).join(' ') + ')', statut: 'Terminée', priorite: 'Normale', prestataire: v.prestataire || null, montant: v.montant, travaux: v.travaux || null, piece_ref: v.piece_ref || null, ordre: S.all('interventions').length + 1 });
    const maj = { etat: 'Conforme', prestataire: r.prestataire || v.prestataire || null }; maj[rev ? 'derniere_revision' : 'derniere_recharge'] = v.date;
    await S.update('extincteurs', r.id, maj);
    App.render();
  };
  P.registreExtHtml = function (site) {
    const E = P.extCalc(), o = O();
    const L2 = E.rows.filter(x => !site || x.row.site === site).sort((a, b) => String(a.row.site || '').localeCompare(String(b.row.site || ''), 'fr') || String(a.row.code || '').localeCompare(String(b.row.code || '')));
    const sites = [...new Set(L2.map(x => x.row.site || '—'))];
    return `<div class="sy">${o.entete(prm('ext_titre_registre'), (site ? esc(site) : 'Tous les sites') + ' · ' + L2.length + ' extincteur(s)')}
      ${sites.map(s2 => `<h2>${esc(s2)}</h2><table class="sy-tb"><thead><tr><th>N°</th><th>Emplacement</th><th>Type</th><th>Capacité</th><th>Classes</th><th>Fabrication</th><th>Dernière vérif.</th><th>Prochaine</th><th>État</th><th>Visa</th></tr></thead><tbody>${L2.filter(x => (x.row.site || '—') === s2).map(x => `<tr><td>${esc(x.row.code || '')}</td><td>${esc(x.row.emplacement || '')}</td><td>${esc(x.row.type_agent || '')}</td><td>${esc(x.row.capacite || '')}</td><td>${esc(x.row.classes || '')}</td><td>${esc(x.row.date_fabrication ? U.fmtDate(x.row.date_fabrication) : '')}</td><td>${esc(x.row.derniere_verif ? U.fmtDate(x.row.derniere_verif) : '')}</td><td>${esc(dateIso(x.prochVerif))}</td><td>${esc(x.row.etat || '')}</td><td></td></tr>`).join('')}</tbody></table>`).join('')}
      <p class="sy-note">Vérification par le prestataire tous les ${E.mois} mois · révision approfondie selon le type (Paramètres) · durée de vie ${E.vie} ans.</p>
      ${o.signatures('Le Responsable des Moyens Généraux', 'Le prestataire')}</div>`;
  };
  P.registreExt = async function () {
    const sites = [...new Set(S.all('extincteurs').map(r => r.site).filter(Boolean))];
    const v = await UI.modal('Registre des extincteurs', UI.formHtml([{ key: 's', label: 'Site', type: 'select', options: ['Tous les sites'].concat(sites), value: 'Tous les sites' }]), [{ label: 'Annuler', value: null }, { label: 'Imprimer', value: 'form', primary: true }]);
    if (!v) return;
    UI.printDoc('Registre des extincteurs', P.registreExtHtml(v.s === 'Tous les sites' ? '' : v.s), true); sansEntete(true);
  };
  const ongletExtincteurs = (body, E) => {
    const t = P.card(body, null, 'mt-tool');
    t.innerHTML = `<div class="toolbar"><button class="btn" data-v>${UI.lu('check')} Vérification faite</button><button class="btn" data-r>${UI.lu('printer')} Imprimer le registre</button><span class="help">Vérification par le prestataire tous les ${E.mois} mois, révision approfondie tous les 10 ans, durée de vie ${E.vie} ans (réglages dans Paramètres). Pour un nouvel extincteur, utilise « Ajouter » sous le tableau.</span></div>`;
    t.querySelector('[data-v]').onclick = () => P.extVerification();
    t.querySelector('[data-r]').onclick = () => P.registreExt();
    const k = document.createElement('div'); k.className = 'kpis mt-ks'; body.appendChild(k);
    const sites = [...new Set(E.actifs.map(o => o.row.site).filter(Boolean))];
    k.innerHTML = [
      UI.kpi({ label: 'Extincteurs en place', value: E.actifs.length, sub: sites.length + ' site(s)' }),
      UI.kpi({ label: 'À vérifier', value: E.aVerifier.length, sub: E.enRetard.length + ' en retard', tone: E.enRetard.length ? 'red' : (E.aVerifier.length ? 'orange' : 'green') }),
      UI.kpi({ label: 'Non conformes', value: E.nonConformes.length, sub: 'à recharger, vides, abîmés…', tone: E.nonConformes.length ? 'red' : 'green' }),
      UI.kpi({ label: 'Révision ou fin de vie', value: E.revision.length, sub: 'révision des 10 ans, plus de ' + E.vie + ' ans', tone: E.revision.length ? 'orange' : '' })
    ].concat(sites.map(s2 => UI.kpi({ label: s2, value: E.actifs.filter(o => o.row.site === s2).length, sub: 'extincteur(s)' }))).join('');
    brancherK(k, [
      () => filtrer('extincteurs', null),
      () => filtrer('extincteurs', 'extincteurs', 'À vérifier (en retard, bientôt ou à planifier)', o => o.actif && ['EN RETARD', 'bientôt', 'à planifier'].includes(o.verifStatut)),
      () => filtrer('extincteurs', 'extincteurs', 'Non conformes', o => o.nonConforme),
      () => filtrer('extincteurs', 'extincteurs', 'Révision ou fin de vie', o => o.actif && (o.finVie || o.revStatut === 'EN RETARD' || o.revStatut === 'bientôt'))
    ].concat(sites.map(s2 => () => filtrer('extincteurs', 'extincteurs', 'Site : ' + s2, o => o.row.site === s2))));
    const cfg = CFG.extincteurs(E);
    cfg.actions = [{ label: 'Modifier', icon: 'pencil', title: 'Modifier l’extincteur', run: o => P.maintModifier(cfg, o.row) }, { label: 'Supprimer', icon: 'x', title: 'Supprimer l’extincteur', run: o => P.maintSupprimer('extincteurs', o.row) }, { label: 'Recharge', icon: 'refresh-cw', title: 'Noter une recharge', run: o => P.extOperation(o.row, 'recharge') }, { label: 'Révision', icon: 'wrench', title: 'Noter la révision approfondie', run: o => P.extOperation(o.row, 'revision') }];
    UI.grid(P.section(body), cfg);
  };

  // ================= LIENS AVEC LES AUTRES PAGES =================
  // 1) Appareils déjà cités dans le stock et le matériel durable : repris comme équipements (une fois, puis bouton « Reprendre »)
  const MOTS = [[/climati|\bsplit\b/i, 'Climatiseur'], [/groupe [ée]lectro/i, 'Groupe électrogène'], [/pompe|surpresseur/i, 'Pompe / surpresseur'], [/chauffe.?eau/i, 'Chauffe-eau'], [/r[ée]frig|cong[ée]la|frigo/i, 'Réfrigérateur / congélateur'], [/fontaine/i, 'Fontaine à eau'], [/onduleur|r[ée]gulateur|stabilisateur/i, 'Onduleur / régulateur'], [/cam[ée]ra|alarme|vid[ée]osurv/i, 'Caméra / alarme'], [/micro.?onde|cuisini[èe]re|ventilateur|t[ée]l[ée]viseur|bouilloire|cafeti[èe]re/i, 'Électroménager']];
  const ETAT_DE = e => (/mauvais|panne|r[ée]parer|ne fonctionne/i.test(e || '') ? 'En panne' : (/hors|rebut|réform/i.test(e || '') ? 'Hors service' : 'En service'));
  const categorieDe = txt => { for (const [re, c] of MOTS) if (re.test(txt || '')) return c; return null; };
  // Appareils supprimés de la maintenance : ils ne reviennent pas avec « Reprendre les appareils du stock »
  const ignores = () => { try { return JSON.parse(S.param('maint_ignores', '[]') || '[]'); } catch (e) { return []; } };
  P.maintAppareilsTrouves = function () {
    const deja = new Set(S.all('equipements').map(r => String(r.source || '')).filter(Boolean).concat(ignores()));
    const out = [];
    for (const r of S.all('stock_articles')) {
      const cat = categorieDe(r.designation); if (!cat) continue;
      const src = 'Stock · ' + r.designation; if (deja.has(src)) continue;
      const serie = (String(r.designation).match(/\(([A-Z0-9-]{4,})\)/) || [])[1] || null;
      out.push({ designation: String(r.designation).replace(/\s*\([A-Z0-9-]{4,}\)\s*/, ' ').trim(), categorie: cat, numero_serie: serie, site: liste('maint_sites')[0], bureau: 'Magasin', prix_achat: U.num(r.prix), etat: ETAT_DE(r.etat + ' ' + (r.observations || '')) === 'En service' ? 'En stock' : ETAT_DE(r.etat + ' ' + (r.observations || '')), note: [r.etat, r.observations].filter(Boolean).join(' · ') || null, source: src });
    }
    for (const r of S.all('materiel_durable')) {
      const cat = categorieDe([r.designation, r.categorie].join(' ')); if (!cat) continue;
      const src = 'Matériel durable · ' + (r.code || r.designation); if (deja.has(src)) continue;
      out.push({ designation: r.designation, categorie: cat, marque: r.marque || null, numero_serie: r.numero_serie || null, site: liste('maint_sites')[0], bureau: r.emplacement || r.unite || null, date_achat: r.date_acquisition || null, prix_achat: U.num(r.valeur), fournisseur: r.fournisseur || null, etat: ETAT_DE(r.etat), note: r.note || null, source: src });
    }
    return out;
  };
  P.maintReprendre = async function (silencieux) {
    const L2 = P.maintAppareilsTrouves();
    if (!L2.length) { if (!silencieux) UI.toast && UI.toast('Aucun nouvel appareil trouvé dans le stock ni le matériel durable'); return 0; }
    if (!silencieux && !(await UI.confirm('Reprendre les appareils', L2.length + ' appareil(s) trouvé(s) dans le stock et le matériel durable : ' + L2.map(x => x.designation).join(', ') + '. Les ajouter aux équipements (site et bureau à corriger ensuite) ?'))) return 0;
    let n = S.all('equipements').length;
    for (const x of L2) { x.code = prochainCode(x.categorie); x.ordre = ++n; await S.insert('equipements', x); }
    if (!silencieux) { UI.toast && UI.toast(L2.length + ' appareil(s) ajouté(s)'); App.render(); }
    return L2.length;
  };
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    if (S.param('init_v66_maint', '') === 'oui') return;
    try { await P.maintReprendre(true); } catch (e) { console.warn('Appareils du stock non repris', e); }
    await S.setParam('init_v66_maint', 'oui', 'Appareils du stock repris dans Maintenance et travaux');
  };

  // 2) Ordinateurs et imprimantes : leurs pannes et maintenances restent sur leurs pages, et comptent dans les récaps
  P.maintInfo = function (an) {
    const im = S.all('imprimantes_maint').filter(r => !an || String(r.date || '').slice(0, 4) === String(an));
    const pc = S.all('parc_info_suivi').filter(r => /panne|r[ée]par|maint/i.test(r.type || '') && (!an || String(r.date || '').slice(0, 4) === String(an)));
    const ouvert = r => !/fait|termin/i.test(r.statut || '');
    return { im, pc, imOuv: S.all('imprimantes_maint').filter(ouvert).filter(r => /panne|r[ée]par/i.test(r.type || '')), pcOuv: S.all('parc_info_suivi').filter(r => /panne|r[ée]par/i.test(r.type || '') && ouvert(r)), coutIm: U.sum(im.map(r => U.n0(r.cout))), coutPc: U.sum(pc.map(r => U.n0(r.cout))) };
  };
  const carteInfo = (body, an) => {
    const I = P.maintInfo(an);
    const c = P.card(body, 'Ordinateurs et imprimantes · ' + an, 'mt-info');
    const box = document.createElement('div'); box.className = 'kpis mt-ks'; c.appendChild(box);
    box.innerHTML = [
      UI.kpi({ label: 'Imprimantes : interventions', value: I.im.length, sub: f(I.coutIm) + ' FCFA · ' + I.imOuv.length + ' panne(s) ouverte(s)', tone: I.imOuv.length ? 'orange' : '' }),
      UI.kpi({ label: 'Ordinateurs : pannes et réparations', value: I.pc.length, sub: f(I.coutPc) + ' FCFA · ' + I.pcOuv.length + ' ouverte(s)', tone: I.pcOuv.length ? 'orange' : '' }),
      UI.kpi({ label: 'Total informatique', value: f(I.coutIm + I.coutPc), sub: 'FCFA en ' + an })
    ].join('');
    brancherK(box, [() => { P.encTab = 'maint'; App.go('encres', { table: 'imprimantes_maint' }); }, () => { P.infoTab = 'suivi'; App.go('informatique', { table: 'parc_info_suivi' }); }, () => { P.infoTab = 'suivi'; App.go('informatique', { table: 'parc_info_suivi' }); }]);
    const p = document.createElement('p'); p.className = 'help'; p.textContent = 'Ces interventions se notent sur les pages « Encres et imprimantes » et « Parc informatique ». Chaque imprimante et chaque ordinateur a aussi sa fiche de vie (bouton dans son tableau).'; c.appendChild(p);
  };

  // 3) Fiche de vie d’une imprimante ou d’un ordinateur (même modèle que les équipements)
  P.ficheVieAppareilHtml = function (kind, r) {
    const o = O();
    const imp = kind === 'imprimante';
    const code = imp ? r.code : (r.code_machine || r.serie || ('N° ' + (r.numero || r.id)));
    const H = imp ? S.all('imprimantes_maint').filter(x => up(x.imprimante) === up(r.code)) : S.all('parc_info_suivi').filter(x => up(x.poste) === up(code));
    H.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const pannes = H.filter(x => /panne|r[ée]par/i.test(x.type || ''));
    const cout = U.sum(H.map(x => U.n0(x.cout)));
    const d0 = U.dn(r.mise_service); const ans = d0 === null ? null : (U.todayReal() - d0) / 365.25;
    const id = imp ? [['Code', r.code], ['Marque et modèle', [r.marque, r.modele].filter(Boolean).join(' ')], ['Connexion', r.connexion], ['Utilisateur', r.utilisateur], ['Département', r.departement], ['Emplacement', r.emplacement], ['État', r.etat], ['Mise en service', r.mise_service ? U.fmtDate(r.mise_service) : ''], ['Garantie', r.garantie], ['Fournisseur', r.fournisseur]]
      : [['Code machine', r.code_machine], ['Type', r.type], ['Marque et modèle', [r.marque, r.modele].filter(Boolean).join(' ')], ['N° de série', r.serie], ['Utilisateur', r.utilisateur], ['Unité', r.unite], ['Emplacement', r.emplacement], ['État', r.etat], ['Mise en service', r.mise_service ? U.fmtDate(r.mise_service) : ''], ['Affecté le', r.affecte_le ? U.fmtDate(r.affecte_le) : '']];
    return `<div class="sy mt-fv">${o.entete(prm('maint_titre_fiche'), esc(code) + ' · ' + (imp ? 'imprimante' : 'matériel informatique') + ' · montants en FCFA')}
      <h2>Identification</h2><table class="mt-id">${id.map(([a, b]) => ligneId(a, b)).join('')}</table>
      <h2>Indicateurs</h2><div class="sy-ks">${o.carte('Interventions', String(H.length), '', 'main')}${o.carte('Pannes et réparations', String(pannes.length), '')}${o.carte('Coût cumulé', f(cout), 'FCFA')}${o.carte('Âge', ans === null ? '—' : U.fmtNum(Math.round(ans * 10) / 10) + ' an(s)', '')}</div>
      <h2>Historique</h2><table class="sy-tb"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Prestataire</th><th class="r">Coût</th><th>Statut</th></tr></thead><tbody>${H.length ? H.map(x => `<tr><td>${esc(U.fmtDate(x.date))}</td><td>${esc(x.type || '')}</td><td>${esc(x.description || '')}${x.utilisateur ? ' · ' + esc(x.utilisateur) : ''}</td><td>${esc(x.prestataire || '')}</td><td class="r">${f(x.cout)}</td><td>${esc(x.statut || '')}</td></tr>`).join('') : '<tr><td colspan="6">Aucune intervention enregistrée.</td></tr>'}</tbody></table>
      ${r.note || r.observation ? `<p class="sy-note">Note : ${esc(r.note || r.observation)}</p>` : ''}
      ${o.signatures('Le Responsable des Moyens Généraux', 'La Cellule Informatique')}</div>`;
  };
  const gridV = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && (cfg.id === 'imprimantes' || cfg.id === 'parc_info')) {
      const kind = cfg.id === 'imprimantes' ? 'imprimante' : 'poste';
      const act = { label: 'Fiche de vie', icon: 'file-text', title: 'Imprimer la fiche de vie (identité, pannes, coûts)', run: o => { UI.printDoc('Fiche de vie', P.ficheVieAppareilHtml(kind, o.row), true); sansEntete(true); } };
      cfg = Object.assign({}, cfg, { actions: (cfg.actions || []).filter(a => a.label !== 'Fiche de vie').concat([act]) });
    }
    return gridV.call(this, container, cfg);
  };

  P.maintenance = function (el, C) {
    const M = C && C.maint ? C.maint : P.maintCalc();
    const EX = C && C.ext ? C.ext : P.extCalc();
    const an = P.maintAn || M.an;
    P.head(el, 'Maintenance et travaux', 'Fiche de vie de chaque équipement (climatiseurs, groupe, pompes…) et toutes les interventions : climatisation, plomberie, électricité, peinture, menuiserie… au siège, dans un bureau ou au domicile du PDG, à Douala et à Yaoundé.', [
      { label: '＋ Intervention', run: () => P.maintIntervention() },
      { label: '＋ Équipement', run: () => P.maintEquipement() },
      { label: '🧯 Vérification des extincteurs', run: () => P.extVerification() },
      { label: '🖨 Récapitulatif', run: () => { UI.printDoc('Maintenance et travaux · ' + an, P.recapMaintHtml(an), true); sansEntete(true); } },
      { label: 'Exporter (Excel)', run: () => G.Exporter && Exporter.grid(P.maintTab === 'equipements' ? CFG.equipements(M) : (P.maintTab === 'extincteurs' ? CFG.extincteurs(EX) : CFG.interventions(M)), P.maintTab === 'equipements' ? 'Équipements' : (P.maintTab === 'extincteurs' ? 'Extincteurs' : 'Interventions')) }
    ]);
    const mois = M.duMois(M.mc), annee = M.deLAn(M.an);
    const cM = U.sum(mois.map(o => U.n0(o.row.montant))), cA = U.sum(annee.map(o => U.n0(o.row.montant)));
    const k = P.section(el, 'kpis');
    k.innerHTML = [
      UI.kpi({ label: 'Interventions ouvertes', value: M.ouvertes.length, sub: M.ouvertes.filter(o => o.retard).length + ' en retard', tone: M.ouvertes.some(o => o.retard) ? 'red' : (M.ouvertes.length ? 'orange' : 'green') }),
      UI.kpi({ label: 'Interventions du mois', value: mois.length, sub: mLong(M.mc) }),
      UI.kpi({ label: 'Coût du mois', value: f(cM), sub: 'FCFA' }),
      UI.kpi({ label: 'Coût de l’année', value: f(cA), sub: annee.length + ' intervention(s) en ' + M.an }),
      UI.kpi({ label: 'Équipements en panne', value: M.enPanne.length, sub: M.eqs.length + ' équipement(s) suivis', tone: M.enPanne.length ? 'red' : 'green' }),
      UI.kpi({ label: 'Entretiens à faire', value: M.aFaire.length + M.aRefaire.length, sub: (M.enRetard.length + M.aRefaire.filter(o => o.recStatut === 'EN RETARD').length) + ' en retard · ' + M.aRefaire.length + ' travaux à refaire', tone: M.enRetard.length || M.aRefaire.some(o => o.recStatut === 'EN RETARD') ? 'red' : (M.aFaire.length + M.aRefaire.length ? 'orange' : 'green') }),
      UI.kpi({ label: 'À remplacer', value: M.aRemplacer.length, sub: 'âge, coût ou pannes', tone: M.aRemplacer.length ? 'orange' : '' }),
      UI.kpi({ label: 'Extincteurs à vérifier', value: EX.aVerifier.length + EX.nonConformes.length, sub: EX.actifs.length + ' extincteur(s) · ' + EX.nonConformes.length + ' non conforme(s)', tone: EX.enRetard.length || EX.nonConformes.length ? 'red' : (EX.aVerifier.length ? 'orange' : 'green') })
    ].join('');
    const moisC = M.mc, anC = M.an;
    brancherK(k, [
      () => filtrer('interventions', 'interventions', 'Interventions ouvertes', o => o.ouvert && !o.annule),
      () => filtrer('interventions', 'interventions', 'Interventions de ' + mLong(moisC), o => !o.annule && ym(o.row.date) === moisC),
      () => filtrer('interventions', 'interventions', 'Interventions de ' + mLong(moisC), o => !o.annule && ym(o.row.date) === moisC),
      () => filtrer('interventions', 'interventions', 'Interventions de ' + anC, o => !o.annule && String(o.row.date || '').slice(0, 4) === anC),
      () => filtrer('equipements', 'equipements', 'Équipements en panne', o => o.situation === 'En panne'),
      () => filtrer('preventif', null),
      () => filtrer('equipements', 'equipements', 'À remplacer', o => o.remplacer),
      () => filtrer('extincteurs', 'extincteurs', 'À vérifier ou non conformes', o => o.actif && (o.nonConforme || ['EN RETARD', 'bientôt', 'à planifier'].includes(o.verifStatut)))
    ]);
    const tabs = [['vue', 'layout-dashboard', 'Vue d’ensemble'], ['interventions', 'wrench', 'Interventions (' + M.ints.length + ')'], ['equipements', 'snowflake', 'Équipements (' + M.eqs.length + ')'], ['preventif', 'calendar-check', 'Entretien préventif (' + (M.aFaire.length + M.aRefaire.length) + ')'], ['extincteurs', 'flame', 'Extincteurs (' + EX.actifs.length + ')'], ['recap', 'chart-column', 'Récapitulatif']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, ic, l]) => `<button class="tab ${P.maintTab === id ? 'on' : ''}" data-tab="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.gridFiltre = {}; P.maintTab = b.dataset.tab; App.render(); });
    const body = P.section(el, 'tab-body');

    if (P.maintTab === 'interventions') {
      const cfg = CFG.interventions(M);
      cfg.actions = [{ label: 'Modifier', icon: 'pencil', title: 'Modifier l’intervention', run: o => P.maintModifier(cfg, o.row) }, { label: 'Supprimer', icon: 'x', title: 'Supprimer l’intervention', run: o => P.maintSupprimer('interventions', o.row) }, { label: 'Bon', icon: 'printer', title: 'Imprimer le bon d’intervention', run: o => P.bonIntervention(o.row) }, { label: 'Terminer', icon: 'check', title: 'Noter la fin des travaux, le montant et la cause', run: o => P.maintTerminer(o.row) }];
      UI.grid(body, cfg); return;
    }
    if (P.maintTab === 'equipements') {
      const tb = P.card(body, null, 'mt-tool');
      const nT = P.maintAppareilsTrouves().length;
      tb.innerHTML = `<div class="toolbar"><button class="btn" data-rep>${UI.lu('refresh-cw')} Reprendre les appareils du stock${nT ? ' (' + nT + ')' : ''}</button><span class="help">Climatiseurs, régulateurs, micro-ondes… déjà notés dans le stock ou le matériel durable. Les ordinateurs et imprimantes restent sur leurs pages, avec leur fiche de vie.</span></div>`;
      tb.querySelector('[data-rep]').onclick = () => P.maintReprendre();
      const cfg = CFG.equipements(M);
      cfg.actions = [{ label: 'Modifier', icon: 'pencil', title: 'Modifier l’équipement : état, site, bureau, dates, prestataire…', run: o => P.maintModifier(CFG.equipements(M), o.row) }, { label: 'Supprimer', icon: 'x', title: 'Supprimer l’équipement et sa fiche de vie', run: o => P.maintSupprimer('equipements', o.row) }, { label: 'Fiche de vie', icon: 'printer', title: 'Imprimer la fiche de vie', run: o => P.ficheVie(o.row) }, { label: 'Panne', icon: 'triangle-alert', title: 'Signaler une panne', run: o => P.maintPanne(o.row) }, { label: 'Entretien fait', icon: 'check', title: 'Noter un entretien préventif fait', run: o => P.maintEntretienFait(o.row) }];
      UI.grid(P.section(body), cfg); return;
    }
    if (P.maintTab === 'extincteurs') { ongletExtincteurs(body, EX); return; }
    if (P.maintTab === 'preventif') {
      const c = P.card(body, 'Plan d’entretien préventif', 'mt-plan');
      const L2 = M.eqs.filter(e => e.per > 0 && e.actif).sort((a, b) => (a.prochaine === null ? -1e9 : a.prochaine) - (b.prochaine === null ? -1e9 : b.prochaine));
      c.innerHTML = `<p class="help">Chaque équipement a une périodicité (sur sa fiche, sinon celle de sa catégorie dans Paramètres &gt; Listes de choix). Climatiseurs : nettoyage des filtres et contrôle tous les 3 mois par défaut, plus souvent dans un bureau très utilisé ou poussiéreux. « Entretien fait » remet le compteur à zéro.</p>` +
        (L2.length ? `<table class="mini-t">${L2.map(e => `<tr><td><b>${esc(e.row.code || '')}</b> ${esc(e.row.designation || e.row.categorie || '')}<br><small class="muted">${esc([e.row.site, e.row.bureau].filter(Boolean).join(' · '))}</small></td><td>${esc(libFreq(e.per))}<br><small class="muted">dernier : ${e.dern ? esc(U.fmtDate(e.dern)) : '—'}</small></td><td>${e.prochaine === null ? 'à planifier' : esc(U.fmtDate(U.iso(e.prochaine)))}</td><td>${e.prevStatut ? UI.chip(e.prevStatut) : ''}</td><td class="r"><button class="btn sm" data-fait="${e.id}">${UI.lu('check')} Entretien fait</button></td></tr>`).join('')}</table>` : '<p class="muted">Aucun équipement avec entretien programmé. Ajoute les climatiseurs et autres appareils dans l’onglet Équipements.</p>');
      c.querySelectorAll('[data-fait]').forEach(b => b.onclick = () => P.maintEntretienFait(S.get('equipements', Number(b.dataset.fait))));
      const c2 = P.card(body, 'Travaux à refaire (' + M.recurrents.length + ')', 'mt-rec');
      const R2 = M.recurrents.slice().sort((a, b) => (a.prochaine || 0) - (b.prochaine || 0));
      c2.innerHTML = `<p class="help">Toute intervention avec « À refaire » (chaque mois, 2 mois, trimestre, semestre ou année) revient dans les urgences à sa date : désinsectisation, vidange de fosse, peinture, contrôle électrique… « Refaire » crée la suivante avec les mêmes informations.</p>` +
        (R2.length ? `<table class="mini-t">${R2.map(o => `<tr><td><b>${esc(o.row.objet || o.row.domaine || '')}</b><br><small class="muted">${esc([o.row.domaine, o.row.site, o.row.bureau].filter(Boolean).join(' · '))}</small></td><td>${esc(String(o.row.recurrence || '').toLowerCase())}<br><small class="muted">dernière : ${esc(U.fmtDate(o.row.date_fin || o.row.date))}</small></td><td>${o.prochaine ? esc(U.fmtDate(U.iso(o.prochaine))) : ''}</td><td>${UI.chip(o.recStatut)}</td><td class="r"><button class="btn sm" data-ref="${o.id}">${UI.lu('repeat')} Refaire</button></td></tr>`).join('')}</table>` : '<p class="muted">Aucun travail à refaire pour l’instant.</p>');
      c2.querySelectorAll('[data-ref]').forEach(b => b.onclick = () => { const r = S.get('interventions', Number(b.dataset.ref)); P.maintIntervention({ titre: 'Refaire · ' + (r.objet || ''), type: r.type, domaine: r.domaine, site: r.site, bureau: r.bureau, equipement: r.equipement, objet: r.objet, prestataire: r.prestataire, recurrence: r.recurrence, statut: 'Planifiée' }); });
      return;
    }
    if (P.maintTab === 'recap') {
      const ans = [...new Set(M.valides.map(o => String(o.row.date || '').slice(0, 4)).filter(Boolean).concat([M.an]))].sort().reverse();
      const L2 = M.deLAn(an);
      const t = P.card(body, null, 'mt-tool');
      t.innerHTML = `<div class="toolbar"><label>Année <select data-an>${ans.map(y => `<option ${y === an ? 'selected' : ''}>${y}</option>`).join('')}</select></label><span class="help">Clique sur une carte pour voir les interventions qu’elle compte.</span></div>`;
      t.querySelector('[data-an]').onchange = e => { P.maintAn = e.target.value; App.render(); };
      const bloc = (titre, cls, g, champ) => {
        const val = typeof champ === 'function' ? champ : (o => o.row[champ]);
        const c = P.card(body, titre, cls);
        const box = document.createElement('div'); box.className = 'kpis mt-ks'; c.appendChild(box);
        box.innerHTML = g.length ? g.map(([k2, v]) => UI.kpi({ label: k2, value: f(v.c), sub: v.n + ' intervention(s)' })).join('') : '<p class="muted">Aucune intervention en ' + esc(an) + '.</p>';
        brancherK(box, g.map(([k2]) => () => filtrer('interventions', 'interventions', titre.replace(/^Par /, '') + ' : ' + k2 + ' (' + an + ')', o => !o.annule && String(o.row.date || '').slice(0, 4) === an && ((val(o) || '—') === k2))));
      };
      bloc('Par domaine', 'mt-dom', grouper(L2, x => x.row.domaine), 'domaine');
      bloc('Par ville', 'mt-ville', grouper(L2, x => villeDe(x.row.site)), o => villeDe(o.row.site));
      bloc('Par site', 'mt-site', grouper(L2, x => x.row.site), 'site');
      bloc('Par prestataire', 'mt-pre', grouper(L2, x => x.row.prestataire), 'prestataire');
      carteInfo(body, an);
      const c4 = P.card(body, 'Par mois', 'mt-mois');
      c4.innerHTML = '<div class="chart-box"><canvas></canvas></div>';
      const ms = Array.from({ length: 12 }, (_, i) => an + '-' + String(i + 1).padStart(2, '0'));
      if (UI.chart) UI.chart(c4.querySelector('canvas'), { type: 'bar', data: { labels: ms.map(m => U.MOIS_COURT[Number(m.slice(5)) - 1]), datasets: [{ label: 'Montant (FCFA)', data: ms.map(m => U.sum(L2.filter(o => ym(o.row.date) === m).map(o => U.n0(o.row.montant)))), backgroundColor: '#666b70' }] }, options: { plugins: { legend: { display: false }, title: { display: true, text: 'Montant des interventions par mois en ' + an } }, scales: { y: { beginAtZero: true } } } });
      return;
    }
    // Vue d’ensemble
    const c1 = P.card(body, 'Interventions ouvertes (' + M.ouvertes.length + ')', 'mt-ouv');
    const ouv = M.ouvertes.slice().sort((a, b) => (b.retard - a.retard) || String(a.row.date || '').localeCompare(String(b.row.date || '')));
    c1.innerHTML = ouv.length ? `<table class="mini-t">${ouv.map(o => `<tr class="link" data-int="${o.id}"><td><b>${esc(o.row.numero || '')}</b><br><small class="muted">${esc(U.fmtDate(o.row.date))} · ${jours(o.jours)}</small></td><td>${esc(o.row.objet || '')}<br><small class="muted">${esc([o.row.domaine, o.row.site, o.row.bureau].filter(Boolean).join(' · '))}</small></td><td>${esc(o.row.prestataire || '—')}</td><td>${UI.chip(o.retard ? 'EN RETARD' : (o.row.statut || ''))}</td></tr>`).join('')}</table>` : '<p class="muted">Aucune intervention en cours.</p>';
    c1.querySelectorAll('[data-int]').forEach(x => x.onclick = () => { P.maintTab = 'interventions'; App.go('maintenance', { table: 'interventions', id: Number(x.dataset.int) }); });
    const c2 = P.card(body, 'Entretiens à venir et pannes', 'mt-av');
    const lst = M.eqs.filter(e => e.situation === 'En panne' || ['EN RETARD', 'bientôt'].includes(e.prevStatut) || e.remplacer);
    c2.innerHTML = lst.length ? `<table class="mini-t">${lst.map(e => `<tr class="link" data-eq="${e.id}"><td><b>${esc(e.row.code || '')}</b> ${esc(e.row.designation || e.row.categorie || '')}<br><small class="muted">${esc([e.row.site, e.row.bureau].filter(Boolean).join(' · '))}</small></td><td>${e.situation === 'En panne' ? UI.chip('En panne') : ''} ${e.prevStatut && e.prevStatut !== 'OK' ? UI.chip(e.prevStatut) : ''} ${e.remplacer ? UI.chip('à remplacer') : ''}</td><td>${e.prochaine === null ? '' : 'entretien le ' + esc(U.fmtDate(U.iso(e.prochaine)))}</td></tr>`).join('')}</table>` : '<p class="muted">Rien à signaler sur les équipements.</p>';
    c2.querySelectorAll('[data-eq]').forEach(x => x.onclick = () => { P.maintTab = 'equipements'; App.go('maintenance', { table: 'equipements', id: Number(x.dataset.eq) }); });
    c2.querySelectorAll('tr[data-eq]').forEach(tr => { const td = document.createElement('td'); td.className = 'r'; const b = document.createElement('button'); b.className = 'mini'; b.title = 'Modifier l’équipement (état, site, bureau…)'; b.innerHTML = UI.lu('pencil') + ' Modifier'; b.onclick = ev2 => { ev2.stopPropagation(); P.maintModifier(CFG.equipements(M), S.get('equipements', Number(tr.dataset.eq))); }; td.appendChild(b); const d = document.createElement('button'); d.className = 'mini'; d.title = 'Supprimer l’équipement et sa fiche de vie'; d.innerHTML = UI.lu('x'); d.onclick = ev2 => { ev2.stopPropagation(); P.maintSupprimer('equipements', S.get('equipements', Number(tr.dataset.eq))); }; td.appendChild(d); tr.appendChild(td); });
    const c3 = P.card(body, 'Coût par domaine en ' + M.an, 'mt-ch');
    const gD = grouper(annee, x => x.row.domaine);
    c3.innerHTML = gD.length ? '<div class="chart-box"><canvas></canvas></div>' : '<p class="muted">Pas encore d’intervention cette année.</p>';
    const PAL = ['#dc1d24', '#666b70', '#2f5597', '#f08c00', '#2e9e44', '#8e44ad', '#16a2b8', '#b9bcc0', '#c0392b', '#5b9bd5', '#a0522d', '#333'];
    if (gD.length && UI.chart) UI.chart(c3.querySelector('canvas'), { type: 'doughnut', data: { labels: gD.map(x => x[0]), datasets: [{ data: gD.map(x => x[1].c || x[1].n), backgroundColor: gD.map((_, i) => PAL[i % PAL.length]), borderWidth: 2, borderColor: '#fff' }] }, options: { cutout: '58%', plugins: { legend: { position: 'right' } } } });
    carteInfo(body, M.an);
    const c4 = P.card(body, 'Bonnes pratiques', 'mt-bp');
    c4.innerHTML = `<ul class="enc-bp-l"><li>Une <b>fiche de vie</b> par appareil : identité, emplacement, garantie, et tout l’historique des pannes et entretiens avec leur coût.</li><li>Climatiseurs : <b>nettoyer les filtres</b> tous les 1 à 3 mois, entretien complet (gaz, condensats, unité extérieure) au moins une fois par an.</li><li>Chaque intervention garde le <b>bureau</b>, la <b>panne</b>, le <b>prestataire</b> et le <b>montant</b> ; le bon d’intervention se fait signer à la fin des travaux.</li><li>Le logiciel propose de <b>remplacer</b> un appareil trop vieux, trop souvent en panne ou dont les réparations coûtent plus de ${Math.round(prm('maint_seuil_cout') * 100)} % de son prix d’achat.</li></ul>`;
  };

  // ================= MENU, CRÉER, RECHERCHE, BADGES =================
  const g = (App.MENU || []).find(x => x.group === 'Moyens généraux');
  if (g && !g.items.some(i => i[0] === 'maintenance')) { const i = g.items.findIndex(x => x[0] === 'informatique'); g.items.splice(i < 0 ? 1 : i + 1, 0, ['maintenance', 'Maintenance et travaux', 'wrench']); }
  if (App.CREER) { const cg = App.CREER.find(x => x[0] === 'Moyens généraux'); if (cg) cg[1].push(['Intervention ou travaux', 'wrench', () => P.maintIntervention()], ['Équipement (fiche de vie)', 'snowflake', () => P.maintEquipement()], ['Vérification des extincteurs', 'flame', () => P.extVerification()]); }
  const badge0 = App.badge;
  App.badge = (id, C) => (id === 'maintenance' ? [C.maint ? C.maint.ouvertes.length + C.maint.enRetard.length + (C.ext ? C.ext.enRetard.length + C.ext.nonConformes.length : 0) : 0, C.maint && (C.maint.enRetard.length || C.maint.ouvertes.some(o => o.retard) || (C.ext && (C.ext.enRetard.length || C.ext.nonConformes.length))) ? 'red' : 'orange'] : badge0(id, C));
  const idx0 = App.searchIndex;
  if (idx0) App.searchIndex = function () {
    const idx = idx0();
    for (const r of S.all('equipements')) idx.push({ label: (r.code || '') + ' · ' + (r.designation || r.categorie || ''), detail: 'Équipement · ' + [r.site, r.bureau, r.etat].filter(Boolean).join(' · '), page: 'maintenance', table: 'equipements', id: r.id, txt: U.norm([r.code, r.designation, r.categorie, r.marque, r.modele, r.numero_serie, r.site, r.bureau, 'equipement fiche de vie maintenance'].join(' ')) });
    for (const r of S.all('interventions')) idx.push({ label: (r.numero || '') + ' · ' + (r.objet || r.domaine || ''), detail: 'Intervention · ' + [r.domaine, r.site, r.bureau, r.prestataire, r.statut].filter(Boolean).join(' · '), page: 'maintenance', table: 'interventions', id: r.id, txt: U.norm([r.numero, r.objet, r.domaine, r.type, r.site, r.bureau, r.prestataire, r.equipement, r.travaux, 'intervention travaux maintenance panne'].join(' ')) });
    for (const r of S.all('extincteurs')) idx.push({ label: (r.code || '') + ' · Extincteur ' + [r.type_agent, r.capacite].filter(Boolean).join(' '), detail: 'Extincteur · ' + [r.site, r.emplacement, r.etat].filter(Boolean).join(' · '), page: 'maintenance', table: 'extincteurs', id: r.id, txt: U.norm([r.code, r.type_agent, r.capacite, r.site, r.emplacement, r.prestataire, r.numero_serie, 'extincteur incendie'].join(' ')) });
    return idx;
  };
  // La page s’ouvre sur la vue d’ensemble (onglet principal)
  if (P.ONGLETS_ESSENTIELS && !P.ONGLETS_ESSENTIELS.maintenance) P.ONGLETS_ESSENTIELS.maintenance = [v => { P.maintTab = v; }, 'vue'];
  const go0 = App.go;
  App.go = function (page, hl) {
    if (page === 'maintenance' && hl && hl.table) P.maintTab = hl.table === 'equipements' ? 'equipements' : (hl.table === 'extincteurs' ? 'extincteurs' : 'interventions');
    return go0.apply(this, arguments);
  };
})(window);
