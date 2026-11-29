// Composants d'interface : tableaux modifiables, fenêtres, cartes, tableaux croisés, graphiques.
(function (G) {
  const UI = {};
  const esc = U.esc;
  UI.gridState = new Map();
  UI.highlight = null; // { table, id }

  const RED = ['EN RETARD', 'EXPIRÉ', 'BLOQUÉ', 'À METTRE À JOUR', 'RUPTURE', 'CRITIQUE', 'DÉFAILLANT', 'URGENT', 'urgent', 'À VÉRIFIER', 'action urgente', 'non réglé', 'PRIORITÉ', 'en retard', 'RENOUVELER', 'À améliorer'];
  const ORANGE = ['bientôt', 'préparer', 'à suivre', 'BAS', 'À RÉPARER', 'MOYEN', 'partiel', 'à facturer', 'À FAIRE', 'à faire', 'à améliorer', 'à chiffrer', 'à vérifier'];
  const GREEN = ['payé', 'fait', 'OK', 'à jour', 'Terminé', 'atteint', 'réglé', 'soldé', 'à temps', 'normal', 'Bonne', 'Facturé'];
  const BLUE = ['En cours', 'en cours', 'paiement', 'à saisir'];
  UI.tone = function (s) {
    if (s === null || s === undefined || s === '') return '';
    if (RED.includes(s)) return 'red';
    if (ORANGE.includes(s)) return 'orange';
    if (GREEN.includes(s)) return 'green';
    if (BLUE.includes(s)) return 'blue';
    return 'grey';
  };
  // Icône Lucide en ligne
  UI.lu = (n, cls) => G.LUCIDE && G.LUCIDE[n] ? `<svg viewBox="0 0 24 24" class="ico ${cls || ''}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${G.LUCIDE[n]}</svg>` : '';
  // Icône choisie d'après le titre d'un chiffre clé ou d'une tuile
  const KPI_IC = [[/urgenc/i, 'siren'], [/retard/i, 'clock-alert'], [/factur/i, 'receipt'], [/versement|banc|bicec|ecobank/i, 'landmark'], [/solde|dû|du au pdg|trop vers|frais/i, 'wallet'], [/pay|avanc/i, 'hand-coins'], [/stock|article|achat/i, 'package'], [/performance|indicateur/i, 'gauge'], [/bloqu/i, 'octagon-x'], [/mettre à jour|mise à jour/i, 'refresh-cw'], [/avancement/i, 'trending-up'], [/sans bc|bc|commande/i, 'file-check'], [/mission/i, 'plane'], [/relanc/i, 'bell-ring'], [/ligne|tâche/i, 'list-checks'], [/pièce|véhicule|papier/i, 'car'], [/acf/i, 'stamp'], [/contrat/i, 'signature'], [/projet/i, 'folder-kanban'], [/engagement|fait/i, 'circle-check-big'], [/montant|estim|reste/i, 'coins'], [/expir/i, 'octagon-x'], [/renouvel/i, 'refresh-cw'], [/à jour|\bok\b|obtenu/i, 'circle-check-big'], [/prépar|à suivre|échéance|prochain/i, 'calendar-days'], [/manquant|défaillant|panne|à saisir/i, 'triangle-alert'], [/dossier/i, 'folder-open'], [/contact/i, 'contact']];
  UI.icFor = label => { for (const [re, n] of KPI_IC) if (re.test(label)) return n; return null; };
  UI.chip = function (s) { return s ? `<span class="chip ${UI.tone(s)}">${esc(s)}</span>` : ''; };
  UI.dateTone = function (d, T, renouv, prep) {
    if (d === null) return '';
    const j = d - T;
    return j < 0 ? 'red' : (j <= renouv ? 'red' : (j <= prep ? 'orange' : 'green'));
  };

  // ---------- Petites fenêtres ----------
  UI.toast = function (msg, kind) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  };
  // Message avec bouton « Annuler » (8 secondes). Ctrl + Z marche aussi.
  UI.toastUndo = function (msg, kind) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'ok') + ' undo';
    el.innerHTML = `<span>${esc(msg)}</span><button class="undo-b">↶ Annuler</button>`;
    el.querySelector('button').onclick = async () => { el.remove(); await UI.undo(); };
    box.appendChild(el);
    setTimeout(() => el.classList.add('out'), 8000);
    setTimeout(() => el.remove(), 8500);
  };
  UI.undo = async function () {
    try {
      const label = await S.undoLast();
      UI.toast(label ? 'Annulé : ' + label : 'Rien à annuler', label ? 'ok' : '');
    } catch (e) { UI.toast('Annulation impossible : ' + (e.message || e), 'err'); }
  };
  // Lance une action, puis propose « Annuler » si elle a changé quelque chose
  UI.act = async function (label, fn, toastMsg) {
    const before = S.history.length;
    const r = await S.undoable(label, fn);
    if (S.history.length > before) UI.toastUndo(toastMsg || label);
    return r;
  };

  UI.modal = function (title, bodyHtml, buttons, opts) {
    return new Promise(resolve => {
      const ov = document.createElement('div');
      ov.className = 'modal-ov';
      ov.innerHTML = `<div class="modal ${opts && opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="Fermer">✕</button></div><div class="modal-b">${bodyHtml}</div><div class="modal-f"></div></div>`;
      const f = ov.querySelector('.modal-f');
      (buttons || [{ label: 'Fermer', value: null }]).forEach(b => {
        const bt = document.createElement('button');
        bt.className = 'btn ' + (b.primary ? 'primary' : '') + (b.danger ? ' danger' : '');
        bt.textContent = b.label;
        bt.onclick = () => {
          if (b.value === 'form' && !UI.checkRequired(ov)) return;
          if (b.validate && !b.validate(ov)) return;
          close(b.value === 'form' ? UI.readForm(ov) : b.value);
        };
        f.appendChild(bt);
      });
      function close(v) { ov.remove(); document.removeEventListener('keydown', key); resolve(v); }
      function key(e) { if (e.key !== 'Escape') return; const tous = document.querySelectorAll('.modal-ov'); if (tous.length && tous[tous.length - 1] !== ov) return; e.stopImmediatePropagation(); close(null); }
      ov.querySelector('[data-x]').onclick = () => close(null);
      ov.addEventListener('mousedown', e => { if (e.target === ov) close(null); });
      document.addEventListener('keydown', key);
      document.body.appendChild(ov);
      UI.enhanceForm(ov);
      ov.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing && ((e.target.tagName === 'INPUT' && !/^(button|submit|file)$/.test(e.target.type)) || e.target.tagName === 'SELECT' || (e.target.tagName === 'TEXTAREA' && (e.ctrlKey || e.metaKey)))) { const pb = f.querySelector('.btn.primary'); if (pb) { e.preventDefault(); pb.click(); } }
      });
      const first = ov.querySelector('input,select,textarea');
      if (first) first.focus();
      if (opts && opts.onOpen) opts.onOpen(ov);
    });
  };
  UI.confirm = (title, text) => UI.modal(title, `<p>${esc(text)}</p>`, [{ label: 'Annuler', value: false }, { label: 'Confirmer', value: true, primary: true }]);

  // Formulaire : champs [{key,label,type,options,value,required,help}]
  UI.formHtml = function (fields) {
    return '<div class="form">' + fields.map(f => {
      const v = f.value === null || f.value === undefined ? '' : f.value;
      let input;
      if (f.type === 'select') input = `<select name="${f.key}">${['', ...f.options].map(o => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      else if (f.type === 'textarea') input = `<textarea name="${f.key}" rows="5">${esc(v)}</textarea>`;
      else if (f.type === 'date') input = `<input type="date" name="${f.key}" value="${esc(v)}">`;
      else if (f.type === 'number' || f.type === 'money') input = `<input type="text" inputmode="decimal" name="${f.key}" value="${esc(f.type === 'money' && v !== '' ? U.fmtNum(v) : v)}" data-num ${f.type === 'money' ? 'data-money placeholder="0 FCFA"' : ''}>`;
      else {
        const list = f.list || (f.suggest ? UI.distinct(f.suggest[0], f.suggest[1]) : null);
        const lid = 'dl-' + f.key + '-' + (++UI.dlSeq);
        input = `<input type="text" name="${f.key}" value="${esc(v)}" autocomplete="off" ${list && list.length ? `list="${lid}" placeholder="Écris ou choisis dans la liste…"` : ''}>${list && list.length ? `<datalist id="${lid}">${list.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
      }
      if (f.required) input = input.replace(/^<(input|select|textarea) /, '<$1 data-req ');
      return `<label class="fld ${f.type === 'textarea' || f.full ? 'full' : ''}" data-f="${f.key}"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${input}${f.help ? `<small>${esc(f.help)}</small>` : ''}<small class="err" hidden></small></label>`;
    }).join('') + '</div>';
  };
  // ---------- Contrôles à la saisie : message rouge sous la case ----------
  UI.fieldError = function (root, key, msg) {
    const el = root.querySelector(`[name="${key}"]`);
    const fld = el && el.closest('.fld');
    if (!fld) { UI.toast(msg, 'err'); return false; }
    let e = fld.querySelector('.err');
    if (!e) { e = document.createElement('small'); e.className = 'err'; fld.appendChild(e); }
    e.textContent = msg; e.hidden = false;
    fld.classList.add('bad');
    el.focus();
    return false;
  };
  UI.fieldWarn = function (root, key, msg) { // avertissement : un second clic confirme
    const el = root.querySelector(`[name="${key}"]`);
    if (el && el.dataset.warned === msg) return true;
    if (el) el.dataset.warned = msg;
    UI.fieldError(root, key, msg + ' Clique encore sur le bouton pour confirmer.');
    return false;
  };
  UI.checkRequired = function (root) {
    for (const el of root.querySelectorAll('[data-req]')) if (U.isBlank(el.value)) return UI.fieldError(root, el.name, 'Cette case est obligatoire.');
    for (const el of root.querySelectorAll('[data-num]')) if (!U.isBlank(el.value) && U.num(el.value) === null) return UI.fieldError(root, el.name, 'Écris un nombre (ex. 25 000).');
    return true;
  };
  document.addEventListener('input', e => {
    const fld = e.target.closest && e.target.closest('.fld.bad');
    if (fld) { fld.classList.remove('bad'); const er = fld.querySelector('.err'); if (er) er.hidden = true; delete e.target.dataset.warned; }
  }, true);
  document.addEventListener('change', e => {
    const fld = e.target.closest && e.target.closest('.fld.bad');
    if (fld) { fld.classList.remove('bad'); const er = fld.querySelector('.err'); if (er) er.hidden = true; }
  }, true);

  UI.dlSeq = 0;
  // Valeurs déjà saisies dans une colonne, les plus fréquentes d'abord (propositions de remplissage)
  UI.distinct = function (table, col, max) {
    const cnt = new Map();
    for (const r of S.all(table)) { const v = r[col]; if (U.isBlank(v)) continue; const k = String(v).trim(); cnt.set(k, (cnt.get(k) || 0) + 1); }
    return [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).slice(0, max || 80).map(x => x[0]);
  };
  // Saisie moderne : montants avec espaces, bouton « Aujourd'hui » sur les dates
  UI.enhanceForm = function (root) {
    root.querySelectorAll('input[data-money]').forEach(inp => {
      inp.addEventListener('input', () => {
        const raw = inp.value, pos = inp.selectionStart;
        const digitsBefore = raw.slice(0, pos).replace(/[^0-9]/g, '').length;
        const d = raw.replace(/[^0-9]/g, '');
        if (!d) { inp.value = ''; return; }
        const out = U.fmtNum(Number(d));
        inp.value = out;
        let i = 0, seen = 0;
        while (i < out.length && seen < digitsBefore) { if (/[0-9]/.test(out[i])) seen++; i++; }
        inp.setSelectionRange(i, i);
      });
    });
    root.querySelectorAll('.fld input[type=date]').forEach(inp => {
      if (inp.dataset.quick) return;
      inp.dataset.quick = '1';
      const box = document.createElement('div');
      box.className = 'quick';
      const set = d => { inp.value = U.iso(d); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
      const T = U.todayReal();
      [['Aujourd’hui', T], ['Hier', T - 1], ['Demain', T + 1]].forEach(([l, d]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chipbtn'; b.textContent = l; b.onclick = () => set(d); box.appendChild(b); });
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chipbtn'; b.textContent = '📅'; b.title = 'Ouvrir le calendrier'; b.onclick = () => { try { inp.showPicker(); } catch (e) { inp.focus(); } }; box.appendChild(b);
      inp.after(box);
    });
  };
  UI.readForm = function (root) {
    const o = {};
    root.querySelectorAll('[name]').forEach(el => {
      let v = el.value;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.hasAttribute('data-num')) v = U.num(v);
      else if (v === '') v = null;
      o[el.name] = v;
    });
    return o;
  };

  // ---------- Tableau modifiable ----------
  // cfg : { id, table, rows(), columns[], newRow(), canAdd, canDelete, actions[], toolbar[], statusKey, defaultSort, rowClass, title, help }
  UI.grid = function (container, cfg) {
    const st = UI.gridState.get(cfg.id) || { q: '', status: '', sort: cfg.defaultSort || null, desc: !!cfg.defaultDesc };
    UI.gridState.set(cfg.id, st);
    let rows = cfg.rows();
    const userHidden = UI.hiddenCols ? UI.hiddenCols(cfg.id) : [];
    const cols = cfg.columns.filter((c, i) => !c.hidden && (i === 0 || !userHidden.includes(c.key)));
    const val = (o, c) => c.get ? c.get(o) : (o.row ? o.row[c.key] : o[c.key]);
    const statuses = cfg.statusKey ? [...new Set(rows.map(o => cfg.statusKey(o)).filter(Boolean))] : [];
    if (st.q) {
      const q = U.norm(st.q);
      rows = rows.filter(o => cols.some(c => U.norm(display(o, c, true)).includes(q)));
    }
    if (st.status) rows = rows.filter(o => cfg.statusKey(o) === st.status);
    if (st.sort) {
      const c = cols.find(x => x.key === st.sort);
      if (c) rows = rows.slice().sort(U.by(o => sortVal(o, c), st.desc));
    }
    function sortVal(o, c) {
      const v = val(o, c);
      if (c.type === 'date') return U.dn(v);
      if (['number', 'money', 'pct', 'int'].includes(c.type)) return U.num(v);
      return v === null || v === undefined ? '' : String(v);
    }
    function display(o, c, plain) {
      const v = val(o, c);
      if (c.render && !plain) return c.render(o, v);
      if (v === null || v === undefined || v === '') return '';
      switch (c.type) {
        case 'date': return U.fmtDate(v);
        case 'money': return U.fmtNum(v);
        case 'number': return U.fmtNum(v, c.dec || 0);
        case 'int': return U.fmtNum(v);
        case 'pct': return U.fmtPct(v);
        default: return plain ? String(v) : U.esc(String(v));
      }
    }
    const total = cfg.rows().length;
    let html = `<div class="grid-wrap" data-grid="${cfg.id}">`;
    html += `<div class="grid-tools">`;
    if (cfg.title) html += `<h3 class="grid-title">${esc(cfg.title)}</h3>`;
    html += `<div class="grow"></div>`;
    if (UI.viewsHtml) html += UI.viewsHtml(cfg, st);
    html += `<input class="filter" type="search" placeholder="Filtrer ce tableau…" value="${esc(st.q)}" aria-label="Filtrer">`;
    // un statut choisi reste visible dans la liste, même si plus aucune ligne ne l’a (sinon le tableau paraît vide sans raison)
    if (st.status && !statuses.includes(st.status)) statuses.push(st.status);
    if (statuses.length) html += `<select class="status-f" aria-label="Statut"><option value="">${esc(cfg.statusLabel || 'Tous les statuts')}</option>${statuses.map(s => `<option ${s === st.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
    (cfg.toolbar || []).forEach((t, i) => { html += `<button class="btn ${t.primary ? 'primary' : ''}" data-tb="${i}">${esc(t.label)}</button>`; });
    if (UI.colsBtn) html += UI.colsBtn(cfg, userHidden);
    html += `<button class="btn" data-print title="Imprimer ce tableau (lignes filtrées et triées)">${UI.lu('printer')} Imprimer</button>`;
    if (cfg.canAdd !== false && cfg.table) html += `<button class="btn primary" data-add>${UI.lu('plus')} Ajouter</button>`;
    html += `</div>`;
    if (cfg.help) html += `<p class="help">${cfg.help}</p>`;
    html += `<div class="grid-scroll"><table class="grid"><thead><tr>`;
    cols.forEach(c => {
      const s = st.sort === c.key ? (st.desc ? ' ▼' : ' ▲') : '';
      html += `<th data-sort="${c.key}" class="${c.calc ? 'calc' : ''} ${UI.isLeftCol(c) ? 'tl' : 'tc'} ${c.cls || ''}" style="${c.width ? 'min-width:' + c.width + 'px' : ''}" title="${c.calc ? 'Calculé automatiquement' : 'Clique sur une case pour la modifier'}">${esc(c.label)}${s}</th>`;
    });
    if ((cfg.actions && cfg.actions.length) || cfg.canDelete !== false) html += `<th class="act"></th>`;
    html += `</tr></thead><tbody>`;
    if (!rows.length) {
      const filtre = total > 0;
      html += `<tr><td class="empty" colspan="${cols.length + 1}"><div class="empty-st">${UI.lu(filtre ? 'search-x' : 'inbox')}<b>${esc(filtre ? 'Aucun résultat avec ce filtre' : (cfg.emptyText || 'Aucune ligne pour le moment'))}</b><span>${filtre ? 'Efface le filtre ou choisis « Tous les statuts ».' : (cfg.canAdd !== false && cfg.table ? 'Clique sur « Ajouter » pour créer la première ligne.' : '')}</span></div></td></tr>`;
    }
    rows.forEach(o => {
      const hl = UI.highlight && UI.highlight.table === cfg.table && UI.highlight.id === o.id;
      html += `<tr data-id="${o.id}" class="${hl ? 'hl' : ''} ${cfg.rowClass ? cfg.rowClass(o) : ''}">`;
      cols.forEach(c => {
        const editable = !c.calc && cfg.table && c.edit !== false;
        const tone = c.tone ? c.tone(o, val(o, c)) : (c.status ? UI.tone(val(o, c)) : '');
        let content = display(o, c);
        if (c.status && !c.render) content = UI.chip(val(o, c));
        if (c.type === 'longtext' && content) content = `<div class="clamp" title="${esc(val(o, c) || '')}">${content}</div>`;
        const num = ['money', 'number', 'pct', 'int'].includes(c.type);
        html += `<td data-k="${c.key}" class="${c.onClick ? 'ck' : (editable ? 'ed' : 'ro')} ${num ? 'num' : ''} ${c.type === 'longtext' ? 'long' : ''} ${UI.isLeftCol(c) ? 'tl' : 'tc'} ${c.tone ? 'tone-' + tone : ''} ${c.cellCls || ''}">${content}</td>`;
      });
      if ((cfg.actions && cfg.actions.length) || cfg.canDelete !== false) {
        html += `<td class="act">`;
        (cfg.actions || []).forEach((a, i) => { if (!a.show || a.show(o)) html += `<button class="mini${a.icon ? ' ic' : ''}" data-act="${i}" title="${esc(a.title || a.label)}">${a.icon ? UI.lu(a.icon) + (a.text ? ' ' + esc(a.text) : '') : esc(a.label)}</button>`; });
        if (UI.attachBtn && cfg.table && !cfg.noAttach) html += UI.attachBtn(cfg.table, o.id);
        if (cfg.canDelete !== false && cfg.table) html += `<button class="mini del" data-del title="Supprimer la ligne">${UI.lu('trash-2')}</button>`;
        html += `</td>`;
      }
      html += `</tr>`;
    });
    html += `</tbody></table></div><div class="grid-foot">${rows.length} ligne(s)${rows.length !== total ? ' sur ' + total : ''}${cfg.foot ? ' · ' + cfg.foot : ''}</div></div>`;
    const oldSc = container.querySelector('.grid-scroll');
    const keep = oldSc ? [oldSc.scrollTop, oldSc.scrollLeft] : null;
    container.innerHTML = html;
    const root = container.querySelector('.grid-wrap');
    if (keep) { const sc = root.querySelector('.grid-scroll'); sc.scrollTop = keep[0]; sc.scrollLeft = keep[1]; }
    const flt = root.querySelector('.filter');
    flt.oninput = () => { st.q = flt.value; const pos = flt.selectionStart; UI.grid(container, cfg); const f2 = container.querySelector('.filter'); f2.focus(); f2.setSelectionRange(pos, pos); };
    if (UI.bindViews) UI.bindViews(root, cfg, st, () => UI.grid(container, cfg));
    const sf = root.querySelector('.status-f');
    if (sf) sf.onchange = () => { st.status = sf.value; UI.grid(container, cfg); };
    root.querySelectorAll('th[data-sort]').forEach(th => th.onclick = () => {
      const k = th.dataset.sort;
      if (st.sort === k) st.desc = !st.desc; else { st.sort = k; st.desc = false; }
      UI.grid(container, cfg);
    });
    (cfg.toolbar || []).forEach((t, i) => { const b = root.querySelector(`[data-tb="${i}"]`); if (b) b.onclick = () => t.run(); });
    root.querySelector('[data-print]').onclick = () => {
      const pc = cols.filter(c => !c.noPrint);
      const head = pc.map(c => ({ label: c.label, num: ['money', 'number', 'pct', 'int'].includes(c.type) }));
      const body = rows.map(o => pc.map(c => display(o, c, true)));
      UI.printTable(cfg.printTitle || cfg.title || App.title(App.page), head, body, (st.q || st.status) ? 'Filtre : ' + [st.q, st.status].filter(Boolean).join(' · ') : '');
    };
    const cb = root.querySelector('[data-cols]');
    if (cb) cb.onclick = e => { e.stopPropagation(); UI.colsMenu(cb, cfg); };
    const add = root.querySelector('[data-add]');
    if (add) add.onclick = async () => {
      if (cfg.addForm) { UI.act('Ajout', () => cfg.addForm(), 'Ligne ajoutée'); return; }
      const r = await S.undoable('Ajout', () => UI.addForm(cfg, cols));
      if (!r) return;
      st.q = ''; st.status = '';
      UI.highlight = { table: cfg.table, id: r.id, scroll: true };
      UI.rerender();
    };
    root.querySelectorAll('tbody tr[data-id]').forEach(tr => {
      const id = Number(tr.dataset.id);
      const o = rows.find(x => x.id === id);
      tr.querySelectorAll('[data-act]').forEach(b => b.onclick = e => { e.stopPropagation(); const a = cfg.actions[Number(b.dataset.act)]; UI.act(a.label.replace(/^[^\wÀ-ÿ]+/, ''), () => a.run(o)); });
      const pj = tr.querySelector('[data-pj]');
      if (pj) pj.onclick = e => { e.stopPropagation(); UI.attachments(cfg.table, o.id, cols.slice(0, 2).map(c => display(o, c, true)).filter(Boolean).join(' · ')); };
      const eye = tr.querySelector('[data-eye]');
      if (eye) eye.onclick = e => { e.stopPropagation(); UI.attachMenu(eye, cfg.table, o.id); };
      const del = tr.querySelector('[data-del]');
      if (del) del.onclick = async e => {
        e.stopPropagation();
        const label = cols.slice(0, 3).map(c => display(o, c, true)).filter(Boolean).join(' · ');
        if (await UI.confirm('Supprimer la ligne', 'Supprimer « ' + (label || 'ligne vide') + ' » ? Tu pourras annuler juste après (bouton « Annuler » ou Ctrl + Z).')) {
          await UI.act('Suppression', async () => {
            await S.remove(cfg.table, id);
            if (cfg.onDelete) await cfg.onDelete(o);
          }, 'Ligne supprimée');
        }
      };
      tr.querySelectorAll('td.ck').forEach(td => td.onclick = () => { const c = cols.find(x => x.key === td.dataset.k); c.onClick(o, td); });
      tr.querySelectorAll('td.ed').forEach(td => td.onclick = () => {
        const c = cols.find(x => x.key === td.dataset.k);
        UI.editCell(td, cfg, c, o);
      });
    });
    const hlRow = root.querySelector('tr.hl');
    if (hlRow && UI.highlight && UI.highlight.scroll) { hlRow.scrollIntoView({ block: 'center' }); UI.highlight.scroll = false; UI.highlight.justScrolled = true; }
  };

  // Ajout d'une ligne : fenêtre de saisie qui demande les informations du tableau
  UI.addForm = async function (cfg, cols) {
    const sch = S.schema.tables[cfg.table] || {};
    const def = cfg.newRow ? cfg.newRow() : {};
    const fake = { row: Object.assign({}, def), id: null };
    const usable = cols.filter(c => !c.calc && c.edit !== false && !c.onClick && sch[c.key] !== undefined);
    const firstText = usable.find(c => (!c.type || c.type === 'text') && ((!c.list && !c.options) || c.combo));
    const fields = usable.map(c => {
      const f = { key: c.key, label: c.label, value: def[c.key] === undefined ? null : def[c.key] };
      if (c.type === 'date') f.type = 'date';
      else if (c.type === 'money') f.type = 'money';
      else if (['number', 'int', 'pct'].includes(c.type)) { f.type = 'number'; if (c.type === 'pct') f.help = 'En % (ex. 80)'; if (c.type === 'pct' && f.value !== null) f.value = Math.round(f.value * 100); }
      else if (c.type === 'longtext') f.type = 'textarea';
      else if (c.combo) { f.type = 'text'; f.list = [...new Set(UI.optionsFor(c, fake).concat(UI.distinct(cfg.table, c.key)))].filter(Boolean); }
      else if (c.type === 'select' || c.list || c.options) { f.type = 'select'; f.options = UI.optionsFor(c, fake); }
      else { f.type = 'text'; f.suggest = [cfg.table, c.key]; }
      if (c === firstText) f.required = true;
      return f;
    });
    const title = 'Ajouter : ' + (cfg.title || 'nouvelle ligne').replace(/\s*\(.*$/, '');
    const r = await UI.modal(title, `<p class="help">Remplis ce que tu sais. Les colonnes calculées se rempliront seules ; tu pourras compléter la ligne ensuite dans le tableau.</p>` + UI.formHtml(fields),
      [{ label: 'Annuler', value: null }, { label: 'Ajouter la ligne', value: 'form', primary: true, validate: ov => {
        const f = UI.readForm(ov);
        if (firstText && U.isBlank(f[firstText.key])) return UI.fieldError(ov, firstText.key, '« ' + firstText.label + ' » est obligatoire.');
        if (firstText && S.all(cfg.table).some(x => U.norm(x[firstText.key]) === U.norm(f[firstText.key])) && !UI.fieldWarn(ov, firstText.key, 'Une ligne « ' + f[firstText.key] + ' » existe déjà.')) return false;
        return true;
      } }], { wide: fields.length > 6 });
    if (!r) return null;
    const row = Object.assign({}, def);
    for (const c of usable) {
      let v = r[c.key];
      if (c.type === 'pct' && v !== null && v !== undefined) v = v / 100;
      if (c.type === 'int' && v !== null && v !== undefined) v = Math.round(v);
      if (v === undefined) continue;
      if (v === null && def[c.key] !== undefined) continue;
      row[c.key] = v;
    }
    if (cfg.onEdit) {
      const o = { row: Object.assign({}, row), id: null };
      for (const c of usable) if (!U.isBlank(row[c.key])) Object.assign(row, cfg.onEdit(o, c.key, row[c.key]) || {});
    }
    const ins = await S.insert(cfg.table, row);
    UI.toastUndo('Ligne ajoutée');
    return ins;
  };

  UI.optionsFor = function (c, o) {
    if (typeof c.options === 'function') return c.options(o);
    if (Array.isArray(c.options)) return c.options;
    if (c.list) return S.listValues(c.list);
    return [];
  };

  // Case à rouvrir après le recalcul (touche Tab, clic sur une autre case)
  UI.pendingEdit = null;
  UI.cellRef = function (td) {
    const wrap = td.closest('.grid-wrap'), tr = td.closest('tr[data-id]');
    return wrap && tr ? { grid: wrap.dataset.grid, id: Number(tr.dataset.id), key: td.dataset.k } : null;
  };
  UI.resumeEdit = function () {
    const p = UI.pendingEdit;
    UI.pendingEdit = null;
    if (!p) return;
    const td = document.querySelector(`.grid-wrap[data-grid="${p.grid}"] tr[data-id="${p.id}"] td[data-k="${p.key}"]`);
    if (td && td.classList.contains('ed')) { td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); td.click(); }
  };
  UI.nextCell = function (td, back) {
    const tb = td.closest('tbody');
    const all = [...tb.querySelectorAll('td.ed')].filter(x => !x.classList.contains('long'));
    const i = all.indexOf(td);
    return all[i + (back ? -1 : 1)] || null;
  };
  // Clic sur une autre case pendant une saisie : on l'ouvre juste après l'enregistrement
  document.addEventListener('mousedown', e => {
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest('table.grid td')) return;
    const td = e.target.closest && e.target.closest('table.grid td.ed');
    if (td && !td.contains(a) && !td.classList.contains('long')) UI.pendingEdit = UI.cellRef(td);
  }, true);

  UI.editCell = function (td, cfg, c, o) {
    if (td.querySelector('input,select,textarea')) return;
    const tabTo = e => {
      const n = UI.nextCell(td, e.shiftKey);
      UI.pendingEdit = n ? UI.cellRef(n) : null;
    };
    const cur = o.row[c.key];
    const save = async v => {
      if (c.parse) v = c.parse(v);
      if (v === cur || (v === null && (cur === null || cur === ''))) { UI.rerender(); return; }
      const patch = { [c.key]: v };
      if (cfg.onEdit) Object.assign(patch, cfg.onEdit(o, c.key, v) || {});
      if (cfg.check) { const w = cfg.check(o, c.key, v); if (w) UI.toast(w, 'err'); }
      if (UI.checkMoney) { const w = UI.checkMoney(cfg, c, v); if (w) UI.toast(w, 'err'); }
      await S.undoable('Modification de « ' + c.label + ' »', () => S.update(cfg.table, o.id, patch));
    };
    if (c.type === 'longtext') {
      UI.modal(c.label, `<textarea class="big" name="v" rows="10">${esc(cur || '')}</textarea>`, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }],
        { onOpen: ov => { const t = ov.querySelector('textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); } })
        .then(r => { if (r) save(r.v); });
      return;
    }
    let el;
    if ((c.type === 'select' || c.list || c.options) && !c.combo) {
      el = document.createElement('select');
      const opts = UI.optionsFor(c, o);
      const all = ['', ...opts];
      if (cur && !opts.includes(cur)) all.push(cur);
      el.innerHTML = all.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
      el.onchange = () => { el.onblur = null; save(el.value === '' ? null : el.value); };
      el.onblur = () => UI.rerender();
      el.onkeydown = e => {
        if (e.key === 'Tab') { e.preventDefault(); el.onblur = null; el.onchange = null; tabTo(e); save(el.value === '' ? null : el.value); }
        if (e.key === 'Escape') { el.onblur = null; UI.rerender(); }
      };
    } else {
      el = document.createElement('input');
      if (c.type === 'date') { el.type = 'date'; el.value = cur || ''; }
      else {
        el.type = 'text'; el.value = cur === null || cur === undefined ? '' : cur;
        el.autocomplete = 'off';
        if (!['number', 'money', 'int', 'pct'].includes(c.type) && cfg.table && !c.get) {
          const vals = [...new Set((c.combo ? UI.optionsFor(c, o) : []).concat(UI.distinct(cfg.table, c.key)))].filter(x => x && x !== String(cur || ''));
          if (vals.length) { const dl = document.createElement('datalist'); dl.id = 'dlg-' + (++UI.dlSeq); dl.innerHTML = vals.map(x => `<option value="${esc(x)}">`).join(''); td.appendChild(dl); el.setAttribute('list', dl.id); }
        }
      }
      const commit = () => {
        let v = el.value.trim();
        if (c.type === 'date') v = v === '' ? null : v;
        else if (['number', 'money', 'int', 'pct'].includes(c.type)) { v = U.num(v); if (c.type === 'pct' && v !== null && v > 1) v = v / 100; if (c.type === 'int' && v !== null) v = Math.round(v); }
        else v = v === '' ? null : v;
        save(v);
      };
      el.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); el.onblur = null; commit(); }
        if (e.key === 'Tab') { e.preventDefault(); el.onblur = null; tabTo(e); commit(); }
        if (e.key === 'Escape') { el.onblur = null; UI.pendingEdit = null; UI.rerender(); }
      };
      el.onblur = commit;
    }
    const dlKeep = td.querySelector('datalist');
    td.innerHTML = '';
    td.appendChild(el);
    if (dlKeep) td.appendChild(dlKeep);
    el.focus();
    if (el.select && el.type === 'text') el.select();
  };

  // ---------- Cartes chiffres clés ----------
  // Colonnes de texte long gardées à gauche ; les autres données sont centrées
  UI.isLeftCol = c => c.type === 'longtext' || (c.width || 0) >= 170 || /libell|designation|d[ée]signation|objet|note|point|observ|comment|contact|quoi|tache|t[aâ]che|^nom$|projet|cause|action|objectif|calcul|adresse|prestation|fournisseur|motif|detail|d[ée]tail|description|immatric|vehicule|v[ée]hicule|article/i.test(c.key + ' ' + (c.label || '')) && !/date|statut|n°|num|montant|fait|avancement|%/i.test(c.label || '');
  UI.kpiLen = function (v) {
    const n = String(v === undefined || v === null ? '' : v).replace(/<[^>]*>/g, '').trim().length;
    return n > 11 ? 'long' : n > 7 ? 'mid' : '';
  };
  UI.kpi = function (o) {
    const ic = UI.icFor(o.label);
    return `<div class="kpi ${o.tone || ''} ${o.go ? 'link' : ''}" ${o.go ? `data-go="${o.go}"` : ''}>${ic ? `<span class="kpi-ic">${UI.lu(ic)}</span>` : ''}<div class="kpi-l">${esc(o.label)}</div><div class="kpi-v ${UI.kpiLen(o.value)}">${o.value}</div>${o.sub ? `<div class="kpi-s">${o.sub}</div>` : ''}</div>`;
  };

  // ---------- Tableau croisé (type TCD) ----------
  UI.pivot = function (rows, rowFn, colFn, valFn, opts) {
    opts = opts || {};
    const rk = new Map(), ck = new Map(), cell = new Map();
    for (const r of rows) {
      const a = rowFn(r), b = colFn ? colFn(r) : 'Total', v = U.n0(valFn(r));
      if (a === null || a === undefined) continue;
      rk.set(a, true); ck.set(b, true);
      cell.set(a + '\u0001' + b, (cell.get(a + '\u0001' + b) || 0) + v);
    }
    const R = [...rk.keys()].sort(opts.rowSort || U.by(x => x));
    const Cc = [...ck.keys()].sort(opts.colSort || U.by(x => x));
    const fmt = opts.fmt || (v => U.fmtNum(v));
    const lab = opts.label || (x => x);
    const clab = opts.colLabel || lab;
    let h = `<div class="grid-scroll"><table class="grid pivot"><thead><tr><th>${esc(opts.corner || '')}</th>${Cc.map(c => `<th class="num">${esc(clab(c))}</th>`).join('')}${colFn ? '<th class="num tot">Total</th>' : ''}</tr></thead><tbody>`;
    const colTot = new Map();
    let grand = 0;
    for (const a of R) {
      let rt = 0;
      h += `<tr><td>${esc(lab(a))}</td>`;
      for (const b of Cc) {
        const v = cell.get(a + '\u0001' + b) || 0;
        rt += v; colTot.set(b, (colTot.get(b) || 0) + v);
        h += `<td class="num">${v ? fmt(v) : ''}</td>`;
      }
      grand += rt;
      if (colFn) h += `<td class="num tot">${fmt(rt)}</td>`;
      h += `</tr>`;
    }
    h += `<tr class="tot"><td>Total</td>${Cc.map(b => `<td class="num">${fmt(colTot.get(b) || 0)}</td>`).join('')}${colFn ? `<td class="num">${fmt(grand)}</td>` : ''}</tr>`;
    h += `</tbody></table></div>`;
    if (!R.length) h = `<p class="help">Aucune donnée pour ce tableau.</p>`;
    return h;
  };

  // ---------- Graphiques ----------
  UI.charts = [];
  UI.clearCharts = function () { UI.charts.forEach(c => c.destroy()); UI.charts = []; };
  UI.PAL = ['#2F5597', '#ED7D31', '#70AD47', '#C00000', '#7F7F7F', '#FFC000', '#5B9BD5', '#264478'];
  UI.chart = function (canvas, cfg) {
    if (!G.Chart) return;
    Chart.defaults.font.family = 'Segoe UI, system-ui, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#3a4250';
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: 'bottom' } } }, cfg.options || {});
    UI.charts.push(new Chart(canvas, cfg));
  };

  // ---------- Impression adaptée au format (A4, portrait ou paysage, réduit à la largeur) ----------
  UI.printTable = function (title, head, body, note) {
    // Colonnes vides retirées pour tenir dans la page
    const keep = head.map((h, i) => body.some(r => !U.isBlank(r[i])));
    if (keep.some(k => !k) && keep.some(k => k)) { head = head.filter((h, i) => keep[i]); body = body.map(r => r.filter((v, i) => keep[i])); }
    const t = `<table class="ptab"><thead><tr>${head.map(h => `<th class="${h.num ? 'num' : ''}"><div class="c">${esc(h.label)}</div></th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((v, i) => `<td class="${head[i].num ? 'num' : ''}"><div class="c">${esc(v === null || v === undefined ? '' : v)}</div></td>`).join('')}</tr>`).join('')}</tbody></table>`;
    UI.printDoc(title, (note ? `<p class="pnote">${esc(note)}</p>` : '') + t + `<p class="pnote">${body.length} ligne(s)</p>`);
  };
  UI.printNode = function (title, node) {
    const c = node.cloneNode(true);
    // Les graphiques deviennent des images
    const src = [...node.querySelectorAll('canvas')];
    c.querySelectorAll('canvas').forEach((cv, i) => { const img = document.createElement('img'); try { img.src = src[i].toDataURL('image/png'); } catch (e) { } img.className = 'pchart'; cv.replaceWith(img); });
    c.querySelectorAll('button, .grid-tools input, .grid-tools select, .head-btns, .act, th.act, .quick, .tcd-ctl, [data-print]').forEach(x => x.remove());
    c.querySelectorAll('.grid-scroll').forEach(x => { x.style.maxHeight = 'none'; x.style.overflow = 'visible'; });
    c.querySelectorAll('.dd').forEach(x => x.classList.add('open'));
    c.querySelectorAll('.clamp').forEach(x => x.classList.remove('clamp'));
    UI.printDoc(title, c.innerHTML, true);
  };
  UI.printDoc = function (title, html, rich) {
    let zone = document.getElementById('printzone');
    if (zone) zone.remove();
    zone = document.createElement('div');
    zone.id = 'printzone';
    zone.className = rich ? 'rich' : '';
    zone.innerHTML = `<div class="phead"><img src="img/logo-dc.png" alt=""><div><b>${esc(title)}</b><small>SUIVI ATTACHÉ(E) DE DIRECTION · imprimé le ${U.fmtDate(U.iso(U.todayReal()))}</small></div></div><div class="pbody">${html}</div>`;
    document.body.appendChild(zone);
    // Choix du format : paysage si le contenu est large, puis réduction pour tenir dans la largeur de la page
    const body = zone.querySelector('.pbody');
    zone.style.width = 'max-content';
    const natural = Math.max(body.scrollWidth, ...[...body.querySelectorAll('table')].map(t => t.scrollWidth));
    const portraitW = 718, landscapeW = 1047; // A4 moins les marges, en pixels (96 ppp)
    const landscape = natural > portraitW;
    const avail = landscape ? landscapeW : portraitW;
    const z = Math.max(0.45, Math.min(1, avail / natural));
    let st = document.getElementById('printpage');
    if (!st) { st = document.createElement('style'); st.id = 'printpage'; document.head.appendChild(st); }
    st.textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm 8mm 12mm; } #printzone .pbody { zoom: ${z.toFixed(3)}; } #printzone { width: ${avail}px; }`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); zone.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 60);
  };

  UI.rerender = function () { if (G.App) G.App.render(); };
  G.UI = UI;
})(window);
