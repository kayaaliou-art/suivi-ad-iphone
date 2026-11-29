// Version 1 (suite) : pages allégées à la demande de l’utilisateur (02/11 soir).
// Accueil sans « Synthèse (A4) » ; Études & Projets sans « Exporter (Excel) », « Synthèse (A4) » ni « Rapport par étude (A4) » en haut.
(function (G) {
  const RETIRER = {
    accueil: ['[data-syn]'],
    projets: ['[data-syn]', '[data-rapet]', btn => /Exporter \(Excel\)/.test(btn.textContent)]
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const regles = RETIRER[App.page]; const main = document.getElementById('main');
      if (regles && main) {
        const zone = [...main.querySelectorAll('.page-head .head-btns, .head-btns.syn-acc')];
        for (const z of zone) for (const r of regles) {
          if (typeof r === 'string') z.querySelectorAll(r).forEach(b => b.remove());
          else z.querySelectorAll('button').forEach(b => { if (r(b)) b.remove(); });
        }
      }
      if (main) P.rangerBoutons(main);
    } catch (e) { console.warn(e); }
    return out;
  };

  // Boutons du haut rangés par importance : saisie, actions, impressions, export, puis « Plus ».
  const P = G.Pages;
  const RANG = [
    [1, /^(\+|＋)|noter|nouveau|nouvelle|ajouter|créer|dépôt|rendez-vous|prime de panier|besoin|courrier (arrivé|départ)|note de service|sortie d|entrée d|achat|facture reçue|archiver un bc|bordereau|engagement|importer|saisie rapide/i],
    [2, /vérifier|archiver|préparer|postes|compléter|dépenses|réception/i],
    [3, /imprimer|rapport|synthèse d’avancement|mémo|état|fiche|avancement|synthèse avec|synthèse annuelle|entrées et sorties/i],
    [4, /exporter/i],
    [5, /synthèse \(a4\)|outlook|^synthèse$/i]
  ];
  const rang = b => { const t = (b.textContent || '').trim(); for (const [r, re] of RANG) if (re.test(t)) return r; return 2.5; };
  const VISIBLES = 3;
  P.rangerBoutons = function (main) {
    const hb = main.querySelector('.page-head .head-btns');
    if (!hb || hb.dataset.range) return;
    hb.dataset.range = '1';
    const bs = [...hb.children].filter(x => x.tagName === 'BUTTON');
    if (bs.length < 2) return;
    const tri = bs.map((b, i) => ({ b, r: rang(b), p: b.classList.contains('primary') ? 0 : 1, i })).sort((a, c) => a.r - c.r || a.p - c.p || a.i - c.i);
    const prim0 = tri.find(x => x.p === 0);
    tri.forEach(x => x.b.classList.remove('primary'));
    if (tri[0].r <= 2.5) tri[0].b.classList.add('primary'); else if (prim0) prim0.b.classList.add('primary');
    tri.forEach(x => hb.appendChild(x.b));
    if (tri.length > VISIBLES + 1) { // au-delà de 4 boutons : 3 visibles + « Plus »
      const reste = tri.slice(VISIBLES).map(x => x.b);
      const w = document.createElement('div'); w.className = 'hb-plus';
      w.innerHTML = `<button type="button" class="btn hb-plus-b" aria-haspopup="true" aria-expanded="false">${UI.lu('ellipsis') || '⋯'} Plus</button><div class="hb-menu" hidden></div>`;
      const m = w.querySelector('.hb-menu'), t = w.querySelector('.hb-plus-b');
      reste.forEach(b => { b.classList.add('hb-item'); b.addEventListener('click', () => { m.hidden = true; t.setAttribute('aria-expanded', 'false'); }); m.appendChild(b); });
      t.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); };
      hb.appendChild(w);
    }
  };
  document.addEventListener('click', e => { document.querySelectorAll('.hb-menu').forEach(m => { if (!m.hidden && !m.parentNode.contains(e.target)) { m.hidden = true; } }); });
})(window);
