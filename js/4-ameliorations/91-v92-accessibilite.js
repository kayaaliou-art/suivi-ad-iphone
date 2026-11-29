// v92 (25/11) : bonnes pratiques web (WCAG AA), sans changer l’apparence.
/* Accessibilité (25/11) : sans changer l’apparence.
   - Chaque champ sans étiquette reçoit un nom lisible par un lecteur d’écran (titre de ligne + titre de colonne, ou texte voisin).
   - Les zones qui défilent sont atteignables au clavier.
   - Le contour de sélection au clavier reste visible partout (voir la feuille de style). */
(function () {
  'use strict';
  const propre = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[*✓▾]/g, '').trim().slice(0, 90);
  const texteDe = (el) => (el ? propre(el.getAttribute('aria-label') || el.textContent) : '');
  function nomChamp(f) {
    if (f.labels && f.labels.length) return '';
    if (f.getAttribute('aria-label') || f.getAttribute('aria-labelledby') || f.title) return '';
    if (f.type === 'hidden' || f.type === 'submit' || f.type === 'button') return '';
    // Dans un tableau : titre de la ligne + titre de la colonne.
    const td = f.closest('td, th');
    if (td) {
      const tr = td.parentElement, t = td.closest('table');
      const idx = [...tr.cells].indexOf(td);
      const ligne = [...tr.cells].find((c) => c !== td && propre(c.textContent));
      const tete = t && t.tHead && t.tHead.rows[0] && t.tHead.rows[0].cells[idx];
      const x = [ligne && !ligne.querySelector('input,select') ? texteDe(ligne) : '', tete ? texteDe(tete) : ''].filter(Boolean).join(' – ');
      if (x) return x;
    }
    // Sinon : texte d’un parent proche (libellé de curseur, de case…), ou l’indication du champ.
    let p = f.parentElement;
    for (let i = 0; i < 3 && p; i++, p = p.parentElement) {
      const c = p.cloneNode(true); c.querySelectorAll('input,select,textarea,button,option,svg').forEach((n) => n.remove());
      const x = propre(c.textContent); if (x) return x;
    }
    return propre(f.placeholder) || '';
  }
  function scrollables(racine) {
    racine.querySelectorAll('.panel, .scroll, .acces-journal, .acces-scroll, .calc-wrap, .grid-scroll, .tw, .pn-prev, .page > div, .card').forEach((e) => {
      if (e.hasAttribute('tabindex')) return;
      const s = getComputedStyle(e);
      if (!/(auto|scroll)/.test(s.overflowY + s.overflowX)) return;
      if (e.scrollHeight <= e.clientHeight + 2 && e.scrollWidth <= e.clientWidth + 2) return;
      e.tabIndex = 0; if (!e.getAttribute('aria-label') && !e.getAttribute('role')) { const h = e.querySelector('h2,h3,caption'); e.setAttribute('role', 'region'); e.setAttribute('aria-label', h ? texteDe(h) : 'Zone qui défile'); }
    });
  }
  function passer() {
    document.querySelectorAll('input:not([data-a11y]), select:not([data-a11y]), textarea:not([data-a11y])').forEach((f) => {
      f.setAttribute('data-a11y', '1');
      const n = nomChamp(f); if (n) f.setAttribute('aria-label', n);
    });
    // Un texte d’état avec aria-label doit avoir un rôle.
    document.querySelectorAll('span[aria-label]:not([role]), div[aria-label]:not([role])').forEach((e) => e.setAttribute('role', e.classList.contains('save-state') ? 'status' : 'img'));
    // Boutons à icône seule sans nom : on reprend leur info-bulle.
    document.querySelectorAll('button:not([aria-label])').forEach((b) => { if (!propre(b.textContent) && b.title) b.setAttribute('aria-label', b.title); });
    scrollables(document);
  }
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(passer, 250); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', passer); else passer();
})();
