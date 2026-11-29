// Règles de calcul : reprise fidèle des formules du classeur « TABLEAU DE BORD SUIVI AD l’utilisateur ».
(function (G) {
  const L = {};

  L.PARAMS = [
    { cle: 'utilisateur', libelle: 'Nom affiché sur l’accueil', def: 'Utilisateur', type: 'text' },
    { cle: 'jours_renouv', libelle: 'Renouveler une pièce à moins de (jours)', def: 30, type: 'number', aide: 'Règle du PDG : un mois avant l’échéance' },
    { cle: 'jours_prep', libelle: 'Préparer une pièce à moins de (jours)', def: 60, type: 'number', aide: 'Alerte orange' },
    { cle: 'jours_facture', libelle: 'Facture « bientôt » à moins de (jours)', def: 6, type: 'number', aide: 'Avant la date limite du mois' },
    { cle: 'taches_avance', libelle: 'Tâches récurrentes dans les urgences (jours avant)', def: 5, type: 'number', aide: 'Une tâche récurrente non faite entre dans les urgences ce nombre de jours avant sa date limite' },
    { cle: 'jour_point', libelle: 'Jour du point des projets (1 = lundi … 4 = jeudi)', def: 4, type: 'number', aide: 'Le point d’avancement se fait le jeudi' },
    { cle: 'jours_urgence', libelle: 'Urgences : tout ce qui a un délai y entre (jours avant l’échéance)', def: 7, type: 'number', aide: 'Factures, contrats, dossiers, véhicules, maintenance, extincteurs, versements, ACF… entrent automatiquement dans les urgences ce nombre de jours avant leur date. Alerte rouge de l’accueil et fenêtre à l’ouverture.' },
    { cle: 'jours_contrat', libelle: 'Contrat « à suivre » à moins de (jours)', def: 60, type: 'number', aide: 'En plus du préavis propre à chaque contrat' },
    { cle: 'horizon', libelle: 'Échéances affichées sur (jours)', def: 30, type: 'number', aide: 'Liste « urgences, retards et échéances »' },
    { cle: 'tarif_eies', libelle: 'Tarif EIES (HT)', def: 3000000, type: 'money', aide: 'Tarif à compléter' },
    { cle: 'tarif_pb', libelle: 'Tarif permis de bâtir, suivi (HT)', def: 1500000, type: 'money', aide: 'référence R04' },
    { cle: 'tarif_eval', libelle: 'Tarif évaluation de site (HT)', def: 3000000, type: 'money', aide: 'R02 ; 4 000 000 FCFA si DC propose et évalue le site (R01)' },
    { cle: 'tarif_ai', libelle: 'Tarif autorisation d’implantation, suivi (HT)', def: 1700000, type: 'money', aide: 'référence R05' },
    { cle: 'acf_premiere', libelle: 'ACF : première demande', def: '2026-10-16', type: 'date', aide: 'Puis tous les 3 mois' },
    { cle: 'acf_rappel', libelle: 'ACF : rappel « bientôt » à moins de (jours)', def: 10, type: 'number' },
    { cle: 'relance_pdg', libelle: 'Compte PDG (Missions) : relancer la comptabilité après (jours)', def: 30, type: 'number' },
    { cle: 'cible_perf', libelle: 'Performance générale : cible', def: 0.8, type: 'pct' },
    { cle: 'date_inventaire', libelle: 'Date de l’inventaire de départ du stock', def: '2026-06-23', type: 'date' },
    { cle: 'date_forcee', libelle: 'Date du jour forcée (vide = date réelle)', def: '', type: 'date', aide: 'Pour simuler un autre jour. Laisse vide en temps normal.' }
  ];
  L.LISTES = {
    etapes_minee: 'Étapes MINEE (autorisation d’implantation)',
    etapes_commune: 'Étapes commune (permis de bâtir)',
    etapes_eies: 'Étapes EIES (étude d’impact)',
    etapes_eval: 'Étapes évaluation de site',
    types_pdg: 'Compte PDG (Missions) : types (sens 1 = dû, -1 = payé, 0 = note)',
    statuts_periode: 'Statuts des périodes (frais du PDG)',
    banques: 'Banques',
    objets_versement: 'Objets de versement',
    frequences: 'Fréquences des tâches (mois, 0 = semaine)',
    types_contrat: 'Types de contrat',
    periodicites: 'Périodicités des contrats (mois)',
    reconductions: 'Reconduction',
    categories_stock: 'Catégories de stock',
    etats_materiel: 'État du matériel',
    reponses_bc: 'Réponses BC',
    sens_stock: 'Mouvement de stock',
    rubriques_contacts: 'Rubriques des contacts',
    facturation_projet: 'Facturation des projets',
    facturation_volet: 'Facturation d’une prestation (BC)',
    statuts_projet: 'Situation d’un projet',
    situations_bc: 'Situation des devis et bons de commande'
  };
  L.LISTES_NOMBRE = { etapes_minee: 'Avancement', etapes_commune: 'Avancement', etapes_eies: 'Avancement', etapes_eval: 'Avancement', types_pdg: 'Sens', frequences: 'Mois', periodicites: 'Mois' };

  L.estFacture = v => /^factur[ée]e?s?$/i.test(String(v || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  // Facturation d’un projet tirée de ses prestations : toutes facturées, une partie, ou aucune
  L.VOLETS_BC = ['eies', 'pb', 'eval', 'ai'];
  L.factureVolets = b => {
    const recus = L.VOLETS_BC.filter(k => /^(oui|obt)/i.test(String(b[k + '_bc'] || '').trim()) || L.estFacture(b[k + '_fact']));
    const f = recus.filter(k => L.estFacture(b[k + '_fact'])).length;
    if (!f) return L.VOLETS_BC.some(k => !U.isBlank(b[k + '_fact'])) ? 'Non facturé' : '';
    return f >= recus.length ? 'Facturé' : 'Facturé en partie';
  };
  L.estOk = v => /tout est ok|^ok$/i.test(String(v || '').trim());
  L.DEFAULT_LISTES = {
    etapes_minee: [['1. Dossier reçu de TRADEX', .1], ['2. Dossier déposé', .2], ['3. Note de frais reçue', .3], ['4. Frais payés', .45], ['5. Descente régionale faite', .6], ['6. Coté à la DPPG', .75], ['7. Descente DPPG / signature', .9], ['8. Autorisation obtenue', .95], ['9. Facturé', 1]],
    etapes_commune: [['1. Dossier reçu de TRADEX', .1], ['2. Dossier déposé', .25], ['3. Note de frais reçue', .4], ['4. Frais payés', .55], ['5. Descente faite', .7], ['6. En signature chez le maire', .85], ['7. Permis obtenu', .95], ['8. Facturé', 1]],
    etapes_eies: [['1. TDR en rédaction', .05], ['2. TDR déposés', .15], ['3. TDR approuvés', .3], ['4. Consultation publique faite', .5], ['5. Rapport final déposé', .7], ['6. CCE passé', .85], ['7. Livré', .95], ['8. Facturé', 1]],
    etapes_eval: [['1. Demande reçue de TRADEX', .1], ['2. Visite du site faite', .3], ['3. Documents du site collectés', .5], ['4. Rapport d’évaluation rédigé', .7], ['5. Rapport transmis à TRADEX', .85], ['6. Rapport validé', .95], ['7. Facturé', 1]],
    types_pdg: [['Ordre de mission', 1], ['Dépense payée par le PDG', 1], ['Carburant groupe (GE)', 1], ['Fonds reçus du PDG', 1], ['Retour en caisse', 1], ['Solde reporté', 1], ['Avance par caisse', -1], ['Paiement par OV', -1], ['Règlement / paiement', -1], ['Note', 0]],
    statuts_periode: [['en cours'], ['soldé'], ['à vérifier'], ['reporté']],
    banques: [['BICEC'], ['ECOBANK'], ['Autre']],
    objets_versement: [['Cotisation CLUB HARMONY'], ['Versement']],
    frequences: [['Semaine', 0], ['Mois', 1], ['2 mois', 2], ['Trimestrielle', 3], ['4 mois', 4], ['5 mois', 5], ['Semestrielle', 6], ['Annuelle', 12]],
    types_contrat: [['Assurance'], ['Maintenance'], ['Abonnement'], ['Bail / loyer'], ['Prestation de service'], ['Gardiennage'], ['Autre']],
    periodicites: [['Mensuelle', 1], ['Trimestrielle', 3], ['Semestrielle', 6], ['Annuelle', 12], ['2 ans', 24], ['3 ans', 36]],
    reconductions: [['Tacite'], ['À renouveler'], ['Sans suite']],
    categories_stock: [['Fournitures bureau'], ['Registres'], ['Classement'], ['Papier'], ['Matériel bureau'], ['Archivage'], ['Hygiène'], ['Mobilier/divers'], ['Équipements'], ['Autre']],
    etats_materiel: [['Bon état'], ['À réparer'], ['Mauvais état']],
    reponses_bc: [['Oui'], ['Non'], ['Obtenu par TRADEX']],
    sens_stock: [['Entrée'], ['Sortie']],
    rubriques_contacts: [['Assurances'], ['Garages'], ['TRADEX et projets'], ['Téléphone et web'], ['Banques'], ['Autre']],
    facturation_projet: [['Non facturé'], ['Facturé en partie'], ['Facturé']],
    facturation_volet: [['Non facturé'], ['Facturé']],
    statuts_projet: [['En cours'], ['Terminé'], ['Arrêté'], ['En veille']],
    situations_bc: [['En attente du BC'], ['À vérifier'], ['À facturer'], ['Tout est OK']]
  };

  L.INDICATEURS = [
    { code: 'factures', nom: 'Factures payées à temps', objectif: 'Ne laisser aucune facture en retard', calcul: '1 − factures en retard / factures suivies', periodicite: 'Mensuelle', cible: 1 },
    { code: 'vehicules', nom: 'Papiers des véhicules en règle', objectif: 'Aucune pièce expirée (assurance, VT, carte grise)', calcul: '1 − pièces expirées / pièces suivies', periodicite: 'Mensuelle', cible: 1 },
    { code: 'projets', nom: 'Projets à jour au point du jeudi', objectif: 'Mettre à jour chaque projet au point hebdomadaire', calcul: '1 − projets « à mettre à jour » / projets suivis', periodicite: 'Hebdomadaire', cible: 1 },
    { code: 'taches', nom: 'Tâches récurrentes faites à temps', objectif: 'Faire chaque tâche dans sa période', calcul: '1 − tâches « À FAIRE » / tâches suivies', periodicite: 'Mensuelle', cible: .9 },
    { code: 'dossiers', nom: 'Dossiers sans retard', objectif: 'Tenir les dates limites des dossiers', calcul: '1 − dossiers en retard / dossiers suivis', periodicite: 'Mensuelle', cible: .9 },
    { code: 'contrats', nom: 'Contrats renouvelés à temps', objectif: 'Aucun contrat expiré sans décision', calcul: '1 − contrats expirés / contrats suivis', periodicite: 'Mensuelle', cible: 1 },
    { code: 'stock', nom: 'Stock au-dessus du seuil', objectif: 'Éviter les ruptures de fournitures', calcul: 'articles « OK » / articles suivis', periodicite: 'Mensuelle', cible: .85 },
    { code: 'missions', nom: 'Missions du PDG chiffrées', objectif: 'Chiffrer chaque ordre de mission de la période', calcul: '1 − missions sans montant / missions de la période', periodicite: 'Mensuelle', cible: 1 },
    { code: 'acf', nom: 'Demande ACF à temps', objectif: 'Demander l’ACF chaque trimestre à la comptabilité', calcul: '100 % si la demande n’est pas en retard', periodicite: 'Trimestrielle', cible: 1 }
  ];

  const LATE = new Set(['EN RETARD', 'EXPIRÉ', 'RENOUVELER']);
  // Excel compare les textes sans tenir compte des majuscules : « Oui » = « oui ».
  const ieq = (a, b) => String(a === null || a === undefined ? '' : a).trim().toLowerCase() === String(b).toLowerCase();
  L.ieq = ieq;

  function listPct(name, val) {
    if (U.isBlank(val)) return null;
    const x = S.list(name).find(r => r.valeur === val);
    return x && x.nombre !== null ? Number(x.nombre) : null;
  }
  function lastStep(name, offset) {
    const l = S.list(name);
    const x = l[l.length - 1 - (offset || 0)];
    return x ? x.valeur : null;
  }
  L.freqMonths = function (f) {
    const x = S.list('frequences').find(r => r.valeur === f);
    return x ? Number(x.nombre) : 1;
  };

  L.compute = function () {
    const C = {};
    const forced = U.parseDate(S.param('date_forcee', ''));
    const T = forced ? U.dn(forced) : U.todayReal();
    C.today = T;
    const t = U.ymd(T);
    C.year = t.y; C.month = t.m; C.day = t.d;
    const P = k => S.paramNum(k, (L.PARAMS.find(p => p.cle === k) || {}).def);
    const jRenouv = P('jours_renouv'), jPrep = P('jours_prep'), jFact = P('jours_facture'), jUrg = P('jours_urgence'), jContrat = P('jours_contrat'), horizon = Math.max(P('horizon'), jUrg); // ce qui entre dans les urgences est toujours listé
    C.P = { jRenouv, jPrep, jFact, jUrg, jContrat, horizon };
    const jourPoint = P('jour_point');
    C.dernierPoint = T - (((U.weekdayMon(T) - jourPoint) % 7) + 7) % 7;
    C.prochainPoint = C.dernierPoint === T ? T : C.dernierPoint + 7;
    const events = [];
    // ord = ligne de la feuille Calculs (départage les mêmes dates), bloc = groupe de « Urgences par sujet »
    function ev(o) { events.push(Object.assign({ seq: events.length, ord: 0, bloc: null }, o)); }

    // ---------- Bons de commande et projets ----------
    const bcByName = new Map();
    for (const b of S.all('bons_commande')) if (!U.isBlank(b.projet) && !bcByName.has(b.projet)) bcByName.set(b.projet, b);
    const projByName = new Map();
    for (const p of S.all('projets')) if (!U.isBlank(p.nom) && !projByName.has(p.nom)) projByName.set(p.nom, p);
    const startsOk = s => { const x = String(s || '').slice(0, 3); return x === 'Oui' || x === 'Obt'; };
    const bcText = (b, bc, num, obs) => {
      if (!b) return 'pas de suivi BC';
      let s = b[bc] || '';
      if (!U.isBlank(b[num])) s += ' · ' + (/^\d+$/.test(String(b[num])) ? 'N° ' : '') + b[num];
      if (!U.isBlank(b[obs])) s += ' · ' + b[obs];
      const fv = b[bc.replace(/_bc$/, '_fact')];
      if (L.estFacture(fv)) s += ' · Facturé';
      return s;
    };
    const lastMinee = lastStep('etapes_minee'), lastCommune = lastStep('etapes_commune'), lastEies = lastStep('etapes_eies'), lastEval = lastStep('etapes_eval');
    const obtMinee = lastStep('etapes_minee', 1), obtCommune = lastStep('etapes_commune', 1), obtEies = lastStep('etapes_eies', 1), obtEval = lastStep('etapes_eval', 1);
    C.projets = S.all('projets').filter(p => !U.isBlank(p.nom) || true).map(p => {
      const o = { row: p, id: p.id };
      if (U.isBlank(p.nom)) return o;
      o.pMinee = listPct('etapes_minee', p.etape_minee);
      o.pCommune = listPct('etapes_commune', p.etape_commune);
      o.pEies = listPct('etapes_eies', p.etape_eies);
      o.pEval = listPct('etapes_eval', p.etape_eval);
      const dp = U.dn(p.date_point);
      o.maj = dp === null ? 'À METTRE À JOUR' : (dp >= C.dernierPoint ? 'à jour' : 'À METTRE À JOUR');
      o.global = U.avg([o.pMinee, o.pCommune, o.pEies, o.pEval]);
      if (o.global !== null && o.global !== undefined) o.global = (L.formuleOu || ((i, v, r) => r))('projet_avancement', { moyenne: o.global, pb: o.pCommune || 0, ai: o.pMinee || 0, eies: o.pEies || 0, eval: o.pEval || 0 }, o.global);
      o.situation = !U.isBlank(p.point_bloquant) ? 'BLOQUÉ' : (o.global === 1 ? 'Terminé' : 'En cours');
      // Toutes les études sont obtenues (100 %) : plus de point du jeudi ni de prochaine action à réclamer ;
      // il ne reste que les BC et la facturation à suivre (correction du 13/11).
      o.obtenu = o.global === 1 && U.isBlank(p.point_bloquant);
      if (o.obtenu) o.maj = '—';
      const b = bcByName.get(p.nom);
      o.bc = b || null;
      o.bcPermis = b ? (b.pb_bc || '') : 'pas de suivi BC';
      o.bcEies = bcText(b, 'eies_bc', 'eies_num', 'eies_obs');
      o.bcEval = bcText(b, 'eval_bc', 'eval_num', 'eval_obs');
      o.bcAi = bcText(b, 'ai_bc', 'ai_num', 'ai_obs');
      const manq = [];
      if (!U.isBlank(p.etape_minee) && !startsOk(o.bcAi)) manq.push('autorisation');
      if (!U.isBlank(p.etape_commune) && !startsOk(o.bcPermis)) manq.push('permis');
      if (!U.isBlank(p.etape_eies) && !startsOk(o.bcEies)) manq.push('EIES');
      if (!U.isBlank(p.etape_eval) && !startsOk(o.bcEval)) manq.push('évaluation');
      o.bcManquants = manq.join(', ');
      const notObt = f => !b || (String(b[f] || '').slice(0, 3) !== 'Obt' && !L.estFacture(b[f.replace(/_bc$/, '_fact')]));
      const af = [];
      if (p.etape_minee && p.etape_minee === obtMinee && notObt('ai_bc')) af.push('autorisation');
      if (p.etape_commune && p.etape_commune === obtCommune && notObt('pb_bc')) af.push('permis');
      if (p.etape_eies && p.etape_eies === obtEies && notObt('eies_bc')) af.push('EIES');
      if (p.etape_eval && p.etape_eval === obtEval && notObt('eval_bc')) af.push('évaluation');
      // Bons de commande = référence (prestations facturées) ; le projet seul sinon
      o.facture = (b && (b.facture || L.factureVolets(b))) || p.facture || '';
      o.estFacture = L.estFacture(o.facture);
      o.aFacturer = o.estFacture ? '' : af.join(', ');
      o.bcOk = !!(b && L.estOk(b.situation_bc));
      // « Terminé » ou « Arrêté » choisi dans Situation : le projet n’est plus suivi (ni point du jeudi, ni BC, ni facturation)
      o.statut = p.statut_projet || '';
      // « En veille » (stand-by) : le projet reste dans le tableau, grisé, mais sort des rapports et de l’avancement
      if (/veille|stand/i.test(o.statut)) { o.fini = true; o.veille = true; o.situation = 'En veille'; o.maj = '—'; o.bcManquants = ''; o.aFacturer = ''; return o; }
      if (/^termin|^arr/i.test(U.norm ? U.norm(o.statut) : o.statut)) { o.fini = true; o.situation = /^termin/i.test(U.norm ? U.norm(o.statut) : o.statut) ? 'Terminé' : 'Arrêté'; o.maj = '—'; o.bcManquants = ''; o.aFacturer = ''; }
      return o;
    });
    const rowKey = o => [o.row.ordre === null || o.row.ordre === undefined ? 1e9 : Number(o.row.ordre), o.id];
    const byRow = (a, b) => { const x = rowKey(a), y = rowKey(b); return x[0] - y[0] || x[1] - y[1]; };
    const g9 = o => Math.round(o.global * 1e9); // évite les écarts d’arrondi (0,6499999… = 0,65)
    const ranked = C.projets.filter(o => !U.isBlank(o.row.nom) && !o.veille && o.global !== null && o.global !== undefined).sort((a, b) => g9(b) - g9(a) || byRow(a, b));
    ranked.forEach((o, i) => { o.rang = i + 1; });
    C.projetsRang = ranked;

    const tarif = { eies: P('tarif_eies'), pb: P('tarif_pb'), eval: P('tarif_eval'), ai: P('tarif_ai') };
    C.tarif = tarif;
    C.bc = S.all('bons_commande').map(b => {
      const o = { row: b, id: b.id };
      if (U.isBlank(b.projet)) return o;
      const pr = projByName.get(b.projet);
      o.fEies = pr && pr.etape_eies && pr.etape_eies === lastEies ? 'Facturé' : '';
      o.fPb = pr && pr.etape_commune && pr.etape_commune === lastCommune ? 'Facturé' : '';
      o.fEval = pr && pr.etape_eval && pr.etape_eval === lastEval ? 'Facturé' : '';
      o.fAi = pr && pr.etape_minee && pr.etape_minee === lastMinee ? 'Facturé' : '';
      // « Facturé » choisi dans Projets (ou dans Bons de commande) vaut pour tous les volets reçus
      o.facture = (pr && pr.facture) || b.facture || '';
      if (L.estFacture(o.facture)) { if (ieq(b.eies_bc, 'Oui')) o.fEies = 'Facturé'; if (ieq(b.pb_bc, 'Oui')) o.fPb = 'Facturé'; if (ieq(b.eval_bc, 'Oui')) o.fEval = 'Facturé'; if (ieq(b.ai_bc, 'Oui')) o.fAi = 'Facturé'; }
      // « Facturé » choisi pour une prestation dans Bons de commande : il l’emporte
      [['eies', 'fEies'], ['pb', 'fPb'], ['eval', 'fEval'], ['ai', 'fAi']].forEach(([k, fk]) => { const v = b[k + '_fact']; if (L.estFacture(v)) o[fk] = 'Facturé'; else if (!U.isBlank(v)) o[fk] = ''; });
      o.ok = L.estOk(b.situation_bc);
      o.recus = ['eies_bc', 'pb_bc', 'eval_bc', 'ai_bc'].filter(k => ieq(b[k], 'Oui')).length;
      o.aVerifier = ['eies_num', 'pb_num', 'eval_num', 'ai_num'].filter(k => /vérifier/i.test(String(b[k] || ''))).length;
      o.factures = [o.fEies, o.fPb, o.fEval, o.fAi].filter(x => x === 'Facturé').length;
      o.reste = (ieq(b.eies_bc, 'Oui') && o.fEies !== 'Facturé' ? tarif.eies : 0) + (ieq(b.pb_bc, 'Oui') && o.fPb !== 'Facturé' ? tarif.pb : 0) +
        (ieq(b.eval_bc, 'Oui') && o.fEval !== 'Facturé' ? tarif.eval : 0) + (ieq(b.ai_bc, 'Oui') && o.fAi !== 'Facturé' ? tarif.ai : 0);
      o.situation = o.ok ? 'OK' : o.aVerifier > 0 ? 'À VÉRIFIER' : (o.reste > 0 ? 'à facturer' : 'à jour');
      if (pr && /veille|stand/i.test(pr.statut_projet || '')) { o.veille = true; o.resteVeille = o.reste; o.reste = 0; o.aVerifier = 0; o.situation = 'En veille'; }
      o.dansProjets = !!pr;
      o.projetId = pr ? pr.id : null;
      return o;
    });
    const bcs = C.bc.filter(o => !U.isBlank(o.row.projet) && !o.veille);
    const presta = [['EIES', 'eies', 'fEies', 'eies', p => p.etape_eies, o => o.bcEies], ['Permis de bâtir', 'pb', 'fPb', 'pb', p => p.etape_commune, o => o.bcPermis], ['Évaluation de site', 'eval', 'fEval', 'eval', p => p.etape_eval, o => o.bcEval], ['Autorisation d’implantation', 'ai', 'fAi', 'ai', p => p.etape_minee, o => o.bcAi]];
    C.bcSummary = presta.map(([nom, k, fk, tk, step, bcf]) => {
      const recus = bcs.filter(o => ieq(o.row[k + '_bc'], 'Oui')).length;
      const aFact = bcs.filter(o => ieq(o.row[k + '_bc'], 'Oui') && o[fk] !== 'Facturé').length;
      return {
        nom, recus, pasDeBc: bcs.filter(o => ieq(o.row[k + '_bc'], 'Non')).length,
        aVerifier: bcs.filter(o => /vérifier/i.test(String(o.row[k + '_num'] || ''))).length,
        facturees: bcs.filter(o => o[fk] === 'Facturé').length,
        aFacturer: aFact, montant: aFact * tarif[tk],
        sansBc: C.projets.filter(o => o.row.nom && !U.isBlank(step(o.row)) && !startsOk(bcf(o))).length
      };
    });
    C.bcTotals = { recus: U.sum(bcs, o => o.recus), aVerifier: U.sum(bcs, o => o.aVerifier), factures: U.sum(bcs, o => o.factures), reste: U.sum(bcs, o => o.reste) };
    C.bcCoherence = {
      projetsSansBc: C.projets.filter(o => o.row.nom && !bcByName.has(o.row.nom)).length,
      bcSansProjet: bcs.filter(o => !o.dansProjets).length
    };

    // ---------- Factures mensuelles ----------
    const pay = new Map();
    for (const x of S.all('factures_paiements')) pay.set(x.facture_id + ':' + x.annee + ':' + x.mois, x);
    C.payKey = pay;
    C.factures = S.all('factures').map(f => {
      const o = { row: f, id: f.id };
      if (U.isBlank(f.ligne)) return o; // Excel : statut seulement si la colonne « Ligne » est remplie
      const cur = pay.get(f.id + ':' + C.year + ':' + C.month);
      const paid = cur && !U.isBlank(cur.valeur);
      const j = U.num(f.jour_limite);
      o.statut = paid ? 'payé' : (j === null ? 'à faire' : (C.day > j ? 'EN RETARD' : (j - C.day <= jFact ? 'bientôt' : 'à faire')));
      if (!paid && j !== null) {
        const d = U.make(C.year, C.month, j);
        if (d - T <= horizon) ev({ date: d, quoi: (f.fournisseur || '') + ' · ' + (f.ligne || ''), montant: f.montant, statut: o.statut, sujet: 'Factures', page: 'factures', table: 'factures', rowId: f.id, ord: 6, bloc: 1 });
      }
      return o;
    });

    // ---------- Dossiers ----------
    C.dossiers = S.all('dossiers').map(d => {
      const o = { row: d, id: d.id };
      if (U.isBlank(d.tache)) return o;
      const dl = U.dn(d.date_limite);
      o.jours = dl === null ? null : dl - T;
      o.statut = ieq(d.fait, 'oui') ? 'fait' : (dl === null ? 'à faire' : (o.jours < 0 ? 'EN RETARD' : (o.jours <= jRenouv ? 'bientôt' : 'à faire')));
      if (!ieq(d.fait, 'oui') && dl !== null && dl - T <= horizon) ev({ date: dl, quoi: d.tache, statut: o.statut, sujet: 'Dossiers', page: 'dossiers', table: 'dossiers', rowId: d.id, ord: 32, bloc: 1 });
      return o;
    });

    // ---------- Parc automobile ----------
    const PIECES = [['assurance', 'Assurance'], ['visite_technique', 'Visite technique'], ['carte_grise', 'Carte grise'], ['stationnement', 'Stationnement'], ['carte_bleue', 'Carte bleue'], ['tracking', 'Tracking GSEC']];
    C.PIECES = PIECES;
    const pieceStatut = d => d === null ? 'à saisir' : (d - T < 0 ? 'EXPIRÉ' : (d - T <= jRenouv ? 'RENOUVELER' : (d - T <= jPrep ? 'préparer' : 'OK')));
    C.pieceStatut = v => pieceStatut(U.dn(v));
    C.vehicules = S.all('vehicules').map(v => {
      const o = { row: v, id: v.id, st: {} };
      if (U.isBlank(v.nom)) return o;
      for (const [k] of PIECES) o.st[k] = pieceStatut(U.dn(v[k]));
      let min = null, piece = null;
      for (const [k, lab] of PIECES) { const d = U.dn(v[k]); if (d !== null && (min === null || d < min)) { min = d; piece = lab; } }
      o.prochaine = min; o.piece = piece; o.jours = min === null ? null : min - T;
      if (min !== null && min - T <= horizon) ev({ date: min, quoi: piece + ' · ' + v.nom, statut: o.jours < 0 ? 'EXPIRÉ' : (o.jours <= jRenouv ? 'RENOUVELER' : 'préparer'), sujet: 'Parc automobile', page: 'parc', table: 'vehicules', rowId: v.id, ord: 57, bloc: 2 });
      for (const [k, lab] of PIECES) {
        const d = U.dn(v[k]);
        if (d === null || lab === piece) continue;
        if (d - T <= jRenouv) ev({ date: d, quoi: lab + ' · ' + v.nom, statut: d - T < 0 ? 'EXPIRÉ' : 'RENOUVELER', sujet: 'Parc automobile', page: 'parc', table: 'vehicules', rowId: v.id, ord: 108, bloc: 2 });
      }
      return o;
    });

    // ---------- Tâches récurrentes ----------
    const monday = T - U.weekdayMon(T) + 1;
    // Une tâche récurrente non faite entre dans les urgences N jours avant sa date limite (Paramètres > taches_avance)
    const jTache = P('taches_avance');
    const evTache = (x, o, d) => { if (o.statut !== 'fait' && d - T <= jTache) ev({ date: d, quoi: x.tache, statut: d < T ? 'EN RETARD' : (o.statut === 'À FAIRE' ? 'À FAIRE' : o.statut), sujet: 'Tâches et projets', page: 'taches', table: 'taches', rowId: x.id, ord: 69, bloc: 1 }); };
    C.taches = S.all('taches').map(x => {
      const o = { row: x, id: x.id };
      if (U.isBlank(x.tache)) return o;
      const f = U.dn(x.fait_le);
      const j = U.num(x.jour_limite);
      if (j !== null) {
        const ft = f === null ? null : U.ymd(f);
        const doneMonth = ft && ft.y === C.year && ft.m === C.month;
        o.statut = doneMonth ? 'fait' : (C.day > j ? 'EN RETARD' : (j - C.day <= jFact ? 'bientôt' : 'À FAIRE'));
        const d = doneMonth ? U.edate(U.make(C.year, C.month, j), 1) : U.make(C.year, C.month, j);
        o.echeance = d;
        if (o.statut !== 'fait' && d - T <= jTache) ev({ date: d, quoi: /heures sup|panier/i.test(x.tache) ? 'Mémo des primes de panier des chauffeurs' : x.tache, statut: o.statut, sujet: 'Tâches et projets', page: 'taches', table: 'taches', rowId: x.id, ord: 69, bloc: 1 });
        return o;
      }
      // Sans jour limite : la date limite est la fin de la période (dimanche, fin du mois, du trimestre…)
      const n = L.freqMonths(x.frequence);
      const kNow = n > 0 ? Math.floor((C.year * 12 + C.month - 1) / n) : 0;
      o.echeance = n === 0 ? monday + 6 : U.make(Math.floor(((kNow + 1) * n) / 12), ((kNow + 1) * n) % 12 + 1, 0);
      if (f === null) o.statut = 'À FAIRE';
      else if (n === 0) o.statut = f >= monday ? 'fait' : 'À FAIRE';
      else {
        const ft = U.ymd(f);
        o.statut = Math.floor((ft.y * 12 + ft.m - 1) / n) === kNow ? 'fait' : 'À FAIRE';
      }
      evTache(x, o, o.echeance);
      return o;
    });

    // ---------- Contrats ----------
    C.contrats = S.all('contrats').map(c => {
      const o = { row: c, id: c.id };
      if (U.isBlank(c.objet)) return o;
      const per = S.list('periodicites').find(r => r.valeur === c.periodicite);
      const m = per ? Number(per.nombre) : 0;
      const deb = U.dn(c.debut);
      if (deb !== null && m > 0) {
        o.fin = (ieq(c.reconduction, 'Tacite') && T >= deb) ? U.edate(deb, m * (Math.floor(U.monthsDiff(deb, T) / m) + 1)) : U.edate(deb, m);
        o.jours = o.fin - T;
      } else { o.fin = null; o.jours = null; }
      const pv = U.n0(c.preavis);
      o.statut = o.fin === null ? 'à saisir' : (ieq(c.reconduction, 'Sans suite') ? 'terminé' : (o.jours < 0 ? 'EXPIRÉ' : (o.jours <= pv ? 'RENOUVELER' : (o.jours <= pv + jContrat ? 'à suivre' : 'OK'))));
      if (o.fin !== null && o.statut !== 'terminé') {
        const d = o.fin - pv;
        if (d - T <= horizon) ev({ date: d, quoi: 'Contrat ' + c.objet + ' (' + (c.prestataire || '') + ') : décider', montant: U.isBlank(c.montant) ? null : c.montant, statut: o.statut, sujet: 'Contrats', page: 'contrats', table: 'contrats', rowId: c.id, ord: 70, bloc: 1 });
      }
      return o;
    });

    // ---------- ACF trimestrielle ----------
    (function () {
      const first = U.dn(S.param('acf_premiere', '2026-10-16'));
      const rappel = P('acf_rappel');
      const cells = new Map();
      for (const a of S.all('acf_demandes')) cells.set(a.annee + ':' + a.mois, a);
      const cell = (y, m) => { const c = cells.get(y + ':' + m); return c && !U.isBlank(c.valeur) ? c.valeur : ''; };
      const A = { first, rappel, cell };
      if (first === null) { A.statut = 'à saisir'; C.acf = A; return; }
      A.derniere = T < first ? null : U.edate(first, 3 * Math.floor(U.monthsDiff(first, T) / 3));
      A.prochaine = T < first ? first : U.edate(A.derniere, 3);
      A.jours = A.prochaine - T;
      const pn = U.ymd(A.prochaine);
      if (pn.y === C.year && cell(pn.y, pn.m) !== '') A.statut = 'fait';
      else if (A.derniere !== null && U.ymd(A.derniere).y === C.year) {
        const dn_ = U.ymd(A.derniere);
        A.statut = cell(dn_.y, dn_.m) === '' ? 'EN RETARD' : (A.jours <= rappel ? 'bientôt' : 'fait');
      } else A.statut = A.jours <= rappel ? 'bientôt' : 'à faire';
      C.acf = A;
      if (A.statut !== 'fait' && A.jours <= horizon) ev({ date: A.prochaine, quoi: 'Demander l’ACF à la comptabilité', statut: A.statut, sujet: 'Factures', page: 'acf', table: null, rowId: null, ord: 100, bloc: 1 });
    })();

    // ---------- Frais du PDG ----------
    (function () {
      const sens = new Map(S.list('types_pdg').map(r => [r.valeur, U.num(r.nombre)]));
      const RETOUR = 'Retour en caisse';
      const periodes = S.all('periodes_pdg').filter(p => !U.isBlank(p.nom)).sort(U.by(p => p.ordre === null ? 9999 : p.ordre));
      const stat = new Map(periodes.map(p => [p.nom, p.statut || '']));
      const enCours = periodes.find(p => p.statut === 'en cours');
      const cur = enCours ? enCours.nom : null;
      const rows = S.all('frais_pdg').slice().sort((a, b) => a.id - b.id); // ordre de saisie, comme les lignes du classeur
      // Ligne saisie sans période mais datée dans la période en cours : elle compte dans la période en cours
      const m0 = cur && /(\d{2})\/(\d{2})\/(\d{4})/.exec(cur);
      const curStart = m0 ? U.make(+m0[3], +m0[2], +m0[1]) : rows.filter(r => r.periode === cur).reduce((m, r) => { const d = U.dn(r.date); return d !== null && (m === null || d < m) ? d : m; }, null);
      const perOf = r => !U.isBlank(r.periode) ? r.periode : (cur && curStart !== null && U.dn(r.date) !== null && U.dn(r.date) >= curStart ? cur : r.periode);
      const cumDu = new Map(), cumPaye = new Map(), totPaye = new Map();
      for (const r of rows) {
        const m = U.num(r.montant);
        if (m === null || U.isBlank(r.type)) continue;
        const s = sens.has(r.type) ? sens.get(r.type) : 1;
        const pr = perOf(r);
        if (r.type === RETOUR && !U.isBlank(pr)) totPaye.set(pr, (totPaye.get(pr) || 0) - Math.abs(m));
        else if (s * m < 0 && !U.isBlank(pr)) totPaye.set(pr, (totPaye.get(pr) || 0) + Math.abs(m));
      }
      const E = rows.map(r => {
        const o = { row: r, id: r.id, per: perOf(r) };
        const m = U.num(r.montant);
        const s = sens.has(r.type) ? sens.get(r.type) : 1;
        o.du = (m !== null && !U.isBlank(r.type) && s * m > 0) ? Math.abs(m) : null;
        o.paye = (m !== null && !U.isBlank(r.type) && s * m < 0) ? Math.abs(m) : null;
        // Retour en caisse : l'argent revient à la caisse, il diminue l'avance (montant négatif dans « Payé ou avancé »)
        if (r.type === RETOUR && m !== null) { o.du = null; o.paye = -Math.abs(m); }
        const per = o.per;
        if (!U.isBlank(per) && (o.du !== null || o.paye !== null)) {
          cumDu.set(per, (cumDu.get(per) || 0) + (o.du || 0));
          cumPaye.set(per, (cumPaye.get(per) || 0) + (o.paye || 0));
          o.solde = cumDu.get(per) - cumPaye.get(per);
        }
        const d = U.dn(r.date);
        o.mois = d === null ? null : U.make(U.ymd(d).y, U.ymd(d).m, 1);
        if (U.isBlank(per)) o.reglement = '';
        else if (r.type === 'Ordre de mission' && m === null) o.reglement = 'à chiffrer';
        else if (o.du === null && o.paye === null) o.reglement = '';
        else if (r.type === RETOUR) o.reglement = 'retour en caisse';
        else if (o.paye !== null) o.reglement = 'paiement';
        else if (stat.get(per) === 'soldé') o.reglement = 'soldé';
        else if (stat.get(per) === 'reporté') o.reglement = 'reporté';
        else {
          const tp = totPaye.get(per) || 0, cd = cumDu.get(per) || 0;
          o.reglement = tp >= cd ? 'réglé' : (tp > cd - o.du ? 'partiel' : 'non réglé');
        }
        return o;
      });
      const inCur = E.filter(o => o.per === cur && cur !== null);
      const F = { rows: E, periodes, cur };
      F.premiere = inCur.reduce((m, o) => { const d = U.dn(o.row.date); return d !== null && (m === null || d < m) ? d : m; }, null);
      F.du = U.sum(inCur, o => o.du); F.paye = U.sum(inCur, o => o.paye);
      F.avances = U.sum(inCur.filter(o => o.row.type === 'Avance par caisse'), o => o.paye);
      F.retours = -U.sum(inCur.filter(o => o.row.type === RETOUR), o => o.paye);
      F.reglements = U.sum(inCur.filter(o => o.paye > 0 && o.row.type !== 'Avance par caisse'), o => o.paye);
      F.soldeSigne = (L.formuleOu || ((i, v, r) => r))('pdg_solde', { du: F.du, paye: F.paye }, F.du - F.paye); F.solde = Math.abs(F.soldeSigne);
      F.dernierPaiement = inCur.filter(o => o.paye > 0).reduce((m, o) => Math.max(m, U.dn(o.row.date) || 0), 0) || null;
      F.aChiffrer = inCur.filter(o => o.row.type === 'Ordre de mission' && U.num(o.row.montant) === null).length;
      F.omPeriode = inCur.filter(o => o.row.type === 'Ordre de mission').length;
      const m1 = U.make(C.year, C.month, 1);
      F.missionsMois = E.filter(o => o.row.type === 'Ordre de mission' && o.mois === m1).length;
      F.montantMissionsMois = U.sum(E.filter(o => o.row.type === 'Ordre de mission' && o.mois === m1), o => o.du);
      F.tablePeriodes = periodes.map(p => {
        const rs = E.filter(o => o.per === p.nom);
        const du = U.sum(rs, o => o.du), py = U.sum(rs, o => o.paye);
        return { row: p, id: p.id, du, paye: py, solde: du - py, nb: rs.length };
      });
      F.soldeOuvertes = U.sum(F.tablePeriodes.filter(x => x.row.statut !== 'soldé' && x.row.statut !== 'reporté'), x => x.solde);
      F.depart = U.sum(inCur.filter(o => o.row.type === 'Solde reporté'), o => U.num(o.row.montant));
      F.nouveaux = F.du - F.depart;
      F.nonRegles = inCur.filter(o => o.reglement === 'non réglé' || o.reglement === 'partiel').length;
      F.omNonRegles = inCur.filter(o => o.row.type === 'Ordre de mission' && (o.reglement === 'non réglé' || o.reglement === 'partiel')).length;
      F.plusAncienne = F.nonRegles === 0 ? null : inCur.filter(o => (o.reglement === 'non réglé' || o.reglement === 'partiel') && U.dn(o.row.date) !== null).reduce((m, o) => Math.min(m, U.dn(o.row.date)), Infinity);
      if (F.plusAncienne === Infinity) F.plusAncienne = null;
      F.attente = F.plusAncienne === null ? null : T - F.plusAncienne;
      F.relance = F.plusAncienne === null ? null : F.plusAncienne + P('relance_pdg');
      // 12 derniers mois
      F.douze = [];
      for (let i = 11; i >= 0; i--) {
        const mm = U.edate(m1, -i);
        F.douze.push({ mois: mm, du: U.sum(E.filter(o => o.mois === mm), o => o.du), paye: U.sum(E.filter(o => o.mois === mm), o => o.paye) });
      }
      const yr0 = U.make(C.year, 1, 1), yr1 = U.make(C.year, 12, 1);
      F.parType = S.list('types_pdg').map(t => {
        const rs = E.filter(o => o.row.type === t.valeur);
        return {
          type: t.valeur,
          periode: U.sum(rs.filter(o => o.per === cur && cur !== null), o => o.row.montant),
          annee: U.sum(rs.filter(o => o.mois !== null && o.mois >= yr0 && o.mois <= yr1), o => o.row.montant),
          total: U.sum(rs, o => o.row.montant),
          nb: rs.length
        };
      });
      F.nbAvecType = E.filter(o => !U.isBlank(o.row.type)).length;
      F.soldeAnnee = U.sum(E.filter(o => o.mois !== null && o.mois >= yr0 && o.mois <= yr1), o => o.du) - U.sum(E.filter(o => o.mois !== null && o.mois >= yr0 && o.mois <= yr1), o => o.paye);
      F.soldeTotal = U.sum(E, o => o.du) - U.sum(E, o => o.paye);
      // Tableau mois par mois (Excel N86:R97) : missions, autres dépenses, payé, net
      F.douzeDetail = F.douze.map(x => {
        const om = U.sum(E.filter(o => o.mois === x.mois && o.row.type === 'Ordre de mission'), o => o.du);
        return { mois: x.mois, missions: om, autres: x.du - om, paye: x.paye, net: x.du - x.paye };
      });
      C.pdg = F;
      if (F.soldeSigne > 0 && F.relance !== null) {
        ev({ date: F.relance, quoi: 'Compte PDG (Missions) : ' + U.fmtNum(F.soldeSigne) + ' FCFA dus au PDG (' + F.nonRegles + ' ligne(s) non réglée(s)) : relancer', montant: F.soldeSigne, statut: F.relance < T ? 'EN RETARD' : 'à faire', sujet: 'Frais du PDG', page: 'pdg', table: null, rowId: null, ord: 212, bloc: null });
      }
    })();

    // ---------- Versements bancaires du PDG ----------
    (function () {
      const engs = S.all('engagements_bancaires').filter(e => !U.isBlank(e.banque) || !U.isBlank(e.objet)).sort(U.by(e => e.ordre === null ? 9999 : e.ordre));
      const key = (b, o) => U.norm(b) + '|' + U.norm(o);
      const engByKey = new Map(engs.map(e => [key(e.banque, e.objet), e]));
      const limitFor = (e, y, m) => {
        const j = e ? U.num(e.jour_limite) : null;
        return U.make(y, m, j === null ? U.lastDay(y, m) : Math.min(j, U.lastDay(y, m)));
      };
      const rows = S.all('versements').slice().sort((a, b) => a.id - b.id); // ordre de saisie, comme les lignes du classeur
      const E = rows.map(r => {
        const o = { row: r, id: r.id };
        const mc = U.dn(r.mois_concerne), d = U.dn(r.date);
        const base = mc !== null ? mc : d;
        o.moisRetenu = base === null ? null : U.make(U.ymd(base).y, U.ymd(base).m, 1);
        const e = engByKey.get(key(r.banque, r.objet));
        const jl = e ? U.n0(e.jour_limite) : 0;
        if (o.moisRetenu !== null && d !== null && jl !== 0) {
          const mt = U.ymd(o.moisRetenu);
          o.limite = U.make(mt.y, mt.m, jl); // DATE(année, mois, jour) comme Excel
          o.aTemps = d <= o.limite ? 'à temps' : 'en retard';
        } else o.aTemps = '';
        return o;
      });
      const m1 = U.make(C.year, C.month, 1);
      const V = { rows: E };
      V.engagements = engs.map(e => {
        const o = { row: e, id: e.id };
        const mine = E.filter(x => key(x.row.banque, x.row.objet) === key(e.banque, e.objet));
        o.verseMois = U.sum(mine.filter(x => x.moisRetenu === m1), x => x.row.montant);
        o.nbMois = mine.filter(x => x.moisRetenu === m1).length;
        o.verseAnnee = U.sum(mine.filter(x => x.moisRetenu !== null && U.ymd(x.moisRetenu).y === C.year), x => x.row.montant);
        o.dernier = mine.reduce((m, x) => Math.max(m, U.dn(x.row.date) || 0), 0) || null;
        const prevu = U.num(e.montant_prevu);
        const q = o.verseMois, jl = U.num(e.jour_limite);
        const fait = q > 0 && (prevu === null || q >= U.n0(prevu));
        const lim = limitFor(e, C.year, C.month);
        o.limiteMois = lim;
        if (fait) o.statut = 'fait';
        else if (q > 0) o.statut = 'partiel';
        else if (jl === null) o.statut = U.lastDay(C.year, C.month) - C.day <= jFact ? 'bientôt' : 'À FAIRE';
        else o.statut = C.day > jl ? 'EN RETARD' : (jl - C.day <= jFact ? 'bientôt' : 'À FAIRE');
        o.prochaine = fait ? limitFor(e, U.ymd(U.edate(m1, 1)).y, U.ymd(U.edate(m1, 1)).m) : lim;
        o.retards12 = 0;
        for (let i = 1; i <= 12; i++) {
          const mm = U.edate(m1, -i), mt = U.ymd(mm);
          const sumM = mine.filter(x => x.moisRetenu === mm);
          if (sumM.length && sumM.some(x => x.aTemps === 'en retard')) o.retards12++;
        }
        if (!fait && !U.isBlank(e.banque) && lim - T <= horizon) ev({ date: lim, quoi: 'Versement ' + (e.banque || '') + ' · ' + (e.objet || ''), montant: U.n0(prevu) === 0 ? null : U.n0(prevu) - q, statut: o.statut, sujet: 'Versements PDG', page: 'versements', table: 'engagements_bancaires', rowId: e.id, ord: 213, bloc: null });
        return o;
      });
      V.totalMois = U.sum(E.filter(x => x.moisRetenu === m1), x => x.row.montant);
      V.totalAnnee = U.sum(E.filter(x => x.moisRetenu !== null && U.ymd(x.moisRetenu).y === C.year), x => x.row.montant);
      V.parBanqueMois = {};
      for (const x of E.filter(x => x.moisRetenu === m1)) V.parBanqueMois[x.row.banque || '?'] = (V.parBanqueMois[x.row.banque || '?'] || 0) + U.n0(x.row.montant);
      V.parBanqueAnnee = {};
      for (const x of E.filter(x => x.moisRetenu !== null && U.ymd(x.moisRetenu).y === C.year)) V.parBanqueAnnee[x.row.banque || '?'] = (V.parBanqueAnnee[x.row.banque || '?'] || 0) + U.n0(x.row.montant);
      V.enRetard = V.engagements.filter(e => e.statut === 'EN RETARD').length;
      V.aFaire = V.engagements.filter(e => e.statut !== 'fait').length;
      V.retardsJournal = E.filter(x => x.aTemps === 'en retard').length;
      V.faits = V.engagements.filter(e => e.statut === 'fait').length;
      V.prochaine = V.engagements.filter(e => e.statut !== 'fait').reduce((m, e) => m === null || e.limiteMois < m ? e.limiteMois : m, null);
      // Tableau croisé de l’année (Excel M26:S37)
      V.annee = [];
      for (let m = 1; m <= 12; m++) {
        const mm = U.make(C.year, m, 1), rs = E.filter(x => x.moisRetenu === mm);
        const tot = U.sum(rs, x => x.row.montant), bi = U.sum(rs.filter(x => ieq(x.row.banque, 'BICEC')), x => x.row.montant), eco = U.sum(rs.filter(x => ieq(x.row.banque, 'ECOBANK')), x => x.row.montant);
        const om = U.sum(rs.filter(x => /orange|^om$/i.test(String(x.row.banque || '').trim())), x => x.row.montant), momo = U.sum(rs.filter(x => /momo|mtn/i.test(String(x.row.banque || ''))), x => x.row.montant);
        V.annee.push({ mois: mm, bicec: bi, ecobank: eco, om, momo, autres: tot - bi - eco - om - momo, total: tot, nb: rs.length, retard: rs.filter(x => x.aTemps === 'en retard').length });
      }
      V.douze = [];
      for (let i = 11; i >= 0; i--) {
        const mm = U.edate(m1, -i);
        const o = { mois: mm, total: 0, parBanque: {} };
        for (const x of E.filter(x => x.moisRetenu === mm)) { o.total += U.n0(x.row.montant); o.parBanque[x.row.banque || '?'] = (o.parBanque[x.row.banque || '?'] || 0) + U.n0(x.row.montant); }
        V.douze.push(o);
      }
      C.versements = V;
    })();

    // ---------- Stock ----------
    (function () {
      const mv = S.all('stock_mouvements').slice().sort((a, b) => a.id - b.id); // ordre de saisie, comme les lignes du classeur
      const ent = new Map(), sor = new Map();
      for (const m of mv) {
        const q = U.n0(m.quantite);
        if (ieq(m.sens, 'Entrée')) ent.set(m.article, (ent.get(m.article) || 0) + q);
        if (ieq(m.sens, 'Sortie')) sor.set(m.article, (sor.get(m.article) || 0) + q);
      }
      const arts = S.all('stock_articles').map(a => {
        const o = { row: a, id: a.id };
        if (U.isBlank(a.designation)) return o;
        o.entrees = ent.get(a.designation) || 0; o.sorties = sor.get(a.designation) || 0;
        o.actuel = (L.formuleOu || ((i, v, r) => r))('stock_actuel', { initial: U.n0(a.stock_initial), entrees: o.entrees, sorties: o.sorties }, U.n0(a.stock_initial) + o.entrees - o.sorties);
        const seuil = U.num(a.seuil);
        o.statut = ieq(a.etat, 'Mauvais état') ? 'DÉFAILLANT' : (ieq(a.etat, 'À réparer') ? 'À RÉPARER' : ((ieq(a.categorie, 'Équipements') || seuil === null) ? 'OK' : (o.actuel <= 0 ? 'RUPTURE' : (o.actuel <= seuil / 2 ? 'CRITIQUE' : (o.actuel <= seuil ? 'BAS' : 'OK')))));
        o.qte = (o.statut === 'OK' || o.statut === 'À RÉPARER') ? null : (o.statut === 'DÉFAILLANT' ? 1 : (o.statut === 'BAS' ? (L.formuleOu || ((i, v, r) => r))('stock_qte_bas', { seuil, actuel: o.actuel }, Math.max(1, 2 * seuil - o.actuel)) : (L.formuleOu || ((i, v, r) => r))('stock_qte_critique', { seuil, actuel: o.actuel }, 3 * seuil - o.actuel)));
        o.montant = o.qte !== null && U.num(a.prix) !== null ? (L.formuleOu || ((i, v, r) => r))('stock_montant_achat', { qte: o.qte, prix: U.num(a.prix) }, o.qte * U.num(a.prix)) : null;
        o.priorite = ['RUPTURE', 'CRITIQUE', 'DÉFAILLANT'].includes(o.statut) ? 'URGENT' : (['BAS', 'À RÉPARER'].includes(o.statut) ? 'MOYEN' : 'normal');
        return o;
      });
      const run = new Map();
      const initBy = new Map(S.all('stock_articles').map(a => [a.designation, U.n0(a.stock_initial)]));
      const mvs = mv.map(m => {
        const o = { row: m, id: m.id };
        if (U.isBlank(m.article) || U.num(m.quantite) === null) return o;
        const prev = run.has(m.article) ? run.get(m.article) : (initBy.get(m.article) || 0);
        const next = prev + (ieq(m.sens, 'Entrée') ? U.n0(m.quantite) : 0) - (ieq(m.sens, 'Sortie') ? U.n0(m.quantite) : 0);
        run.set(m.article, next);
        o.apres = next;
        return o;
      });
      const A = arts.filter(o => o.statut);
      C.stock = {
        articles: arts, mouvements: mvs,
        urgent: A.filter(o => o.priorite === 'URGENT').length,
        bas: A.filter(o => o.statut === 'BAS').length,
        critique: A.filter(o => o.statut === 'CRITIQUE').length,
        rupture: A.filter(o => o.statut === 'RUPTURE').length,
        defaillant: A.filter(o => o.statut === 'DÉFAILLANT').length,
        budget: U.sum(A, o => o.montant), nb: A.length, ok: A.filter(o => o.statut === 'OK').length
      };
    })();

    // ---------- Priorité absolue ----------
    C.priorites = S.all('priorites').map(p => {
      const o = { row: p, id: p.id };
      if (U.isBlank(p.tache)) return o;
      const dl = U.dn(p.delai);
      o.jours = (U.isBlank(p.fait_le) && dl !== null) ? dl - T : null;
      o.statut = !U.isBlank(p.fait_le) ? 'fait' : (dl !== null && dl < T ? 'EN RETARD' : 'À FAIRE');
      if (U.isBlank(p.fait_le)) {
        const d = dl === null ? T : dl;
        ev({ date: d, quoi: 'PRIORITÉ · ' + p.tache, statut: d < T ? 'EN RETARD' : 'PRIORITÉ', sujet: 'Priorité absolue', page: 'priorite', table: 'priorites', rowId: p.id, priorite: true, ord: 180, bloc: 3 });
      }
      return o;
    });

    // ---------- Compteurs du jour (comme les lignes 101 à 107 et 210-211 du calcul) ----------
    const nbTachesRetard = C.taches.filter(o => o.statut === 'À FAIRE' && U.num(o.row.jour_limite) === null).length;
    const agg = (n, quoi, statut, sujet, page, ord, bloc) => { if (n > 0) ev({ date: T, quoi, statut, sujet, page, table: null, rowId: null, ord, bloc }); };
    // (Les tâches sans jour limite ont maintenant chacune leur ligne, N jours avant la fin de leur période.)
    const nbBloq = C.projets.filter(o => o.situation === 'BLOQUÉ').length;
    agg(nbBloq, nbBloq + ' projet(s) bloqué(s) : lever le point bloquant', 'BLOQUÉ', 'Tâches et projets', 'projets', 102, 3);
    const nbMaj = C.projets.filter(o => o.maj === 'À METTRE À JOUR').length;
    agg(nbMaj, nbMaj + ' projet(s) à mettre à jour (point du jeudi)', 'À FAIRE', 'Tâches et projets', 'projets', 103, 3);
    const nbVerif = C.bc.filter(o => o.situation === 'À VÉRIFIER').length;
    agg(nbVerif, nbVerif + ' projet(s) avec un N° de BC à vérifier', 'À VÉRIFIER', 'Tâches et projets', 'bc', 104, 3);
    agg(C.stock.urgent, C.stock.urgent + ' article(s) de stock à racheter en urgence', 'urgent', 'Stock', 'stock', 105, 4);
    agg(C.pdg.aChiffrer, C.pdg.aChiffrer + ' ordre(s) de mission du PDG sans montant', 'À FAIRE', 'Compte PDG (Missions)', 'pdg', 106, 4);
    const nbSansBc = C.projets.filter(o => o.bcManquants).length;
    agg(nbSansBc, nbSansBc + ' projet(s) commencé(s) sans BC : demander le BC', 'À FAIRE', 'Tâches et projets', 'projets', 210, 3);
    const nbAFact = C.projets.filter(o => o.aFacturer).length;
    agg(nbAFact, nbAFact + ' projet(s) non facturé(s) : volet obtenu à facturer', 'à facturer', 'Tâches et projets', 'projets', 211, 3);
    C.counts = { nbTachesRetard, nbBloq, nbMaj, nbVerif, nbSansBc, nbAFact };

    // ---------- Indicateurs ----------
    const suivi = new Map(S.all('indicateurs_suivi').map(r => [r.code, r]));
    const ratio = (bad, total) => total === 0 ? 1 : Math.max(0, 1 - bad / total);
    const fact = C.factures.filter(o => o.statut);
    const pieces = C.vehicules.filter(o => o.row.nom).flatMap(o => ['assurance', 'visite_technique', 'carte_grise'].map(k => o.st[k]));
    const reel = {
      factures: ratio(fact.filter(o => o.statut === 'EN RETARD').length, fact.length),
      vehicules: ratio(pieces.filter(s => s === 'EXPIRÉ').length, pieces.length),
      projets: ratio(nbMaj, C.projets.filter(o => o.row.nom && !o.fini).length),
      taches: ratio(C.taches.filter(o => o.statut === 'À FAIRE').length, C.taches.filter(o => o.statut).length),
      dossiers: ratio(C.dossiers.filter(o => o.statut === 'EN RETARD').length, C.dossiers.filter(o => o.statut).length),
      contrats: ratio(C.contrats.filter(o => o.statut === 'EXPIRÉ').length, C.contrats.filter(o => o.statut).length),
      stock: C.stock.nb === 0 ? 1 : C.stock.ok / C.stock.nb,
      missions: ratio(C.pdg.aChiffrer, C.pdg.omPeriode),
      acf: C.acf.statut === 'EN RETARD' ? 0 : 1
    };
    C.indicateurs = L.INDICATEURS.map(d => {
      const s = suivi.get(d.code) || {};
      const cible = U.num(s.cible) !== null ? U.num(s.cible) : d.cible;
      const r = reel[d.code];
      const ecart = r - cible;
      const etat = ecart >= -1e-9 ? 'atteint' : (ecart < -0.15 ? 'action urgente' : 'à améliorer');
      return Object.assign({}, d, { suivi: s, reel: r, cible, ecart, etat, commentaire: etat === 'atteint' ? 'Objectif atteint' : (etat === 'action urgente' ? 'Actions correctives urgentes' : 'Actions à mettre en œuvre pour atteindre la cible') });
    });
    C.perf = U.avg(C.indicateurs.map(i => i.reel));
    C.ciblePerf = P('cible_perf');
    C.perfEtat = C.perf >= C.ciblePerf ? 'Bonne' : 'À améliorer';
    C.sousCible = C.indicateurs.filter(i => i.etat !== 'atteint').length;
    const nbUrgInd = C.indicateurs.filter(i => i.etat === 'action urgente').length;
    agg(nbUrgInd, nbUrgInd + ' indicateur(s) en action urgente', 'urgent', 'Indicateurs', 'indicateurs', 107, 4);
    const hist = S.all('historique_indicateurs');
    C.histVal = (code, y, m) => { const h = hist.find(x => x.code === code && x.annee === y && x.mois === m); return h ? U.num(h.valeur) : null; };
    C.prevMonthVal = code => C.month === 1 ? undefined : C.histVal(code, C.year, C.month - 1);
    C.perfPrec = C.prevMonthVal('performance');

    // Pages ajoutées (v1.7) : documents du PDG, prestataires, personnel
    if (L.extraCompute) L.extraCompute(C, ev, T, { jRenouv, jPrep, horizon, jUrg });
    // ---------- Liste finale des urgences ----------
    const jPrio = L.formuleNombre ? L.formuleNombre('priorite_jours', 5) : 5;
    for (const e of events) {
      e.jours = e.date - T;
      // Échéance dans moins de N jours (ou dépassée) : priorité absolue automatique
      if (!e.priorite && jPrio > 0 && e.jours < jPrio && e.ord !== 320) { e.priorite = true; e.prioAuto = true; }
      e.urgent = e.priorite || (e.ord === 212 || e.ord === 213 ? e.statut === 'EN RETARD' : LATE.has(e.statut)) || e.jours <= jUrg;
      e.groupe = e.priorite ? 'prio' : (e.jours < 0 ? 'retard' : (e.jours === 0 ? 'aujourdhui' : (e.jours <= jUrg ? 'semaine' : 'plustard')));
    }
    events.sort((a, b) => (b.priorite ? 1 : 0) - (a.priorite ? 1 : 0) || a.date - b.date || a.ord - b.ord || a.seq - b.seq);
    C.events = events;
    C.nbUrgences = events.filter(e => e.urgent).length;
    C.nbPriorites = events.filter(e => e.priorite).length;
    const subj = {};
    for (const e of events.filter(e => e.urgent)) subj[e.sujet] = (subj[e.sujet] || 0) + 1;
    C.parSujet = subj;
    // Accueil, « Urgences par sujet » : les 4 groupes de la feuille Calculs (AM6:AN9)
    const nb = b => events.filter(e => e.urgent && e.bloc === b).length;
    C.parGroupe = [['Factures, dossiers, contrats, ACF', nb(1)], ['Parc automobile', nb(2)], ['Tâches, projets et BC', nb(3)], ['Stock, frais du PDG, indicateurs', nb(4)]];
    return C;
  };

  L.delaiTexte = function (e, T) {
    const j = e.date - T;
    return j < 0 ? (-j) + ' j de retard' : (j === 0 ? 'aujourd’hui' : 'dans ' + j + ' j');
  };
  G.L = L;
})(window);
