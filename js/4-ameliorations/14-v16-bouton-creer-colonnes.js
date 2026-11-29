// Version 1.6 : logiciel plus souple.
// Bouton « Créer » partout, choix des colonnes de chaque tableau, pense-bête sur l'accueil.
(function (G) {
  const P = G.Pages;
  const esc = U.esc;

  // =============== PETITE FENÊTRE FLOTTANTE SOUS UN BOUTON ===============
  UI.popover = function (btn, html, bind, cls) {
    document.querySelectorAll('.pj-pop').forEach(x => x.remove());
    const pop = document.createElement('div');
    pop.className = 'pj-pop ' + (cls || '');
    pop.innerHTML = html;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.min(r.right - w, window.innerWidth - w - 8); if (left < 8) left = 8;
    let top = r.bottom + 4; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esck, true); };
    const out = e => { if (!pop.contains(e.target) && !btn.contains(e.target)) close(); };
    const esck = e => { if (e.key === 'Escape') close(); };
    setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', esck, true); });
    if (bind) bind(pop, close);
    return pop;
  };

  // =============== CHOIX DES COLONNES ===============
  const colsKey = id => 'colonnes:' + id;
  UI.hiddenCols = function (id) { try { return JSON.parse(S.param(colsKey(id), '[]')) || []; } catch (e) { return []; } };
  UI.colsBtn = function (cfg, hidden) {
    const n = hidden.filter(k => cfg.columns.some(c => c.key === k && !c.hidden)).length;
    return `<button class="btn ${n ? 'on' : ''}" data-cols title="Choisir les colonnes affichées">${UI.lu(n ? 'eye-off' : 'columns-3')} Colonnes${n ? ' (' + n + ' masquée' + (n > 1 ? 's' : '') + ')' : ''}</button>`;
  };
  UI.colsMenu = function (btn, cfg) {
    const hidden = UI.hiddenCols(cfg.id);
    const cols = cfg.columns.filter(c => !c.hidden);
    const html = `<div class="pj-pop-h">${UI.lu('columns-3')} Colonnes affichées</div>
      <div class="cols-l">${cols.map((c, i) => `<label class="col-it ${i === 0 ? 'fixe' : ''}"><input type="checkbox" data-k="${esc(c.key)}" ${i === 0 || !hidden.includes(c.key) ? 'checked' : ''} ${i === 0 ? 'disabled' : ''}> ${esc(c.label)}</label>`).join('')}</div>
      <div class="col-f"><button class="mini" data-all>Tout afficher</button><span class="help">Le choix est gardé.</span></div>`;
    UI.popover(btn, html, (pop) => {
      const save = async list => { await S.setParam(colsKey(cfg.id), JSON.stringify(list), 'Colonnes masquées : ' + (cfg.title || cfg.id)); UI.rerender(); };
      pop.querySelectorAll('input[data-k]').forEach(inp => inp.onchange = () => {
        const list = [...pop.querySelectorAll('input[data-k]')].filter(x => !x.checked).map(x => x.dataset.k);
        save(list);
      });
      pop.querySelector('[data-all]').onclick = () => { pop.querySelectorAll('input[data-k]').forEach(x => x.checked = true); save([]); };
    }, 'cols-pop');
  };

  // =============== BOUTON « CRÉER » (en haut, sur toutes les pages) ===============
  const addOn = (page, grid) => async () => {
    App.go(page);
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 50));
      const b = document.querySelector(`.grid-wrap[data-grid="${grid}"] [data-add]`);
      if (b) { b.click(); return; }
    }
    UI.toast('Ouvre la page puis clique sur « Ajouter ».');
  };
  const CREER = App.CREER = [
    ['Projets', [
      ['Projet', 'folder-kanban', addOn('projets', 'projets')],
      ['Bon de commande', 'file-check', addOn('bc', 'bc')],
      ['Priorité absolue', 'flag', addOn('priorite', 'priorite')]]],
    ['Finances', [
      ['Opération du PDG', 'wallet', () => { App.go('pdg'); setTimeout(() => P.saisiePdg(), 150); }],
      ['Versement bancaire', 'landmark', () => { App.go('versements'); setTimeout(() => P.noterVersement(null), 150); }],
      ['Facture', 'receipt', addOn('factures', 'factures')]]],
    ['Moyens généraux', [
      ['Mouvement de stock', 'arrow-left-right', () => { App.go('stock'); setTimeout(() => P.mouvement(null), 150); }],
      ['Article de stock', 'package', addOn('stock', 'stock')],
      ['Véhicule', 'car', addOn('parc', 'parc')],
      ['Contrat', 'signature', addOn('contrats', 'contrats')],
      ['Dossier ou échéance', 'folder-open', addOn('dossiers', 'dossiers')],
      ['Tâche récurrente', 'repeat', addOn('taches', 'taches')]]],
    ['Autres', [
      ['Contact', 'contact', addOn('contacts', 'contacts')],
      ['Pense-bête', 'sticky-note', () => P.noteForm()]]]
  ];
  App.creerMenu = function (btn) {
    const flat = [];
    const html = `<div class="cr-grid">${App.CREER.map(([g, items]) => `<div class="cr-g"><div class="pj-pop-h">${esc(g)}</div>${items.map(it => { flat.push(it); return `<button class="pj-it" data-cr="${flat.length - 1}">${UI.lu(it[1])}<span><b>${esc(it[0])}</b></span></button>`; }).join('')}</div>`).join('')}</div>`;
    UI.popover(btn, html, (pop, close) => {
      pop.querySelectorAll('[data-cr]').forEach(b => b.onclick = () => { close(); flat[Number(b.dataset.cr)][2](); });
    }, 'cr-pop');
  };

  // =============== PENSE-BÊTE (accueil) ===============
  const COULEURS = { jaune: '#fff6c7', bleu: '#e3edfb', vert: '#e4f4df', rose: '#fde7ec' };
  P.notes = function () { try { return JSON.parse(S.param('pense_bete', '[]')) || []; } catch (e) { return []; } };
  P.saveNotes = async function (list, label) {
    await S.undoable(label || 'Pense-bête', () => S.setParam('pense_bete', JSON.stringify(list), 'Pense-bête de l’accueil'));
    UI.rerender();
  };
  P.noteForm = async function (idx) {
    const list = P.notes(), n = idx === undefined ? null : list[idx];
    const r = await UI.modal(n ? 'Modifier le pense-bête' : 'Nouveau pense-bête', UI.formHtml([
      { key: 't', label: 'Note', type: 'longtext', required: true, value: n ? n.t : '' },
      { key: 'd', label: 'Pour le (facultatif)', type: 'date', value: n ? n.d : '' },
      { key: 'c', label: 'Couleur', type: 'select', options: Object.keys(COULEURS), value: n ? n.c : 'jaune' }]),
      [{ label: 'Annuler', value: null }, { label: n ? 'Enregistrer' : 'Ajouter', value: 'form', primary: true }]);
    if (!r || !String(r.t || '').trim()) return;
    const o = { t: String(r.t).trim(), d: r.d || '', c: r.c || 'jaune', done: n ? n.done : false };
    if (n) list[idx] = o; else list.unshift(o);
    if (location.hash !== '#/accueil' && location.hash !== '' && location.hash !== '#/') App.go('accueil');
    await P.saveNotes(list, n ? 'Pense-bête modifié' : 'Pense-bête ajouté');
    UI.toastUndo && UI.toastUndo(n ? 'Pense-bête modifié' : 'Pense-bête ajouté');
  };
  P.notesCard = function (parent) {
    const list = P.notes();
    const box = document.createElement('div');
    box.className = 'notes';
    const T = U.iso(U.todayReal());
    box.innerHTML = `<div class="notes-h"><h3>${UI.lu('sticky-note')} Pense-bête</h3><button class="mini" data-nadd>${UI.lu('plus')} Ajouter</button></div>` +
      (list.length ? `<div class="notes-l">${list.map((n, i) => `<div class="note ${n.done ? 'done' : ''}" style="background:${COULEURS[n.c] || COULEURS.jaune}">
          <button class="n-ck" data-nck="${i}" title="${n.done ? 'Remettre à faire' : 'Marquer comme fait'}">${n.done ? UI.lu('check') : ''}</button>
          <div class="n-t" data-ned="${i}" title="Clique pour modifier">${esc(n.t).replace(/\n/g, '<br>')}${n.d ? `<small class="${!n.done && n.d < T ? 'redtext' : ''}">${UI.lu('calendar-days')} ${U.fmtDate(n.d)}</small>` : ''}</div>
          <button class="n-x" data-nrm="${i}" title="Retirer">${UI.lu('x')}</button></div>`).join('')}</div>`
        : '<p class="help">Note ici ce qu’il ne faut pas oublier : un appel, un document à réclamer, une idée.</p>');
    parent.appendChild(box);
    box.querySelector('[data-nadd]').onclick = () => P.noteForm();
    box.querySelectorAll('[data-ned]').forEach(b => b.onclick = () => P.noteForm(Number(b.dataset.ned)));
    box.querySelectorAll('[data-nck]').forEach(b => b.onclick = () => { const l = P.notes(), i = Number(b.dataset.nck); l[i].done = !l[i].done; P.saveNotes(l, 'Pense-bête'); });
    box.querySelectorAll('[data-nrm]').forEach(b => b.onclick = async () => { const l = P.notes(); l.splice(Number(b.dataset.nrm), 1); await P.saveNotes(l, 'Pense-bête retiré'); UI.toastUndo && UI.toastUndo('Pense-bête retiré'); });
  };
  const accueil = P.accueil;
  P.accueil = function (el, C) {
    accueil(el, C);
    const cards = el.querySelectorAll('.two > .card');
    const right = cards[cards.length - 1];
    if (right) P.notesCard(right);
  };

  // Bouton du haut
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.getElementById('creerbtn');
    if (b) { b.innerHTML = UI.lu('circle-plus') + ' Créer'; b.onclick = e => { e.stopPropagation(); App.creerMenu(b); }; }
  });
  // Raccourci Ctrl + N
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === 'n' || e.key === 'N') && !document.querySelector('.modal-ov')) {
      e.preventDefault();
      const b = document.getElementById('creerbtn');
      if (b) App.creerMenu(b);
    }
  });
})(window);

// =============== RACCOURCIS CLAVIER ET ACCÈS RAPIDES ===============
(function (G) {
  const P = G.Pages;
  const esc = U.esc;
  // Alt + lettre : aller à une page
  App.ALT = { a: 'accueil', u: 'urgences', o: 'priorite', p: 'projets', b: 'bc', h: 'historique', f: 'factures', q: 'acf', d: 'pdg', v: 'versements', g: 'parc', s: 'stock', c: 'contrats', e: 'dossiers', t: 'taches', i: 'indicateurs', k: 'contacts', m: 'parametres', w: 'donnees' };
  const pageKey = id => Object.keys(App.ALT).find(k => App.ALT[k] === id);
  App.RACCOURCIS = [
    ['Partout', [
      ['Ctrl + N', 'Créer (projet, opération du PDG, contrat, pense-bête…)'],
      ['Ctrl + K', 'Rechercher partout'],
      ['Ctrl + F', 'Filtrer le tableau de la page'],
      ['Ctrl + Maj + A', 'Ajouter une ligne au tableau de la page'],
      ['Ctrl + Z', 'Annuler la dernière action'],
      ['Ctrl + P', 'Imprimer la page'],
      ['Ctrl + S', 'Sauvegarder maintenant (copie dans Donnees\\Sauvegardes)'],
      ['Ctrl + + / Ctrl + −', 'Agrandir / réduire'],
      ['Ctrl + 0', 'Revenir au zoom d’ouverture'],
      ['F5', 'Recalculer la page'],
      ['Alt + ←', 'Page précédente'],
      ['F1 ou ?', 'Afficher cette liste']]],
    ['Dans un tableau', [
      ['Tab / Maj + Tab', 'Case suivante / précédente'],
      ['Entrée', 'Valider la case ou la fenêtre'],
      ['Échap', 'Fermer sans enregistrer']]],
    ['Aller à une page (Alt + lettre)', Object.keys(App.ALT).map(k => ['Alt + ' + k.toUpperCase(), App.title(App.ALT[k])])]
  ];
  App.raccourcis = function () {
    UI.modal('Raccourcis clavier', `<div class="rc-grid">${App.RACCOURCIS.map(([g, l]) => `<div><h4>${esc(g)}</h4><table class="mini-t rc">${l.map(([k, t]) => `<tr><td class="nowrap">${k.split(' / ').map(x => x.split(' + ').map(y => `<kbd>${esc(y)}</kbd>`).join('+')).join(' / ')}</td><td>${esc(t)}</td></tr>`).join('')}</table></div>`).join('')}</div>
      <p class="help">Sur le bureau, le raccourci « SUIVI l’utilisateur » s’ouvre aussi avec <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>K</kbd>.</p>`,
      [{ label: 'Fermer', value: null, primary: true }], { wide: true });
  };
  const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  document.addEventListener('keydown', e => {
    const modal = document.querySelector('.modal-ov');
    if (e.altKey && !e.ctrlKey && !e.shiftKey && e.key && e.key.length === 1) {
      const pg = App.ALT[e.key.toLowerCase()];
      if (pg && !modal) { e.preventDefault(); App.go(pg); return; }
    }
    if (e.altKey && e.key === 'ArrowLeft' && !modal) { e.preventDefault(); history.back(); return; }
    if (e.key === 'F1' || (e.key === '?' && !typing(e.target) && !modal)) { e.preventDefault(); if (!modal) App.raccourcis(); return; }
    if (e.key === 'F5') { e.preventDefault(); App.C = L.compute(); App.render(); UI.toast('Page recalculée', 'ok'); return; }
    if (modal) return;
    if (e.ctrlKey && !e.shiftKey && (e.key === 'f' || e.key === 'F')) {
      const f = document.querySelector('#main .grid-wrap .filter');
      e.preventDefault();
      if (f) { f.focus(); f.select(); } else document.getElementById('q').focus();
      return;
    }
    if (e.ctrlKey && e.shiftKey && (e.key === 'a' || e.key === 'A')) {
      const b = document.querySelector('#main [data-add]');
      e.preventDefault();
      if (b) b.click(); else UI.toast('Pas de tableau où ajouter sur cette page');
      return;
    }
    if (e.ctrlKey && !e.shiftKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      App.sauverMaintenant();
    }
  });
  App.sauverMaintenant = async function () {
    try { const r = await API.call({ op: 'backup' }); if (r && r.skipped) return; UI.toast('Sauvegarde faite dans Donnees\\Sauvegardes', 'ok'); }
    catch (err) { UI.toast('Les données sont déjà enregistrées à chaque modification.', 'ok'); }
  };

  // Info-bulles du menu avec le raccourci
  const decorer = () => document.querySelectorAll('#nav [data-page], .nav-i[data-go], a.nav-i').forEach(a => {
    const id = a.dataset.page || a.dataset.go || (a.getAttribute('href') || '').replace('#/', '');
    const k = pageKey(id);
    if (k && !a.dataset.rk) { a.dataset.rk = '1'; a.title = App.title(id) + ' (Alt + ' + k.toUpperCase() + ')'; }
  });

  // Accès rapides de l'accueil
  const RAPIDES = [
    ['Saisie PDG', 'wallet', () => { App.go('pdg'); setTimeout(() => P.saisiePdg(), 150); }],
    ['Mouvement de stock', 'arrow-left-right', () => { App.go('stock'); setTimeout(() => P.mouvement(null), 150); }],
    ['Noter un versement', 'landmark', () => { App.go('versements'); setTimeout(() => P.noterVersement(null), 150); }],
    ['Point du jeudi', 'folder-kanban', () => App.go('projets')],
    ['Avancement des projets', 'printer', () => P.rapportJeudi && P.rapportJeudi()],
    ['Pense-bête', 'sticky-note', () => P.noteForm()],
    ['Sauvegarder', 'save', () => App.sauverMaintenant()]
    // « Raccourcis » retiré des accès rapides (11/11 07h01) : la liste reste sur la touche F1
  ];
  const accueil = P.accueil;
  P.accueil = function (el, C) {
    accueil(el, C);
    const bar = document.createElement('div');
    bar.className = 'rapides';
    bar.innerHTML = `<span class="rap-l">${UI.lu('zap')} Accès rapides</span>` + RAPIDES.map((r, i) => `<button class="rap" data-rap="${i}">${UI.lu(r[1])}<span>${esc(r[0])}</span></button>`).join('');
    const banner = el.querySelector('.banner');
    if (banner) banner.after(bar); else el.prepend(bar);
    bar.querySelectorAll('[data-rap]').forEach(b => b.onclick = () => RAPIDES[Number(b.dataset.rap)][2]());
  };

  document.addEventListener('DOMContentLoaded', () => {
    const kb = document.getElementById('kbbtn');
    if (kb) { kb.innerHTML = UI.lu('keyboard'); kb.onclick = () => App.raccourcis(); }
    decorer();
    window.addEventListener('hashchange', () => setTimeout(decorer, 50));
    setTimeout(decorer, 500);
  });
})(window);
