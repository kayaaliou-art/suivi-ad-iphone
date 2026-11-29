// v96 (25/11) : « je ne veux pas de clignotement dans ces logiciels ».
// 1. Chaque enregistrement redessine la page : les cartes et les tableaux rejouaient leur animation d’apparition, l’écran sautait.
//    Toutes les animations sont coupées, sauf les roues d’attente.
// 2. L’écran d’attente blanc couvrait toute la fenêtre, même pour une action d’un dixième de seconde.
//    Il n’apparaît plus qu’après 0,6 seconde d’attente, et il laisse voir la page derrière lui.
// 3. Le reflet qui passait en boucle sur le logo de l’écran d’ouverture est retiré.
(function (G) {
  const App = G.App;
  if (!App) return;

  if (!document.getElementById('sans-clignotement-css')) {
    const s = document.createElement('style'); s.id = 'sans-clignotement-css';
    s.textContent = `
*:not(.spin):not(.lg-spin):not(.busy-bar i), *::before, *::after { animation: none !important; }
#busy .busy-shine { display: none !important; }
#busy:not(.busy-intro) { background: rgba(243, 245, 249, .72) !important; }`;
    document.head.appendChild(s);
  }

  const DELAI = 600;
  const b0 = App.busy;
  let attente = 0;
  App.busy = function (on, msg) {
    const b = document.getElementById('busy');
    if (!on) { clearTimeout(attente); attente = 0; return b0.apply(this, arguments); }
    // Déjà affiché (ou écran d’ouverture) : on change seulement le texte.
    if (b) return b0.apply(this, arguments);
    const args = arguments, self = this;
    clearTimeout(attente);
    attente = setTimeout(() => {
      attente = 0;
      b0.apply(self, args);
      // Une fenêtre ouverte pendant ces 0,6 s (ex. « Copie de sauvegarde » à l’import) reste au-dessus et cliquable.
      document.querySelectorAll('.modal-ov').forEach(ov => ov.classList.add('sur-attente'));
    }, DELAI);
  };
})(window);
