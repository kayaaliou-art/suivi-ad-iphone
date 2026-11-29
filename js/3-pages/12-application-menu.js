// Application : menu, navigation, recherche, démarrage.
(function (G) {
  const App = {};
  const esc = U.esc;
  App.MENU = [
    { group: null, items: [['accueil', 'Accueil', 'home'], ['urgences', 'Urgences', 'alert'], ['priorite', 'Priorité absolue', 'flag']] },
    { group: 'Études & Projets', items: [['projets', 'Suivi Projets & Études', 'folder'], ['bc', 'Bons de commande', 'doc'], ['historique', 'Historique des points', 'clock']] },
    { group: 'Finances', items: [['factures', 'Factures Siège & PDG', 'bill'], ['acf', 'ACF', 'stamp'], ['pdg', 'Compte PDG (Missions)', 'wallet'], ['versements', 'Versements bancaires/Mobiles', 'bank']] },
    { group: 'Moyens généraux', items: [['parc', 'Parc automobile', 'car'], ['stock', 'Stock fournitures', 'box'], ['contrats', 'Contrats', 'pen'], ['prestataires', 'Prestataires', 'truck'], ['flotte', 'Flotte DC', 'smartphone'], ['dossiers', 'Dossiers', 'list'], ['taches', 'Tâches récurrentes', 'repeat']] },
    { group: 'PDG', items: [['docs_pdg', 'Docs Important', 'folder-open'], ['personnel', 'Chauffeurs et personnel', 'users']] },
    { group: 'Pilotage', items: [['indicateurs', 'Indicateurs', 'chart'], ['contacts', 'Contacts', 'user']] },
    { group: 'Système', items: [['parametres', 'Paramètres', 'gear'], ['donnees', 'Données et sauvegardes', 'db'], ['aide', 'Mode d’emploi', 'help']] }
  ];
  const ICONS = {
    home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', alert: 'M12 3l10 18H2zM12 10v5M12 18v.5', flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
    folder: 'M3 6h6l2 2h10v11H3z', doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', stamp: 'M8 3h8v6l3 4H5l3-4zM5 17h14v3H5z', wallet: 'M3 7h17v12H3zM3 7l13-3v3M16 13h2',
    bank: 'M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18', car: 'M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M7 13h.5M16.5 13h.5',
    box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', pen: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', list: 'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
    repeat: 'M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L7 9 5 8.5 4 11.5l2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
    db: 'M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0zM4 6c0 2 16 2 16 0M4 12c0 2 16 2 16 0', help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17v.5'
  };
  // Menu : icônes Lucide (libres, licence ISC) ; anciens tracés gardés en secours
  const LMAP = { home: 'house', alert: 'triangle-alert', flag: 'flag', folder: 'folder-kanban', doc: 'file-text', clock: 'history', bill: 'receipt', stamp: 'stamp', wallet: 'wallet', bank: 'landmark', car: 'car', box: 'package', pen: 'signature', list: 'folder-open', repeat: 'repeat', chart: 'chart-column', user: 'contact', gear: 'settings', db: 'database', help: 'circle-help' };
  App.icon = n => (G.LUCIDE && G.LUCIDE[LMAP[n] || n]) ? UI.lu(LMAP[n] || n) : `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`;
  App.pageIcon = id => { for (const g of App.MENU) for (const it of g.items) if (it[0] === id) return App.icon(it[2]); return ''; };
  App.title = id => { for (const g of App.MENU) for (const it of g.items) if (it[0] === id) return it[1]; return id; };

  App.badge = function (id, C) {
    switch (id) {
      case 'urgences': return [C.nbUrgences, 'red'];
      case 'priorite': return [C.nbPriorites, 'red'];
      case 'projets': return [C.counts.nbMaj + C.counts.nbBloq, C.counts.nbBloq ? 'red' : 'orange'];
      case 'factures': { const n = C.factures.filter(o => o.statut === 'EN RETARD').length; return [n, 'red']; }
      case 'versements': { const n = C.versements.engagements.filter(e => e.statut === 'EN RETARD' || e.statut === 'bientôt').length; return [n, C.versements.enRetard ? 'red' : 'orange']; }
      case 'parc': { const n = C.vehicules.filter(o => o.jours !== null && o.jours !== undefined && o.jours <= C.P.jRenouv).length; return [n, 'red']; }
      case 'stock': return [C.stock.urgent, 'red'];
      case 'pdg': return [C.pdg.aChiffrer + (C.pdg.relance && C.pdg.relance <= C.today && C.pdg.soldeSigne > 0 ? 1 : 0), 'orange'];
      case 'acf': return [C.acf.statut === 'EN RETARD' || C.acf.statut === 'bientôt' ? 1 : 0, C.acf.statut === 'EN RETARD' ? 'red' : 'orange'];
      case 'taches': { const n = C.taches.filter(o => o.statut === 'À FAIRE' || o.statut === 'EN RETARD').length; return [n, 'orange']; }
      case 'contrats': { const n = C.contrats.filter(o => ['EXPIRÉ', 'RENOUVELER'].includes(o.statut)).length; return [n, 'red']; }
      case 'dossiers': { const n = C.dossiers.filter(o => o.statut === 'EN RETARD').length; return [n, 'red']; }
      case 'indicateurs': return [C.sousCible, 'orange'];
      default: return [0, ''];
    }
  };

  App.renderNav = function () {
    const C = App.C;
    const nav = document.getElementById('nav');
    nav.innerHTML = App.MENU.map(g => (g.group ? `<div class="nav-g">${esc(g.group)}</div>` : '') + g.items.map(([id, label, ic]) => {
      const [n, tone] = App.badge(id, C);
      return `<a class="nav-i ${App.page === id ? 'on' : ''}" href="#/${id}" data-id="${id}">${App.icon(ic)}<span>${esc(label)}</span>${n ? `<b class="pill ${tone}">${n}</b>` : ''}</a>`;
    }).join('')).join('');
  };

  App.go = function (page, hl) {
    UI.highlight = hl ? Object.assign({ scroll: true }, hl) : null;
    if (hl) { for (const st of UI.gridState.values()) if (st && typeof st === 'object' && 'q' in st) { st.q = ''; st.status = ''; } }
    if (location.hash === '#/' + page) App.render(); else location.hash = '#/' + page;
  };

  App.render = function () {
    App.C = L.compute();
    const page = (location.hash.replace(/^#\//, '') || 'accueil').split('?')[0];
    App.page = Pages[page] ? page : 'accueil';
    App.renderNav();
    const T = App.C.today;
    document.getElementById('today').innerHTML = esc(U.fmtDateLong(T)); // « point des projets le … » retiré (10/11)
    document.getElementById('user').textContent = App.session && App.session.user ? App.session.user + (App.session.role === 'admin' ? ' · admin' : '') : S.param('utilisateur', 'Utilisateur');
    const ub = document.getElementById('urgbtn');
    ub.className = 'urgbtn ' + (App.C.nbUrgences ? 'red' : 'green');
    ub.innerHTML = App.C.nbUrgences ? `⚠ ${App.C.nbUrgences} urgence${App.C.nbUrgences > 1 ? 's' : ''}` : '✓ Aucune urgence';
    const main = document.getElementById('main');
    const same = App.lastPage === App.page;
    const fitted = same ? [...main.querySelectorAll('.grid-scroll')].map(x => x.style.maxHeight) : [];
    const scroll = same ? main.scrollTop : 0;
    // Positions des barres de défilement internes, pour ne pas faire bouger l'écran
    const inner = same ? [...main.querySelectorAll('.grid-scroll')].map(x => [x.scrollTop, x.scrollLeft]) : [];
    UI.clearCharts();
    main.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'page page-' + App.page;
    main.appendChild(wrap);
    try { Pages[App.page](wrap, App.C); }
    catch (e) { console.error(e); wrap.innerHTML = `<div class="card"><h2>Erreur d’affichage</h2><pre>${esc(e.stack || e)}</pre></div>`; }
    main.querySelectorAll('.grid-scroll').forEach((x, i) => { if (fitted[i]) x.style.maxHeight = fitted[i]; });
    App.fitGrids();
    App.autoFont();
    if (!(UI.highlight && UI.highlight.justScrolled)) {
      main.querySelectorAll('.grid-scroll').forEach((x, i) => { if (inner[i]) { x.scrollTop = inner[i][0]; x.scrollLeft = inner[i][1]; } });
      main.scrollTop = scroll;
    }
    if (UI.highlight) UI.highlight.justScrolled = false;
    UI.resumeEdit();
    document.title = App.title(App.page) + ' · SUIVI ATTACHÉ(E) DE DIRECTION';
    App.lastPage = App.page;
  };

  // Ajuste la hauteur des tableaux à la fenêtre : la barre de défilement horizontale reste visible.
  App.fitGrids = function () {
    const main = document.getElementById('main');
    const mr = main.getBoundingClientRect();
    const padB = parseFloat(getComputedStyle(main).paddingBottom) || 0;
    main.querySelectorAll('.grid-wrap > .grid-scroll').forEach(sc => {
      const wrap = sc.parentElement;
      const foot = wrap.querySelector('.grid-foot');
      const below = (foot ? foot.offsetHeight : 0) + 18;
      const top = sc.getBoundingClientRect().top - mr.top + main.scrollTop; // position dans la page
      let h = mr.height - top - below - Math.min(padB, 12);
      if (h < 300) h = mr.height - below - (wrap.querySelector('.grid-tools') ? wrap.querySelector('.grid-tools').offsetHeight : 0) - 40;
      sc.style.maxHeight = Math.max(200, Math.floor(h)) + 'px';
      // Police agrandie seulement si le tableau tient en largeur
      const t = sc.querySelector('table.grid');
      if (t) { t.classList.add('tz'); if (sc.scrollWidth > sc.clientWidth + 1) t.classList.remove('tz'); }
    });
  };
  window.addEventListener('resize', () => { if (App.C) { App.fitGrids(); App.autoFont(); } });
  // Police plus grande quand la page tient entière à l'écran (pas de barre de défilement)
  App.fits = function () {
    const main = document.getElementById('main');
    if (main.scrollHeight > main.clientHeight + 1 || main.scrollWidth > main.clientWidth + 1) return false;
    for (const sc of main.querySelectorAll('.grid-scroll')) if (sc.scrollWidth > sc.clientWidth + 1 || sc.scrollHeight > sc.clientHeight + 1) return false;
    return true;
  };
  App.autoFont = function () {
    const wrap = document.querySelector('#main .page');
    if (!wrap || S.param('police_auto', 'oui') !== 'oui') return;
    wrap.classList.remove('big');
    App.fitGrids();
    if (!App.fits()) return;
    wrap.classList.add('big');
    App.fitGrids();
    if (!App.fits()) { wrap.classList.remove('big'); App.fitGrids(); }
  };

  // ---------- Zoom de tout le logiciel ----------
  App.zoom = 1;
  App.applyZoom = function (z, save) {
    z = Math.round(Math.max(0.5, Math.min(1.75, z)) * 100) / 100;
    App.zoom = z;
    document.documentElement.classList.toggle('zsmall', z < 0.95);
    if (API.host === 'windows') API.call({ op: 'zoom', value: z }).catch(() => { });
    else document.documentElement.style.zoom = z;
    const zv = document.getElementById('zval');
    if (zv) zv.textContent = Math.round(z * 100) + ' %';
    if (save) S.setParam('zoom', String(z), 'Zoom de l’affichage');
    setTimeout(() => { if (App.C) { App.fitGrids(); App.autoFont(); } }, 60);
  };
  App.onHostZoom = function (z) { // Ctrl + molette dans la fenêtre Windows
    App.zoom = z;
    document.documentElement.classList.toggle('zsmall', z < 0.95);
    const zv = document.getElementById('zval');
    if (zv) zv.textContent = Math.round(z * 100) + ' %';
  };
  // Zoom pour que le tableau le plus large de la page tienne en entier dans la largeur
  App.fitZoomFor = function (root) {
    const scs = [...root.querySelectorAll('.grid-scroll')];
    if (!scs.length) return null;
    const sc = scs.reduce((a, b) => (b.scrollWidth - b.clientWidth > a.scrollWidth - a.clientWidth ? b : a));
    const need = sc.scrollWidth, have = sc.clientWidth;
    const vw = document.documentElement.clientWidth;
    const overhead = vw - have;
    return Math.min(1.25, App.zoom * vw / (overhead + need + 4));
  };
  // Zoom d'ouverture : 85 % par défaut, réglable (clic sur le pourcentage)
  App.initialZoom = function () {
    const z = U.num(S.param('zoom_ouverture', '0.85')) || 0.85;
    App.applyZoom(z, false);
  };
  App.zoomDialog = async function () {
    const r = await UI.modal('Personnaliser le zoom', UI.formHtml([
      { key: 'now', label: 'Zoom maintenant (en %)', type: 'number', value: Math.round(App.zoom * 100), required: true, help: 'De 50 à 175. Les boutons − et + changent de 10 en 10.' },
      { key: 'open', label: 'Zoom à chaque ouverture du logiciel (en %)', type: 'number', value: Math.round((U.num(S.param('zoom_ouverture', '0.85')) || 0.85) * 100), required: true, help: '85 % conseillé sur un portable 15,4 pouces.' }
    ]) + '<div class="btn-row">' + [75, 85, 90, 100, 110].map(v => `<button type="button" class="chipbtn" data-zp="${v}">${v} %</button>`).join('') + '<button type="button" class="chipbtn" data-zfit>⤢ Ajuster au tableau de la page</button></div>',
      [{ label: 'Annuler', value: null }, { label: 'Appliquer', value: 'form', primary: true, validate: ov => {
        const f = UI.readForm(ov);
        if (f.now < 50 || f.now > 175) return UI.fieldError(ov, 'now', 'Choisis entre 50 et 175 %.');
        if (f.open < 50 || f.open > 175) return UI.fieldError(ov, 'open', 'Choisis entre 50 et 175 %.');
        return true;
      } }], { onOpen: ov => {
        ov.querySelectorAll('[data-zp]').forEach(b => b.onclick = () => { ov.querySelector('[name=now]').value = b.dataset.zp; });
        ov.querySelector('[data-zfit]').onclick = () => { const z = App.fitZoomFor(document.querySelector('#main .page')); if (z) ov.querySelector('[name=now]').value = Math.floor(z * 20) * 5; else UI.toast('Pas de tableau à ajuster sur cette page'); };
      } });
    if (!r) return;
    App.applyZoom(r.now / 100, false);
    if (Math.round(r.open) !== Math.round((U.num(S.param('zoom_ouverture', '0.85')) || 0.85) * 100)) await S.setParam('zoom_ouverture', String(r.open / 100), 'Zoom à l’ouverture');
    UI.toast('Zoom ' + Math.round(r.now) + ' % · à l’ouverture ' + Math.round(r.open) + ' %', 'ok');
  };
  App.printPage = function () {
    const wrap = document.querySelector('#main .page');
    if (wrap) UI.printNode(App.title(App.page), wrap);
  };

  // ---------- Recherche globale ----------
  App.searchIndex = function () {
    const C = App.C, idx = [];
    const add = (label, detail, page, table, id, extra) => { if (!U.isBlank(label)) idx.push({ label: String(label), detail: detail || '', page, table, id, txt: U.norm(label + ' ' + (detail || '') + ' ' + (extra || '')) }); };
    for (const g of App.MENU) for (const [id, label] of g.items) add(label, 'Ouvrir la page', id, null, null);
    for (const o of C.priorites) add(o.row.tache, 'Priorité · ' + (o.statut || ''), 'priorite', 'priorites', o.id, o.row.observations);
    for (const o of C.projets) add(o.row.nom, 'Projet · ' + [o.row.etape_minee, o.row.etape_commune, o.situation].filter(Boolean).join(' · '), 'projets', 'projets', o.id, [o.row.point_minee, o.row.point_commune, o.row.point_bloquant, o.row.prochaine_action].join(' '));
    for (const o of C.bc) add(o.row.projet, 'Bons de commande · ' + (o.situation || ''), 'bc', 'bons_commande', o.id, [o.row.eies_num, o.row.pb_num, o.row.eval_num, o.row.ai_num].join(' '));
    for (const o of C.factures) add((o.row.fournisseur || '') + ' · ' + (o.row.ligne || ''), 'Factures · ' + (o.statut || '') + (o.row.jour_limite ? ' · payer avant le ' + o.row.jour_limite : ''), 'factures', 'factures', o.id);
    for (const o of C.vehicules) add(o.row.nom, 'Parc automobile · ' + (o.row.immatriculation || '') + (o.piece ? ' · ' + o.piece + ' le ' + U.fmtDate(U.iso(o.prochaine)) : ''), 'parc', 'vehicules', o.id, o.row.immatriculation);
    for (const o of C.pdg.rows) add(o.row.libelle || o.row.type, 'Compte PDG (Missions) · ' + U.fmtDate(o.row.date) + ' · ' + (o.row.type || '') + ' · ' + U.fmtNum(o.row.montant) + ' FCFA', 'pdg', 'frais_pdg', o.id, [o.row.destination, o.row.reference, o.row.periode].join(' '));
    for (const o of C.versements.engagements) add((o.row.objet || '') + ' · ' + (o.row.banque || ''), 'Versements bancaires/Mobiles · ' + o.statut, 'versements', 'engagements_bancaires', o.id);
    for (const o of C.versements.rows) add((o.row.banque || '') + ' · ' + (o.row.objet || ''), 'Versement du ' + U.fmtDate(o.row.date) + ' · ' + U.fmtNum(o.row.montant) + ' FCFA', 'versements', 'versements', o.id, [o.row.reference, o.row.deposant, o.row.observations].join(' '));
    for (const o of C.taches) add(o.row.tache, 'Tâche récurrente · ' + (o.row.frequence || '') + ' · ' + (o.statut || ''), 'taches', 'taches', o.id, [o.row.rubrique, o.row.detail].join(' '));
    for (const o of C.dossiers) add(o.row.tache, 'Dossier · ' + (o.statut || ''), 'dossiers', 'dossiers', o.id, o.row.note);
    for (const o of C.contrats) add(o.row.objet, 'Contrat · ' + (o.row.prestataire || '') + ' · ' + (o.statut || ''), 'contrats', 'contrats', o.id, o.row.note);
    for (const o of C.stock.articles) add(o.row.designation, 'Stock · ' + (o.statut || '') + ' · ' + U.fmtNum(o.actuel) + ' en stock', 'stock', 'stock_articles', o.id, o.row.categorie);
    for (const r of S.all('contacts')) add(r.nom, 'Contact · ' + [r.role, r.telephone].filter(Boolean).join(' · '), 'contacts', 'contacts', r.id, [r.rubrique, r.email].join(' '));
    for (const p of C.pdg.tablePeriodes) add(p.row.nom, 'Période des frais du PDG · ' + (p.row.statut || ''), 'pdg', 'periodes_pdg', p.id);
    return idx;
  };
  App.search = function (q) {
    const n = U.norm(q);
    if (!n) return [];
    const words = n.split(/\s+/).filter(Boolean);
    const idx = App.searchIndex();
    const res = [];
    for (const it of idx) {
      if (!words.every(w => it.txt.includes(w))) continue;
      const lab = U.norm(it.label);
      const rank = lab.startsWith(n) ? 0 : (lab.split(/[\s·\-(]+/).some(w => w.startsWith(words[0])) ? 1 : (lab.includes(n) ? 2 : 3));
      res.push(Object.assign({ rank }, it));
    }
    res.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, 'fr'));
    return res.slice(0, 60);
  };
  function setupSearch() {
    const inp = document.getElementById('q'), box = document.getElementById('qres');
    let sel = -1, items = [];
    const close = () => { box.hidden = true; sel = -1; };
    const draw = () => {
      items = App.search(inp.value);
      if (!inp.value.trim()) { close(); return; }
      box.hidden = false;
      box.innerHTML = items.length ? `<div class="qr-h">${items.length} résultat${items.length > 1 ? 's' : ''}</div>` + items.map((r, i) => `<div class="qr ${i === sel ? 'on' : ''}" data-i="${i}"><b>${hi(r.label, inp.value)}</b><small>${esc(r.detail)}</small></div>`).join('') : '<div class="qr-h">Aucun résultat</div>';
      box.querySelectorAll('.qr').forEach(d => d.onmousedown = e => { e.preventDefault(); pick(Number(d.dataset.i)); });
    };
    const hi = (label, q) => {
      const nl = U.norm(label), nq = U.norm(q).split(/\s+/)[0];
      const i = nq ? nl.indexOf(nq) : -1;
      if (i < 0) return esc(label);
      return esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + nq.length)) + '</mark>' + esc(label.slice(i + nq.length));
    };
    const pick = i => {
      const r = items[i];
      if (!r) return;
      close(); inp.blur();
      App.go(r.page, r.table ? { table: r.table, id: r.id } : null);
    };
    inp.oninput = () => { sel = -1; draw(); };
    inp.onfocus = () => { if (inp.value.trim()) draw(); };
    inp.onblur = () => setTimeout(close, 150);
    inp.onkeydown = e => {
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') { pick(sel < 0 ? 0 : sel); }
      else if (e.key === 'Escape') { inp.value = ''; close(); inp.blur(); }
    };
    document.getElementById('qclear').onclick = () => { inp.value = ''; close(); inp.focus(); };
  }

  // Étape en cours, affichée sous la roue d'attente avec le temps écoulé
  App.step = function (msg) {
    App._stepMsg = msg;
    if (!App._t0) App._t0 = Date.now();
    App.busy(true, msg);
    if (!App._tick) App._tick = setInterval(() => { const p = document.querySelector('#busy .busy-t'); if (p) p.textContent = Math.round((Date.now() - App._t0) / 1000) + ' s'; else { clearInterval(App._tick); App._tick = null; } }, 1000);
  };
  App.showSkip = function () {
    const b = document.getElementById('busy'); if (!b || b.querySelector('.busy-skip')) return;
    b.insertAdjacentHTML('beforeend', '<button class="btn busy-skip">Ouvrir sans attendre</button><p class="busy-h">Les données de départ continuent de se charger pendant que tu travailles.</p>');
    b.querySelector('.busy-skip').onclick = () => App._skip && App._skip('skip');
  };
  // Durée du logo d’ouverture, en millisecondes (réglage « ouverture_secondes », gardé aussi sur le poste
  // parce que le logo s’affiche avant la lecture de la base).
  App.dureeIntro = function () { let n = 4; try { const v = parseFloat(localStorage.getItem('tdb_ouverture_secondes')); if (isFinite(v)) n = v; } catch (e) { } return Math.min(10, Math.max(0, n)) * 1000; };
  App.busy = function (on, msg) {
    let b = document.getElementById('busy');
    if (!on) {
      if (!b) return;
      // l’animation d’ouverture reste au moins 1,3 s, puis s’efface en douceur
      const reste = b.classList.contains('busy-intro') ? App.dureeIntro() - (Date.now() - (b._t0 || window.__splashT0 || 0)) : 0;
      if (reste > 0) { b.style.setProperty('--out-delay', reste + 'ms'); b.classList.add('busy-out'); setTimeout(() => { if (b.classList.contains('busy-out')) b.remove(); }, reste + 250); }
      else b.remove();
      return;
    }
    if (b) b.classList.remove('busy-out');
    if (!b) { b = document.createElement('div'); b.id = 'busy'; document.body.appendChild(b); }
    const hadSkip = !!b.querySelector('.busy-skip');
    const p0 = b.querySelector('.busy-logo') && b.querySelector('p.busy-msg');
    if (p0) { if (b.classList.contains('busy-intro')) App._introVue = true; p0.textContent = /^Ouverture/.test(msg || '') ? '' : (msg || 'Un instant…'); return; } // on garde l’animation en cours
    const intro = !App._introVue; App._introVue = true; // l’animation du logo ne se joue qu’une fois, au lancement
    b.className = intro ? 'busy-intro' : (/^Ouverture/.test(msg || '') ? 'busy-lite' : ''); b._t0 = Date.now();
    b.innerHTML = `<div class="busy-logo"><img src="img/logo-dc.png" alt="Downstream Consulting S.A."><i class="busy-shine"></i></div><div class="busy-bar"><i></i></div><p class="busy-msg">${/^Ouverture/.test(msg || '') ? '' : esc(msg || 'Un instant…')}</p><small class="busy-t"></small>`;
    if (hadSkip) App.showSkip();
  };

  // Listes et réglages par défaut (première ouverture ou nouvelle liste)
  App.ensureDefaults = async function () {
    const ops = [];
    for (const [name, vals] of Object.entries(L.DEFAULT_LISTES)) {
      if (S.list(name).length) continue;
      vals.forEach((v, i) => ops.push({ liste: name, valeur: v[0], nombre: v.length > 1 ? v[1] : null, ordre: i + 1 }));
    }
    if (!S.list('observations_bc').length) ['Facture envoyée', 'À facturer', 'Devis envoyé'].forEach((v, i) => ops.push({ liste: 'observations_bc', valeur: v, nombre: null, ordre: i + 1 }));
    if (ops.length) await S.batchInsert('listes', ops);
    const have = new Set(S.all('indicateurs_suivi').map(r => r.code));
    const miss = L.INDICATEURS.filter(i => !have.has(i.code)).map(i => ({ code: i.code, cible: i.cible }));
    if (miss.length) await S.batchInsert('indicateurs_suivi', miss);
  };

  App.openingPopup = function () {
    const C = App.C;
    const urg = C.events.filter(e => e.urgent);
    if (!urg.length) return;
    const n = g => urg.filter(e => e.groupe === g).length;
    const rows = urg.slice(0, 14).map((e, i) => `<tr class="ev ${e.priorite ? 'prio' : ''}" data-ev="${C.events.indexOf(e)}"><td class="nowrap">${U.fmtDate(U.iso(e.date))}</td><td class="quoi"><a>${esc(e.quoi)}</a></td><td>${UI.chip(e.statut)}</td></tr>`).join('');
    UI.modal('À traiter aujourd’hui', `<p><b>${urg.length}</b> urgence(s) : ${n('retard')} en retard, ${n('aujourdhui')} aujourd’hui, ${n('semaine')} sous ${C.P.jUrg} jours.${C.nbPriorites ? ' <b class="redtext">' + C.nbPriorites + ' priorité(s) absolue(s).</b>' : ''}</p><table class="evlist">${rows}</table>${urg.length > 14 ? `<p class="help">et ${urg.length - 14} autre(s) dans « Urgences ».</p>` : ''}`,
      [{ label: 'Fermer', value: null }, { label: 'Voir les urgences', value: 'go', primary: true }], {
        wide: true, onOpen: ov => ov.querySelectorAll('[data-ev]').forEach(x => x.onclick = () => { const e = C.events[Number(x.dataset.ev)]; ov.querySelector('[data-x]').click(); App.go(e.page, e.table && e.rowId ? { table: e.table, id: e.rowId } : null); })
      }).then(v => { if (v === 'go') App.go('urgences'); });
  };

  App.start = async function () {
    try {
      App.busy(true, 'Ouverture du logiciel SUIVI ATTACHÉ(E) DE DIRECTION…');
      if (App.authGate) { await new Promise(r => setTimeout(r, Math.max(0, App.dureeIntro() - (Date.now() - (window.__splashT0 || 0))))); App.busy(false); await App.authGate(); App.busy(true, 'Ouverture du logiciel SUIVI ATTACHÉ(E) DE DIRECTION…'); }
      App.step('Lecture de la base…');
      await S.load();
      const first = !S.all('parametres').length && !S.all('projets').length && !S.all('frais_pdg').length;
      const work = (async () => {
        if (first) {
          // Données de départ : d’abord la dernière base exportée par l’utilisateur (donnees-depart.json, export du logiciel),
          // sinon les données tirées du classeur Excel (donnees-initiales.json).
          let depart = false;
          try {
            const txt = await fetch('donnees-depart.json').then(r => (r.ok ? r.text() : null));
            if (txt && Pages.lireExport && Pages.remplacerBase) {
              App.step('Première ouverture : reprise des données de départ…');
              await Pages.remplacerBase(Pages.lireExport(txt).tables);
              await S.load();
              depart = true;
            }
          } catch (e) { console.warn('Données de départ non reprises', e); }
          if (!depart) {
            App.step('Première ouverture : données du classeur…');
            try {
              const init = await fetch('donnees-initiales.json').then(r => r.ok ? r.json() : null);
              if (init) await Importer.toDb(init);
            } catch (e) { console.warn('Pas de données initiales', e); }
          }
          await S.setParam('installe_le', U.iso(U.todayReal()), 'Date de la première ouverture');
        }
        await App.ensureDefaults();
        return 'ok';
      })();
      // Après 15 secondes, un bouton permet d'ouvrir sans attendre la fin des données de départ
      const skip = new Promise(res => { App._skip = res; });
      const t = setTimeout(() => App.showSkip(), 15000);
      const r = await Promise.race([work, skip]);
      clearTimeout(t);
      if (r !== 'ok') work.then(() => { UI.toast('Données de départ chargées', 'ok'); App.render(); }).catch(e => UI.toast('Données de départ : ' + (e.message || e), 'err'));
      App.busy(false);
    } catch (e) {
      App.busy(false);
      document.getElementById('main').innerHTML = `<div class="card"><h2>Impossible d’ouvrir la base</h2><pre>${esc(e.message || e)}</pre></div>`;
      return;
    }
    S.onChange(() => App.render());
    setupSearch();
    window.addEventListener('hashchange', () => App.render());
    document.getElementById('urgbtn').onclick = () => App.go('urgences');
    document.getElementById('zminus').onclick = () => App.applyZoom(App.zoom - 0.1, false);
    document.getElementById('zplus').onclick = () => App.applyZoom(App.zoom + 0.1, false);
    document.getElementById('zval').onclick = () => App.zoomDialog();
    document.getElementById('zfit').onclick = () => { const z = App.fitZoomFor(document.querySelector('#main .page')); if (z) App.applyZoom(Math.floor(z * 20) / 20, false); else UI.toast('Pas de tableau à ajuster sur cette page'); };
    document.getElementById('printbtn').onclick = () => App.printPage();
    document.addEventListener('mousedown', e => {
      if (UI.highlight && !e.target.closest('tr.hl') && !e.target.closest('.modal-ov') && !e.target.closest('#qres')) {
        UI.highlight = null;
        document.querySelectorAll('tr.hl').forEach(t => t.classList.remove('hl'));
      }
    });
    document.addEventListener('keydown', e => {
      if (e.ctrlKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); document.getElementById('q').focus(); }
      if (e.ctrlKey && (e.key === '+' || e.key === '=')) { e.preventDefault(); App.applyZoom(App.zoom + 0.1, false); }
      if (e.ctrlKey && (e.key === '-' || e.key === '_')) { e.preventDefault(); App.applyZoom(App.zoom - 0.1, false); }
      if (e.ctrlKey && e.key === '0') { e.preventDefault(); App.applyZoom(U.num(S.param('zoom_ouverture', '0.85')) || 0.85, false); }
      if (e.ctrlKey && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); App.printPage(); }
      if (e.ctrlKey && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        const t = e.target;
        if (!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) && !document.querySelector('.modal-ov')) { e.preventDefault(); UI.undo(); }
      }
    });
    // Recalcul au changement de jour (logiciel laissé ouvert)
    let day = U.todayReal();
    setInterval(() => { if (U.todayReal() !== day) { day = U.todayReal(); App.render(); } }, 60000);
    App.C = L.compute();
    App.initialZoom();
    if (App.startRappels) App.startRappels();
    App.render();
    if (!location.hash || location.hash === '#/' || location.hash === '#/accueil') App.openingPopup();
  };
  G.App = App;
  window.addEventListener('DOMContentLoaded', App.start);
})(window);
