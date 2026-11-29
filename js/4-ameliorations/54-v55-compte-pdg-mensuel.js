// v55 : Compte PDG (Missions) calculé mois par mois.
// - Point de départ : la dernière ligne « Solde reporté » (le montant dû arrêté avec la comptabilité).
//   Sans cette ligne, le calcul part du début de la période « en cours », sinon de la première opération datée.
// - Chaque opération compte dans le mois de sa date. La période d’un mois s’appelle « Du 01/11/2026 au 30/11/2026 ».
// - Chaque mois : reste du mois précédent + dû du mois − payé du mois = reste dû en fin de mois.
// - Règlement de chaque ligne (file d’attente) : tout ce qui a été payé depuis le point de départ règle
//   d’abord les sommes dues les plus anciennes, quel que soit leur mois. Une ligne est « réglé » si les
//   paiements couvrent cette ligne et toutes celles d’avant, « partiel » s’ils en couvrent une partie,
//   « non réglé » sinon.
// - Les opérations d’avant le point de départ gardent leur ancienne période (historique).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, f = v => U.fmtNum(v || 0);
  const DEPART = 'Solde reporté', RETOUR = 'Retour en caisse', OM = 'Ordre de mission', AVANCE = 'Avance par caisse';
  const LATE = new Set(['EN RETARD', 'EXPIRÉ', 'RENOUVELER']);
  const nomMois = m => { const y = U.ymd(m); return P.nomPeriode(U.iso(U.make(y.y, y.m, 1)), U.iso(U.make(y.y, y.m + 1, 0))); };

  P.pdgMensuel = function (C) {
    const F = C.pdg; if (!F || !F.rows) return null;
    const T = C.today;
    const E = F.rows;
    const datee = o => U.dn(o.row.date);
    const ordre = (a, b) => (datee(a) - datee(b)) || (a.id - b.id);
    const departs = E.filter(o => o.row.type === DEPART && datee(o) !== null && U.num(o.row.montant) !== null).sort(ordre);
    const dep = departs[departs.length - 1] || null;
    // Sans « Solde reporté » : départ au début de la période « en cours » (les périodes soldées ou reportées restent de l’historique)
    const enCours = (F.periodes || []).find(x => x.statut === 'en cours');
    const debutEnCours = enCours ? E.filter(o => o.row.periode === enCours.nom && datee(o) !== null).reduce((m, o) => Math.min(m, datee(o)), Infinity) : Infinity;
    const d0 = dep ? datee(dep) : (debutEnCours !== Infinity ? debutEnCours : E.filter(o => datee(o) !== null).reduce((m, o) => Math.min(m, datee(o)), Infinity));
    if (d0 === Infinity) return null;
    const ouverture = dep ? Math.abs(U.num(dep.row.montant)) : 0;
    const L2 = E.filter(o => o !== dep && datee(o) !== null && datee(o) >= d0).sort(ordre);
    const m1 = U.make(C.year, C.month, 1);
    const moisDe = o => { const y = U.ymd(datee(o)); return U.make(y.y, y.m, 1); };
    // Tableau des mois
    const debut = U.make(U.ymd(d0).y, U.ymd(d0).m, 1);
    const fin = L2.reduce((m, o) => Math.max(m, moisDe(o)), m1);
    const mois = [];
    let reste = ouverture;
    for (let m = debut; m <= fin; m = U.edate(m, 1)) {
      const rs = L2.filter(o => moisDe(o) === m);
      const du = U.sum(rs, o => o.du), paye = U.sum(rs, o => o.paye);
      const missions = U.sum(rs.filter(o => o.row.type === OM), o => o.du);
      const x = { mois: m, nom: nomMois(m), report: reste, du, missions, autres: du - missions, paye, fin: reste + du - paye, nb: rs.length + (dep && m === debut ? 1 : 0) };
      reste = x.fin; mois.push(x);
    }
    // Période, solde courant et règlement (file d’attente)
    const totalPaye = U.sum(L2, o => o.paye);
    let cumDu = 0, run = ouverture;
    const regle = (o, du) => { cumDu += du; return totalPaye >= cumDu - 1e-6 ? 'réglé' : (totalPaye > cumDu - du ? 'partiel' : 'non réglé'); };
    if (dep) { dep.per = nomMois(debut); dep.du = ouverture; dep.paye = null; dep.solde = ouverture; dep.reglement = regle(dep, ouverture); }
    for (const o of L2) {
      o.per = nomMois(moisDe(o));
      const m = U.num(o.row.montant);
      if (o.du !== null || o.paye !== null) { run += (o.du || 0) - (o.paye || 0); o.solde = run; } else o.solde = null;
      if (o.row.type === OM && m === null) o.reglement = 'à chiffrer';
      else if (o.row.type === RETOUR && m !== null) o.reglement = 'retour en caisse';
      else if (o.paye !== null) o.reglement = 'paiement';
      else if (o.du !== null) o.reglement = regle(o, o.du);
      else o.reglement = '';
    }
    // Opérations saisies après le « Solde reporté » mais datées d’avant : elles ne comptent pas, on les signale
    const horsCompte = dep ? E.filter(o => o !== dep && o.id > dep.id && datee(o) !== null && datee(o) < d0 && (o.du !== null || o.paye !== null)) : [];
    horsCompte.forEach(o => { o.reglement = 'avant le point de départ'; });
    const dus = (dep ? [dep] : []).concat(L2.filter(o => o.du !== null));
    const nonR = dus.filter(o => o.reglement === 'non réglé' || o.reglement === 'partiel');
    const cur = mois.find(x => x.mois === m1) || mois[mois.length - 1];
    Object.assign(F, {
      mensuel: true, mois, cur: nomMois(m1), depuis: d0, ouverture, horsCompte,
      premiere: d0, depart: ouverture,
      du: ouverture + U.sum(L2, o => o.du), paye: totalPaye,
      avances: U.sum(L2.filter(o => o.row.type === AVANCE), o => o.paye),
      retours: -U.sum(L2.filter(o => o.row.type === RETOUR), o => o.paye),
      reglements: U.sum(L2.filter(o => o.paye > 0 && o.row.type !== AVANCE), o => o.paye),
      dernierPaiement: L2.filter(o => o.paye > 0).reduce((m, o) => Math.max(m, datee(o)), 0) || null,
      aChiffrer: L2.filter(o => o.row.type === OM && U.num(o.row.montant) === null).length,
      omPeriode: L2.filter(o => o.row.type === OM).length,
      nonRegles: nonR.length, omNonRegles: nonR.filter(o => o.row.type === OM).length,
      moisCourant: cur
    });
    F.soldeSigne = (L.formuleOu || ((i, v, r) => r))('pdg_solde', { du: F.du, paye: F.paye }, F.du - F.paye);
    F.solde = Math.abs(F.soldeSigne);
    F.nouveaux = F.du - F.depart;
    F.plusAncienne = nonR.length ? nonR.reduce((m, o) => Math.min(m, datee(o)), Infinity) : null;
    F.attente = F.plusAncienne === null ? null : T - F.plusAncienne;
    F.relance = F.plusAncienne === null ? null : F.plusAncienne + S.paramNum('relance_pdg', 30);
    // Totaux par type « depuis le point de départ » et périodes de l’historique, recalculés avec les mois
    const actuel = (dep ? [dep] : []).concat(L2);
    F.parType = (F.parType || []).map(t => Object.assign({}, t, { periode: U.sum(actuel.filter(o => o.row.type === t.type), o => o.row.montant) }));
    F.tablePeriodes = (F.tablePeriodes || []).map(x => { const rs = E.filter(o => o.per === x.row.nom); const du = U.sum(rs, o => o.du), py = U.sum(rs, o => o.paye); return Object.assign({}, x, { du, paye: py, solde: du - py, nb: rs.length }); });
    // 12 derniers mois et mois par mois : à partir du mois de départ, mêmes chiffres que le tableau des mois du compte
    F.douze = (F.douze || []).map(x => { const k = mois.find(y => y.mois === x.mois); return k ? Object.assign({}, x, { du: k.du, paye: k.paye }) : x; });
    F.douzeDetail = (F.douzeDetail || []).map(x => { const k = mois.find(y => y.mois === x.mois); return k ? Object.assign({}, x, { missions: k.missions, autres: k.autres, paye: k.paye, net: k.du - k.paye, report: k.report, fin: k.fin }) : x; });
    if (cur && cur.mois === m1) { F.montantMissionsMois = cur.missions; F.missionsMois = L2.filter(o => o.row.type === OM && moisDe(o) === m1).length; }
    return F;
  };

  // Le calcul mensuel remplace celui par période, et le rappel de relance suit le nouveau solde
  const compute0 = L.compute;
  L.compute = function () {
    const C = compute0.apply(this, arguments);
    if (!C || !C.pdg || !P.pdgMensuel(C)) return C;
    const F = C.pdg, T = C.today, jUrg = C.P.jUrg;
    const i = C.events.findIndex(e => e.ord === 212 && e.page === 'pdg');
    if (i >= 0) C.events.splice(i, 1);
    if (F.soldeSigne > 0 && F.relance !== null) {
      const e = { date: F.relance, quoi: 'Compte PDG (Missions) : ' + U.fmtNum(F.soldeSigne) + ' FCFA dus au PDG (' + F.nonRegles + ' ligne(s) non réglée(s)) : relancer', montant: F.soldeSigne, statut: F.relance < T ? 'EN RETARD' : 'à faire', sujet: 'Frais du PDG', page: 'pdg', table: null, rowId: null, ord: 212, bloc: null, seq: 99999 };
      e.jours = e.date - T;
      e.urgent = e.statut === 'EN RETARD' || e.jours <= jUrg;
      e.groupe = e.jours < 0 ? 'retard' : (e.jours === 0 ? 'aujourdhui' : (e.jours <= jUrg ? 'semaine' : 'plustard'));
      C.events.push(e);
    }
    C.events.sort((a, b) => (b.priorite ? 1 : 0) - (a.priorite ? 1 : 0) || a.date - b.date || a.ord - b.ord || (a.seq || 0) - (b.seq || 0));
    const urg = C.events.filter(e => e.urgent);
    C.nbUrgences = urg.length;
    C.nbPriorites = C.events.filter(e => e.priorite).length;
    const subj = {}; for (const e of urg) subj[e.sujet] = (subj[e.sujet] || 0) + 1;
    C.parSujet = subj;
    if (C.parGroupe) C.parGroupe = C.parGroupe.map((g, k) => [g[0], urg.filter(e => e.bloc === k + 1).length]);
    return C;
  };

  // Journal : la période (le mois) et le reste dû se calculent
  const cp0 = CFG.pdg;
  CFG.pdg = function (C) {
    const c = cp0.apply(this, arguments);
    if (!C.pdg || !C.pdg.mensuel) return c;
    for (const col of c.columns) {
      if (col.key === 'periode') Object.assign(col, { label: 'Période (mois)', calc: true, options: undefined, width: 190, get: o => o.per || o.row.periode || '' });
      // Un reste dû est un solde à une date : on ne l’additionne pas dans la ligne des totaux
      if (col.key === 'solde') Object.assign(col, { label: 'Reste dû après l’opération', title: 'Montant dû au PDG juste après cette opération (depuis le point de départ)',
        // Total cohérent : le reste dû après la dernière opération affichée (sans filtre = montant total dû au PDG)
        total: rows => { const r = rows.filter(o => o.solde !== null && o.solde !== undefined && U.dn(o.row.date) !== null && U.dn(o.row.date) >= C.pdg.depuis).sort((a, b) => (U.dn(b.row.date) - U.dn(a.row.date)) || (b.id - a.id))[0]; return r ? { v: r.solde, title: 'Reste dû au PDG après la dernière opération affichée (' + U.fmtDate(r.row.date) + ')' } : null; } });
    }
    c.newRow = () => ({ date: U.iso(U.todayReal()), periode: C.pdg.cur });
    // Journal du plus récent au plus ancien, par date puis par ordre de saisie
    c.rows = () => C.pdg.rows.slice().sort((a, b) => ((U.dn(b.row.date) || 0) - (U.dn(a.row.date) || 0)) || (b.id - a.id));
    return c;
  };

  // Saisie rapide : la période se met seule (mois de la date)
  const sp0 = P.saisiePdg;
  P.saisiePdg = async function () {
    const C = App.C;
    if (!C.pdg || !C.pdg.mensuel) return sp0.apply(this, arguments);
    const m0 = UI.modal;
    UI.modal = function (titre, html, btns, opts) {
      if (String(titre).startsWith('Saisie rapide')) {
        UI.modal = m0;
        const on0 = opts && opts.onOpen;
        opts = Object.assign({}, opts || {}, { onOpen: ov => {
          if (on0) on0(ov);
          const sel = ov.querySelector('[name=periode]'), date = ov.querySelector('[name=date]');
          const np = ov.querySelector('.np'); if (np) np.remove();
          if (!sel) return;
          const maj = () => { const d = U.dn(date && date.value); const n = d === null ? C.pdg.cur : nomMois(U.make(U.ymd(d).y, U.ymd(d).m, 1)); sel.innerHTML = `<option selected>${esc(n)}</option>`; };
          const fld = sel.closest('.fld, label'); if (fld) { const sp = fld.querySelector('span'); if (sp) sp.textContent = 'Période (mois de la date, automatique)'; }
          sel.disabled = false; sel.style.pointerEvents = 'none'; sel.tabIndex = -1;
          const avert = document.createElement('small'); avert.className = 't-orange'; avert.style.display = 'none';
          avert.textContent = 'Date avant le point de départ du compte (' + U.fmtDate(U.iso(C.pdg.depuis)) + ') : cette opération ne comptera pas dans le montant dû.';
          if (date && date.parentElement) date.parentElement.appendChild(avert);
          const verif = () => { const d = U.dn(date && date.value); avert.style.display = d !== null && d < C.pdg.depuis ? '' : 'none'; };
          if (date) { date.addEventListener('change', () => { maj(); verif(); }); date.addEventListener('input', () => { maj(); verif(); }); }
          maj();
        } });
      }
      return m0.call(this, titre, html, btns, opts);
    };
    try { return await sp0.apply(this, arguments); } finally { UI.modal = m0; }
  };

  // Plus besoin de créer les périodes à la main : le bouton « Nouvelle période » disparaît du haut de la page
  const head0 = P.head;
  P.head = function (el, title, sub, buttons) {
    const a = Array.prototype.slice.call(arguments);
    if (Array.isArray(buttons) && App.C && App.C.pdg && App.C.pdg.mensuel && /compte pdg/i.test(String(title || ''))) {
      a[3] = buttons.filter(b => b.run !== P.nouvellePeriode && !/nouvelle période/i.test(b.label || ''));
      a[2] = 'Une ligne par opération, montant toujours positif. Chaque opération compte dans le mois de sa date ; le reste dû passe d’un mois au suivant et les paiements règlent d’abord les sommes dues les plus anciennes.';
    }
    return head0.apply(this, a);
  };

  // Vue d’ensemble : tableau mois par mois en premier
  const vue0 = P.pdgVue;
  P.pdgVue = function (box, C) {
    const F = C.pdg;
    if (F && F.mensuel && F.horsCompte && F.horsCompte.length) {
      const w = P.card(box, 'À vérifier : ' + F.horsCompte.length + ' opération(s) datée(s) avant le point de départ', 'pdg-hors');
      w.innerHTML = `<p class="help t-orange">Ces opérations ont été saisies après le « Solde reporté » du ${U.fmtDate(U.iso(F.depuis))} mais portent une date plus ancienne : elles ne comptent pas dans le montant dû (le solde reporté est censé les inclure). Corrige la date, ou ajoute la somme au solde reporté.</p><ul>${F.horsCompte.map(o => `<li>${esc(U.fmtDate(o.row.date))} · ${esc(o.row.type || '')} · ${esc(o.row.libelle || '')} · ${f(o.row.montant)} FCFA</li>`).join('')}</ul>`;
    }
    if (F && F.mensuel && F.mois && F.mois.length) {
      const c = P.card(box, 'Mois par mois depuis le ' + U.fmtDate(U.iso(F.depuis)), 'pdg-mm');
      const lignes = F.mois.slice().reverse();
      c.innerHTML = `<p class="help">Reste du mois précédent + dû du mois − payé du mois = reste dû en fin de mois. Point de départ : ${F.ouverture ? 'solde reporté de <b>' + f(F.ouverture) + ' FCFA</b> au ' + U.fmtDate(U.iso(F.depuis)) : 'première opération'}.</p>
        <div class="grid-scroll"><table class="grid pdg-mm-t"><thead><tr><th>Période</th><th class="num">Reste du mois précédent</th><th class="num">Missions</th><th class="num">Autres sommes dues</th><th class="num">Payé ou avancé</th><th class="num">Reste dû en fin de mois</th></tr></thead><tbody>
        ${lignes.map(x => `<tr class="${x === F.moisCourant ? 'curm' : ''}"><td><b>${esc(x.nom)}</b></td><td class="num">${f(x.report)}</td><td class="num">${x.missions ? f(x.missions) : ''}</td><td class="num">${x.autres ? f(x.autres) : ''}</td><td class="num">${x.paye ? f(x.paye) : ''}</td><td class="num"><b class="${x.fin > 0 ? 'redtext' : ''}">${f(x.fin)}</b></td></tr>`).join('')}
        </tbody></table></div>`;
    }
    return vue0.apply(this, arguments);
  };
  // Cartes du haut : « Montant total dû au PDG » et « Dû pour le mois en cours » en premier
  const pdg0 = P.pdg;
  P.pdg = function (el, C) {
    const out = pdg0.apply(this, arguments);
    C = C || App.C; const F = C.pdg;
    if (!F || !F.mensuel) return out;
    const k = el.querySelector('.section.kpis'); if (!k) return out;
    const old = [...k.querySelectorAll('.kpi')].find(x => /montant dû au pdg|trop versé au pdg/i.test(x.textContent));
    if (old) old.remove();
    const M = F.moisCourant || { du: 0, paye: 0, report: 0, missions: 0, fin: F.soldeSigne, nom: F.cur };
    const nomM = U.fmtMonth ? U.fmtMonth(M.mois || U.make(C.year, C.month, 1)) : M.nom;
    const html = UI.kpi({ label: F.soldeSigne >= 0 ? 'Montant total dû au PDG' : 'Trop versé au PDG (total)', value: f(F.solde), sub: 'FCFA au ' + U.fmtDate(U.iso(C.today)) + '<br>depuis le ' + U.fmtDate(U.iso(F.depuis)) + ', tous mois confondus', tone: F.soldeSigne > 0 && F.relance !== null && F.relance <= C.today ? 'red' : (F.soldeSigne < 0 ? 'orange' : '') })
      + UI.kpi({ label: 'Dû pour ' + nomM, value: f(M.du), sub: 'FCFA · ' + esc(M.nom) + (M.missions ? '<br>missions ' + f(M.missions) : '') + (M.paye ? ' · payé ce mois ' + f(M.paye) : '') });
    k.insertAdjacentHTML('afterbegin', html);
    const [kt, km] = k.querySelectorAll('.kpi');
    const filtrer = (titre, pred) => { P.pdgTab = 'journal'; if (P.gridFiltre) P.gridFiltre.pdg = { titre, pred }; App.render(); };
    if (kt) { kt.classList.add('link'); kt.title = 'Voir les lignes non réglées'; kt.onclick = () => filtrer('Lignes non réglées ou en partie', o => o.reglement === 'non réglé' || o.reglement === 'partiel'); }
    if (km) { km.classList.add('link'); km.title = 'Voir les opérations du mois'; km.onclick = () => filtrer('Opérations ' + M.nom, o => o.per === F.cur); }
    return out;
  };
})(window);
