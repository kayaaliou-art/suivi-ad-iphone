// v86 (18/11) : l’interface poussée plus loin, sur le modèle des Études et projets.
// 1. Cartes : les tableaux de Parc informatique, Maintenance, EPI, Flotte, Parc auto, Prestataires, Personnel, Contacts,
//    Stock… se voient en cartes (bouton Cartes / Tableau). Mêmes effets que les cartes des projets.
// 2. Accueil : « Par domaine », une carte par page avec ce qui l’attend, chaque ligne ouvre l’élément concerné.
// 3. Fiche : chaque ligne de tableau a son bouton « Fiche » (toutes les colonnes, ses liens, ses pièces jointes).
// 4. Tableaux plus légers : notes et longs textes rangés dans la fiche (colonnes cachées tant qu’on n’a rien choisi),
//    filtres de statut en puces.
// 5. Impressions de tableau au style de « Avancement des projets ».
// Chaque point a son réglage (groupe « Apparence et navigation »).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI || !UI.grid) return;
  const esc = U.esc, lu = n => UI.lu(n);
  const GR = 'Apparence et navigation';
  const par = (cle, libelle, def, aide) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: GR, aide }); };
  const CARTES_DEF = 'parc_info, equipements, extincteurs, epi_articles, flotte, parc, prestataires, personnel, contacts, stock, materiel_durable, contrats, docs_pdg, formations';
  par('interface_cartes', 'Interface : tableaux en cartes, comme les projets (oui / non)', 'oui');
  par('interface_cartes_tableaux', 'Interface : tableaux qui peuvent se voir en cartes (identifiants séparés par des virgules)', CARTES_DEF, 'Le bouton Cartes / Tableau apparaît sur ces tableaux. La première vue est en cartes.');
  par('interface_cartes_max', 'Interface : nombre de cartes montrées avant « Afficher tout »', '60');
  par('interface_cartes_boutons', 'Interface : nombre de boutons au bas de chaque carte (les autres restent dans le tableau et la fiche)', '4');
  par('interface_accueil_max', 'Accueil : nombre de domaines montrés avant « Afficher tous les domaines »', '8');
  par('interface_fiche_lignes', 'Interface : bouton « Fiche » au bout de chaque ligne de tableau (oui / non)', 'oui');
  par('interface_puces', 'Interface : filtres de statut en puces au-dessus des tableaux (oui / non)', 'oui');
  par('interface_tableaux_legers', 'Interface : ranger notes et longs textes dans la fiche (colonnes cachées tant qu’on n’a pas choisi ses colonnes) (oui / non)', 'oui');
  par('interface_accueil_domaines', 'Accueil : cartes « Par domaine » avec ce qui attend sur chaque page (oui / non). Retirées à la demande de l’utilisateur le 18/11.', 'non');
  par('interface_impression_avancement', 'Impressions de tableau au style de « Avancement des projets » (oui / non)', 'oui');
  const oui = cle => { try { const p = (L.PARAMS || []).find(x => x.cle === cle); const d = p ? p.def : 'oui'; return !/^n/i.test(String(S.param(cle, d) || d)); } catch (e) { return true; } };
  const liste = () => String(S.param('interface_cartes_tableaux', CARTES_DEF) || '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
  const SPECIALES = new Set(['imprimantes', 'encres_cartouches']); // fiches propres (84-v85)
  const CFGS = {};
  const vues = {}; const tout = {};
  const vueDe = id => { if (vues[id]) return vues[id]; try { const v = localStorage.getItem('tdb_vue_' + id); if (v) return v; } catch (e) { /* */ } return oui('interface_cartes') ? 'cartes' : 'tableau'; };
  const setVue = (id, v) => { vues[id] = v; try { localStorage.setItem('tdb_vue_' + id, v); } catch (e) { /* */ } };

  // ---------- Valeurs d’une colonne ----------
  const val = (o, c) => { try { return c.get ? c.get(o) : (o.row ? o.row[c.key] : o[c.key]); } catch (e) { return ''; } };
  const txt = (o, c) => {
    const v = val(o, c);
    if (v === null || v === undefined || v === '') return '';
    switch (c.type) {
      case 'date': return U.fmtDate(v);
      case 'money': return U.fmtNum(v);
      case 'number': return U.fmtNum(v, c.dec || 0);
      case 'int': return U.fmtNum(v);
      case 'pct': return U.fmtPct ? U.fmtPct(v) : String(v);
      default: return String(v);
    }
  };
  const tonDe = s => { const t = s ? UI.tone(s) : ''; return /red|err|bad/.test(t) ? 'red' : /orange|warn/.test(t) ? 'orange' : /green|ok/.test(t) ? 'green' : /grey|gray|muted/.test(t) ? 'grey' : s ? 'blue' : 'blue'; };
  const statutDe = (cfg, o) => { try { return cfg.statusKey ? cfg.statusKey(o) || '' : ''; } catch (e) { return ''; } };
  const colsDe = cfg => (cfg.columns || []).filter(c => !c.hidden);

  // ---------- 3. Fiche d’une ligne ----------
  const champ = (c, o, row) => {
    const v = row[c.key];
    const f = { key: c.key, label: c.label, value: v === null || v === undefined ? '' : v };
    if (c.type === 'date') f.type = 'date';
    else if (c.type === 'money') f.type = 'money';
    else if (['number', 'int', 'pct'].includes(c.type)) f.type = 'number';
    else if (c.type === 'longtext') f.type = 'textarea';
    else if ((c.options || c.list || c.type === 'select') && !c.combo) { f.type = 'select'; let op = []; try { op = UI.optionsFor(c, o) || []; } catch (e) { /* */ } if (v && !op.includes(v)) op = [v].concat(op); f.options = op; }
    else { let op = []; try { op = (c.combo ? UI.optionsFor(c, o) : []).concat(c.get ? [] : UI.distinct(row.__t || '', c.key) || []); } catch (e) { /* */ } op = [...new Set(op.filter(Boolean).map(String))].slice(0, 200); if (op.length) f.list = op; }
    if (c.help) f.help = c.help;
    return f;
  };
  P.ficheLigne = async function (cfg, o, onglet) {
    if (!cfg || !cfg.table || !o) return;
    const row = Object.assign({}, S.get(cfg.table, o.id) || o.row || {});
    const cols = colsDe(cfg);
    const edit = cols.filter(c => !c.calc && c.edit !== false && !c.onClick && !c.get);
    const calc = cols.filter(c => (c.calc || c.get || c.onClick) && txt(o, c) !== '');
    const titre = txt(o, cols[0]) || ('Ligne ' + o.id);
    const sous = cols.slice(1).filter(c => c.type !== 'longtext' && !c.status && txt(o, c)).slice(0, 2).map(c => txt(o, c)).join(' · ');
    const st = statutDe(cfg, o), ton = tonDe(st);
    const liens = P.liensDe ? (P.liensDe(cfg.table, row) || []) : [];
    row.__t = cfg.table;
    const fields = edit.map(c => champ(c, o, row));
    delete row.__t;
    const nom = cfg.title || App.title(App.page) || '';
    const html = `<div class="encf ton-${ton}">
      <div class="encf-hero"><span class="ep-dot"></span><div class="encf-t"><b>${esc(titre)}</b><span>${esc(sous || nom)}</span></div>${st ? `<span class="ep-st">${esc(st)}</span>` : ''}</div>
      ${calc.length ? `<div class="ui-calc">${calc.slice(0, 8).map(c => `<div><span>${esc(c.label)}</span><b>${esc(txt(o, c))}</b></div>`).join('')}</div>` : ''}
      <div class="pf-tabs enc-tabs" role="tablist"><button type="button" class="pf-tab" data-encp="info">Informations</button><button type="button" class="pf-tab" data-encp="liens">Liens${liens.length ? ` <small>${liens.length}</small>` : ''}</button><button type="button" class="pf-tab" data-encp="pj">Pièces jointes</button></div>
      <div data-pan="info">${fields.length ? UI.formHtml(fields) : '<p class="muted">Rien à modifier ici : les valeurs sont calculées.</p>'}</div>
      <div data-pan="liens" hidden>${liens.length ? `<div class="ui-liens">${liens.map((l, i) => `<button type="button" class="ui-lien" data-li="${i}">${lu(l.icone || 'link')}<span>${esc(l.quoi)}</span>${lu('arrow-right')}</button>`).join('')}</div>` : '<p class="muted">Aucun élément relié pour le moment. Les liens se font par les noms (prestataire, projet, BC, équipement…).</p>'}</div>
      <div data-pan="pj" hidden><p class="help">Scans, photos, PDF ou fichiers joints à cette ligne.</p><button type="button" class="btn" data-pj>${lu('paperclip')} Ouvrir les pièces jointes</button></div>
    </div>`;
    let ov0 = null, apres = null;
    const res = await UI.modal(nom ? nom + ' · ' + titre : titre, html, [{ label: 'Fermer', value: null }, { label: '🖨 Imprimer la fiche', value: 'imp' }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => {
      ov0 = ov; const mo = ov.querySelector('.modal'); if (mo) mo.classList.add('pf-modal', 'encf-modal');
      const montre = k => { ov.querySelectorAll('[data-encp]').forEach(b => b.classList.toggle('on', b.dataset.encp === k)); ov.querySelectorAll('[data-pan]').forEach(p => { p.hidden = p.dataset.pan !== k; }); };
      ov.querySelectorAll('[data-encp]').forEach(b => { b.onclick = () => montre(b.dataset.encp); });
      montre(onglet || 'info');
      const pb = () => [...ov.querySelectorAll('.modal-f .btn.primary')].pop();
      ov.querySelectorAll('[data-li]').forEach(b => { b.onclick = () => { apres = 'l:' + b.dataset.li; pb().click(); }; });
      const pj = ov.querySelector('[data-pj]'); if (pj) pj.onclick = () => { apres = 'pj'; pb().click(); };
    } });
    if (!res || !ov0) return;
    // enregistrer ce qui a changé
    const v = UI.readForm(ov0.querySelector('[data-pan="info"]'));
    const patch = {};
    for (const c of edit) {
      if (!(c.key in v)) continue;
      let nv = v[c.key];
      if (c.parse) { try { nv = c.parse(nv); } catch (e) { /* */ } }
      const av = row[c.key];
      const vide = x => x === null || x === undefined || x === '';
      if (vide(nv) && vide(av)) continue;
      if (String(nv) === String(av)) continue;
      if (['number', 'money', 'int', 'pct'].includes(c.type) && U.num(nv) === U.num(av)) continue;
      patch[c.key] = nv;
      if (cfg.onEdit) { try { Object.assign(patch, cfg.onEdit(o, c.key, nv) || {}); } catch (e) { /* */ } }
      if (cfg.check) { try { const w = cfg.check(o, c.key, nv); if (w) UI.toast(w, 'err'); } catch (e) { /* */ } }
    }
    if (Object.keys(patch).length) await UI.act('Fiche : ' + titre, () => S.update(cfg.table, o.id, patch), 'Fiche enregistrée');
    if (res === 'imp') P.imprimerFicheLigne(cfg, Object.assign({}, o, { row: Object.assign({}, row, patch) }));
    else if (apres === 'pj' && UI.attachments) UI.attachments(cfg.table, o.id, titre);
    else if (apres && apres.startsWith('l:')) { const l = liens[Number(apres.slice(2))]; if (l && l.go) l.go(); }
    else App.render();
  };
  P.imprimerFicheLigne = function (cfg, o) {
    const O = P.syOutils; if (!O) return;
    const cols = colsDe(cfg), titre = txt(o, cols[0]) || '';
    const lignes = cols.filter(c => txt(o, c) !== '').map(c => `<tr><th>${esc(c.label)}</th><td>${esc(txt(o, c))}</td></tr>`).join('');
    const liens = P.liensDe ? (P.liensDe(cfg.table, o.row) || []) : [];
    const h = `<div class="sy pa">${O.entete(String(cfg.title || App.title(App.page) || 'Fiche').toUpperCase(), esc(titre) + ' · situation au ' + esc(U.fmtDate(U.iso(U.todayReal()))))}
      <h2>1. Informations</h2><table class="sy-tb ui-pf">${lignes}</table>
      ${liens.length ? `<h2>2. Éléments reliés</h2><table class="sy-tb"><tbody>${liens.map(l => `<tr><td>${esc(l.quoi)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${O.signatures(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('fa_sig2', 'Visa de la Direction'))}</div>`;
    UI.printDoc('Fiche · ' + titre, h, true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print');
  };
  const avecFiche = cfg => {
    if (!cfg.table || SPECIALES.has(cfg.id) || !oui('interface_fiche_lignes')) return cfg;
    if ((cfg.actions || []).some(a => /^Fiche$/i.test(a.label || ''))) return cfg;
    const run = cfg.id === 'projets' && P.ficheProjet ? (o => P.ficheProjet(o.id)) : (o => P.ficheLigne(CFGS[cfg.id] || cfg, o));
    return Object.assign({}, cfg, { actions: [{ label: 'Fiche', icon: 'id-card', title: 'Ouvrir la fiche : toutes les informations, les liens et les pièces jointes', run }].concat(cfg.actions || []) });
  };

  // ---------- 4. Tableaux plus légers ----------
  const h0 = UI.hiddenCols;
  UI.hiddenCols = function (id) {
    const base = h0 ? h0.apply(this, arguments) : [];
    try {
      if (!oui('interface_tableaux_legers') || ['projets', 'bc', 'bc_prestations'].includes(id)) return base;
      const brut = S.param('colonnes:' + id, null);
      if (brut !== null && brut !== undefined && brut !== '') return base;
      const cfg = CFGS[id]; if (!cfg || !cfg.table) return base;
      const extra = (cfg.columns || []).slice(1).filter(c => c.type === 'longtext' || /^(note|notes|observation|observations|obs|commentaire|remarque)$/.test(c.key)).map(c => c.key);
      return [...new Set(base.concat(extra))];
    } catch (e) { return base; }
  };
  const puces = (wrap, cfg) => {
    if (!oui('interface_puces')) return;
    const sf = wrap.querySelector('.status-f'); if (!sf || !cfg.statusKey) return;
    const opts = [...sf.options].slice(1).map(o => o.value);
    if (!opts.length || opts.length > 9) return;
    const n = {}; try { for (const o of cfg.rows()) { const s = statutDe(cfg, o); if (s) n[s] = (n[s] || 0) + 1; } } catch (e) { /* */ }
    const box = document.createElement('div'); box.className = 'ep ui-puces';
    box.innerHTML = `<div class="ep-chips"><button type="button" class="ep-chip ${sf.value ? '' : 'on'}" data-st="">${esc(cfg.statusLabel || 'Tous')}</button>${opts.map(s => `<button type="button" class="ep-chip ui-t-${tonDe(s)} ${sf.value === s ? 'on' : ''}" data-st="${esc(s)}"><i class="ui-pt"></i>${esc(s)} <b>${n[s] || 0}</b></button>`).join('')}</div>`;
    box.querySelectorAll('[data-st]').forEach(b => { b.onclick = () => { sf.value = b.dataset.st; sf.dispatchEvent(new Event('change')); }; });
    sf.classList.add('ui-cache');
    const tools = wrap.querySelector('.grid-tools'); if (tools) tools.insertAdjacentElement('afterend', box);
  };

  // ---------- 1. Cartes ----------
  const carte = (cfg, o, tr, iFiche) => {
    const cols = colsDe(cfg).filter(c => c.key !== 'ordre');
    const titre = txt(o, cols[0]) || '—';
    const autres = cols.slice(1);
    const st = statutDe(cfg, o);
    const rc = (() => { try { return cfg.rowClass ? cfg.rowClass(o) || '' : ''; } catch (e) { return ''; } })();
    const ton = /row-red/.test(rc) ? 'red' : /row-veille/.test(rc) ? 'grey' : st ? tonDe(st) : 'blue';
    const sousC = autres.find(c => c.type !== 'longtext' && !c.status && !['money', 'number', 'int', 'pct', 'date'].includes(c.type) && txt(o, c));
    const reste = autres.filter(c => c !== sousC && c.type !== 'longtext' && !(c.status && txt(o, c) === st) && txt(o, c) !== '');
    const note = autres.find(c => c.type === 'longtext' && txt(o, c));
    const nb = Math.max(1, U.n0(S.param('interface_cartes_boutons', '4')) || 4);
    const btns = tr ? [...tr.querySelectorAll('td.act button')].map((b, i) => ({ b, i })).filter(x => !x.b.classList.contains('del') && !x.b.hasAttribute('data-pj') && !x.b.hasAttribute('data-eye')).slice(0, nb).map(({ b, i }) => `<button type="button" class="ep-b ic" data-px="${i}" title="${esc(b.title || '')}">${b.innerHTML}</button>`).join('') : '';
    let titre2 = titre, sousT = sousC ? txt(o, sousC) : '';
    if (/^\d+$/.test(titre) && sousT) { titre2 = sousT; sousT = 'N° ' + titre; }
    return `<article class="ep-card ui-carte ton-${ton}" data-id="${o.id}" tabindex="0" aria-label="${esc(titre)}">
      <header><span class="ep-dot"></span><b class="ep-nom">${esc(titre2)}${sousT ? `<small>${esc(sousT)}</small>` : ''}</b>${st ? `<span class="ep-st">${esc(st)}</span>` : ''}</header>
      ${reste.length ? `<dl class="enc-dl ui-dl">${reste.slice(0, 8).map(c => `<div><dt>${esc(c.label)}</dt><dd title="${esc(txt(o, c))}">${esc(txt(o, c))}</dd></div>`).join('')}</dl>` : ''}
      ${note ? `<div class="enc-note" title="${esc(txt(o, note))}">${esc(txt(o, note))}</div>` : ''}
      <footer><span class="ui-plus">${reste.length > 8 ? '+' + (reste.length - 8) + ' autres informations dans la fiche' : ''}</span><div class="ep-btns">${btns}</div></footer>
    </article>`;
  };
  const cartes = (container, wrap, cfg) => {
    if (!oui('interface_cartes') && !vues[cfg.id]) { /* vue choisie à la main seulement */ }
    if (!liste().includes(cfg.id)) return;
    const tools = wrap.querySelector('.grid-tools');
    const mode = vueDe(cfg.id);
    if (tools && !tools.querySelector('.ui-seg')) {
      const seg = document.createElement('div'); seg.className = 'ep-seg ui-seg';
      seg.innerHTML = `<button type="button" class="${mode === 'cartes' ? 'on' : ''}" data-v="cartes" title="Voir en cartes">${lu('layout-grid')}</button><button type="button" class="${mode !== 'cartes' ? 'on' : ''}" data-v="tableau" title="Voir en tableau">${lu('list')}</button>`;
      const flt = tools.querySelector('.filter'); tools.insertBefore(seg, flt || null);
      seg.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { setVue(cfg.id, b.dataset.v); UI.grid(container, cfg); }; });
    }
    if (mode !== 'cartes') return;
    const sc = wrap.querySelector('.grid-scroll'); if (!sc) return;
    const trs = [...sc.querySelectorAll('tbody tr[data-id]')];
    const parId = new Map(); try { for (const o of cfg.rows()) parId.set(o.id, o); } catch (e) { return; }
    const max = Math.max(6, U.n0(S.param('interface_cartes_max', '60')) || 60);
    const vus = tout[cfg.id] ? trs : trs.slice(0, max);
    const iFiche = (cfg.actions || []).findIndex(a => /^Fiche$/i.test(a.label || ''));
    sc.classList.add('ui-cache');
    const box = document.createElement('div'); box.className = 'ep ui-cartes';
    box.innerHTML = trs.length ? `<div class="ep-grid">${vus.map(tr => { const o = parId.get(Number(tr.dataset.id)); return o ? carte(cfg, o, tr, iFiche) : ''; }).join('')}</div>${trs.length > vus.length ? `<button type="button" class="ep-plus ui-tout">Afficher les ${trs.length} cartes</button>` : ''}`
      : `<div class="ep-zero">${lu('search-x')}<b>Aucune carte</b><span>Efface le filtre ou ajoute une ligne.</span></div>`;
    sc.insertAdjacentElement('afterend', box);
    const trDe = id => sc.querySelector(`tbody tr[data-id="${id}"]`);
    box.querySelectorAll('.ui-carte').forEach(c => {
      const tr = trDe(c.dataset.id);
      c.querySelectorAll('[data-px]').forEach(b => { b.onclick = e => { e.stopPropagation(); const src = tr && tr.querySelectorAll('td.act button')[Number(b.dataset.px)]; if (src) src.click(); }; });
      const ouvrir = () => { const src = tr ? [...tr.querySelectorAll('td.act button')].find(x => /^Ouvrir la fiche/i.test(x.title || '')) : null; if (src) src.click(); else if (cfg.table) P.ficheLigne(cfg, parId.get(Number(c.dataset.id))); };
      c.onclick = ouvrir;
      c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) ouvrir(); };
    });
    const t = box.querySelector('.ui-tout'); if (t) t.onclick = () => { tout[cfg.id] = true; UI.grid(container, cfg); };
  };

  const g0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (!cfg || !container) return g0.apply(this, arguments);
    let cfg2 = cfg;
    try { if (cfg.id) CFGS[cfg.id] = cfg; cfg2 = avecFiche(cfg); } catch (e) { cfg2 = cfg; }
    const out = g0.call(this, container, cfg2);
    try {
      const wrap = container.querySelector(`.grid-wrap[data-grid="${cfg.id}"]`) || container.querySelector('.grid-wrap');
      if (wrap) { puces(wrap, cfg2); cartes(container, wrap, cfg2); }
    } catch (e) { console.warn('interface v86', e); }
    return out;
  };

  // ---------- 2. Accueil : par domaine ----------
  const ICONES = { encres: 'printer', informatique: 'monitor', maintenance: 'wrench', projets: 'folder-kanban', bc: 'file-text', factures: 'receipt', achats: 'shopping-cart', stock: 'package', parc: 'car', pdg: 'wallet', versements: 'landmark', personnel: 'users', epi: 'hard-hat', taches: 'repeat', priorite: 'flag', contrats: 'file-text', dotations: 'fuel', flotte: 'smartphone', courrier: 'mail', agenda: 'calendar-days' };
  let domTout = false;
  const domainesHtml = C => {
    const maxD = Math.max(2, U.n0(S.param('interface_accueil_max', '8')) || 8);
    const ev = (C.events || []).filter(e => e && e.page);
    const T = C.today;
    const par = new Map();
    for (const e of ev) { if (!par.has(e.page)) par.set(e.page, []); par.get(e.page).push(e); }
    const L1 = [...par.entries()].map(([pg, E]) => {
      const ret = E.filter(e => /retard/i.test(e.statut || '') || (U.dn(e.date) !== null && U.dn(e.date) < T)).length;
      const tri = E.slice().sort((a, b) => (/retard/i.test(b.statut || '') ? 1 : 0) - (/retard/i.test(a.statut || '') ? 1 : 0) || (U.dn(a.date) || 0) - (U.dn(b.date) || 0));
      return { pg, E: tri, ret, ton: ret ? 'red' : 'orange' };
    }).sort((a, b) => b.ret - a.ret || b.E.length - a.E.length);
    if (!L1.length) return '';
    return `<div class="ep ui-dom"><div class="ui-dom-h"><b>Par domaine</b><span>Ce qui attend sur chaque page. Clique une ligne pour ouvrir l’élément.</span></div><div class="ep-grid">${L1.map((d, k) => `<article class="ep-card ton-${d.ton} ${k >= maxD && !domTout ? 'ui-cache' : ''}" data-pg="${esc(d.pg)}" tabindex="0">
      <header><span class="ui-dom-i">${lu(ICONES[d.pg] || 'layout-dashboard')}</span><b class="ep-nom">${esc(App.title ? App.title(d.pg) : d.pg)}</b><span class="ep-st">${d.E.length} à voir</span></header>
      <ul class="ui-dom-l">${d.E.slice(0, 4).map((e, i) => `<li><button type="button" data-ev="${k}:${i}"><span>${esc(e.quoi || '')}</span><i class="ep-date ${/retard/i.test(e.statut || '') ? 'red' : ''}">${esc(/retard/i.test(e.statut || '') ? 'en retard' : e.date ? U.fmtDate(U.iso(U.dn(e.date))) : '')}</i></button></li>`).join('')}</ul>
      <footer><span class="ui-plus">${d.ret ? d.ret + ' en retard' : 'rien en retard'}</span><div class="ep-btns"><button type="button" class="ep-b main" data-go="${esc(d.pg)}">${lu('arrow-right')} Ouvrir</button></div></footer></article>`).join('')}</div>${L1.length > maxD ? `<button type="button" class="ep-plus" data-domtout>${domTout ? 'Montrer moins de domaines' : 'Afficher tous les domaines (' + L1.length + ')'}</button>` : ''}</div>`;
    // (les données des lignes sont lues au clic)
  };
  const a0 = P.accueil;
  if (a0) P.accueil = function (el, C) {
    const out = a0.apply(this, arguments);
    try {
      if (!oui('interface_accueil_domaines')) return out;
      const CC = C || App.C; if (!CC) return out;
      const html = domainesHtml(CC); if (!html) return out;
      const box = document.createElement('div'); box.className = 'section ui-dom-s'; box.innerHTML = html;
      // l’utilisateur (18/11 12h45) : juste avant les graphiques, le reste au-dessus
      const gr = [...el.children].find(c => c.classList.contains('charts') || c.querySelector('canvas'));
      const k = el.querySelector('.kpis');
      const apresK = k ? (k.closest('.section') || k) : null;
      if (gr) gr.insertAdjacentElement('beforebegin', box);
      else if (apresK && apresK.parentNode === el) apresK.insertAdjacentElement('afterend', box); else if (k) k.insertAdjacentElement('afterend', box); else el.appendChild(box);
      const ev = (CC.events || []).filter(e => e && e.page);
      const par = new Map(); for (const e of ev) { if (!par.has(e.page)) par.set(e.page, []); par.get(e.page).push(e); }
      const L1 = [...box.querySelectorAll('.ep-card')].map(c => c.dataset.pg);
      const T = CC.today;
      const trie = E => E.slice().sort((a, b) => (/retard/i.test(b.statut || '') ? 1 : 0) - (/retard/i.test(a.statut || '') ? 1 : 0) || (U.dn(a.date) || 0) - (U.dn(b.date) || 0));
      void T;
      box.querySelectorAll('[data-ev]').forEach(b => { b.onclick = e => { e.stopPropagation(); const [k1, i] = b.dataset.ev.split(':').map(Number); const pg = L1[k1]; const x = trie(par.get(pg) || [])[i]; if (x) App.go(x.page, x.table ? { table: x.table, id: x.rowId } : null); }; });
      const dt = box.querySelector('[data-domtout]'); if (dt) dt.onclick = () => { domTout = !domTout; App.render(); };
      box.querySelectorAll('[data-go]').forEach(b => { b.onclick = e => { e.stopPropagation(); App.go(b.dataset.go); }; });
      box.querySelectorAll('.ep-card[data-pg]').forEach(c => { c.onclick = () => App.go(c.dataset.pg); c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) App.go(c.dataset.pg); }; });
    } catch (e) { console.warn('accueil domaines', e); }
    return out;
  };

  // ---------- 5. Impressions de tableau au style « Avancement des projets » ----------
  const TONC = { red: '#dc1d24', orange: '#f0a030', green: '#3aa55b', grey: '#9aa0a6', blue: '#2f5597' };
  const pt0 = UI.printTable;
  par('interface_impression_choix', 'Impressions de tableau : demander d’abord ce qu’on imprime (parties, regroupement, statuts, colonnes) (oui / non)', 'oui');
  // Le bouton « Imprimer » d’un tableau passe par la fenêtre de choix ; les autres appels impriment directement.
  let viaBouton = 0;
  document.addEventListener('click', e => { try { if (e.target && e.target.closest && e.target.closest('.grid-wrap [data-print]')) viaBouton = Date.now(); } catch (x) { /* */ } }, true);
  const cartesPage = O => [...document.querySelectorAll('#main .page .kpis .kpi')].filter(k => k.offsetParent !== null).slice(0, 6).map(k => {
    const l = ((k.querySelector('.kpi-l, .k-l, .lbl') || {}).textContent || '').trim(), v = ((k.querySelector('.kpi-v, .k-v, .val') || {}).textContent || '').trim();
    const s = ((k.querySelector('.kpi-s, .k-s, .sub') || {}).textContent || '').trim();
    return l && v ? O.carte(l, esc(v), s, k.classList.contains('red') ? 'red' : k.classList.contains('orange') ? 'orange' : k.classList.contains('green') ? 'green' : '') : '';
  }).filter(Boolean);
  // colonne de statut : « Statut » d’abord, puis les autres mots
  const colSt = head => { const L2 = head.map(h => String(h.label || '').trim()); for (const re of [/^statut$/i, /^statut/i, /statut/i, /^(état|etat)$/i, /situation|maintenance$/i, /état|etat/i]) { const i = L2.findIndex(l => re.test(l)); if (i >= 0) return i; } return -1; };
  const ORDRE_T = { red: 0, orange: 1, blue: 2, green: 3, grey: 4 };
  // opt : { cartes, resume, tableau, signatures, groupe (index de colonne ou -1), statuts (liste ou null), cols (index gardés ou null) }
  const rendu = function (title, head, body, note, opt) {
    const O = P.syOutils; opt = opt || {};
    const iSt0 = colSt(head);
    if (opt.statuts && iSt0 >= 0) body = body.filter(r => opt.statuts.includes(String(r[iSt0] || '')));
    let gi = opt.groupe === undefined ? -1 : opt.groupe;
    if (opt.cols) { const g = opt.cols.includes(gi) ? gi : -1; const k = opt.cols; head = k.map(i => head[i]); body = body.map(r => k.map(i => r[i])); gi = g >= 0 ? k.indexOf(g) : -1; if (opt.groupe >= 0 && g < 0) gi = -2; }
    const keep = head.map((h, i) => body.some(r => !U.isBlank(r[i])));
    if (keep.some(k => !k) && keep.some(k => k)) { const idx = keep.map((k, i) => k ? i : -1).filter(i => i >= 0); if (gi >= 0) gi = idx.indexOf(gi); head = idx.map(i => head[i]); body = body.map(r => idx.map(i => r[i])); }
    // regroupement sur une colonne retirée : on garde la valeur à part
    let grpVal = null;
    if (gi === -2 && opt.groupe >= 0) grpVal = null;
    const iSt = colSt(head);
    const ks = opt.cartes === false ? [] : cartesPage(O);
    const parSt = {}; if (iSt >= 0) body.forEach(r => { const s = String(r[iSt] || ''); if (s) parSt[s] = (parSt[s] || 0) + 1; });
    const cel = (v, i) => { const s = v === null || v === undefined ? '' : String(v); if (i === iSt && s) { const t = tonDe(s); return `<td class="pa-et"><span class="sp-dot" style="background:${TONC[t]}"></span>${esc(s)}</td>`; } return `<td class="${head[i] && head[i].num ? 'r' : ''}">${esc(s)}</td>`; };
    const aN = head.some(x => /^(n°|nº|no|n)$/i.test(String(x.label || '').trim()));
    const table = (rows, sansCol) => { const H = head.map((x, i) => i === sansCol ? null : x); return `<table class="sy-tb pa-tb ptab"><thead><tr>${aN ? '' : '<th class="pa-n">N°</th>'}${H.map(x => x ? `<th class="${x.num ? 'r' : ''}">${esc(x.label)}</th>` : '').join('')}</tr></thead><tbody>${rows.map((r, n) => `<tr>${aN ? '' : `<td class="pa-n">${n + 1}</td>`}${r.map((v, i) => i === sansCol ? '' : cel(v, i)).join('')}</tr>`).join('') || `<tr class="pvide"><td colspan="${head.length + 1}">Aucune ligne à imprimer.</td></tr>`}</tbody></table>`; };
    void grpVal;
    const sous = [note ? esc(note) : '', 'situation au ' + esc(U.fmtDate(U.iso(U.todayReal()))), body.length + ' ligne(s)'].filter(Boolean).join(' · ');
    let n = 0; const parts = [];
    if (opt.resume !== false && Object.keys(parSt).length > 1 && Object.keys(parSt).length <= 12) {
      n++; parts.push(`<h2>${n}. Répartition par ${esc((head[iSt].label || 'statut').toLowerCase())}</h2><table class="sy-tb pa-tb ptab ui-pt-res"><thead><tr><th>${esc(head[iSt].label)}</th><th class="r">Nombre</th><th class="r">Part</th></tr></thead><tbody>${Object.entries(parSt).sort((a, b) => (ORDRE_T[tonDe(a[0])] - ORDRE_T[tonDe(b[0])]) || b[1] - a[1]).map(([s, k]) => `<tr><td class="pa-et"><span class="sp-dot" style="background:${TONC[tonDe(s)]}"></span>${esc(s)}</td><td class="r"><b>${k}</b></td><td class="r">${Math.round(k * 100 / (body.length || 1))} %</td></tr>`).join('')}</tbody></table>`);
    }
    if (opt.tableau !== false) {
      if (gi >= 0) {
        const G2 = new Map(); body.forEach(r => { const k = String(r[gi] === null || r[gi] === undefined || r[gi] === '' ? '(non renseigné)' : r[gi]); if (!G2.has(k)) G2.set(k, []); G2.get(k).push(r); });
        const cles = [...G2.keys()].sort((a, b) => gi === iSt ? (ORDRE_T[tonDe(a)] - ORDRE_T[tonDe(b)]) || a.localeCompare(b, 'fr') : a.localeCompare(b, 'fr', { numeric: true }));
        n++; parts.push(`<h2>${n}. ${esc(head.length ? 'Articles par ' + String(head[gi].label || '').toLowerCase() : 'Liste')}</h2>`);
        cles.forEach((k, j) => { const dot = gi === iSt ? `<span class="sp-dot" style="background:${TONC[tonDe(k)]}"></span>` : ''; parts.push(`<h3 class="ui-pt-g">${dot}${n}.${j + 1} ${esc(k)} <small>(${G2.get(k).length})</small></h3>${table(G2.get(k), gi)}`); });
      } else { n++; parts.push(`<h2>${n}. Liste</h2>${table(body, -1)}`); }
    }
    let T0 = String(title); try { const pt = App.title ? String(App.title(App.page) || '') : ''; if (pt && !U.norm(T0).includes(U.norm(pt)) && !U.norm(pt).includes(U.norm(T0))) T0 = pt + ' · ' + T0; } catch (e) { /* */ }
    const h = `<div class="sy pa ui-pt">${O.entete(T0.toUpperCase(), sous)}
        ${ks.length ? `<div class="sy-ks sy-auto">${ks.join('')}</div>` : ''}
        ${parts.join('')}
        ${opt.signatures === false ? '' : O.signatures(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('fa_sig2', 'Visa de la Direction'))}</div>`;
    UI.printDoc(title, h, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };
  const choix = async function (title, head, body, note) {
    const iSt = colSt(head);
    const sts = {}; if (iSt >= 0) body.forEach(r => { const s = String(r[iSt] || ''); sts[s] = (sts[s] || 0) + 1; });
    const grp = head.map((h, i) => ({ h, i, nb: new Set(body.map(r => String(r[i] || ''))).size })).filter(x => !x.h.num && x.nb > 1 && x.nb <= 25 && x.nb < body.length);
    const ks = cartesPage(P.syOutils).length;
    const cle = 'impr_choix:' + (App.page || '') + ':' + String(title).slice(0, 40);
    let mem = {}; try { mem = JSON.parse(localStorage.getItem(cle) || '{}') || {}; } catch (e) { mem = {}; }
    const gDef = mem.g !== undefined ? mem.g : (iSt >= 0 && grp.some(x => x.i === iSt) ? iSt : -1);
    const ck = (k, d) => (mem[k] === undefined ? d : mem[k]) ? 'checked' : '';
    let ov0 = null;
    const r = await UI.modal('Imprimer : ' + title, `<p class="help">Coche ce qui doit être imprimé. Mise en forme de « Avancement des projets ». ${body.length} ligne(s) du tableau, avec ses filtres.</p>
      <div class="ui-ic"><b>Parties</b>
      ${ks ? `<label class="encm-r"><input type="checkbox" data-p="cartes" ${ck('cartes', 1)}><span><b>Cartes chiffrées</b><small>les chiffres en haut de la page</small></span></label>` : ''}
      ${iSt >= 0 ? `<label class="encm-r"><input type="checkbox" data-p="resume" ${ck('resume', 1)}><span><b>Répartition par ${esc(String(head[iSt].label).toLowerCase())}</b><small>nombre et part de chaque ${esc(String(head[iSt].label).toLowerCase())}</small></span></label>` : ''}
      <label class="encm-r"><input type="checkbox" data-p="tableau" ${ck('tableau', 1)}><span><b>Tableau des lignes</b><small>regroupé ou non, ci-dessous</small></span></label>
      <label class="encm-r"><input type="checkbox" data-p="signatures" ${ck('signatures', 1)}><span><b>Signatures</b><small>établi par et visa</small></span></label></div>
      <div class="ui-ic"><b>Regrouper les lignes par</b><select data-g><option value="-1">Pas de regroupement (une seule liste)</option>${grp.map(x => `<option value="${x.i}" ${x.i === gDef ? 'selected' : ''}>${esc(x.h.label)} (${x.nb} groupes)</option>`).join('')}</select></div>
      ${iSt >= 0 && Object.keys(sts).length > 1 ? `<div class="ui-ic"><b>${esc(head[iSt].label)} à imprimer</b><div class="ui-ic-l">${Object.entries(sts).sort((a, b) => (ORDRE_T[tonDe(a[0])] - ORDRE_T[tonDe(b[0])])).map(([s, k]) => `<label class="ui-ic-c"><input type="checkbox" data-s="${esc(s)}" checked><span class="sp-dot" style="background:${TONC[tonDe(s)]}"></span>${esc(s || '(vide)')} <small>${k}</small></label>`).join('')}</div></div>` : ''}
      <div class="ui-ic"><b>Colonnes</b> <button type="button" class="btn" data-t="1">Tout cocher</button> <button type="button" class="btn" data-t="0">Tout décocher</button><div class="ui-ic-l">${head.map((h, i) => `<label class="ui-ic-c"><input type="checkbox" data-c="${i}" ${(mem.cols && mem.cols.length ? mem.cols.includes(String(h.label)) : true) ? 'checked' : ''}>${esc(h.label)}</label>`).join('')}</div></div>`,
    [{ label: 'Annuler', value: null }, { label: 'Aperçu et impression', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; ov.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => ov.querySelectorAll('[data-c]').forEach(c => { c.checked = b.dataset.t === '1'; }); }); } });
    if (r !== 'ok' || !ov0) return;
    const p = k => { const x = ov0.querySelector(`[data-p="${k}"]`); return x ? x.checked : true; };
    const cols = [...ov0.querySelectorAll('[data-c]')].filter(c => c.checked).map(c => Number(c.dataset.c));
    if (!cols.length && p('tableau')) { UI.toast('Aucune colonne cochée', 'err'); return; }
    const sEl = [...ov0.querySelectorAll('[data-s]')];
    const opt = { cartes: p('cartes'), resume: p('resume'), tableau: p('tableau'), signatures: p('signatures'), groupe: Number((ov0.querySelector('[data-g]') || {}).value || -1), statuts: sEl.length ? sEl.filter(c => c.checked).map(c => c.dataset.s) : null, cols: cols.length === head.length ? null : cols };
    if (opt.groupe >= 0 && opt.cols && !opt.cols.includes(opt.groupe)) opt.cols = opt.cols.concat([opt.groupe]).sort((a, b) => a - b);
    try { localStorage.setItem(cle, JSON.stringify({ cartes: opt.cartes, resume: opt.resume, tableau: opt.tableau, signatures: opt.signatures, g: opt.groupe, cols: cols.length === head.length ? [] : cols.map(i => String(head[i].label)) })); } catch (e) { /* */ }
    rendu(title, head, body, note, opt);
  };
  UI.printTable = function (title, head, body, note) {
    if (!oui('interface_impression_avancement') || !P.syOutils) return pt0.apply(this, arguments);
    const demander = viaBouton && Date.now() - viaBouton < 2000 && oui('interface_impression_choix'); viaBouton = 0;
    try {
      if (demander) { choix(title, head, body, note).catch(e => { console.warn('impression v86', e); }); return; }
      rendu(title, head, body, note, {});
    } catch (e) { console.warn('impression v86', e); return pt0.apply(this, arguments); }
  };
})(window);
