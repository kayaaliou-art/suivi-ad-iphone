// v52 : dans Études & Projets, la facturation se fait par prestation.
// Chaque prestation d’un projet (EIES, permis de bâtir, évaluation de site, autorisation d’implantation,
// puis chaque prestation ajoutée dans Bons de commande) a sa propre case « Facturé ».
// La colonne « Facturation » du projet est calculée : Facturé, Facturé en partie (avec ce qui reste) ou Non facturé.
// Les valeurs sont enregistrées au même endroit que dans Bons de commande :
//   - bons_commande.<eies|pb|eval|ai>_fact pour les 4 prestations de base ;
//   - bc_prestations.fact pour les prestations ajoutées.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const norm = s => (U.norm ? U.norm(s || '') : String(s || '').toLowerCase());
  const ieq = (a, b) => norm(a) === norm(b);

  // Valeurs : liste « facturation_volet » (Paramètres > Listes de choix), la même que dans Bons de commande
  const LISTE = 'facturation_volet';

  // Les 4 prestations de base : clé dans bons_commande, nom affiché, champ « étape » du projet, champ calculé de C.bc
  P.VOLETS_FACT = [
    { k: 'eies', nom: 'EIES', etape: 'etape_eies', fk: 'fEies' },
    { k: 'pb', nom: 'Permis de bâtir', etape: 'etape_commune', fk: 'fPb' },
    { k: 'eval', nom: 'Évaluation de site', etape: 'etape_eval', fk: 'fEval' },
    { k: 'ai', nom: 'Autorisation d’implantation', etape: 'etape_minee', fk: 'fAi' }
  ];
  const bcDe = nom => S.all('bons_commande').find(b => ieq(b.projet, nom)) || null;
  const xpDe = nom => S.all('bc_prestations').filter(r => ieq(r.projet, nom));
  const autres = () => (P.bcAutres ? P.bcAutres() : []);

  // Détail de la facturation d’un projet : une ligne par prestation suivie
  P.factureDetail = function (o, C) {
    C = C || App.C;
    const p = o.row, out = [];
    if (U.isBlank(p.nom)) return out;
    const b = bcDe(p.nom), cb = b && C && C.bc ? C.bc.find(x => x.id === b.id) : null;
    for (const v of P.VOLETS_FACT) {
      const recu = b && /^(oui|obt)/i.test(String(b[v.k + '_bc'] || '').trim());
      const saisi = b ? b[v.k + '_fact'] || '' : '';
      if (!recu && U.isBlank(saisi) && U.isBlank(p[v.etape])) continue;
      const fait = cb ? cb[v.fk] === 'Facturé' : L.estFacture(saisi);
      out.push({ nom: v.nom, cle: 'fx_' + v.k, fait });
    }
    autres().forEach((n, j) => {
      const r = xpDe(p.nom).find(x => x.prestation === n);
      if (!r) return;
      const recu = /^(oui|obt)/i.test(String(r.bc || '').trim()) || /tradex/i.test(r.bc || '');
      if (!recu && U.isBlank(r.fact) && U.isBlank(r.etape)) return;
      out.push({ nom: n, cle: 'fx_xp_' + j, fait: L.estFacture(r.fact) });
    });
    return out;
  };
  P.factureTexte = function (d) {
    if (!d.length) return '';
    const f = d.filter(x => x.fait);
    if (f.length === d.length) return 'Facturé';
    if (!f.length) return 'Non facturé';
    return 'Facturé en partie (reste : ' + d.filter(x => !x.fait).map(x => x.nom).join(', ') + ')';
  };

  // Le calcul du projet suit ses prestations
  const compute0 = L.compute;
  L.compute = function () {
    const C = compute0.apply(this, arguments);
    if (!C || !C.projets) return C;
    for (const o of C.projets) {
      if (!o.row || U.isBlank(o.row.nom)) continue;
      const d = P.factureDetail(o, C);
      o.factureDetail = d;
      if (!d.length) continue;
      const t = P.factureTexte(d);
      o.facture = t.startsWith('Facturé en partie') ? 'Facturé en partie' : t;
      o.factureTexte = t;
      o.estFacture = t === 'Facturé';
      if (o.estFacture) o.aFacturer = '';
    }
    return C;
  };

  // Tableau des projets : « Facturation » calculée + une colonne « Facturé » par prestation
  const cp0 = CFG.projets;
  CFG.projets = function (C) {
    const c = cp0.apply(this, arguments);
    if (!c || !c.columns || c.columns.some(x => String(x.key).startsWith('fx_'))) return c;
    const i = c.columns.findIndex(x => x.key === 'facture');
    const tone = v => L.estFacture(v) ? 'green' : (U.isBlank(v) ? '' : 'orange');
    const cols = P.VOLETS_FACT.map(v => ({
      key: 'fx_' + v.k, label: 'Facturé ' + v.nom, list: LISTE, width: 120,
      title: 'Facturation de la prestation ' + v.nom + ' (même case que dans Bons de commande)',
      get: o => { const b = bcDe(o.row.nom); const cb = b && App.C && App.C.bc ? App.C.bc.find(x => x.id === b.id) : null; return (b && b[v.k + '_fact']) || (cb && cb[v.fk]) || ''; },
      tone: (o, val) => tone(val)
    }));
    autres().forEach((n, j) => cols.push({
      key: 'fx_xp_' + j, label: 'Facturé ' + n, list: LISTE, width: 120,
      title: 'Facturation de la prestation ajoutée « ' + n + ' »',
      get: o => { const r = xpDe(o.row.nom).find(x => x.prestation === n); return r ? r.fact || '' : ''; },
      tone: (o, val) => tone(val)
    }));
    if (i >= 0) {
      const f = c.columns[i];
      Object.assign(f, { label: 'Facturation (par prestation)', calc: true, list: undefined, width: Math.max(f.width || 0, 170),
        get: o => o.factureTexte || o.facture || o.row.facture || '',
        tone: (o, val) => val === 'Facturé' ? 'green' : (/en partie/.test(val || '') ? 'orange' : (val ? 'red' : '')) });
      c.columns.splice(i + 1, 0, ...cols);
    } else c.columns.push(...cols);
    return c;
  };

  // Ancien « Facturé » global du projet : avant la première saisie par prestation, il est recopié
  // sur chaque prestation reçue, puis effacé (la facturation se lit ensuite prestation par prestation).
  const eclater = async (p, b) => {
    const glob = [p.facture, b && b.facture].find(v => L.estFacture(v));
    if (b && glob) {
      const patch = {};
      for (const v of P.VOLETS_FACT) if (ieq(b[v.k + '_bc'], 'Oui') && U.isBlank(b[v.k + '_fact'])) patch[v.k + '_fact'] = 'Facturé';
      if (Object.keys(patch).length) await S.update('bons_commande', b.id, patch);
    }
    if (b && !U.isBlank(b.facture)) await S.update('bons_commande', b.id, { facture: '' });
    if (!U.isBlank(p.facture)) await S.update('projets', p.id, { facture: '' });
  };

  // Saisie dans le tableau des projets : les cases fx_* vont dans Bons de commande
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    if (t !== 'projets' || !patch || !Object.keys(patch).some(k => k.startsWith('fx_'))) return up0.apply(this, arguments);
    const reste = {}, fx = {};
    for (const [k, v] of Object.entries(patch)) (k.startsWith('fx_') ? fx : reste)[k] = v;
    delete reste.date_point; // changer la facturation n’est pas un point d’avancement
    const p = S.get('projets', id); if (!p) return;
    let b = bcDe(p.nom);
    const base = Object.keys(fx).filter(k => !k.startsWith('fx_xp_'));
    if (base.length && !b) { await S.insert('bons_commande', { projet: p.nom }); b = bcDe(p.nom); }
    await eclater(p, b);
    const pb = {};
    for (const k of base) pb[k.slice(3) + '_fact'] = fx[k] || '';
    if (b && Object.keys(pb).length) await up0.call(this, 'bons_commande', b.id, pb);
    const noms = autres();
    for (const k of Object.keys(fx).filter(k => k.startsWith('fx_xp_'))) {
      const n = noms[Number(k.slice(6))]; if (!n) continue;
      const r = xpDe(p.nom).find(x => x.prestation === n);
      if (r) await up0.call(this, 'bc_prestations', r.id, { fact: fx[k] || '' });
      else await S.insert('bc_prestations', { projet: p.nom, prestation: n, fact: fx[k] || '' });
    }
    if (Object.keys(reste).length) return up0.call(this, t, id, reste);
  };

  // Fiche du projet : la facturation se saisit sur chaque ligne d’étude ; le champ global devient un résumé
  const fp0 = P.ficheProjet;
  P.ficheProjet = async function (id) {
    const m0 = UI.modal;
    UI.modal = function (titre, html, btns, opts) {
      if (String(titre).startsWith('Fiche projet')) {
        UI.modal = m0;
        const on0 = opts && opts.onOpen;
        opts = Object.assign({}, opts || {}, { onOpen: ov => {
          if (on0) on0(ov);
          const s = ov.querySelector('select[name="facture"]'); if (!s) return;
          const o = (App.C.projets || []).find(x => x.id === id);
          const lab = s.closest('label');
          const t = (o && (o.factureTexte || o.facture)) || 'Rien à facturer pour l’instant';
          if (lab) lab.innerHTML = 'Facturation (par prestation) <div class="fp-fact" title="Se saisit dans la colonne « Facturé » de chaque étude ci-dessous">' + String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) + '</div>';
        } });
      }
      return m0.call(this, titre, html, btns, opts);
    };
    try { return await fp0.apply(this, arguments); }
    finally {
      UI.modal = m0;
    }
  };
  const fpe0 = P.ficheProjetEnregistrer;
  if (fpe0) P.ficheProjetEnregistrer = async function (id, v) {
    const p = S.get('projets', id);
    if (p && v) {
      delete v.facture;
      const b = bcDe(p.nom);
      const change = Object.keys(v).some(k => (/^bc:\w+_fact$/.test(k) && (v[k] || '') !== ((b && b[k.slice(3)]) || '')) || /^xp:\d+:fact$/.test(k));
      if (change && [p.facture, b && b.facture].some(x => L.estFacture(x))) await eclater(p, b);
    }
    return fpe0.apply(this, arguments);
  };
})(window);
