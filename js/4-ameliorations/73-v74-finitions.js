// Finitions du 13/11 (revue complète du logiciel) : apparence « Downstream moderne » et corrections.
// Chaque bloc est indépendant et commenté ; les réglages sont dans Paramètres.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const par = (cle, libelle, def, groupe) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: groupe || 'Apparence et navigation' }); };

  // ---------- 1. Apparence « Downstream moderne » proposée une fois ----------
  // L’apparence est gardée dans la base (paramètre « apparence »). Les bases déjà en service passent une seule fois
  // au nouveau thème ; le choix fait ensuite dans Apparence (bouton palette) est respecté.
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    try {
      if (S.param('theme_moderne_propose', '') === '') {
        const a = Object.assign({}, App.apparence ? App.apparence() : {});
        if (a.theme !== 'max') a.theme = 'fable'; // « Très contrasté » est un choix de confort visuel : on n’y touche pas
        if (App.appliquerApparence) App.appliquerApparence(a);
        await S.setParamCalme('apparence', JSON.stringify(a), 'Apparence choisie (thème, menu, tableaux)');
        await S.setParamCalme('theme_moderne_propose', U.iso(U.todayReal()), 'Apparence « Downstream moderne » proposée le');
      }
    } catch (e) { console.warn('apparence', e); }
  };
  // ---------- 2. Durée du logo d’ouverture ----------
  // Réglage « ouverture_secondes » (4 par défaut, 0 = aucune attente). Le logo s’affiche avant la lecture de la base :
  // la valeur est donc recopiée sur le poste à chaque ouverture, et sert au lancement suivant.
  par('ouverture_secondes', 'Durée du logo à l’ouverture, en secondes (0 à 10)', '4');
  const ens1 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens1.apply(this, arguments);
    try { localStorage.setItem('tdb_ouverture_secondes', String(S.param('ouverture_secondes', '4'))); } catch (e) { }
  };
  const sp0 = S.setParam;
  if (sp0) S.setParam = async function (cle, v) { const r = await sp0.apply(this, arguments); if (cle === 'ouverture_secondes') { try { localStorage.setItem('tdb_ouverture_secondes', String(v)); } catch (e) { } } return r; };

  // ---------- 3. La fenêtre « À traiter aujourd’hui » se ferme quand on change de page ----------
  const pop0 = App.openingPopup;
  if (pop0) App.openingPopup = function () {
    const avant = new Set(document.querySelectorAll('.modal-ov'));
    const r = pop0.apply(this, arguments);
    const ov = [...document.querySelectorAll('.modal-ov')].find(x => !avant.has(x));
    if (ov) {
      const fermer = () => { G.removeEventListener('hashchange', fermer); if (ov.isConnected) { const x = ov.querySelector('[data-x]'); if (x) x.click(); } };
      G.addEventListener('hashchange', fermer);
    }
    return r;
  };
})(window);
