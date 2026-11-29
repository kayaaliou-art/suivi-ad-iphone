// Suivi des projets professionnel (11/11 08h56) :
//  1. Paiement après facturation (date, montant) et relance automatique après X jours
//  2. Délais administratifs : date de dépôt et d’obtention par étude, délai attendu, alerte de dépassement, dossier qui dort
//  3. Journal du projet : relances, dépôts, paiements, frais, rendez-vous (rappel dans Urgences, option agenda)
//  4. Ce qui a bougé depuis le dernier point du jeudi (page et impression)
//  5. Interlocuteurs par projet, reliés aux Contacts
//  6. Pièces jointes par étude
//  7. Frais engagés face aux recettes
//  8. Frise des étapes (dates réelles face aux dates prévues)
//  9. Météo du projet (au vert, à surveiller, critique)
// 10. Pièces requises par étude, à cocher (listes réglables dans Paramètres > Listes)
// 11. Indicateurs : délai moyen par étude, taux devis → BC, facturé / encaissé, reste à encaisser par client
// 12. Fiche synthèse A4 du projet pour le DG (8 blocs, au choix avant l’impression)
// 13. Prochaine action datée obligatoire : elle part dans Urgences, le Kanban et les tâches du jour
// + à chaque impression, choix des parties à imprimer (cases à cocher dans l’aperçu).
// Tout se règle dans Paramètres (groupe « Suivi des projets »).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  const esc = U.esc;
  const GRP = 'Suivi des projets';
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: GRP }); };
  par('delai_pb', 'Délai attendu du permis de bâtir après dépôt (jours)', '60');
  par('delai_ai', 'Délai attendu de l’autorisation d’implantation (MINEE) après dépôt (jours)', '45');
  par('delai_eies', 'Délai attendu de l’EIES (MINEPDED) après dépôt (jours)', '90');
  par('delai_eval', 'Délai attendu de l’évaluation de site après dépôt (jours)', '30');
  par('dossier_dort', 'Dossier qui dort : alerte après combien de jours sans mouvement', '21');
  par('relance_paiement', 'Paiement : relancer combien de jours après la facture', '30');
  par('action_obligatoire', 'Projets : prochaine action avec une date obligatoire (oui / non)', 'oui');
  par('client_defaut', 'Client par défaut des projets', 'TRADEX');
  const num = (c, d) => { const v = U.n0(S.param(c, String(d))); return v > 0 ? v : d; };
  const oui = c => !/^n/i.test(String(S.param(c, 'oui') || 'oui'));
  const VOL = [
    { k: 'pb', nom: 'Permis de bâtir', long: 'Permis de bâtir (Commune / CU)', etape: 'etape_commune', pct: 'pCommune', bc: 'pb' },
    { k: 'ai', nom: 'Autorisation d’implantation', long: 'Autorisation d’implantation (MINEE)', etape: 'etape_minee', pct: 'pMinee', bc: 'ai' },
    { k: 'eies', nom: 'EIES', long: 'EIES (MINEPDED)', etape: 'etape_eies', pct: 'pEies', bc: 'eies' },
    { k: 'eval', nom: 'Évaluation de site', long: 'Évaluation de site', etape: 'etape_eval', pct: 'pEval', bc: 'eval' }
  ];
  const TYPES = ['Relance', 'Dépôt', 'Rendez-vous', 'Appel', 'Courrier', 'Paiement', 'Frais', 'Décision', 'Note'];
  // Pièces requises par étude : listes modifiables dans Paramètres > Listes
  if (L.LISTES) Object.assign(L.LISTES, { pieces_pb: 'Pièces requises : permis de bâtir', pieces_ai: 'Pièces requises : autorisation d’implantation', pieces_eies: 'Pièces requises : EIES', pieces_eval: 'Pièces requises : évaluation de site', types_journal_projet: 'Journal des projets : types' });
  const DEF = {
    pieces_pb: ['Demande timbrée', 'Titre foncier ou attestation de propriété', 'Certificat d’urbanisme', 'Plan de situation et plan de masse', 'Plans architecturaux signés', 'Étude de sol', 'Quittance des frais'],
    pieces_ai: ['Demande adressée au MINEE', 'Titre foncier ou bail', 'Plan de masse de la station', 'Avis ou certificat environnemental', 'Accord de la commune', 'Quittance des frais'],
    pieces_eies: ['Termes de référence (TDR)', 'TDR approuvés', 'Rapport EIES', 'Consultation publique', 'Quittance des frais', 'Certificat de conformité environnementale'],
    pieces_eval: ['Demande du client', 'Rapport d’évaluation', 'Plan et photos du site'],
    types_journal_projet: TYPES
  };
  if (L.LISTES_DEF) for (const [k, v] of Object.entries(DEF)) if (!L.LISTES_DEF[k]) L.LISTES_DEF[k] = v.map(x => [x]);
  const liste = k => { const v = S.listValues ? S.listValues(k) : []; return v.length ? v : DEF[k] || []; };
  const ens0 = App.ensureDefaults;
  if (ens0) App.ensureDefaults = async function () {
    const r = await ens0.apply(this, arguments);
    try {
      const ops = [];
      for (const [k, v] of Object.entries(DEF)) if (!S.list(k).length) v.forEach((x, i) => ops.push({ liste: k, valeur: x, nombre: null, ordre: i + 1 }));
      if (ops.length) await S.batchInsert('listes', ops);
    } catch (e) { console.warn(e); }
    return r;
  };

  // ---------- Calculs du suivi ----------
  const meme = (a, b) => U.norm(a || '') === U.norm(b || '');
  const journal = nom => S.all('projet_journal').filter(j => meme(j.projet, nom)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id);
  const contacts = nom => S.all('projet_contacts').filter(c => meme(c.projet, nom));
  const lirePieces = r => { try { return JSON.parse(r.pieces_ok || '{}') || {}; } catch (e) { return {}; } };
  P.suiviProjet = function (o, T) {
    T = T === undefined ? App.C.today : T;
    const r = o.row, J = journal(r.nom);
    const vol = VOL.map(v => {
      const dep = U.dn(r['depot_' + v.k]), obt = U.dn(r['obtenu_' + v.k]), del = num('delai_' + v.k, 60);
      const prevu = dep !== null ? dep + del : null;
      const actif = !U.isBlank(r[v.etape]) || dep !== null;
      const retard = dep !== null && obt === null && T > prevu ? T - prevu : 0;
      return { v, dep, obt, del, prevu, actif, retard, duree: dep !== null && obt !== null ? obt - dep : null };
    });
    const paie = J.filter(j => /paiement/i.test(j.type || '')), frais = J.filter(j => /frais/i.test(j.type || ''));
    const encaisse = paie.reduce((t, j) => t + (+j.montant || 0), 0), depenses = frais.reduce((t, j) => t + (+j.montant || 0), 0);
    const mf = +r.montant_facture || 0, df = U.dn(r.date_facture);
    const paye = df !== null && (mf ? encaisse >= mf - 1 : paie.length > 0);
    const resteDu = df !== null ? Math.max(0, mf - encaisse) : 0;
    const relPaie = df !== null && !paye && T - df > num('relance_paiement', 30) ? T - df : 0;
    const derniers = [U.dn(r.date_point)].concat(J.map(j => U.dn(j.date))).filter(x => x !== null);
    const dernier = derniers.length ? Math.max(...derniers) : null;
    const dort = !o.fini && !o.obtenu && dernier !== null && T - dernier > num('dossier_dort', 21) ? T - dernier : 0;
    const da = U.dn(r.date_action);
    const sansAction = !o.fini && !o.obtenu && oui('action_obligatoire') && (U.isBlank(r.prochaine_action) || da === null);
    const pieces = lirePieces(r);
    const req = vol.filter(x => x.actif).map(x => { const l = liste('pieces_' + x.v.k); const ok = (pieces[x.v.k] || []).filter(p => l.includes(p)); return { v: x.v, liste: l, ok, manque: l.filter(p => !ok.includes(p)) }; });
    const devis = S.all('devis').filter(d => meme(d.projet, r.nom));
    const client = r.client || (devis.find(d => d.client) || {}).client || S.param('client_defaut', 'TRADEX');
    return { J, vol, paie, frais, encaisse, depenses, mf, df, paye, resteDu, relPaie, dernier, dort, da, sansAction, pieces, req, devis, client, contacts: contacts(r.nom) };
  };
  // Météo : on ajoute aux raisons existantes les délais, le paiement, l’action manquante et le dossier qui dort
  const pe0 = P.projEtat;
  if (pe0) P.projEtat = function (o, devis) {
    const x = pe0.apply(this, arguments);
    try {
      if (o.fini || !o.row || !o.row.nom) return x;
      const s = P.suiviProjet(o);
      const orange = () => { if (x.ton === 'green') x.ton = 'orange'; };
      s.vol.filter(v => v.retard).forEach(v => { x.raisons.push(v.v.nom + ' : délai dépassé de ' + v.retard + ' j'); x.score += 15; orange(); if (v.retard > 30) x.ton = 'red'; });
      if (s.relPaie) { x.raisons.push('Paiement attendu depuis ' + s.relPaie + ' j'); x.score += 18; orange(); if (s.relPaie > 60) x.ton = 'red'; }
      if (s.sansAction) { x.raisons.push('Prochaine action sans date'); x.score += 8; orange(); }
      if (s.dort) { x.raisons.push('Aucun mouvement depuis ' + s.dort + ' j'); x.score += 12; orange(); }
      if (s.da !== null && s.da < App.C.today) { x.raisons.push('Prochaine action en retard de ' + (App.C.today - s.da) + ' j'); x.score += 10; orange(); }
    } catch (e) { console.warn('météo', e); }
    return x;
  };
  const METEO = { green: ['Au vert', '#3aa55b', 'sun'], orange: ['À surveiller', '#f0a030', 'cloud'], red: ['Critique', '#dc1d24', 'storm'], grey: ['Terminé', '#9aa0a6', 'flag'], veille: ['En veille', '#8a9099', 'veille'] };
  const svg = (k, c) => {
    if (k === 'sun') return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="${c}"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
    if (k === 'cloud') return `<svg viewBox="0 0 24 24" width="16" height="16" fill="${c}"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4.75 4.75 0 0 1-.5 9.5z"/></svg>`;
    if (k === 'storm') return `<svg viewBox="0 0 24 24" width="16" height="16"><path fill="${c}" d="M7 15a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 5.5a4.75 4.75 0 0 1-.5 9.5z"/><path fill="#f0a030" d="M12.5 13l-3 5h2.5l-1 4 4-6h-2.6l1.6-3z"/></svg>`;
    if (k === 'veille') return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"><path d="M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4"/></svg>`;
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="${c}"><circle cx="12" cy="12" r="6"/></svg>`;
  };
  P.meteo = (ton, avecTexte) => { const m = METEO[ton] || METEO.green; return `<span class="meteo meteo-${ton}" title="Météo du projet : ${m[0]}">${svg(m[2], m[1])}${avecTexte === false ? '' : `<b>${m[0]}</b>`}</span>`; };
  const devisDe = nom => S.all('devis').filter(d => meme(d.projet, nom)).map(d => P.devisInfo ? P.devisInfo(d, App.C.today) : { row: d });
  P.etatProjet = o => (o && o.veille ? { ton: 'veille', raisons: ['Projet en veille : hors rapports et avancement'], score: 0 } : P.projEtat ? P.projEtat(o, devisDe(o.row.nom)) : { ton: 'green', raisons: [], score: 0 });

  // ---------- Urgences : actions datées, délais, paiements, relances, dossiers qui dorment ----------
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T) {
    const r0 = ex0 ? ex0.apply(this, arguments) : undefined;
    try {
      const nb = { sans: [] };
      for (const p of S.all('projets')) {
        if (U.isBlank(p.nom) || /veille|stand|^termin|^arr/i.test(U.norm ? U.norm(p.statut_projet || '') : (p.statut_projet || ''))) continue;
        const o = { row: p, id: p.id, fini: false };
        const s = P.suiviProjet(o, T);
        if (s.da !== null && !U.isBlank(p.prochaine_action)) ev({ date: s.da, quoi: p.nom + ' : ' + p.prochaine_action, sujet: 'Projets et BC', statut: s.da < T ? 'EN RETARD' : 'À FAIRE', page: 'projets', table: 'projets', rowId: p.id, ord: 341, action: true });
        else if (s.sansAction) nb.sans.push(p.nom);
        s.vol.filter(v => v.retard).forEach(v => ev({ date: v.prevu, quoi: p.nom + ' : ' + v.v.nom + ' déposé le ' + U.fmtDate(U.iso(v.dep)) + ', délai de ' + v.del + ' j dépassé, relancer', sujet: 'Projets et BC', statut: 'EN RETARD', page: 'projets', table: 'projets', rowId: p.id, ord: 342 }));
        if (s.relPaie) ev({ date: s.df + num('relance_paiement', 30), quoi: p.nom + ' : facture du ' + U.fmtDate(U.iso(s.df)) + ' non payée' + (s.resteDu ? ' (reste ' + U.fmtNum(Math.round(s.resteDu)) + ' FCFA)' : '') + ', relancer le paiement', sujet: 'Projets et BC', statut: 'EN RETARD', page: 'projets', table: 'projets', rowId: p.id, ord: 343 });
        if (s.dort) ev({ date: s.dernier + num('dossier_dort', 21), quoi: p.nom + ' : aucun mouvement depuis ' + s.dort + ' jours, faire le point', sujet: 'Projets et BC', statut: 'À FAIRE', page: 'projets', table: 'projets', rowId: p.id, ord: 344 });
        s.J.filter(j => !U.isBlank(j.echeance) && !/^o/i.test(j.fait || '')).forEach(j => { const d = U.dn(j.echeance); if (d !== null) ev({ date: d, quoi: p.nom + ' : ' + (j.type || 'Relance') + (j.objet ? ' · ' + j.objet : '') + (j.interlocuteur ? ' (' + j.interlocuteur + ')' : ''), sujet: 'Projets et BC', statut: d < T ? 'EN RETARD' : 'À FAIRE', page: 'projets', table: 'projet_journal', rowId: j.id, ord: 345, journal: true }); });
      }
      if (nb.sans.length) ev({ date: T, quoi: nb.sans.length + ' projet(s) sans prochaine action datée : ' + nb.sans.slice(0, 4).join(', ') + (nb.sans.length > 4 ? '…' : ''), sujet: 'Projets et BC', statut: 'À FAIRE', page: 'projets', ord: 346 });
    } catch (e) { console.warn('suivi projets', e); }
    return r0;
  };
  // « Fait » dans les urgences, le Kanban et les tâches du jour
  const dl0 = P.doneLabel; P.doneLabel = function (e) { if (e && e.action) return 'Action faite'; if (e && e.journal) return 'Fait'; return dl0 ? dl0.apply(this, arguments) : null; };
  const dr0 = P.doneRun; P.doneRun = async function (e) {
    if (e && e.journal) { await S.update('projet_journal', e.rowId, { fait: 'oui' }); return; }
    if (e && e.action) {
      const p = S.get('projets', e.rowId); if (!p) return;
      await S.insert('projet_journal', { projet: p.nom, date: U.iso(U.todayReal()), type: 'Note', objet: 'Action faite : ' + (p.prochaine_action || ''), fait: 'oui' });
      await S.update('projets', p.id, { prochaine_action: null, date_action: null, date_point: U.iso(U.todayReal()) });
      UI.toast('Action notée dans le journal : choisis la prochaine action', 'ok');
      setTimeout(() => P.dossierProjet(p.id, 'action'), 300);
      return;
    }
    return dr0.apply(this, arguments);
  };

  // ---------- Tableau du jeudi : météo, date de l’action, paiement ----------
  const pj = CFG.projets;
  CFG.projets = C => {
    const c = pj(C);
    if (!c.columns.some(x => x.key === 'meteo')) {
      const i = c.columns.findIndex(x => x.key === 'nom');
      c.columns.splice(i + 1, 0, { key: 'meteo', label: 'Météo', calc: true, width: 110, get: o => (o.row.nom ? METEO[P.etatProjet(o).ton][0] : ''), html: o => (o.row.nom ? P.meteo(P.etatProjet(o).ton) : '') });
      const j = c.columns.findIndex(x => x.key === 'prochaine_action');
      const da = { key: 'date_action', label: 'Date de l’action', type: 'date', width: 105 };
      if (j >= 0) c.columns.splice(j + 1, 0, da); else c.columns.push(da);
      c.columns.push({ key: 'paiement', label: 'Paiement', calc: true, width: 130, get: o => { if (!o.row.nom) return ''; const s = P.suiviProjet(o); return s.df === null ? '' : s.paye ? 'Payé' : s.relPaie ? 'À relancer (' + s.relPaie + ' j)' : 'Facturé, en attente'; }, tone: (o, v) => (/^Pay/.test(v) ? 'green' : /relancer/.test(v) ? 'red' : v ? 'orange' : '') });
    }
    const oe = c.onEdit;
    c.onEdit = (o, k, v) => { const r = oe ? oe(o, k, v) : null; return k === 'date_action' && !U.isBlank(o.row.nom) ? Object.assign({}, r || {}, { date_point: U.iso(U.todayReal()) }) : r; };
    return c;
  };
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && (cfg.table === 'projets' || cfg.table === 'bons_commande') && !(cfg.actions || []).some(a => a.dossier)) {
      const nomDe = o => (cfg.table === 'projets' ? o.row.nom : o.row.projet);
      const acts = (cfg.actions || []).slice();
      const iF = acts.findIndex(a => a.label === 'Fiche');
      acts.splice(iF >= 0 ? iF + 1 : 0, 0, { label: 'Dossier', icon: 'folder-kanban', text: 'Dossier', dossier: true, title: 'Dossier du projet : journal, délais, paiement, interlocuteurs, pièces, frais, frise et fiche A4', show: o => !!nomDe(o), run: o => { const p = S.all('projets').find(x => meme(x.nom, nomDe(o))); if (p) P.dossierProjet(p.id); else if (P.ficheProjetBC) P.ficheProjetBC(nomDe(o)); } });
      cfg = Object.assign({}, cfg, { actions: acts });
    }
    const out = grid0.call(this, container, cfg);
    // météo dessinée dans sa case
    try { if (cfg && cfg.table === 'projets') { const ci = cfg.columns.filter(c => !c.hidden).findIndex(c => c.key === 'meteo'); if (ci >= 0) container.querySelectorAll('tbody tr').forEach(tr => { const id = Number(tr.dataset.id); const o = (App.C.projets || []).find(x => x.id === id); const td = tr.querySelector(`td[data-k="meteo"]`) || null; if (o && td && o.row.nom) td.innerHTML = P.meteo(P.etatProjet(o).ton); }); } } catch (e) { /* */ }
    return out;
  };

  // ---------- Dossier du projet ----------
  const fd = d => (d === null || d === undefined || d === '' ? '—' : U.fmtDate(typeof d === 'number' ? U.iso(d) : d));
  const mt = v => (v ? U.fmtNum(Math.round(v)) : '—');
  P.frise = function (o, s) {
    const r = o.row, T = App.C.today, it = [];
    s.devis.forEach(d => { if (d.date_envoi) it.push({ d: U.dn(d.date_envoi), t: 'Devis envoyé', s: (d.prestation || '') + (d.numero ? ' n° ' + d.numero : ''), c: 'dv' }); if (d.bc_date) it.push({ d: U.dn(d.bc_date), t: 'BC reçu', s: (d.prestation || '') + (d.bc_num ? ' n° ' + d.bc_num : ''), c: 'bc' }); });
    s.vol.forEach(v => { if (v.dep !== null) it.push({ d: v.dep, t: v.v.nom + ' : dépôt', s: 'prévu le ' + fd(v.prevu), c: 'dep' }); if (v.obt !== null) it.push({ d: v.obt, t: v.v.nom + ' : obtenu', s: v.duree !== null ? v.duree + ' j (prévu ' + v.del + ' j)' + (v.duree > v.del ? ', ' + (v.duree - v.del) + ' j de retard' : '') : '', c: v.duree > v.del ? 'ret' : 'ok' }); else if (v.prevu !== null) it.push({ d: v.prevu, t: v.v.nom + ' : attendu', s: v.retard ? 'en retard de ' + v.retard + ' j' : 'prévu', c: v.retard ? 'ret' : 'prev' }); });
    if (s.df !== null) it.push({ d: s.df, t: 'Facture', s: s.mf ? mt(s.mf) + ' FCFA' : '', c: 'fac' });
    s.paie.forEach(j => it.push({ d: U.dn(j.date), t: 'Paiement reçu', s: mt(+j.montant) + ' FCFA', c: 'ok' }));
    if (s.da !== null) it.push({ d: s.da, t: 'Prochaine action', s: r.prochaine_action || '', c: s.da < T ? 'ret' : 'prev' });
    return it.filter(x => x.d !== null).sort((a, b) => a.d - b.d);
  };
  P.dossierProjet = async function (id, onglet) {
    const C = App.C; const o = C.projets.find(x => x.id === id); if (!o) return;
    const r = o.row, s = P.suiviProjet(o), et = P.etatProjet(o);
    const ong = onglet || 'resume';
    const T = C.today;
    const tabs = [['resume', 'Résumé'], ['action', 'Prochaine action'], ['delais', 'Délais et pièces'], ['journal', 'Journal (' + s.J.length + ')'], ['argent', 'Facture, paiement, frais'], ['contacts', 'Interlocuteurs (' + s.contacts.length + ')'], ['frise', 'Frise']];
    const optsT = liste('types_journal_projet');
    const nomsContacts = [...new Set(S.all('contacts').map(c => c.nom).concat(S.all('annuaire').map(c => c.nom)).concat(S.all('projet_contacts').map(c => c.nom)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const html = `<div class="dp">
      <div class="dp-top">${P.meteo(et.ton)}<span>Avancement <b>${o.global === null || o.global === undefined ? '—' : Math.round(o.global * 100) + ' %'}</b></span><span>Client <b>${esc(s.client)}</b></span><span>Dernier mouvement <b>${fd(s.dernier)}</b></span>${et.raisons.length ? `<span class="dp-r">${et.raisons.slice(0, 3).map(esc).join(' · ')}</span>` : ''}</div>
      <div class="dp-tabs">${tabs.map(([k, l]) => `<button type="button" class="dp-tab ${k === ong ? 'on' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="dp-p" data-p="resume">
        <div class="dp-k">${[['Devis', s.devis.length ? s.devis.length + ' · ' + mt(s.devis.reduce((t, d) => t + (+d.montant || 0), 0)) : '—'], ['BC', o.bc ? (C.bc.find(b => b.id === o.bc.id) || {}).situation || 'oui' : 'aucun'], ['Facturé', s.df !== null ? mt(s.mf) : '—'], ['Encaissé', s.encaisse ? mt(s.encaisse) : '—'], ['Reste dû', s.resteDu ? mt(s.resteDu) : '—'], ['Frais engagés', s.depenses ? mt(s.depenses) : '—']].map(([a, b], i) => `<div class="${i === 4 && s.resteDu ? 'rouge' : ''}"><small>${a}</small><b>${esc(String(b))}</b></div>`).join('')}</div>
        <p class="dp-act ${s.sansAction ? 'manque' : ''}"><b>Prochaine action :</b> ${r.prochaine_action ? esc(r.prochaine_action) : '<span class="muted">à définir (onglet « Prochaine action »)</span>'}${r.date_action ? ' · <b>le</b> ' + fd(r.date_action) : (r.prochaine_action ? ' · <span class="muted">sans date</span>' : '')}</p>
        ${r.point_bloquant ? `<p class="dp-bl"><b>Point bloquant :</b> ${esc(r.point_bloquant)}</p>` : ''}
        <p class="dp-btns"><button class="btn primary" type="button" data-a4>${UI.lu('printer')} Fiche synthèse A4</button> <button class="btn" type="button" data-fiche>${UI.lu('pencil')} Fiche du projet et BC</button></p>
      </div>
      <div class="dp-p" data-p="action"><div class="form">
        <label>Prochaine action (quoi)<textarea name="prochaine_action" rows="2">${esc(r.prochaine_action || '')}</textarea></label>
        <label>Date (quand)<input type="date" name="date_action" value="${esc(r.date_action || '')}"></label>
        <label>Point bloquant<textarea name="point_bloquant" rows="2">${esc(r.point_bloquant || '')}</textarea></label>
        <label>Client<input type="text" name="client" value="${esc(r.client || '')}" placeholder="${esc(s.client)}"></label></div>
        <p class="help">La prochaine action datée part dans Urgences, le Kanban et « Mes tâches du jour ». « Action faite » la note dans le journal et rouvre cet onglet.</p></div>
      <div class="dp-p" data-p="delais">
        <table class="dp-t"><thead><tr><th>Étude</th><th>Déposé le</th><th>Obtenu le</th><th>Délai attendu</th><th>État</th><th>Pièces jointes</th></tr></thead><tbody>
        ${s.vol.map(v => `<tr><td><b>${esc(v.v.nom)}</b><div class="muted">${esc(r[v.v.etape] || '')}</div></td><td><input type="date" name="depot_${v.v.k}" value="${esc(r['depot_' + v.v.k] || '')}"></td><td><input type="date" name="obtenu_${v.v.k}" value="${esc(r['obtenu_' + v.v.k] || '')}"></td><td>${v.del} j${v.prevu !== null ? '<div class="muted">prévu le ' + fd(v.prevu) + '</div>' : ''}</td><td class="${v.retard ? 'rouge' : ''}">${v.obt !== null ? 'Obtenu en ' + v.duree + ' j' : v.retard ? 'Retard de ' + v.retard + ' j' : v.dep !== null ? 'En cours' : '—'}</td><td><button class="btn mini" type="button" data-pj="${v.v.k}">${UI.lu('paperclip')} ${UI.attachCount ? UI.attachCount('projets_' + v.v.k, id) : ''}</button></td></tr>`).join('')}
        </tbody></table>
        <h4>Pièces requises</h4>
        ${s.req.length ? s.req.map(q => `<div class="dp-pc"><b>${esc(q.v.long)}</b> <span class="muted">${q.ok.length}/${q.liste.length}</span><div>${q.liste.map(p => `<label class="dp-ck"><input type="checkbox" data-pc="${q.v.k}" value="${esc(p)}" ${q.ok.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('')}</div></div>`).join('') : '<p class="muted">Aucune étude en cours : choisis une étape ou une date de dépôt.</p>'}
        <p class="help">Délais et listes de pièces : Paramètres (groupe « Suivi des projets ») et Paramètres > Listes.</p></div>
      <div class="dp-p" data-p="journal">
        <div class="dp-add"><select name="j_type">${optsT.map(t => `<option>${esc(t)}</option>`).join('')}</select><input type="date" name="j_date" value="${U.iso(U.todayReal())}"><input type="text" name="j_objet" placeholder="Objet (ex. relance du dossier à la commune)"><input type="text" name="j_inter" list="dp-noms" placeholder="Interlocuteur"><input type="number" name="j_montant" placeholder="Montant"><input type="date" name="j_ech" title="Rappel le (part dans Urgences)"><label class="dp-ck" title="Ajouter un rendez-vous dans l’agenda à la date du rappel"><input type="checkbox" name="j_agenda"> agenda</label><button class="btn primary mini" type="button" data-jadd>${UI.lu('plus')} Ajouter</button></div>
        <datalist id="dp-noms">${nomsContacts.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        ${s.J.length ? `<table class="dp-t"><thead><tr><th>Date</th><th>Type</th><th>Objet</th><th>Interlocuteur</th><th class="r">Montant</th><th>Rappel</th><th></th></tr></thead><tbody>${s.J.map(j => `<tr class="${/^o/i.test(j.fait || '') ? 'dp-fait' : ''}"><td>${fd(j.date)}</td><td>${esc(j.type || '')}</td><td>${esc(j.objet || '')}</td><td>${esc(j.interlocuteur || '')}</td><td class="r">${j.montant ? mt(+j.montant) : ''}</td><td>${j.echeance ? fd(j.echeance) + (/^o/i.test(j.fait || '') ? ' · fait' : '') : ''}</td><td class="nowrap">${j.echeance && !/^o/i.test(j.fait || '') ? `<button class="btn mini" type="button" data-jf="${j.id}" title="Marquer fait">${UI.lu('check')}</button>` : ''}<button class="btn mini" type="button" data-jx="${j.id}" title="Supprimer">${UI.lu('trash-2')}</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucune ligne. Note ici les relances, dépôts, appels, paiements et frais.</p>'}</div>
      <div class="dp-p" data-p="argent"><div class="form">
        <label>Facture envoyée le<input type="date" name="date_facture" value="${esc(r.date_facture || '')}"></label>
        <label>Montant facturé (FCFA)<input type="number" name="montant_facture" value="${esc(r.montant_facture || '')}"></label></div>
        <div class="dp-k">${[['Encaissé', mt(s.encaisse)], ['Reste dû', mt(s.resteDu)], ['Frais engagés', mt(s.depenses)], ['Marge (encaissé − frais)', mt(s.encaisse - s.depenses)]].map(([a, b], i) => `<div class="${i === 1 && s.resteDu ? 'rouge' : ''}"><small>${a}</small><b>${b}</b></div>`).join('')}</div>
        <p class="help">Les paiements et les frais s’ajoutent dans l’onglet Journal (types « Paiement » et « Frais »). Sans paiement ${num('relance_paiement', 30)} jours après la facture, une relance part dans Urgences. Le projet passe « Payé » quand l’encaissé atteint le montant facturé.</p></div>
      <div class="dp-p" data-p="contacts">
        <div class="dp-add"><input type="text" name="c_nom" list="dp-noms" placeholder="Nom (choisi dans les Contacts ou nouveau)"><input type="text" name="c_fonction" placeholder="Fonction"><input type="text" name="c_org" placeholder="Organisme (commune, MINEE, client…)"><input type="text" name="c_tel" placeholder="Téléphone"><input type="text" name="c_mail" placeholder="E-mail"><button class="btn primary mini" type="button" data-cadd>${UI.lu('plus')} Ajouter</button></div>
        ${s.contacts.length ? `<table class="dp-t"><thead><tr><th>Nom</th><th>Fonction</th><th>Organisme</th><th>Téléphone</th><th>E-mail</th><th></th></tr></thead><tbody>${s.contacts.map(c => `<tr><td><b>${esc(c.nom || '')}</b></td><td>${esc(c.fonction || '')}</td><td>${esc(c.organisme || '')}</td><td>${esc(c.telephone || '')}</td><td>${esc(c.email || '')}</td><td class="nowrap">${S.all('contacts').some(x => meme(x.nom, c.nom)) ? '' : `<button class="btn mini" type="button" data-cver="${c.id}" title="Ajouter aussi à la page Contacts">${UI.lu('user-round')} Contacts</button>`}<button class="btn mini" type="button" data-cx="${c.id}" title="Retirer">${UI.lu('trash-2')}</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucun interlocuteur pour ce projet.</p>'}</div>
      <div class="dp-p" data-p="frise">${(() => { const f = P.frise(o, s); return f.length ? `<ol class="dp-fr">${f.map(x => `<li class="fr-${x.c} ${x.d > T ? 'fr-fut' : ''}"><span class="fr-d">${fd(x.d)}</span><b>${esc(x.t)}</b><span class="muted">${esc(x.s || '')}</span></li>`).join('')}</ol>` : '<p class="muted">Rien à placer : ajoute des dates de dépôt, des devis ou une facture.</p>'; })()}</div>
    </div>`;
    let vals = null, apres = null;
    const lireTout = ov => { const v = {}; ov.querySelectorAll('.dp [name]').forEach(x => { if (!/^(j_|c_)/.test(x.name)) v[x.name] = x.value; }); v._pieces = {}; ov.querySelectorAll('[data-pc]').forEach(x => { (v._pieces[x.dataset.pc] = v._pieces[x.dataset.pc] || []); if (x.checked) v._pieces[x.dataset.pc].push(x.value); }); return v; };
    const enreg = async v => {
      const patch = {};
      for (const k of ['prochaine_action', 'date_action', 'point_bloquant', 'client', 'date_facture', 'montant_facture'].concat(VOL.flatMap(x => ['depot_' + x.k, 'obtenu_' + x.k]))) if (k in v && String(r[k] || '') !== String(v[k] || '')) patch[k] = v[k] === '' ? null : (k === 'montant_facture' ? U.n0(v[k]) : v[k]);
      const pc = Object.assign({}, s.pieces, v._pieces || {}); if (JSON.stringify(pc) !== JSON.stringify(s.pieces)) patch.pieces_ok = JSON.stringify(pc);
      if (['prochaine_action', 'date_action', 'point_bloquant'].concat(VOL.flatMap(x => ['depot_' + x.k, 'obtenu_' + x.k])).some(k => k in patch)) patch.date_point = U.iso(U.todayReal());
      if (Object.keys(patch).length) await S.update('projets', id, patch);
      return Object.keys(patch).length;
    };
    const v = await UI.modal('Dossier du projet · ' + r.nom, html, [{ label: 'Fermer', value: null }, { label: 'Enregistrer', value: 'ok', primary: true, validate: ov => { vals = lireTout(ov); if (oui('action_obligatoire') && !o.fini && (U.isBlank(vals.prochaine_action) || U.isBlank(vals.date_action))) { UI.toast('Indique la prochaine action et sa date (onglet « Prochaine action »)', 'warn'); ov.querySelector('[data-t="action"]').click(); return false; } return true; } }], { wide: true, onOpen: ov => {
      ov.querySelector('.modal').classList.add('dp-modal');
      const montrer = k => { ov.querySelectorAll('.dp-tab').forEach(b => b.classList.toggle('on', b.dataset.t === k)); ov.querySelectorAll('.dp-p').forEach(p => { p.style.display = p.dataset.p === k ? '' : 'none'; }); };
      montrer(ong);
      ov.querySelectorAll('.dp-tab').forEach(b => b.onclick = () => montrer(b.dataset.t));
      // actions immédiates : on garde ce qui est saisi, on enregistre, puis on rouvre sur le même onglet
      const rouvrir = (fn, k) => async () => { const vv = lireTout(ov); apres = async () => { await enreg(vv); await fn(); App.render(); P.dossierProjet(id, k); }; ov.querySelector('[data-x]').click(); };
      ov.querySelector('[data-a4]').onclick = () => { const vv = lireTout(ov); apres = async () => { await enreg(vv); App.render(); P.ficheSyntheseProjet(id); }; ov.querySelector('[data-x]').click(); };
      ov.querySelector('[data-fiche]').onclick = () => { const vv = lireTout(ov); apres = async () => { await enreg(vv); App.render(); if (P.ficheProjet) P.ficheProjet(id); }; ov.querySelector('[data-x]').click(); };
      ov.querySelectorAll('[data-pj]').forEach(b => b.onclick = () => UI.attachments('projets_' + b.dataset.pj, id, r.nom + ' · ' + VOL.find(x => x.k === b.dataset.pj).nom));
      ov.querySelector('[data-jadd]').onclick = () => {
        const g = n => ov.querySelector(`[name="${n}"]`);
        if (U.isBlank(g('j_objet').value) && !g('j_montant').value) { UI.toast('Écris l’objet ou le montant', 'warn'); return; }
        const row = { projet: r.nom, date: g('j_date').value || U.iso(U.todayReal()), type: g('j_type').value, objet: g('j_objet').value || null, interlocuteur: g('j_inter').value || null, montant: g('j_montant').value ? U.n0(g('j_montant').value) : null, echeance: g('j_ech').value || null, fait: g('j_ech').value ? null : 'oui' };
        const ag = g('j_agenda').checked && row.echeance;
        rouvrir(async () => {
          await S.insert('projet_journal', row);
          if (ag) await S.insert('agenda', { date: row.echeance, titre: r.nom + ' : ' + (row.objet || row.type), type: 'Rendez-vous', participants: row.interlocuteur || null, statut: 'Prévu', note: 'Ajouté depuis le dossier du projet' });
          // un nouvel interlocuteur rejoint ceux du projet
          if (row.interlocuteur && !contacts(r.nom).some(c => meme(c.nom, row.interlocuteur))) { const c = S.all('contacts').find(x => meme(x.nom, row.interlocuteur)); await S.insert('projet_contacts', { projet: r.nom, nom: row.interlocuteur, fonction: c ? c.role || null : null, telephone: c ? c.telephone || null : null, email: c ? c.email || null : null }); }
        }, 'journal')();
      };
      ov.querySelectorAll('[data-jf]').forEach(b => b.onclick = rouvrir(() => S.update('projet_journal', Number(b.dataset.jf), { fait: 'oui' }), 'journal'));
      ov.querySelectorAll('[data-jx]').forEach(b => b.onclick = rouvrir(() => S.remove('projet_journal', Number(b.dataset.jx)), 'journal'));
      const cn = ov.querySelector('[name="c_nom"]');
      cn.onchange = () => { const c = S.all('contacts').find(x => meme(x.nom, cn.value)) || S.all('annuaire').find(x => meme(x.nom, cn.value)); if (!c) return; const set = (n, val) => { const x = ov.querySelector(`[name="${n}"]`); if (x && !x.value && val) x.value = val; }; set('c_fonction', c.role || c.fonction); set('c_tel', c.telephone || c.flotte || c.perso); set('c_mail', c.email); set('c_org', c.rubrique || c.direction); };
      ov.querySelector('[data-cadd]').onclick = () => {
        const g = n => ov.querySelector(`[name="${n}"]`).value;
        if (U.isBlank(g('c_nom'))) { UI.toast('Écris le nom', 'warn'); return; }
        rouvrir(() => S.insert('projet_contacts', { projet: r.nom, nom: g('c_nom'), fonction: g('c_fonction') || null, organisme: g('c_org') || null, telephone: g('c_tel') || null, email: g('c_mail') || null }), 'contacts')();
      };
      ov.querySelectorAll('[data-cx]').forEach(b => b.onclick = rouvrir(() => S.remove('projet_contacts', Number(b.dataset.cx)), 'contacts'));
      ov.querySelectorAll('[data-cver]').forEach(b => b.onclick = rouvrir(async () => { const c = S.get('projet_contacts', Number(b.dataset.cver)); if (c) await S.insert('contacts', { rubrique: c.organisme || 'Projets', nom: c.nom, role: c.fonction || null, telephone: c.telephone || null, email: c.email || null, note: 'Projet ' + r.nom }); UI.toast('Ajouté à la page Contacts', 'ok'); }, 'contacts'));
    } });
    if (apres) { await apres(); return; }
    if (v !== 'ok' || !vals) return;
    const n = await enreg(vals);
    UI.toast(n ? 'Dossier du projet enregistré' : 'Aucun changement', 'ok');
    App.render();
  };
  // La fiche du projet garde la date de la prochaine action à côté de l’action
  const fp0 = P.ficheProjet;
  if (fp0) P.ficheProjet = async function (id) {
    const t = setInterval(() => {
      const ov = [...document.querySelectorAll('.modal-ov')].pop(); if (!ov || !ov.querySelector('.fpe') || ov._dp) return;
      ov._dp = true; clearInterval(t);
      const p = S.get('projets', id); const ta = ov.querySelector('.fpe [name="prochaine_action"]');
      if (ta && p && !ov.querySelector('.fpe [name="date_action"]')) ta.closest('label').insertAdjacentHTML('afterend', `<label>Date de la prochaine action <input type="date" name="date_action" value="${esc(p.date_action || '')}"></label>`);
      const f = ov.querySelector('.modal-f');
      if (f && !f.querySelector('[data-dos]')) { const b = document.createElement('button'); b.className = 'btn'; b.dataset.dos = '1'; b.textContent = 'Dossier du projet'; b.onclick = () => { ov.querySelector('[data-x]').click(); setTimeout(() => P.dossierProjet(id), 50); }; f.prepend(b); }
    }, 40);
    setTimeout(() => clearInterval(t), 3000);
    return fp0.apply(this, arguments);
  };

  // ---------- Ce qui a bougé depuis le dernier point ----------
  P.bougeDepuis = function (C) {
    C = C || App.C; const d0 = C.dernierPoint === C.today ? C.dernierPoint - 7 : C.dernierPoint;
    const H = S.all('historique_projets');
    const dates = [...new Set(H.map(h => h.date_point).filter(Boolean))].filter(d => U.dn(d) !== null && U.dn(d) <= d0 + 0.5).sort();
    const ref = dates.length ? dates[dates.length - 1] : null;
    const KEYS = [['etape_commune', 'Permis de bâtir'], ['etape_minee', 'Autorisation'], ['etape_eies', 'EIES'], ['etape_eval', 'Évaluation de site'], ['point_bloquant', 'Point bloquant'], ['prochaine_action', 'Prochaine action']];
    const out = [];
    for (const o of C.projets.filter(x => x.row.nom && !x.veille)) {
      const r = o.row, h = ref ? H.find(x => x.date_point === ref && meme(x.projet, r.nom)) : null;
      const ch = [];
      if (h) KEYS.forEach(([k, l]) => { if (String(h[k] || '') !== String(r[k] || '') && !(U.isBlank(h[k]) && U.isBlank(r[k]))) ch.push(l + ' : ' + (h[k] ? h[k] : '—') + ' → ' + (r[k] ? r[k] : '—')); });
      journal(r.nom).filter(j => U.dn(j.date) !== null && U.dn(j.date) > d0).forEach(j => ch.push((j.type || 'Note') + ' le ' + fd(j.date) + (j.objet ? ' : ' + j.objet : '') + (j.montant ? ' (' + mt(+j.montant) + ' FCFA)' : '')));
      VOL.forEach(v => { ['depot_', 'obtenu_'].forEach(p => { const d = U.dn(r[p + v.k]); if (d !== null && d > d0) ch.push(v.nom + (p === 'depot_' ? ' déposé' : ' obtenu') + ' le ' + fd(d)); }); });
      S.all('devis').filter(d => meme(d.projet, r.nom)).forEach(d => { if (U.dn(d.date_envoi) > d0) ch.push('Devis envoyé le ' + fd(d.date_envoi) + ' (' + (d.prestation || '') + ')'); if (U.dn(d.bc_date) > d0) ch.push('BC reçu le ' + fd(d.bc_date) + ' (' + (d.prestation || '') + ')'); });
      if (ch.length) out.push({ o, ch });
    }
    return { depuis: ref ? U.dn(ref) : d0, ref, liste: out };
  };

  // Vue d’ensemble : indicateurs, ce qui a bougé, météo
  P.indicateursProjets = function (C) {
    const pr = C.projets.filter(o => o.row.nom && !o.veille);
    const S2 = pr.map(o => ({ o, s: P.suiviProjet(o) }));
    const delais = VOL.map(v => { const d = S2.map(x => x.s.vol.find(y => y.v.k === v.k)).filter(y => y && y.duree !== null).map(y => y.duree); return { v, n: d.length, moy: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null, att: num('delai_' + v.k, 60) }; });
    const dv = S.all('devis'); const bcOk = dv.filter(d => /bc obtenu/i.test(d.statut || '') || !U.isBlank(d.bc_num)).length;
    const fact = S2.reduce((t, x) => t + (x.s.df !== null ? x.s.mf : 0), 0), enc = S2.reduce((t, x) => t + x.s.encaisse, 0), frais = S2.reduce((t, x) => t + x.s.depenses, 0);
    const parClient = {}; S2.forEach(x => { if (x.s.resteDu) parClient[x.s.client] = (parClient[x.s.client] || 0) + x.s.resteDu; });
    const met = { green: 0, orange: 0, red: 0 }; pr.forEach(o => { const t = P.etatProjet(o).ton; if (t in met) met[t]++; });
    return { delais, taux: dv.length ? bcOk / dv.length : null, nDevis: dv.length, bcOk, fact, enc, frais, parClient, met };
  };
  const pv0 = P.projVue;
  if (pv0) P.projVue = function (box, C) {
    const out = pv0.apply(this, arguments);
    try {
      const I = P.indicateursProjets(C), B = P.bougeDepuis(C);
      const c = document.createElement('div'); c.className = 'card pv-ind';
      c.innerHTML = `<h2>${UI.lu('chart-column')} Indicateurs du suivi</h2>
        <div class="pv-ind-g">
          <div class="pv-ib"><small>Météo des projets</small><div class="pv-met">${P.meteo('green')} <b>${I.met.green}</b> ${P.meteo('orange')} <b>${I.met.orange}</b> ${P.meteo('red')} <b>${I.met.red}</b></div></div>
          <div class="pv-ib"><small>Taux devis → BC</small><b class="big">${I.taux === null ? '—' : Math.round(I.taux * 100) + ' %'}</b><span class="muted">${I.bcOk} BC pour ${I.nDevis} devis</span></div>
          <div class="pv-ib"><small>Facturé / encaissé</small><b class="big">${mt(I.enc)} / ${mt(I.fact)}</b><span class="muted">FCFA · frais engagés ${mt(I.frais)}</span></div>
          <div class="pv-ib"><small>Reste à encaisser par client</small>${Object.keys(I.parClient).length ? Object.entries(I.parClient).map(([k, v]) => `<div class="pv-cl"><span>${esc(k)}</span><b class="rouge">${mt(v)}</b></div>`).join('') : '<span class="muted">Rien en attente</span>'}</div>
        </div>
        <table class="evlist pv-dl"><thead><tr><th>Étude</th><th class="num">Délai moyen réel</th><th class="num">Délai attendu</th><th class="num">Dossiers mesurés</th></tr></thead><tbody>${I.delais.map(d => `<tr><td>${esc(d.v.long)}</td><td class="num ${d.moy !== null && d.moy > d.att ? 'rouge' : ''}">${d.moy === null ? '—' : d.moy + ' j'}</td><td class="num">${d.att} j</td><td class="num">${d.n}</td></tr>`).join('')}</tbody></table>`;
      const b = document.createElement('div'); b.className = 'card pv-bouge';
      b.innerHTML = `<h2>${UI.lu('history')} Ce qui a bougé depuis le point du ${esc(fd(B.depuis))} (${B.liste.length})</h2>${B.liste.length ? `<ul class="pv-bg">${B.liste.map(x => `<li><button class="linkbtn" data-dos="${x.o.id}">${esc(x.o.row.nom)}</button><ul>${x.ch.slice(0, 6).map(c => `<li>${esc(c)}</li>`).join('')}</ul></li>`).join('')}</ul>` : '<p class="muted">Rien de nouveau depuis le dernier point archivé.</p>'}`;
      const first = box.querySelector('.card'); if (first) { first.after(c); c.after(b); } else { box.prepend(b); box.prepend(c); }
      b.querySelectorAll('[data-dos]').forEach(x => x.onclick = () => P.dossierProjet(Number(x.dataset.dos)));
    } catch (e) { console.warn('vue projets', e); }
    return out;
  };

  // Impression du jeudi : section « Ce qui a bougé depuis le dernier point »
  const av0 = P.avancementHtml;
  if (av0) P.avancementHtml = function (C) {
    let h = av0.apply(this, arguments);
    try {
      const B = P.bougeDepuis(C);
      const sec = `<div class="sy-bloc"><h2>Ce qui a bougé depuis le point du ${esc(fd(B.depuis))} (${B.liste.length})</h2>${B.liste.length ? `<table class="sy-tb pa-tb pa-bg"><thead><tr><th>Projet</th><th>Changements</th></tr></thead><tbody>${B.liste.map(x => `<tr><td><b>${esc(x.o.row.nom)}</b><div>${P.meteo(P.etatProjet(x.o).ton)}</div></td><td>${x.ch.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table>` : '<p class="sy-vide">Rien de nouveau depuis le dernier point archivé.</p>'}</div>`;
      const i = h.indexOf('<h2>2. ') >= 0 ? h.indexOf('<h2>2. ') : h.indexOf('<h2 class="sp-saut">');
      h = i >= 0 ? h.slice(0, i) + sec + h.slice(i) : h.replace(/(<div class="sy-sig">)/, sec + '$1');
    } catch (e) { console.warn(e); }
    return h;
  };

  // ---------- Fiche synthèse A4 du projet (DG) ----------
  P.ficheSyntheseHtml = function (id) {
    const C = App.C, o = C.projets.find(x => x.id === id); if (!o) return '';
    const r = o.row, s = P.suiviProjet(o), et = P.etatProjet(o), T = C.today, O = P.syOutils;
    const pc = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
    const g = Math.max(0, Math.min(100, Math.round((o.global || 0) * 100))), M = METEO[et.ton] || METEO.green;
    const totDevis = s.devis.reduce((t, d) => t + (+d.montant || 0), 0);
    const bcRow = C.bc.find(b => b.row.projet && meme(b.row.projet, r.nom));
    const prest = VOL.filter(v => !U.isBlank(r[v.etape]) || r['depot_' + v.k]).map(v => v.nom).join(', ') || '—';
    const frise = P.frise(o, s);
    const B = P.bougeDepuis(C).liste.find(x => x.o.id === id);
    const qui = (s.contacts.find(c => /tradex|client/i.test((c.organisme || '') + ' ' + (c.fonction || ''))) || s.contacts[0] || {}).nom;
    const decisions = [];
    if (r.point_bloquant) decisions.push('Débloquer : ' + r.point_bloquant);
    if (bcRow && bcRow.aVerifier) decisions.push('Vérifier ' + bcRow.aVerifier + ' N° de BC avec le DG');
    s.vol.filter(v => v.retard > 0).forEach(v => decisions.push('Relance officielle ' + v.v.nom + ' (retard ' + v.retard + ' j)'));
    if (s.relPaie) decisions.push('Relance du paiement (' + s.relPaie + ' j après la facture)');
    const risques = et.raisons.filter(x => !/^Bloqué/.test(x));
    return `<div class="sy fs">
      <div class="fs-top"><img src="img/logo-dc.png" alt=""><div class="fs-tt"><div class="fs-t">${esc(r.nom)}</div><div class="fs-st">Client : <b>${esc(s.client)}</b> · Prestations : ${esc(prest)} · ${esc(S.param('bc_lieu', 'Douala'))}, le ${U.fmtDate(U.iso(U.todayReal()))}</div></div>
        <div class="fs-m" style="border-color:${M[1]}">${svg(M[2], M[1]).replace(/width="16" height="16"/, 'width="26" height="26"')}<b style="color:${M[1]}">${M[0]}</b></div>
        <div class="fs-g" title="Avancement"><svg viewBox="0 0 36 36" width="58" height="58"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e6e8eb" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="#dc1d24" stroke-width="4" stroke-dasharray="${(g * 97.4 / 100).toFixed(1)} 97.4" transform="rotate(-90 18 18)" stroke-linecap="round"/><text x="18" y="21" text-anchor="middle" font-size="9" font-weight="700" fill="#2f3236">${g}%</text></svg></div></div>
      <div class="fs-bloc fs-k" data-part="chiffres"><h3>Chiffres clés</h3><div class="fs-kk">
        ${O.carte('Devis', mt(totDevis), s.devis.length + ' devis')}${O.carte('BC', bcRow ? (bcRow.recus || 0) + ' reçu(s)' : 'aucun', bcRow ? esc(bcRow.situation || '') : '')}${O.carte('Facturé', s.df !== null ? mt(s.mf) : '—', s.df !== null ? 'le ' + fd(s.df) : 'pas encore')}${O.carte('Encaissé', mt(s.encaisse), s.paye ? 'payé' : '')}${O.carte('Reste dû', mt(s.resteDu), s.relPaie ? 'relancer' : '', s.resteDu ? 'red' : 'green')}</div></div>
      <div class="fs-bloc" data-part="frise"><h3>Frise des étapes</h3>${frise.length ? `<div class="fs-fr">${frise.slice(-9).map(x => `<div class="fs-fi fr-${x.c} ${x.d > T ? 'fr-fut' : ''}"><i></i><span class="fs-fd">${fd(x.d)}</span><b>${esc(x.t)}</b><small>${esc(x.s || '')}</small></div>`).join('')}</div>` : '<p class="sy-vide">Pas encore de dates (dépôts, devis, facture).</p>'}
        <table class="sy-tb fs-vt"><thead><tr><th>Étude</th><th>Étape</th><th>Déposé</th><th>Prévu</th><th>Obtenu</th><th>Écart</th><th>Avancement</th></tr></thead><tbody>${s.vol.filter(v => v.actif).map(v => `<tr><td><b>${esc(v.v.nom)}</b></td><td>${esc(r[v.v.etape] || '')}</td><td>${fd(v.dep)}</td><td>${fd(v.prevu)}</td><td>${fd(v.obt)}</td><td class="${v.retard || (v.duree !== null && v.duree > v.del) ? 'rouge' : ''}">${v.retard ? '+' + v.retard + ' j' : v.duree !== null ? (v.duree - v.del > 0 ? '+' : '') + (v.duree - v.del) + ' j' : '—'}</td><td>${pc(o[v.v.pct])}</td></tr>`).join('') || '<tr><td colspan="7">Aucune étude en cours.</td></tr>'}</tbody></table></div>
      <div class="fs-bloc fs-act" data-part="action"><h3>Prochaine action</h3><div class="fs-aq"><div><small>Quoi</small><b>${esc(r.prochaine_action || 'À définir')}</b></div><div><small>Qui</small><b>${esc(qui || 'AD')}</b></div><div><small>Quand</small><b class="${s.da !== null && s.da < T ? 'rouge' : ''}">${fd(r.date_action)}</b></div></div></div>
      <div class="fs-2">
        <div class="fs-bloc" data-part="decisions"><h3>Blocages, risques et décisions attendues</h3>${decisions.length || risques.length ? `<ul>${decisions.map(x => `<li class="fs-dec"><b>Décision :</b> ${esc(x)}</li>`).join('')}${risques.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="sy-vide">Aucun blocage.</p>'}</div>
        <div class="fs-bloc" data-part="pieces"><h3>Pièces du dossier</h3>${s.req.length ? s.req.map(q => `<div class="fs-pc"><b>${esc(q.v.nom)}</b> ${q.ok.length}/${q.liste.length}${q.manque.length ? `<div class="fs-mq">Manque : ${q.manque.map(esc).join(', ')}</div>` : '<div class="fs-okk">Complet</div>'}</div>`).join('') : '<p class="sy-vide">Aucune étude en cours.</p>'}</div>
      </div>
      <div class="fs-2">
        <div class="fs-bloc" data-part="relances"><h3>Dernières relances</h3>${(() => { const l = s.J.filter(j => /relance|appel|courrier|rendez/i.test(j.type || '')).slice(0, 3); return l.length ? `<ul>${l.map(j => `<li><b>${fd(j.date)}</b> · ${esc(j.type || '')}${j.objet ? ' : ' + esc(j.objet) : ''}${j.interlocuteur ? ' (' + esc(j.interlocuteur) + ')' : ''}</li>`).join('')}</ul>` : '<p class="sy-vide">Aucune relance notée.</p>'; })()}</div>
        <div class="fs-bloc" data-part="contacts"><h3>Interlocuteurs</h3>${s.contacts.length ? `<ul>${s.contacts.slice(0, 5).map(c => `<li><b>${esc(c.nom)}</b>${c.fonction ? ', ' + esc(c.fonction) : ''}${c.organisme ? ' · ' + esc(c.organisme) : ''}${c.telephone ? ' · ' + esc(c.telephone) : ''}</li>`).join('')}</ul>` : '<p class="sy-vide">Aucun interlocuteur noté.</p>'}</div>
      </div>
      <div class="fs-bloc fs-pied" data-part="bouge"><h3>Depuis le dernier point du jeudi</h3>${B ? `<ul>${B.ch.slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="sy-vide">Rien de nouveau.</p>'}</div>
      ${O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction'))}
    </div>`;
  };
  P.ficheSyntheseProjet = function (id) {
    const p = S.get('projets', id); if (!p) return;
    UI.printDoc('Fiche synthèse · ' + p.nom, P.ficheSyntheseHtml(id), true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'fs-print');
    if (P.fitA4) setTimeout(() => P.fitA4(), 60);
  };

  // ---------- Toutes les impressions : choisir les parties à imprimer ----------
  const conteneur = z => {
    let c = z.querySelector('.pbody') || z;
    for (let n = 0; n < 6; n++) {
      const kids = [...c.children].filter(k => !/^(STYLE|SCRIPT)$/.test(k.tagName));
      if (kids.length === 1) { c = kids[0]; continue; }
      const hs = c.querySelectorAll('h2, h3').length;
      const k = kids.find(x => x.querySelectorAll('h2, h3').length === hs && hs > 1);
      if (k && kids.filter(x => x !== k).every(x => !x.querySelector('h2, h3'))) { c = k; continue; }
      break;
    }
    return c;
  };
  const titre = el => { if (/^H[1-4]$/.test(el.tagName)) return el.textContent.trim(); const h = el.querySelector(':scope > h2, :scope > h3, :scope > h4, :scope > div > h2, :scope > div > h3'); return h ? h.textContent.trim() : ''; };
  const parties = z => {
    const c = conteneur(z); const groupes = []; let cur = null;
    for (const el of c.children) {
      if (/^(STYLE|SCRIPT)$/.test(el.tagName)) continue;
      const t = titre(el);
      if (t && (/^H[1-4]$/.test(el.tagName) || el.matches('.sy-bloc, .fs-bloc, .card, section, .fs-2'))) {
        if (el.matches('.fs-2')) { [...el.children].forEach(k => groupes.push({ t: titre(k) || 'Bloc', els: [k] })); cur = null; continue; }
        cur = { t, els: [el] }; groupes.push(cur); continue;
      }
      if (cur && !el.matches('.sy-sig, .sy-top, .fs-top')) cur.els.push(el);
      else groupes.push({ t: el.matches('.sy-sig') ? 'Signatures' : el.matches('.sy-top, .fs-top') ? 'En-tête' : el.matches('.sy-ks, .sy-auto') ? 'Cartes chiffrées' : '', els: [el] });
    }
    return groupes.filter(g => g.t);
  };
  const pr0 = window.print;
  window.print = function () {
    const r = pr0.apply(this, arguments);
    try {
      const ov = document.querySelector('.pv-ov'); if (!ov || ov._parts) return r; ov._parts = true;
      const z = ov.querySelector('#printzone'), side = ov.querySelector('.pv-side'); if (!z || !side) return r;
      const gs = parties(z); if (gs.length < 2) return r;
      const relancer = () => { const s = side.querySelector('[data-o]'); if (s) s.dispatchEvent(new Event('change')); };
      const box = document.createElement('details'); box.className = 'pv-lc pv-parts'; box.open = true;
      box.innerHTML = `<summary>${UI.lu('list-checks')} Parties à imprimer</summary><p class="pv-aide">Décoche ce que tu ne veux pas imprimer ni exporter.</p>
        <div class="pv-cols">${gs.map((g, i) => `<label class="pv-ck"><input type="checkbox" data-part="${i}" checked> ${esc(g.t.replace(/^\d+\.\s*/, '').slice(0, 60))}</label>`).join('')}</div>
        <div class="pv-lc-b"><button class="btn mini" data-ptout>Tout</button><button class="btn mini" data-prien>Rien</button></div>`;
      const ref = side.querySelector('.pv-lc') || side.querySelector('[data-print]');
      if (ref) ref.before(box); else side.appendChild(box);
      const appliquer = () => { box.querySelectorAll('[data-part]').forEach(c => gs[Number(c.dataset.part)].els.forEach(e => e.classList.toggle('pv-coff', !c.checked))); relancer(); };
      box.addEventListener('change', appliquer);
      box.querySelector('[data-ptout]').onclick = () => { box.querySelectorAll('[data-part]').forEach(c => { c.checked = true; }); appliquer(); };
      box.querySelector('[data-prien]').onclick = () => { box.querySelectorAll('[data-part]').forEach((c, i) => { c.checked = i === 0; }); appliquer(); };
    } catch (e) { console.warn('parties', e); }
    return r;
  };

  // Bouton « Fiche synthèse A4 » dans l’en-tête d’Études et projets (projet choisi dans une liste)
  const p0 = P.projets;
  P.projets = function (el, C) {
    const out = p0.apply(this, arguments);
    try {
      const hb = el.querySelector('.page-head .head-btns');
      if (hb && !hb.querySelector('[data-fsa4]')) {
        const b = document.createElement('button'); b.className = 'btn'; b.dataset.fsa4 = '1'; b.innerHTML = UI.lu('printer') + ' Fiche synthèse A4';
        b.onclick = async () => {
          const l = C.projets.filter(o => o.row.nom && !o.veille);
          const v = await UI.modal('Fiche synthèse A4', UI.formHtml([{ key: 'p', label: 'Projet', type: 'select', options: l.map(o => o.row.nom) }]), [{ label: 'Annuler', value: null }, { label: 'Préparer la fiche', value: 'form', primary: true }]);
          if (!v || !v.p) return; const o = l.find(x => x.row.nom === v.p); if (o) P.ficheSyntheseProjet(o.id);
        };
        const plus = hb.querySelector('.ph-plus, [data-plus]'); if (plus) hb.insertBefore(b, plus); else hb.appendChild(b);
      }
    } catch (e) { console.warn(e); }
    return out;
  };
})(window);

// Impressions sans modèle (11/11 09h19) : même présentation que « Imprimer (A4) » des Factures du siège et du PDG :
// logo et titre sur filet rouge, cartes chiffrées de la page, tableau à en-tête gris foncé et lignes alternées,
// nombre de lignes, signatures. Les impressions à modèle (BC, devis, mémos, fiches, avancement, rapport du mois) ne changent pas.
(function (G) {
  const UI = G.UI, U = G.U, S = G.S, App = G.App, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'impr_style_factures')) L.PARAMS.push({ cle: 'impr_style_factures', libelle: 'Impressions sans modèle : présentation des Factures (logo, cartes, tableau gris, signatures) (oui / non)', def: 'oui', type: 'text', groupe: 'Impressions' });
  const oui = () => !/^n/i.test(String(S.param('impr_style_factures', 'oui') || 'oui'));
  const cartes = () => {
    const ks = [...document.querySelectorAll('#main .page .kpis .kpi')].filter(k => k.offsetParent !== null).slice(0, 6);
    return ks.map(k => { const l = (k.querySelector('.kpi-l') || {}).textContent || '', v = (k.querySelector('.kpi-v') || {}).textContent || ''; const red = k.classList.contains('red'); return l && v ? `<div><span>${esc(l.trim())}</span><b class="${red ? 'red' : ''}">${esc(v.trim())}</b></div>` : ''; }).filter(Boolean);
  };
  const entete = (title, sous) => `<div class="fa-top"><img src="img/logo-dc.png" alt=""><div><div class="fa-t">${esc(String(title).toUpperCase())}</div><div class="fa-st">${sous}</div></div></div>`;
  const signatures = () => `<div class="fa-sig"><div>${esc(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'))}<br><br>………………………………</div><div>${esc(S.param('fa_sig2', 'Visa de la Direction'))}<br><br>………………………………</div></div>`;
  const pt0 = UI.printTable;
  UI.printTable = function (title, head, body, note) {
    if (!oui()) return pt0.apply(this, arguments);
    const keep = head.map((h, i) => body.some(r => !U.isBlank(r[i])));
    if (keep.some(k => !k) && keep.some(k => k)) { head = head.filter((h, i) => keep[i]); body = body.map(r => r.filter((v, i) => keep[i])); }
    const k = cartes();
    const sous = [note ? esc(note) : '', 'situation au ' + U.fmtDate(U.iso(U.todayReal())), body.length + ' ligne(s)'].filter(Boolean).join(' · ');
    const t = `<table class="fa-tab fa-gen ptab"><thead><tr><th class="c">N°</th>${head.map(h => `<th class="${h.num ? 'num' : ''}">${esc(h.label)}</th>`).join('')}</tr></thead><tbody>${body.map((r, n) => `<tr><td class="c">${n + 1}</td>${r.map((v, i) => `<td class="${head[i].num ? 'r' : ''}">${esc(v === null || v === undefined ? '' : String(v))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length + 1}">Aucune ligne à imprimer.</td></tr>`}</tbody></table>`;
    const html = `<div class="fa-a4 fa-gen-doc">${entete(title, sous)}${k.length ? `<div class="fa-k fa-k-gen" style="grid-template-columns:repeat(${Math.min(k.length, 6)},1fr)">${k.join('')}</div>` : ''}${t}<div class="fa-leg">${body.length} ligne(s) imprimée(s)${note ? ' · ' + esc(note) : ''}</div>${signatures()}</div>`;
    UI.printDoc(title, html, true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print');
  };
})(window);

// Barre de recherche reliée à toutes les données (11/11 11h09) : chaque table du logiciel est cherchée, sur tous ses
// champs (notes, numéros, montants, dates, pièces jointes…). L’index est refait à chaque frappe à partir des données en
// mémoire : une ligne ajoutée ou modifiée se trouve tout de suite. Les paramètres, listes et modèles ne sont pas cherchés.
(function (G) {
  const App = G.App, S = G.S, U = G.U, P = G.Pages;
  const SANS = new Set(['parametres', 'listes', 'modeles', 'journal_modifs', 'factures_paiements', 'acf_demandes', 'coupons_mois', 'historique_indicateurs']);
  const PAGE = { priorites: 'priorite', projets: 'projets', historique_projets: 'historique', bons_commande: 'bc', bc_prestations: 'bc', devis: 'bc', factures: 'factures', vehicules: 'parc', frais_pdg: 'pdg', periodes_pdg: 'pdg', versements: 'versements', engagements_bancaires: 'versements', taches: 'taches', dossiers: 'dossiers', contrats: 'contrats', stock_articles: 'stock', stock_mouvements: 'stock', contacts: 'contacts', annuaire: 'contacts', flotte: 'contacts', flotte_factures: 'contacts', prestataires: 'prestataires', prestataire_docs: 'prestataires', docs_pdg: 'docs_pdg', personnel: 'personnel', personnel_suivi: 'personnel', courrier: 'courrier', agenda: 'agenda', missions_pdg: 'agenda', carburant: 'carburant', entretien: 'carburant', dotations: 'dotations', dotations_mois: 'dotations', coupons_sorties: 'dotations', coupons_entrees: 'dotations', coupons_remises: 'dotations', notes_service: 'notes', epi_dotations: 'epi', epi_articles: 'epi', epi_mouvements: 'epi', acf_docs: 'acf', imprimantes: 'encres', encres_cartouches: 'encres', encres_mouvements: 'encres', imprimantes_maint: 'encres', encres_rapports: 'encres', parc_info: 'informatique', parc_info_suivi: 'informatique', achats_besoins: 'achats', achats_receptions: 'achats', achats_evaluations: 'achats', achats_inventaires: 'achats', achats_controles: 'achats', materiel_durable: 'achats', besoins_annuels: 'achats', demandes_fournitures: 'achats', equipements: 'maintenance', interventions: 'maintenance', extincteurs: 'maintenance', projet_journal: 'projets', projet_contacts: 'projets', indicateurs_suivi: 'indicateurs' };
  const NOM = { priorites: 'Priorité', projets: 'Projet', historique_projets: 'Point archivé', bons_commande: 'Bon de commande', bc_prestations: 'Prestation BC', devis: 'Devis', factures: 'Facture', vehicules: 'Véhicule', frais_pdg: 'Compte PDG', periodes_pdg: 'Période PDG', versements: 'Versement', engagements_bancaires: 'Engagement bancaire', taches: 'Tâche', dossiers: 'Dossier', contrats: 'Contrat', stock_articles: 'Article de stock', stock_mouvements: 'Mouvement de stock', contacts: 'Contact', annuaire: 'Annuaire', flotte: 'Flotte', flotte_factures: 'Facture Orange', prestataires: 'Prestataire', prestataire_docs: 'Document prestataire', docs_pdg: 'Document PDG', personnel: 'Personnel', personnel_suivi: 'Suivi du personnel', courrier: 'Courrier', agenda: 'Agenda', missions_pdg: 'Mission PDG', carburant: 'Carburant', entretien: 'Entretien véhicule', dotations: 'Coupons', dotations_mois: 'Coupons du mois', coupons_sorties: 'Sortie de coupons', coupons_entrees: 'Entrée de coupons', coupons_remises: 'Remise de coupons', notes_service: 'Note de service', epi_dotations: 'Dotation EPI', epi_articles: 'Article EPI', epi_mouvements: 'Mouvement EPI', acf_docs: 'ACF', imprimantes: 'Imprimante', encres_cartouches: 'Cartouche', encres_mouvements: 'Mouvement d’encre', imprimantes_maint: 'Maintenance imprimante', encres_rapports: 'Rapport encres', parc_info: 'Matériel informatique', parc_info_suivi: 'Suivi informatique', achats_besoins: 'Besoin d’achat', achats_receptions: 'Réception', achats_evaluations: 'Évaluation fournisseur', achats_inventaires: 'Inventaire', achats_controles: 'Contrôle achats', materiel_durable: 'Matériel durable', besoins_annuels: 'Besoin annuel', demandes_fournitures: 'Demande de fournitures', equipements: 'Équipement', interventions: 'Intervention', extincteurs: 'Extincteur', projet_journal: 'Journal du projet', projet_contacts: 'Interlocuteur du projet', indicateurs_suivi: 'Indicateur', pieces_jointes: 'Pièce jointe' };
  const LIB = ['nom', 'designation', 'libelle', 'objet', 'tache', 'titre', 'projet', 'ligne', 'fournisseur', 'article', 'prestataire', 'beneficiaire', 'equipement', 'marque', 'modele', 'reference', 'numero', 'immatriculation', 'code'];
  const texte = r => Object.entries(r).filter(([k, v]) => k !== 'id' && k !== 'ordre' && v !== null && v !== '' && typeof v !== 'object' && !/^(lignes|contenu|chemin)$/.test(k)).map(([, v]) => String(v).length > 400 ? String(v).slice(0, 400) : String(v)).join(' ');
  const pageOk = p => p && G.Pages && typeof G.Pages[p] === 'function';
  const idx0 = App.searchIndex;
  App.searchIndex = function () {
    const idx = idx0.apply(this, arguments);
    try {
      const vu = new Map(); idx.forEach(it => { if (it.table && it.id) vu.set(it.table + ':' + it.id, it); });
      const tables = Object.keys(S.tables || {});
      // pages de chaque table d’après l’index existant
      const pageDe = t => { if (pageOk(PAGE[t])) return PAGE[t]; const it = idx.find(x => x.table === t && pageOk(x.page)); return it ? it.page : null; };
      for (const t of tables) {
        if (SANS.has(t)) continue;
        const pg = t === 'pieces_jointes' ? null : pageDe(t);
        for (const r of S.all(t)) {
          const k = t + ':' + r.id, tx = texte(r);
          const it = vu.get(k);
          if (it) { it.txt += ' ' + U.norm(tx); continue; } // ligne déjà dans l’index : tous ses champs deviennent cherchables
          if (t === 'pieces_jointes') {
            const pt = String(r.table_name || '').replace(/_(pb|ai|eies|eval)$/, ''), cible = S.get(pt, r.row_id) || S.get(r.table_name, r.row_id);
            const lab = cible ? (LIB.map(f => cible[f]).find(v => !U.isBlank(v)) || '') : '';
            idx.push({ label: r.nom || 'Pièce jointe', detail: 'Pièce jointe' + (lab ? ' · ' + lab : '') + (NOM[pt] ? ' (' + NOM[pt] + ')' : ''), page: pageDe(pt) || 'recherche', table: S.get(pt, r.row_id) ? pt : null, id: S.get(pt, r.row_id) ? r.row_id : null, txt: U.norm((r.nom || '') + ' ' + lab + ' ' + (NOM[pt] || '')) });
            continue;
          }
          let lab = LIB.map(f => r[f]).find(v => !U.isBlank(v));
          if (U.isBlank(lab)) lab = Object.entries(r).filter(([f, v]) => f !== 'id' && f !== 'ordre' && typeof v === 'string' && v.trim() && !/^\d{4}-\d{2}-\d{2}/.test(v)).map(([, v]) => v)[0];
          if (U.isBlank(lab)) continue;
          const extra = ['date', 'statut', 'type', 'montant', 'projet', 'fournisseur', 'beneficiaire'].filter(f => !U.isBlank(r[f]) && String(r[f]) !== String(lab)).map(f => (/date/.test(f) && /^\d{4}-/.test(r[f]) ? U.fmtDate(r[f]) : f === 'montant' ? U.fmtNum(r[f]) + ' FCFA' : r[f])).slice(0, 3);
          idx.push({ label: String(lab), detail: (NOM[t] || t) + (extra.length ? ' · ' + extra.join(' · ') : ''), page: pg || 'recherche', table: pg ? t : null, id: pg ? r.id : null, txt: U.norm(lab + ' ' + (NOM[t] || t) + ' ' + tx), q: pg ? null : String(lab) });
        }
      }
    } catch (e) { console.warn('recherche', e); }
    return idx;
  };
  // Une ligne sans page à elle ouvre la page de résultats de la recherche
  const go0 = App.go;
  App.go = function (page, hl) { if (page === 'recherche' && hl === null && P && !P.rechercheQ) { const i = document.getElementById('q'); if (i && i.value) P.rechercheQ = i.value.trim(); } return go0.apply(this, arguments); };
})(window);

// Tableaux : la barre de défilement horizontale reste visible en bas de l’écran tant que le bas du tableau est caché
// (11/11 11h09). La barre verticale est celle du tableau, toujours à droite.
(function (G) {
  const App = G.App, UI = G.UI;
  const main = () => document.getElementById('main');
  const poser = () => {
    const m = main(); if (!m) return;
    m.querySelectorAll('.grid-wrap > .grid-scroll').forEach(sc => {
      let hb = sc.nextElementSibling && sc.nextElementSibling.classList.contains('gs-hbar') ? sc.nextElementSibling : null;
      const deborde = sc.scrollWidth > sc.clientWidth + 2;
      if (!deborde) { if (hb) hb.remove(); return; }
      if (!hb) {
        hb = document.createElement('div'); hb.className = 'gs-hbar'; hb.setAttribute('aria-hidden', 'true'); hb.innerHTML = '<div></div>';
        sc.after(hb);
        let lock = false;
        hb.addEventListener('scroll', () => { if (lock) { lock = false; return; } lock = true; sc.scrollLeft = hb.scrollLeft; }, { passive: true });
        sc.addEventListener('scroll', () => { if (Math.abs(hb.scrollLeft - sc.scrollLeft) < 1) return; lock = true; hb.scrollLeft = sc.scrollLeft; }, { passive: true });
      }
      hb.firstElementChild.style.width = sc.scrollWidth + 'px';
      hb.style.width = sc.clientWidth + 'px';
      hb.scrollLeft = sc.scrollLeft;
    });
    voir();
  };
  // la barre n’apparaît que si la vraie barre du tableau est sous le bas de l’écran
  const voir = () => {
    const m = main(); if (!m) return; const mb = m.getBoundingClientRect().bottom;
    m.querySelectorAll('.gs-hbar').forEach(hb => { const sc = hb.previousElementSibling; if (!sc) return; const r = sc.getBoundingClientRect(); hb.classList.toggle('on', r.bottom > mb - 2 && r.top < mb - 60); });
  };
  let raf = 0;
  document.addEventListener('scroll', e => { if (e.target && e.target.id === 'main' && !raf) raf = requestAnimationFrame(() => { raf = 0; voir(); }); }, { passive: true, capture: true });
  const fg0 = App.fitGrids;
  if (fg0) App.fitGrids = function () { const r = fg0.apply(this, arguments); try { poser(); } catch (e) { /* */ } return r; };
  const g0 = UI.grid;
  UI.grid = function () { const r = g0.apply(this, arguments); setTimeout(() => { try { poser(); } catch (e) { /* */ } }, 30); return r; };
  addEventListener('resize', () => setTimeout(poser, 80));
})(window);

// Boutons de ligne épinglés (11/11 11h12) : la colonne des boutons (Fiche, Dossier, Projet, veille, ouvrir,
// pièce jointe, corbeille) reste figée à droite dans tous les tableaux, visible quand le tableau défile sur le côté.
// Une épingle dans l’en-tête de la colonne la détache ou la rattache. Réglage « boutons_ligne_epingles » (oui par défaut).
(function (G) {
  const App = G.App, S = G.S, UI = G.UI, L = G.L;
  const CLE = 'boutons_ligne_epingles';
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === CLE)) L.PARAMS.push({ cle: CLE, libelle: 'Tableaux : garder les boutons de ligne (Fiche, Dossier, pièce jointe, corbeille…) épinglés à droite pendant le défilement (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const on = () => { try { return !/^n/i.test(String(S.param(CLE, 'oui') || 'oui')); } catch (e) { return true; } };
  const poser = () => {
    const e = on();
    document.documentElement.classList.toggle('act-libre', !e);
    const m = document.getElementById('main'); if (!m) return;
    for (const th of m.querySelectorAll('table.grid th.act')) {
      let b = th.querySelector('.act-pin');
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'act-pin';
        b.innerHTML = UI.lu('pin');
        b.onclick = async ev => {
          ev.stopPropagation(); ev.preventDefault();
          const avant = on(); await S.setParam(CLE, avant ? 'non' : 'oui');
          const y = m.scrollTop; App.render(); m.scrollTop = y;
          UI.toast && UI.toast(avant ? 'Boutons de ligne détachés' : 'Boutons de ligne épinglés à droite');
        };
        th.insertBefore(b, th.firstChild);
      }
      b.classList.toggle('on', e);
      b.title = e ? 'Épinglé : les boutons de ligne restent visibles à droite. Clic pour détacher.' : 'Détaché : clic pour épingler les boutons de ligne à droite.';
    }
  };
  if (App && App.render && !App.render._actPin) {
    const r0 = App.render; App.render = function () { const x = r0.apply(this, arguments); try { poser(); } catch (e) { } return x; }; App.render._actPin = true;
  }
  if (App && App.fitGrids && !App.fitGrids._actPin) {
    const f0 = App.fitGrids; App.fitGrids = function () { const x = f0.apply(this, arguments); try { poser(); } catch (e) { } return x; }; App.fitGrids._actPin = true;
  }
  if (UI && UI.grid && !UI.grid._actPin) {
    const g0 = UI.grid; UI.grid = function () { const x = g0.apply(this, arguments); setTimeout(() => { try { poser(); } catch (e) { } }, 0); return x; }; UI.grid._actPin = true;
  }
})(window);

// Filtres des cartes (11/11 16h22 : « tous les projets disparaissent ») : un clic sur une carte montre exactement
// les lignes qu’elle compte. Avant d’appliquer la carte, on efface le texte tapé dans « Filtrer ce tableau » et le statut
// choisi dans la liste (sinon les deux filtres s’additionnent et le tableau paraît vide). Dans Études et projets,
// le filtre d’une carte passe aussi avant « seulement les projets concernés » et montre les terminés si besoin.
(function (G) {
  const App = G.App, UI = G.UI, P = G.Pages;
  document.addEventListener('click', e => {
    const k = e.target && e.target.closest && e.target.closest('#main .kpis .kpi');
    if (!k || !(k.classList.contains('link') || k.classList.contains('pi-k') || k.onclick)) return;
    try {
      document.querySelectorAll('#main .grid-wrap[data-grid]').forEach(w => {
        const st = UI.gridState.get(w.dataset.grid); if (st) { st.q = ''; st.status = ''; }
      });
      if (App.page === 'projets') { const st = UI.gridState.get('projets'); if (st) { st.q = ''; st.status = ''; } }
    } catch (er) { /* */ }
  }, true);
  if (P.projets && !P.projets._carteFiltre) {
    const p0 = P.projets;
    P.projets = function () {
      const fl = P.gridFiltre && P.gridFiltre.projets; const only = P.etudesOnly;
      if (fl) P.etudesOnly = false;
      try { return p0.apply(this, arguments); } finally { if (fl) P.etudesOnly = only; }
    };
    P.projets._carteFiltre = true;
  }
})(window);
