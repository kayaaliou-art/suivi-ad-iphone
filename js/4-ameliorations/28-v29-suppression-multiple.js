// Version 29 (02/11/2026) : « Supprimer plusieurs » dans tous les tableaux.
// Un clic sur le bouton fait apparaître une case à cocher devant chaque ligne, une case « tout » en tête,
// et une barre « Tout sélectionner · Supprimer la sélection · Terminer ». Les droits restent ceux de la
// suppression d’une ligne (mot de passe administrateur si besoin, demandé une seule fois).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const MODE = new Map(); // id du tableau -> Set des lignes cochées

  const cleDe = cfg => cfg.id || cfg.table;

  function injecter(root, cfg) {
    const k = cleDe(cfg), sel = MODE.get(k);
    const table = root.querySelector('table');
    if (!sel || !table) return;
    root.classList.add('sel-on');
    const ids = [...table.querySelectorAll('tbody tr[data-id]')].map(tr => Number(tr.dataset.id));
    // Case en tête
    const hr = table.querySelector('thead tr');
    if (hr && !hr.querySelector('.sel-th')) {
      const th = document.createElement('th'); th.className = 'sel-th';
      th.innerHTML = '<input type="checkbox" title="Tout cocher ou tout décocher">';
      hr.prepend(th);
      // Les autres lignes d’en-tête (titres groupés) gardent leur alignement
      table.querySelectorAll('thead tr').forEach(r => { if (r !== hr && !r.querySelector('.sel-th')) { const x = document.createElement('th'); x.className = 'sel-th'; r.prepend(x); } });
    }
    table.querySelectorAll('tbody tr').forEach(tr => {
      if (tr.querySelector('.sel-td')) return;
      const td = document.createElement('td'); td.className = 'sel-td';
      if (tr.dataset.id) { td.innerHTML = `<input type="checkbox" ${sel.has(Number(tr.dataset.id)) ? 'checked' : ''}>`; tr.classList.toggle('sel', sel.has(Number(tr.dataset.id))); }
      tr.prepend(td);
      td.addEventListener('click', e => e.stopPropagation());
      const cb = td.querySelector('input');
      if (cb) cb.addEventListener('change', () => { const id = Number(tr.dataset.id); if (cb.checked) sel.add(id); else sel.delete(id); tr.classList.toggle('sel', cb.checked); maj(root, cfg); });
    });
    table.querySelectorAll('tfoot tr').forEach(tr => { if (!tr.querySelector('.sel-td')) { const td = document.createElement('td'); td.className = 'sel-td'; tr.prepend(td); } });
    const tous = hr && hr.querySelector('.sel-th input');
    if (tous && !tous._ok) {
      tous._ok = true;
      tous.addEventListener('change', () => cocherTout(root, cfg, tous.checked));
    }
    // Barre d’actions
    if (!root.querySelector('.sel-bar')) {
      const bar = document.createElement('div'); bar.className = 'sel-bar';
      bar.innerHTML = `<span class="sel-n"></span><button class="btn" data-sel-all>${UI.lu('list-checks')} Tout sélectionner</button><button class="btn" data-sel-none>Tout décocher</button><span class="grow"></span><button class="btn danger" data-sel-del>${UI.lu('trash-2')} Supprimer la sélection</button><button class="btn" data-sel-end>Terminer</button>`;
      const scroll = root.querySelector('.grid-scroll') || table;
      scroll.before(bar);
      bar.querySelector('[data-sel-all]').onclick = () => cocherTout(root, cfg, true);
      bar.querySelector('[data-sel-none]').onclick = () => cocherTout(root, cfg, false);
      bar.querySelector('[data-sel-end]').onclick = () => { MODE.delete(k); App.render(); };
      bar.querySelector('[data-sel-del]').onclick = () => supprimer(cfg);
    }
    void ids;
    maj(root, cfg);
  }
  function cocherTout(root, cfg, oui) {
    const sel = MODE.get(cleDe(cfg)); if (!sel) return;
    root.querySelectorAll('tbody tr[data-id]').forEach(tr => {
      const id = Number(tr.dataset.id), cb = tr.querySelector('.sel-td input');
      if (oui) sel.add(id); else sel.delete(id);
      if (cb) cb.checked = oui; tr.classList.toggle('sel', oui);
    });
    maj(root, cfg);
  }
  function maj(root, cfg) {
    const sel = MODE.get(cleDe(cfg)); if (!sel) return;
    const visibles = [...root.querySelectorAll('tbody tr[data-id]')].map(tr => Number(tr.dataset.id));
    // Les lignes cachées par un filtre ne sont jamais supprimées
    for (const id of [...sel]) if (!visibles.includes(id)) sel.delete(id);
    const n = root.querySelector('.sel-n'); if (n) n.textContent = sel.size + ' ligne(s) cochée(s) sur ' + visibles.length;
    const d = root.querySelector('[data-sel-del]'); if (d) d.disabled = !sel.size;
    const t = root.querySelector('.sel-th input'); if (t) { t.checked = !!visibles.length && sel.size === visibles.length; t.indeterminate = sel.size > 0 && sel.size < visibles.length; }
  }
  async function supprimer(cfg) {
    const k = cleDe(cfg), sel = MODE.get(k);
    if (!sel || !sel.size) return;
    const t = cfg.table, ids = [...sel];
    const stock = t === 'stock_mouvements';
    if (!(await UI.confirm('Supprimer plusieurs lignes', 'Supprimer les ' + ids.length + ' ligne(s) cochée(s) ?' + (stock ? ' Le stock des articles est recalculé sans elles.' : '') + ' Tu pourras annuler juste après (bouton « Annuler » ou Ctrl + Z).'))) return;
    // Mot de passe administrateur demandé une seule fois si la table l’exige
    if (P.estUtilisateur && P.estUtilisateur() && P.userPeutSupprimer && !P.userPeutSupprimer(t) && P.demanderAdmin && !(await P.demanderAdmin('Supprimer plusieurs lignes'))) { UI.toast('Suppression réservée à l’administrateur', 'err'); return; }
    let ok = 0, ko = 0;
    const avant = P._stockChoixFait;
    if (stock) P._stockChoixFait = true;
    try {
      await S.undoable('Suppression de ' + ids.length + ' ligne(s)', async () => {
        for (const id of ids) {
          try { const o = S.get(t, id); await S.remove(t, id); if (cfg.onDelete && o) await cfg.onDelete({ row: o, id }); ok++; } catch (e) { ko++; }
        }
      });
    } finally { P._stockChoixFait = avant; }
    MODE.delete(k);
    UI.toastUndo ? UI.toastUndo(ok + ' ligne(s) supprimée(s)' + (ko ? ', ' + ko + ' refusée(s)' : '')) : UI.toast(ok + ' ligne(s) supprimée(s)', 'ok');
    App.render();
  }

  const g0 = UI.grid;
  UI.grid = function (root, cfg) {
    const r = g0.apply(this, arguments);
    try {
      if (!cfg || !cfg.table || cfg.canDelete === false || !root) return r;
      const k = cleDe(cfg);
      const outils = root.querySelector('[data-cols]');
      if (outils && !root.querySelector('[data-multi]')) {
        const b = document.createElement('button'); b.className = 'btn' + (MODE.has(k) ? ' primary' : ''); b.dataset.multi = '1';
        b.innerHTML = UI.lu('list-checks') + ' Supprimer plusieurs';
        b.title = 'Faire apparaître les cases à cocher pour supprimer plusieurs lignes d’un coup';
        b.onclick = e => { e.stopPropagation(); if (MODE.has(k)) MODE.delete(k); else MODE.set(k, new Set()); App.render(); };
        outils.before(b);
      }
      if (MODE.has(k)) {
        injecter(root, cfg);
        // Le tableau se redessine seul quand on filtre ou trie : on remet les cases
        if (!root._selObs) {
          root._selObs = new MutationObserver(() => { if (!MODE.has(k)) return; root._selObs.disconnect(); try { injecter(root, cfg); } finally { root._selObs.observe(root, { childList: true, subtree: true }); } });
          root._selObs.observe(root, { childList: true, subtree: true });
        }
      }
    } catch (e) { console.warn('Suppression multiple', e); }
    return r;
  };
  // Changer de page referme le mode sélection
  const go0 = App.go;
  App.go = function (page) { if (page !== App.page) MODE.clear(); return go0.apply(this, arguments); };
})(window);
