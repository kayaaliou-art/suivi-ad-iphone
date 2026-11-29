// Version 1 (suite) : chaque page s’ouvre sur l’onglet le plus utile, placé en premier.
(function (G) {
  const P = G.Pages;
  // page : [réglage de l’onglet, valeur de l’onglet utile]
  const ESSENTIEL = {
    versements: [v => UI.gridState.set('vers-tab', v), 'journal'],
    personnel: [v => P.persTab = v, 'panier'],
    encres: [v => P.encTab = v, 'vue'],
    epi: [v => P.epiTab = v, 'achats'],
    informatique: [v => P.infoTab = v, 'postes'],
    achats: [v => P.achTab = v, 'besoins'],
    projets: [v => P.projTab = v, 'vue']
  };
  P.ONGLETS_ESSENTIELS = ESSENTIEL;
  for (const [, [set, v]] of Object.entries(ESSENTIEL)) { try { set(v); } catch (e) { /* page absente */ } }
  // En arrivant sur une page depuis une autre page (sans ligne à montrer), on repart de l’onglet utile
  const go0 = App.go;
  App.go = function (page, hl) {
    const e = ESSENTIEL[page];
    if (e && page !== App.page && !(hl && hl.table)) { try { e[0](e[1]); } catch (x) { } }
    return go0.apply(App, arguments);
  };
  // L’onglet utile passe en tête de la barre d’onglets
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const e = ESSENTIEL[App.page];
      if (e) {
        const b = document.querySelector(`#main .tabs [data-tab="${e[1]}"]`);
        if (b && b.parentNode && b.parentNode.firstElementChild !== b) b.parentNode.prepend(b);
      }
    } catch (x) { console.warn(x); }
    return out;
  };
})(window);
