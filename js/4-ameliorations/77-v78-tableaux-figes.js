// Lot du 13/11 09h30 () : « dès que je défile et que les menus se bloquent en haut, les tableaux doivent garder
// leur première ligne figée pour savoir de quelle donnée il s’agit ».
// Cause du défaut : le cadre du tableau passait sous les barres fixées (titre, onglets) ; la première ligne restait
// collée au haut du cadre, donc cachée derrière ces barres. Ici, on mesure la partie cachée du cadre et on descend
// d’autant la première ligne (variable CSS --tf-haut). Réglages : tableau_entete_fige, tableau_boutons_figes.
(function (G) {
  const App = G.App, S = G.S, L = G.L;
  if (!App) return;
  const par = (cle, libelle, def) => { if (L && L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Tableaux' }); };
  par('tableau_entete_fige', 'Tableaux : première ligne (titres des colonnes) toujours visible pendant le défilement (oui / non)', 'oui');
  par('tableau_total_fige', 'Tableaux : ligne de total collée en bas du tableau pendant le défilement (oui / non)', 'non');
  const oui = (cle, def) => { try { return !/^n/i.test(String(S.param(cle, def) || def)); } catch (e) { return def !== 'non'; } };

  let prevu = false;
  const mesurer = () => {
    prevu = false;
    const actif = oui('tableau_entete_fige', 'oui');
    document.documentElement.classList.toggle('tf-on', actif);
    document.documentElement.classList.toggle('tf-total', oui('tableau_total_fige', 'non'));
    document.querySelectorAll('#main .grid-scroll').forEach(g => {
      if (!actif) { g.style.removeProperty('--tf-haut'); return; }
      const r = g.getBoundingClientRect();
      if (r.height < 40 || r.bottom < 0 || r.top > G.innerHeight) { g.style.setProperty('--tf-haut', '0px'); return; }
      const z = g.offsetHeight ? r.height / g.offsetHeight : 1; // facteur de zoom de la page
      // premier point du cadre réellement visible (non recouvert par une barre fixée)
      const x = Math.min(r.right - 30, r.left + 40);
      let y = Math.max(r.top, 0), cache = 0;
      for (let i = 0; i < 90; i++) {
        const e = document.elementFromPoint(x, y + 1);
        if (!e || g.contains(e)) break;
        y += 4; cache = y - r.top;
        if (y > r.bottom - 30) { cache = 0; break; }
      }
      g.style.setProperty('--tf-haut', Math.max(0, Math.round(cache / (z || 1))) + 'px');
    });
  };
  const demander = () => { if (!prevu) { prevu = true; requestAnimationFrame(mesurer); } };
  document.addEventListener('scroll', demander, true);
  G.addEventListener('resize', demander);
  const r0 = App.render;
  App.render = function () { const out = r0.apply(this, arguments); try { demander(); setTimeout(demander, 250); } catch (e) { /* */ } return out; };
})(window);
