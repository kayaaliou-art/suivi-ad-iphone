// Version 1 (suite) : Achats. Délai de livraison de chaque BC (en jours ou date prévue).
// Rappel dans les urgences quelques jours avant la date prévue, puis « en retard » si rien n’est livré.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const delaiDef = () => S.paramNum('achats_delai_livraison', 30) || 30;
  const rappelJ = () => { let v = S.paramNum('achats_rappel_livraison', 3); if (v === null || v === undefined) v = 3; const u = S.paramNum('jours_urgence', 7); return Math.max(v, u === null || u === undefined ? 7 : u); }; // jamais plus tard que le délai commun des urgences
  if (L.PARAMS && !L.PARAMS.some(p => p.cle === 'achats_rappel_livraison')) L.PARAMS.push({ cle: 'achats_rappel_livraison', libelle: 'Achats : rappel avant la date de livraison prévue (jours)', def: 3, type: 'number', aide: 'La livraison attendue apparaît dans les urgences ce nombre de jours avant la date prévue.' });
  const base = r => U.dn(r.circuit_envoye) ?? U.dn(r.circuit_valide_pdg) ?? U.dn(r.date_doc);
  // Date de livraison prévue (jour) : la date saisie, sinon départ + délai du BC, sinon départ + délai par défaut
  P.achatsPrevue = r => { const p = U.dn(r.circuit_prevue); if (p !== null) return p; const b = base(r); if (b === null) return null; const d = U.num(r.circuit_delai); return b + (d !== null && d > 0 ? d : delaiDef()); };
  const attendu = b => !(b.row.circuit_livre && b.row.circuit_livraison !== 'Partielle');

  const calc0 = P.achatsCalc;
  P.achatsCalc = function () {
    const A = calc0.apply(this, arguments);
    const T = A.T;
    const suivis = (A.bcs || []).filter(b => b.row.circuit_envoye || b.row.circuit_delai || b.row.circuit_prevue).filter(attendu);
    suivis.forEach(b => { b.prevue = P.achatsPrevue(b.row); b.resteLiv = b.prevue === null ? null : b.prevue - T; });
    A.bcEnRetard = suivis.filter(b => b.prevue !== null && b.prevue < T);
    A.bcLivraisonProche = suivis.filter(b => b.prevue !== null && b.prevue >= T && b.prevue - T <= rappelJ());
    return A;
  };

  // Urgences : on remplace la relance à « envoi + 30 jours » par la date prévue de chaque BC
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    const ev2 = o => { if (o && o.ord === 152 && o.sujet === 'Achats') return; return ev(o); };
    if (ex0) ex0.call(this, C, ev2, T, X);
    try {
      const A = C.achats || P.achatsCalc();
      for (const b of A.bcEnRetard) ev({ date: b.prevue, quoi: 'Relancer ' + (b.row.prestataire || '') + ' : BC ' + (b.row.numero || '') + ' non livré (prévu le ' + U.fmtDate(U.iso(b.prevue)) + ')', statut: 'EN RETARD', sujet: 'Achats', page: 'achats', table: 'prestataire_docs', rowId: b.id, ord: 152, bloc: 1 });
      for (const b of A.bcLivraisonProche) ev({ date: b.prevue, quoi: 'Livraison attendue : BC ' + (b.row.numero || '') + ' de ' + (b.row.prestataire || '') + (b.resteLiv === 0 ? ' (aujourd’hui)' : ' (dans ' + b.resteLiv + ' j)'), statut: 'à suivre', sujet: 'Achats', page: 'achats', table: 'prestataire_docs', rowId: b.id, ord: 157, bloc: 1 });
    } catch (e) { console.warn('Délais de livraison', e); }
  };

  // Circuit des BC : délai (jours), date prévue, jours restants
  const cc0 = CFG.achatsCircuit;
  CFG.achatsCircuit = function (A) {
    const c = cc0.apply(this, arguments);
    const i = c.columns.findIndex(k => k.key === 'circuit_envoye');
    const cols = [
      { key: 'circuit_delai', label: 'Délai de livraison (jours)', type: 'number', title: 'Nombre de jours accordés au fournisseur, comptés depuis l’envoi du BC (vide = ' + delaiDef() + ' jours, réglage des Paramètres)' },
      { key: 'circuit_prevue', label: 'Livraison prévue le', type: 'date', render: (o, v) => { if (v) return esc(U.fmtDate(v)); const p = P.achatsPrevue(o.row); return p === null ? '' : `<i class="muted" title="Calculée : envoi + délai">${esc(U.fmtDate(U.iso(p)))}</i>`; } },
      { key: 'liv_reste', label: 'Délai restant', calc: true, status: true, get: o => { const r = o.row; if (r.circuit_livre && r.circuit_livraison !== 'Partielle') return 'Livré'; if (!r.circuit_envoye && !r.circuit_prevue && !r.circuit_delai) return ''; const p = P.achatsPrevue(r); if (p === null) return ''; const j = p - A.T; return j < 0 ? 'EN RETARD (' + (-j) + ' j)' : j === 0 ? 'aujourd’hui' : 'dans ' + j + ' j'; } }
    ];
    c.columns.splice(i >= 0 ? i + 1 : c.columns.length, 0, ...cols);
    // Le délai change : la date prévue se recalcule (sauf si on l’a saisie à la main dans la même ligne ensuite)
    const oe = c.onEdit;
    c.onEdit = (o, k, v) => {
      const out = Object.assign({}, oe ? oe(o, k, v) || {} : {});
      const r = Object.assign({}, o.row, { [k]: v });
      if (k === 'circuit_delai' || (k === 'circuit_envoye' && U.num(r.circuit_delai))) { const b = base(r), d = U.num(r.circuit_delai); if (b !== null && d !== null && d > 0) out.circuit_prevue = U.iso(b + d); }
      if (k === 'circuit_prevue' && v) { const b = base(r); if (b !== null) out.circuit_delai = Math.max(0, U.dn(v) - b); }
      return out;
    };
    const h0 = c.help || '';
    c.help = h0 + ' Délai de livraison : en jours ou par la date prévue ; un rappel arrive dans les urgences ' + rappelJ() + ' jour(s) avant, puis une relance si le BC n’est pas livré.';
    return c;
  };

  // Chiffre clé « Livraisons en retard » : d’après la date prévue
  const pa0 = P.achats;
  P.achats = function (el) {
    const out = pa0.apply(this, arguments);
    el.querySelectorAll('.kpi').forEach(k => { if (/livraisons en retard/i.test(k.textContent)) { const s = k.querySelector('.kpi-s'); if (s) s.textContent = 'date de livraison prévue dépassée'; } });
    return out;
  };
})(window);
