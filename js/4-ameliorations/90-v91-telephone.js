// v91 (24/11) : affichage sur téléphone, « bien lisible ».
// Au-dessous de 760 px de large : barre du bas (4 pages + « Plus » qui ouvre le menu), tableaux en cartes,
// texte de 16 px, zones à toucher de 44 px, aucun défilement de côté. L’ordinateur garde exactement son interface.
(function (G) {
  const MQ = matchMedia('(max-width: 760px)');
  const H = document.documentElement;
  const BAS = [['accueil', 'Accueil', 'M3 10.5 12 3l9 7.5M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9'],
    ['urgences', 'Urgences', 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
    ['projets', 'Projets', 'M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2zM8 10v4M12 10v2M16 10v6'],
    ['courrier', 'Courrier', 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6']];
  const svg = (d) => '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const page = () => (location.hash.match(/^#\/([^/?]+)/) || [])[1] || 'accueil';
  const lien = (pg) => document.querySelector('#nav .nav-i[href="#/' + pg + '"]');

  function fermer() { H.classList.remove('tel-menu'); const b = document.querySelector('#tel-nav [data-tel=plus]'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function barre() {
    let n = document.getElementById('tel-nav'); if (n) return n;
    n = document.createElement('nav'); n.id = 'tel-nav'; n.setAttribute('aria-label', 'Pages principales');
    n.innerHTML = BAS.map(([pg, t, d]) => '<button type="button" data-tel="' + pg + '">' + svg(d) + '<span>' + t + '</span><b class="tel-n" hidden></b></button>').join('') +
      '<button type="button" data-tel="plus" aria-expanded="false" aria-controls="side">' + svg('M4 6h16M4 12h16M4 18h16') + '<span>Plus</span></button>';
    n.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.tel === 'plus') { const o = !H.classList.contains('tel-menu'); H.classList.toggle('tel-menu', o); b.setAttribute('aria-expanded', String(o)); return; }
      fermer(); location.hash = '#/' + b.dataset.tel; scrollTo(0, 0);
    });
    document.body.appendChild(n);
    const voile = document.createElement('div'); voile.className = 'tel-voile'; voile.onclick = fermer; document.body.appendChild(voile);
    document.addEventListener('click', (ev) => { if (H.classList.contains('tel-menu') && ev.target.closest('#side .nav-i')) fermer(); });
    return n;
  }
  function marquer(n) {
    const pg = page(); let vu = false;
    n.querySelectorAll('button[data-tel]').forEach((b) => {
      const k = b.dataset.tel; if (k === 'plus') return;
      const a = lien(k); const P = G.Pages; b.hidden = !!(P && P.niveau && P.niveau(k) === 'cache');
      const on = pg === k; b.classList.toggle('on', on); if (on) { vu = true; b.setAttribute('aria-current', 'page'); } else b.removeAttribute('aria-current');
      const pill = a && a.querySelector('.pill'); const t = n.querySelector('[data-tel="' + k + '"] .tel-n');
      const v = pill && pill.textContent.trim(); t.hidden = !v || v === '0'; t.textContent = v || '';
    });
    n.querySelector('[data-tel=plus]').classList.toggle('on', !vu);
  }

  // Tableaux : chaque ligne devient une carte. Le titre est la première colonne en gras ; les cases vides se cachent
  // (bouton « Voir toutes les colonnes » pour les remplir sur place). Les cases restent modifiables comme avant.
  function cartes() {
    document.querySelectorAll('#main table.grid').forEach((t) => {
      if (!t.classList.contains('tel-cartes')) t.classList.add('tel-cartes');
      const noms = {}; const th = t.tHead ? [...t.tHead.querySelectorAll('th')] : [];
      th.forEach((h, i) => { const k = h.dataset.sort || ('#' + i); noms[k] = h.textContent.replace(/\s+/g, ' ').trim(); noms['#' + i] = noms[k]; });
      [...t.tBodies].forEach((tb) => [...tb.rows].forEach((tr) => {
        if (tr.dataset.telFait === String(tr.cells.length) + (tr.textContent.length)) return;
        [...tr.cells].forEach((td, i) => {
          const k = td.dataset.k || ('#' + i);
          if (!td.hasAttribute('data-tel-l')) td.setAttribute('data-tel-l', noms[k] || noms['#' + i] || '');
          td.classList.toggle('tel-vide', !td.classList.contains('act') && !td.querySelector('input,select,textarea,button,img,svg') && !td.textContent.trim());
        });
        const premier = tr.querySelector('td.strong:not(.act)') || tr.cells[0];
        [...tr.cells].forEach((td) => td.classList.toggle('tel-titre', td === premier));
        replier(tr);
        tr.dataset.telFait = String(tr.cells.length) + (tr.textContent.length);
      }));
      const prec = t.previousElementSibling;
      if (!(prec && prec.classList.contains('tel-tout-btn')) && t.querySelector('td.tel-vide')) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost tel-tout-btn';
        const maj = () => { b.textContent = t.classList.contains('tel-tout') ? 'Cacher les cases vides' : 'Voir toutes les cases (pour remplir)'; };
        b.onclick = () => { t.classList.toggle('tel-tout'); maj(); }; maj();
        if (MQ.matches) t.before(b);
      }
    });
  }

  // Carte repliée (29/11) : on voit le titre, les 3 premières cases remplies et le statut ;
  // le bouton « Détails » déplie le reste. « Voir toutes les cases » montre tout, comme avant.
  const GARDE = 3;
  function replier(tr) {
    const act = [...tr.cells].find((td) => td.classList.contains('act'));
    let vus = 0, caches = 0;
    [...tr.cells].forEach((td) => {
      td.classList.remove('tel-plus');
      if (td.classList.contains('tel-titre') || td.classList.contains('act') || td.classList.contains('tel-vide')) return;
      if (td.querySelector('.chip, .pill, .ui-pastille')) return;
      vus += 1; if (vus > GARDE && act) { td.classList.add('tel-plus'); caches += 1; }
    });
    actions(tr, act);
    // Carte cliquable (29/11) : toucher le titre ouvre la fiche de la ligne.
    const titre = tr.querySelector('td.tel-titre');
    const ficheDe = () => act && [...act.querySelectorAll('button')].find((x) => /^\s*(Fiche|Ouvrir|Voir)\b/i.test(x.textContent || ''));
    if (titre && act && !titre.dataset.telLien && ficheDe()) {
      titre.dataset.telLien = '1'; titre.classList.add('tel-lien');
      titre.addEventListener('click', (ev) => {
        if (!MQ.matches || ev.target.closest('input,select,textarea,button,a')) return;
        ev.stopPropagation(); const f = ficheDe(); if (f) f.click();
      });
    }
    let b = act && act.querySelector('.tel-plus-b');
    if (!caches) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'mini tel-plus-b';
      b.addEventListener('click', (ev) => { ev.stopPropagation(); tr.classList.toggle('tel-deplie'); maj(); });
      act.prepend(b);
    }
    const maj = () => { b.textContent = tr.classList.contains('tel-deplie') ? 'Moins' : 'Détails'; b.title = caches + ' case(s) de plus'; b.setAttribute('aria-expanded', tr.classList.contains('tel-deplie')); };
    maj();
  }

  // Boutons de la carte : les 2 premiers boutons nommés restent visibles, les autres passent sous « ⋯ ».
  function actions(tr, act) {
    if (!act) return;
    const bs = [...act.querySelectorAll(':scope > button')].filter((x) => !x.classList.contains('tel-plus-b') && !x.classList.contains('tel-autres-b'));
    let garde = 0;
    bs.forEach((x) => { x.classList.remove('tel-act-plus'); const nom = (x.textContent || '').trim().length > 1 && !x.classList.contains('del'); if (nom && garde < 2) garde += 1; else x.classList.add('tel-act-plus'); });
    const nb = bs.filter((x) => x.classList.contains('tel-act-plus')).length;
    let m = act.querySelector('.tel-autres-b');
    if (nb < 2) { bs.forEach((x) => x.classList.remove('tel-act-plus')); if (m) m.remove(); return; }
    if (!m) {
      m = document.createElement('button'); m.type = 'button'; m.className = 'mini tel-autres-b'; m.textContent = '⋯'; m.title = 'Autres actions';
      m.addEventListener('click', (ev) => { ev.stopPropagation(); tr.classList.toggle('tel-actions'); m.setAttribute('aria-expanded', tr.classList.contains('tel-actions')); });
      act.append(m);
    }
  }

  let att = 0;
  function ajuster() {
    H.classList.toggle('tel', MQ.matches);
    document.querySelectorAll('.tel-tout-btn').forEach((b) => { b.hidden = !MQ.matches; });
    if (!MQ.matches) { fermer(); return; }
    marquer(barre());
    cartes();
  }
  new MutationObserver(() => { cancelAnimationFrame(att); att = requestAnimationFrame(ajuster); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  addEventListener('hashchange', () => { fermer(); ajuster(); });
  MQ.addEventListener('change', ajuster);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && H.classList.contains('tel-menu')) fermer(); });
  ajuster();
})(window);
