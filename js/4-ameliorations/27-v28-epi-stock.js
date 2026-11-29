// Version 28 (02/11/2026) : page « EPI » dans Moyens généraux, avec le stock des EPI (entrées, sorties, seuils).
// Les équipements remis par une fiche de dotation (statut « Remis » ou « Fiche signée ») sortent du stock tout seuls,
// à partir de la date de l’inventaire de départ (réglage epi_stock_depuis). Les autres sorties se notent à la main.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(Math.round(v)));
  const n = s => U.norm(String(s || '')).trim().replace(/\s+/g, ' ');
  const today = () => U.iso(U.todayReal());
  const ym = d => String(d || '').slice(0, 7);
  const sansEntete = multi => { const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); if (multi) z.dataset.multi = '1'; } };

  // Catalogue de départ : normes européennes usuelles (repères pour l’achat, à adapter)
  const CATALOGUE = [
    ['Casque de sécurité', 'EN 397', 'Tête', 60],
    ['Chaussures de sécurité', 'EN ISO 20345 (S3)', 'Pieds', 12],
    ['Gants de travail', 'EN 388', 'Mains', 3],
    ['Gilet haute visibilité', 'EN ISO 20471', 'Corps', 12],
    ['Lunettes de protection', 'EN 166', 'Yeux', 12],
    ['Bouchons d’oreilles', 'EN 352-2', 'Ouïe', 1],
    ['Masque respiratoire FFP2', 'EN 149', 'Voies respiratoires', null],
    ['Combinaison de travail', 'EN ISO 13688', 'Corps', 12],
    ['Imperméable', 'EN 343', 'Corps', 24],
    ['Harnais antichute', 'EN 361 (contrôle annuel)', 'Chute', 60]
  ];
  const ZONES = ['Tête', 'Yeux', 'Ouïe', 'Voies respiratoires', 'Mains', 'Pieds', 'Corps', 'Chute', 'Autre'];
  const MOTIFS = ['Dotation hors fiche', 'Remplacement (perte)', 'Remplacement (usure)', 'Visiteur ou stagiaire', 'Mise au rebut', 'Correction d’inventaire', 'Autre'];

  if (L.PARAMS) {
    const add = p => { if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
    add({ cle: 'epi_stock_depuis', libelle: 'EPI : date de l’inventaire de départ du stock (AAAA-MM-JJ)', def: '', type: 'text', aide: 'Les fiches remises avant cette date ne sortent pas du stock' });
    add({ cle: 'epi_visa3', libelle: 'EPI : troisième visa de la fiche de dotation', def: 'L’Attaché de Direction', type: 'text' });
  }
  if (P.SAISIES && !P.SAISIES.includes('epi_mouvements')) P.SAISIES.push('epi_mouvements');
  if (P.ANNULABLES) P.ANNULABLES.epi_mouvements = 'mouvement d’EPI';
  const TONES = { 'RUPTURE': 'red', 'BAS': 'orange', 'à saisir': 'grey', 'Entrée': 'green', 'Sortie': 'blue', 'Dotation': 'blue' };
  const tone0 = UI.tone; UI.tone = s => TONES[s] || tone0(s);

  // ================= CALCUL DU STOCK =================
  const depuis = () => S.param('epi_stock_depuis', '') || '0000-00-00';
  // Sorties issues des fiches de dotation remises
  P.epiSortiesFiches = function () {
    const d0 = depuis(), out = [];
    for (const r of S.all('epi_dotations')) {
      if (!['Remis', 'Fiche signée'].includes(r.statut)) continue;
      const d = r.date_remise || r.date_achat;
      if (!d || String(d) < d0) continue;
      for (const l of (P.epiLignes ? P.epiLignes(r) : [])) if (l && l.equipement && U.n0(l.qte)) out.push({ date: d, equipement: l.equipement, taille: l.taille || '', quantite: U.n0(l.qte), beneficiaire: r.beneficiaire, numero: r.numero, dotId: r.id });
    }
    return out;
  };
  P.epiStock = function () {
    const arts = S.all('epi_articles');
    const MV = S.all('epi_mouvements');
    const FI = P.epiSortiesFiches();
    // Un mouvement va à l’article de même équipement et même taille ; sinon à l’article sans taille de cet équipement
    const cible = (eq, t) => arts.find(a => n(a.equipement) === n(eq) && n(a.taille) === n(t)) || arts.find(a => n(a.equipement) === n(eq) && !n(a.taille)) || null;
    const parArt = new Map(arts.map(a => [a.id, { E: 0, SF: 0, SM: 0, mv: [] }]));
    const orphelins = [];
    for (const m of MV) { const a = cible(m.equipement, m.taille); if (!a) { orphelins.push(m); continue; } const x = parArt.get(a.id); if (m.sens === 'Entrée') x.E += U.n0(m.quantite); else x.SM += U.n0(m.quantite); }
    for (const m of FI) { const a = cible(m.equipement, m.taille); if (!a) { orphelins.push(Object.assign({ sens: 'Dotation' }, m)); continue; } parArt.get(a.id).SF += m.quantite; }
    const rows = arts.map(a => {
      const x = parArt.get(a.id);
      const aSaisir = U.num(a.stock_initial) === null && !x.E && !x.SF && !x.SM;
      const FO = (id, v, d) => (G.L.formuleOu ? G.L.formuleOu(id, v, d) : d);
      const stock = FO('epi_stock', { initial: U.n0(a.stock_initial), entrees: x.E, dotations: x.SF, sorties: x.SM }, U.n0(a.stock_initial) + x.E - x.SF - x.SM);
      const seuil = U.n0(a.seuil);
      const statut = aSaisir ? 'à saisir' : (stock <= 0 ? 'RUPTURE' : (stock <= seuil ? 'BAS' : 'OK'));
      const aCommander = statut === 'BAS' || statut === 'RUPTURE' ? Math.max(0, Math.round(FO('epi_a_commander', { seuil, stock }, Math.max(0, seuil * 2 - stock)))) : 0;
      return { row: a, id: a.id, entrees: x.E, sortiesFiches: x.SF, sortiesAutres: x.SM, stock, statut, aCommander, valeur: Math.max(0, stock) * U.n0(a.prix) };
    }).sort((p, q) => String(p.row.equipement || '').localeCompare(String(q.row.equipement || ''), 'fr') || String(p.row.taille || '').localeCompare(String(q.row.taille || ''), 'fr', { numeric: true }));
    return { rows, FI, MV, orphelins, aCommander: rows.filter(r => r.statut === 'BAS' || r.statut === 'RUPTURE'), aSaisir: rows.filter(r => r.statut === 'à saisir'), cible };
  };

  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const K = P.epiStock(); C.epiStock = K;
      for (const r of K.aCommander) ev({ date: T, quoi: 'EPI ' + r.row.equipement + (r.row.taille ? ' (' + r.row.taille + ')' : '') + ' : stock ' + f(r.stock) + ' (seuil ' + f(r.row.seuil) + '), commander ' + f(r.aCommander), statut: r.statut === 'RUPTURE' ? 'EN RETARD' : 'à faire', sujet: 'EPI', page: 'epi', table: 'epi_articles', rowId: r.id, ord: 137, bloc: 1 });
    } catch (e) { console.warn('Stock EPI', e); }
  };

  // ================= GRILLES =================
  const equipList = () => [...new Set(CATALOGUE.map(c => c[0]).concat(S.all('epi_articles').map(a => a.equipement)).filter(Boolean))];
  CFG.epiArticles = K => ({
    id: 'epi_articles', table: 'epi_articles', title: 'Stock des EPI (par équipement et par taille)', rows: () => K.rows, statusKey: o => o.statut, statusLabel: 'Tous les stocks',
    newRow: () => ({ seuil: 2, ordre: S.all('epi_articles').length + 1 }),
    rowClass: o => (o.statut === 'RUPTURE' ? 'row-red' : ''),
    help: 'Une ligne par équipement et par taille (ex. Chaussures de sécurité 42, 43, 44). Les fiches de dotation remises sortent du stock toutes seules.',
    columns: [
      { key: 'equipement', label: 'Équipement', combo: true, options: equipList, width: 190, cellCls: 'strong' },
      { key: 'taille', label: 'Taille / Pointure', width: 90 },
      { key: 'zone', label: 'Protège', options: ZONES },
      { key: 'norme', label: 'Norme', width: 130 },
      { key: 'stock_initial', label: 'Stock de départ', type: 'int' },
      { key: 'entrees', label: 'Entrées', calc: true, type: 'int', get: o => o.entrees },
      { key: 'sortiesFiches', label: 'Remis (fiches)', calc: true, type: 'int', get: o => o.sortiesFiches },
      { key: 'sortiesAutres', label: 'Autres sorties', calc: true, type: 'int', get: o => o.sortiesAutres },
      { key: 'stock', label: 'Stock', calc: true, get: o => (o.statut === 'à saisir' ? '' : f(o.stock)), cellCls: 'strong' },
      { key: 'seuil', label: 'Seuil d’alerte', type: 'int' },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'aCommander', label: 'À commander', calc: true, type: 'int', get: o => o.aCommander || '' },
      { key: 'prix', label: 'Prix unitaire', type: 'money' },
      { key: 'valeur', label: 'Valeur du stock', calc: true, type: 'money', get: o => o.valeur || '' },
      { key: 'duree_vie', label: 'Durée de vie (mois)', type: 'int' },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });
  CFG.epiMouvements = () => ({
    id: 'epi_mouvements', table: 'epi_mouvements', title: 'Entrées et sorties hors fiches', rows: () => S.all('epi_mouvements').slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(r => ({ row: r, id: r.id })), statusKey: o => o.row.sens, statusLabel: 'Entrées et sorties',
    newRow: () => ({ date: today(), sens: 'Entrée', quantite: 1, ordre: S.all('epi_mouvements').length + 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'sens', label: 'Sens', options: ['Entrée', 'Sortie'], status: true },
      { key: 'equipement', label: 'Équipement', combo: true, options: equipList, width: 190 },
      { key: 'taille', label: 'Taille' },
      { key: 'quantite', label: 'Qté', type: 'int' },
      { key: 'prix', label: 'Prix unitaire', type: 'money' },
      { key: 'fournisseur', label: 'Fournisseur', combo: true, options: () => (P.prestNames ? P.prestNames() : []) },
      { key: 'bc', label: 'N° BC' },
      { key: 'beneficiaire', label: 'Bénéficiaire', width: 160 },
      { key: 'motif', label: 'Motif', options: MOTIFS },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });

  // ================= SAISIES =================
  const artOpts = K => K.rows.map(r => r.row.equipement + (r.row.taille ? ' · ' + r.row.taille : ''));
  const artDe = (K, lib) => K.rows.find(r => r.row.equipement + (r.row.taille ? ' · ' + r.row.taille : '') === lib);
  P.epiEntree = async function (artId) {
    const K = P.epiStock();
    if (!K.rows.length) { UI.toast('Ajoute d’abord les articles du stock (onglet Stock)', 'err'); return; }
    const a0 = K.rows.find(r => r.id === artId);
    const v = await UI.modal('Entrée d’EPI', UI.formHtml([
      { key: 'date', label: 'Date de réception', type: 'date', value: today(), required: true },
      { key: 'art', label: 'Équipement et taille', type: 'select', options: artOpts(K), value: a0 ? artOpts({ rows: [a0] })[0] : '', required: true },
      { key: 'quantite', label: 'Quantité reçue', type: 'number', value: a0 && a0.aCommander ? a0.aCommander : 1, required: true },
      { key: 'prix', label: 'Prix unitaire (FCFA)', type: 'money', value: a0 ? a0.row.prix : '' },
      { key: 'fournisseur', label: 'Fournisseur', value: a0 ? a0.row.fournisseur || '' : '', list: P.prestNames ? P.prestNames() : [] },
      { key: 'bc', label: 'N° du bon de commande', value: '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer l’entrée', value: 'form', primary: true }]);
    if (!v) return;
    const a = artDe(K, v.art); if (!a) return;
    await S.undoable('Entrée d’EPI', () => S.insert('epi_mouvements', { date: v.date, sens: 'Entrée', equipement: a.row.equipement, taille: a.row.taille || null, quantite: U.n0(v.quantite), prix: U.num(v.prix), fournisseur: v.fournisseur || null, bc: v.bc || null, ordre: S.all('epi_mouvements').length + 1 }));
    if (U.num(v.prix) !== null && U.num(a.row.prix) === null) await S.update('epi_articles', a.id, { prix: U.num(v.prix) });
    UI.toastUndo ? UI.toastUndo('Entrée enregistrée') : UI.toast('Entrée enregistrée', 'ok');
    App.render();
  };
  P.epiSortie = async function (artId) {
    const K = P.epiStock();
    if (!K.rows.length) { UI.toast('Ajoute d’abord les articles du stock (onglet Stock)', 'err'); return; }
    const a0 = K.rows.find(r => r.id === artId);
    const v = await UI.modal('Sortie d’EPI hors fiche', `<p class="help">Pour un employé, préfère une fiche de dotation : elle sort du stock toute seule une fois « Remis ».</p>` + UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: today(), required: true },
      { key: 'art', label: 'Équipement et taille', type: 'select', options: artOpts(K), value: a0 ? artOpts({ rows: [a0] })[0] : '', required: true },
      { key: 'quantite', label: 'Quantité', type: 'number', value: 1, required: true },
      { key: 'beneficiaire', label: 'Bénéficiaire', value: '' },
      { key: 'motif', label: 'Motif', type: 'select', options: MOTIFS, value: 'Dotation hors fiche' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer la sortie', value: 'form', primary: true }]);
    if (!v) return;
    const a = artDe(K, v.art); if (!a) return;
    if (a.statut !== 'à saisir' && U.n0(v.quantite) > a.stock && !(await UI.confirm('Stock insuffisant', 'Il ne reste que ' + f(a.stock) + ' « ' + v.art + ' ». Enregistrer quand même ?'))) return;
    await S.undoable('Sortie d’EPI', () => S.insert('epi_mouvements', { date: v.date, sens: 'Sortie', equipement: a.row.equipement, taille: a.row.taille || null, quantite: U.n0(v.quantite), beneficiaire: v.beneficiaire || null, motif: v.motif || null, ordre: S.all('epi_mouvements').length + 1 }));
    UI.toastUndo ? UI.toastUndo('Sortie enregistrée') : UI.toast('Sortie enregistrée', 'ok');
    App.render();
  };
  // Inventaire : on saisit les quantités comptées, le logiciel note les écarts (champs lus avant la fermeture)
  P.epiInventaire = async function () {
    const K = P.epiStock();
    if (!K.rows.length) { UI.toast('Aucun article', 'err'); return; }
    const vals = {};
    const body = `<p class="help">Note la quantité comptée dans le magasin. Une ligne vide ne change rien. Les articles « à saisir » prennent la quantité comme stock de départ ; pour les autres, l’écart est noté en « Correction d’inventaire ».</p>
      <table class="epi-inv"><thead><tr><th>Équipement</th><th>Taille</th><th class="r">Stock logiciel</th><th class="r">Compté</th></tr></thead><tbody>${K.rows.map(r => `<tr><td>${esc(r.row.equipement || '')}</td><td>${esc(r.row.taille || '')}</td><td class="r">${r.statut === 'à saisir' ? '?' : f(r.stock)}</td><td class="r"><input type="number" min="0" data-inv="${r.id}"></td></tr>`).join('')}</tbody></table>`;
    const pr = UI.modal('Inventaire des EPI', body, [{ label: 'Annuler', value: null }, { label: 'Enregistrer l’inventaire', value: 'ok', primary: true }]);
    setTimeout(() => { const m = [...document.querySelectorAll('.modal-ov')].pop(); if (m) m.querySelectorAll('[data-inv]').forEach(i => i.addEventListener('input', () => { vals[i.dataset.inv] = i.value; })); }, 50);
    if ((await pr) !== 'ok') return;
    const d = today(); let nb = 0;
    for (const r of K.rows) {
      const v = vals[r.id]; if (v === undefined || v === '') continue;
      const q = U.n0(v);
      if (r.statut === 'à saisir') { await S.update('epi_articles', r.id, { stock_initial: q }); nb++; continue; }
      const ec = q - r.stock; if (!ec) continue;
      await S.insert('epi_mouvements', { date: d, sens: ec > 0 ? 'Entrée' : 'Sortie', equipement: r.row.equipement, taille: r.row.taille || null, quantite: Math.abs(ec), motif: 'Correction d’inventaire', note: 'Inventaire du ' + U.fmtDate(d) + ' : compté ' + q + ', logiciel ' + r.stock, ordre: S.all('epi_mouvements').length + 1 }); nb++;
    }
    if (!S.param('epi_stock_depuis', '')) await S.setParam('epi_stock_depuis', d, 'EPI : date de l’inventaire de départ du stock');
    UI.toast(nb ? nb + ' ligne(s) mises à jour' : 'Aucun changement', 'ok');
    App.render();
  };
  P.epiAjouterCatalogue = async function () {
    const have = new Set(S.all('epi_articles').map(a => n(a.equipement)));
    const rows = CATALOGUE.filter(c => !have.has(n(c[0]))).map((c, i) => ({ equipement: c[0], norme: c[1], zone: c[2], duree_vie: c[3], seuil: 2, ordre: S.all('epi_articles').length + i + 1 }));
    if (!rows.length) { UI.toast('Le catalogue est déjà dans le stock', 'ok'); return; }
    await S.batchInsert('epi_articles', rows);
    UI.toast(rows.length + ' équipement(s) ajoutés : précise les tailles si besoin (une ligne par taille)', 'ok');
    App.render();
  };

  // État du stock imprimable (fiche de suivi des stocks)
  P.epiStockHtml = function () {
    const K = P.epiStock(), O = P.syOutils;
    const m = ym(today());
    const E = U.sum(K.MV.filter(x => x.sens === 'Entrée' && ym(x.date) === m).map(x => U.n0(x.quantite)));
    const Sm = U.sum(K.MV.filter(x => x.sens !== 'Entrée' && ym(x.date) === m).map(x => U.n0(x.quantite))) + U.sum(K.FI.filter(x => ym(x.date) === m).map(x => x.quantite));
    return `<div class="sy">${O.entete('EPI · FICHE DE SUIVI DES STOCKS', 'Équipements de protection individuelle · état au ' + U.fmtDate(today()))}
      <div class="sy-ks">${O.carte('Pièces en stock', f(U.sum(K.rows.filter(r => r.statut !== 'à saisir').map(r => Math.max(0, r.stock)))), K.rows.length + ' article(s)', 'main')}${O.carte('Entrées du mois', f(E), 'pièces')}${O.carte('Sorties du mois', f(Sm), 'fiches et autres')}${O.carte('À commander', K.aCommander.length, 'articles sous le seuil', K.aCommander.length ? 'red' : '')}</div>
      <table class="sy-tb"><thead><tr><th>Désignation</th><th>Taille</th><th>Entrées</th><th>Sorties</th><th>Stock</th><th>Seuil</th><th>Observations</th></tr></thead><tbody>${K.rows.map(r => `<tr><td>${esc(r.row.equipement || '')}</td><td>${esc(r.row.taille || '')}</td><td class="r">${r.entrees ? f(r.entrees) : ''}</td><td class="r">${r.sortiesFiches + r.sortiesAutres ? f(r.sortiesFiches + r.sortiesAutres) : ''}</td><td class="r"><b>${r.statut === 'à saisir' ? '' : f(r.stock)}</b></td><td class="r">${f(r.row.seuil)}</td><td>${r.statut === 'à saisir' ? '<i>stock de départ à saisir</i>' : (r.statut === 'OK' ? '' : `<b>${r.statut}</b>${r.aCommander ? ' · commander ' + f(r.aCommander) : ''}`)}</td></tr>`).join('')}</tbody></table>
      <p class="sy-note">Commentaires :</p>${O.signatures('L’Attaché(e) de Direction', 'Visa de la Direction')}</div>`;
  };

  // ================= PAGE EPI : onglets Stock et Entrées / sorties en plus =================
  const epi0 = P.epi;
  P.epi = function (el, C) {
    const t = P.epiTab;
    const propre = t === 'stock' || t === 'mvts';
    if (propre) P.epiTab = 'employes';
    epi0.call(this, el, C);
    P.epiTab = t;
    const h1 = el.querySelector('.page-head h1'); if (h1 && h1.lastChild && /Achat EPI/.test(h1.lastChild.textContent || '')) h1.lastChild.textContent = 'EPI';
    const sub = el.querySelector('.page-head p, .page-head .sub'); if (sub) sub.textContent = 'Fiches de dotation par employé, renouvellements, stock des équipements (entrées et sorties). La fiche s’imprime sur le modèle DC.';
    const K = C && C.epiStock ? C.epiStock : P.epiStock();
    const k = el.querySelector('.kpis');
    if (k) k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'Stock EPI', value: f(U.sum(K.rows.filter(r => r.statut !== 'à saisir').map(r => Math.max(0, r.stock)))), sub: K.aCommander.length + ' article(s) à commander', tone: K.aCommander.some(r => r.statut === 'RUPTURE') ? 'red' : (K.aCommander.length ? 'orange' : '') }));
    const bar = el.querySelector('.tabs');
    if (!bar) return;
    bar.querySelectorAll('.tab').forEach(b => { if (propre) b.classList.remove('on'); });
    for (const [id, lab] of [['stock', 'Stock (' + K.rows.length + ')'], ['mvts', 'Entrées et sorties']]) {
      const b = document.createElement('button'); b.className = 'tab' + (t === id ? ' on' : ''); b.dataset.tab = id; b.textContent = lab;
      b.onclick = () => { P.epiTab = id; App.render(); };
      bar.appendChild(b);
    }
    if (!propre) return;
    // Remplace le contenu sous les onglets
    let x = bar.nextSibling; while (x) { const nx = x.nextSibling; x.remove(); x = nx; }
    const body = document.createElement('div'); bar.after(body);
    const tool = P.card(body, null, 'epi-tool');
    tool.innerHTML = `<div class="toolbar"><button class="btn primary" data-in>${UI.lu('package-plus')} Entrée</button><button class="btn" data-out>${UI.lu('package-minus')} Sortie hors fiche</button><button class="btn" data-inv>${UI.lu('list-checks')} Inventaire</button><button class="btn" data-pr>${UI.lu('printer')} Imprimer l’état du stock</button>${K.rows.length ? '' : `<button class="btn" data-cat>${UI.lu('plus')} Ajouter le catalogue de base</button>`}
      <span class="help">Stock suivi depuis le ${S.param('epi_stock_depuis', '') ? esc(U.fmtDate(S.param('epi_stock_depuis', ''))) : '(fixé au premier inventaire)'} · les fiches remises sortent du stock toutes seules.</span></div>
      ${K.orphelins.length ? `<p class="t-orange" style="border-left:3px solid;padding-left:8px">${K.orphelins.length} mouvement(s) sans article correspondant (${esc([...new Set(K.orphelins.map(o => o.equipement + (o.taille ? ' ' + o.taille : '')))].slice(0, 6).join(', '))}) : ajoute l’article et sa taille dans le stock.</p>` : ''}`;
    tool.querySelector('[data-in]').onclick = () => P.epiEntree();
    tool.querySelector('[data-out]').onclick = () => P.epiSortie();
    tool.querySelector('[data-inv]').onclick = () => P.epiInventaire();
    tool.querySelector('[data-pr]').onclick = () => { UI.printDoc('EPI · état du stock', P.epiStockHtml(), true); sansEntete(true); };
    const cat = tool.querySelector('[data-cat]'); if (cat) cat.onclick = () => P.epiAjouterCatalogue();
    if (t === 'stock') {
      const cfg = CFG.epiArticles(K);
      cfg.actions = [{ label: 'Entrée', icon: 'package-plus', title: 'Enregistrer une réception', run: o => P.epiEntree(o.id) }, { label: 'Sortie', icon: 'package-minus', title: 'Sortie hors fiche', run: o => P.epiSortie(o.id) }];
      UI.grid(P.section(body), cfg);
    } else {
      UI.grid(P.section(body), CFG.epiMouvements());
      if (K.FI.length) {
        const c = P.card(body, 'Sorties par les fiches de dotation (' + K.FI.length + ')', 'epi-fi');
        c.innerHTML = `<table class="mini-t">${K.FI.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60).map(m => `<tr class="link" data-dot="${m.dotId}"><td class="nowrap">${esc(U.fmtDate(m.date))}</td><td><b>${esc(m.equipement)}</b>${m.taille ? ' · ' + esc(m.taille) : ''}</td><td class="num">${f(m.quantite)}</td><td>${esc(m.beneficiaire || '')}</td><td class="muted">${esc(m.numero || '')}</td></tr>`).join('')}</table>`;
        c.querySelectorAll('[data-dot]').forEach(r => r.onclick = () => { P.epiTab = 'achats'; App.go('epi', { table: 'epi_dotations', id: Number(r.dataset.dot) }); });
      }
    }
  };

  // Une dotation passée à « Remis » sans stock suffisant : avertissement (la saisie reste possible)
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const res = await up0.apply(this, arguments);
    if (t === 'epi_dotations' && patch && ['Remis', 'Fiche signée'].includes(patch.statut)) setTimeout(() => {
      try { const K = P.epiStock(); const neg = K.rows.filter(r => r.statut === 'RUPTURE' && r.stock < 0); if (neg.length) UI.toast('Stock EPI négatif : ' + neg.map(r => r.row.equipement + (r.row.taille ? ' ' + r.row.taille : '')).join(', ') + '. Enregistre l’entrée correspondante.', 'err'); } catch (e) { }
    }, 100);
    return res;
  };

  // ================= MENU : EPI dans Moyens généraux =================
  let item = null;
  for (const g of App.MENU || []) { const k = g.items.findIndex(i => i[0] === 'epi'); if (k >= 0) item = g.items.splice(k, 1)[0]; }
  item = item || ['epi', 'EPI', 'hard-hat'];
  item[1] = 'EPI';
  const gM = (App.MENU || []).find(x => x.group === 'Moyens généraux');
  if (gM) { const k = gM.items.findIndex(i => i[0] === 'informatique'); gM.items.splice(k >= 0 ? k + 1 : gM.items.length, 0, item); }
  if (App.CREER) {
    for (const g of App.CREER) { const k = (g[1] || []).findIndex(x => /dotation EPI/i.test(x[0])); if (k >= 0 && g[0] !== 'Moyens généraux') { const it = g[1].splice(k, 1)[0]; const cg = App.CREER.find(x => x[0] === 'Moyens généraux'); if (cg) cg[1].push(it); } }
    const cg = App.CREER.find(x => x[0] === 'Moyens généraux'); if (cg) cg[1].push(['Entrée d’EPI en stock', 'package-plus', () => { App.go('epi'); setTimeout(() => P.epiEntree(), 300); }]);
  }
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => t === 'epi_dotations' ? 'Dotations EPI' : (t === 'epi_articles' ? 'Stock EPI' : (t === 'epi_mouvements' ? 'Mouvements EPI' : n0(t))); }
  const badge0 = App.badge;
  App.badge = (id, C) => { if (id !== 'epi') return badge0(id, C); const b = badge0(id, C) || [0, '']; const k = C.epiStock ? C.epiStock.aCommander.length : 0; return [U.n0(b[0]) + k, b[1] || 'orange']; };
  const go0 = App.go;
  App.go = function (page, hl) { if (page === 'epi' && hl && hl.table) P.epiTab = hl.table === 'epi_articles' ? 'stock' : (hl.table === 'epi_mouvements' ? 'mvts' : (hl.table === 'epi_dotations' ? 'achats' : P.epiTab)); return go0.apply(this, arguments); };
})(window);
