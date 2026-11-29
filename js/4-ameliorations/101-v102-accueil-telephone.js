/* v102 : accueil du téléphone (29/11).
   « Accès rapides » devient un bouton « Saisie rapide », rangé avec « Ajouter une priorité » et « Voir les urgences ».
   Un toucher ouvre une feuille avec tous les raccourcis. Le tableau de bord passe en petites cartes bien classées.
   L’ordinateur n’est pas touché. */
(function () {
  'use strict';
  const G = window.G || window;
  const MQ = matchMedia('(max-width: 760px)');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICO = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';

  function ouvrir(r) {
    const raps = [...r.querySelectorAll('button.rap')];
    const T = G.Telephone; if (!T || !T.feuille || !raps.length) return;
    const html = raps.map((b, i) => {
      const ic = b.querySelector('svg'); const t = (b.textContent || '').replace(/\s+/g, ' ').trim();
      return '<button type="button" class="tf-i" data-rap="' + i + '">' + (ic ? ic.outerHTML : ICO) + '<span>' + esc(t) + '</span></button>';
    }).join('');
    T.feuille('Saisie rapide', 'Choisis ce que tu veux noter', [{ html }]);
    document.querySelectorAll('#tel-feuille [data-rap]').forEach((x) => {
      x.onclick = () => { T.fermerFeuille(); const b = raps[+x.dataset.rap]; setTimeout(() => b && b.click(), 60); };
    });
  }

  function ranger() {
    const r = document.querySelector('#main .rapides');
    if (!r) return;
    const d = r.querySelector('.rap-droite');
    let b = r.querySelector('.rap-ouvrir');
    if (!MQ.matches) { r.classList.remove('tel-plie'); if (b) b.hidden = true; return; }
    
    r.classList.add('tel-plie');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'btn rap-ouvrir';
      b.innerHTML = ICO + '<span>Saisie rapide</span>';
      b.onclick = () => ouvrir(r);
      if (d) d.prepend(b); else r.append(b);
    }
    b.hidden = false;
    // Téléphone (29/11) : le pense-bête n’est qu’un bouton, à côté des autres.
    let pb = r.querySelector('.rap-pb');
    if (!pb && d) {
      pb = document.createElement('button'); pb.type = 'button'; pb.className = 'btn rap-pb';
      const ic = (G.UI && G.UI.lu && G.UI.lu('notebook-pen')) || '';
      pb.innerHTML = ic + '<span>Pense-bête</span>';
      pb.onclick = () => App.go('bloc_notes');
      b.after(pb);
    }
    // Actions rapides façon appli moderne : une pastille d’icône, le nom dessous.
    if (d) d.querySelectorAll(':scope > .btn, :scope > button, :scope > a').forEach((x) => {
      if (x.querySelector(':scope > .rap-ic')) return;
      const ic = x.querySelector(':scope > svg, :scope > .ico, :scope > i');
      const w = document.createElement('span'); w.className = 'rap-ic'; if (ic) w.appendChild(ic); x.prepend(w);
      const t = [...x.childNodes].filter((n) => n !== w).map((n) => n.textContent).join('').replace(/›/g, '').replace(/\s+/g, ' ').trim();
      [...x.childNodes].forEach((n) => { if (n !== w) n.remove(); });
      const l = document.createElement('span'); l.className = 'rap-t'; l.textContent = t; x.appendChild(l);
      if (!x.title) x.title = t;
    });
  }

  // Barre de recherche nette, juste sous le nom de chaque page (29/11).
  // Elle remplit la recherche d'origine de la page (projets, bloc-notes, tableau…), qui se cache sur téléphone.
  const LOUPE = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5"/></svg>';
  // Recherche d'origine, dans l'ordre de préférence : [champ, élément à cacher]
  const SOURCES = [
    ['.ep-q input', '.ep-q'],
    ['.bn-q input', '.bn-q'],
    ['.grid-tools input.filter', null],
    ['input[type="search"]:not(.tel-q input)', null],
  ];
  function source(page) {
    for (const [sel, cache] of SOURCES) {
      const f = [...page.querySelectorAll(sel)].find((x) => !x.closest('.tel-q') && !x.closest('.modal-ov'));
      if (f) return { f, cache: cache ? f.closest(cache) : (f.closest('label') || f) };
    }
    return null;
  }
  function recherches() {
    const page = document.querySelector('#main > .page'); if (!page) return;
    const tete = page.querySelector(':scope > .page-head');
    const src = source(page);
    let q = page.querySelector(':scope > .tel-q');
    if (!src || !tete || page.classList.contains('page-accueil')) { if (q) q.remove(); return; }
    page.querySelectorAll('.tel-src').forEach((x) => { if (x !== src.cache) x.classList.remove('tel-src'); });
    src.cache.classList.add('tel-src');
    if (!q) {
      q = document.createElement('label'); q.className = 'tel-q';
      const h = (tete.querySelector('h1') || {}).textContent || '';
      const nom = page.classList.contains('page-bc') ? 'Chercher un projet, un N° de BC…'
        : page.classList.contains('page-projets') ? 'Chercher un projet, un N°…'
        : page.classList.contains('page-bloc_notes') ? 'Chercher dans les notes…' : 'Rechercher' + (h.trim().length < 18 && h.trim() ? ' dans ' + h.trim().toLowerCase() : '') + '…';
      q.innerHTML = LOUPE + '<input type="search" enterkeyhint="search" autocomplete="off"><button type="button" class="tel-q-x" aria-label="Effacer" hidden>✕</button>';
      const inp = q.querySelector('input'); inp.placeholder = nom; inp.setAttribute('aria-label', nom);
      const x = q.querySelector('.tel-q-x');
      const pousser = () => {
        x.hidden = !inp.value;
        const s2 = source(page); if (!s2) return;
        const f = s2.f; f.value = inp.value;
        if (f.oninput) f.oninput(); else f.dispatchEvent(new Event('input', { bubbles: true }));
        f.dispatchEvent(new Event('keyup', { bubbles: true }));
        inp.focus();
      };
      inp.addEventListener('input', pousser);
      x.onclick = () => { inp.value = ''; pousser(); };
      tete.after(q);
    }
    const inp = q.querySelector('input');
    if (document.activeElement !== inp && inp.value !== src.f.value) { inp.value = src.f.value; q.querySelector('.tel-q-x').hidden = !inp.value; }
  }

  // Accueil (29/11) : « Rechercher dans tout » juste sous Urgences, Priorités et Performance.
  // Un toucher ouvre la grande recherche du logiciel (projets, BC, factures, pages, réglages, actions).
  function partout() {
    const hero = document.querySelector('#main .acc-hero');
    if (!hero) return;
    if (hero.nextElementSibling && hero.nextElementSibling.classList.contains('acc-tout')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'acc-tout';
    b.innerHTML = LOUPE + '<span>Rechercher dans tout : projets, BC, factures, pages…</span>';
    b.setAttribute('aria-label', 'Rechercher dans tout le logiciel');
    b.onclick = () => {
      const q = document.getElementById('q'); if (!q) return;
      if (MQ.matches) { document.documentElement.classList.add('tel-cherche'); scrollTo({ top: 0 }); }
      setTimeout(() => { q.focus(); q.click(); }, 40);
    };
    hero.after(b);
  }

  // PC (29/11) : la carte Performance + Bloc-notes et la carte des urgences finissent au même niveau.
  // Hauteur commune = la plus grande des deux hauteurs « naturelles » (urgences, ou performance + la note la plus récente).
  let obs = null, enCours = false;
  function egaliser() {
    const two = document.querySelector('#main .section.two');
    if (!two || enCours) return;
    const L = two.querySelector(':scope > .card.grow2'), R = [...two.querySelectorAll(':scope > .card')].find((c) => c.querySelector('.bn-accueil'));
    if (!L || !R) return;
    if (MQ.matches) {
      L.style.minHeight = ''; R.style.height = ''; R.classList.remove('tel-egal');
      if (L.classList.contains('urg-shut')) { L.querySelectorAll('tbody tr.ev').forEach((tr, i) => { tr.hidden = i >= 2; }); const p = L.querySelector('tr.urg-plus'); if (p) p.hidden = false; }
      return;
    }
    enCours = true;
    R.classList.add('tel-egal');
    const liste = R.querySelector('.bn-mini');
    // Urgences réduites : deux lignes au minimum ; s’il reste de la place à côté du pense-bête, d’autres lignes la remplissent.
    const reduit = L.classList.contains('urg-shut');
    const lignes = reduit ? [...L.querySelectorAll('tbody tr.ev')] : [];
    const plus = L.querySelector('tr.urg-plus');
    const montrer = (n) => { lignes.forEach((tr, i) => { tr.hidden = i >= n; }); if (plus) plus.hidden = n >= lignes.length; };
    if (reduit) montrer(2);
    L.style.minHeight = ''; R.style.height = 'auto'; L.style.alignSelf = R.style.alignSelf = 'flex-start';
    const prem = R.querySelector('.bn-recente') || (liste && liste.firstElementChild);
    // Le zoom de l’affichage (80 %…) change les mesures à l’écran : on revient en pixels de mise en page.
    const z = (L.getBoundingClientRect().height / (L.offsetHeight || 1)) || 1;
    const mes = (e) => { const r = e.getBoundingClientRect(); return { top: r.top / z, bottom: r.bottom / z, height: r.height / z }; };
    const rPlein = mes(R).bottom; // pense-bête tel qu’il s’affiche (une note, ou toutes si déplié)
    if (liste) liste.style.maxHeight = '0px';
    const lr = mes(L), rr = mes(R);
    if (liste) liste.style.maxHeight = '';
    const hPrem = prem ? mes(prem).height + 4 : 0;
    let lMax = lr.bottom;
    if (reduit && lignes.length > 2) { montrer(lignes.length); lMax = mes(L).bottom; montrer(2); }
    // Les deux cartes finissent au même bas. Le pense-bête déplié peut descendre jusqu’à la fin de la liste des urgences.
    let bas = Math.ceil(Math.max(lr.bottom, rr.bottom + hPrem, Math.min(rPlein, lMax)));
    if (reduit && lignes.length > 2) {
      if (lMax <= bas + 1) montrer(lignes.length);
      else {
        // Ligne par ligne (une urgence peut tenir sur deux lignes de texte) tant que la carte ne dépasse pas le bas commun.
        // Si la ligne suivante dépasse de moins de la moitié de sa hauteur, on la garde et les deux cartes descendent un peu :
        // mieux vaut une ligne de plus qu’un vide sous la liste.
        let n = 2;
        while (n < lignes.length) {
          const avant = mes(L).bottom;
          montrer(n + 1);
          const apres = mes(L).bottom;
          if (apres > bas + 0.5) {
            if (apres - bas <= (apres - avant) * 0.5) { bas = Math.ceil(apres); n++; } else montrer(n);
            break;
          }
          n++;
        }
      }
    }
    L.style.alignSelf = R.style.alignSelf = '';
    L.style.minHeight = (bas - Math.round(lr.top)) + 'px';
    R.style.height = (bas - Math.round(rr.top)) + 'px';
    if (!obs && window.ResizeObserver) { obs = new ResizeObserver(() => egaliserBientot()); }
    if (obs && L.dataset.egalObs !== '1') {
      obs.observe(L.querySelector('.card-b') || L);
      // Le côté droit (performance, bloc-notes) peut changer de taille après coup : on recalcule aussi.
      [...R.children].forEach((c) => { if (!c.classList.contains('bn-accueil')) obs.observe(c); });
      L.dataset.egalObs = '1';
    }
    requestAnimationFrame(() => { enCours = false; });
  }
  let attE = 0; const egaliserBientot = () => { cancelAnimationFrame(attE); attE = requestAnimationFrame(egaliser); };
  document.addEventListener('bn-accueil', () => setTimeout(egaliserBientot, 0));
  addEventListener('resize', egaliserBientot);
  document.addEventListener('click', (ev) => { if (ev.target.closest('.urg-tog, .dd-btn, .urg-plus')) setTimeout(egaliserBientot, 60); });

  let att = 0;
  new MutationObserver(() => { cancelAnimationFrame(att); att = requestAnimationFrame(() => { ranger(); partout(); egaliserBientot(); if (MQ.matches) recherches(); }); })
    .observe(document.getElementById('main') || document.body, { childList: true, subtree: true });
  MQ.addEventListener('change', ranger);
  ranger(); partout();
})();
