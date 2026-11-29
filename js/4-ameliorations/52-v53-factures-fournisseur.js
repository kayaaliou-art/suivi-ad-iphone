// v53 : Factures Siège & PDG rangées par fournisseur (SOCADEL, CAMWATER, CANAL+, CAMTEL…).
// - Barre de fournisseurs au-dessus du tableau : « Tous » ou un seul fournisseur.
// - Dans le tableau, les lignes d’un même fournisseur se suivent, sous un bandeau qui donne
//   le nombre de lignes, les factures payées ce mois, les retards et le total mensuel habituel.
//   Un clic sur le bandeau replie ou déroule le fournisseur.
// L’ordre des fournisseurs suit la colonne « ordre » des lignes (le plus petit ordre en premier).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U;
  const esc = U.esc;
  const nomF = o => String((o.row && o.row.fournisseur) || '').trim() || 'Autre';
  P.factFour = '';            // fournisseur choisi dans la barre ('' = tous)
  P.factFerme = new Set();    // fournisseurs repliés dans le tableau

  // Fournisseurs dans l’ordre, avec leurs chiffres du mois
  P.factFournisseurs = function (C) {
    const m = new Map();
    for (const o of (C.factures || []).filter(o => o.statut)) {
      const n = nomF(o);
      if (!m.has(n)) m.set(n, { nom: n, lignes: [], ordre: Infinity });
      const g = m.get(n); g.lignes.push(o);
      const ord = U.num(o.row.ordre); if (ord !== null && ord < g.ordre) g.ordre = ord;
    }
    const L = [...m.values()].sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, 'fr'));
    L.forEach((g, i) => {
      g.i = i;
      g.payees = g.lignes.filter(o => o.statut === 'payé').length;
      g.retard = g.lignes.filter(o => o.statut === 'EN RETARD').length;
      g.bientot = g.lignes.filter(o => o.statut === 'bientôt').length;
      g.total = U.sum(g.lignes, o => U.n0(o.row.montant));
    });
    return L;
  };

  const cf0 = CFG.factures;
  CFG.factures = function (C) {
    const c = cf0.apply(this, arguments);
    const four = P.factFournisseurs(C);
    const rang = new Map(four.map(g => [g.nom, g.i]));
    const rows0 = c.rows;
    c.rows = () => {
      let r = rows0().slice();
      if (P.factFour) r = r.filter(o => nomF(o) === P.factFour);
      const ord = o => { const v = U.num(o.row && o.row.ordre); return v === null ? 1e9 : v; };
      return r.sort((a, b) => (rang.has(nomF(a)) ? rang.get(nomF(a)) : 1e6) - (rang.has(nomF(b)) ? rang.get(nomF(b)) : 1e6) || ord(a) - ord(b) || a.id - b.id);
    };
    const rc0 = c.rowClass;
    c.rowClass = o => [rc0 ? rc0(o) : '', 'ff-g' + (rang.has(nomF(o)) ? rang.get(nomF(o)) : 'x'), P.factFerme.has(nomF(o)) && !P.factFour ? 'ff-cache' : ''].join(' ');
    return c;
  };

  const f0 = P.factures;
  P.factures = function (el, C) {
    const out = f0.apply(this, arguments);
    C = C || App.C;
    const four = P.factFournisseurs(C);
    if (P.factFour && !four.some(g => g.nom === P.factFour)) P.factFour = '';
    const gw = el.querySelector('.grid-wrap[data-grid="factures"]');
    if (!gw || !four.length) return out;
    const f = v => U.fmtNum(v);

    // Barre des fournisseurs
    const bar = document.createElement('div'); bar.className = 'ff-bar';
    const tot = four.reduce((s, g) => s + g.lignes.length, 0);
    bar.innerHTML = `<span class="ff-l">${UI.lu('building-2')} Par fournisseur :</span>`
      + `<button class="ff-c ${P.factFour ? '' : 'on'}" data-ff=""><b>Tous</b><span>${tot} ligne(s)</span></button>`
      + four.map(g => `<button class="ff-c ${P.factFour === g.nom ? 'on' : ''} ${g.retard ? 'r' : (g.bientot ? 'o' : '')}" data-ff="${esc(g.nom)}"><b>${esc(g.nom)}</b><span>${g.payees}/${g.lignes.length} payée(s)${g.retard ? ' · ' + g.retard + ' en retard' : ''}</span></button>`).join('');
    const sec = gw.closest('.section') || gw.parentElement;
    sec.parentElement.insertBefore(bar, sec);
    bar.querySelectorAll('[data-ff]').forEach(b => b.onclick = () => { P.factFour = b.dataset.ff; App.render(); });

    // Bandeaux de fournisseur dans le tableau (seulement dans l’ordre par fournisseur, sans tri de colonne)
    const st = UI.gridState.get('factures') || {};
    const tb = gw.querySelector('table.grid tbody');
    if (!tb || st.sort) return out;
    const ncol = gw.querySelectorAll('table.grid thead th').length || 1;
    for (const g of four) {
      const first = tb.querySelector('tr.ff-g' + g.i);
      if (!first) continue;
      const ferme = P.factFerme.has(g.nom) && !P.factFour;
      const tr = document.createElement('tr'); tr.className = 'ff-grp' + (ferme ? ' ferme' : '');
      tr.innerHTML = `<td colspan="${ncol}"><span class="ff-ch">${UI.lu(ferme ? 'chevron-right' : 'chevron-down')}</span><b>${esc(g.nom)}</b>`
        + `<span class="ff-p">${g.lignes.length} ligne(s)</span><span class="ff-p ok">${g.payees} payée(s) ce mois</span>`
        + (g.retard ? `<span class="ff-p r">${g.retard} en retard</span>` : '') + (g.bientot ? `<span class="ff-p o">${g.bientot} bientôt</span>` : '')
        + (g.total ? `<span class="ff-m">≈ ${f(g.total)} FCFA par mois</span>` : '') + `</td>`;
      first.before(tr);
      if (!P.factFour) tr.onclick = () => { if (P.factFerme.has(g.nom)) P.factFerme.delete(g.nom); else P.factFerme.add(g.nom); App.render(); };
    }
    return out;
  };
})(window);
