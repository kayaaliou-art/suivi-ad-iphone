// Version 32 (02/11/2026) : assistant intelligent (prochaines actions, contrôle de cohérence des données),
// totaux en bas de tous les tableaux (formule modifiable dans Paramètres > Formules et calculs).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const n = s => (U.norm ? U.norm(String(s || '')) : String(s || '').toLowerCase()).trim();
  const T0 = () => U.dn(U.iso(U.todayReal()));
  const FO = (id, v, d) => (L.formuleOu ? L.formuleOu(id, v, d) : d);
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('Assistant', e); return d; } };
  if (G.LUCIDE && !G.LUCIDE.lightbulb) G.LUCIDE.lightbulb = '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /> <path d="M9 18h6" /> <path d="M10 22h4" />';

  // ================= 1. TOTAUX DES TABLEAUX =================
  const NOUV = [
    { id: 'total_colonne', groupe: 'Tableaux (totaux en bas)', nom: 'Total d’une colonne de montants ou de quantités', def: 'somme', vars: { somme: 'somme des lignes affichées', nombre: 'lignes avec une valeur', moyenne: 'moyenne', mini: 'plus petite valeur', maxi: 'plus grande valeur' }, exemple: { somme: 1500000, nombre: 6, moyenne: 250000, mini: 50000, maxi: 600000 }, aide: 'Exemple : moyenne pour afficher la moyenne au lieu de la somme.' },
    { id: 'total_pourcentage', groupe: 'Tableaux (totaux en bas)', nom: 'Bas d’une colonne de pourcentages', def: 'moyenne', vars: { somme: 'somme', nombre: 'lignes avec une valeur', moyenne: 'moyenne', mini: 'plus petite valeur', maxi: 'plus grande valeur' }, exemple: { somme: 2.4, nombre: 4, moyenne: 0.6, mini: 0.2, maxi: 1 } }
  ];
  for (const d of NOUV) if (L.FORMULES && !L.FORMULES.some(x => x.id === d.id)) L.FORMULES.push(d);
  if (L.PARAMS && !L.PARAMS.some(p => p.cle === 'grid_totaux')) L.PARAMS.push({ cle: 'grid_totaux', libelle: 'Tableaux : afficher la ligne des totaux en bas', def: 'Oui', type: 'select', options: ['Oui', 'Non'] });
  // Colonnes qu’on n’additionne jamais (numéros, années, ordres, seuils, notes…)
  const PAS_SOMME = /^(n|no|num|numero|ordre|annee|an|code|jour|jour_limite|periodicite|seuil|note|note_sur20|rendement|compteur|taille|duree_vie|qualite|delais|prix|conformite|service|pu|prix_unitaire|tarif|valeur_faciale|age|km|kilometrage|index|priorite|preavis|jours|restant|avancement)$/i;
  // Libellés qui ne s’additionnent pas : jours, délais, rangs, numéros, prix unitaires, taux
  const PAS_LIB = /(n°|n °|numéro|année|ordre|seuil|prix|tarif|p\.?\s?u\b|note|âge|compteur|taille|rendement|jours?\b|délai|priorit|préavis|restant|avant le|taux|%|périodicit|tendance)/i;
  const valeur = (o, c) => { try { const v = c.get ? c.get(o) : (o.row ? o.row[c.key] : o[c.key]); return typeof v === 'number' ? v : U.num(v); } catch (e) { return null; } };
  function ligneTotaux(root, cfg) {
    if (S.param('grid_totaux', 'Oui') === 'Non' || cfg.noTotals) return;
    const table = root.querySelector('table.grid'); if (!table || table.querySelector('tfoot.gt')) return;
    const trs = [...table.querySelectorAll('tbody tr[data-id]')]; if (trs.length < 2) return;
    const ths = [...table.querySelectorAll('thead tr:last-child th')].filter(th => !th.classList.contains('sel-th'));
    const keys = ths.map(th => th.dataset.sort || null);
    const cols = (cfg.columns || []);
    const visibles = new Set(trs.map(tr => Number(tr.dataset.id)));
    let rows; try { rows = cfg.rows().filter(o => visibles.has(Number(o.id))); } catch (e) { return; }
    let une = false;
    const cells = keys.map(k => {
      const c = k && cols.find(x => x.key === k);
      // Colonne avec son propre total (ex. un solde : on montre la dernière valeur, pas une somme)
      if (c && typeof c.total === 'function') { let t = null; try { t = c.total(rows); } catch (e) { t = null; } if (!t || t.v === null || t.v === undefined) return '<td></td>'; une = true; return `<td class="num gt-v" title="${U.esc(t.title || '')}">${U.fmtNum(Math.round(t.v))}</td>`; }
      if (!c || !['money', 'int', 'number', 'pct'].includes(c.type) || PAS_SOMME.test(c.key) || PAS_LIB.test(c.label || '') || c.noTotal) return '<td></td>';
      const vs = rows.map(o => valeur(o, c)).filter(v => v !== null && v !== undefined && isFinite(v));
      if (!vs.length) return '<td></td>';
      const somme = U.sum(vs), vars = { somme, nombre: vs.length, moyenne: somme / vs.length, mini: Math.min(...vs), maxi: Math.max(...vs) };
      const pct = c.type === 'pct';
      const r = pct ? FO('total_pourcentage', vars, vars.moyenne) : FO('total_colonne', vars, somme);
      une = true;
      return `<td class="num gt-v" title="${pct ? 'Moyenne' : 'Total'} des ${vs.length} ligne(s) affichée(s) · formule modifiable dans Paramètres > Formules">${pct ? U.fmtPct(r) : U.fmtNum(Math.round(r * 100) / 100)}</td>`;
    });
    if (!une) return;
    const first = cells.findIndex(c => c !== '<td></td>');
    if (first > 0) cells[0] = `<td class="gt-l">Total (${trs.length})</td>`;
    const act = table.querySelector('thead th.act') ? '<td></td>' : '';
    const sel = table.querySelector('thead .sel-th') ? '<td class="sel-td"></td>' : '';
    const tf = document.createElement('tfoot'); tf.className = 'gt';
    tf.innerHTML = `<tr>${sel}${cells.join('')}${act}</tr>`;
    table.appendChild(tf);
  }
  const g0 = UI.grid;
  UI.grid = function (root, cfg) {
    const r = g0.apply(this, arguments);
    try { if (root && cfg) ligneTotaux(root, cfg); } catch (e) { console.warn('Totaux', e); }
    return r;
  };

  // ================= 2. PROCHAINES ACTIONS =================
  // Chaque suggestion : priorité (1 = tout de suite), icône, texte, page, bouton
  L.assistant = function (C) {
    C = C || App.C || {};
    const out = [], T = T0();
    const add = (prio, ic, titre, detail, bouton, run, page) => out.push({ prio, ic, titre, detail, bouton, run, page });
    const ev = C.events || [];
    const retard = ev.filter(e => e.jours < 0 || e.statut === 'EN RETARD' || e.statut === 'EXPIRÉ');
    if (retard.length) {
      const par = {}; retard.forEach(e => { par[e.sujet || 'Autre'] = (par[e.sujet || 'Autre'] || 0) + 1; });
      const top = Object.entries(par).sort((a, b) => b[1] - a[1]);
      add(1, 'triangle-alert', retard.length + ' échéance(s) dépassée(s)', top.slice(0, 3).map(([k, v]) => v + ' ' + k).join(' · '), 'Voir les retards', () => App.go('urgences'), 'urgences');
    }
    const auj = ev.filter(e => e.jours === 0 && !(e.statut === 'EN RETARD' || e.statut === 'EXPIRÉ'));
    if (auj.length) add(1, 'calendar-check', auj.length + ' chose(s) à faire aujourd’hui', auj.slice(0, 2).map(e => e.quoi).join(' · '), 'Ouvrir', () => App.go('urgences'), 'urgences');
    safe(() => { if (P.achatsPropositions) { const p = P.achatsPropositions(); if (p.length) add(2, 'sparkles', p.length + ' article(s) sous le seuil à commander', p.slice(0, 3).map(x => x.article).join(', ') + (p.length > 3 ? '…' : '') + ' (stock, encres, EPI)', 'Créer les besoins', () => P.achatsAjouterPropositions(), 'achats'); } });
    safe(() => { const A = C.achats; if (!A) return;
      if (A.besoinsACommander.length) add(2, 'shopping-cart', A.besoinsACommander.length + ' besoin(s) validé(s) sans bon de commande', A.besoinsACommander.slice(0, 3).map(b => b.article).join(', '), 'Faire le BC', () => (P.achatsFaireBC ? P.achatsFaireBC() : (P.achTab = 'besoins', App.go('achats'))), 'achats');
      if (A.bcEnRetard.length) add(1, 'truck', 'Relancer ' + A.bcEnRetard.length + ' fournisseur(s) : livraison en retard', A.bcEnRetard.slice(0, 3).map(b => b.row.prestataire).join(', '), 'Voir les BC', () => { P.achTab = 'circuit'; App.go('achats'); }, 'achats');
      if (A.factATransmettre.length) add(1, 'receipt', A.factATransmettre.length + ' facture(s) fournisseur à transmettre à la comptabilité', '', 'Voir', () => { P.achTab = 'circuit'; App.go('achats'); }, 'achats');
      if (A.bcAEnvoyer.length) add(2, 'send', A.bcAEnvoyer.length + ' BC visé(s) par le PDG à envoyer', '', 'Voir', () => { P.achTab = 'circuit'; App.go('achats'); }, 'achats');
      if (A.aEvaluer.length) add(3, 'star', A.aEvaluer.length + ' fournisseur(s) à évaluer (6 mois)', A.aEvaluer.slice(0, 3).map(x => x.nom).join(', '), 'Évaluer', () => { P.achTab = 'fournisseurs'; App.go('achats'); }, 'achats');
    });
    // Point du jeudi : projets à mettre à jour la veille et le jour même
    safe(() => { const wd = U.weekday ? U.weekday(T) : new Date().getDay(); const nb = (C.counts || {}).nbMaj || 0; if (nb && (wd === 3 || wd === 4)) add(wd === 4 ? 1 : 2, 'folder', nb + ' projet(s) à mettre à jour pour le point du jeudi', '', 'Ouvrir Études & Projets', () => App.go('projets'), 'projets'); });
    safe(() => { if (P.pdgARelier) { const r = P.pdgARelier(); const k = r.pasAuCompte.length + r.sansMontant.length; if (k) add(3, 'wallet', k + ' mission(s) du PDG à chiffrer ou à porter au compte', '', 'Compte PDG', () => App.go('pdg'), 'pdg'); } });
    safe(() => { if (P.encresCalc) { const E = P.encresCalc(); if (E.aSaisir.length) add(3, 'printer', 'Saisir le stock de départ de ' + E.aSaisir.length + ' cartouche(s)', 'Après confirmation des références par la Cellule Informatique', 'Encres', () => { P.encTab = 'cartouches'; App.go('encres'); }, 'encres'); if (E.maintAFaire.length) add(2, 'wrench', E.maintAFaire.length + ' imprimante(s) à entretenir', E.maintAFaire.slice(0, 4).map(i => i.code).join(', '), 'Planifier', () => { P.encTab = 'maint'; App.go('encres'); }, 'encres'); } });
    safe(() => { const nb = (C.events || []).filter(e => /EPI/i.test(e.sujet || '') && /renouvel/i.test(e.quoi || '') && e.jours <= 30).length; if (nb) add(2, 'hard-hat', nb + ' dotation(s) EPI à renouveler sous 30 jours', '', 'EPI', () => App.go('epi'), 'epi'); });
    safe(() => { const k = L.coherence ? L.coherence(C).filter(x => x.grave).length : 0; if (k) add(3, 'shield-check', k + ' incohérence(s) dans les données', 'Doublons, liens manquants, stocks négatifs…', 'Vérifier', () => { P.asTab = 'coherence'; App.go('assistant'); }, 'assistant'); });
    // Sauvegarde : rappel si aucune depuis 7 jours (si connue)
    safe(() => { const d = S.param('derniere_sauvegarde', ''); if (d && T - U.dn(String(d).slice(0, 10)) > 7) add(2, 'save', 'Dernière sauvegarde manuelle il y a plus de 7 jours', '', 'Sauvegarder', () => App.go('donnees'), 'donnees'); });
    return out.sort((a, b) => a.prio - b.prio);
  };

  // ================= 3. CONTRÔLE DE COHÉRENCE =================
  L.coherence = function (C) {
    C = C || App.C || {};
    const out = [];
    const add = (grave, titre, liste, page, aide, tab) => { if (liste && liste.length) out.push({ grave, titre, liste, page, aide, tab }); };
    safe(() => { const co = C.bcCoherence || {}; if (co.projetsSansBc) add(false, 'Projets sans ligne dans Bons de commande', (C.projets || []).filter(o => o.row.nom && !(C.bc || []).some(b => b.row.projet === o.row.nom)).map(o => o.row.nom), 'bc', 'Ajoute la ligne du projet dans Bons de commande pour suivre ses BC.'); if (co.bcSansProjet) add(true, 'Lignes de BC absentes de Suivi Projets', (C.bc || []).filter(b => b.row.projet && !b.dansProjets).map(b => b.row.projet), 'bc', 'Bouton « ＋ Projet » sur la ligne, ou corrige le nom.'); });
    safe(() => { const noms = new Set(S.all('stock_articles').map(a => n(a.designation))); const orph = [...new Set(S.all('stock_mouvements').filter(m => m.article && !m.annule && !noms.has(n(m.article))).map(m => m.article))]; add(true, 'Mouvements de stock sur un article inconnu', orph, 'stock', 'Le nom de l’article a changé ou n’existe pas : corrige le mouvement.'); });
    safe(() => { const neg = ((C.stock && C.stock.articles) || []).filter(o => o.actuel < 0).map(o => o.row.designation + ' (' + f(o.actuel) + ')'); add(true, 'Stock négatif', neg, 'stock', 'Une sortie a été notée sans l’entrée correspondante : vérifie les mouvements ou fais l’inventaire.'); });
    safe(() => { const nc = S.all('encres_cartouches').filter(c => c.confirme !== 'Oui').map(c => (c.reference || '') + ' ' + (c.imprimantes ? '(' + c.imprimantes + ')' : '')); add(false, 'Cartouches compatibles à faire confirmer par la Cellule Informatique', nc, 'encres', 'Procédure impressions, article 8a.', 'cartouches'); });
    safe(() => { const sansU = S.all('parc_info').filter(r => r.affecte_le && !r.utilisateur && !/stock/i.test(r.emplacement || '')).map(r => r.code_machine || r.serie); add(false, 'Ordinateurs affectés sans utilisateur', sansU, 'informatique'); });
    safe(() => { const vus = {}; for (const t of ['contacts', 'annuaire']) for (const r of S.all(t)) { const k = n(r.nom); if (k.length > 3) (vus[k] = vus[k] || []).push(r.nom); } add(false, 'Contacts en double', Object.values(vus).filter(x => x.length > 1).map(x => x[0] + ' ×' + x.length), 'contacts', 'Fusionne ou supprime les doublons.'); });
    safe(() => { const vus = {}; for (const r of S.all('prestataires')) { const k = n(r.nom); if (k) (vus[k] = vus[k] || []).push(r.nom); } add(true, 'Prestataires en double', Object.values(vus).filter(x => x.length > 1).map(x => x[0] + ' ×' + x.length), 'prestataires'); });
    safe(() => { const noms = new Set(S.all('prestataires').map(p => n(p.nom))); add(false, 'Documents liés à un prestataire inconnu', [...new Set(S.all('prestataire_docs').filter(d => d.prestataire && !noms.has(n(d.prestataire))).map(d => d.prestataire))], 'prestataires', 'Crée la fiche du prestataire pour avoir ses coordonnées sur les BC.'); });
    safe(() => { const T = T0(); add(true, 'Dotations EPI « remises » à une date future', S.all('epi_dotations').filter(r => ['Remis', 'Fiche signée'].includes(r.statut) && U.dn(r.date_remise) > T).map(r => (r.beneficiaire || '') + ' · ' + U.fmtDate(r.date_remise)), 'epi'); });
    safe(() => { if (P.epiStock) { const o = P.epiStock().orphelins; add(false, 'Sorties EPI sans article de stock correspondant', [...new Set(o.map(m => m.equipement + (m.taille ? ' (' + m.taille + ')' : '')))], 'epi', 'Ajoute l’article (même équipement, même taille) dans l’onglet Stock.'); } });
    safe(() => { if (P.pdgARelier) { const r = P.pdgARelier(); add(false, 'Ordres de mission au compte PDG sans mission reliée', r.omSansMission.filter(x => U.dn(x.date) !== null && T0() - U.dn(x.date) <= 365).map(x => (x.libelle || x.objet || x.type || '') + ' · ' + U.fmtDate(x.date)), 'pdg'); } });
    safe(() => { const T = T0(); add(false, 'Imprimantes avec des dates incohérentes', S.all('imprimantes').filter(r => /incoh/i.test(r.note || r.observation || '') || (U.dn(r.derniere_maint) > T)).map(r => r.code), 'encres', '', 'imprimantes'); });
    safe(() => { const B = S.all('achats_besoins'), bcs = new Set(S.all('prestataire_docs').map(d => String(d.numero || '').trim())); add(true, 'Besoins reliés à un N° de BC inexistant', B.filter(b => b.bc_numero && !bcs.has(String(b.bc_numero).trim())).map(b => b.article + ' → ' + b.bc_numero), 'achats', '', 'besoins'); });
    safe(() => { const T = T0(); add(false, 'Échéances de contrats sans date de début', S.all('contrats').filter(c => c.objet && !c.debut).map(c => c.objet), 'contrats'); void T; });
    return out;
  };

  // ================= 4. ACCUEIL : « À faire maintenant » =================
  const acc0 = P.accueil;
  if (acc0) P.accueil = function (el, C) {
    acc0.apply(this, arguments);
    if (S.param('assistant_accueil', 'Oui') === 'Non' || el.querySelector('.as-home')) return;
    const L1 = safe(() => L.assistant(C), []);
    const box = document.createElement('div'); box.className = 'section as-home';
    box.innerHTML = `<div class="as-h">${UI.lu('sparkles')}<b>À faire maintenant</b><span class="muted">${L1.length ? L1.length + ' suggestion(s) du logiciel, de la plus pressée à la moins pressée' : 'rien de pressé'}</span><button class="linkbtn" data-all>Tout voir</button></div>
      ${L1.length ? `<div class="as-row">${L1.slice(0, 4).map((x, i) => `<div class="as-card p${x.prio}"><span class="as-ic">${UI.lu(x.ic)}</span><div class="as-t"><b>${esc(x.titre)}</b>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}</div><button class="btn sm ${x.prio === 1 ? 'primary' : ''}" data-as="${i}">${esc(x.bouton)}</button></div>`).join('')}</div>` : `<p class="as-ok">${UI.lu('circle-check')} Tout est à jour. Bon travail.</p>`}`;
    const ref = el.querySelector('.quick, .acces-rapides, .qa-bar') || el.querySelector('.section.kpis');
    if (ref) ref.before(box); else el.prepend(box);
    box.querySelectorAll('[data-as]').forEach(b => b.onclick = () => L1[Number(b.dataset.as)].run());
    box.querySelector('[data-all]').onclick = () => App.go('assistant');
  };

  // ================= 5. PAGE « ASSISTANT » =================
  P.asTab = P.asTab || 'actions';
  const AMELIORATIONS = [
    ['Achats', 'Page Achats complète : besoins proposés depuis le stock, les encres et les EPI ; état global ; circuit des BC ; réception qui remplit le stock ; évaluation des fournisseurs ; contrôle et rapport de fin de mois.'],
    ['Accueil', 'Bloc « À faire maintenant » : les prochaines actions classées par urgence, avec un bouton qui ouvre directement la bonne page ou fait l’action.'],
    ['Tableaux', 'Ligne de totaux en bas de chaque tableau (lignes filtrées), en-tête qui reste visible au défilement, chiffres alignés à droite, survol discret.'],
    ['Formules', 'Constantes et variables personnelles ; totaux des tableaux, achats, encres, EPI, parc et primes de panier modifiables.'],
    ['Cohérence', 'Contrôle automatique des données : doublons, liens cassés entre pages, stocks négatifs, dates impossibles.'],
    ['Design', 'Nouveau thème « Downstream 2026 » : cartes plus aérées, ombres légères, coins arrondis réguliers, contrastes vérifiés, focus clavier visible.']
  ];
  P.assistant = function (el, C) {
    const L1 = safe(() => L.assistant(C), []), K = safe(() => L.coherence(C), []);
    P.head(el, 'Assistant', 'Le logiciel relit toutes les pages et propose quoi faire, dans l’ordre. Il repère aussi les données qui ne collent pas entre elles.');
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'À faire tout de suite', value: L1.filter(x => x.prio === 1).length, sub: 'retards, factures, relances', tone: L1.some(x => x.prio === 1) ? 'red' : 'green' }),
      UI.kpi({ label: 'À prévoir', value: L1.filter(x => x.prio > 1).length, sub: 'commandes, évaluations, saisies' }),
      UI.kpi({ label: 'Incohérences', value: K.reduce((a, x) => a + x.liste.length, 0), sub: K.filter(x => x.grave).length + ' importante(s)', tone: K.some(x => x.grave) ? 'red' : (K.length ? 'orange' : 'green') })
    ].join('');
    const bar = P.section(el, 'tabs');
    const tabs = [['actions', 'sparkles', 'Prochaines actions (' + L1.length + ')'], ['coherence', 'shield-check', 'Cohérence des données (' + K.length + ')'], ['nouveau', 'lightbulb', 'Améliorations']];
    bar.innerHTML = tabs.map(([id, ic, l]) => `<button class="tab ${P.asTab === id ? 'on' : ''}" data-tab="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.asTab = b.dataset.tab; App.render(); });
    const body = P.section(el, 'tab-body');
    if (P.asTab === 'coherence') {
      const c = P.card(body, 'Ce qui ne colle pas entre les pages');
      c.innerHTML = K.length ? `<div class="coh-l">${K.map((x, i) => `<details class="coh ${x.grave ? 'grave' : ''}"><summary><span class="coh-n">${x.liste.length}</span><b>${esc(x.titre)}</b><button class="btn sm" data-coh="${i}">Ouvrir la page</button></summary>${x.aide ? `<p class="help">${esc(x.aide)}</p>` : ''}<ul>${x.liste.slice(0, 30).map(v => `<li>${esc(v)}</li>`).join('')}${x.liste.length > 30 ? `<li class="muted">… et ${x.liste.length - 30} autre(s)</li>` : ''}</ul></details>`).join('')}</div>` : `<p class="as-ok">${UI.lu('circle-check')} Aucune incohérence trouvée.</p>`;
      c.querySelectorAll('[data-coh]').forEach(b => b.onclick = e => { e.preventDefault(); const x = K[Number(b.dataset.coh)]; if (x.tab) { if (x.page === 'encres') P.encTab = x.tab; if (x.page === 'achats') P.achTab = x.tab; } App.go(x.page); });
      return;
    }
    if (P.asTab === 'nouveau') {
      const c = P.card(body, 'Ce que le logiciel fait de nouveau');
      c.innerHTML = `<div class="as-new">${AMELIORATIONS.map(([t, d]) => `<div><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>`;
      return;
    }
    const c = P.card(body, 'Prochaines actions');
    c.innerHTML = L1.length ? `<div class="as-list">${L1.map((x, i) => `<div class="as-card p${x.prio}"><span class="as-ic">${UI.lu(x.ic)}</span><div class="as-t"><b>${esc(x.titre)}</b>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}</div><span class="as-p">${x.prio === 1 ? 'tout de suite' : x.prio === 2 ? 'cette semaine' : 'à prévoir'}</span><button class="btn sm ${x.prio === 1 ? 'primary' : ''}" data-as="${i}">${esc(x.bouton)}</button></div>`).join('')}</div>` : `<p class="as-ok">${UI.lu('circle-check')} Rien à faire pour le moment.</p>`;
    c.querySelectorAll('[data-as]').forEach(b => b.onclick = () => L1[Number(b.dataset.as)].run());
  };
  const g = (App.MENU || []).find(x => x.group === 'Pilotage');
  if (g && !g.items.some(i => i[0] === 'assistant')) g.items.unshift(['assistant', 'Assistant', 'sparkles']);
  const badge0 = App.badge;
  App.badge = (id, C) => (id === 'assistant' ? [safe(() => L.assistant(C).filter(x => x.prio === 1).length, 0), 'red'] : badge0(id, C));
  if (L.PARAMS && !L.PARAMS.some(p => p.cle === 'assistant_accueil')) L.PARAMS.push({ cle: 'assistant_accueil', libelle: 'Accueil : afficher « À faire maintenant »', def: 'Oui', type: 'select', options: ['Oui', 'Non'] });
})(window);
