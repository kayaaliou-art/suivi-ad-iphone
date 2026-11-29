// Pages : parc automobile, stock, contrats, dossiers, tâches, indicateurs, contacts, paramètres, données, aide.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  const esc = U.esc;
  const pct = v => v === null || v === undefined ? '' : Math.round(v * 100) + ' %';
  const todayIso = () => U.iso(U.todayReal());

  // =============== PARC AUTOMOBILE ===============
  CFG.parc = C => {
    const dateCol = (k, label) => ({ key: k, label, type: 'date', tone: o => o.st && o.st[k] ? ({ 'EXPIRÉ': 'red', 'RENOUVELER': 'red', 'préparer': 'orange', 'OK': 'green' }[o.st[k]] || '') : '' });
    const stCol = k => ({ key: 'st_' + k, label: 'Statut', calc: true, status: true, get: o => o.st ? o.st[k] : '' });
    return {
      id: 'parc', table: 'vehicules', title: 'Pièces des véhicules', rows: () => C.vehicules,
      newRow: () => ({ ordre: S.all('vehicules').length + 1 }),
      columns: [
        { key: 'nom', label: 'Véhicule', width: 170, cellCls: 'strong' },
        { key: 'immatriculation', label: 'Immatriculation', width: 150 },
        dateCol('assurance', 'Assurance'), stCol('assurance'),
        dateCol('visite_technique', 'Visite technique'), stCol('visite_technique'),
        dateCol('carte_grise', 'Carte grise'), stCol('carte_grise'),
        dateCol('stationnement', 'Stationnement'), dateCol('carte_bleue', 'Carte bleue'), dateCol('tracking', 'Tracking GSEC'),
        { key: 'prochaine', label: 'Prochaine échéance', calc: true, type: 'date', get: o => o.prochaine ? U.iso(o.prochaine) : '' },
        { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours, tone: (o, v) => v === null || v === undefined ? '' : (v < 0 || v <= C.P.jRenouv ? 'red' : (v <= C.P.jPrep ? 'orange' : 'green')) },
        { key: 'piece', label: 'Pièce concernée', calc: true, get: o => o.piece },
        { key: 'note', label: 'Note', type: 'longtext', width: 160 }
      ]
    };
  };
  P.parc = function (el, C) {
    const cfg = CFG.parc(C);
    P.head(el, 'Parc automobile', `Règle du PDG : renouveler chaque pièce au plus tard un mois avant l’échéance. Rouge à moins de ${C.P.jRenouv} jours, orange à moins de ${C.P.jPrep} jours.`, [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Parc automobile') }]);
    const all = C.vehicules.filter(o => o.row.nom).flatMap(o => ['assurance', 'visite_technique', 'carte_grise'].map(k => o.st[k]));
    const k = P.section(el, 'kpis small');
    k.innerHTML = [['OK', 'À jour', 'green'], ['préparer', 'À préparer', 'orange'], ['RENOUVELER', 'À renouveler', 'red'], ['EXPIRÉ', 'Expirées', 'red'], ['à saisir', 'Date manquante', '']]
      .map(([s, l, t]) => UI.kpi({ label: l, value: all.filter(x => x === s).length, tone: all.includes(s) ? t : '' })).join('');
    UI.grid(P.section(el), cfg);
  };

  // =============== STOCK ===============
  CFG.stock = C => ({
    id: 'stock', table: 'stock_articles', title: 'Articles', rows: () => C.stock.articles, statusKey: o => o.statut,
    newRow: () => ({ ordre: S.all('stock_articles').length + 1, etat: 'Bon état' }),
    onEdit: (o, k, v) => {
      if (k === 'designation' && o.row.designation) {
        const old = o.row.designation;
        const mv = S.all('stock_mouvements').filter(m => m.article === old);
        if (mv.length) setTimeout(async () => { for (const m of mv) await S.update('stock_mouvements', m.id, { article: v }); }, 0);
      }
      return null;
    },
    columns: [
      { key: 'n', label: 'N°', calc: true, type: 'int', get: o => o.row.ordre },
      { key: 'designation', label: 'Désignation', width: 220, cellCls: 'strong' },
      { key: 'categorie', label: 'Catégorie', list: 'categories_stock' },
      { key: 'stock_initial', label: 'Stock à l’inventaire', type: 'number' },
      { key: 'entrees', label: 'Entrées', calc: true, type: 'number', get: o => o.entrees },
      { key: 'sorties', label: 'Sorties', calc: true, type: 'number', get: o => o.sorties },
      { key: 'actuel', label: 'Stock actuel', calc: true, type: 'number', get: o => o.actuel },
      { key: 'seuil', label: 'Seuil mini', type: 'number' },
      { key: 'etat', label: 'État', list: 'etats_materiel' },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'qte', label: 'Qté à commander', calc: true, type: 'number', get: o => o.qte },
      { key: 'prix', label: 'Prix unit. estimé', type: 'money' },
      { key: 'montant', label: 'Montant estimé', calc: true, type: 'money', get: o => o.montant },
      { key: 'priorite', label: 'Priorité', calc: true, status: true, get: o => o.priorite },
      { key: 'observations', label: 'Observations', width: 160 }
    ],
    actions: [{ label: '±', icon: 'arrow-left-right', text: 'Mouvement', title: 'Noter une entrée ou une sortie de cet article', run: o => P.mouvement(o.row.designation) }]
  });
  CFG.mouvements = C => ({
    id: 'mouvements', table: 'stock_mouvements', title: 'Entrées et sorties', addForm: () => P.mouvement(null), rows: () => C.stock.mouvements.slice().reverse(),
    newRow: () => ({ date: todayIso() }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'article', label: 'Article', options: () => S.all('stock_articles').map(a => a.designation).filter(Boolean), width: 220 },
      { key: 'sens', label: 'Entrée ou sortie', list: 'sens_stock', render: o => UI.chip(o.row.sens === 'Entrée' ? 'Entrée' : o.row.sens) },
      { key: 'quantite', label: 'Quantité', type: 'number' },
      { key: 'pour_qui', label: 'Pour qui / fournisseur' },
      { key: 'reference', label: 'Réf. (BC, bon de sortie)' },
      { key: 'apres', label: 'Stock après', calc: true, type: 'number', get: o => o.apres }
    ]
  });
  P.mouvement = async function (article) {
    const r = await UI.modal('Noter une entrée ou une sortie de stock', UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: todayIso() },
      { key: 'article', label: 'Article', type: 'select', options: S.all('stock_articles').map(a => a.designation).filter(Boolean), value: article || '' },
      { key: 'sens', label: 'Entrée ou sortie', type: 'select', options: S.listValues('sens_stock'), value: 'Sortie' },
      { key: 'quantite', label: 'Quantité', type: 'number' },
      { key: 'pour_qui', label: 'Pour qui / fournisseur', type: 'text', suggest: ['stock_mouvements', 'pour_qui'] },
      { key: 'reference', label: 'Réf. (BC, bon de sortie)', type: 'text', suggest: ['stock_mouvements', 'reference'] }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.article) return UI.fieldError(ov, 'article', 'Choisis l’article.');
      if (!f.sens) return UI.fieldError(ov, 'sens', 'Entrée ou sortie ?');
      if (!f.quantite || f.quantite <= 0) return UI.fieldError(ov, 'quantite', 'La quantité doit être plus grande que 0.');
      const art = App.C.stock.articles.find(a => a.row.designation === f.article);
      if (art && /sortie/i.test(f.sens) && art.actuel !== null && f.quantite > art.actuel && !UI.fieldWarn(ov, 'quantite', 'Il ne reste que ' + U.fmtNum(art.actuel) + ' en stock.')) return false;
      return true;
    } }]);
    if (!r) return;
    await S.insert('stock_mouvements', r);
    UI.toast('Mouvement enregistré', 'ok');
  };
  P.stock = function (el, C) {
    const K = C.stock, cfg = CFG.stock(C), cfgM = CFG.mouvements(C);
    P.head(el, 'Stock fournitures', `Départ : inventaire du ${U.fmtDate(S.param('date_inventaire', '2026-06-23'))}. Note chaque entrée (achat, livraison) ou sortie (remise à un service) : le stock, le statut et la quantité à commander se recalculent.`, [
      { label: '± Noter un mouvement', primary: true, run: () => P.mouvement(null) },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg, sheet: 'Stock' }, { cfg: cfgM, sheet: 'Mouvements' }], 'Stock') }
    ]);
    const k = P.section(el, 'kpis small');
    k.innerHTML = [
      UI.kpi({ label: 'Achats urgents', value: K.urgent, sub: 'rupture, critique, défaillant', tone: K.urgent ? 'red' : 'green' }),
      UI.kpi({ label: 'Stock bas', value: K.bas, tone: K.bas ? 'orange' : 'green' }),
      UI.kpi({ label: 'Défaillant', value: K.defaillant, tone: K.defaillant ? 'red' : 'green' }),
      UI.kpi({ label: 'Achats estimés', value: U.fmtNum(K.budget), sub: 'FCFA' }),
      UI.kpi({ label: 'Articles OK', value: K.ok + ' / ' + K.nb })
    ].join('');
    UI.grid(P.section(el), cfg);
    UI.grid(P.section(el), cfgM);
  };

  // =============== CONTRATS ===============
  CFG.contrats = C => ({
    id: 'contrats', table: 'contrats', title: 'Contrats des prestataires', rows: () => C.contrats, statusKey: o => o.statut,
    newRow: () => ({ ordre: S.all('contrats').length + 1, preavis: 30 }),
    columns: [
      { key: 'n', label: 'N°', calc: true, type: 'int', get: o => C.contrats.indexOf(o) + 1 },
      { key: 'objet', label: 'Contrat (objet)', width: 200, cellCls: 'strong' },
      { key: 'prestataire', label: 'Prestataire' },
      { key: 'type', label: 'Type', list: 'types_contrat' },
      { key: 'debut', label: 'Début', type: 'date' },
      { key: 'periodicite', label: 'Périodicité', list: 'periodicites' },
      { key: 'reconduction', label: 'Reconduction', list: 'reconductions' },
      { key: 'preavis', label: 'Préavis (jours)', type: 'int' },
      { key: 'fin', label: 'Fin de la période', calc: true, type: 'date', get: o => o.fin ? U.iso(o.fin) : '' },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'montant', label: 'Montant' },
      { key: 'note', label: 'Contact, note', type: 'longtext', width: 200 }
    ]
  });
  P.contrats = function (el, C) {
    const cfg = CFG.contrats(C);
    P.head(el, 'Contrats', `Saisis le début, la périodicité, la reconduction et le préavis. Un contrat passe « à suivre » ${C.P.jContrat} jours avant la date limite, puis « RENOUVELER » dans le préavis. Un contrat à reconduction tacite passe tout seul à la période suivante.`, [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Contrats') }]);
    UI.grid(P.section(el), cfg);
  };

  // =============== DOSSIERS ===============
  CFG.dossiers = C => ({
    id: 'dossiers', table: 'dossiers', title: 'Dossiers et échéances', rows: () => C.dossiers, statusKey: o => o.statut,
    newRow: () => ({ ordre: S.all('dossiers').length + 1, fait: 'non' }),
    columns: [
      { key: 'tache', label: 'Tâche', width: 320, cellCls: 'strong' },
      { key: 'date_limite', label: 'Date limite', type: 'date' },
      { key: 'fait', label: 'Fait', options: ['oui', 'non'] },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'note', label: 'Note', type: 'longtext', width: 260 }
    ],
    actions: [{ label: '✓ Fait', show: o => o.row.fait !== 'oui', run: o => S.update('dossiers', o.id, { fait: 'oui' }) }]
  });
  P.dossiers = function (el, C) {
    const cfg = CFG.dossiers(C);
    P.head(el, 'Dossiers et échéances', 'Mets « oui » dans « Fait » quand le dossier est réglé.', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Dossiers') }]);
    UI.grid(P.section(el), cfg);
  };

  // =============== TÂCHES RÉCURRENTES ===============
  CFG.taches = C => ({
    id: 'taches', table: 'taches', title: 'Tâches récurrentes', rows: () => C.taches, statusKey: o => o.statut,
    newRow: () => ({ ordre: S.all('taches').length + 1, frequence: 'Mois' }),
    columns: [
      { key: 'rubrique', label: 'Rubrique', width: 120 },
      { key: 'tache', label: 'Tâche', width: 320, cellCls: 'strong' },
      { key: 'frequence', label: 'Fréquence', list: 'frequences' },
      { key: 'jour_limite', label: 'Jour limite (facultatif)', type: 'int' },
      { key: 'fait_le', label: 'Fait le', type: 'date' },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'detail', label: 'Détail', type: 'longtext', width: 260 }
    ],
    actions: [{ label: '✓ Fait aujourd’hui', run: o => S.update('taches', o.id, { fait_le: todayIso() }).then(() => UI.toast('Tâche faite aujourd’hui', 'ok')) }]
  });
  P.taches = function (el, C) {
    const cfg = CFG.taches(C);
    P.head(el, 'Tâches récurrentes', 'Clique « Fait aujourd’hui » quand c’est fait. Le statut compare avec la période (semaine, mois, année). Avec un jour limite (ex. 25 pour les heures sup. des chauffeurs), la tâche passe dans les échéances chaque mois.', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Tâches récurrentes') }]);
    UI.grid(P.section(el), cfg);
  };

  // =============== INDICATEURS ===============
  CFG.indicateurs = C => ({
    id: 'indicateurs', table: 'indicateurs_suivi', title: 'Indicateurs de performance', canAdd: false, canDelete: false,
    rows: () => C.indicateurs.map(i => ({ row: i.suivi, id: i.suivi.id, ind: i })),
    columns: [
      { key: 'nom', label: 'Indicateur', calc: true, get: o => o.ind.nom, cellCls: 'strong', width: 200 },
      { key: 'objectif', label: 'Objectif', calc: true, get: o => o.ind.objectif, width: 200 },
      { key: 'calcul', label: 'Comment c’est calculé', calc: true, get: o => o.ind.calcul, width: 180 },
      { key: 'periodicite', label: 'Périodicité', calc: true, get: o => o.ind.periodicite },
      { key: 'reel', label: 'Réel', calc: true, type: 'pct', get: o => o.ind.reel },
      { key: 'cible', label: 'Cible', type: 'pct' },
      { key: 'ecart', label: 'Écart', calc: true, get: o => (o.ind.ecart >= 0 ? '+' : '') + Math.round(o.ind.ecart * 100) + ' pts' },
      { key: 'etat', label: 'État', calc: true, status: true, get: o => o.ind.etat },
      { key: 'commentaire', label: 'Commentaire', calc: true, get: o => o.ind.commentaire, width: 180 },
      { key: 'tendance', label: 'Tendance', calc: true, get: o => { const v = C.prevMonthVal(o.ind.code); return v === null || v === undefined ? '' : (o.ind.reel > v + 0.005 ? '▲ en hausse' : (o.ind.reel < v - 0.005 ? '▼ en baisse' : '● stable')); } },
      { key: 'cause', label: 'Cause(s)', type: 'longtext', width: 160 },
      { key: 'action', label: 'Action(s)', type: 'longtext', width: 160 },
      { key: 'responsable', label: 'Responsable' },
      { key: 'pour_le', label: 'Pour le', type: 'date' }
    ]
  });
  P.archiverIndicateurs = async function () {
    const C = App.C;
    const rows = C.indicateurs.map(i => ({ code: i.code, valeur: i.reel })).concat([{ code: 'performance', valeur: C.perf }]);
    for (const r of rows) {
      const h = S.all('historique_indicateurs').find(x => x.code === r.code && x.annee === C.year && x.mois === C.month);
      if (h) await S.update('historique_indicateurs', h.id, { valeur: r.valeur });
      else await S.insert('historique_indicateurs', { annee: C.year, mois: C.month, code: r.code, valeur: r.valeur });
    }
    UI.toast('Indicateurs archivés pour ' + U.MOIS_LONG[C.month - 1] + ' ' + C.year, 'ok');
  };
  P.indicateurs = function (el, C) {
    const cfg = CFG.indicateurs(C);
    P.head(el, 'Indicateurs', 'Chaque indicateur se calcule seul. Si le réel est sous la cible, note la cause, l’action, qui s’en charge et pour quand. Écart à moins de 15 points = actions à mettre en œuvre ; plus de 15 points = actions correctives urgentes.', [
      { label: 'Archiver les indicateurs du mois', primary: true, run: P.archiverIndicateurs },
      { label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Indicateurs') }
    ]);
    const k = P.section(el, 'kpis small');
    k.innerHTML = UI.kpi({ label: 'Performance générale', value: pct(C.perf), sub: 'cible ' + pct(C.ciblePerf) + ' · ' + C.perfEtat, tone: C.perf >= C.ciblePerf ? 'green' : 'orange' }) +
      UI.kpi({ label: 'Sous la cible', value: C.sousCible, sub: 'indicateur(s)', tone: C.sousCible ? 'orange' : 'green' });
    UI.grid(P.section(el), cfg);
    const y = UI.gridState.get('hist-year') || C.year;
    const c = P.card(el, 'Historique ' + y + ' (une colonne par mois)');
    const codes = L.INDICATEURS.map(i => [i.code, i.nom]).concat([['performance', 'Performance générale']]);
    c.innerHTML = `<div class="hc-row"><div class="hc-t"><div class="grid-scroll"><table class="grid"><thead><tr><th>Indicateur</th>${U.MOIS_COURT.map(m => `<th class="num">${m}</th>`).join('')}</tr></thead><tbody>${codes.map(([code, nom]) => `<tr class="${code === 'performance' ? 'tot' : ''}"><td>${esc(nom)}</td>${U.MOIS_COURT.map((m, i) => { const v = C.histVal(code, y, i + 1); return `<td class="num">${v === null ? '' : pct(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div><div class="hc-c"><h4>Performance générale et cible</h4><div class="chart-box"><canvas></canvas></div></div></div>`;
    UI.chart(c.querySelector('canvas'), { type: 'line', data: { labels: U.MOIS_COURT, datasets: [{ label: 'Performance générale', data: U.MOIS_COURT.map((m, i) => { const v = C.histVal('performance', y, i + 1); return v === null ? null : Math.round(v * 100); }), borderColor: '#2F5597', backgroundColor: '#2F5597', spanGaps: true }, { label: 'Cible', data: U.MOIS_COURT.map(() => Math.round(C.ciblePerf * 100)), borderColor: '#70AD47', borderDash: [6, 4], pointRadius: 0 }] }, options: { scales: { y: { min: 0, max: 100 } } } });
  };

  // =============== CONTACTS ===============
  CFG.contacts = C => ({
    id: 'contacts', table: 'contacts', title: 'Contacts utiles', rows: () => S.all('contacts').map(r => ({ row: r, id: r.id })),
    newRow: () => ({ ordre: S.all('contacts').length + 1 }),
    columns: [
      { key: 'rubrique', label: 'Rubrique', width: 160, options: () => [...new Set([...S.listValues('rubriques_contacts'), ...S.all('contacts').map(c => c.rubrique).filter(Boolean)])] },
      { key: 'nom', label: 'Nom', width: 180, cellCls: 'strong' },
      { key: 'role', label: 'Rôle', width: 200 },
      { key: 'telephone', label: 'Téléphone', width: 140 },
      { key: 'email', label: 'Email', width: 220 },
      { key: 'note', label: 'Note', type: 'longtext', width: 180 }
    ]
  });
  P.contacts = function (el, C) {
    const cfg = CFG.contacts(C);
    P.head(el, 'Contacts', 'Repris du rapport de passation. Ajoute les tiens à la suite.', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Contacts') }]);
    UI.grid(P.section(el), cfg);
  };

  // =============== PARAMÈTRES ===============
  P.parametres = function (el, C) {
    P.head(el, 'Paramètres', 'Les réglages et les listes de choix. Tout le logiciel s’adapte dès l’enregistrement.');
    const c = P.card(el, 'Réglages');
    const grp = p => p.groupe || (L.PARAM_GROUPE && L.PARAM_GROUPE[p.cle]) || 'Général';
    const ORDRE = L.PARAM_GROUPES_ORDRE || [];
    const groupes = [...new Set(L.PARAMS.map(grp))].sort((a, b) => (ORDRE.indexOf(a) + 1 || 99) - (ORDRE.indexOf(b) + 1 || 99));
    let gcur = UI.gridState.get('param-grp'); if (!groupes.includes(gcur)) gcur = groupes[0];
    const PL = L.PARAMS.filter(p => grp(p) === gcur);
    c.innerHTML = `<div class="tabs pgrp">${groupes.map(g => `<button class="tab ${g === gcur ? 'on' : ''}" data-g="${esc(g)}">${esc(g)} <small>${L.PARAMS.filter(p => grp(p) === g).length}</small></button>`).join('')}</div>` +
      UI.formHtml(PL.map(p => ({ key: p.cle, label: p.libelle, type: p.type === 'pct' || p.type === 'money' ? 'number' : p.type, options: p.options, value: (() => { const v = S.param(p.cle, p.def); return p.type === 'pct' ? (U.num(v) !== null ? Math.round(U.num(v) * 100) : '') : v; })(), help: (p.aide || '') + (p.type === 'pct' ? ' (en %)' : '') + (p.def !== undefined && p.def !== '' && p.type !== 'pct' ? (p.aide ? ' · ' : '') + 'par défaut : ' + (p.type === 'money' ? U.fmtNum(p.def) : p.def) : '') }))) + '<div class="btn-row"><button class="btn primary" id="psave">Enregistrer les réglages</button> <button class="btn" id="pdef">Remettre les valeurs par défaut de cet onglet</button></div>';
    c.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { UI.gridState.set('param-grp', b.dataset.g); App.render(); });
    c.querySelector('#psave').onclick = async () => {
      const f = UI.readForm(c);
      for (const p of PL) {
        let v = f[p.cle];
        if (v === undefined) continue;
        if (p.type === 'pct' && v !== null) v = v / 100;
        if (String(S.param(p.cle, '') ?? '') !== String(v ?? '')) await S.setParam(p.cle, v, p.libelle);
      }
      UI.toast('Réglages enregistrés', 'ok');
      if (App.appliquerNoms) App.appliquerNoms();
      App.render();
    };
    c.querySelector('#pdef').onclick = async () => {
      if (!await UI.confirm('Valeurs par défaut', 'Remettre les valeurs par défaut de l’onglet « ' + gcur + ' » ?')) return;
      for (const p of PL) if (p.def !== undefined) await S.setParam(p.cle, p.def, p.libelle);
      UI.toast('Valeurs par défaut remises', 'ok'); App.render();
    };
    if (P.cardRappels) P.cardRappels(el);
    const lc = P.card(el, 'Listes de choix');
    const cur = UI.gridState.get('liste-cur') || 'etapes_minee';
    if (UI.collectListes) UI.collectListes();
    const COL = L.LISTES_COL || {};
    const colTri = Object.entries(COL).sort((x, y) => x[1].label.localeCompare(y[1].label, 'fr'));
    lc.innerHTML = `<div class="toolbar"><label>Liste : <select id="lsel"><optgroup label="Listes principales">${Object.entries(L.LISTES).map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>${colTri.length ? `<optgroup label="Listes déroulantes des pages (${colTri.length})">${colTri.map(([k, x]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>` : ''}</select></label><input type="search" id="lfind" placeholder="Chercher une liste (ex. poste)"></div><div id="lgrid"></div>
      <p class="help">Toutes les listes déroulantes du logiciel sont ici. Ajoute, renomme ou supprime une valeur, puis change l’ordre si besoin. L’ordre compte : pour les étapes, l’avant-dernière vaut « obtenu » et la dernière « Facturé ». Renommer une valeur ne modifie pas les lignes qui l’utilisent déjà.</p>`;
    lc.querySelector('#lfind').oninput = ev => { const q = U.norm(ev.target.value); const sel = lc.querySelector('#lsel'); const hit = [...sel.options].find(o => q && U.norm(o.textContent).includes(q)); if (hit && hit.value !== cur) { UI.gridState.set('liste-cur', hit.value); UI.gridState.set('liste-find', ev.target.value); App.render(); } };
    { const fq = UI.gridState.get('liste-find'); if (fq) { const f = lc.querySelector('#lfind'); f.value = fq; setTimeout(() => { f.focus(); f.setSelectionRange(fq.length, fq.length); }, 0); UI.gridState.set('liste-find', ''); } }
    if (COL[cur] && !S.list(cur).length) { S.batchInsert('listes', COL[cur].defaults.map((v, i) => ({ liste: cur, valeur: String(v), ordre: i + 1 }))).then(() => App.render()); return; }
    lc.querySelector('#lsel').onchange = e => { UI.gridState.set('liste-cur', e.target.value); App.render(); };
    const numLabel = L.LISTES_NOMBRE[cur];
    UI.grid(lc.querySelector('#lgrid'), {
      id: 'liste-' + cur, table: 'listes', noAttach: true, rows: () => S.list(cur).map(r => ({ row: r, id: r.id })), defaultSort: 'ordre',
      newRow: () => ({ liste: cur, ordre: S.list(cur).length + 1 }),
      columns: [{ key: 'ordre', label: 'Ordre', type: 'int' }, { key: 'valeur', label: 'Valeur', width: 300 }].concat(numLabel ? [{ key: 'nombre', label: numLabel, type: cur.startsWith('etapes') ? 'pct' : 'number' }] : [])
    });
  };

  // =============== DONNÉES ET SAUVEGARDES ===============
  P.importExcel = async function (file) {
    const C = App.C;
    const r0 = await UI.modal('Importer le fichier Excel', `<p>Fichier : <b>${esc(file.name)}</b></p><p>Données concernées : projets, BC, factures, parc, ACF, frais et versements du PDG, tâches, dossiers, contrats, stock, contacts, indicateurs, paramètres. Tu choisis ensuite de fusionner ou de remplacer. Une sauvegarde est faite juste avant.</p>` + UI.formHtml([{ key: 'annee', label: 'Année des cases de mois (Factures, ACF, historique)', type: 'number', value: C.year }]),
      [{ label: 'Annuler', value: null }, { label: 'Importer', value: 'form', primary: true }]);
    if (!r0) return;
    // Toujours demander : fusionner avec ce qui existe ou tout remplacer
    const mode = await UI.modal('Fusionner ou remplacer ?', `<p><b>Fusionner</b> : les lignes du fichier mettent à jour les lignes qui existent déjà (même n°, code, désignation, nom…) et les nouvelles sont ajoutées. Rien n’est effacé.</p><p><b>Remplacer</b> : les données actuelles de ces parties sont effacées puis remplacées par celles du fichier.</p>`,
      [{ label: 'Annuler', value: null }, { label: 'Remplacer', value: 'rempl', danger: true }, { label: 'Fusionner', value: 'fusion', primary: true }]);
    if (!mode) return;
    try {
      App.busy(true, 'Sauvegarde puis import…');
      await API.call({ op: 'backup' });
      const buf = await file.arrayBuffer();
      const res = Importer.read(buf, r0.annee || C.year);
      if (mode === 'fusion' && Importer.fusionDb) await Importer.fusionDb(res.data); else await Importer.toDb(res.data);
      await App.ensureDefaults();
      App.busy(false);
      const lines = res.report.map(x => `<tr><td>${esc(x.table)}</td><td class="num">${x.n}</td><td>${esc(x.extra || (x.msg || '') + (x.missing && x.missing.length ? 'colonnes non trouvées : ' + x.missing.join(', ') : ''))}</td></tr>`).join('');
      await UI.modal('Import terminé', `<table class="mini-t">${lines}</table>`);
    } catch (e) {
      App.busy(false);
      UI.modal('Import impossible', `<p>${esc(e.message || e)}</p>`);
    }
  };
  P.exportAll = function () {
    const C = App.C;
    const list = [['priorite', 'Priorité'], ['projets', 'Projets'], ['historique', 'Historique projets'], ['bc', 'Bons de commande'], ['parc', 'Parc automobile'], ['pdg', 'Compte PDG (Missions)'], ['periodes', 'Périodes PDG'], ['versements', 'Versements PDG'], ['engagements', 'Engagements bancaires'], ['taches', 'Tâches récurrentes'], ['dossiers', 'Dossiers'], ['contrats', 'Contrats'], ['stock', 'Stock'], ['mouvements', 'Mouvements de stock'], ['contacts', 'Contacts'], ['indicateurs', 'Indicateurs'], ['factures', 'Factures Siège & PDG']]
      .map(([k, s]) => ({ cfg: CFG[k](C), sheet: s }));
    Exporter.many(list, 'Tableau de bord AD');
  };
  P.donnees = function (el, C) {
    P.head(el, 'Données et sauvegardes', 'La base de données SQLite est enregistrée à chaque modification. Une copie est faite automatiquement chaque jour.');
    const a = P.card(el, 'Base de données');
    const counts = Object.keys(S.schema.tables).map(t => [t, S.all(t).length]);
    a.innerHTML = `<p>Fichier : <code>${esc(S.info.dbPath || '')}</code></p>${S.info.backupDir ? `<p>Sauvegardes : <code>${esc(S.info.backupDir)}</code>${S.info.lastBackup ? ' · dernière : ' + esc(S.info.lastBackup) : ''}</p>` : ''}
      <div class="btn-row"><button class="btn primary" id="bk">Faire une sauvegarde maintenant</button>${API.host === 'windows' ? '<button class="btn" id="of">Ouvrir le dossier des sauvegardes</button><button class="btn" id="rs">Restaurer une sauvegarde…</button>' : ''}</div>
      <details><summary>Nombre de lignes par table</summary><table class="mini-t">${counts.map(([t, n]) => `<tr><td>${t}</td><td class="num">${n}</td></tr>`).join('')}</table></details>`;
    a.querySelector('#bk').onclick = async () => { const r = await API.call({ op: 'backup' }); if (r && r.skipped) return; UI.toast('Sauvegarde faite : ' + r.path, 'ok'); };
    const of = a.querySelector('#of'); if (of) of.onclick = () => API.call({ op: 'openDataFolder' });
    const rs = a.querySelector('#rs'); if (rs) rs.onclick = async () => {
      if (!(await UI.confirm('Restaurer une sauvegarde', 'Choisis un fichier .sqlite de sauvegarde. Les données actuelles seront remplacées (elles sont d’abord sauvegardées).'))) return;
      const r = await API.call({ op: 'restore' });
      if (r && r.restored) { await S.load(); App.render(); UI.toast('Sauvegarde restaurée', 'ok'); }
    };
    if (P.cardCopie) P.cardCopie(el);
    const b = P.card(el, 'Excel');
    b.innerHTML = `<p><b>Importer</b> ton classeur « TABLEAU DE BORD SUIVI AD l’utilisateur » (.xlsm ou .xlsx, version W, X ou suivante). Les colonnes sont retrouvées par leur titre.</p>
      <div class="btn-row"><label class="btn primary file">Choisir le fichier Excel…<input type="file" id="xf" accept=".xlsx,.xlsm,.xls" hidden></label><button class="btn" id="xa">Exporter toutes les données (Excel)</button></div>
      <p class="help">L’export crée un classeur avec un onglet par module, colonnes calculées comprises (titres en ligne 4, données dès la ligne 5) : il peut être relu par l’import.</p>`;
    b.querySelector('#xf').onchange = e => { const f = e.target.files[0]; if (f) P.importExcel(f); e.target.value = ''; };
    b.querySelector('#xa').onclick = P.exportAll;
  };

  // =============== MODE D’EMPLOI ===============
  P.aide = function (el) {
    P.head(el, 'Mode d’emploi', 'Le logiciel reprend les règles du classeur Excel, avec une vraie base de données.');
    const c = P.card(el);
    c.innerHTML = `<div class="doc">
      <h3>Au quotidien</h3>
      <p>Les cases blanches se modifient d’un clic : tape la valeur puis Entrée (Échap pour annuler). Les colonnes à titre gris se calculent seules, selon la date du jour. Chaque modification est enregistrée tout de suite dans la base.</p>
      <p><b>Couleurs</b> : rouge = en retard, expiré ou bloqué ; orange = bientôt ou à préparer ; vert = fait ou à jour.</p>
      <p>Chaque tableau a un filtre (case « Filtrer ce tableau ») et un choix de statut. Clique sur un titre de colonne pour trier.</p>
      <h3>La recherche</h3>
      <p>La barre en haut cherche dans tous les modules, sans tenir compte des accents ni des majuscules. Raccourci : <kbd>Ctrl</kbd> + <kbd>K</kbd>. Clique un résultat : la ligne s’ouvre, surlignée en vert.</p>
      <h3>Urgences</h3>
      <p>L’accueil montre la priorité absolue en rouge, puis les retards et les échéances des ${App.C.P.horizon} prochains jours : factures, dossiers, pièces des véhicules, contrats, ACF, heures sup. des chauffeurs, frais du PDG à relancer, versements bancaires du PDG (BICEC avant le 10), projets à mettre à jour ou bloqués, BC à vérifier, stock à racheter. Une fenêtre les rappelle à l’ouverture.</p>
      <h3>Le point des projets du jeudi</h3>
      <p>Dans « Projets », choisis les étapes et écris le point : la date du point se met à jour seule. Un projet non mis à jour depuis le dernier jeudi passe en « À METTRE À JOUR ». Clique « Archiver le point du jeudi » pour garder une trace datée.</p>
      <h3>Frais et versements du PDG</h3>
      <p>« Saisie rapide » ajoute une opération (ordre de mission, avance, OV…). Les totaux en haut de page, le tableau croisé et la colonne « Règlement » se recalculent. Dans « Versements bancaires/Mobiles », clique « Noter un versement » : l’engagement du mois passe à « fait ».</p>
      <h3>Raccourcis</h3>
      <p><kbd>Ctrl</kbd> + <kbd>K</kbd> recherche · <kbd>Alt</kbd> + <kbd>A</kbd> accueil · <kbd>Alt</kbd> + <kbd>U</kbd> urgences · <kbd>Ctrl</kbd> + <kbd>P</kbd> imprimer ou enregistrer en PDF.</p>
      <h3>Sauvegarde</h3>
      <p>Chaque modification est enregistrée tout de suite dans la base, rangée dans le dossier du logiciel (sous-dossier « Donnees »). Une copie est faite chaque jour, même si le logiciel reste ouvert (30 dernières gardées dans « Donnees\\Sauvegardes »). Page « Données et sauvegardes » : sauvegarde manuelle, restauration, import et export Excel.</p></div>`;
  };
})(window);
