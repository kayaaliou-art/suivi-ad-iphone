// v94 (25/11) : dans DC Pilote, « Études technico-éco » prend toute la place.
// Sur ordinateur, en entrant dans les études : le menu de Suivi AD disparaît (icônes comprises, demande de l’utilisateur), la barre du haut de Suivi AD
// se cache, et un bouton rouge « Suivi AD » en haut du menu ramène à la page d’avant. Rien n’est enregistré :
// en revenant dans Suivi AD, le menu reprend la largeur choisie dans Apparence. Le téléphone garde sa barre du bas.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI;
  if (!P || !App || !UI) return;
  const PAGE = 'etudes_dc';
  const H = document.documentElement;
  const TEL = matchMedia('(max-width: 760px)');
  let avant = 'accueil', miniAvant = false, actif = false;

  function bouton() {
    const side = document.getElementById('side'); if (!side) return null;
    let b = document.getElementById('edc-retour');
    if (b) return b;
    b = document.createElement('button');
    b.id = 'edc-retour'; b.type = 'button';
    b.title = 'Revenir à Suivi AD';
    b.setAttribute('aria-label', 'Revenir à Suivi AD');
    b.innerHTML = UI.lu('arrow-left') + '<span>Suivi AD</span>';
    b.onclick = () => App.go(avant && avant !== PAGE ? avant : 'accueil');
    const brand = side.querySelector('.brand');
    if (brand) brand.after(b); else side.prepend(b);
    return b;
  }

  function appliquer() {
    if (App.page && App.page !== PAGE) avant = App.page;
    const on = App.page === PAGE && !App.locked && !TEL.matches;
    if (on === actif) { if (on) bouton(); return; }
    actif = on;
    if (on) {
      miniAvant = H.classList.contains('side-mini');
      H.classList.add('side-mini', 'edc-focus');
      bouton();
    } else {
      H.classList.remove('edc-focus');
      if (!miniAvant) H.classList.remove('side-mini');
    }
    dispatchEvent(new Event('resize'));
  }

  const go0 = App.go;
  App.go = function (page) {
    if (App.page && App.page !== PAGE && page === PAGE) avant = App.page;
    return go0.apply(this, arguments);
  };
  const rd0 = App.render;
  App.render = function () {
    const r = rd0.apply(this, arguments);
    try { appliquer(); } catch (e) { console.warn('Études plein écran', e); }
    return r;
  };
  addEventListener('hashchange', () => setTimeout(appliquer, 0));
  TEL.addEventListener('change', appliquer);

  if (!document.getElementById('edc-focus-css')) {
    const s = document.createElement('style'); s.id = 'edc-focus-css';
    s.textContent = `
#edc-retour { display: none; }
html.edc-focus #top { display: none !important; }
html.edc-focus #side > *:not(#edc-retour) { display: none !important; }
html.edc-focus #side { width: 76px !important; padding-top: 8px; }
html.edc-focus #edc-retour { display: grid; justify-items: center; gap: 3px; margin: 6px 10px 10px; padding: 9px 4px 7px; border: 0; border-radius: 12px; background: #dc1d24; color: #fff; font: 700 11px/1.1 inherit; font-family: inherit; cursor: pointer; box-shadow: 0 4px 12px -4px rgba(220,29,36,.6); }
html.edc-focus #edc-retour svg { width: 22px; height: 22px; }
html.edc-focus #edc-retour:hover { background: #b9161c; }
html.edc-focus #edc-retour:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
html.edc-focus .edc-place { min-height: 100vh; }
html.edc-focus #main { overflow: hidden !important; }`;
    document.head.appendChild(s);
  }
})(window);
