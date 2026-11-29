// Version 1 (suite) : Achats. La colonne « Unité » (besoins, matériel durable, affectation) utilise
// la même liste « Unités, directions, départements » que les sorties de stock. Une unité écrite
// à la main est ajoutée à cette liste, et une colonne « Direction » regroupe les unités.
// Même liste pour la colonne « Direction ou district » de la Flotte DC.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, S = G.S, U = G.U, UI = G.UI;
  const auj = () => U.iso(U.todayReal());
  const LIB = 'Unité, direction ou département';
  P.unitesListe = () => { let l = []; try { l = S.listValues('unites') || []; } catch (e) { } return [...new Set(l.filter(Boolean))]; };
  // Ancien nom court (DFC, DG…) rattaché à la ligne complète de la liste
  const complet = v => {
    v = String(v || '').trim(); if (!v) return v;
    const c = U.norm(v.split(':')[0]);
    const t = P.unitesListe().find(x => U.norm(x) === U.norm(v) || U.norm(String(x).split(':')[0]) === c || (x.includes(':') && U.norm(x.split(':').slice(1).join(':')) === U.norm(v)));
    return t || v;
  };
  const direction = v => (v ? (v = complet(v), P.directionDe ? P.directionDe(v) : String(v).split(':')[0].trim()) : '');
  const colUnite = (c, base) => Object.assign({}, c, base, { label: LIB, combo: true, list: undefined, options: () => P.unitesListe(), width: 200 });
  const colDir = { key: 'direction_calc', label: 'Direction', calc: true, get: o => direction(o.row.unite) };

  const brancher = nom => {
    const c0 = CFG[nom]; if (!c0) return;
    CFG[nom] = function () {
      const c = c0.apply(this, arguments);
      const i = (c.columns || []).findIndex(k => k.key === 'unite');
      if (i >= 0) { c.columns[i] = colUnite(c.columns[i]); if (!c.columns.some(k => k.key === 'direction_calc')) c.columns.splice(i + 1, 0, colDir); }
      return c;
    };
  };
  ['achatsBesoins', 'achatsDurable'].forEach(n => brancher(n));

  // Flotte DC : la colonne « Direction ou district » propose la même liste (un district reste libre)
  const cfl = CFG.flotte;
  if (cfl) CFG.flotte = function () {
    const c = cfl.apply(this, arguments);
    const i = (c.columns || []).findIndex(k => k.key === 'service');
    if (i >= 0) { c.columns[i] = colUnite(c.columns[i]); c.columns[i].label = 'Unité, direction ou district'; if (!c.columns.some(k => k.key === 'direction_calc')) c.columns.splice(i + 1, 0, { key: 'direction_calc', label: 'Direction', calc: true, get: o => direction(o.row.service) }); }
    return c;
  };

  // Affectation d’un matériel : unité choisie dans la même liste
  P.durableAffecter = async function (id) {
    const r = S.get('materiel_durable', id); if (!r) return;
    const v = await UI.modal('Affecter · ' + (r.code || r.designation), UI.formHtml([
      { key: 'utilisateur', label: 'Utilisateur', value: r.utilisateur, required: true },
      { key: 'unite', label: LIB, value: r.unite || '', list: P.unitesListe() },
      { key: 'emplacement', label: 'Emplacement', value: r.emplacement },
      { key: 'date', label: 'Date', type: 'date', value: auj() }]), [{ label: 'Annuler', value: null }, { label: 'Affecter et imprimer la fiche', value: 'form', primary: true }]);
    if (!v) return;
    await S.update('materiel_durable', id, { utilisateur: v.utilisateur, unite: v.unite, emplacement: v.emplacement, date_affectation: v.date || auj(), etat: r.etat === 'En stock' ? 'Bon' : r.etat });
    P.durableFiche(id);
  };

  // Une unité nouvelle écrite dans les achats rejoint la liste commune
  const TABLES = { achats_besoins: 1, materiel_durable: 1 };
  const ajouterUnite = async v => {
    v = String(v || '').trim(); if (!v) return;
    if (P.unitesListe().some(x => U.norm(x) === U.norm(v))) return;
    try {
      if (!S.list('unites').length && G.L && G.L.DEFAULT_LISTES && G.L.DEFAULT_LISTES.unites) await S.batchInsert('listes', G.L.DEFAULT_LISTES.unites.map((x, i) => ({ liste: 'unites', valeur: x[0], nombre: null, ordre: i + 1 })));
      if (!P.unitesListe().some(x => U.norm(x) === U.norm(v))) await ins0.call(S, 'listes', { liste: 'unites', valeur: v, nombre: null, ordre: S.list('unites').length + 1 });
    } catch (e) { }
  };
  const ins0 = S.insert, upd0 = S.update, bat0 = S.batchInsert;
  S.insert = async function (t, row) {
    if (TABLES[t] && row && row.unite) row.unite = complet(row.unite);
    if (t === 'flotte' && row && row.service) row.service = complet(row.service);
    const r = await ins0.apply(this, arguments); if (TABLES[t] && row && row.unite) await ajouterUnite(row.unite); return r;
  };
  S.update = async function (t, id, patch) {
    if (TABLES[t] && patch && patch.unite) patch.unite = complet(patch.unite);
    if (t === 'flotte' && patch && patch.service) patch.service = complet(patch.service);
    const r = await upd0.apply(this, arguments); if (TABLES[t] && patch && patch.unite) await ajouterUnite(patch.unite); return r;
  };
  // Besoins créés depuis l’état global : unité de l’AD
  S.batchInsert = async function (t, rows) {
    if (t === 'achats_besoins' && Array.isArray(rows)) rows.forEach(x => { if (x && x.unite === 'Moyens généraux') x.unite = complet('AD') || x.unite; });
    return bat0.apply(this, arguments);
  };
})(window);
