// Version 1 (suite) : postes du personnel modifiables, cartes « Où en sont les études » en tête,
// et barre « Enregistré · Annuler la dernière action » après chaque modification d’un tableau.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, esc = U.esc;

  // ================= POSTES DU PERSONNEL =================
  const POSTES0 = ['Chauffeur PDG', 'Chauffeur', 'Agent d’entretien', 'Agent de ménage', 'Cuisinière', 'Gardien', 'Jardinier', 'Autre'];
  if (L.LISTES && !L.LISTES.postes_personnel) L.LISTES.postes_personnel = 'Postes du personnel du PDG';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.postes_personnel) L.DEFAULT_LISTES.postes_personnel = POSTES0.map(x => [x]);
  P.postesPersonnel = () => { const l = S.listValues('postes_personnel'); return [...new Set((l.length ? l : POSTES0).concat(S.all('personnel').map(r => r.poste)).filter(Boolean))]; };

  const pe0 = CFG.personnel;
  if (pe0) CFG.personnel = C => {
    const c = pe0(C);
    c.columns = c.columns.map(x => x.key === 'poste' ? Object.assign({}, x, { options: () => P.postesPersonnel(), combo: true, help: 'Écris un poste ou choisis-le dans la liste (bouton « Postes » pour les gérer).' }) : x);
    return c;
  };

  P.gererPostes = async function () {
    if (P.estUtilisateur && P.estUtilisateur() && !(await P.demanderAdmin('Modifier les postes'))) return;
    const lignes = P.postesPersonnel();
    const ligne = (v, i) => `<div class="po-l" data-i="${i}"><input type="text" class="po-v" value="${esc(v)}" data-old="${esc(v)}"><small class="muted">${S.all('personnel').filter(r => r.poste === v).length} personne(s)</small><button type="button" class="btn po-x" title="Retirer ce poste">${UI.lu('trash-2')}</button></div>`;
    const html = `<p class="help">Modifie le nom d’un poste : les personnes qui l’occupent suivent. Ajoute un poste avec le bouton en bas.</p><div class="po-ls">${lignes.map(ligne).join('')}</div><button type="button" class="btn po-add">${UI.lu('plus')} Ajouter un poste</button>`;
    const r = await UI.modal('Postes du personnel', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true, validate: ov => {
      const vs = [...ov.querySelectorAll('.po-v')].map(x => x.value.trim()).filter(Boolean);
      if (new Set(vs.map(v => U.norm(v))).size !== vs.length) { UI.toast('Deux postes ont le même nom', 'err'); return false; }
      P._postesLus = [...ov.querySelectorAll('.po-l')].map(l => { const i = l.querySelector('.po-v'); return { old: i.dataset.old || '', nv: i.value.trim(), suppr: l.classList.contains('po-del') }; });
      return true;
    } }], { onOpen: ov => {
      const box = ov.querySelector('.po-ls');
      const brancher = () => box.querySelectorAll('.po-x').forEach(b => b.onclick = () => { const l = b.closest('.po-l'); const n = S.all('personnel').filter(x => x.poste === l.querySelector('.po-v').dataset.old).length; if (n && !confirm(n + ' personne(s) occupent ce poste. Le retirer de la liste quand même ? (leur fiche garde le poste)')) return; l.classList.toggle('po-del'); });
      brancher();
      ov.querySelector('.po-add').onclick = () => { box.insertAdjacentHTML('beforeend', ligne('', box.children.length).replace(/data-old="[^"]*"/, 'data-old=""')); brancher(); box.lastElementChild.querySelector('input').focus(); };
    } });
    if (!r || !P._postesLus) return;
    const lus = P._postesLus; P._postesLus = null;
    const garder = lus.filter(x => !x.suppr && x.nv);
    // Renommer chez les personnes concernées
    let nRen = 0;
    for (const x of garder) if (x.old && x.old !== x.nv) for (const p of S.all('personnel').filter(p => p.poste === x.old)) { await S.update('personnel', p.id, { poste: x.nv }); nRen++; }
    // Réécrire la liste
    for (const l of S.list('postes_personnel')) await S.remove('listes', l.id);
    await S.batchInsert('listes', garder.map((x, i) => ({ liste: 'postes_personnel', valeur: x.nv, nombre: null, ordre: i + 1 })));
    UI.toast('Postes enregistrés' + (nRen ? ' · ' + nRen + ' fiche(s) mise(s) à jour' : ''), 'ok');
    App.render();
  };

  const pp0 = P.personnel;
  if (pp0) P.personnel = function (el) {
    const out = pp0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('.bt-postes')) { const b = document.createElement('button'); b.className = 'btn bt-postes'; b.innerHTML = UI.lu('briefcase') + ' Postes'; b.title = 'Ajouter un poste ou modifier les postes existants'; b.onclick = () => P.gererPostes(); hb.appendChild(b); }
    return out;
  };


  // ================= ÉTUDES & PROJETS : « Où en sont les études » en tête, grandes cartes, icônes =================
  const LISTE_ET = { pb: ['etapes_commune', 'building-2'], ai: ['etapes_minee', 'landmark'], eies: ['etapes_eies', 'leaf'], eval: ['etapes_eval', 'gauge'] };
  // Icône selon l’avancement (fraction 0 à 1) ou le nom de l’étape
  P.iconeAvancement = (f, nom) => {
    const n = String(nom || '');
    if (/bloqu|refus/i.test(n)) return ['octagon-x', 'av-bloque'];
    if (/factur/i.test(n)) return ['piggy-bank', 'av-facture'];
    if (/obtenu|approuv|délivr|sign[ée]/i.test(n) || f >= 0.99) return ['badge-check', 'av-fini'];
    if (f === null || f === undefined || isNaN(f)) return ['circle-help', 'av-0'];
    if (f <= 0.05) return ['file-text', 'av-0'];
    if (f < 0.35) return ['file-up', 'av-1'];
    if (f < 0.6) return ['hourglass', 'av-2'];
    if (f < 0.85) return ['clock', 'av-3'];
    return ['calendar-check', 'av-4'];
  };
  const pctTxt = t => { const m = /(\d+(?:[.,]\d+)?)\s*%/.exec(t || ''); return m ? Number(m[1].replace(',', '.')) / 100 : null; };
  const pv0 = P.projVue;
  if (pv0) P.projVue = function (box, C) {
    const out = pv0.apply(this, arguments);
    try {
      const pipe = box.querySelector('.card.pv-pipe'), rap = box.querySelector('.card.pv-rap'), faire = box.querySelector('.card.pv-faire');
      if (pipe) { if (rap) rap.after(pipe); else box.prepend(pipe); }
      if (pipe && faire && pipe.compareDocumentPosition(faire) & Node.DOCUMENT_POSITION_PRECEDING) pipe.after(faire);
      if (pipe) {
        pipe.classList.add('pv-big');
        pipe.querySelectorAll('.pv-et').forEach(et => {
          const h = et.querySelector('.pv-et-h'); if (!h) return;
          const id = ([...h.classList].find(c => /^et-/.test(c)) || '').slice(3);
          const cfg = LISTE_ET[id] || [null, 'folder-kanban'];
          const moy = pctTxt((h.querySelector('span') || {}).textContent);
          h.insertAdjacentHTML('afterbegin', `<span class="pv-et-ic et-${id}">${UI.lu(cfg[1])}</span>`);
          h.insertAdjacentHTML('beforeend', `<span class="pv-et-bar"><i style="width:${Math.round((moy || 0) * 100)}%"></i></span>`);
          const etapes = cfg[0] ? S.list(cfg[0]) : [];
          et.querySelectorAll('.pv-step').forEach(st => {
            const nom = ((st.querySelector('span') || {}).textContent || '').trim();
            const e = etapes.find(x => x.valeur === nom);
            const f = e ? U.num(e.nombre) : null;
            const [ic, cls] = P.iconeAvancement(f, nom);
            st.classList.add(cls);
            st.insertAdjacentHTML('afterbegin', `<span class="pv-st-ic">${UI.lu(ic)}</span>`);
            if (f !== null) st.insertAdjacentHTML('beforeend', `<span class="pv-st-bar" title="${Math.round(f * 100)} % de l’étude"><i style="width:${Math.round(f * 100)}%"></i></span>`);
          });
        });
      }
      // Cartes projet : icône selon l’avancement de chaque étude
      box.querySelectorAll('.pv-card .pv-c-et > span').forEach(sp => {
        const f = pctTxt((sp.querySelector('b') || {}).textContent);
        const [ic, cls] = P.iconeAvancement(f, sp.title);
        sp.classList.add(cls); sp.insertAdjacentHTML('afterbegin', UI.lu(ic));
      });
      box.querySelectorAll('.pv-card').forEach(c => {
        const h = c.querySelector('.pv-c-h b'); if (!h) return;
        const t = c.classList.contains('t-red') ? 'octagon-x' : c.classList.contains('t-green') ? 'circle-check' : c.classList.contains('t-grey') ? 'flag' : 'clock-alert';
        h.insertAdjacentHTML('afterbegin', `<span class="pv-c-ic">${UI.lu(t)}</span>`);
      });
    } catch (e) { console.warn(e); }
    return out;
  };


  // L’ordre final : rapports, « Où en sont les études », projets, « À faire maintenant »
  const pj0 = P.projets;
  if (pj0) P.projets = function (el) {
    const out = pj0.apply(this, arguments);
    try {
      const pipe = el.querySelector('.card.pv-pipe'), rap = el.querySelector('.card.pv-rap');
      // Ordre : rapports, projets rangés par ordre d’attention, « Où en sont les études », « À faire maintenant »
      const cartes = el.querySelector('.card.pv-cartes'), faire = el.querySelector('.card.pv-faire');
      if (pipe) { if (cartes) cartes.after(pipe); else if (rap) rap.after(pipe); }
      if (pipe && faire) pipe.after(faire);
    } catch (e) { console.warn(e); }
    return out;
  };

  // ================= ICÔNES « ANNULER » ET « ENREGISTRER » EN HAUT DE TOUTES LES PAGES =================
  // Comme la barre d’accès rapide d’Office (en haut à gauche) : Enregistrer puis Annuler.
  // Le logiciel enregistre chaque case dès qu’elle est quittée ; « Enregistrer » valide la case en cours
  // et confirme que tout est enregistré. « Annuler » reprend l’historique existant (S.history, UI.undo).
  const qat = document.createElement('div'); qat.className = 'qat'; qat.setAttribute('role', 'group'); qat.setAttribute('aria-label', 'Enregistrer et annuler');
  qat.innerHTML = `<button type="button" class="qbtn q-save" aria-label="Enregistrer les modifications">${UI.lu('save')}<i class="q-dot"></i></button><button type="button" class="qbtn q-undo" aria-label="Annuler la dernière action">${UI.lu('undo-2')}<b class="q-n"></b></button><button type="button" class="qbtn q-redo" aria-label="Rétablir l’action annulée">${UI.lu('undo-2')}</button>`;
  const top = document.getElementById('top'); if (top) top.prepend(qat);
  const bSave = qat.querySelector('.q-save'), bUndo = qat.querySelector('.q-undo'), bRedo = qat.querySelector('.q-redo');
  // Pile « Rétablir » : ce que l’on vient d’annuler, pour le refaire (Ctrl + Y)
  P.redoPile = [];
  let enRedo = false;
  const enSaisie = () => { const a = document.activeElement; return !!(a && a.closest && a.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.dataset.v0 !== undefined && a.value !== a.dataset.v0); };
  let flash = null;
  P.majQat = function (ok) {
    const n = S.history.length, last = S.history[n - 1];
    bUndo.disabled = !n;
    bUndo.title = n ? 'Annuler la dernière action (Ctrl + Z) : ' + last.label : 'Rien à annuler';
    bUndo.querySelector('.q-n').textContent = n > 1 ? String(Math.min(n, 99)) : '';
    const rn = P.redoPile.length;
    bRedo.disabled = !rn;
    bRedo.title = rn ? 'Rétablir (Ctrl + Y) : ' + P.redoPile[rn - 1].label : 'Rien à rétablir';
    const sale = enSaisie();
    bSave.classList.toggle('dirty', sale);
    bSave.title = sale ? 'Enregistrer la case en cours (Ctrl + S)' : 'Toutes les modifications sont enregistrées (Ctrl + S)';
    if (ok) { bSave.classList.add('ok'); clearTimeout(flash); flash = setTimeout(() => bSave.classList.remove('ok'), 1600); }
  };
  // Valeur de départ de chaque champ, pour savoir s’il y a une saisie en cours
  document.addEventListener('focusin', e => { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { t.dataset.v0 = t.value; P.majQat(); } });
  document.addEventListener('input', e => { if (e.target && e.target.closest && e.target.closest('#main')) P.majQat(); });
  P.enregistrerTout = async function () {
    const a = document.activeElement;
    if (a && a.closest && a.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
      a.dispatchEvent(new Event('change', { bubbles: true })); a.blur();
      await new Promise(r => setTimeout(r, 250));
    }
    P.majQat(true);
    UI.toast('Toutes les modifications sont enregistrées', 'ok');
  };
  bSave.onclick = () => P.enregistrerTout();
  bUndo.onclick = async () => { if (!S.history.length) return; await UI.undo(); P.majQat(); };
  P.retablir = async function () {
    const g = P.redoPile.pop();
    if (!g) { UI.toast('Rien à rétablir', 'info'); P.majQat(); return; }
    enRedo = true;
    try {
      await S.undoable(g.label, async () => {
        for (const op of g.ops) {
          if (op.k === 'upd') { if (S.get(op.t, op.id)) await S.update(op.t, op.id, op.after); }
          else if (op.k === 'ins') { const r = Object.assign({}, op.row); delete r.id; await S.insert(op.t, r); }
          else if (op.k === 'del') { const x = S.all(op.t).slice().reverse().find(r => Object.keys(op.row).filter(k => k !== 'id').every(k => String(r[k] ?? '') === String(op.row[k] ?? ''))); if (x) await S.remove(op.t, x.id); }
        }
      });
      UI.toast('Rétabli : ' + g.label, 'ok');
    } catch (e) { UI.toast('Rétablir impossible : ' + (e.message || e), 'err'); }
    finally { enRedo = false; }
    P.majQat();
  };
  bRedo.onclick = () => P.retablir();
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || (e.shiftKey && k === 'z')) && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !document.querySelector('.modal-ov')) { e.preventDefault(); P.retablir(); }
  });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); P.enregistrerTout(); } });
  const und0 = S.undoable;
  S.undoable = async function () {
    const imbrique = !!S.rec, last0 = S.history[S.history.length - 1];
    const r = await und0.apply(this, arguments);
    const last = S.history[S.history.length - 1];
    if (!imbrique && !enRedo && last && last !== last0) P.redoPile = [];
    if (!imbrique) P.majQat(!!last && last !== last0);
    return r;
  };
  const ul0 = S.undoLast;
  S.undoLast = async function () {
    const g = S.history[S.history.length - 1];
    let redo = null;
    if (g) redo = { label: g.label, ops: g.ops.map(op => {
      if (op.k === 'upd') { const r = S.get(op.t, op.id) || {}; return { k: 'upd', t: op.t, id: op.id, after: Object.fromEntries(Object.keys(op.before || {}).map(k => [k, r[k] === undefined ? null : r[k]])) }; }
      if (op.k === 'ins') { const r = S.get(op.t, op.id); return r ? { k: 'ins', t: op.t, row: Object.assign({}, r) } : null; }
      if (op.k === 'del') return { k: 'del', t: op.t, row: Object.assign({}, op.row) };
      return null;
    }).filter(Boolean) };
    const r = await ul0.apply(this, arguments);
    if (r && redo && redo.ops.length) { P.redoPile.push(redo); if (P.redoPile.length > 40) P.redoPile.shift(); }
    setTimeout(() => P.majQat(), 0); return r;
  };
  // Plus de message « Annuler » en bas : l’icône en haut le remplace
  const tu0 = UI.toastUndo;
  UI.toastUndo = function (msg, kind) { P.majQat(true); return UI.toast(msg, kind || 'ok'); };
  P.majQat();

  // ================= POSTE : écrit ou choisi dans la liste, partout (personnel et chauffeurs) =================
  const ajouterPoste = async v => {
    v = String(v || '').trim(); if (!v) return;
    if (S.listValues('postes_personnel').some(x => U.norm(x) === U.norm(v))) return;
    if (!S.list('postes_personnel').length) await S.batchInsert('listes', POSTES0.map((x, i) => ({ liste: 'postes_personnel', valeur: x, nombre: null, ordre: i + 1 })));
    if (!S.listValues('postes_personnel').some(x => U.norm(x) === U.norm(v))) await ins1.call(S, 'listes', { liste: 'postes_personnel', valeur: v, nombre: null, ordre: S.list('postes_personnel').length + 1 });
  };
  const ins1 = S.insert, upd1 = S.update;
  S.insert = async function (t, row) { const r = await ins1.apply(this, arguments); if (t === 'personnel' && row && row.poste) await ajouterPoste(row.poste); return r; };
  S.update = async function (t, id, patch) { const r = await upd1.apply(this, arguments); if (t === 'personnel' && patch && patch.poste) await ajouterPoste(patch.poste); return r; };
})(window);
