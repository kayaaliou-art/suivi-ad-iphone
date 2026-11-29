// v51 : une tâche placée à la main dans « Reporter ou abandonner » (matrice d’Eisenhower, page Urgences)
// sort automatiquement des priorités : elle perd la priorité absolue (manuelle ou automatique),
// quitte le groupe « Priorité absolue » et n’est plus comptée dans les priorités de l’accueil.
// Remettre la tâche dans sa case automatique (colonne « Case » vide) lui rend sa priorité.
(function (G) {
  const P = G.Pages, L = G.L;
  const LATE = new Set(['EN RETARD', 'EXPIRÉ', 'RENOUVELER']); // même liste que 1-socle/04-calculs.js
  const CASE_HORS_PRIORITE = 'q4'; // case « Reporter ou abandonner » de 40-v41-eisenhower.js
  const cleEv = e => [e.table || '', e.rowId || '', e.quoi || ''].join('|'); // même clé que 40-v41

  const compute0 = L.compute;
  L.compute = function () {
    const C = compute0.apply(this, arguments);
    if (!C || !C.events || !P.eisChoix) return C;
    const choix = P.eisChoix();
    let change = false;
    for (const e of C.events) {
      if (choix[cleEv(e)] !== CASE_HORS_PRIORITE) continue;
      e.horsPriorite = true;
      if (!e.priorite) continue;
      e.priorite = false; e.prioAuto = false; change = true;
      e.urgent = (e.ord === 212 || e.ord === 213 ? e.statut === 'EN RETARD' : LATE.has(e.statut)) || e.jours <= C.P.jUrg;
      e.groupe = e.jours < 0 ? 'retard' : (e.jours === 0 ? 'aujourdhui' : (e.jours <= C.P.jUrg ? 'semaine' : 'plustard'));
    }
    if (!change) return C;
    C.events.sort((a, b) => (b.priorite ? 1 : 0) - (a.priorite ? 1 : 0) || a.date - b.date || a.ord - b.ord || (a.seq || 0) - (b.seq || 0));
    const urg = C.events.filter(e => e.urgent);
    C.nbUrgences = urg.length;
    C.nbPriorites = C.events.filter(e => e.priorite).length;
    const subj = {}; for (const e of urg) subj[e.sujet] = (subj[e.sujet] || 0) + 1;
    C.parSujet = subj;
    const nb = b => urg.filter(e => e.bloc === b).length;
    if (C.parGroupe) C.parGroupe = C.parGroupe.map((g, i) => [g[0], nb(i + 1)]);
    return C;
  };
})(window);
