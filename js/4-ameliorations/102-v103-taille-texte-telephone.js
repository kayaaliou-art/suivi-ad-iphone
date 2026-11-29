/* v103 : taille du texte sur le téléphone (29/11).
   Réglage propre à chaque téléphone (gardé dans ce téléphone), dans Paramètres et dans le menu du compte.
   Sur téléphone, il remplace le zoom de l’ordinateur ; sur l’ordinateur, rien ne change. */
(function () {
  'use strict';
  const G = window.G || window, App = G.App;
  const MQ = matchMedia('(max-width: 760px)');
  const CLE = 'tel_taille_texte';
  const CHOIX = [[0.75, 'Très petit'], [0.85, 'Petit'], [0.92, 'Moyen'], [1, 'Normal'], [1.1, 'Grand']];
  const DEFAUT = 1;
  const lire = () => { try { const v = parseFloat(localStorage.getItem(CLE)); return CHOIX.some((c) => c[0] === v) ? v : DEFAUT; } catch (e) { return DEFAUT; } };
  const ecrire = (v) => { try { localStorage.setItem(CLE, String(v)); } catch (e) { /* stockage bloqué */ } };

  function appliquer() {
    if (!MQ.matches) return;
    const v = lire();
    // telephone.css force « zoom: 1 !important » : on passe aussi en !important.
    if (v === 1) document.documentElement.style.removeProperty('zoom');
    else document.documentElement.style.setProperty('zoom', String(v), 'important');
    document.documentElement.classList.toggle('zsmall', v < 0.95);
  }

  // Le zoom de l’ordinateur ne touche plus le téléphone.
  if (App && App.applyZoom) {
    const z0 = App.applyZoom;
    App.applyZoom = function (z, save) {
      if (MQ.matches) { App.zoom = lire(); appliquer(); return; }
      return z0.apply(this, arguments);
    };
  }

  function choisir(v) {
    ecrire(v); appliquer();
    document.querySelectorAll('.tel-taille [data-t]').forEach((b) => b.classList.toggle('on', +b.dataset.t === v));
    if (G.UI && G.UI.toast) G.UI.toast('Taille du texte : ' + (CHOIX.find((c) => c[0] === v) || [0, ''])[1], 'ok');
  }

  function carte() {
    const v = lire();
    const d = document.createElement('div'); d.className = 'card tel-taille';
    d.innerHTML = '<div class="card-b"><b>Taille du texte sur ce téléphone</b><small>Plus petit = plus de choses à l’écran. Réglage gardé dans ce téléphone seulement.</small>' +
      '<div class="tt-seg">' + CHOIX.map(([n, t]) => '<button type="button" data-t="' + n + '"' + (n === v ? ' class="on"' : '') + '><span style="font-size:' + Math.round(13 * n) + 'px">Aa</span>' + t + '</button>').join('') + '</div></div>';
    d.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => choisir(+b.dataset.t); });
    return d;
  }

  function placer() {
    if (!MQ.matches) return;
    const page = document.querySelector('#main > .page.page-parametres');
    if (!page || page.querySelector('.tel-taille')) return;
    const apres = page.querySelector(':scope > .tel-q') || page.querySelector(':scope > .page-head');
    if (apres) apres.after(carte()); else page.prepend(carte());
  }

  // Aussi dans le menu du compte (bouton rond en haut à droite).
  document.addEventListener('click', (ev) => {
    if (!MQ.matches || !ev.target.closest('#tel-bar .tb-moi')) return;
    setTimeout(() => {
      const c = document.querySelector('#tel-feuille .tf-corps');
      if (c && !c.querySelector('.tel-taille')) { const k = carte(); k.classList.remove('card'); c.prepend(k); }
    }, 30);
  });

  let att = 0;
  new MutationObserver(() => { cancelAnimationFrame(att); att = requestAnimationFrame(placer); })
    .observe(document.getElementById('main') || document.body, { childList: true, subtree: true });
  MQ.addEventListener('change', () => { if (MQ.matches) appliquer(); else document.documentElement.style.removeProperty('zoom'); });
  appliquer(); placer();
  G.TailleTexte = { lire, choisir };
})();
