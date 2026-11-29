// v60 (02/11, 23:39) : demande et transmission des fournitures, au modèle de l’utilisateur
// (« FICHE DE DEMANDE DES FOURNITURES » REF DC/AD/FDF et « FICHE DE TRANSMISSION DES FOURNITURES » REF DC/AD/FTF,
// version 01 du 29/07/2026 : A4 paysage, les deux fiches côte à côte, 10 lignes, visas).
// Circuit : la direction remplit la demande (visa du chef d’unité) → l’AD transmet → chaque quantité reçue
// est une sortie de stock pour cette direction (colonne « Direction ou département ») et vient en déduction
// de ses besoins annuels. Onglet « Demandes des unités » dans Achats.
// Ajouts au modèle : n° de la demande, ligne Observations, « Demandé par » sur la demande,
// « Reçu par (nom, date, signature) » sur la transmission (émargement prévu par la procédure, art. 34).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, n = s => (U.norm ? U.norm(s) : String(s || '').toLowerCase().trim());
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const auj = () => U.iso(U.todayReal());

  const PRM = [
    { cle: 'fdf_ref_demande', libelle: 'Fiche de demande des fournitures : référence (l’année est ajoutée)', def: 'DC/AD/FDF/', type: 'text' },
    { cle: 'fdf_ref_transmission', libelle: 'Fiche de transmission des fournitures : référence (l’année est ajoutée)', def: 'DC/AD/FTF/', type: 'text' },
    { cle: 'fdf_version', libelle: 'Fiches demande et transmission : version', def: 'Version 01 du 29/07/2026', type: 'text' },
    { cle: 'fdf_lignes', libelle: 'Fiches demande et transmission : nombre de lignes', def: 10, type: 'number' },
    { cle: 'fdf_nb', libelle: 'Fiche de transmission : note de bas de page', def: 'NB : Chaque unité réceptrice émarge la présente fiche au moment de l’entrée en possession de ses fournitures.', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => t === 'demandes_fournitures' ? 'Demandes de fournitures' : n0(t); }
  if (P.SAISIES && !P.SAISIES.includes('demandes_fournitures')) P.SAISIES.push('demandes_fournitures');

  const STATUTS = ['Demandée', 'Transmise', 'Transmise en partie', 'Refusée'];
  const lignesDe = d => { try { const x = JSON.parse(d.lignes || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  const unites = () => (P.unitesListe ? P.unitesListe() : []);
  const numero = date => { const y = String(date || auj()).slice(0, 4); const nb = S.all('demandes_fournitures').filter(d => String(d.numero || '').endsWith('/' + y)).length + 1; return String(nb).padStart(3, '0') + '/' + y; };

  // ---------- Saisie d’une demande ----------
  P.demandeFournitures = async function (id) {
    const d = id ? S.get('demandes_fournitures', id) : null;
    const L0 = d ? lignesDe(d) : [];
    const nb = Math.max(Number(prm('fdf_lignes')) || 10, L0.length);
    const arts = S.all('stock_articles').map(a => a.designation).filter(Boolean);
    const html = `<datalist id="fdf_arts">${arts.map(a => `<option value="${esc(a)}">`).join('')}</datalist><datalist id="fdf_un">${unites().map(a => `<option value="${esc(a)}">`).join('')}</datalist>
      <div class="fdf-top"><label class="fld"><span>Unité (direction ou département)</span><input list="fdf_un" id="fdf_u" value="${esc(d ? d.unite || '' : '')}"></label>
      <label class="fld"><span>Date</span><input type="date" id="fdf_d" value="${esc(d ? d.date || auj() : auj())}"></label>
      <label class="fld"><span>Demandeur</span><input id="fdf_p" value="${esc(d ? d.demandeur || '' : '')}"></label></div>
      <table class="evlist fdf-saisie"><thead><tr><th>N°</th><th>Désignation</th><th>Référence</th><th>Quantité</th><th>Unité de mesure</th><th>En stock</th></tr></thead><tbody>
      ${Array.from({ length: nb }, (x, i) => { const l = L0[i] || {}; return `<tr data-i="${i}"><td class="r">${i + 1}</td><td><input list="fdf_arts" data-k="article" value="${esc(l.article || '')}"></td><td><input data-k="reference" value="${esc(l.reference || '')}"></td><td><input type="number" min="0" step="any" data-k="qte" value="${esc(l.qte ?? '')}" style="width:80px"></td><td><input data-k="um" value="${esc(l.um || '')}" style="width:90px"></td><td class="r fdf-st"></td></tr>`; }).join('')}</tbody></table>`;
    let lu = null;
    const stock = a => { const C = App.C; const o = C && C.stock && (C.stock.articles || []).find && (C.stock.articles || []).find(x => x.row && n(x.row.designation) === n(a)); return o && o.actuel !== undefined ? o.actuel : null; };
    const v = await UI.modal(d ? 'Demande de fournitures n° ' + (d.numero || '') : 'Nouvelle demande de fournitures', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer et imprimer', value: 'imp' }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => {
      const lire = () => { lu = { unite: ov.querySelector('#fdf_u').value.trim(), date: ov.querySelector('#fdf_d').value || auj(), demandeur: ov.querySelector('#fdf_p').value.trim(), lignes: [...ov.querySelectorAll('tr[data-i]')].map(tr => { const o = {}; tr.querySelectorAll('[data-k]').forEach(i => { o[i.dataset.k] = i.value.trim(); }); o.qte = U.num(String(o.qte).replace(',', '.')); const st = stock(o.article); tr.querySelector('.fdf-st').textContent = o.article ? (st === null ? 'hors stock' : f(st)) : ''; return o; }).filter(o => o.article) }; };
      ov.addEventListener('input', lire, true); lire();
    } });
    if (!v || !lu) return null;
    if (!lu.unite) { UI.toast('Indique l’unité qui demande', 'warn'); return null; }
    if (!lu.lignes.length) { UI.toast('Ajoute au moins un article', 'warn'); return null; }
    // garder les quantités déjà reçues
    lu.lignes.forEach(l => { const ex = L0.find(x => n(x.article) === n(l.article)); if (ex && ex.recu !== undefined) l.recu = ex.recu; });
    const row = { unite: lu.unite, date: lu.date, demandeur: lu.demandeur || null, lignes: JSON.stringify(lu.lignes) };
    let rid = id;
    if (d) await S.update('demandes_fournitures', id, row);
    else { const r = await S.insert('demandes_fournitures', Object.assign({ numero: numero(lu.date), statut: 'Demandée', ordre: S.all('demandes_fournitures').length + 1 }, row)); rid = typeof r === 'object' && r ? r.id : r; }
    UI.toast('Demande enregistrée', 'ok'); App.render();
    if (v === 'imp') P.demandeFournituresImprimer(rid);
    return rid;
  };

  // ---------- Transmission : quantités reçues → sorties de stock pour l’unité ----------
  P.demandeFournituresTransmettre = async function (id) {
    const d = S.get('demandes_fournitures', id); if (!d) return;
    const L1 = lignesDe(d);
    const html = `<p class="help">Indique ce que l’unité reçoit. Chaque quantité devient une sortie de stock pour <b>${esc(d.unite || '')}</b> (référence ${esc(prm('fdf_ref_transmission'))}${esc(d.numero || '')}). Les quantités déjà transmises ne sont pas ressorties.</p>
      <label class="fld"><span>Date de transmission</span><input type="date" id="fdt_d" value="${auj()}"></label>
      <table class="evlist"><thead><tr><th>N°</th><th>Désignation</th><th class="num">Demandée</th><th class="num">Déjà reçue</th><th>Reçue maintenant</th></tr></thead><tbody>
      ${L1.map((l, i) => `<tr><td class="r">${i + 1}</td><td><b>${esc(l.article)}</b></td><td class="num">${f(l.qte)}</td><td class="num">${f(l.recu || 0)}</td><td><input type="number" min="0" step="any" data-i="${i}" value="${Math.max(0, (U.num(l.qte) || 0) - (U.num(l.recu) || 0))}" style="width:90px"></td></tr>`).join('')}</tbody></table>`;
    let lu = null;
    const v = await UI.modal('Transmettre la demande n° ' + (d.numero || ''), html, [{ label: 'Annuler', value: null }, { label: 'Transmettre', value: 1, primary: true }], { wide: true, onOpen: ov => { const lire = () => { lu = { date: ov.querySelector('#fdt_d').value || auj(), q: [...ov.querySelectorAll('[data-i]')].map(i => U.num(String(i.value).replace(',', '.')) || 0) }; }; ov.addEventListener('input', lire, true); lire(); } });
    if (!v || !lu) return;
    const ref = prm('fdf_ref_transmission') + (d.numero || '');
    let nbS = 0;
    await S.undoable('Transmission ' + ref, async () => {
      for (let i = 0; i < L1.length; i++) {
        const q = lu.q[i]; if (!(q > 0)) continue;
        await S.insert('stock_mouvements', { date: lu.date, article: L1[i].article, sens: 'Sortie', quantite: q, unite: d.unite, pour_qui: d.demandeur || d.unite, reference: ref, note: 'Fiche de transmission des fournitures' });
        L1[i].recu = (U.num(L1[i].recu) || 0) + q; nbS++;
      }
      const tout = L1.every(l => (U.num(l.recu) || 0) >= (U.num(l.qte) || 0));
      await S.update('demandes_fournitures', id, { lignes: JSON.stringify(L1), statut: nbS ? (tout ? 'Transmise' : 'Transmise en partie') : d.statut, transmis_le: nbS ? lu.date : d.transmis_le });
    });
    UI.toast(nbS + ' sortie(s) de stock pour ' + d.unite, 'ok'); App.render();
    if (nbS && await UI.confirm('Fiche de transmission', 'Imprimer la fiche à faire émarger par l’unité ?')) P.demandeFournituresImprimer(id);
  };

  // ---------- Impression au modèle (deux fiches côte à côte) ----------
  const fiche = (titre, ref, d, entetes, lignes, visas, nb) => {
    const y = String(d.date || auj()).slice(0, 4), N = Math.max(Number(prm('fdf_lignes')) || 10, lignes.length);
    return `<div class="fdf-f">
      <table class="fdf-h"><tr><td rowspan="3" class="fdf-logo"><img src="img/logo-dc.png" alt=""></td><td rowspan="3" class="fdf-fi">FICHE</td><td>REF : ${esc(ref + y)}</td></tr><tr><td>${esc(prm('fdf_version'))}</td></tr><tr><td>Page 1/1</td></tr></table>
      <div class="fdf-t">${esc(titre)}</div>
      <p class="fdf-u">${esc(entetes[0])} : <b>${esc(d.unite || '')}</b><span>Date : <b>${esc(U.fmtDate(entetes[1]) || '')}</b></span></p>
      <p class="fdf-n">N° ${esc(d.numero || '')}${d.demandeur ? ' · ' + esc(d.demandeur) : ''}</p>
      <table class="fdf-tb"><thead><tr><th>N°</th><th>Désignation</th><th>Référence</th>${entetes.slice(2).map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
      ${Array.from({ length: N }, (x, i) => { const l = lignes[i]; return `<tr><td class="c">${i + 1}</td><td>${l ? esc(l[0]) : ''}</td><td>${l ? esc(l[1]) : ''}</td><td class="c">${l ? esc(l[2]) : ''}</td><td class="c">${l ? esc(l[3]) : ''}</td></tr>`; }).join('')}</tbody></table>
      <p class="fdf-o">Observations : ${d.note ? '<b>' + esc(d.note) + '</b>' : '<span class="fdf-pt"></span>'}</p>
      <p class="fdf-v">Validation :</p>
      <table class="fdf-vi"><tr>${visas.map(v => `<td>${esc(v)}</td>`).join('')}</tr><tr>${visas.map(() => '<td class="fdf-sig"></td>').join('')}</tr></table>
      ${nb ? `<p class="fdf-nb">${esc(nb)}</p>` : ''}</div>`;
  };
  P.demandeFournituresHtml = function (id) {
    const d = S.get('demandes_fournitures', id) || {}; const L1 = lignesDe(d);
    const dem = fiche('FICHE DE DEMANDE DES FOURNITURES', prm('fdf_ref_demande'), d, ['Unité', d.date, 'Quantité', 'Unité de mesure'], L1.map(l => [l.article, l.reference || '', f(l.qte), l.um || '']), ['Demandé par (nom et signature)', 'Visa Chef d’Unité'], '');
    const tr = fiche('FICHE DE TRANSMISSION DES FOURNITURES', prm('fdf_ref_transmission'), d, ['Unité réceptrice', d.transmis_le || '', 'Quantité Demandée', 'Quantité Reçue'], L1.map(l => [l.article, l.reference || '', f(l.qte), l.recu ? f(l.recu) : '']), ['Visa Attaché de Direction', 'Visa Chef d’Unité', 'Reçu par (nom, date, signature)'], prm('fdf_nb'));
    return `<div class="fdf">${dem}${tr}</div>`;
  };
  P.demandeFournituresImprimer = function (id) {
    const d = S.get('demandes_fournitures', id); if (!d) return;
    UI.printDoc('Demande et transmission des fournitures ' + (d.numero || ''), P.demandeFournituresHtml(id), true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('fdf-print');
  };

  // ---------- Tableau ----------
  CFG.demandesFournitures = () => ({
    id: 'demandes_fournitures', table: 'demandes_fournitures', title: 'Demandes des unités', canAdd: false,
    rows: () => S.all('demandes_fournitures').map(r => ({ row: r, id: r.id, L: lignesDe(r) })).sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || '')) || b.id - a.id),
    statusKey: o => o.row.statut,
    help: 'La direction ou le département demande (visa du chef d’unité), l’AD transmet : chaque quantité reçue sort du stock pour cette unité et compte dans ses besoins annuels.',
    columns: [
      { key: 'numero', label: 'N°', width: 80, cellCls: 'strong' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'unite', label: 'Unité', width: 170, combo: true, options: () => unites() },
      { key: 'demandeur', label: 'Demandeur', width: 130 },
      { key: 'articles', label: 'Articles demandés', calc: true, width: 280, get: o => o.L.map(l => l.article + ' × ' + f(l.qte)).join(' · ') },
      { key: 'recus', label: 'Reçu', calc: true, get: o => { const a = U.sum(o.L.map(l => U.num(l.recu) || 0)), b = U.sum(o.L.map(l => U.num(l.qte) || 0)); return b ? f(a) + ' / ' + f(b) : ''; } },
      { key: 'statut', label: 'Statut', options: STATUTS, status: true },
      { key: 'transmis_le', label: 'Transmise le', type: 'date' },
      { key: 'actions_fdf', label: '', calc: true, noTotal: true, width: 250, get: () => '', render: o => `<button class="mini" data-fdf-m="${o.id}">Modifier</button> <button class="mini primary" data-fdf-t="${o.id}">Transmettre</button> <button class="mini" data-fdf-p="${o.id}">Imprimer</button>` },
      { key: 'note', label: 'Note', type: 'longtext', width: 140 }
    ]
  });
  const brancher = root => {
    root.querySelectorAll('[data-fdf-m]').forEach(b => b.onclick = e => { e.stopPropagation(); P.demandeFournitures(Number(b.dataset.fdfM)); });
    root.querySelectorAll('[data-fdf-t]').forEach(b => b.onclick = e => { e.stopPropagation(); P.demandeFournituresTransmettre(Number(b.dataset.fdfT)); });
    root.querySelectorAll('[data-fdf-p]').forEach(b => b.onclick = e => { e.stopPropagation(); P.demandeFournituresImprimer(Number(b.dataset.fdfP)); });
  };

  // ---------- Onglet « Demandes des unités » dans Achats ----------
  const ach0 = P.achats;
  P.achats = function (el) {
    const ici = P.achTab === 'demandes';
    if (ici) P.achTab = '__demandes';
    let out; try { out = ach0.apply(this, arguments); } finally { if (ici) P.achTab = 'demandes'; }
    const bar = el.querySelector('.section.tabs');
    const nbA = S.all('demandes_fournitures').filter(d => !/^transmise$|refus/i.test(d.statut || '')).length;
    if (bar && !bar.querySelector('[data-tab="demandes"]')) {
      const b = document.createElement('button'); b.className = 'tab' + (ici ? ' on' : ''); b.dataset.tab = 'demandes';
      b.innerHTML = UI.lu('hand-helping') + ' Demandes des unités' + (nbA ? ' (' + nbA + ')' : '');
      b.onclick = () => { P.achTab = 'demandes'; App.render(); };
      const ref = bar.querySelector('[data-tab="annuel"]') || bar.querySelector('[data-tab="besoins"]'); if (ref) ref.after(b); else bar.appendChild(b);
      if (ici) bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    }
    if (!ici) return out;
    const body = el.querySelector('.section.tab-body'); if (!body) return out;
    body.innerHTML = '';
    const t = P.section(body, 'toolbar ach-tb');
    t.innerHTML = `<button class="btn primary" data-n>${UI.lu('plus')} Nouvelle demande</button><button class="btn" data-v>${UI.lu('printer')} Fiche vierge (demande et transmission)</button>`;
    t.querySelector('[data-n]').onclick = () => P.demandeFournitures();
    t.querySelector('[data-v]').onclick = () => { UI.printDoc('Demande et transmission des fournitures', `<div class="fdf">${fiche('FICHE DE DEMANDE DES FOURNITURES', prm('fdf_ref_demande'), {}, ['Unité', '', 'Quantité', 'Unité de mesure'], [], ['Demandé par (nom et signature)', 'Visa Chef d’Unité'], '')}${fiche('FICHE DE TRANSMISSION DES FOURNITURES', prm('fdf_ref_transmission'), {}, ['Unité réceptrice', '', 'Quantité Demandée', 'Quantité Reçue'], [], ['Visa Attaché de Direction', 'Visa Chef d’Unité', 'Reçu par (nom, date, signature)'], prm('fdf_nb'))}</div>`, true); const z = document.getElementById('printzone'); if (z) z.classList.add('fdf-print'); };
    const g = P.section(body);
    UI.grid(g, CFG.demandesFournitures());
    brancher(g);
    return out;
  };
  // Après un tri ou un filtre, le tableau est redessiné : on rebranche les boutons
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) { const r = grid0.apply(this, arguments); if (cfg && cfg.id === 'demandes_fournitures') setTimeout(() => brancher(container), 0); return r; };
  // Le menu « Créer » et la recherche ouvrent le bon onglet
  const go0 = App.go;
  App.go = function (page, hl) { const t = page === 'achats' && hl ? ({ demandes_fournitures: 'demandes', besoins_annuels: 'annuel' })[hl.table] : null; const r = go0.apply(this, arguments); if (t && P.achTab !== t) { P.achTab = t; App.render(); } return r; };
})(window);
