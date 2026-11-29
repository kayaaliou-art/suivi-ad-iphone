// Version 1 (suite) : plusieurs postes, journal des modifications, pages réservées.
// - Réseau local : un « poste principal » garde la base, les « postes reliés » l’utilisent (réglage dans Paramètres).
//   Chaque écran se met à jour seul quand un autre poste modifie quelque chose (op « sync », toutes les 3 secondes).
// - Journal des modifications : qui a changé quoi, et quand (écrit par la base, voir Database.Journal.cs).
//   L’administrateur voit les nouveautés à sa connexion ; page « Journal des modifications » dans Système.
// - Pages réservées : l’administrateur choisit les pages cachées à tous les utilisateurs ou à un utilisateur.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;

  // ================= Réglages (valeurs de départ ; Paramètres les remplace) =================
  const PRM = [
    { cle: 'reseau_intervalle', libelle: 'Réseau : délai entre deux mises à jour automatiques de l’écran (secondes)', def: 3, type: 'number', aide: 'Plusieurs postes : chaque écran va chercher les changements des autres postes à ce rythme.' },
    { cle: 'reseau_avis', libelle: 'Réseau : afficher un message quand un autre poste a modifié (1 = oui, 0 = non)', def: 1, type: 'number' },
    { cle: 'acces_message', libelle: 'Pages réservées : message montré à l’utilisateur', def: 'Cette page est réservée. Demande l’accès à l’administrateur.', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); return d && d.type === 'number' ? S.paramNum(k, d.def) : S.param(k, d ? d.def : ''); };

  // ================= Noms lisibles des tables et page où les retrouver =================
  P.TABLES_PAGES = {
    parametres: ['Paramètres', 'parametres'], listes: ['Listes de choix', 'parametres'], priorites: ['Priorité absolue', 'priorite'],
    projets: ['Projets', 'projets'], historique_projets: ['Historique des points', 'historique'], bons_commande: ['Bons de commande', 'bc'], bc_prestations: ['Prestations des BC', 'bc'],
    factures: ['Factures', 'factures'], factures_paiements: ['Paiements des factures', 'factures'], flotte_factures: ['Factures flotte', 'factures'],
    vehicules: ['Véhicules', 'parc'], acf_demandes: ['ACF', 'parc'], acf_docs: ['Documents ACF', 'parc'], carburant: ['Carburant', 'parc'], entretien: ['Entretien véhicules', 'parc'],
    frais_pdg: ['Compte PDG', 'pdg'], periodes_pdg: ['Périodes du compte PDG', 'pdg'], missions_pdg: ['Missions du PDG', 'pdg'],
    engagements_bancaires: ['Engagements bancaires', 'versements'], versements: ['Versements', 'versements'],
    taches: ['Tâches récurrentes', 'taches'], dossiers: ['Dossiers', 'dossiers'], contrats: ['Contrats', 'contrats'],
    stock_articles: ['Articles du stock', 'stock'], stock_mouvements: ['Entrées et sorties de stock', 'stock'],
    contacts: ['Contacts', 'contacts'], annuaire: ['Annuaire', 'contacts'], flotte: ['Flotte DC', 'flotte'],
    indicateurs_suivi: ['Indicateurs', 'indicateurs'], historique_indicateurs: ['Historique des indicateurs', 'indicateurs'],
    pieces_jointes: ['Pièces jointes', null], prestataires: ['Prestataires', 'prestataires'], prestataire_docs: ['Documents prestataires', 'prestataires'], devis: ['Devis', 'prestataires'],
    docs_pdg: ['Docs Important', 'docs_pdg'], personnel: ['Chauffeurs et personnel', 'personnel'], personnel_suivi: ['Suivi du personnel', 'personnel'],
    courrier: ['Courrier', 'courrier'], agenda: ['Agenda PDG', 'agenda'], notes_service: ['Notes de service', 'notes_service'],
    dotations: ['Dotations carburant', 'dotations'], dotations_mois: ['Dotations du mois', 'dotations'], coupons_entrees: ['Entrées de coupons', 'dotations'], coupons_sorties: ['Sorties de coupons', 'dotations'], coupons_mois: ['Coupons du mois', 'dotations'], coupons_remises: ['Remises de coupons', 'dotations'],
    epi_dotations: ['Dotations EPI', 'epi'], epi_articles: ['Articles EPI', 'epi'], epi_mouvements: ['Mouvements EPI', 'epi'], modeles: ['Modèles', 'parametres'],
    imprimantes: ['Imprimantes', 'encres'], encres_cartouches: ['Cartouches', 'encres'], encres_mouvements: ['Mouvements d’encre', 'encres'], imprimantes_maint: ['Maintenance imprimantes', 'encres'], encres_rapports: ['Rapports encres', 'encres'],
    parc_info: ['Parc informatique', 'informatique'], parc_info_suivi: ['Suivi du parc informatique', 'informatique'],
    achats_besoins: ['Besoins (achats)', 'achats'], achats_receptions: ['Réceptions', 'achats'], achats_evaluations: ['Évaluation fournisseurs', 'achats'], achats_inventaires: ['Inventaires', 'achats'], achats_controles: ['Contrôles de fin de mois', 'achats'], materiel_durable: ['Matériel durable', 'achats'],
    besoins_annuels: ['Besoins annuels', 'achats'], demandes_fournitures: ['Demandes de fournitures', 'achats'], '*': ['Toute la base', null]
  };
  P.nomTable = t => (P.TABLES_PAGES[t] || [String(t || '').replace(/_/g, ' ')])[0];
  P.pageTable = t => (P.TABLES_PAGES[t] || [])[1] || null;
  const nomChamp = k => { const s = String(k || '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

  // ================= Pages réservées =================
  const lireListe = cle => { try { const v = S.param(cle, ''); const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  P.pagesCachees = function (user) {
    const s = new Set(lireListe('acces_pages:*'));
    if (user) lireListe('acces_pages:' + user).forEach(x => s.add(x));
    // Poste relié (version utilisateur réseau ou poste connecté au PC admin) : colonne « Utilisateurs réseau »
    if (App._authSt && App._authSt.reseau) lireListe('acces_pages:@reseau').forEach(x => s.add(x));
    s.delete('accueil');
    return s;
  };
  P.pageInterdite = function (id) {
    if (!id || id === 'accueil' || !P.estUtilisateur || !P.estUtilisateur()) return false;
    return P.pagesCachees(App.session && App.session.user).has(id);
  };
  const pageDuHash = () => (location.hash.replace(/^#\//, '') || 'accueil').split('?')[0];
  // Menu : les pages cachées disparaissent, et les domaines devenus vides aussi
  const rn0 = App.renderNav;
  App.renderNav = function () {
    const r = rn0.apply(this, arguments);
    try {
      const nav = document.getElementById('nav');
      const cacheJournal = P.estUtilisateur && P.estUtilisateur();
      nav.querySelectorAll('.nav-i[data-id]').forEach(a => { if (P.pageInterdite(a.dataset.id) || (a.dataset.id === 'journal' && cacheJournal)) a.remove(); });
      nav.querySelectorAll('.nav-sec').forEach(sec => { if (!sec.querySelector('.nav-i')) sec.remove(); });
    } catch (e) { console.warn('Menu réservé', e); }
    return r;
  };
  const go0 = App.go;
  App.go = function (page) {
    if (P.pageInterdite(page)) { UI.toast(prm('acces_message'), 'err'); return; }
    return go0.apply(App, arguments);
  };
  // Urgences : on ne montre pas à l’utilisateur ce qui vient d’une page cachée
  const comp0 = L.compute;
  L.compute = function () {
    const C = comp0.apply(this, arguments);
    try {
      if (P.estUtilisateur && P.estUtilisateur() && P.pagesCachees(App.session.user).size && C.events) {
        C.events = C.events.filter(e => !P.pageInterdite(e.page));
        C.nbUrgences = C.events.filter(e => e.urgent).length;
        C.nbPriorites = C.events.filter(e => e.priorite).length;
      }
    } catch (e) { console.warn('Urgences réservées', e); }
    return C;
  };

  // ================= Page « Journal des modifications » =================
  const sys = App.MENU.find(g => g._id === 'Système' || g.group === 'Système') || App.MENU[App.MENU.length - 1];
  // Journal des modifications retiré le 03/11 (il bloquait la suppression et l’import) : plus d’entrée dans le menu.
  P.jf = { utilisateur: '', poste: '', table: '', action: '', du: '', au: '', q: '' };
  const ACTIONS = { Ajout: 'green', Modification: 'blue', Suppression: 'red', Vidage: 'orange' };
  P.journalDetails = function (r) {
    let d; try { d = JSON.parse(r.details || '{}'); } catch (e) { return esc(r.details || ''); }
    if (d && d.lignes) return `<b>${d.lignes} lignes</b>${d.exemples ? ' <span class="muted">(' + esc(d.exemples) + '…)</span>' : ''}`;
    const out = [];
    for (const [k, v] of Object.entries(d || {})) {
      if (k === 'note') { out.push(`<i>${esc(v)}</i>`); continue; }
      if (Array.isArray(v)) out.push(`<span class="jm-ch"><b>${esc(nomChamp(k))}</b> : <s>${esc(v[0] || 'vide')}</s> → ${esc(v[1] || 'vide')}</span>`);
      else if (r.action !== 'Ajout' || out.length < 6) out.push(`<span class="jm-ch"><b>${esc(nomChamp(k))}</b> : ${esc(v)}</span>`);
    }
    return out.join('');
  };
  const detailsTexte = r => { const div = document.createElement('div'); div.innerHTML = P.journalDetails(r); return div.textContent; };
  const fmtDT = d => d ? U.fmtDate(String(d).slice(0, 10)) + ' ' + String(d).slice(11, 16) : '';
  const isoJour = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  P.journalLignes = function (rows, opts) {
    opts = opts || {};
    return `<table class="evlist jm-t"><thead><tr><th>Date</th><th>Utilisateur</th>${opts.sansPoste ? '' : '<th>Poste</th>'}<th>Action</th><th>Page</th><th>Élément</th><th>Détail</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-jr="${i}" class="${P.pageTable(r.table_nom) && r.ligne_id ? 'link' : ''}"><td class="nowrap">${esc(fmtDT(r.date))}</td><td><b>${esc(r.utilisateur || '—')}</b></td>${opts.sansPoste ? '' : `<td class="muted">${esc(r.poste || '')}</td>`}<td><span class="pill ${ACTIONS[r.action] || 'grey'}">${esc(r.action)}</span></td><td>${esc(P.nomTable(r.table_nom))}</td><td>${esc(r.libelle || '')}</td><td class="jm-d">${P.journalDetails(r)}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">Aucune modification pour ces critères.</td></tr>`}</tbody></table>`;
  };
  const ouvrirLigne = r => { const pg = P.pageTable(r.table_nom); if (!pg) return; if (P.pageInterdite(pg)) return UI.toast(prm('acces_message'), 'err'); App.go(pg, r.ligne_id ? { table: r.table_nom, id: r.ligne_id } : null); };

  P.journal = function (el) {
    if (P.estUtilisateur && P.estUtilisateur() && Date.now() >= (App.adminJusqua || 0)) {
      P.head(el, 'Journal des modifications', 'Qui a changé quoi, et quand');
      const c = P.card(el, '', 'lock-card');
      c.innerHTML = `${UI.lu('lock-keyhole')}<h3>Réservé à l’administrateur</h3><p>Le journal montre toutes les modifications faites par les utilisateurs. Tape le mot de passe d’un administrateur pour l’ouvrir.</p><button class="btn primary" id="jadm">Ouvrir avec le mot de passe</button>`;
      c.querySelector('#jadm').onclick = async () => { if (await P.demanderAdmin('Journal des modifications')) App.render(); };
      return;
    }
    const f = P.jf;
    P.head(el, 'Journal des modifications', 'Qui a changé quoi, et quand, sur tous les postes', [
      { label: 'Exporter (Excel)', run: () => P.journalExporter() },
      { label: '🖨 Imprimer', run: () => P.journalImprimer() }
    ]);
    const kp = P.section(el, 'tiles jm-kpi');
    const filt = P.section(el, 'jm-f');
    const corps = P.section(el, 'jm-corps');
    corps.innerHTML = '<p class="muted">Lecture du journal…</p>';
    const tile = (label, n, sub, k, tone) => `<div class="tile ${tone || ''}" data-jk="${k}"><div class="t-l">${esc(label)}</div><div class="t-v">${n}</div><div class="t-s">${esc(sub)}</div></div>`;
    (async () => {
      let tous, auj, sem, sup;
      try {
        [tous, auj, sem, sup] = await Promise.all([
          API.call({ op: 'journal', limit: 3000 }),
          API.call({ op: 'journal', du: isoJour(0), limit: 1 }),
          API.call({ op: 'journal', du: isoJour(6), limit: 1 }),
          API.call({ op: 'journal', action: 'Suppression', du: isoJour(29), limit: 1 })
        ]);
      } catch (e) { corps.innerHTML = `<p class="redtext">Lecture impossible : ${esc(e.message || e)}</p>`; return; }
      const users = [...new Set(tous.rows.map(r => r.utilisateur).filter(Boolean))].sort();
      const postes = [...new Set(tous.rows.map(r => r.poste).filter(Boolean))].sort();
      const tables = [...new Set(tous.rows.map(r => r.table_nom).filter(Boolean))].sort((a, b) => P.nomTable(a).localeCompare(P.nomTable(b), 'fr'));
      const u7 = new Set(tous.rows.filter(r => String(r.date) >= isoJour(6)).map(r => r.utilisateur)).size;
      kp.innerHTML = tile('Aujourd’hui', auj.total, 'modifications', 'auj') + tile('7 derniers jours', sem.total, 'modifications', 'sem') + tile('Utilisateurs actifs', u7, 'sur 7 jours', 'sem') + tile('Suppressions', sup.total, '30 derniers jours', 'sup', sup.total ? 'orange' : '') + tile('Total gardé', tous.total, 'conservé ' + (prm('journal_jours') > 0 ? prm('journal_jours') + ' jours' : 'sans limite'), 'tout');
      kp.querySelectorAll('[data-jk]').forEach(t => t.onclick = () => {
        const k = t.dataset.jk; Object.assign(f, { utilisateur: '', poste: '', table: '', action: '', q: '', au: '' });
        f.du = k === 'auj' ? isoJour(0) : k === 'sem' ? isoJour(6) : k === 'sup' ? isoJour(29) : '';
        if (k === 'sup') f.action = 'Suppression';
        App.render();
      });
      const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
      filt.innerHTML = `<div class="jm-bar">
        <label>Utilisateur <select data-jf="utilisateur">${opt('', 'Tous', f.utilisateur)}${users.map(u => opt(u, u, f.utilisateur)).join('')}</select></label>
        <label>Poste <select data-jf="poste">${opt('', 'Tous', f.poste)}${postes.map(u => opt(u, u, f.poste)).join('')}</select></label>
        <label>Page <select data-jf="table">${opt('', 'Toutes', f.table)}${tables.map(t => opt(t, P.nomTable(t), f.table)).join('')}</select></label>
        <label>Action <select data-jf="action">${opt('', 'Toutes', f.action)}${Object.keys(ACTIONS).map(a => opt(a, a, f.action)).join('')}</select></label>
        <label>Du <input type="date" data-jf="du" value="${esc(f.du)}"></label>
        <label>Au <input type="date" data-jf="au" value="${esc(f.au)}"></label>
        <label class="jm-q">Chercher <input type="search" data-jf="q" value="${esc(f.q)}" placeholder="nom, montant, champ…"></label>
        <button class="btn" data-jraz>${UI.lu('rotate-ccw')} Tout voir</button></div>`;
      filt.querySelectorAll('[data-jf]').forEach(i => i.onchange = () => { f[i.dataset.jf] = i.value; App.render(); });
      filt.querySelector('[data-jraz]').onclick = () => { Object.keys(f).forEach(k => { f[k] = ''; }); App.render(); };
      let res;
      try { res = await API.call(Object.assign({ op: 'journal', limit: 1000 }, f)); }
      catch (e) { corps.innerHTML = `<p class="redtext">${esc(e.message || e)}</p>`; return; }
      P._jRows = res.rows;
      corps.innerHTML = `<p class="help">${res.total} modification(s)${res.total > res.rows.length ? ', les ' + res.rows.length + ' plus récentes affichées (affine avec les filtres)' : ''}. Clique une ligne pour ouvrir l’élément dans sa page.</p><div class="grid-scroll jm-scroll">${P.journalLignes(res.rows)}</div>`;
      corps.querySelectorAll('[data-jr]').forEach(tr => tr.onclick = () => ouvrirLigne(res.rows[Number(tr.dataset.jr)]));
      // L’admin a vu ce qui est affiché : la fenêtre d’arrivée ne le remontrera pas
      if (App.session && App.session.user && !P.estUtilisateur()) S.setParamCalme('journal_vu:' + App.session.user, String(res.max), 'Journal vu par ' + App.session.user).catch(() => { });
    })();
  };
  P.journalExporter = async function () {
    const rows = P._jRows || [];
    const aoa = [['Date', 'Utilisateur', 'Poste', 'Action', 'Page', 'Élément', 'Détail']].concat(rows.map(r => [fmtDT(r.date), r.utilisateur || '', r.poste || '', r.action, P.nomTable(r.table_nom), r.libelle || '', detailsTexte(r)]));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 17 }, { wch: 16 }, { wch: 16 }, { wch: 13 }, { wch: 24 }, { wch: 30 }, { wch: 80 }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Journal');
    await G.Exporter.save(wb, 'Journal des modifications ' + U.iso(U.todayReal()) + '.xlsx');
  };
  P.journalImprimer = function () {
    const rows = P._jRows || [];
    UI.printDoc('Journal des modifications', `<p>Imprimé le ${esc(U.fmtDate(U.iso(U.todayReal())))} · ${rows.length} ligne(s)</p>` + P.journalLignes(rows), true);
  };

  // ================= Fenêtre d’arrivée de l’administrateur =================
  let vuPour = null;
  P.journalArrivee = async function (force) {
    return; // journal retiré
    const s = App.session || {};
    if (!s.secured || s.role !== 'admin' || !s.user) return;
    if (!force && vuPour === s.user) return;
    if (document.querySelector('.modal-ov')) return; // une autre fenêtre est ouverte : on réessaie au prochain affichage
    vuPour = s.user;
    const dernier = Number(S.param('journal_vu:' + s.user, 0)) || 0;
    let res;
    try { res = await API.call({ op: 'journal', depuis: dernier, sauf: s.user, du: dernier ? '' : isoJour(6), limit: Math.max(5, prm('journal_popup_max')) }); }
    catch (e) { return; }
    if (!res.total) { if (res.max > dernier) S.setParamCalme('journal_vu:' + s.user, String(res.max), 'Journal vu par ' + s.user).catch(() => { }); return; }
    const parU = {}; for (const r of res.rows) parU[r.utilisateur || '—'] = (parU[r.utilisateur || '—'] || 0) + 1;
    const v = await UI.modal('Modifications des utilisateurs', `<p><b>${res.total}</b> modification(s) depuis ta dernière visite du journal${dernier ? '' : ' (7 derniers jours)'} : ${Object.entries(parU).map(([u, n]) => `<b>${esc(u)}</b> ${n}`).join(' · ')}.</p><div class="grid-scroll jm-pop">${P.journalLignes(res.rows, { sansPoste: false })}</div>${res.total > res.rows.length ? `<p class="help">et ${res.total - res.rows.length} autre(s) dans le journal.</p>` : ''}`,
      [{ label: 'Vu', value: 'vu' }, { label: 'Ouvrir le journal', value: 'go', primary: true }], {
        wide: true, onOpen: ov => ov.querySelectorAll('[data-jr]').forEach(tr => tr.onclick = () => { ov.querySelector('[data-x]') && ov.querySelector('[data-x]').click(); ouvrirLigne(res.rows[Number(tr.dataset.jr)]); })
      });
    if (v === 'vu' || v === 'go') await S.setParamCalme('journal_vu:' + s.user, String(res.max), 'Journal vu par ' + s.user).catch(() => { });
    if (v === 'go') { Object.keys(P.jf).forEach(k => { P.jf[k] = ''; }); App.go('journal'); }
  };

  // ================= Rendu : page cachée, cartes cachées, fenêtre d’arrivée =================
  const rd0 = App.render;
  App.render = function () {
    if (P.pageInterdite(pageDuHash())) { UI.toast(prm('acces_message'), 'err'); history.replaceState(null, '', '#/accueil'); }
    const out = rd0.apply(this, arguments);
    try {
      if (P.estUtilisateur && P.estUtilisateur()) {
        const cach = P.pagesCachees(App.session.user);
        if (cach.size) document.querySelectorAll('#main [data-go]').forEach(x => { if (cach.has(x.dataset.go)) x.remove(); });
      }
      if (App.session && App.session.role === 'admin' && vuPour !== App.session.user && !App.locked && S.schema) setTimeout(() => P.journalArrivee(), 1200);
      if (App.session && App.session.user !== vuPour && App.session.role !== 'admin') vuPour = null;
    } catch (e) { console.warn(e); }
    return out;
  };
  const lock0 = App.lock;
  if (lock0) App.lock = function () { vuPour = null; return lock0.apply(this, arguments); };

  // ================= Session fermée par le poste principal (il a redémarré) : on se reconnecte =================
  const call0 = API.call;
  let relog = false;
  API.call = function (op) {
    return call0.apply(this, arguments).catch(e => {
      if (/^Session fermée/.test(e && e.message || '') && App.session && App.session.secured && !App.locked && !relog && App.lock) {
        relog = true; UI.toast('Le poste principal a redémarré : reconnecte-toi.', 'info');
        Promise.resolve(App.lock()).finally(() => { relog = false; });
      }
      throw e;
    });
  };

  // ================= Mise à jour automatique entre postes =================
  const R = { info: null, timer: null, attente: false, horsLigne: false, avisT: 0, encours: false };
  P.reseau = R;
  const enSaisie = () => {
    const a = document.activeElement;
    if (document.querySelector('.modal-ov')) return true;
    return !!(a && a !== document.body && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable) && a.closest('#main'));
  };
  const planifier = () => {
    clearTimeout(R.timer);
    if (!R.info || R.info.mode === 'seul') return;
    R.timer = setTimeout(P.reseauTour, Math.max(1, prm('reseau_intervalle')) * 1000);
  };
  const montrer = () => { if (enSaisie()) { R.attente = true; return; } R.attente = false; S.changed('*'); };
  P.reseauAppliquer = function (changes) {
    let n = 0; const qui = new Set();
    for (const c of changes) {
      const T = S.tables[c.t]; if (!T) continue;
      n++; if (c.u || c.p) qui.add((c.u || '?') + (c.p ? ' (' + c.p + ')' : ''));
      if (c.k === 'ins') { const ex = T.find(r => r.id === c.id); if (ex) Object.assign(ex, c.row || {}); else T.push(Object.assign({}, c.row || { id: c.id })); }
      else if (c.k === 'upd') { const ex = T.find(r => r.id === c.id); if (ex) Object.assign(ex, c.row || {}); }
      else if (c.k === 'del') S.tables[c.t] = T.filter(r => r.id !== c.id);
      else if (c.k === 'clr') S.tables[c.t] = [];
    }
    if (!n) return 0;
    if (prm('reseau_avis') && Date.now() - R.avisT > 20000) { R.avisT = Date.now(); UI.toast('Mis à jour : modifié par ' + [...qui].slice(0, 3).join(', '), 'info'); }
    montrer();
    return n;
  };
  P.reseauTour = async function () {
    if (R.encours) return planifier();
    if (App.locked || !S.schema || typeof S.rev !== 'number') return planifier();
    if (R.attente && !enSaisie()) montrer();
    R.encours = true;
    try {
      const r = await API.call({ op: 'sync', since: S.rev });
      if (R.horsLigne) { R.horsLigne = false; document.body.classList.remove('hors-ligne'); UI.toast('Poste principal de nouveau joignable', 'ok'); }
      if (r.reset || (r.changes || []).some(c => c.k === 'reset')) {
        if (enSaisie()) { R.attente = true; }
        else { await S.load(); App.render(); UI.toast('Données relues depuis le poste principal', 'info'); }
      } else {
        if (r.changes && r.changes.length) P.reseauAppliquer(r.changes);
        S.rev = r.rev;
      }
    } catch (e) {
      if (!R.horsLigne) { R.horsLigne = true; document.body.classList.add('hors-ligne'); UI.toast('Poste principal injoignable : les modifications ne sont plus partagées. ' + (e.message || e), 'err'); }
    } finally { R.encours = false; }
    planifier();
  };
  document.addEventListener('focusout', () => { if (R.attente) setTimeout(() => { if (R.attente && !enSaisie()) montrer(); }, 300); });
  P.reseauDemarrer = async function () {
    try { R.info = await API.call({ op: 'reseauInfo' }); } catch (e) { R.info = null; }
    const b = document.getElementById('reseau-ind');
    if (b) b.remove();
    if (R.info && R.info.mode !== 'seul') {
      const top = document.getElementById('user');
      if (top && top.parentElement) {
        const i = document.createElement('span'); i.id = 'reseau-ind'; i.className = 'reseau-ind';
        i.title = R.info.mode === 'principal' ? 'Poste principal : la base est partagée sur le réseau' : 'Poste relié au poste principal ' + R.info.serveur;
        i.innerHTML = UI.lu('network') + ' ' + (R.info.mode === 'principal' ? 'Principal' : 'Relié');
        i.onclick = () => App.go('reseau');
        top.parentElement.insertBefore(i, top);
      }
    }
    planifier();
  };
  const sr0 = App.startRappels;
  App.startRappels = function () { const r = sr0 ? sr0.apply(this, arguments) : undefined; P.reseauDemarrer(); return r; };

  // ================= Paramètres : onglet « Réseau et accès » =================
  P.cardReseau = function (el) {
    const c = P.card(el, 'Plusieurs postes sur le réseau local');
    c.insertAdjacentHTML('beforeend', '<p class="muted rs-wait">Lecture du réglage…</p>');
    const admin = async quoi => !P.demanderAdmin || await P.demanderAdmin(quoi);
    // Enregistre le réglage puis propose de redémarrer
    const appliquer = async (op, texte) => {
      try {
        const r = await API.call(Object.assign({ op: 'reseauSave', port: 47800 }, op));
        if (!r.restart) { UI.toast('Réglage enregistré', 'ok'); App.render(); return; }
        const v = await UI.modal('Redémarrer le logiciel', `<p>${texte}</p><p>Le logiciel doit redémarrer pour l’appliquer.</p>`, [{ label: 'Plus tard', value: null }, { label: 'Redémarrer maintenant', value: 'go', primary: true }]);
        if (v === 'go') await API.call({ op: 'restartApp' });
      } catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    // Adresse IP de ce PC : automatique (donnée par la box) ou fixe (adresse proposée, modifiable)
    P.reseauChoisirIp = async (titre) => {
      let inf;
      try { inf = await API.call({ op: 'ipInfo' }); } catch (e) { UI.toast(e.message || String(e), 'err'); return null; }
      const ca = inf.carte;
      if (!ca) { UI.toast('Aucune carte réseau active sur ce PC', 'err'); return null; }
      const fixeAvant = !ca.dhcp;
      const r = await UI.modal(titre || 'Adresse IP de ce PC', `<p>Les autres postes se connectent à ce PC par son adresse IP. Carte réseau : <b>${esc(ca.nom)}</b>, adresse actuelle <b>${esc(ca.ip)}</b> (${ca.dhcp ? 'automatique' : 'fixe'}).</p>
        <div class="rs-adr">
          <label><input type="radio" name="ipm" value="fixe" ${fixeAvant || !inf.ipFixe ? 'checked' : ''}> <b>Adresse fixe</b> (conseillé) : <input type="text" name="ipv" value="${esc(inf.ipFixe || ca.ip)}"> <small class="muted">adresse proposée, modifiable</small></label>
          <label><input type="radio" name="ipm" value="auto" ${!fixeAvant && inf.ipFixe ? 'checked' : ''}> <b>Adresse automatique</b> (donnée par la box ; les postes reliés retrouvent quand même ce PC)</label>
        </div>
        <p class="help">L’adresse fixe garde toujours la même adresse : les utilisateurs peuvent la taper pour se connecter directement. Windows demande une autorisation (compte administrateur Windows). Masque ${esc(ca.masque)}, passerelle ${esc(ca.passerelle || '—')}${ca.dns && ca.dns.length ? ', DNS ' + esc(ca.dns.join(', ')) : ''} : gardés tels quels.</p>`,
        [{ label: 'Annuler', value: null }, { label: 'Valider', value: 'ok', primary: true, validate: ov => { const m = ov.querySelector('[name="ipm"]:checked').value; if (m === 'fixe' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(ov.querySelector('[name="ipv"]').value.trim())) { UI.toast('Adresse IP invalide (ex. 192.168.1.10)', 'err'); return false; } P._ipChoix = { mode: m, ip: ov.querySelector('[name="ipv"]').value.trim() }; return true; } }]);
      if (r !== 'ok' || !P._ipChoix) return null;
      const ch = P._ipChoix; P._ipChoix = null;
      const change = ch.mode === 'fixe' ? (ca.dhcp || ch.ip !== ca.ip) : !ca.dhcp;
      if (!change) return ch;
      try { UI.toast('Autorisation Windows demandée pour changer l’adresse…', 'info'); await API.call({ op: 'ipFixer', ip: ch.mode === 'fixe' ? ch.ip : '' }); UI.toast(ch.mode === 'fixe' ? 'Adresse fixe : ' + ch.ip : 'Adresse automatique remise', 'ok'); return ch; }
      catch (e) { UI.toast(e.message || String(e), 'err'); return null; }
    };
    P.reseauActiver = async () => {
      if (!(await admin('Activer le partage'))) return;
      const ch = await P.reseauChoisirIp('Activer le partage : adresse IP de ce PC');
      if (!ch) return;
      await appliquer({ mode: 'principal', auto: true }, (ch.mode === 'fixe' ? 'Adresse de ce PC : <b>' + esc(ch.ip) + '</b> (fixe). Les utilisateurs peuvent la taper dans « Travailler en réseau ».</p><p>' : '') + 'Le partage est activé : cet ordinateur devient le <b>poste principal</b>. Les autres postes du réseau le trouveront tout seuls.</p><p>Au redémarrage, Windows peut demander d’autoriser le logiciel sur le réseau : choisis <b>Réseaux privés</b> puis <b>Autoriser</b>. Ce poste doit rester allumé, logiciel ouvert (il peut être réduit).');
    };
    P.reseauRelier = async p => {
      if (!(await P.reseauChoixBase(p.poste || p.adresse))) return;
      await appliquer({ mode: 'relie', serveur: p.adresse, port: Number(p.port) || 47800, idPrincipal: p.id || '', auto: true }, `Ce poste va utiliser la base de <b>${esc(p.poste || p.adresse)}</b>. Sa propre base reste rangée dans son dossier, sans être effacée.`);
    };
    P.reseauChercher = async (zone, discret) => {
      zone.innerHTML = `<p class="muted">${UI.lu('wifi')} Recherche du PC admin sur le réseau…</p>`;
      let l = [];
      try { l = await API.call({ op: 'reseauChercher' }); } catch (e) { zone.innerHTML = `<p class="redtext">${esc(e.message || e)}</p>`; return; }
      if (!document.body.contains(zone)) return;
      if (!l.length && discret) { zone.innerHTML = `<p class="muted">Aucun PC admin ne partage sa base pour l’instant. Dès que l’admin active le partage, il apparaît ici (bouton ci-dessus pour chercher de nouveau).</p>`; return; }
      if (!l.length) { zone.innerHTML = `<p class="redtext">Aucun poste principal trouvé.</p><p class="help">Vérifie que le partage est activé sur le poste principal, que le logiciel y est ouvert et que les deux ordinateurs sont sur le même réseau. Sinon, tape son adresse IP dans « Travailler en réseau ».</p>`; return; }
      zone.innerHTML = `<table class="evlist"><thead><tr><th>PC admin (partage activé)</th><th>Adresse IP</th><th>Version</th><th></th></tr></thead><tbody>${l.map((p, k) => `<tr><td><b>${esc(p.poste || '?')}</b>${p.code ? ' <span class="pill orange">code demandé</span>' : ''}</td><td>${esc(p.adresse)}</td><td class="muted">${esc(p.versionTexte || '')}</td><td><button class="btn primary" data-rs-cx="${k}">${UI.lu('network')} Se connecter</button></td></tr>`).join('')}</tbody></table>`;
      zone.querySelectorAll('[data-rs-cx]').forEach(b => b.onclick = async () => {
        const p = l[Number(b.dataset.rsCx)];
        if (p.code) { UI.toast('Ce poste principal demande un code réseau : tape-le dans « Réglages avancés », avec son adresse.', 'info'); c.querySelector('details.rs-av').open = true; c.querySelector('[name="serveur"]').value = p.adresse; return; }
        P.reseauRelier(p);
      });
    };
    (async () => {
      let i;
      try { i = await API.call({ op: 'reseauInfo' }); } catch (e) { c.querySelector('.rs-wait').textContent = 'Réglage illisible : ' + (e.message || e); return; }
      c.querySelector('.rs-wait').remove();
      const etat = i.mode === 'seul' ? '<span class="pill grey">Poste seul</span>' : (i.enLigne ? '<span class="pill green">En service</span>' : '<span class="pill red">Hors service</span>');
      let haut = '';
      if (i.mode === 'seul') {
        haut = `<div class="rs-choix">
          <div class="rs-gros"><h3>${UI.lu('network')} Partager la base de ce poste</h3><p>Cet ordinateur devient le poste principal. Les autres postes du réseau le trouvent et s’y connectent en un clic.</p><button class="btn primary" data-rs-on>${UI.lu('network')} Activer le partage</button></div>
          <div class="rs-gros"><h3>${UI.lu('monitor')} Travailler en réseau</h3><p>Ce PC utilise la base du PC admin (poste principal). Le logiciel le cherche sur le réseau, ou tape son adresse IP.</p><button class="btn primary" data-rs-find>${UI.lu('wifi')} Trouver le PC admin et se connecter</button>
            <div class="rs-direct"><span>ou adresse IP du PC admin :</span> <input type="text" name="ipadmin" placeholder="ex. 192.168.1.10"> <button class="btn" data-rs-direct>${UI.lu('network')} Se connecter</button></div><div class="rs-trouve"></div></div></div>`;
      } else if (i.mode === 'principal') {
        haut = `<div class="rs-gros on"><h3>${UI.lu('network')} Partage activé ${etat}</h3><p>Les autres postes trouvent ce poste tout seuls (« Rechercher et se connecter » sur chacun). Adresse IP de ce PC : <b>${esc((i.adresses || []).join(' ou ') || 'inconnue')}</b>${i.ipFixe ? ' (fixe)' : ' (automatique)'}, port ${i.port} : les utilisateurs peuvent la taper dans « Travailler en réseau ». <button class="mini" data-rs-ip>${UI.lu('pencil')} Changer l’adresse IP</button></p>${i.erreur ? `<p class="redtext">${esc(i.erreur)}</p>` : ''}
          ${i.pareFeu === true ? `<p class="help">${UI.lu('shield-check')} Pare-feu Windows ouvert pour le réseau local.</p>` : `<p class="${i.pareFeu === false ? 'redtext' : 'help'}">${i.pareFeu === false ? 'Pare-feu Windows fermé : les autres PC ne peuvent pas joindre ce poste.' : 'Si les autres PC ne trouvent pas ce poste, ouvre le pare-feu Windows.'} <button class="btn primary" data-rs-pf>${UI.lu('shield-check')} Ouvrir le pare-feu Windows</button></p>`}
          <h4>Postes connectés</h4><table class="evlist"><thead><tr><th>Utilisateur</th><th>Poste</th><th>Adresse</th><th>Dernier échange</th></tr></thead><tbody>${(i.postes || []).map(p => `<tr><td><b>${esc(p.user || '—')}</b></td><td>${esc(p.poste)}</td><td class="muted">${esc(p.adresse)}</td><td>${p.actif ? '<span class="pill green">en ligne</span> ' : ''}${esc(p.vu)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun poste relié pour l’instant.</td></tr>'}</tbody></table>
          <p><button class="btn" data-rs-off>${UI.lu('rotate-ccw')} Arrêter le partage</button></p></div>`;
      } else {
        haut = `<div class="rs-gros on"><h3>${UI.lu('monitor')} Relié au poste principal ${etat}</h3><p>Poste principal : <b>${esc(i.serveur || '?')}</b>, port ${i.port}. Les mises à jour du logiciel installées sur le poste principal sont proposées ici au démarrage.</p>
          <div class="rs-adr"><b>Adresse du poste principal :</b>
            <label><input type="radio" name="rsauto" value="1" ${i.auto ? 'checked' : ''}> Automatique (retrouvée à chaque démarrage, même si elle change)</label>
            <label><input type="radio" name="rsauto" value="0" ${i.auto ? '' : 'checked'}> Fixe : <input type="text" name="adrfixe" value="${esc(i.serveur || '')}" placeholder="ex. 192.168.1.10"></label>
            <button class="btn" data-rs-adr>${UI.lu('save')} Enregistrer</button></div>
          ${i.reseauSeul ? '<p class="help">Version utilisateur réseau : ce PC n’a pas de base à lui. Il travaille toujours sur la base du PC admin, avec les pages et les droits choisis par l’admin.</p>' : `<p><button class="btn" data-rs-off>${UI.lu('rotate-ccw')} Se déconnecter (repasser en poste seul)</button></p>`}</div>`;
      }
      c.insertAdjacentHTML('beforeend', `<div class="rs-etat"><div>${UI.lu('monitor')} <b>${esc(i.poste)}</b> <span class="muted">(ordinateur ${esc(i.machine)}${i.version ? ', version ' + esc(i.version) : ''})</span></div></div>${haut}
        <details class="rs-av"><summary>Réglages avancés (adresse tapée à la main, port, code réseau, nom du poste)</summary>
        <div class="rs-champs">
          <label>Mode <select name="rsmode">${[['seul', 'Poste seul'], ['principal', 'Poste principal'], ['relie', 'Poste relié']].filter(m => !i.reseauSeul || m[0] === 'relie').map(m => `<option value="${m[0]}" ${m[0] === i.mode ? 'selected' : ''}>${m[1]}</option>`).join('')}</select></label>
          <label>Adresse du poste principal (poste relié) <input type="text" name="serveur" value="${esc(i.serveur || '')}" placeholder="vide = automatique"></label>
          <label>Port <input type="number" name="port" min="1024" max="65535" value="${i.port || 47800}"></label>
          <label>Code réseau (facultatif, le même sur tous les postes) <input type="password" name="code" autocomplete="new-password" placeholder="${i.codeDefini ? 'code choisi : laisse vide pour le garder' : 'aucun'}"></label>
          ${i.codeDefini ? '<label class="rs-l"><input type="checkbox" name="sansCode"> Retirer le code réseau</label>' : ''}
          <label>Nom de ce poste dans le journal <input type="text" name="nomPoste" value="${esc(i.nomPoste || '')}" placeholder="${esc(i.machine)}"></label>
        </div>
        <p class="help">Sans code, les échanges sont quand même chiffrés (clé neuve à chaque connexion) et chacun se connecte avec son compte. Le code réseau ajoute une protection : un ordinateur qui ne le connaît pas ne peut pas se connecter. Il n’est jamais affiché ni écrit en clair.</p>
        <p><button class="btn" data-rs-test>${UI.lu('wifi')} Tester la connexion</button> <button class="btn primary" data-rs-save>${UI.lu('save')} Enregistrer</button> <span class="rs-msg"></span></p></details>
        <p><button class="btn" data-rs-guide>${UI.lu('circle-help')} Guide de mise en réseau</button></p>`);
      const pf = c.querySelector('[data-rs-pf]');
      if (pf) pf.onclick = async () => { pf.disabled = true; try { const r = await API.call({ op: 'pareFeu' }); UI.toast(r && r.ok ? 'Pare-feu Windows ouvert : les autres PC du réseau peuvent se connecter.' : 'Pare-feu non ouvert : accepte la demande de Windows (compte administrateur de ce PC).', r && r.ok ? 'ok' : 'err'); if (r && r.ok) pf.closest('p').innerHTML = 'Pare-feu Windows ouvert pour le réseau local.'; } catch (e) { UI.toast(String(e.message || e), 'err'); } pf.disabled = false; };
      const msg = (t, k) => { const m = c.querySelector('.rs-msg'); m.className = 'rs-msg ' + (k || ''); m.textContent = t; };
      const val = n => { const x = c.querySelector(`[name="${n}"]`); return x ? (x.type === 'checkbox' ? x.checked : x.value) : ''; };
      const q = s => c.querySelector(s);
      if (q('[data-rs-on]')) q('[data-rs-on]').onclick = () => P.reseauActiver();
      if (q('[data-rs-find]')) q('[data-rs-find]').onclick = () => P.reseauChercher(q('.rs-trouve'));
      // Le PC admin apparaît tout seul dans « Travailler en réseau » dès que son partage est activé
      if (q('.rs-trouve') && i.mode === 'seul') P.reseauChercher(q('.rs-trouve'), true);
      if (q('[data-rs-direct]')) q('[data-rs-direct]').onclick = async () => {
        const ip = String(val('ipadmin')).trim();
        if (!ip) return UI.toast('Tape l’adresse IP du PC admin', 'err');
        const z = q('.rs-trouve'); z.innerHTML = '<p class="muted">Connexion…</p>';
        let r;
        try { r = await API.call({ op: 'reseauTest', serveur: ip, port: 47800 }); z.innerHTML = `<p class="greentext">PC admin trouvé : ${esc(r.poste || ip)}.</p>`; }
        catch (e) { z.innerHTML = `<p class="redtext">${esc(e.message || e)}</p>`; return; }
          if (!(await P.reseauChoixBase(r.poste || ip))) return;
        appliquer({ mode: 'relie', serveur: ip, port: 47800, auto: false }, 'Ce poste va utiliser la base du PC admin <b>' + esc(ip) + '</b> (adresse fixe). Sa propre base reste rangée dans son dossier, sans être effacée.');
      };
      if (q('[data-rs-ip]')) q('[data-rs-ip]').onclick = async () => { if (await admin('Adresse IP')) { await P.reseauChoisirIp(); App.render(); } };
      if (q('[data-rs-off]')) q('[data-rs-off]').onclick = async () => { if (i.mode !== 'principal' || await admin('Arrêter le partage')) appliquer({ mode: 'seul' }, 'Ce poste repasse en <b>poste seul</b>.' + (i.mode === 'principal' ? ' Les postes reliés ne pourront plus se connecter.' : ' Il retrouve sa propre base.')); };
      if (q('[data-rs-adr]')) q('[data-rs-adr]').onclick = async () => {
        const auto = (q('[name="rsauto"]:checked') || {}).value !== '0';
        if (!auto && !String(val('adrfixe')).trim()) return UI.toast('Tape l’adresse fixe du poste principal', 'err');
        appliquer({ mode: 'relie', auto, serveur: auto ? i.serveur : String(val('adrfixe')).trim(), port: i.port, idPrincipal: i.idPrincipal }, auto ? 'Adresse automatique : le poste principal sera retrouvé à chaque démarrage.' : 'Adresse fixe : ' + esc(val('adrfixe')) + '.');
      };
      q('[data-rs-guide]').onclick = () => P.reseauGuide();
      q('[data-rs-test]').onclick = async () => {
        msg('Test en cours…');
        try { const r = await API.call({ op: 'reseauTest', serveur: String(val('serveur')).trim(), port: Number(val('port')) || 47800, code: val('code'), sansCode: !!val('sansCode') }); msg('Connexion réussie avec « ' + (r.poste || '?') + ' » (' + r.ms + ' ms).', 'greentext'); }
        catch (e) { msg(e.message || String(e), 'redtext'); }
      };
      q('[data-rs-save]').onclick = async () => {
        const m = val('rsmode'), srv = String(val('serveur')).trim();
        if ((m === 'principal' || i.mode === 'principal') && !(await admin('Partage de la base'))) return;
        if (m === 'relie' && i.mode !== 'relie' && !(await P.reseauChoixBase(srv || 'PC admin'))) return;
        appliquer({ mode: m, port: Number(val('port')) || 47800, serveur: srv, auto: !srv, code: val('code'), sansCode: !!val('sansCode'), nomPoste: val('nomPoste') }, 'Réglage réseau enregistré.');
      };
    })();
  };

  P.reseauGuide = function () {
    const html = `<div class="rs-guide">
      <p>Un seul ordinateur garde la base : le <b>poste principal</b> (en général celui de l’AD). Les autres sont des <b>postes reliés</b> : ils lisent et modifient la même base, et chaque écran se met à jour tout seul en quelques secondes.</p>
      <h3>1. Sur le poste principal : un clic</h3><ol><li>Paramètres › Réseau et accès › <b>Activer le partage</b>. Choisis l’adresse IP de ce PC : <b>fixe</b> (le logiciel propose l’adresse actuelle, tu peux la changer ; Windows demande l’accord administrateur) ou <b>automatique</b>. Puis Redémarrer.</li><li>Windows demande d’autoriser le logiciel : coche <b>Réseaux privés</b>, puis Autoriser.</li><li>Ce poste reste allumé, logiciel ouvert (il peut être réduit).</li></ol>
      <h3>2. Sur chaque autre poste : un clic</h3><ol><li>Au démarrage, le logiciel trouve tout seul le poste principal et propose de s’y connecter : réponds <b>Oui</b>.</li><li>Ou bien : Système › <b>Partage réseau</b> (sans mot de passe administrateur), bloc <b>Travailler en réseau</b> : le PC admin qui partage y apparaît tout seul, clique « Se connecter ». Si le PC admin a une adresse fixe, tu peux aussi la taper et te connecter directement.</li><li>Chacun se connecte ensuite avec son propre compte (créé par l’admin sur le poste principal, page Sécurité).</li></ol>
      <h3>Version utilisateur réseau</h3><p>Sur le PC d’un utilisateur, installe <b>TableauDeBordAD-Setup-utilisateur.exe</b> : ce PC n’a pas de base à lui. Il trouve le PC admin tout seul (ou demande son adresse IP), puis l’écran de connexion s’ouvre.</p>
      <h3>Connexion sur un poste relié</h3><p><b>Utilisateur</b> : tape ton nom d’utilisateur (créé par l’admin) et laisse le mot de passe vide. <b>Administrateur</b> : nom et mot de passe, accès complet. L’admin choisit les pages de chacun dans « Pages réservées » (colonne « Utilisateurs réseau »), puis « Appliquer aux utilisateurs ».</p>
      <h3>Ta base et la base principale</h3><p>En se reliant, le logiciel demande : <b>utiliser la base principale</b>, ou <b>fusionner ta base avec elle</b> (ce qui manque est ajouté, rien n’est effacé).</p>
      <h3>Adresse automatique ou fixe</h3><p>Par défaut, le poste relié retrouve le poste principal à chaque démarrage, même si son adresse change. Avec une adresse fixe sur le PC admin (choisie à l’activation ou avec « Changer l’adresse IP »), les postes reliés peuvent s’y connecter directement.</p>
      <h3>Mises à jour</h3><p>Installe la nouvelle version sur le poste principal. Au démarrage suivant, chaque poste relié propose de se mettre à jour : réponds Oui, garde « Conserver mes données ».</p>
      <h3>Ce qu’il faut savoir</h3><ul><li>Les échanges sont chiffrés. Un code réseau peut être ajouté dans « Réglages avancés » pour plus de protection (le même sur tous les postes).</li><li>Les sauvegardes automatiques se font sur le poste principal.</li><li>Restaurer une sauvegarde, mettre ou retirer la protection : sur le poste principal.</li><li>Les pièces jointes restent sur le poste principal ; un poste relié en ouvre une copie.</li><li>Si le poste principal ne répond plus, un message s’affiche ; rien n’est perdu de ce qui était déjà enregistré.</li><li>Pour arrêter : « Arrêter le partage » sur le principal, « Se déconnecter » sur les autres.</li></ul>
      <h3>En cas de souci</h3><ul><li>« Aucun poste principal trouvé » : vérifie qu’il est allumé, logiciel ouvert, partage activé, et que les deux ordinateurs sont sur le même réseau. Sinon, tape son adresse dans « Travailler en réseau ».</li><li>Les autres PC ne trouvent pas ce poste : sur le poste principal, clique « Ouvrir le pare-feu Windows » (dans « Partage activé ») et accepte la demande de Windows. Le logiciel est alors autorisé pour le réseau local seulement.</li><li>« L’heure est trop différente » : règle la date et l’heure de Windows sur les deux postes.</li></ul></div>`;
    UI.modal('Guide : plusieurs postes sur le réseau local', html, [{ label: 'Imprimer', value: 'print' }, { label: 'Fermer', value: null, primary: true }], { wide: true })
      .then(v => { if (v === 'print') UI.printDoc('Guide : plusieurs postes sur le réseau local', html, true); });
  };

  P.cardAcces = function (el) {
    const c = P.card(el, 'Pages réservées');
    const users = (P.secUsers || []).filter(u => u.role !== 'admin');
    const cols = [{ k: '*', nom: 'Tous les utilisateurs' }, { k: '@reseau', nom: 'Utilisateurs réseau (postes reliés)' }].concat(users.map(u => ({ k: u.name, nom: u.name })));
    const cache = Object.fromEntries(cols.map(x => [x.k, new Set(lireListe('acces_pages:' + x.k))]));
    const lignes = [];
    App.MENU.forEach(g => g.items.forEach(it => { if (it[0] !== 'accueil') lignes.push({ id: it[0], nom: it[1], g: g.group || '' }); }));
    c.innerHTML += `<p class="help">Coche les pages que l’utilisateur <b>peut ouvrir</b>. Décoche pour cacher une page : elle disparaît de son menu, de ses urgences et des cartes de l’accueil. L’administrateur voit toujours tout. Une page cachée à « Tous les utilisateurs » l’est pour chacun. La colonne « Utilisateurs réseau » vaut pour tout utilisateur connecté depuis un autre PC (version utilisateur réseau ou poste relié). Clique « Appliquer aux utilisateurs » pour enregistrer.</p>
      ${users.length ? '' : `<p class="help">${P.secUsers ? 'Aucun compte utilisateur (non administrateur) pour l’instant : crée-les dans la page Sécurité.' : 'Les comptes s’affichent après le mot de passe administrateur.'} La colonne « Tous les utilisateurs » marche déjà.</p>`}
      <div class="grid-scroll ac-scroll"><table class="evlist ac-t"><thead><tr><th>Domaine</th><th>Page</th>${cols.map(x => `<th class="ac-c">${esc(x.nom)}</th>`).join('')}</tr></thead><tbody>${lignes.map(l => `<tr><td class="muted">${esc(l.g)}</td><td>${esc(l.nom)}</td>${cols.map(x => { const toutCache = x.k !== '*' && cache['*'].has(l.id); return `<td class="ac-c"><input type="checkbox" data-ac-u="${esc(x.k)}" data-ac-p="${esc(l.id)}" ${cache[x.k].has(l.id) || toutCache ? '' : 'checked'} ${toutCache ? 'disabled title="Cachée à tous les utilisateurs"' : ''}></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p><button class="btn primary" data-ac-save>${UI.lu('save')} Appliquer aux utilisateurs</button> <button class="btn" data-ac-all>${UI.lu('eye')} Tout ouvrir à tous</button></p>`;
    const enreg = async (vider) => {
      if (P.demanderAdmin && !(await P.demanderAdmin('Pages réservées'))) return;
      const list = cols.map(x => {
        const caches = vider ? [] : [...c.querySelectorAll(`[data-ac-u="${CSS.escape(x.k)}"]`)].filter(i => !i.checked && !i.disabled).map(i => i.dataset.acP);
        return ['acces_pages:' + x.k, caches.length ? JSON.stringify(caches) : '', 'Pages cachées : ' + x.nom];
      });
      try { await S.setParams(list); UI.toast(vider ? 'Toutes les pages sont ouvertes' : 'Accès appliqués aux utilisateurs', 'ok'); App.render(); }
      catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    c.querySelector('[data-ac-save]').onclick = () => enreg(false);
    c.querySelector('[data-ac-all]').onclick = () => enreg(true);
  };

  P.cardJournalReglages = function (el) {
    const c = P.card(el, 'Journal des modifications');
    c.innerHTML += `<p class="help">Chaque ajout, modification ou suppression est noté avec la date, l’utilisateur et le poste. Les durées et exclusions se règlent dans l’onglet Réglages (lignes « Journal »). L’administrateur voit les nouveautés à sa connexion.</p>
      <p><button class="btn primary" data-jgo>${UI.lu('history')} Ouvrir le journal</button> <button class="btn" data-jpurge>${UI.lu('trash-2')} Retirer les lignes de plus de… jours</button></p>`;
    c.querySelector('[data-jgo]').onclick = () => App.go('journal');
    c.querySelector('[data-jpurge]').onclick = async () => {
      if (P.demanderAdmin && !(await P.demanderAdmin('Journal'))) return;
      const r = await UI.modal('Nettoyer le journal', UI.formHtml([{ key: 'j', label: 'Retirer les lignes de plus de (jours)', type: 'number', value: prm('journal_jours') || 365 }]), [{ label: 'Annuler', value: null }, { label: 'Retirer', value: 'form', primary: true }]);
      if (!r) return;
      try { const x = await API.call({ op: 'journalPurge', jours: Number(r.j) || 365 }); UI.toast(x.removed + ' ligne(s) retirée(s)', 'ok'); }
      catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
  };

  const par0 = P.parametres;
  P.parametres = function (el) {
    const out = par0.apply(this, arguments);
    const bar = el.querySelector('.param-tabs');
    if (!bar) return out;
    if (!bar.querySelector('[data-pt="reseau"]')) {
      const b = document.createElement('button');
      b.className = 'tab' + (P.paramTab === 'reseau' ? ' on' : ''); b.dataset.pt = 'reseau';
      b.innerHTML = UI.lu('network') + ' Réseau et accès';
      b.onclick = () => { P.paramTab = 'reseau'; App.render(); };
      bar.appendChild(b);
    }
    if (P.paramTab === 'reseau') {
      bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.pt === 'reseau'));
      [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
      P.cardReseau(el); P.cardAcces(el);
    }
    return out;
  };
})(window);
