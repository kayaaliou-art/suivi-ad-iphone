// Version 1 (suite) : Parc informatique. Un clic sur une carte (chiffres, emplacement, à renouveler)
// ouvre l’onglet « Postes » filtré sur ces éléments. Le tableau reste modifiable.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, esc = U.esc;
  const FILTRES = {
    tous: ['Tous les postes', o => true],
    actifs: ['En service ou en stock', o => o.row.etat !== 'Hors service'],
    bon: ['En bon état ou à suivre', o => o.row.etat === 'Bon' || o.row.etat === 'Moyen, à suivre'],
    ko: ['Panne ou mauvais état', o => o.aTraiter],
    hs: ['Hors service', o => o.row.etat === 'Hors service'],
    stock: ['En stock', o => o.enStock],
    renouv: ['À renouveler', o => o.renouv],
    traiter: ['À traiter', o => o.aTraiter || o.row.etat === 'Hors service']
  };
  P.infoFiltre = null;
  const filtreDe = k => {
    if (!k) return null;
    if (k.startsWith('emp:')) { const e = k.slice(4); return ['Emplacement : ' + e, o => (o.row.emplacement || '—') === e]; }
    return FILTRES[k] || null;
  };
  P.parcOuvrir = function (k) {
    P.infoFiltre = k === 'tous' ? null : k;
    P.infoTab = 'postes';
    App.render();
    setTimeout(() => { const t = document.querySelector('.pi-filtre') || document.querySelector('.section.tab-body'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  };

  const c0 = CFG.parcInfo;
  CFG.parcInfo = I => {
    const c = c0(I);
    const fl = P.infoTab === 'postes' && filtreDe(P.infoFiltre);
    if (fl) { const r0 = c.rows; c.rows = () => r0().filter(fl[1]); c.title = c.title + ' · ' + fl[0]; }
    return c;
  };

  const p0 = P.informatique;
  P.informatique = function (el, C) {
    p0.apply(this, arguments);
    // Cartes chiffrées en haut (même ordre que la page)
    const keys = ['tous', 'bon', 'ko', 'hs', 'stock', 'renouv'];
    el.querySelectorAll('.section.kpis .kpi').forEach((k, i) => {
      if (!keys[i]) return;
      k.classList.add('link', 'pi-k'); k.title = 'Voir et modifier ces postes';
      if (P.infoTab === 'postes' && (P.infoFiltre || 'tous') === keys[i]) k.classList.add('pi-on');
      k.onclick = () => P.parcOuvrir(keys[i]);
    });
    if (P.infoTab === 'vue') {
      const carte = cls => el.querySelector('.card.' + cls);
      const emp = carte('pi-emp');
      if (emp) emp.querySelectorAll('tr').forEach(tr => { const b = tr.querySelector('td b'); if (!b) return; tr.classList.add('link'); tr.title = 'Voir et modifier les postes de cet emplacement'; tr.onclick = () => P.parcOuvrir('emp:' + b.textContent); });
      const ren = carte('pi-ren');
      if (ren) { const h = ren.querySelector('h2, .card-h'); if (h) { h.classList.add('link'); h.title = 'Voir et modifier ces postes'; h.onclick = () => P.parcOuvrir('renouv'); } }
      const af = carte('pi-faire');
      if (af) { const h = af.querySelector('h2, .card-h'); if (h) { h.classList.add('link'); h.title = 'Voir et modifier ces postes'; h.onclick = () => P.parcOuvrir('traiter'); } }
    }
    if (P.infoTab === 'postes') {
      const fl = filtreDe(P.infoFiltre);
      const body = el.querySelector('.section.tab-body');
      if (fl && body) {
        const b = document.createElement('div'); b.className = 'pi-filtre';
        b.innerHTML = `<span>${UI.lu('filter')} Postes affichés : <b>${esc(fl[0])}</b>. Clique sur une case pour la modifier, ou sur le crayon d’une ligne.</span><button class="btn">${UI.lu('x')} Tout afficher</button>`;
        b.querySelector('button').onclick = () => P.parcOuvrir('tous');
        body.prepend(b);
      }
    } else P.infoFiltre = null;
  };
})(window);
