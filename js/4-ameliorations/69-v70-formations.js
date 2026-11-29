// Formations (11/11 16h24) : en plus des études (permis, autorisation, EIES, évaluation), DC forme aussi
// (exemple : BC de TRADEX pour former ses AC). Chaque formation a sa propre ligne, hors du point du jeudi et des
// 4 études : client, BC, montant, partie théorique et partie pratique (nombre de jours et dates), participants, lieu,
// formateur, étapes avec échéances (délais), pièces jointes par étape, facture et paiement.
// Les étapes en retard et les dates qui approchent remontent dans Urgences, le Kanban et les tâches du jour.
// Réglages : groupe « Formations » ; étapes : liste « etapes_formation » (Paramètres > Listes de choix).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  const esc = U.esc;
  const fd = v => (v === null || v === undefined || v === '' ? '—' : U.fmtDate(typeof v === 'number' ? U.iso(v) : v));
  const mt = v => U.fmtNum(U.n0(v)) + ' FCFA';
  const add = p => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(Object.assign({ type: 'text', groupe: 'Formations' }, p)); };
  add({ cle: 'formation_client_defaut', libelle: 'Formations : client proposé pour une nouvelle formation', def: 'TRADEX' });
  add({ cle: 'formation_jours_ouvres', libelle: 'Formations : compter les jours de formation du lundi au vendredi (oui) ou tous les jours (non)', def: 'oui' });
  add({ cle: 'formation_alerte_jours', libelle: 'Formations : prévenir combien de jours avant une échéance ou le début d’une partie', def: '7' });
  add({ cle: 'formation_relance_paiement', libelle: 'Formations : jours après la facture pour relancer le paiement', def: '30' });
  add({ cle: 'formation_horizon', libelle: 'Formations : carte « Débutent sous N jours » (nombre de jours)', def: '30' });
  add({ cle: 'formation_delais_auto', libelle: 'Formations : proposer des échéances automatiques quand une étape n’en a pas (oui / non)', def: 'oui' });
  const prm = (k, d) => { const v = S.param(k, d); return U.isBlank(v) ? d : v; };
  const oui = k => /^o/i.test(String(prm(k, 'oui')));
  const nb = (k, d) => { const n = parseInt(prm(k, String(d)), 10); return isFinite(n) ? n : d; };

  const ETAPES0 = ['BC reçu', 'Programme et convention validés', 'Formateurs et supports prêts', 'Dates fixées et participants convoqués', 'Partie théorique réalisée', 'Partie pratique réalisée', 'Feuilles de présence et évaluations', 'Attestations remises', 'Rapport de formation envoyé', 'Facturé', 'Payé'];
  if (L.LISTES) { L.LISTES.etapes_formation = 'Étapes des formations (dans l’ordre)'; L.LISTES.statuts_formation = 'Statuts des formations'; }
  if (L.DEFAULT_LISTES) { if (!L.DEFAULT_LISTES.etapes_formation) L.DEFAULT_LISTES.etapes_formation = ETAPES0.map(x => [x]); if (!L.DEFAULT_LISTES.statuts_formation) L.DEFAULT_LISTES.statuts_formation = [['En cours'], ['En veille'], ['Terminée'], ['Annulée']]; }
  const ed0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    const r = ed0 ? await ed0.apply(this, arguments) : undefined;
    try {
      if (!S.list('etapes_formation').length) await S.batchInsert('listes', ETAPES0.map((x, i) => ({ liste: 'etapes_formation', valeur: x, nombre: null, ordre: i + 1 })));
      if (!S.list('statuts_formation').length) await S.batchInsert('listes', ['En cours', 'En veille', 'Terminée', 'Annulée'].map((x, i) => ({ liste: 'statuts_formation', valeur: x, nombre: null, ordre: i + 1 })));
    } catch (e) { console.warn('formations', e); }
    return r;
  };
  const etapes = () => { const l = S.listValues('etapes_formation'); return l.length ? l : ETAPES0; };

  // ---------- Jours de formation : nombre de jours <-> dates ----------
  const ouvre = d => !oui('formation_jours_ouvres') || U.weekdayMon(d) <= 5;
  const finDepuis = (debut, jours) => { let d = U.dn(debut), n = Math.round(U.n0(jours)); if (d === null || n < 1) return null; while (!ouvre(d)) d++; let c = 1; while (c < n) { d++; if (ouvre(d)) c++; } return d; };
  const joursEntre = (debut, fin) => { const a = U.dn(debut), b = U.dn(fin); if (a === null || b === null || b < a) return null; let c = 0; for (let d = a; d <= b; d++) if (ouvre(d)) c++; return c; };
  P.formationJours = { finDepuis, joursEntre };
  // Un champ changé complète l’autre : jours + début donnent la fin, début + fin donnent les jours
  const completerParties = (avant, patch) => {
    const r = Object.assign({}, avant, patch), out = {};
    for (const k of ['theorie', 'pratique']) {
      const J = k + '_jours', D = k + '_debut', F = k + '_fin';
      const chJ = J in patch, chD = D in patch, chF = F in patch;
      if (U.isBlank(r[D])) continue;
      if ((chJ || chD) && !U.isBlank(r[J]) && U.n0(r[J]) > 0 && !(chF && !chJ)) { const f = finDepuis(r[D], r[J]); if (f !== null && U.iso(f) !== r[F]) out[F] = U.iso(f); }
      else if ((chF || chD) && !U.isBlank(r[F])) { const j = joursEntre(r[D], r[F]); if (j !== null && j !== U.n0(r[J])) out[J] = j; }
    }
    return out;
  };
  const upd0 = S.update;
  S.update = async function (t, id, patch) {
    if (t === 'formations' && patch && /(_jours|_debut|_fin)$/.test(Object.keys(patch).join(' ').replace(/ /g, '|'))) {
      const extra = completerParties(S.get('formations', id) || {}, patch);
      if (Object.keys(extra).length) patch = Object.assign({}, patch, extra);
      return upd0.call(this, t, id, patch);
    }
    return upd0.apply(this, arguments);
  };
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    if (t === 'formations' && row) row = Object.assign({}, row, completerParties({}, row));
    return ins0.call(this, t, row);
  };

  // ---------- Calculs d’une formation ----------
  const lire = r => { try { const j = JSON.parse(r.etapes_json || '{}'); return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; } };
  const finFormation = r => U.dn(r.pratique_fin) ?? U.dn(r.theorie_fin) ?? U.dn(r.pratique_debut) ?? U.dn(r.theorie_debut);
  const debutFormation = r => { const l = [U.dn(r.theorie_debut), U.dn(r.pratique_debut)].filter(x => x !== null); return l.length ? Math.min(...l) : null; };
  // Échéance proposée quand l’étape n’en a pas (réglage formation_delais_auto)
  const echAuto = (nom, r) => {
    const n = U.norm(nom), bc = U.dn(r.bc_date), deb = debutFormation(r), fin = finFormation(r), fac = U.dn(r.date_facture);
    const p = (b, d) => (b === null || b === undefined ? null : b + d);
    if (/bc/.test(n) && /recu/.test(n)) return null;
    if (/programme|convention/.test(n)) return p(bc, 7) ?? p(deb, -14);
    if (/formateur|support/.test(n)) return p(deb, -3);
    if (/date|convoq|participant/.test(n)) return p(deb, -7);
    if (/theori/.test(n)) return U.dn(r.theorie_fin) ?? U.dn(r.theorie_debut);
    if (/pratiq/.test(n)) return U.dn(r.pratique_fin) ?? U.dn(r.pratique_debut);
    if (/session|realis/.test(n)) return fin;
    if (/presence|evaluation/.test(n)) return p(fin, 3);
    if (/attestation/.test(n)) return p(fin, 14);
    if (/rapport/.test(n)) return p(fin, 14);
    if (/factur/.test(n)) return p(fin, 21);
    if (/pay|paiement|encaiss/.test(n)) return p(fac, nb('formation_relance_paiement', 30)) ?? p(fin, 21 + nb('formation_relance_paiement', 30));
    return null;
  };
  // Étapes faites d’office : BC reçu (date ou N° de BC), facturé (date de facture), payé (date de paiement)
  const faitAuto = (nom, r) => {
    const n = U.norm(nom);
    if (/bc/.test(n) && /recu/.test(n)) return r.bc_date || (!U.isBlank(r.bc_numero) ? 'oui' : null);
    if (/factur/.test(n)) return r.date_facture || (/factur/i.test(r.facture || '') && !/non/i.test(r.facture || '') ? 'oui' : null);
    if (/pay|paiement|encaiss/.test(n)) return r.date_paiement || (/^o|pay/i.test(r.paye || '') ? 'oui' : null);
    return null;
  };
  P.formationCalc = function (r, T) {
    T = T ?? (App.C ? App.C.today : U.todayReal());
    const E = lire(r), auto = oui('formation_delais_auto');
    const st = etapes().map((nom, i) => {
      const e = E[nom] || {};
      const fait = e.fait || faitAuto(nom, r) || null;
      const ech0 = U.dn(e.echeance);
      const ech = ech0 ?? (auto ? echAuto(nom, r) : null);
      const fdn = U.dn(fait);
      return { i, nom, fait, faitLe: fdn, ech, echAuto: ech0 === null && ech !== null, note: e.note || '', retard: !fait && ech !== null && ech < T ? T - ech : 0, ecart: fait && fdn !== null && ech !== null ? fdn - ech : null };
    });
    const faites = st.filter(x => x.fait).length;
    const ouv = st.filter(x => !x.fait);
    const cur = ouv[0] || null;
    const proch = ouv.filter(x => x.ech !== null).sort((a, b) => a.ech - b.ech)[0] || null;
    const s0 = String(r.statut || '');
    let statut = /annul/i.test(s0) ? 'Annulée' : /veille/i.test(s0) ? 'En veille' : /termin/i.test(s0) || (st.length && !ouv.length) ? 'Terminée' : st.some(x => x.retard) ? 'En retard' : 'En cours';
    const fini = ['Annulée', 'Terminée'].includes(statut);
    const veille = statut === 'En veille';
    const deb = debutFormation(r), fin = finFormation(r);
    const phase = deb === null ? 'Dates à fixer' : T < deb ? 'Avant la formation' : fin !== null && T <= fin ? 'Formation en cours' : 'Après la formation';
    const nbP = !U.isBlank(r.participants_nb) ? U.n0(r.participants_nb) : String(r.participants || '').split(/\n|;/).map(x => x.trim()).filter(Boolean).length;
    const facture = !!faitAuto('factur', r) || st.some(x => /factur/i.test(x.nom) && x.fait);
    const paye = !!faitAuto('payé', r) || st.some(x => /pay|paiement/i.test(x.nom) && x.fait);
    return { st, faites, total: st.length, pct: st.length ? faites / st.length : 0, cur, proch, statut, fini, veille, retard: st.filter(x => x.retard), deb, fin, phase, nbP, facture, paye,
      joursTotal: U.n0(r.theorie_jours) + U.n0(r.pratique_jours), resteDu: paye ? 0 : U.n0(r.montant) };
  };
  P.formationsCalc = function (C) {
    const T = C && C.today !== undefined ? C.today : U.todayReal();
    return S.all('formations').filter(r => !U.isBlank(r.intitule) || !U.isBlank(r.client) || !U.isBlank(r.bc_numero)).map(r => Object.assign({ row: r, id: r.id }, P.formationCalc(r, T)));
  };

  // ---------- Urgences, Kanban, tâches du jour ----------
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T) {
    const r0 = ex0 ? ex0.apply(this, arguments) : undefined;
    try {
      const avant = nb('formation_alerte_jours', 7);
      for (const f of P.formationsCalc(C)) {
        if (f.fini || f.veille) continue;
        const nom = f.row.intitule || 'Formation';
        for (const x of f.st) {
          if (x.fait || x.ech === null) continue;
          if (x.retard || x.ech - T <= avant) ev({ date: x.ech, quoi: 'Formation ' + nom + ' : ' + x.nom + (f.row.client ? ' (' + f.row.client + ')' : ''), sujet: 'Formations', statut: x.retard ? 'EN RETARD' : 'à suivre', page: 'formations', table: 'formations', rowId: f.id, ord: 351, formation: true, etape: x.nom });
        }
        for (const [k, lab] of [['theorie', 'partie théorique'], ['pratique', 'partie pratique']]) {
          const d = U.dn(f.row[k + '_debut']); if (d === null || d < T || d - T > avant) continue;
          ev({ date: d, quoi: 'Formation ' + nom + ' : début de la ' + lab + (f.row[k + '_jours'] ? ' (' + f.row[k + '_jours'] + ' j)' : '') + (f.row.lieu ? ' à ' + f.row.lieu : ''), sujet: 'Formations', statut: 'à suivre', page: 'formations', table: 'formations', rowId: f.id, ord: 352 });
        }
      }
    } catch (e) { console.warn('formations', e); }
    return r0;
  };
  const dl0 = P.doneLabel; P.doneLabel = function (e) { if (e && e.formation) return 'Étape faite'; return dl0 ? dl0.apply(this, arguments) : null; };
  const dr0 = P.doneRun; P.doneRun = async function (e) {
    if (e && e.formation) { await P.formationEtapeFaite(e.rowId, e.etape); return; }
    return dr0 ? dr0.apply(this, arguments) : undefined;
  };
  P.formationEtapeFaite = async function (id, nom, date) {
    const r = S.get('formations', id); if (!r) return;
    const E = lire(r); E[nom] = Object.assign({}, E[nom] || {}, { fait: date || U.iso(U.todayReal()) });
    const patch = { etapes_json: JSON.stringify(E) };
    const n = U.norm(nom);
    if (/factur/.test(n) && U.isBlank(r.date_facture)) patch.date_facture = E[nom].fait;
    if (/pay|paiement/.test(n) && U.isBlank(r.date_paiement)) patch.date_paiement = E[nom].fait;
    if (/bc/.test(n) && /recu/.test(n) && U.isBlank(r.bc_date)) patch.bc_date = E[nom].fait;
    await S.update('formations', id, patch);
    UI.toast('« ' + nom + ' » notée faite', 'ok');
  };

  // ---------- Tableau ----------
  const pc = v => Math.round((v || 0) * 100) + ' %';
  const ton = o => (o.statut === 'En retard' ? 'red' : o.statut === 'Terminée' ? 'green' : o.statut === 'Annulée' || o.statut === 'En veille' ? 'grey' : '');
  CFG.formations = C => {
    const F = P.formationsCalc(C);
    return {
      id: 'formations', table: 'formations', title: 'Formations',
      rows: () => P.formationsCalc(App.C).filter(o => P.formVoirFinis || !o.fini),
      statusKey: o => o.statut, statusLabel: 'Tous les statuts',
      rowClass: o => (o.veille ? 'row-veille' : o.fini ? 'row-fini' : ''),
      newRow: () => ({ client: prm('formation_client_defaut', 'TRADEX'), statut: 'En cours', ordre: S.all('formations').length + 1 }),
      printTitle: 'Formations',
      help: 'Une ligne par formation. Pour chaque partie, mets le nombre de jours et la date de début : la date de fin se calcule (ou mets les deux dates : le nombre de jours se calcule). Le bouton « Étapes » note les échéances, ce qui est fait et les pièces jointes.',
      columns: [
        { key: 'intitule', label: 'Formation', width: 210, cellCls: 'strong' },
        { key: 'client', label: 'Client', width: 110 },
        { key: 'etat', label: 'Statut', calc: true, status: true, width: 100, get: o => o.statut, tone: o => ton(o) },
        { key: 'etape', label: 'Étape en cours', calc: true, width: 190, get: o => (o.cur ? o.cur.nom : 'Toutes faites') + ' · ' + o.faites + '/' + o.total, tone: o => (o.cur && o.cur.retard ? 'red' : '') },
        { key: 'avancement', label: 'Avancement', calc: true, width: 90, get: o => pc(o.pct) },
        { key: 'proch', label: 'Prochaine échéance', calc: true, width: 150, get: o => (o.proch ? fd(o.proch.ech) + ' · ' + o.proch.nom : '—'), tone: o => (o.proch && o.proch.retard ? 'red' : o.proch && o.proch.ech - App.C.today <= nb('formation_alerte_jours', 7) ? 'orange' : '') },
        { key: 'bc_numero', label: 'N° BC', width: 110 },
        { key: 'bc_date', label: 'BC reçu le', type: 'date' },
        { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
        { key: 'theorie_jours', label: 'Théorie : jours', type: 'int', width: 80 },
        { key: 'theorie_debut', label: 'Théorie : début', type: 'date' },
        { key: 'theorie_fin', label: 'Théorie : fin', type: 'date' },
        { key: 'pratique_jours', label: 'Pratique : jours', type: 'int', width: 80 },
        { key: 'pratique_debut', label: 'Pratique : début', type: 'date' },
        { key: 'pratique_fin', label: 'Pratique : fin', type: 'date' },
        { key: 'lieu', label: 'Lieu', width: 120 },
        { key: 'formateur', label: 'Formateur(s)', width: 140 },
        { key: 'participants_nb', label: 'Participants', type: 'int', width: 80 },
        { key: 'participants', label: 'Liste des participants', type: 'longtext', width: 180 },
        { key: 'date_facture', label: 'Facturé le', type: 'date' },
        { key: 'date_paiement', label: 'Payé le', type: 'date' },
        { key: 'statut', label: 'Statut choisi', list: 'statuts_formation', width: 100 },
        { key: 'note', label: 'Note', type: 'longtext', width: 180 }
      ],
      actions: [
        { label: 'Étapes', icon: 'list-checks', text: 'Étapes', title: 'Étapes, échéances, ce qui est fait et pièces jointes', run: o => P.formationEtapes(o.id) },
        { label: 'Fiche', icon: 'printer', title: 'Fiche A4 de la formation', run: o => P.formationFiche(o.id) }
      ],
      _F: F
    };
  };

  // ---------- Étapes : échéances, fait le, pièces jointes ----------
  P.formationEtapes = async function (id) {
    const r = S.get('formations', id); if (!r) return;
    const f = P.formationCalc(r);
    const html = `<p class="help">Mets l’échéance de chaque étape (délai) et la date où elle est faite. Une échéance en gris est proposée d’après les dates de la formation : tu peux la remplacer. Les étapes en retard remontent dans Urgences.</p>
      <div class="fm-dates"><span>Théorie : <b>${esc(String(r.theorie_jours || '—'))} j</b> du ${fd(r.theorie_debut)} au ${fd(r.theorie_fin)}</span><span>Pratique : <b>${esc(String(r.pratique_jours || '—'))} j</b> du ${fd(r.pratique_debut)} au ${fd(r.pratique_fin)}</span><span>Montant : <b>${mt(r.montant)}</b></span></div>
      <table class="mini-t fm-et"><thead><tr><th>Étape</th><th>Échéance</th><th>Fait le</th><th>Note</th><th></th></tr></thead><tbody>
      ${f.st.map(x => `<tr class="${x.fait ? 'ok' : x.retard ? 'retard' : ''}"><td><b>${esc(x.nom)}</b>${x.retard ? `<div class="fm-r">en retard de ${x.retard} j</div>` : ''}</td>
        <td><input type="date" data-ech="${x.i}" value="${x.echAuto ? '' : esc(x.ech !== null ? U.iso(x.ech) : '')}" ${x.echAuto ? `placeholder="${fd(x.ech)}" title="Proposée : ${fd(x.ech)}"` : ''}>${x.echAuto ? `<div class="fm-auto">proposée : ${fd(x.ech)}</div>` : ''}</td>
        <td><input type="date" data-fait="${x.i}" value="${esc(U.dn(x.fait) !== null ? U.iso(U.dn(x.fait)) : '')}">${x.fait && U.dn(x.fait) === null ? '<div class="fm-auto">fait</div>' : ''}</td>
        <td><input type="text" data-note="${x.i}" value="${esc(x.note)}"></td>
        <td><button type="button" class="mini" data-pjf="${x.i}" title="Pièces jointes de cette étape">${UI.lu('paperclip')}</button></td></tr>`).join('')}
      </tbody></table>`;
    let lu = null;
    const v = await UI.modal('Étapes · ' + (r.intitule || 'Formation'), html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => {
      const lire2 = () => { lu = f.st.map(x => ({ nom: x.nom, ech: (ov.querySelector(`[data-ech="${x.i}"]`) || {}).value || '', fait: (ov.querySelector(`[data-fait="${x.i}"]`) || {}).value || '', note: (ov.querySelector(`[data-note="${x.i}"]`) || {}).value || '' })); };
      ov.querySelectorAll('input').forEach(i => { i.addEventListener('input', lire2); i.addEventListener('change', lire2); });
      ov.querySelectorAll('[data-pjf]').forEach(b => b.onclick = () => UI.attachments('formations_etape_' + b.dataset.pjf, id, (r.intitule || 'Formation') + ' · ' + f.st[Number(b.dataset.pjf)].nom));
      lire2();
    } });
    if (v !== 'ok' || !lu) return;
    const E = lire(r), patch = {};
    for (const x of lu) {
      const e = Object.assign({}, E[x.nom] || {});
      if (x.ech) e.echeance = x.ech; else delete e.echeance;
      if (x.fait) e.fait = x.fait; else if (e.fait && U.dn(e.fait) !== null) delete e.fait;
      if (x.note) e.note = x.note; else delete e.note;
      E[x.nom] = e;
      const n = U.norm(x.nom);
      if (/factur/.test(n) && x.fait && U.isBlank(r.date_facture)) patch.date_facture = x.fait;
      if (/pay|paiement/.test(n) && x.fait && U.isBlank(r.date_paiement)) patch.date_paiement = x.fait;
      if (/bc/.test(n) && /recu/.test(n) && x.fait && U.isBlank(r.bc_date)) patch.bc_date = x.fait;
    }
    patch.etapes_json = JSON.stringify(E);
    await S.update('formations', id, patch);
    UI.toast('Étapes enregistrées', 'ok'); App.render();
  };

  // ---------- Nouvelle formation ----------
  P.formationNouvelle = async function () {
    const v = await UI.modal('Nouvelle formation', UI.formHtml([
      { key: 'intitule', label: 'Formation', required: true, value: 'Formation des AC de TRADEX' },
      { key: 'client', label: 'Client', value: prm('formation_client_defaut', 'TRADEX') },
      { key: 'bc_numero', label: 'N° du bon de commande' },
      { key: 'bc_date', label: 'BC reçu le', type: 'date' },
      { key: 'montant', label: 'Montant (FCFA)', type: 'number' },
      { key: 'theorie_jours', label: 'Partie théorique : nombre de jours', type: 'number' },
      { key: 'theorie_debut', label: 'Partie théorique : début', type: 'date' },
      { key: 'pratique_jours', label: 'Partie pratique : nombre de jours', type: 'number' },
      { key: 'pratique_debut', label: 'Partie pratique : début', type: 'date' },
      { key: 'lieu', label: 'Lieu' },
      { key: 'formateur', label: 'Formateur(s)' },
      { key: 'participants_nb', label: 'Nombre de participants', type: 'number' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Créer la formation', value: 'form', primary: true }]);
    if (!v || U.isBlank(v.intitule)) return;
    const row = { statut: 'En cours', ordre: S.all('formations').length + 1 };
    for (const [k, x] of Object.entries(v)) if (!U.isBlank(x)) row[k] = /montant|_jours|_nb/.test(k) ? U.n0(x) : x;
    await S.insert('formations', row);
    UI.toast('Formation « ' + row.intitule + ' » créée. Les dates de fin se sont calculées d’après les jours.', 'ok');
    if (App.page !== 'formations') App.go('formations'); else App.render();
  };

  // ---------- Fiche A4 ----------
  P.formationFicheHtml = function (id) {
    const r = S.get('formations', id); if (!r) return '';
    const f = P.formationCalc(r), O = P.syOutils || {};
    const carte = O.carte || ((l, v, s) => `<div class="sy-k"><small>${esc(l)}</small><b>${v}</b><span>${s || ''}</span></div>`);
    const g = Math.round(f.pct * 100);
    return `<div class="sy fs">
      <div class="fs-top"><img src="img/logo-dc.png" alt=""><div class="fs-tt"><div class="fs-t">${esc(r.intitule || 'Formation')}</div><div class="fs-st">Client : <b>${esc(r.client || '—')}</b> · BC N° ${esc(r.bc_numero || '—')} · ${esc(S.param('bc_lieu', 'Douala'))}, le ${fd(U.iso(U.todayReal()))}</div></div>
        <div class="fs-g" title="Avancement"><svg viewBox="0 0 36 36" width="58" height="58"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e6e8eb" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="#dc1d24" stroke-width="4" stroke-dasharray="${(g * 97.4 / 100).toFixed(1)} 97.4" transform="rotate(-90 18 18)" stroke-linecap="round"/><text x="18" y="21" text-anchor="middle" font-size="9" font-weight="700" fill="#2f3236">${g}%</text></svg></div></div>
      <div class="fs-bloc fs-k"><h3>Chiffres clés</h3><div class="fs-kk">${carte('Montant', mt(r.montant), r.bc_date ? 'BC du ' + fd(r.bc_date) : '')}${carte('Durée', f.joursTotal + ' j', 'théorie ' + U.n0(r.theorie_jours) + ' j · pratique ' + U.n0(r.pratique_jours) + ' j')}${carte('Participants', f.nbP || '—', esc(r.lieu || ''))}${carte('Statut', esc(f.statut), esc(f.phase))}${carte('Reste dû', mt(f.resteDu), f.paye ? 'payé' : f.facture ? 'facturé le ' + fd(r.date_facture) : 'pas encore facturé', f.resteDu ? 'red' : 'green')}</div></div>
      <div class="fs-bloc"><h3>Déroulement</h3><table class="sy-tb fm-tb"><thead><tr><th>Partie</th><th>Jours</th><th>Début</th><th>Fin</th><th>Lieu</th><th>Formateur(s)</th></tr></thead><tbody>
        <tr><td><b>Théorique</b></td><td>${esc(String(r.theorie_jours || '—'))}</td><td>${fd(r.theorie_debut)}</td><td>${fd(r.theorie_fin)}</td><td>${esc(r.lieu || '')}</td><td>${esc(r.formateur || '')}</td></tr>
        <tr><td><b>Pratique</b></td><td>${esc(String(r.pratique_jours || '—'))}</td><td>${fd(r.pratique_debut)}</td><td>${fd(r.pratique_fin)}</td><td>${esc(r.lieu || '')}</td><td>${esc(r.formateur || '')}</td></tr></tbody></table></div>
      <div class="fs-bloc"><h3>Étapes et délais</h3><table class="sy-tb fm-tb"><thead><tr><th>N°</th><th>Étape</th><th>Échéance</th><th>Fait le</th><th>Écart</th></tr></thead><tbody>
        ${f.st.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.nom)}</b>${x.note ? `<div class="muted">${esc(x.note)}</div>` : ''}</td><td>${fd(x.ech)}${x.echAuto ? ' (prévue)' : ''}</td><td>${x.fait ? (U.dn(x.fait) !== null ? fd(x.fait) : 'Fait') : '—'}</td><td class="${x.retard || (x.ecart || 0) > 0 ? 'rouge' : ''}">${x.retard ? 'retard ' + x.retard + ' j' : x.ecart !== null ? (x.ecart > 0 ? '+' : '') + x.ecart + ' j' : ''}</td></tr>`).join('')}</tbody></table></div>
      ${!U.isBlank(r.participants) ? `<div class="fs-bloc"><h3>Participants</h3><p>${String(r.participants).split(/\n|;/).map(x => x.trim()).filter(Boolean).map(esc).join(' · ')}</p></div>` : ''}
      ${!U.isBlank(r.note) ? `<div class="fs-bloc"><h3>Observations</h3><p style="white-space:pre-line">${esc(r.note)}</p></div>` : ''}
      ${O.signatures ? O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction')) : ''}
    </div>`;
  };
  P.formationFiche = function (id) {
    const r = S.get('formations', id); if (!r) return;
    UI.printDoc('Fiche formation · ' + (r.intitule || ''), P.formationFicheHtml(id), true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'fs-print');
    if (P.fitA4) setTimeout(() => P.fitA4(), 60);
  };

  // ---------- Page ----------
  P.formVoirFinis = false;
  P.formations = function (el, C) {
    const F = P.formationsCalc(C), T = C.today;
    const cfg = CFG.formations(C);
    P.head(el, 'Formations', 'Formations données par DC (exemple : formation des AC de TRADEX), suivies à part des études : BC, montant, partie théorique et partie pratique avec leurs jours et leurs dates, étapes et délais, facture et paiement.', [
      { label: '＋ Formation', primary: true, run: () => P.formationNouvelle() },
      { label: 'Exporter (Excel)', run: () => G.Exporter && G.Exporter.grid(cfg, 'Formations') }
    ]);
    const act = F.filter(o => !o.fini && !o.veille);
    const avant = nb('formation_alerte_jours', 7);
    const H = nb('formation_horizon', 30);
    const bientot = act.filter(o => (o.deb !== null && o.deb >= T && o.deb - T <= H));
    const k = P.section(el, 'kpis');
    const K = [
      ['En cours', act.length, act.filter(o => o.phase === 'Formation en cours').length + ' en formation en ce moment', act.length ? 'orange' : 'green', o => !o.fini && !o.veille],
      ['Étapes en retard', act.reduce((t, o) => t + o.retard.length, 0), act.filter(o => o.retard.length).length + ' formation(s)', act.some(o => o.retard.length) ? 'red' : 'green', o => !o.fini && !o.veille && o.retard.length > 0],
      ['Débutent sous ' + H + ' jours', bientot.length, bientot.length ? 'le ' + fd(Math.min(...bientot.map(o => o.deb))) : 'aucune', bientot.length ? 'orange' : '', o => !o.fini && !o.veille && o.deb !== null && o.deb >= T && o.deb - T <= H],
      ['Montant des BC', U.fmtNum(U.sum(F.filter(o => o.statut !== 'Annulée').map(o => U.n0(o.row.montant)))), 'FCFA', '', o => o.statut !== 'Annulée' && U.n0(o.row.montant) > 0],
      ['À facturer', F.filter(o => !o.facture && o.statut !== 'Annulée' && o.fin !== null && o.fin < T).length, 'formation faite, pas encore facturée', F.some(o => !o.facture && o.statut !== 'Annulée' && o.fin !== null && o.fin < T) ? 'orange' : 'green', o => !o.facture && o.statut !== 'Annulée' && o.fin !== null && o.fin < T],
      ['Reste à encaisser', U.fmtNum(U.sum(F.filter(o => o.facture && !o.paye).map(o => U.n0(o.row.montant)))), F.filter(o => o.facture && !o.paye).length + ' facture(s)', F.some(o => o.facture && !o.paye) ? 'orange' : '', o => o.facture && !o.paye],
      ['Terminées', F.filter(o => o.statut === 'Terminée').length, 'sur ' + F.length, 'green', o => o.statut === 'Terminée']
    ];
    k.innerHTML = K.map(([l, v, s, t]) => UI.kpi({ label: l, value: v, sub: s, tone: t })).join('');
    [...k.querySelectorAll('.kpi')].forEach((c, i) => {
      c.classList.add('link'); c.dataset.carte = '1'; c.title = 'Voir ces formations dans le tableau';
      if (P.gridFiltre && P.gridFiltre.formations && P.gridFiltre.formations.titre === K[i][0]) c.classList.add('pi-on');
      c.onclick = () => { P.gridFiltre = { formations: { titre: K[i][0], pred: K[i][4] } }; if (/terminées/i.test(K[i][0])) P.formVoirFinis = true; App.render(); setTimeout(() => { const g = document.querySelector('#main .grid-wrap'); if (g) g.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); };
    });
    const bar = P.section(el, 'etudes');
    const nf = F.filter(o => o.fini).length;
    bar.innerHTML = `<button class="et et-f ${P.formVoirFinis ? 'on' : ''}" data-ff>${P.formVoirFinis ? '☑' : '☐'} Voir les terminées et annulées <b>${nf}</b></button>`;
    bar.querySelector('[data-ff]').onclick = () => { P.formVoirFinis = !P.formVoirFinis; App.render(); };
    // Cartes de suivi : une par formation en cours, avec ses étapes
    if (act.length) {
      const c = P.card(el, 'Où en sont les formations', 'fm-cartes');
      c.insertAdjacentHTML('beforeend', `<div class="fm-grid">${act.map(o => `<div class="fm-c ${o.retard.length ? 't-red' : 't-ok'}" data-fm="${o.id}">
        <div class="fm-h"><b>${esc(o.row.intitule || 'Formation')}</b><span>${esc(o.row.client || '')}</span></div>
        <div class="fm-l">${esc(o.phase)} · ${o.nbP || '—'} participant(s) · ${mt(o.row.montant)}</div>
        <div class="fm-p"><span>Théorie <b>${esc(String(o.row.theorie_jours || '—'))} j</b> ${fd(o.row.theorie_debut)} → ${fd(o.row.theorie_fin)}</span><span>Pratique <b>${esc(String(o.row.pratique_jours || '—'))} j</b> ${fd(o.row.pratique_debut)} → ${fd(o.row.pratique_fin)}</span></div>
        <div class="fm-st">${o.st.map(x => `<i class="${x.fait ? 'f' : x.retard ? 'r' : ''}" title="${esc(x.nom + (x.fait ? ' : fait' : x.ech !== null ? ' : pour le ' + fd(x.ech) : ''))}"></i>`).join('')}</div>
        <div class="fm-n">${o.cur ? `Étape : <b>${esc(o.cur.nom)}</b>${o.cur.ech !== null ? ` pour le <b class="${o.cur.retard ? 'rouge' : ''}">${fd(o.cur.ech)}</b>` : ''}` : 'Toutes les étapes sont faites'}</div>
        <div class="fm-b"><button class="btn" data-fme="${o.id}">${UI.lu('list-checks')} Étapes</button>${o.cur ? `<button class="btn" data-fmf="${o.id}" title="Noter « ${esc(o.cur.nom)} » faite aujourd’hui">${UI.lu('check')} Fait</button>` : ''}<button class="btn" data-fmp="${o.id}">${UI.lu('printer')} Fiche A4</button></div></div>`).join('')}</div>`);
      c.querySelectorAll('[data-fme]').forEach(b => b.onclick = () => P.formationEtapes(Number(b.dataset.fme)));
      c.querySelectorAll('[data-fmp]').forEach(b => b.onclick = () => P.formationFiche(Number(b.dataset.fmp)));
      c.querySelectorAll('[data-fmf]').forEach(b => b.onclick = async () => { const o = act.find(x => x.id === Number(b.dataset.fmf)); if (o && o.cur) { await P.formationEtapeFaite(o.id, o.cur.nom); App.render(); } });
    }
    UI.grid(P.section(el), cfg);
    // Formation suivie jusqu’ici comme « prestation ajoutée » dans Bons de commande : on propose de la reprendre ici
    const aReprendre = S.all('bc_prestations').filter(x => /formation/i.test(x.prestation || '') && !S.all('formations').some(f => f.prestation_id === x.id));
    if (aReprendre.length) {
      const c = document.createElement('div'); c.className = 'section'; el.insertBefore(c, el.querySelector('.section.kpis'));
      c.innerHTML = `<div class="pi-filtre fm-rep"><span>${UI.lu('graduation-cap')} ${aReprendre.length === 1 ? 'Une formation est suivie' : aReprendre.length + ' formations sont suivies'} comme prestation dans Bons de commande : <b>${aReprendre.map(x => esc(x.prestation + (x.projet ? ' · ' + x.projet : ''))).join(', ')}</b>. La reprendre ici avec ses jours, ses dates, ses étapes et ses délais ?</span><button class="btn primary" data-rep>${UI.lu('arrow-right')} Reprendre dans Formations</button></div>`;
      c.querySelector('[data-rep]').onclick = () => P.formationsReprendre(aReprendre);
    }
  };
  // Reprise d’une prestation « formation » de Bons de commande : N° de BC, montant, point, étape déjà atteinte
  P.formationsReprendre = async function (lignes) {
    const v = await UI.modal('Reprendre dans Formations', `<p>${lignes.length} ligne(s) de Bons de commande vont devenir des formations, avec le N° de BC, le montant, le point et les étapes déjà faites. Tu compléteras ensuite les jours et les dates de la partie théorique et de la partie pratique.</p><p class="help">La ligne de Bons de commande peut être retirée pour ne pas suivre la formation deux fois.</p>`,
      [{ label: 'Annuler', value: null }, { label: 'Reprendre et garder la ligne', value: 'garder' }, { label: 'Reprendre et retirer de Bons de commande', value: 'retirer', primary: true }]);
    if (!v) return;
    const L0 = etapes();
    const cle = x => { const n = U.norm(x || ''); return /fin de la formation|attestation/.test(n) ? 'attestation' : /evaluat/.test(n) ? 'evaluation' : /pratique/.test(n) && /termin|realis/.test(n) ? 'pratique' : /pratique/.test(n) ? 'theori' : /theori/.test(n) && /termin|realis/.test(n) ? 'theori' : /theori/.test(n) ? 'date' : /bc/.test(n) ? 'bc' : null; };
    for (const x of lignes) {
      const k = cle(x.etape);
      const jusque = k ? L0.findIndex(e => U.norm(e).includes(k === 'date' ? 'date' : k === 'evaluation' ? 'evaluation' : k)) : -1;
      const E = {};
      L0.forEach((e, i) => { if (i <= jusque) E[e] = { fait: 'oui' }; });
      const row = { intitule: x.prestation, client: /tradex/i.test((x.prestation || '') + ' ' + (x.projet || '')) ? 'TRADEX' : prm('formation_client_defaut', 'TRADEX'), projet: x.projet || null, bc_numero: x.numero || null, montant: x.montant || null,
        note: [x.point, x.note, x.etape ? 'Étape notée dans Bons de commande : ' + x.etape : ''].filter(v2 => !U.isBlank(v2)).join('\n'), statut: 'En cours', prestation_id: x.id, etapes_json: JSON.stringify(E), ordre: S.all('formations').length + 1 };
      await S.insert('formations', row);
      if (v === 'retirer') await S.remove('bc_prestations', x.id);
    }
    if (v === 'retirer') {
      for (const nomP of [...new Set(lignes.map(x => x.prestation))]) if (!S.all('bc_prestations').some(x => x.prestation === nomP)) for (const r of S.list('prestations_bc').filter(r => r.valeur === nomP)) await S.remove('listes', r.id);
    }
    UI.toast(lignes.length + ' formation(s) reprise(s) : complète les jours et les dates', 'ok');
    App.render();
  };

  // ---------- Menu, Créer, recherche, badge ----------
  const g = (App.MENU || []).find(x => (x.items || []).some(i => i[0] === 'projets'));
  if (g && !g.items.some(i => i[0] === 'formations')) { const i = g.items.findIndex(x => x[0] === 'bc'); g.items.splice(i < 0 ? g.items.length : i + 1, 0, ['formations', 'Formations', 'graduation-cap']); }
  if (App.CREER) { const cg = App.CREER.find(x => x[0] === 'Projets') || App.CREER[0]; if (cg && !cg[1].some(x => x[0] === 'Formation')) cg[1].push(['Formation', 'graduation-cap', () => P.formationNouvelle()]); }
  if (P.TABLES_PAGES) P.TABLES_PAGES.formations = ['Formations', 'formations'];
  const badge0 = App.badge;
  if (badge0) App.badge = (id, C) => { if (id !== 'formations') return badge0(id, C); try { const F = P.formationsCalc(C).filter(o => !o.fini && !o.veille); const r = F.reduce((t, o) => t + o.retard.length, 0); return [r || 0, 'red']; } catch (e) { return [0, '']; } };
  const idx0 = App.searchIndex;
  if (idx0) App.searchIndex = function () {
    const idx = idx0.apply(this, arguments);
    try {
      for (const r of S.all('formations')) {
        const it = idx.find(x => x.table === 'formations' && x.id === r.id);
        const d = { label: r.intitule || 'Formation', detail: 'Formation · ' + [r.client, r.bc_numero ? 'BC ' + r.bc_numero : '', r.theorie_debut ? 'début ' + U.fmtDate(r.theorie_debut) : ''].filter(Boolean).join(' · '), page: 'formations', table: 'formations', id: r.id, txt: U.norm(Object.values(r).filter(v => v !== null && typeof v !== 'object').join(' ') + ' formation') };
        if (it) Object.assign(it, d); else idx.push(d);
      }
    } catch (e) { console.warn(e); }
    return idx;
  };
  // Lien depuis Bons de commande : carte « Formations » (montant et BC des formations)
  const bc0 = P.bc;
  if (bc0) P.bc = function (el, C) {
    const out = bc0.apply(this, arguments);
    try {
      const F = P.formationsCalc(C).filter(o => o.statut !== 'Annulée'); if (!F.length) return out;
      const k = el.querySelector('.kpis'); if (!k || k.querySelector('.kpi-form')) return out;
      k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'Formations', value: F.length, sub: F.filter(o => !U.isBlank(o.row.bc_numero) || o.row.bc_date).length + ' BC reçu(s) · ' + U.fmtNum(U.sum(F.map(o => U.n0(o.row.montant)))) + ' FCFA' }));
      const c = k.lastElementChild; c.classList.add('kpi-form', 'link'); c.dataset.carte = '1'; c.title = 'Ouvrir les formations'; c.onclick = () => App.go('formations');
    } catch (e) { console.warn(e); }
    return out;
  };
  // La page s’ouvre sur son tableau ; App.go vers une formation précise
  const go0 = App.go;
  App.go = function (page) { if (page === 'formations' && P.gridFiltre && !P.gridFiltre.formations) { /* rien */ } return go0.apply(this, arguments); };
})(window);

// Classer les projets et les formations (11/11 16h30) : priorités d’abord, de A à Z, du plus avancé au moins
// avancé, ou du moins avancé au plus avancé. Le choix se fait en haut de Études et projets (vue d’ensemble et tableau
// du jeudi) et de Formations, et reste gardé. Réglages « tri_projets » et « tri_formations » (priorites, az, plus, moins).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  const esc = U.esc;
  const TRIS = [['priorites', 'Priorités d’abord'], ['az', 'De A à Z'], ['plus', 'Du plus avancé au moins avancé'], ['moins', 'Du moins avancé au plus avancé']];
  for (const [cle, lib] of [['tri_projets', 'Études et projets : classement des projets (priorites, az, plus, moins)'], ['tri_formations', 'Formations : classement (priorites, az, plus, moins)']])
    if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle: lib, def: 'priorites', type: 'text', groupe: cle === 'tri_projets' ? 'Suivi des projets' : 'Formations' });
  const triDe = cle => { const v = String(S.param(cle, 'priorites') || 'priorites').toLowerCase(); return TRIS.some(t => t[0] === v) ? v : 'priorites'; };
  const nom = s => String(s || '').trim();
  const az = (a, b) => nom(a).localeCompare(nom(b), 'fr', { sensitivity: 'base' });
  // Rang de priorité d’un projet : bloqué, rouge, orange, vert, puis veille / terminés ; ensuite l’ordre d’attention calculé
  const rangProjet = (o, rangC) => {
    if (o.veille) return 90; if (o.fini) return 95;
    if (o.situation === 'BLOQUÉ') return 0;
    let t = 'green'; try { t = P.etatProjet ? P.etatProjet(o).ton : 'green'; } catch (e) { }
    return ({ red: 10, orange: 20, green: 30 }[t] ?? 40) + Math.min(9, (rangC.get(o.id) ?? 9) / 100);
  };
  P.trierProjets = function (liste, mode) {
    mode = mode || triDe('tri_projets');
    const C = App.C || {}; const rangC = new Map(((C.projetsRang || C.projets || [])).map((o, i) => [o.id, i]));
    const av = o => (o.global === null || o.global === undefined || isNaN(o.global) ? -1 : o.global);
    const l = liste.slice();
    if (mode === 'az') l.sort((a, b) => az(a.row.nom, b.row.nom));
    else if (mode === 'plus') l.sort((a, b) => av(b) - av(a) || az(a.row.nom, b.row.nom));
    else if (mode === 'moins') l.sort((a, b) => av(a) - av(b) || az(a.row.nom, b.row.nom));
    else l.sort((a, b) => rangProjet(a, rangC) - rangProjet(b, rangC) || (rangC.get(a.id) ?? 999) - (rangC.get(b.id) ?? 999) || az(a.row.nom, b.row.nom));
    return l;
  };
  P.trierFormations = function (liste, mode) {
    mode = mode || triDe('tri_formations');
    const l = liste.slice();
    const pr = o => (o.fini ? 9 : o.veille ? 8 : o.retard.length ? 0 : 1);
    if (mode === 'az') l.sort((a, b) => az(a.row.intitule, b.row.intitule));
    else if (mode === 'plus') l.sort((a, b) => b.pct - a.pct || az(a.row.intitule, b.row.intitule));
    else if (mode === 'moins') l.sort((a, b) => a.pct - b.pct || az(a.row.intitule, b.row.intitule));
    else l.sort((a, b) => pr(a) - pr(b) || b.retard.length - a.retard.length || ((a.proch ? a.proch.ech : 1e9) - (b.proch ? b.proch.ech : 1e9)) || az(a.row.intitule, b.row.intitule));
    return l;
  };
  const choisir = async (cle, grid, v) => {
    await S.setParamCalme(cle, v, (L.PARAMS.find(x => x.cle === cle) || {}).libelle);
    const st = UI.gridState.get(grid); if (st) { st.sort = null; st.desc = false; }
    const m = document.getElementById('main'); const y = m ? m.scrollTop : 0; App.render(); if (m) m.scrollTop = y;
  };
  const selectHtml = (cle, grid) => `<label class="tri-sel" title="Classer les lignes">${UI.lu('chevrons-up-down')} Classer : <select data-tri="${cle}" data-grid="${grid}">${TRIS.map(([k, l]) => `<option value="${k}" ${triDe(cle) === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const brancher = root => root.querySelectorAll('select[data-tri]').forEach(s => { s.onchange = () => choisir(s.dataset.tri, s.dataset.grid, s.value); });

  // Tableau du jeudi et tableau des formations : lignes rangées selon le choix (un clic sur un en-tête reste possible)
  const cp0 = CFG.projets;
  CFG.projets = function () { const c = cp0.apply(this, arguments); const r = c.rows; c.rows = () => P.trierProjets(r()); return c; };
  const cf0 = CFG.formations;
  if (cf0) CFG.formations = function () { const c = cf0.apply(this, arguments); const r = c.rows; c.rows = () => P.trierFormations(r()); return c; };

  const p0 = P.projets;
  P.projets = function (el) {
    const out = p0.apply(this, arguments);
    try {
      const bar = el.querySelector('.section.etudes');
      if (bar && !bar.querySelector('[data-tri]')) { bar.insertAdjacentHTML('beforeend', selectHtml('tri_projets', 'projets')); brancher(bar); }
    } catch (e) { console.warn(e); }
    return out;
  };
  const f0 = P.formations;
  if (f0) P.formations = function (el) {
    const out = f0.apply(this, arguments);
    try {
      const bar = el.querySelector('.section.etudes');
      if (bar && !bar.querySelector('[data-tri]')) { bar.insertAdjacentHTML('beforeend', selectHtml('tri_formations', 'formations')); brancher(bar); }
      // les cartes de suivi suivent le même classement
      const gr = el.querySelector('.fm-grid'); if (gr) { const F = new Map(P.formationsCalc(App.C).map(o => [o.id, o])); P.trierFormations([...gr.children].map(c => F.get(Number(c.dataset.fm))).filter(Boolean)).forEach(o => { const c = gr.querySelector(`[data-fm="${o.id}"]`); if (c) gr.appendChild(c); }); }
    } catch (e) { console.warn(e); }
    return out;
  };
  // Vue d’ensemble : les cartes projet suivent le classement choisi
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'projets') return out;
      const gr = document.querySelector('#main .pv-cartes .pv-grid'); if (!gr) return out;
      const cartes = [...gr.querySelectorAll(':scope > .pv-card[data-fp]')];
      const map = new Map((App.C.projets || []).map(o => [o.id, o]));
      P.trierProjets(cartes.map(c => map.get(Number(c.dataset.fp))).filter(Boolean)).forEach(o => { const c = gr.querySelector(`:scope > .pv-card[data-fp="${o.id}"]`); if (c) gr.appendChild(c); });
      const tool = document.querySelector('#main .pv-cartes .pv-tool');
      if (tool && !tool.querySelector('[data-tri]')) { tool.insertAdjacentHTML('beforeend', selectHtml('tri_projets', 'projets')); brancher(tool); }
      const h = document.querySelector('#main .pv-cartes h2');
      if (h) { const t = (TRIS.find(x => x[0] === triDe('tri_projets')) || TRIS[0])[1].toLowerCase(); h.innerHTML = h.innerHTML.replace(/rangés par ordre d’attention|classés : [^<]*/, 'classés : ' + esc(t)); }
    } catch (e) { console.warn('tri', e); }
    return out;
  };
})(window);

// Sauvegardes (11/11 16h38 : « je veux que le logiciel me demande avant de créer une copie de sauvegarde ») :
// avant chaque copie de sauvegarde (copie du jour, sauvegarde avant un import ou une restauration, bouton Sauvegarder),
// une fenêtre demande « Créer une copie de sauvegarde maintenant ? ». « Plus tard » : la copie du jour est redemandée
// au bout de 2 heures et au prochain démarrage. Réglage « sauvegarde_demander » (28/11 : non par défaut ; oui = demander).
(function (G) {
  const App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  if (!API || !API.call) return;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'sauvegarde_demander')) L.PARAMS.push({ cle: 'sauvegarde_demander', libelle: 'Sauvegardes : demander avant de créer une copie de sauvegarde (oui / non ; non = ne plus proposer, les copies se font sans question)', def: 'non', type: 'select', options: ['non', 'oui'], groupe: 'Sauvegardes' });
  const demander = () => { try { return !/^n/i.test(String(S.param('sauvegarde_demander', 'non') || 'non')); } catch (e) { return false; } }; // 28/11 : autonome par défaut
  let ouvert = false;
  const question = async (titre, texte) => {
    if (ouvert) return false; ouvert = true;
    try {
      let plus = false;
      const v = await UI.modal(titre, `<p>${texte}</p><label class="bk-np"><input type="checkbox" data-np> Ne plus proposer (les copies se feront sans question)</label><p class="help">Pour réactiver la question : Paramètres > Sauvegardes, « demander avant de créer une copie de sauvegarde » = oui.</p>`, [{ label: 'Plus tard', value: 'non' }, { label: 'Oui, créer la copie', value: 'oui', primary: true }], { onOpen: ov => { const c = ov.querySelector('[data-np]'); if (c) c.onchange = () => { plus = c.checked; }; } });
      if (plus) { await S.setParam('sauvegarde_demander', 'non'); UI.toast('La question ne sera plus posée (réactivable dans Paramètres > Sauvegardes)', 'info'); }
      return v === 'oui';
    } finally { ouvert = false; }
  };
  const call0 = API.call.bind(API);
  API.call = async function (op) {
    if (op && op.op === 'backup' && !op.sansDemander && demander()) {
      const ok = await question('Copie de sauvegarde', 'Créer une copie de sauvegarde de la base maintenant ?');
      if (!ok) { UI.toast('Pas de copie de sauvegarde cette fois', 'info'); return { skipped: true, path: null }; }
    }
    return call0.apply(API, arguments);
  };
  // Copie du jour : proposée après l’ouverture, puis toutes les 2 heures tant qu’elle n’est pas faite
  let prochain = 0;
  const verifier = async () => {
    try {
      if (!demander() || ouvert || Date.now() < prochain) return;
      if (document.getElementById('login') && document.getElementById('login').offsetParent) return;
      if (!App.C || document.querySelector('.modal-ov')) return;
      const inf = await call0({ op: 'info' });
      if (!inf || inf.todayAuto !== false) { prochain = Date.now() + 30 * 60000; return; }
      const ok = await question('Copie de sauvegarde du jour', 'La copie de sauvegarde du jour n’est pas encore faite. La créer maintenant ?');
      if (ok) { await call0({ op: 'backupDaily' }); UI.toast('Copie de sauvegarde du jour créée', 'ok'); prochain = Date.now() + 60 * 60000; }
      else prochain = Date.now() + 2 * 3600000;
    } catch (e) { prochain = Date.now() + 30 * 60000; }
  };
  setTimeout(verifier, 8000);
  setInterval(verifier, 60000);
  G.Pages.sauvegardeDuJour = verifier;
})(window);
