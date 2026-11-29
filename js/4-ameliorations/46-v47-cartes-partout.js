// Version 1 (suite) : toutes les cartes chiffrées ouvrent les éléments qu’elles comptent.
// 1. Règles propres pour Prestataires (BC, factures, bordereaux, en attente).
// 2. Pour les autres cartes sans règle : le logiciel cherche dans les tableaux de la page
//    les lignes dont le statut correspond au titre de la carte, et filtre le tableau.
(function (G) {
  const P = G.Pages, UI = G.UI, U = G.U, App = G.App;
  P.gridCfgs = {};
  const g0 = UI.grid;
  UI.grid = function (container, cfg) { if (cfg && cfg.id) P.gridCfgs[cfg.id] = cfg; return g0.apply(this, arguments); };

  const an = () => String((App.C && App.C.year) || U.iso(U.todayReal()).slice(0, 4));
  const type = (o, re) => re.test((o.row && o.row.type) || '');
  const R2 = {
    prestataires: [
      { re: /^prestataires$/i, tab: () => P.prestTab = 'liste' },
      { re: /^bc envoy/i, tab: () => P.prestTab = 'docs', grid: 'pdocs', titre: () => 'BC envoyés en ' + an(), pred: o => type(o, /commande/i) && String(o.row.date_doc || '').startsWith(an()) },
      { re: /^factures re/i, tab: () => P.prestTab = 'docs', grid: 'pdocs', titre: () => 'Factures reçues en ' + an(), pred: o => type(o, /facture/i) && String(o.row.date_doc || '').startsWith(an()) },
      { re: /^bordereaux/i, tab: () => P.prestTab = 'docs', grid: 'pdocs', titre: () => 'Bordereaux de livraison', pred: o => type(o, /bordereau/i) },
      { re: /^en attente/i, tab: () => P.prestTab = 'docs', grid: 'pdocs', titre: () => 'Documents en attente', pred: o => o.etat !== 'OK' }
    ],
    urgences: [
      { re: /^en retard/i, run: () => P.urgF = 'retard' }, { re: /^aujourd/i, run: () => P.urgF = 'aujourdhui' },
      { re: /^sous \d+ jours/i, run: () => P.urgF = 'semaine' }, { re: /^plus tard/i, run: () => P.urgF = 'plustard' }
    ],
    agenda: [
      { re: /^aujourd/i, grid: 'agenda', titre: () => 'Rendez-vous d’aujourd’hui', pred: o => !['Annulé', 'Reporté'].includes(o.row.statut) && U.dn(o.row.date) === App.C.today },
      { re: /^demain/i, grid: 'agenda', titre: () => 'Rendez-vous de demain', pred: o => !['Annulé', 'Reporté'].includes(o.row.statut) && U.dn(o.row.date) === App.C.today + 1 },
      { re: /^cette semaine/i, grid: 'agenda', titre: () => 'Rendez-vous de la semaine', pred: o => { const T = App.C.today, d = U.dn(o.row.date), l = T - (U.weekdayMon(T) - 1); return !['Annulé', 'Reporté'].includes(o.row.statut) && d !== null && d >= l && d < l + 7; } },
      { re: /^à confirmer/i, grid: 'agenda', titre: () => 'Rendez-vous à confirmer', pred: o => o.row.statut === 'Prévu' && U.dn(o.row.date) >= App.C.today }
    ],
    docs_pdg: [
      { re: /^à jour/i, grid: 'docs_pdg', titre: () => 'Documents à jour', pred: o => o.statut === 'OK' || o.statut === 'sans expiration' },
      { re: /^à préparer/i, grid: 'docs_pdg', titre: () => 'Documents à préparer', pred: o => o.statut === 'préparer' },
      { re: /^à renouveler/i, grid: 'docs_pdg', titre: () => 'Documents à renouveler', pred: o => o.statut === 'RENOUVELER' },
      { re: /^expir/i, grid: 'docs_pdg', titre: () => 'Documents expirés', pred: o => o.statut === 'EXPIRÉ' },
      { re: /^date manquante/i, grid: 'docs_pdg', titre: () => 'Date d’expiration à saisir', pred: o => o.statut === 'à saisir' }
    ],
    achats: [
      { re: /^besoins à traiter/i, tab: () => P.achTab = 'besoins', grid: 'achats_besoins', titre: () => 'Besoins à valider ou à commander', pred: o => !o.row.statut || /exprim|valid/i.test(o.row.statut) },
      { re: /^bc en cours/i, tab: () => P.achTab = 'circuit', grid: 'achats_circuit', titre: () => 'BC en cours', pred: o => o.etape && o.etape[2] < 6 },
      { re: /^livraisons en retard/i, tab: () => P.achTab = 'circuit', grid: 'achats_circuit', titre: () => 'Livraisons en retard', pred: o => { const r = o.row; if (r.circuit_livre && r.circuit_livraison !== 'Partielle') return false; const p = P.achatsPrevue ? P.achatsPrevue(r) : null; return (r.circuit_envoye || r.circuit_prevue) && p !== null && p < App.C.today; } },
      { re: /^factures à transmettre/i, tab: () => P.achTab = 'circuit', grid: 'achats_circuit', titre: () => 'Factures à transmettre', pred: o => o.row.circuit_facture_recue && !o.row.circuit_facture_transmise },
      { re: /^fournisseurs à évaluer/i, tab: () => P.achTab = 'fournisseurs' }
    ],
    courrier: [
      { re: /^courrier à traiter/i, tab: () => P.courTab = 'Arrivée', grid: 'courrier-a', titre: () => 'Arrivées sans réponse', pred: o => !['Répondu', 'Classé'].includes(o.row.statut) },
      { re: /^réponses en retard/i, tab: () => P.courTab = 'Arrivée', grid: 'courrier-a', titre: () => 'Réponses en retard', pred: o => o.etat === 'EN RETARD' },
      { re: /^arrivées ce mois/i, tab: () => P.courTab = 'Arrivée', grid: 'courrier-a', titre: () => 'Arrivées ce mois', pred: o => String(o.row.date || '').startsWith(U.iso(U.todayReal()).slice(0, 7)) },
      { re: /^départs ce mois/i, tab: () => P.courTab = 'Départ', grid: 'courrier-d', titre: () => 'Départs ce mois', pred: o => String(o.row.date || '').startsWith(U.iso(U.todayReal()).slice(0, 7)) }
    ],
    factures: [
      { re: /^payées ce mois/i, grid: 'factures', titre: () => 'Payées ce mois', pred: o => o.statut === 'payé' },
      { re: /^en retard/i, grid: 'factures', titre: () => 'Factures en retard', pred: o => o.statut === 'EN RETARD' }
    ],
    notes_service: [
      { re: /^notes \d{4}/i, grid: 'notes_service', titre: () => 'Notes de l’année', pred: o => String(o.row.date || '').startsWith(an()) },
      { re: /^ce mois/i, grid: 'notes_service', titre: () => 'Notes du mois', pred: o => String(o.row.date || '').startsWith(U.iso(U.todayReal()).slice(0, 7)) },
      { re: /^en signature/i, grid: 'notes_service', titre: () => 'Notes en signature', pred: o => o.row.statut === 'En signature' },
      { re: /^diffusées/i, grid: 'notes_service', titre: () => 'Notes diffusées', pred: o => o.row.statut === 'Diffusée' }
    ],
    projets: [
      { re: /^projets suivis/i, tab: () => P.projTab = 'jeudi', grid: 'projets', titre: () => 'Projets suivis (hors terminés, arrêtés et en veille)', pred: o => !o.fini },
      { re: /^à mettre à jour/i, tab: () => P.projTab = 'jeudi', grid: 'projets', titre: () => 'Projets à mettre à jour', pred: o => o.maj === 'À METTRE À JOUR' },
      { re: /^bloqu/i, tab: () => P.projTab = 'jeudi', grid: 'projets', titre: () => 'Projets bloqués', pred: o => o.situation === 'BLOQUÉ' },
      { re: /^sans bc/i, tab: () => P.projTab = 'jeudi', grid: 'projets', titre: () => 'Projets sans BC', pred: o => !!o.bcManquants },
      { re: /^obtenus à facturer/i, tab: () => P.projTab = 'jeudi', grid: 'projets', titre: () => 'Obtenus à facturer', pred: o => !!o.aFacturer },
      { re: /^avancement moyen/i, tab: () => P.projTab = 'jeudi' },
      { re: /^terminés/i, tab: () => { P.projTab = 'jeudi'; P.voirFinis = true; }, grid: 'projets', titre: () => 'Projets terminés', pred: o => o.situation === 'Terminé' },
      { re: /^arrêtés/i, tab: () => { P.projTab = 'jeudi'; P.voirFinis = true; }, grid: 'projets', titre: () => 'Projets arrêtés', pred: o => o.situation === 'Arrêté' }
    ]
  };
  const allerAuTableau = () => setTimeout(() => { const t = document.querySelector('#main .pi-filtre') || document.querySelector('#main .grid-wrap'); if (t) { t.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 80);
  const lab = k => ((k.querySelector('.kpi-l') || {}).textContent || '').trim();
  const nb = k => { const v = (k.querySelector('.kpi-v') || {}).textContent || ''; const n = parseInt(v.replace(/[^\d-]/g, ''), 10); return isFinite(n) ? n : null; };

  // Valeurs de statut d’une ligne, pour la recherche automatique
  const valeurs = (o, cfg) => { const v = [o.statut, o.etat, o.situation, o.alerte]; if (o.row) v.push(o.row.statut, o.row.etat, o.row.situation); try { if (cfg.statusKey) v.push(cfg.statusKey(o)); } catch (e) { } return v.filter(x => typeof x === 'string' && x.trim().length >= 2).map(x => U.norm(x)); };
  const VIDE = /^(les|des|du|de|la|le|a|à|en|sous|et|ou|au|aux)$/;
  const mots = s => U.norm(s).replace(/\(.*?\)/g, ' ').split(/[^a-z0-9àâçéèêëîïôûùüÿœ]+/i).filter(w => w && !VIDE.test(w));
  function filtreAuto(k) {
    const L1 = lab(k); if (!L1) return null;
    const ml = mots(L1); if (!ml.length) return null;
    const cible = nb(k);
    const essais = [];
    document.querySelectorAll('#main .grid-wrap[data-grid]').forEach(w => {
      const id = w.dataset.grid, cfg = P.gridCfgs[id]; if (!cfg || typeof cfg.rows !== 'function') return;
      let rows; try { rows = cfg.rows(); } catch (e) { return; }
      if (!rows || !rows.length) return;
      const pred = o => valeurs(o, cfg).some(v => { const mv = mots(v); return mv.length && mv.every(x => ml.some(y => y === x || (x.length > 4 && y.startsWith(x.slice(0, 5))))); });
      const n = rows.filter(o => { try { return pred(o); } catch (e) { return false; } }).length;
      if (n > 0 && n < rows.length) essais.push({ id, pred, n });
    });
    if (!essais.length) return null;
    return essais.find(e => e.n === cible) || essais[0];
  }

  const b0 = P.brancherCartes;
  P.brancherCartes = function () {
    const main = document.getElementById('main'); if (!main) return b0 && b0.apply(this, arguments);
    const regles = R2[App.page] || [];
    main.querySelectorAll('.kpis .kpi').forEach(k => {
      if (k.dataset.go || k.onclick || k.dataset.carte) return;
      const r = regles.find(x => x.re.test(lab(k))); if (!r) return;
      k.dataset.carte = '1'; k.classList.add('link', 'pi-k'); k.title = 'Voir et modifier ces éléments';
      const titre = r.titre ? r.titre() : '';
      if (r.grid && P.gridFiltre[r.grid] && P.gridFiltre[r.grid].titre === titre) k.classList.add('pi-on');
      if (r.run) { const cle = String(r.run).match(/'(\w+)'/); if (cle && P.urgF === cle[1]) k.classList.add('pi-on'); }
      k.onclick = () => { if (r.run) { P.urgF = null; r.run(); App.render(); allerAuTableau(); return; } P.gridFiltre = {}; if (r.tab) r.tab(); if (r.grid) P.gridFiltre[r.grid] = { titre, pred: r.pred }; App.render(); allerAuTableau(); };
    });
    const out = b0 ? b0.apply(this, arguments) : undefined;
    // Cartes restées sans règle : filtre automatique d’après le statut
    main.querySelectorAll('.kpis .kpi.pi-k').forEach(k => {
      if (k.title !== 'Voir les éléments dans le tableau') return;
      const f = filtreAuto(k); if (!f) return;
      const titre = lab(k);
      k.title = 'Voir et modifier ces éléments';
      if (P.gridFiltre[f.id] && P.gridFiltre[f.id].titre === titre) k.classList.add('pi-on');
      k.onclick = () => { P.gridFiltre = {}; P.gridFiltre[f.id] = { titre, pred: f.pred }; App.render(); allerAuTableau(); };
    });
    return out;
  };
})(window);
