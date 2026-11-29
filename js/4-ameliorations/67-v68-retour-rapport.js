// Version 68 (10/11/2026) :
// 1. Boutons « Précédent » et « Suivant » dans la barre du haut (aussi Alt + ← / Alt + →, et les boutons de la souris).
// 2. Rapport du mois : blocs « Maintenance et travaux », « Achats » et « Primes de panier », avec les seules données du mois choisi.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const f = v => U.fmtNum(Math.round(U.n0(v)));
  const ym = d => String(d || '').slice(0, 7);

  // ================= PAGE PRÉCÉDENTE / PAGE SUIVANTE =================
  // Chaque changement de page (menu, carte, lien, recherche) est noté au moment de l’affichage.
  const PILE_MAX = 30;
  const avant = [], apres = [];
  let pageVue = null, mode = null;
  const titre = id => { try { return App.title ? App.title(id) : id; } catch (e) { return id; } };
  const defil = () => { const m = document.getElementById('main'); return m ? m.scrollTop : 0; };
  const noter = () => {
    const ici = App.page;
    if (pageVue && ici && ici !== pageVue.page) {
      if (mode === 'retour') { apres.push(pageVue); }
      else if (mode === 'suivant') { avant.push(pageVue); }
      else { avant.push(pageVue); apres.length = 0; }
      if (avant.length > PILE_MAX) avant.shift();
    }
    mode = null;
    if (!pageVue || pageVue.page !== ici) pageVue = { page: ici, y: 0 };
  };
  const aller = (pile, m) => {
    const x = pile.pop();
    if (!x) { UI.toast && UI.toast(m === 'retour' ? 'Pas de page précédente' : 'Pas de page suivante'); return; }
    if (pageVue) pageVue.y = defil();
    mode = m;
    App.go(x.page);
    setTimeout(() => { const el = document.getElementById('main'); if (el && x.y) el.scrollTop = x.y; }, 120);
  };
  App.retour = () => aller(avant, 'retour');
  App.suivant = () => aller(apres, 'suivant');
  // Garde la position dans la page avant de la quitter
  document.addEventListener('click', () => { if (pageVue) pageVue.y = defil(); }, true);
  const boutons = () => {
    const top = document.getElementById('top'); if (!top) return;
    let g = document.getElementById('navbtns');
    if (!g) {
      g = document.createElement('div'); g.id = 'navbtns'; g.className = 'navbtns';
      g.innerHTML = `<button class="zbtn backbtn" data-r>${UI.lu('arrow-left')}<span>Précédent</span></button><button class="zbtn backbtn" data-s><span>Suivant</span>${UI.lu('arrow-right')}</button>`;
      g.querySelector('[data-r]').onclick = () => App.retour();
      g.querySelector('[data-s]').onclick = () => App.suivant();
      top.insertBefore(g, top.firstChild);
    }
    const r = g.querySelector('[data-r]'), sv = g.querySelector('[data-s]');
    const p = avant[avant.length - 1], n = apres[apres.length - 1];
    r.disabled = !p; r.title = p ? 'Revenir à « ' + titre(p.page) + ' » (Alt + ←)' : 'Pas de page précédente';
    sv.disabled = !n; sv.title = n ? 'Aller à « ' + titre(n.page) + ' » (Alt + →)' : 'Pas de page suivante';
  };
  const r0 = App.render;
  App.render = function () { const out = r0.apply(this, arguments); try { noter(); boutons(); } catch (e) { /* barre absente */ } return out; };
  document.addEventListener('keydown', e => {
    if (!e.altKey || document.querySelector('.modal-ov')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); App.retour(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); App.suivant(); }
  });
  document.addEventListener('mouseup', e => {
    if (document.querySelector('.modal-ov')) return;
    if (e.button === 3) { e.preventDefault(); App.retour(); }
    if (e.button === 4) { e.preventDefault(); App.suivant(); }
  });

  // ================= RAPPORT DU MOIS : MAINTENANCE, ACHATS, PRIMES DE PANIER =================
  const blk = (ic, t, lignes) => { const l = lignes.filter(Boolean); return l.length ? `<div class="rap-bx"><h4>${UI.lu(ic)} ${esc(t)}</h4><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''; };
  P.rapportMaintAchatsPanier = function (C, mois) {
    const inM = v => ym(v) === mois;
    const out = [];
    // Maintenance et travaux
    if (P.maintCalc) {
      const M = P.maintCalc();
      const L2 = M.duMois(mois);
      const cout = U.sum(L2.map(o => U.n0(o.row.montant)));
      const parDom = {}; L2.forEach(o => { const k = o.row.domaine || 'Autre'; parDom[k] = (parDom[k] || 0) + U.n0(o.row.montant); });
      const parVille = {}; L2.forEach(o => { const k = P.maintVille ? P.maintVille(o.row.site) : (o.row.site || '—'); parVille[k] = (parVille[k] || 0) + U.n0(o.row.montant); });
      const I = P.maintInfo ? P.maintInfo() : null;
      const infoM = I ? I.im.filter(r => inM(r.date)).concat(I.pc.filter(r => inM(r.date))) : [];
      out.push(blk('wrench', 'Maintenance et travaux', [
        L2.length && `<b>${L2.length}</b> intervention(s) pour ${f(cout)} FCFA`,
        Object.keys(parDom).length && Object.entries(parDom).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => esc(k) + ' ' + f(v)).join(' · ') + ' FCFA',
        Object.keys(parVille).length > 1 && Object.entries(parVille).map(([k, v]) => esc(k) + ' ' + f(v)).join(' · ') + ' FCFA',
        L2.filter(o => o.correctif).length && `${L2.filter(o => o.correctif).length} panne(s) ou réparation(s), ${L2.filter(o => o.preventif).length} entretien(s) préventif(s)`,
        L2.filter(o => o.ouvert).length && `${L2.filter(o => o.ouvert).length} intervention(s) du mois pas encore terminée(s)`,
        L2.filter(o => /extincteur/i.test(o.row.type || '')).length && `Extincteurs : ${L2.filter(o => /extincteur/i.test(o.row.type || '')).length} vérification(s), recharge(s) ou révision(s)`,
        infoM.length && `Imprimantes et ordinateurs : ${infoM.length} intervention(s), ${f(U.sum(infoM.map(r => U.n0(r.cout))))} FCFA`
      ]));
    }
    // Achats
    const docs = S.all('prestataire_docs').filter(d => inM(d.date_doc));
    const bcs = docs.filter(d => /commande/i.test(d.type || '')), facs = docs.filter(d => /facture/i.test(d.type || ''));
    const bes = S.all('achats_besoins').filter(x => inM(x.date));
    const dem = S.all('demandes_fournitures').filter(x => inM(x.date));
    const rec = S.all('achats_receptions').filter(x => inM(x.date));
    const nonConf = rec.filter(x => /non/i.test(x.conforme || ''));
    const urgBes = bes.filter(x => /urgent/i.test(x.urgence || ''));
    const parF = {}; bcs.forEach(d => { const k = d.prestataire || d.fournisseur || '—'; parF[k] = (parF[k] || 0) + U.n0(d.montant); });
    out.push(blk('shopping-cart', 'Achats', [
      bcs.length && `<b>${bcs.length}</b> bon(s) de commande fournisseur pour ${f(U.sum(bcs.map(d => U.n0(d.montant))))} FCFA`,
      Object.keys(parF).length && 'Fournisseurs : ' + Object.entries(parF).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => esc(k) + ' ' + f(v)).join(' · ') + ' FCFA',
      facs.length && `${facs.length} facture(s) fournisseur reçue(s) pour ${f(U.sum(facs.map(d => U.n0(d.montant))))} FCFA`,
      bes.length && `${bes.length} besoin(s) exprimé(s)${urgBes.length ? ', dont ' + urgBes.length + ' urgent(s)' : ''}`,
      dem.length && `${dem.length} demande(s) de fournitures des unités`,
      rec.length && `${rec.length} réception(s) de commande${nonConf.length ? ', ' + nonConf.length + ' non conforme(s)' : ''}`
    ]));
    // Primes de panier
    if (P.hsSynthese) {
      let syn = [];
      try { syn = P.hsSynthese(mois).filter(x => x.lignes.length); } catch (e) { syn = []; }
      const tot = U.sum(syn.map(x => x.total));
      const fmtJ = P.fmtJ || (x => String(x));
      const aut = syn.reduce((n, x) => n + x.lignes.filter(l => l.autreMois).length, 0);
      out.push(blk('hand-coins', 'Primes de panier', [
        syn.length && `<b>${fmtJ(tot)}</b> journée(s) pour ${syn.length} chauffeur(s) ou agent(s)`,
        ...syn.slice(0, 6).map(x => `${esc(x.nom)} : ${fmtJ(x.total)} j (${x.jours} jour(s))`),
        aut && `${aut} jour(s) d’un autre mois comptés ici (après le ${S.paramNum('panier_jour_coupure', 25)} ou report)`
      ]));
    }
    return out.join('');
  };
  const rap0 = P.rapport;
  P.rapport = function (el, C) {
    const out = rap0.apply(this, arguments);
    try {
      const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
      const html = P.rapportMaintAchatsPanier(C, mois);
      const bxs = el.querySelector('.rap-plus .rap-bxs');
      if (html && bxs) {
        // l’ancien bloc « Achats et stock » garde le stock ; le nouveau bloc « Achats » détaille les achats
        bxs.insertAdjacentHTML('beforeend', html);
      } else if (html) {
        const a4 = el.querySelector('.rap-a4'), sign = a4 && a4.querySelector('.rap-sign');
        const box = document.createElement('div'); box.className = 'rap-blk'; box.innerHTML = `<h3>Maintenance, achats et primes de panier</h3><div class="rap-bxs">${html}</div>`;
        if (sign) sign.before(box); else if (a4) a4.appendChild(box);
      }
    } catch (e) { console.warn('Rapport : blocs maintenance, achats, panier', e); }
    return out;
  };
})(window);


// Version 68 (suite) : noms de pages plus clairs, boutons en double retirés (10/11 : « revoir les noms », « nettoyer »).
// Les noms restent modifiables dans Paramètres › Menus et onglets (« Noms des menus et des pages »).
(function (G) {
  const P = G.Pages, App = G.App, S = G.S, U = G.U;
  const NOMS = {
    pdg: 'Compte du PDG',
    versements: 'Versements banque et mobile',
    docs_pdg: 'Documents importants',
    projets: 'Projets et études',
    historique: 'Historique du point du jeudi',
    factures: 'Factures du siège et du PDG',
    stock: 'Stock fournitures et matériel',
    dotations: 'Coupons carburant'
  };
  P.NOMS_PAGES_V68 = NOMS;
  const poser = () => { for (const g of App.MENU) for (const it of g.items) if (NOMS[it[0]] && !App.nomOrigine?.(it[0])) it[1] = NOMS[it[0]]; };
  poser();
  // Le titre de la page suit le nouveau nom (sauf si un nom est choisi dans Paramètres)
  const head0 = P.head;
  P.head = function (el, title) {
    const id = App.page;
    if (NOMS[id] && U.isBlank(S.param('nom_page_' + id, '')) && typeof title === 'string' && !/[·:]/.test(title)) { const a = [...arguments]; a[1] = NOMS[id]; return head0.apply(this, a); }
    return head0.apply(this, arguments);
  };

  // Boutons en double dans le haut des pages
  const DOUBLONS = {
    rapport: ['[data-syn]'],            // « Imprimer le rapport (A4) » fait déjà la synthèse
    factures: ['[data-syn]'],           // « Synthèse avec cartes (A4) » est plus complète
    urgences: []
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const sel = DOUBLONS[App.page], main = document.getElementById('main');
      if (sel && main) for (const s of sel) main.querySelectorAll('.page-head ' + s).forEach(b => b.remove());
    } catch (e) { /* */ }
    return out;
  };
})(window);

// Version 68 (suite) : réglages en plus (10/11 : « tout doit être personnalisable », « toujours enrichir les paramètres »)
// et boutons utiles (« ajouter les boutons nécessaires ») : mois précédent / suivant du rapport, haut de page, réglages de la page.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const G_A = 'Apparence et navigation', G_R = 'Rapport du mois';
  if (G.LUCIDE && !G.LUCIDE['arrow-up']) G.LUCIDE['arrow-up'] = '<path d="m5 12 7-7 7 7" /> <path d="M12 19V5" />';
  const GRAPHS = [['rc2', 'dépenses du mois par poste'], ['rc1', 'compte du PDG sur 6 mois'], ['rc3', 'carburant et entretien'], ['rc5', 'maintenance par domaine'], ['rc6', 'devis émis sur 6 mois'], ['rc4', 'courrier sur 6 mois']];
  const PRM = [
    { cle: 'app_style_cartes', libelle: 'Apparence : style des cartes chiffrées', def: 'épuré', type: 'select', options: ['épuré', 'coloré'], groupe: G_A, aide: 'Épuré : fond blanc, couleur seulement sur le bord du haut. Coloré : fond teinté comme avant.' },
    { cle: 'app_boutons_nav', libelle: 'Navigation : boutons Précédent et Suivant en haut (oui / non)', def: 'oui', type: 'text', groupe: G_A },
    { cle: 'app_date_haut', libelle: 'Barre du haut : afficher la date du jour (oui / non)', def: 'oui', type: 'text', groupe: G_A },
    { cle: 'app_haut_page', libelle: 'Bouton « Haut de page » sur les longues pages (oui / non)', def: 'oui', type: 'text', groupe: G_A },
    { cle: 'app_bouton_reglages', libelle: 'Bouton « Réglages » en haut de chaque page (oui / non)', def: 'oui', type: 'text', groupe: G_A },
    { cle: 'rapport_bloc_maintenance', libelle: 'Rapport : bloc Maintenance et travaux (oui / non)', def: 'oui', type: 'text', groupe: G_R },
    { cle: 'rapport_bloc_achats', libelle: 'Rapport : bloc Achats du mois (oui / non)', def: 'oui', type: 'text', groupe: G_R },
    { cle: 'rapport_bloc_primes', libelle: 'Rapport : bloc Primes de panier (oui / non)', def: 'oui', type: 'text', groupe: G_R }
  ].concat(GRAPHS.map(([id, nom]) => ({ cle: 'rapport_graph_' + id, libelle: 'Rapport : graphique ' + nom + ' (oui / non)', def: 'oui', type: 'text', groupe: G_R })));
  if (L.PARAMS) for (const p of PRM) if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p);
  if (L.PARAM_GROUPES_ORDRE) for (const g of [G_A, G_R]) if (!L.PARAM_GROUPES_ORDRE.includes(g)) L.PARAM_GROUPES_ORDRE.push(g);
  const def = k => (PRM.find(x => x.cle === k) || {}).def || 'oui';
  const oui = k => { try { return /^o/i.test(String(S.param(k, def(k)) || '')); } catch (e) { return true; } };
  P.ouiV68 = oui;

  // Rapport : blocs retirés si désactivés (le bloc est repéré par son titre)
  const bl0 = P.rapportMaintAchatsPanier;
  if (bl0) P.rapportMaintAchatsPanier = function () {
    const html = bl0.apply(this, arguments);
    if (!html) return html;
    const box = document.createElement('div'); box.innerHTML = html;
    const regle = [[/maintenance/i, 'rapport_bloc_maintenance'], [/achat/i, 'rapport_bloc_achats'], [/prime/i, 'rapport_bloc_primes']];
    box.querySelectorAll('.rap-bx').forEach(b => { const t = (b.querySelector('h4') || {}).textContent || ''; for (const [re, k] of regle) if (re.test(t) && !oui(k)) { b.remove(); break; } });
    return box.innerHTML;
  };

  const decaler = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const b = document.body, main = document.getElementById('main');
      b.classList.toggle('cartes-colorees', String(S.param('app_style_cartes', 'épuré')).startsWith('col'));
      b.classList.toggle('sans-navbtns', !oui('app_boutons_nav'));
      b.classList.toggle('sans-date', !oui('app_date_haut'));
      if (!main) return out;
      // Rapport : graphiques choisis et flèches de mois
      if (App.page === 'rapport') {
        for (const [id] of GRAPHS) if (!oui('rapport_graph_' + id)) { const c = main.querySelector('#' + id); const box = c && c.closest('.rap-ch'); if (box) box.remove(); }
        const lab = main.querySelector('.rap-tool label');
        if (lab && !main.querySelector('[data-rmois]')) {
          const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
          const mk = (n, ic, t) => { const x = document.createElement('button'); x.className = 'btn rap-fl'; x.dataset.rmois = n; x.title = t; x.innerHTML = UI.lu(ic); x.onclick = () => { P.rapMois = decaler(mois, n); App.render(); }; return x; };
          lab.before(mk(-1, 'chevron-left', 'Mois précédent'));
          lab.after(mk(1, 'chevron-right', 'Mois suivant'));
          if (P.rapMois && P.rapMois !== U.iso(U.todayReal()).slice(0, 7)) { const x = document.createElement('button'); x.className = 'btn'; x.dataset.rmois = 0; x.textContent = 'Mois en cours'; x.onclick = () => { P.rapMois = null; App.render(); }; lab.nextSibling.after(x); }
        }
      }
      // Bouton « Réglages » : ouvre Paramètres › Réglages
      const hb = main.querySelector('.page-head .head-btns');
      if (hb && oui('app_bouton_reglages') && !['parametres', 'aide'].includes(App.page) && !hb.querySelector('[data-regl]')) {
        const x = document.createElement('button'); x.className = 'btn icon-only'; x.dataset.regl = 1; x.title = 'Réglages du logiciel (Paramètres)'; x.innerHTML = UI.lu('settings');
        x.onclick = () => { P.paramTab = 'reglages'; App.go('parametres'); };
        hb.appendChild(x);
      }
    } catch (e) { console.warn('v68', e); }
    return out;
  };

  // Bouton « Haut de page »
  const haut = document.createElement('button');
  haut.id = 'hautpage'; haut.className = 'hautpage'; haut.title = 'Revenir en haut de la page'; haut.hidden = true;
  haut.innerHTML = UI.lu ? UI.lu('arrow-up') : '↑';
  haut.onclick = () => { const m = document.getElementById('main'); (m && m.scrollHeight > m.clientHeight ? m : window).scrollTo({ top: 0, behavior: 'smooth' }); };
  document.body.appendChild(haut);
  const voir = () => { try { const m = document.getElementById('main'); const y = Math.max(window.scrollY, m ? m.scrollTop : 0); haut.hidden = !(y > 600 && S.schema && oui('app_haut_page')); } catch (e) { /* */ } };
  window.addEventListener('scroll', voir, { passive: true });
  document.addEventListener('scroll', voir, { passive: true, capture: true });
})(window);

// Version 68 (suite, 10/11 17h16) : factures payées dans le rapport, devis et bons de commande mis en forme,
// fiche de modification d’une ligne (page Dossiers et autres tableaux).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const money = v => U.fmtNum(U.n0(v)) + ' FCFA';

  // Une case de paiement est « payée » dès qu’elle est remplie (date du paiement, « payé », montant), sauf « non payé », « à payer »…
  P.facturePayee = x => !U.isBlank(x && x.valeur) && !/non|impay|à payer|a payer|attente/i.test(String(x.valeur));

  // Rapport du mois : section « Devis, bons de commande et factures payées » en tableaux, avec totaux
  P.rapDevisBcHtml = function (devM, bcObt, bcs, fpM) {
    const tab = (titre, sousTitre, entetes, lignes, total) => lignes.length ? `<div class="rap-blk rap-tb"><h3>${esc(titre)} <small>${lignes.length}</small>${sousTitre ? `<span class="rap-tb-s">${sousTitre}</span>` : ''}</h3>
      <table class="rap-s rap-t2"><thead><tr>${entetes.map(h => `<th class="${h[1] || ''}">${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${lignes.join('')}</tbody>${total ? `<tfoot><tr>${total}</tr></tfoot>` : ''}</table></div>` : '';
    const td = (v, c) => `<td class="${c || ''}">${v}</td>`;
    const dv = devM.slice().sort((a, b) => String(a.date_envoi || '').localeCompare(String(b.date_envoi || '')));
    const nbAcc = dv.filter(d => /accept|bc|gagn|valid/i.test(d.statut || '') || !U.isBlank(d.bc_num)).length;
    const htmlDev = tab('Devis émis dans le mois', 'Total ' + money(U.sum(dv.map(d => d.montant))) + (nbAcc ? ' · ' + nbAcc + ' accepté(s)' : ''),
      [['Date'], ['N°'], ['Client'], ['Prestation'], ['Site'], ['Montant', 'num'], ['Statut']],
      dv.map(d => `<tr>${td(esc(U.fmtDate(d.date_envoi)), 'nowrap')}${td(esc(d.numero || ''), 'nowrap')}${td(esc(d.client || ''))}${td(esc(d.prestation || d.objet || ''))}${td(esc(d.site || ''))}${td('<b>' + esc(U.fmtNum(U.n0(d.montant))) + '</b>', 'num')}${td(d.statut ? `<span class="rap-st">${esc(d.statut)}</span>` : '')}</tr>`),
      `<td colspan="5">Total des devis</td><td class="num"><b>${esc(U.fmtNum(U.sum(dv.map(d => U.n0(d.montant)))))}</b></td><td></td>`);
    const htmlObt = tab('Bons de commande clients obtenus', '', [['Date du BC'], ['N° BC'], ['Client'], ['Devis'], ['Montant', 'num']],
      bcObt.map(d => `<tr>${td(esc(U.fmtDate(d.bc_date)), 'nowrap')}${td(esc(d.bc_num || ''))}${td(esc(d.client || ''))}${td(esc(d.numero || ''))}${td('<b>' + esc(U.fmtNum(U.n0(d.montant))) + '</b>', 'num')}</tr>`),
      `<td colspan="4">Total</td><td class="num"><b>${esc(U.fmtNum(U.sum(bcObt.map(d => U.n0(d.montant)))))}</b></td>`);
    const htmlBc = tab('Bons de commande émis aux fournisseurs', '', [['Date'], ['N°'], ['Fournisseur'], ['Objet'], ['Montant', 'num'], ['Statut']],
      bcs.slice().sort((a, b) => String(a.date_doc || '').localeCompare(String(b.date_doc || ''))).map(d => `<tr>${td(esc(U.fmtDate(d.date_doc)), 'nowrap')}${td(esc(d.numero || ''), 'nowrap')}${td(esc(d.prestataire || ''))}${td(esc(d.objet || ''))}${td('<b>' + esc(U.fmtNum(U.n0(d.montant))) + '</b>', 'num')}${td(d.statut ? `<span class="rap-st">${esc(d.statut)}</span>` : '')}</tr>`),
      `<td colspan="4">Total des bons de commande</td><td class="num"><b>${esc(U.fmtNum(U.sum(bcs.map(d => U.n0(d.montant)))))}</b></td><td></td>`);
    const htmlFp = tab('Factures du siège et du PDG payées dans le mois', '', [['Payée le'], ['Fournisseur'], ['Ligne'], ['Montant', 'num']],
      (fpM || []).slice().sort((a, b) => String(a.p.valeur).localeCompare(String(b.p.valeur))).map(x => `<tr>${td(/^\d{4}-\d{2}-\d{2}$/.test(String(x.p.valeur)) ? esc(U.fmtDate(x.p.valeur)) : esc(x.p.valeur), 'nowrap')}${td(esc(x.f.fournisseur || ''))}${td(esc(x.f.ligne || ''))}${td('<b>' + esc(U.fmtNum(x.mt)) + '</b>', 'num')}</tr>`),
      `<td colspan="3">Total payé</td><td class="num"><b>${esc(U.fmtNum(U.sum((fpM || []).map(x => x.mt))))}</b></td>`);
    const corps = htmlDev + htmlObt + htmlBc + htmlFp;
    return corps ? `<div class="rap-sec"><h3 class="rap-sec-h">Devis, bons de commande et factures du mois</h3>${corps}</div>` : '';
  };

  // Fiche de modification d’une ligne : tous les champs modifiables du tableau dans une fenêtre
  P.ficheLigne = async function (cfg, row, titre) {
    if (!row) return;
    const sch = (S.schema.tables || {})[cfg.table] || {};
    const fake = { row: Object.assign({}, row), id: row.id };
    const cols = (cfg.columns || []).filter(c => !c.calc && c.edit !== false && !c.onClick && sch[c.key] !== undefined);
    const fields = cols.map(c => {
      const f = { key: c.key, label: c.label, value: row[c.key] === undefined ? null : row[c.key] };
      if (c.type === 'date') f.type = 'date';
      else if (c.type === 'money') f.type = 'money';
      else if (['number', 'int', 'pct'].includes(c.type)) { f.type = 'number'; if (c.type === 'pct' && f.value !== null) f.value = Math.round(f.value * 100); }
      else if (c.type === 'longtext') f.type = 'textarea';
      else if (c.combo) { f.type = 'text'; f.list = [...new Set(UI.optionsFor(c, fake).concat(UI.distinct(cfg.table, c.key)))].filter(Boolean); }
      else if (c.type === 'select' || c.options || c.list) { f.type = 'select'; const o = UI.optionsFor(c, fake); f.options = !U.isBlank(row[c.key]) && !o.includes(row[c.key]) ? [row[c.key]].concat(o) : o; }
      else f.type = 'text';
      return f;
    });
    const v = await UI.modal(titre || 'Fiche', UI.formHtml(fields), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }], { wide: fields.length > 4 });
    if (!v) return;
    const maj = {};
    for (const c of cols) { let x = v[c.key]; if (x === undefined) continue; if (c.type === 'pct' && x !== null) x = x / 100; if (c.type === 'int' && x !== null) x = Math.round(x); if (x === '') x = null; if (String(x ?? '') !== String(row[c.key] ?? '')) maj[c.key] = x; }
    if (!Object.keys(maj).length) return;
    await S.update(cfg.table, row.id, maj);
    UI.toast('Fiche enregistrée', 'ok');
    App.render();
  };
  // Page Dossiers : bouton « Fiche » sur chaque ligne (10/11 17h13)
  const FICHES = { dossiers: o => 'Dossier · ' + (o.row.tache || '') };
  P.TABLES_FICHE = FICHES;
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && FICHES[cfg.table] && !(cfg.actions || []).some(a => a.fiche)) {
      const c2 = cfg;
      cfg = Object.assign({}, cfg, { actions: [{ label: 'Fiche', icon: 'pencil', fiche: true, title: 'Ouvrir et modifier la ligne sous forme de fiche', run: o => P.ficheLigne(c2, S.get(c2.table, o.id) || o.row, FICHES[c2.table](o)) }].concat(cfg.actions || []) });
    }
    return grid0.call(this, container, cfg);
  };
})(window);

// Achats › Circuit des BC : un clic sur le N°, la date, le fournisseur, l’objet ou le montant ouvre le BC dans Prestataires
// (fiche du fournisseur, document en surbrillance). Les dates du circuit restent modifiables dans le tableau. (10/11 17h19)
(function (G) {
  const P = G.Pages, App = G.App, CFG = G.GridCfg;
  if (!CFG || !CFG.achatsCircuit) return;
  const c0 = CFG.achatsCircuit;
  const ouvrir = o => App.go('prestataires', { table: 'prestataire_docs', id: o.id });
  CFG.achatsCircuit = function () {
    const cfg = c0.apply(this, arguments);
    cfg.columns = cfg.columns.map(c => ['numero', 'date_doc', 'prestataire', 'objet', 'mt'].includes(c.key) ? Object.assign({}, c, { onClick: ouvrir, title: 'Ouvrir ce bon de commande dans Prestataires' }) : c);
    cfg.help = (cfg.help || '') + ' Clique sur le numéro, le fournisseur ou l’objet pour ouvrir le BC dans sa page.';
    return cfg;
  };
})(window);

// Bons de commande : les voir depuis la fiche d’un prestataire, les ouvrir d’un clic, les supprimer (10/11 17h20).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, CFG = G.GridCfg;
  const esc = U.esc;
  const estBC = r => /commande|^bc\b/i.test(r.type || '') || /^\d{3}\d{8}$/.test(String(r.numero || '').trim());
  P.bcVoir = r => { if (r && P.bcHtml) UI.printDoc('Bon de commande ' + (r.numero || ''), P.bcHtml(r), true); else if (r) App.go('prestataires', { table: 'prestataire_docs', id: r.id }); };
  P.bcSupprimer = async function (r) {
    if (!r) return;
    const nom = 'le bon de commande N° ' + (r.numero || '?') + (r.prestataire ? ' (' + r.prestataire + ')' : '');
    if (!(await UI.confirm('Supprimer le bon de commande', 'Supprimer ' + nom + ' ? Les besoins reliés redeviennent « validés » et pourront être mis dans un autre BC.'))) return;
    const num = String(r.numero || '').trim();
    try { await S.remove('prestataire_docs', r.id); } catch (e) { UI.toast(e.message || String(e), 'err'); return; }
    if (S.get('prestataire_docs', r.id)) return; // suppression refusée (mot de passe)
    if (num) for (const b of S.all('achats_besoins').filter(b => String(b.bc_numero || '').trim() === num)) await S.update('achats_besoins', b.id, { bc_numero: null, statut: 'Validé' });
    UI.toast('Bon de commande supprimé', 'ok');
    App.render();
  };
  const act = [{ label: 'Voir', icon: 'eye', title: 'Ouvrir le bon de commande', run: o => P.bcVoir(S.get('prestataire_docs', o.id) || o.row) },
    { label: 'Supprimer', icon: 'x', title: 'Supprimer ce bon de commande', run: o => P.bcSupprimer(S.get('prestataire_docs', o.id) || o.row) }];
  if (CFG && CFG.achatsCircuit) { const c0 = CFG.achatsCircuit; CFG.achatsCircuit = function () { const cfg = c0.apply(this, arguments); cfg.actions = (cfg.actions || []).concat(act.slice(1)); return cfg; }; }
  if (CFG && CFG.prestDocs) { const d0 = CFG.prestDocs; CFG.prestDocs = function () { const cfg = d0.apply(this, arguments); cfg.actions = (cfg.actions || []).concat([{ label: 'Supprimer', icon: 'x', title: 'Supprimer ce document', show: o => true, run: o => (estBC(o.row) ? P.bcSupprimer(o.row) : (async () => { if (await UI.confirm('Supprimer le document', 'Supprimer ce document ?')) { await S.remove('prestataire_docs', o.id); App.render(); } })()) }]); return cfg; }; }

  // Fiche prestataire : carte « Bons de commande » (liste cliquable avec étape du circuit)
  const f0 = P.fiche;
  if (f0) P.fiche = function (el, C, p) {
    const out = f0.apply(this, arguments);
    try {
      const bcs = S.all('prestataire_docs').filter(r => estBC(r) && P.matchName(r.prestataire, p.nom)).sort((a, b) => String(b.date_doc || '').localeCompare(String(a.date_doc || '')));
      const kp = el.querySelector('.kpis');
      const c = document.createElement('div'); c.className = 'card bc-fiche';
      c.innerHTML = `<h2>Bons de commande (${bcs.length})</h2>` + (bcs.length ? `<table class="evlist"><thead><tr><th>N°</th><th>Date</th><th>Objet</th><th class="num">Montant</th><th>Étape</th><th></th></tr></thead><tbody>${bcs.map(r => `<tr class="link" data-bc="${r.id}" title="Ouvrir le bon de commande"><td><b>${esc(r.numero || '')}</b></td><td>${esc(U.fmtDate(r.date_doc))}</td><td>${esc(r.objet || '')}</td><td class="num">${esc(U.fmtNum(P.achatsMontantBC ? P.achatsMontantBC(r) : U.n0(r.montant)))}</td><td>${P.achatsEtape ? UI.chip(P.achatsEtape(r)[0]) : esc(r.statut || '')}</td><td class="r"><button class="mini" data-circ="${r.id}" title="Voir dans le circuit des BC (Achats)">${UI.lu('send')}</button> <button class="mini" data-sup="${r.id}" title="Supprimer ce bon de commande">${UI.lu('x')}</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Aucun bon de commande pour ce prestataire.</p>');
      if (kp) kp.after(c); else el.appendChild(c);
      c.querySelectorAll('[data-bc]').forEach(tr => tr.onclick = () => P.bcVoir(S.get('prestataire_docs', Number(tr.dataset.bc))));
      c.querySelectorAll('[data-circ]').forEach(b => b.onclick = ev => { ev.stopPropagation(); App.go('achats', { table: 'prestataire_docs', id: Number(b.dataset.circ) }); });
      c.querySelectorAll('[data-sup]').forEach(b => b.onclick = ev => { ev.stopPropagation(); P.bcSupprimer(S.get('prestataire_docs', Number(b.dataset.sup))); });
    } catch (e) { console.warn('BC fiche', e); }
    return out;
  };
})(window);

// « Lier tout » (10/11 17h22) : sur chaque ligne d’un tableau, le bouton « Liens » montre les éléments reliés
// (prestataire, projet, bon de commande, facture, équipement, article, véhicule, et l’inverse : BC d’un prestataire,
// interventions d’un équipement, devis d’un projet…). Un clic ouvre l’élément dans sa page.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const n = v => U.norm ? U.norm(String(v || '')) : String(v || '').trim().toLowerCase();
  const memeNom = (a, b) => (P.matchName ? P.matchName(a, b) : n(a) === n(b));
  const estBC = r => /commande|^bc\b/i.test(r.type || '') || /^\d{3}\d{8}$/.test(String(r.numero || '').trim());
  const L = (icone, quoi, page, table, id, avant) => ({ icone, quoi, go: () => { if (avant) avant(); App.go(page, { table, id }); } });

  P.liensDe = function (table, r) {
    if (!r) return [];
    const out = [], vu = new Set();
    const add = x => { const k = x.quoi; if (!vu.has(k)) { vu.add(k); out.push(x); } };
    // Vers l’élément cité dans la ligne
    for (const k of ['prestataire', 'fournisseur']) if (r[k] && table !== 'prestataires') { const p = S.all('prestataires').find(x => memeNom(x.nom, r[k])); if (p) add(L('truck', 'Prestataire : ' + p.nom, 'prestataires', 'prestataires', p.id)); }
    if (r.projet && table !== 'projets') { const p = S.all('projets').find(x => n(x.nom) === n(r.projet)); if (p) add(L('folder-kanban', 'Projet : ' + p.nom, 'projets', 'projets', p.id)); }
    if (r.equipement && table !== 'equipements') { const e = S.all('equipements').find(x => n(x.code) === n(r.equipement)); if (e) add(L('wrench', 'Équipement : ' + [e.code, e.designation].filter(Boolean).join(' · '), 'maintenance', 'equipements', e.id)); }
    if (r.bc_numero) { const d = S.all('prestataire_docs').find(x => estBC(x) && String(x.numero || '').trim() === String(r.bc_numero).trim()); if (d) add(L('file-text', 'Bon de commande N° ' + d.numero + (d.prestataire ? ' · ' + d.prestataire : ''), 'prestataires', 'prestataire_docs', d.id)); }
    if (r.facture_id) { const f = S.get('factures', r.facture_id); if (f) add(L('receipt', 'Facture : ' + [f.fournisseur, f.ligne].filter(Boolean).join(' · '), 'factures', 'factures', f.id)); }
    if (r.article && table !== 'stock_articles') { const a = S.all('stock_articles').find(x => n(x.designation) === n(r.article)); if (a) add(L('package', 'Article du stock : ' + a.designation, 'stock', 'stock_articles', a.id)); }
    if (r.vehicule && table !== 'vehicules') { const v = S.all('vehicules').find(x => n(x.nom) === n(r.vehicule) || n(x.immatriculation) === n(r.vehicule)); if (v) add(L('car', 'Véhicule : ' + (v.nom || v.immatriculation), 'parc', 'vehicules', v.id)); }
    // Dans l’autre sens
    if (table === 'prestataires') {
      for (const d of S.all('prestataire_docs').filter(x => memeNom(x.prestataire, r.nom))) add(L(estBC(d) ? 'file-text' : 'file-text', (d.type || 'Document') + (d.numero ? ' N° ' + d.numero : '') + (d.date_doc ? ' du ' + U.fmtDate(d.date_doc) : ''), 'prestataires', 'prestataire_docs', d.id));
      for (const c of S.all('contrats').filter(x => memeNom(x.prestataire, r.nom))) add(L('file-check', 'Contrat : ' + (c.objet || ''), 'contrats', 'contrats', c.id));
      for (const i of S.all('interventions').filter(x => memeNom(x.prestataire, r.nom)).slice(0, 15)) add(L('wrench', 'Intervention ' + (i.numero || '') + ' : ' + (i.objet || i.domaine || ''), 'maintenance', 'interventions', i.id));
      for (const e of S.all('equipements').filter(x => memeNom(x.prestataire, r.nom) || memeNom(x.fournisseur, r.nom))) add(L('wrench', 'Équipement entretenu : ' + [e.code, e.designation].filter(Boolean).join(' · '), 'maintenance', 'equipements', e.id));
    }
    if (table === 'prestataire_docs' && estBC(r)) {
      const num = String(r.numero || '').trim();
      if (num) {
        for (const b of S.all('achats_besoins').filter(x => String(x.bc_numero || '').trim() === num).slice(0, 15)) add(L('clipboard-list', 'Besoin : ' + (b.article || '') + (b.unite ? ' · ' + b.unite : ''), 'achats', 'achats_besoins', b.id));
        for (const x of S.all('achats_receptions').filter(x => String(x.bc_numero || '').trim() === num).slice(0, 15)) add(L('package-check', 'Réception du ' + U.fmtDate(x.date) + ' : ' + (x.article || ''), 'achats', 'achats_receptions', x.id));
      }
      add(L('send', 'Circuit du BC (Achats)', 'achats', 'prestataire_docs', r.id));
    }
    if (table === 'equipements') for (const i of S.all('interventions').filter(x => n(x.equipement) === n(r.code))) add(L('wrench', 'Intervention ' + (i.numero || '') + ' du ' + U.fmtDate(i.date) + ' : ' + (i.objet || i.type || ''), 'maintenance', 'interventions', i.id));
    if (table === 'projets') {
      for (const d of S.all('devis').filter(x => n(x.projet) === n(r.nom))) add(L('file-text', 'Devis ' + (d.numero || '') + ' · ' + (d.client || '') + ' · ' + U.fmtNum(U.n0(d.montant)) + ' FCFA', 'bc', 'devis', d.id));
      for (const b of S.all('bons_commande').filter(x => n(x.projet) === n(r.nom))) add(L('file-check', 'Bons de commande du projet', 'bc', 'bons_commande', b.id));
      for (const d of S.all('prestataire_docs').filter(x => n(x.projet) === n(r.nom))) add(L('file-text', (d.type || 'Document') + (d.numero ? ' N° ' + d.numero : '') + ' · ' + (d.prestataire || ''), 'prestataires', 'prestataire_docs', d.id));
    }
    if (table === 'stock_articles') for (const b of S.all('achats_besoins').filter(x => n(x.article) === n(r.designation)).slice(0, 10)) add(L('clipboard-list', 'Besoin du ' + U.fmtDate(b.date) + (b.unite ? ' · ' + b.unite : '') + (b.bc_numero ? ' · BC ' + b.bc_numero : ''), 'achats', 'achats_besoins', b.id));
    return out;
  };
  P.ouvrirLiens = async function (table, r) {
    const l = P.liensDe(table, r);
    if (!l.length) { UI.toast('Aucun élément relié trouvé.', 'info'); return; }
    let choisi = null;
    await UI.modal('Éléments reliés', `<p class="help">Clique pour ouvrir l’élément dans sa page.</p><div class="liens-l">${l.map((x, i) => `<button class="btn liens-b" data-li="${i}">${UI.lu(x.icone)} ${esc(x.quoi)}</button>`).join('')}</div>`,
      [{ label: 'Fermer', value: null }], { onOpen: ov => ov.querySelectorAll('[data-li]').forEach(b => b.onclick = () => { choisi = l[Number(b.dataset.li)]; const x = ov.querySelector('[data-x]') || [...ov.querySelectorAll('button')].find(y => y.textContent.trim() === 'Fermer'); if (x) x.click(); }) });
    if (choisi) choisi.go();
  };
  const SANS = new Set(['parametres', 'listes', 'journal', 'pieces_jointes']);
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && cfg.table && !SANS.has(cfg.table) && !(cfg.actions || []).some(a => a.liens)) {
      const t = cfg.table;
      cfg = Object.assign({}, cfg, { actions: (cfg.actions || []).concat([{ label: 'Liens', icon: 'external-link', liens: true, title: 'Éléments reliés (prestataire, BC, projet, facture…)', show: o => { try { return P.liensDe(t, o.row).length > 0; } catch (e) { return false; } }, run: o => P.ouvrirLiens(t, S.get(t, o.id) || o.row) }]) });
    }
    return grid0.call(this, container, cfg);
  };
})(window);

// Maintenance reliée à tous les appareils (10/11 18h06) : équipements, imprimantes, ordinateurs.
// - « Maintenance d’un appareil » en haut des pages Maintenance et travaux, Encres et imprimantes, Parc informatique :
//   on choisit l’appareil dans une seule liste, la fiche de saisie qui convient s’ouvre.
// - Bouton « Maintenance » sur chaque imprimante et chaque ordinateur ; liens dans les deux sens (bouton « Liens »).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const n = v => String(v || '').trim().toUpperCase();
  const nomPoste = r => r.code_machine || r.serie || ('N° ' + (r.numero || r.id));
  const libPoste = r => [nomPoste(r), r.type, r.marque, r.utilisateur].filter(Boolean).join(' · ');
  const auj = () => U.iso(U.todayReal());

  P.appareils = function () {
    const out = [];
    for (const r of S.all('equipements')) out.push({ kind: 'equipement', cle: 'e' + r.id, row: r, lib: 'Équipement · ' + [r.code, r.designation || r.categorie, r.site].filter(Boolean).join(' · ') });
    for (const r of S.all('imprimantes')) out.push({ kind: 'imprimante', cle: 'i' + r.id, row: r, lib: 'Imprimante · ' + [r.code, r.marque, r.modele, r.emplacement || r.departement].filter(Boolean).join(' · ') });
    for (const r of S.all('parc_info')) out.push({ kind: 'poste', cle: 'p' + r.id, row: r, lib: 'Ordinateur · ' + libPoste(r) });
    return out;
  };
  // Panne, réparation ou maintenance d’un ordinateur (historique du Parc informatique)
  P.posteMaint = async function (r) {
    const v = await UI.modal('Maintenance de l’ordinateur ' + nomPoste(r), UI.formHtml([
      { key: 'date', label: 'Date', type: 'date', value: auj(), required: true },
      { key: 'type', label: 'Type', type: 'select', options: ['Panne', 'Réparation', 'Maintenance', 'Mise à jour ou réinstallation', 'Remplacement de pièce', 'Autre'], value: 'Panne' },
      { key: 'description', label: 'Description', type: 'textarea', value: '' },
      { key: 'prestataire', label: 'Prestataire', value: '', list: P.prestNames ? P.prestNames() : [] },
      { key: 'cout', label: 'Coût (FCFA)', type: 'money', value: '' },
      { key: 'statut', label: 'Statut', type: 'select', options: ['À faire', 'En cours', 'Fait'], value: 'À faire' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await S.insert('parc_info_suivi', { date: v.date, poste: nomPoste(r), type: v.type, utilisateur: r.utilisateur || null, unite: r.unite || null, prestataire: v.prestataire || null, cout: U.num(v.cout), description: v.description || null, statut: v.statut, ordre: S.all('parc_info_suivi').length + 1 });
    if (v.prestataire && !S.all('prestataires').some(p => U.norm(p.nom || '') === U.norm(v.prestataire))) await S.insert('prestataires', { nom: v.prestataire, activite: 'Informatique', ordre: S.all('prestataires').length + 1 });
    UI.toast('Maintenance notée dans l’historique du poste', 'ok');
    App.render();
  };
  P.maintAppareil = function (a) {
    if (!a) return P.maintIntervention && P.maintIntervention();
    if (a.kind === 'equipement') return P.maintIntervention({ equipement: a.row.code, titre: 'Intervention · ' + (a.row.code || '') + ' ' + (a.row.designation || '') });
    if (a.kind === 'imprimante') return P.encresMaint(a.row.code, 'Panne signalée');
    return P.posteMaint(a.row);
  };
  P.maintChoisir = async function () {
    const L = P.appareils();
    let q = '';
    const v = await UI.modal('Maintenance d’un appareil', `<p class="help">Équipements (climatiseurs, groupe, pompes…), imprimantes et ordinateurs dans une seule liste. Choisis « Autre » pour des travaux sans appareil (peinture, plomberie…).</p>
      <label class="fld full"><span>Chercher</span><input type="search" data-q placeholder="Code, marque, utilisateur, bureau…"></label>
      <label class="fld full"><span>Appareil</span><select name="app" size="10" style="height:auto">${['<option value="">Autre (travaux sans appareil)</option>'].concat(L.map(a => `<option value="${a.cle}">${esc(a.lib)}</option>`)).join('')}</select></label>`,
      [{ label: 'Annuler', value: null }, { label: 'Continuer', value: 'form', primary: true }],
      { wide: true, onOpen: ov => { const s = ov.querySelector('[name="app"]'), i = ov.querySelector('[data-q]'); i.focus(); i.oninput = () => { q = U.norm(i.value); [...s.options].forEach(o => { o.hidden = !!q && !U.norm(o.textContent).includes(q); }); }; s.ondblclick = () => { const b = [...ov.querySelectorAll('.btn.primary')].pop(); if (b) b.click(); }; } });
    if (!v) return;
    P.maintAppareil(L.find(a => a.cle === v.app) || null);
  };
  // Bouton en haut des trois pages de maintenance
  const PAGES = ['maintenance', 'encres', 'informatique'];
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (PAGES.includes(App.page)) {
        const hb = document.querySelector('#main .page-head .head-btns');
        if (hb && !hb.querySelector('[data-mapp]')) { const b = document.createElement('button'); b.className = 'btn'; b.dataset.mapp = 1; b.title = 'Noter une panne, une réparation ou un entretien sur n’importe quel appareil'; b.innerHTML = UI.lu('wrench') + ' Maintenance d’un appareil'; b.onclick = () => P.maintChoisir(); hb.insertBefore(b, hb.children[1] || null); }
      }
    } catch (e) { /* */ }
    return out;
  };
  // Bouton « Maintenance » sur chaque imprimante et chaque ordinateur
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && (cfg.table === 'imprimantes' || cfg.table === 'parc_info') && !(cfg.actions || []).some(a => a.mapp)) {
      const kind = cfg.table === 'imprimantes' ? 'imprimante' : 'poste';
      cfg = Object.assign({}, cfg, { actions: [{ label: 'Maintenance', icon: 'wrench', mapp: true, title: 'Noter une panne, une réparation ou une maintenance', run: o => P.maintAppareil({ kind, row: S.get(cfg.table, o.id) || o.row }) }].concat(cfg.actions || []) });
    }
    return grid0.call(this, container, cfg);
  };
  // Liens dans les deux sens
  const l0 = P.liensDe;
  if (l0) P.liensDe = function (table, r) {
    const out = l0.apply(this, arguments);
    if (!r) return out;
    const add = (icone, quoi, page, t, id) => { if (!out.some(x => x.quoi === quoi)) out.push({ icone, quoi, go: () => App.go(page, { table: t, id }) }); };
    if (table === 'imprimantes') {
      for (const m of S.all('imprimantes_maint').filter(m => n(m.imprimante) === n(r.code))) add('wrench', 'Maintenance du ' + U.fmtDate(m.date) + ' : ' + (m.type || '') + (m.description ? ' · ' + m.description : ''), 'encres', 'imprimantes_maint', m.id);
      out.push({ icone: 'file-text', quoi: 'Fiche de vie de l’imprimante', go: () => { UI.printDoc('Fiche de vie', P.ficheVieAppareilHtml('imprimante', r), true); } });
    }
    if (table === 'parc_info') {
      for (const m of S.all('parc_info_suivi').filter(m => n(m.poste) === n(nomPoste(r)))) add('history', U.fmtDate(m.date) + ' · ' + (m.type || '') + (m.description ? ' · ' + m.description : ''), 'informatique', 'parc_info_suivi', m.id);
      out.push({ icone: 'file-text', quoi: 'Fiche de vie de l’ordinateur', go: () => { UI.printDoc('Fiche de vie', P.ficheVieAppareilHtml('poste', r), true); } });
    }
    if (table === 'imprimantes_maint' && r.imprimante) { const i = S.all('imprimantes').find(x => n(x.code) === n(r.imprimante)); if (i) add('printer', 'Imprimante : ' + [i.code, i.marque, i.modele].filter(Boolean).join(' · '), 'encres', 'imprimantes', i.id); }
    if (table === 'parc_info_suivi' && r.poste) { const p = S.all('parc_info').find(x => n(nomPoste(x)) === n(r.poste)); if (p) add('monitor', 'Ordinateur : ' + libPoste(p), 'informatique', 'parc_info', p.id); }
    return out;
  };
})(window);

// Export complet et import complet (10/11 18h36) : un .zip avec les données et toutes les pièces jointes.
// Côté Windows : MainWindow.ExportComplet.cs (ops exportComplet et importComplet, administrateur).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  P.donneesExport = function () {
    const tables = {}; let n = 0;
    for (const t of Object.keys(S.schema.tables)) { tables[t] = S.all(t).map(r => Object.assign({}, r)); n += tables[t].length; }
    return { doc: { format: 'suivi-ad-export', version: App.VERSION, exporte_le: new Date().toISOString(), lignes: n, tables }, n };
  };
  P.exporterComplet = async function () {
    if (API.host !== 'windows') { UI.toast('L’export complet (.zip avec les pièces jointes) se fait dans le logiciel Windows. Ici : export des données seules.', 'info'); return P.exporterBase(); }
    const { doc, n } = P.donneesExport();
    App.busy(true, 'Préparation de l’export complet (données et pièces jointes)…');
    try {
      const r = await API.call({ op: 'exportComplet', json: JSON.stringify(doc), name: 'SUIVI-AD-complet-' + U.iso(U.todayReal()) + '.zip' });
      App.busy(false);
      if (r && r.path) await UI.modal('Export complet terminé', `<p>Fichier : <b>${U.esc(r.path)}</b></p><p>${n} ligne(s) de données et ${r.fichiers} pièce(s) jointe(s) (${U.fmtNum(Math.round((r.taille || 0) / 1048576 * 10) / 10)} Mo).</p><p class="help">Ce fichier n’est pas chiffré : garde-le en lieu sûr. Pour tout reprendre : Données › « Importer un export complet ».</p>`);
      return r;
    } catch (e) { App.busy(false); UI.toast('Export impossible : ' + (e.message || e) + (/relié|réseau|principal/i.test(String(e.message || e)) ? '' : ''), 'err'); return null; }
  };
  P.importerComplet = async function () {
    if (API.host !== 'windows') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.hidden = true; document.body.appendChild(i); i.onchange = () => { const f = i.files[0]; i.remove(); if (f) P.importerBase(f); }; i.click(); return; }
    let r;
    try { r = await API.call({ op: 'importComplet' }); } catch (e) { UI.toast('Import impossible : ' + (e.message || e), 'err'); return; }
    if (!r || r.cancelled) return;
    if (r.fichiers || r.gardes) UI.toast(r.fichiers + ' pièce(s) jointe(s) recopiée(s)' + (r.gardes ? ', ' + r.gardes + ' déjà présente(s) gardée(s)' : ''), 'ok');
    const texte = r.texte;
    return P.importerBase({ name: r.nom, text: async () => texte });
  };
  const c0 = P.cardBase;
  if (c0) P.cardBase = function (el) {
    const out = c0.apply(this, arguments);
    try {
      const io = el.querySelector('.base-card .base-io');
      if (io && !io.querySelector('[data-expc]')) {
        const d = document.createElement('div'); d.className = 'base-b';
        d.innerHTML = `${UI.lu('database-backup')}<div><b>Export complet (données et pièces jointes)</b><p>Un seul fichier .zip avec toutes les données et tous les fichiers joints (scans, PDF). Pour changer de PC ou tout garder.</p><button class="btn primary" data-expc>Exporter tout (.zip)</button> <button class="btn" data-impc>Importer un export complet…</button></div>`;
        io.insertBefore(d, io.children[2] || null);
        d.querySelector('[data-expc]').onclick = () => P.exporterComplet();
        d.querySelector('[data-impc]').onclick = () => P.importerComplet();
      }
      const h = [...el.querySelectorAll('.base-card .help')].find(p => /ne sont pas dans l’export/.test(p.textContent));
      if (h) h.textContent = 'L’export .json garde seulement les liens des fichiers joints. Pour emporter aussi les fichiers, utilise « Export complet (.zip) ». L’import complet recopie les pièces jointes qui manquent, puis demande « Fusionner » ou « Utiliser la base importée ».';
    } catch (e) { /* */ }
    return out;
  };
})(window);

// Accueil : la « Performance générale » devient une barre avec son pourcentage dans la rubrique « Indicateurs du mois »
// (10/11 18h30 et 18h41). La carte chiffrée peut revenir : réglage « accueil_perf_carte ».
(function (G) {
  const P = G.Pages, App = G.App, S = G.S, U = G.U, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'accueil_perf_carte')) L.PARAMS.push({ cle: 'accueil_perf_carte', libelle: 'Accueil : garder aussi la carte « Performance générale » (oui / non)', def: 'non', type: 'text', groupe: 'Apparence et navigation' });
  const pct = v => Math.round((v || 0) * 100) + ' %';
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'accueil' || !App.C) return out;
      const main = document.getElementById('main'), C = App.C;
      const dd = main.querySelector('.dd[data-ddk="indOpen"]');
      if (dd && !dd.querySelector('.perf-bar')) {
        const ok = C.perf >= C.ciblePerf;
        const b = document.createElement('div'); b.className = 'perf-bar link'; b.title = 'Ouvrir la page Indicateurs';
        b.innerHTML = `<div class="pb-h">Performance générale <b class="${ok ? 'ok' : 'ko'}">${pct(C.perf)}</b></div>
          <div class="pb-t"><div class="pb-f ${ok ? '' : 'ko'}" style="width:${Math.max(0, Math.min(100, Math.round(C.perf * 100)))}%"></div><div class="pb-c" style="left:${Math.round(C.ciblePerf * 100)}%" title="Cible ${pct(C.ciblePerf)}"></div></div>
          <div class="pb-s"><span>Cible ${pct(C.ciblePerf)} · ${U.esc(C.perfEtat || '')}</span><span>${C.perfPrec !== undefined && C.perfPrec !== null ? ((C.perf - C.perfPrec) >= 0 ? '▲ +' : '▼ ') + Math.round((C.perf - C.perfPrec) * 100) + ' pts sur un mois' : ''}</span></div>`;
        b.onclick = () => App.go('indicateurs');
        dd.insertBefore(b, dd.firstChild);
        const btn = dd.querySelector('[data-dd] span'); if (btn) btn.textContent = 'Détail des indicateurs du mois';
      }
      if (!/^o/i.test(String(S.param('accueil_perf_carte', 'non')))) {
        const k = [...main.querySelectorAll('.kpis > .kpi')].find(x => /performance générale/i.test((x.querySelector('.kpi-l') || {}).textContent || ''));
        if (k) k.remove();
      }
    } catch (e) { console.warn('perf', e); }
    return out;
  };
})(window);

// Études et projets (10/11 18h10 : « repenser, liaisons avec les BC, simplifier, professionnel, facilement exploitable »)
// - Barre de recherche et filtres au-dessus des cartes : Tous, Bloqués, À traiter, À jour, Sans BC, À facturer.
// - Sur chaque carte, une ligne « BC » par étude : reçu (N°), facturé, ou manquant. Un clic ouvre la page Bons de commande sur le projet.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const ETU = [['pb', 'Permis', 'etape_commune'], ['ai', 'Autorisation', 'etape_minee'], ['eies', 'EIES', 'etape_eies'], ['eval', 'Éval. site', 'etape_eval']];
  const oui = v => /^(oui|o|x|1|true|reçu|recu)$/i.test(String(v || '').trim());
  const facture = v => /factur/i.test(String(v || ''));
  P.pvFiltre = P.pvFiltre || 'tous'; P.pvCherche = P.pvCherche || '';
  P.projetBC = function (pr) {
    const bc = S.all('bons_commande').find(b => U.norm(b.projet || '') === U.norm(pr.nom || ''));
    const L = ETU.map(([k, nom, ek]) => {
      const etude = !U.isBlank(pr[ek]); const recu = bc && oui(bc[k + '_bc']); const fact = bc && recu && (facture(bc[k + '_fact']) || facture(bc.facture));
      return { k, nom, etude, recu, fact, num: bc ? bc[k + '_num'] : null };
    }).filter(x => x.etude || x.recu);
    return { bc, L, sansBc: L.some(x => x.etude && !x.recu), aFacturer: L.some(x => x.recu && !x.fact) };
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'projets') return out;
      const c3 = document.querySelector('#main .pv-cartes'); if (!c3 || c3.querySelector('.pv-tool')) return out;
      const cartes = [...c3.querySelectorAll('.pv-card[data-fp]')];
      const info = new Map();
      for (const c of cartes) {
        const pr = S.get('projets', Number(c.dataset.fp)); if (!pr) continue;
        const B = P.projetBC(pr); info.set(c, { pr, B });
        if (B.L.length) {
          const d = document.createElement('div'); d.className = 'pv-bc';
          d.innerHTML = `<span class="pv-bc-l">BC</span>` + B.L.map(x => `<button class="pv-bc-c ${x.fact ? 'f' : x.recu ? 'r' : 'm'}" data-bcp="${pr.id}" title="${esc(x.nom + (x.recu ? ' : BC reçu' + (x.num ? ' N° ' + x.num : '') + (x.fact ? ', facturé' : ', à facturer') : ' : pas encore de BC'))}">${esc(x.nom)} ${x.fact ? '✓✓' : x.recu ? '✓' : '—'}</button>`).join('');
          const f = c.querySelector('.pv-c-f'); if (f) f.before(d); else c.appendChild(d);
        }
      }
      c3.querySelectorAll('[data-bcp]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const pr = S.get('projets', Number(b.dataset.bcp)); const bc = pr && P.projetBC(pr).bc; App.go('bc', bc ? { table: 'bons_commande', id: bc.id } : null); });
      const n = f => cartes.filter(c => f(c, info.get(c))).length;
      const FILTRES = [['tous', 'Tous', () => true], ['red', 'Bloqués', c => c.classList.contains('t-red')], ['orange', 'À traiter', c => c.classList.contains('t-orange')], ['green', 'À jour', c => c.classList.contains('t-green')], ['sansbc', 'Sans BC', (c, i) => i && i.B.sansBc], ['facturer', 'Obtenus à facturer', c => { const o = ((App.C && App.C.projets) || []).find(x => x.id === Number(c.dataset.fp)); return !!(o && o.aFacturer); }]];
      const tool = document.createElement('div'); tool.className = 'pv-tool';
      tool.innerHTML = `<input type="search" data-pvq placeholder="Chercher un projet…" value="${esc(P.pvCherche)}"><div class="pv-chips">${FILTRES.map(([k, l, f]) => `<button class="pv-chip ${P.pvFiltre === k ? 'on' : ''}" data-pvf="${k}">${esc(l)} <b>${n(f)}</b></button>`).join('')}</div><span class="pv-leg2"><i class="f">✓✓</i> BC reçu et facturé <i class="r">✓</i> BC reçu <i class="m">—</i> pas de BC</span>`;
      const grid = c3.querySelector('.pv-grid'); if (grid) grid.before(tool); else c3.appendChild(tool);
      const appliquer = () => { const f = (FILTRES.find(x => x[0] === P.pvFiltre) || FILTRES[0])[2]; const q = U.norm(P.pvCherche); for (const c of cartes) c.hidden = !(f(c, info.get(c)) && (!q || U.norm(c.textContent).includes(q))); };
      tool.querySelectorAll('[data-pvf]').forEach(b => b.onclick = () => { P.pvFiltre = b.dataset.pvf; tool.querySelectorAll('[data-pvf]').forEach(x => x.classList.toggle('on', x === b)); appliquer(); });
      tool.querySelector('[data-pvq]').oninput = e => { P.pvCherche = e.target.value; appliquer(); };
      appliquer();
    } catch (e) { console.warn('projets', e); }
    return out;
  };
})(window);

// Lot du 10/11 19h43 () :
// - Rapport du mois : le carburant reprend tout seul les pleins, les dotations du mois (coupons + espèces) et les sorties
//   de coupons, classés en Véhicules, Groupe électrogène et Dotations du personnel (mots réglables dans Paramètres).
// - Accueil : rubrique « Urgences par sujet » retirée (réglage « accueil_urg_sujet » pour la remettre).
// - Garages et prestataires reliés : choix dans la liste des prestataires, proposition d’ajouter un nom nouveau,
//   bouton « Prestataire ou garage » dans Parc automobile, liens dans les deux sens, carte « Maintenance et entretien »
//   sur la fiche du prestataire, bloc « Maintenance et entretien par prestataire » dans le rapport du mois.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  const esc = U.esc;
  const n = v => U.norm(String(v || ''));
  const memeNom = (a, b) => (P.matchName ? P.matchName(a, b) : n(a) === n(b));
  const ym = v => String(v || '').slice(0, 7);
  const money = v => U.fmtNum(U.n0(v)) + ' FCFA';
  const add = p => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
  add({ cle: 'accueil_urg_sujet', libelle: 'Accueil : montrer la rubrique « Urgences par sujet » (oui / non)', def: 'non', type: 'text', groupe: 'Apparence et navigation' });
  add({ cle: 'carb_mots_ge', libelle: 'Carburant : mots qui désignent un groupe électrogène dans les dotations et les pleins (séparés par ;)', def: 'GE;groupe;générateur', type: 'text', groupe: 'Rapport du mois' });
  add({ cle: 'carb_mots_vehicule', libelle: 'Carburant : mots qui désignent un véhicule de service dans les dotations (séparés par ;)', def: 'fourgon;véhicule;voiture;pick;prado;ranger;camion;moto;bus;navette', type: 'text', groupe: 'Rapport du mois' });
  add({ cle: 'rapport_bloc_carburant', libelle: 'Rapport du mois : montrer le bloc « Carburant du mois » (oui / non)', def: 'oui', type: 'text', groupe: 'Rapport du mois' });
  add({ cle: 'rapport_bloc_prestataires', libelle: 'Rapport du mois : montrer le bloc « Maintenance et entretien par prestataire » (oui / non)', def: 'oui', type: 'text', groupe: 'Rapport du mois' });
  add({ cle: 'prest_proposer_ajout', libelle: 'Proposer d’ajouter aux Prestataires un garage ou un prestataire tapé qui n’y est pas encore (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const oui = k => /^o/i.test(String(S.param(k, 'oui')));

  // ---------- Carburant du mois ----------
  const defP = k => ((L.PARAMS || []).find(x => x.cle === k) || {}).def;
  const mots = k => String(S.param(k, defP(k)) || '').split(/\s*;\s*/).map(n).filter(Boolean).map(w => {
    const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^a-z0-9])' + e + (w.length <= 3 ? '($|[^a-z0-9])' : ''));
  });
  const categorie = txt => {
    const t = n(txt); if (!t) return null;
    if (mots('carb_mots_ge').some(r => r.test(t))) return 'Groupe électrogène';
    if (mots('carb_mots_vehicule').some(r => r.test(t))) return 'Véhicules';
    if (S.all('vehicules').some(v => (v.nom && n(v.nom) === t) || (v.immatriculation && t.includes(n(v.immatriculation))))) return 'Véhicules';
    return null;
  };
  P.carbCategorie = categorie;
  P.carbMois = function (m) {
    const out = [];
    for (const r of S.all('carburant').filter(r => !r.annule && ym(r.date) === m)) out.push({ src: 'Plein', qui: r.vehicule || 'Véhicule non indiqué', cat: categorie(r.vehicule) === 'Groupe électrogène' ? 'Groupe électrogène' : 'Véhicules', mt: U.n0(r.montant), litres: U.n0(r.litres), detail: [U.fmtDate(r.date), r.station, r.litres ? U.fmtNum(r.litres, 0) + ' l' : ''].filter(Boolean).join(' · ') });
    const so = P.sortiesCoupons ? P.sortiesCoupons(m) : S.all('coupons_sorties').filter(r => (r.mois || ym(r.date)) === m);
    // Les coupons restés au coffre ne comptent pas (10/11 20h08) : seulement ce qui est remis ou sorti.
    for (const r of S.all('dotations_mois').filter(r => r.mois === m)) {
      const cat = categorie(r.utilisateur) || 'Dotations du personnel';
      const mt = U.n0(r.coupons) + U.n0(r.especes), det = [U.n0(r.coupons) ? 'coupons ' + U.fmtNum(r.coupons) : '', U.n0(r.especes) ? 'espèces ' + U.fmtNum(r.especes) : ''].filter(Boolean).join(' · ');
      if (mt) out.push({ src: 'Dotation', qui: r.utilisateur || '', cat, mt, litres: 0, detail: det });
    }
    for (const r of so.filter(r => !r.annule)) { const mt = U.n0(r.valeur) * (U.num(r.nombre) === null ? 1 : U.n0(r.nombre)); if (!mt) continue; const c = /groupe/i.test(r.motif || '') ? 'Groupe électrogène' : /v[ée]hicule/i.test(r.motif || '') ? 'Véhicules' : (categorie(r.beneficiaire) || 'Autres sorties de coupons'); out.push({ src: 'Sortie de coupons', qui: r.beneficiaire || r.motif || '', cat: c, mt, litres: 0, detail: [U.fmtDate(r.date), r.motif].filter(Boolean).join(' · ') }); }
    const ORD = ['Véhicules', 'Groupe électrogène', 'Dotations du personnel', 'Autres sorties de coupons'];
    const parCat = ORD.map(c => { const l = out.filter(x => x.cat === c); return { cat: c, n: l.length, mt: U.sum(l.map(x => x.mt)) }; }).filter(x => x.n);
    // Carburant = véhicules et groupe électrogène qui ont consommé dans le mois ; déplacements = dotations du personnel (10/11 20h41)
    const estCarb = x => x.cat === 'Véhicules' || x.cat === 'Groupe électrogène';
    const C1 = out.filter(x => estCarb(x) && x.mt > 0), D1 = out.filter(x => !estCarb(x) && x.mt > 0);
    return { L: out, tot: U.sum(out.map(x => x.mt)), carb: U.sum(C1.map(x => x.mt)), depl: U.sum(D1.map(x => x.mt)), Lcarb: C1, Ldepl: D1, nbConso: new Set(C1.map(x => n(x.qui))).size, litres: U.sum(out.map(x => x.litres)), pleins: out.filter(x => x.src === 'Plein').length, parCat };
  };
  P.rapCarbHtml = function (CM) {
    if (!CM || !CM.L.length || !oui('rapport_bloc_carburant')) return '';
    const td = (v, c) => `<td class="${c || ''}">${v}</td>`;
    // Carburant : un véhicule ou groupe par ligne (pleins, dotation, sorties regroupés)
    const V = new Map();
    for (const x of CM.Lcarb) { const k = n(x.qui); const o = V.get(k) || { qui: x.qui, cat: x.cat, mt: 0, litres: 0, det: [] }; o.mt += x.mt; o.litres += x.litres || 0; o.det.push(x.src + (x.detail ? ' (' + x.detail + ')' : '')); V.set(k, o); }
    const veh = [...V.values()].sort((a, b) => a.cat.localeCompare(b.cat) || b.mt - a.mt);
    const carb = veh.length ? `<div class="rap-blk rap-tb"><h3>Carburant des véhicules <small>${veh.length}</small><span class="rap-tb-s">Total ${esc(money(CM.carb))}${CM.litres ? ' · ' + U.fmtNum(CM.litres, 0) + ' litres' : ''}</span></h3>
      <table class="rap-s rap-t2"><thead><tr><th>Véhicule ou groupe</th><th>Type</th><th>Origine</th><th class="num">Litres</th><th class="num">Montant (FCFA)</th></tr></thead><tbody>${veh.map(o => `<tr>${td('<b>' + esc(o.qui) + '</b>')}${td(esc(o.cat === 'Véhicules' ? 'Véhicule' : o.cat))}${td(esc(o.det.join(' ; ')))}${td(o.litres ? U.fmtNum(o.litres, 0) : '', 'num')}${td('<b>' + U.fmtNum(o.mt) + '</b>', 'num')}</tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">Total carburant des véhicules</td><td class="num"><b>${U.fmtNum(CM.carb)}</b></td></tr></tfoot></table></div>`
      : '<div class="rap-blk rap-tb"><h3>Carburant des véhicules</h3><p class="rap-note">Aucun véhicule n’a consommé de carburant noté ce mois (pleins, dotations remises ou coupons sortis).</p></div>';
    const dep = CM.Ldepl.slice().sort((a, b) => b.mt - a.mt);
    const depl = dep.length ? `<div class="rap-blk rap-tb"><h3>Frais de déplacement <small>${dep.length}</small><span class="rap-tb-s">Total ${esc(money(CM.depl))}</span></h3>
      <table class="rap-s rap-t2"><thead><tr><th>Bénéficiaire</th><th>Origine</th><th>Détail</th><th class="num">Montant (FCFA)</th></tr></thead><tbody>${dep.map(x => `<tr>${td('<b>' + esc(x.qui) + '</b>')}${td(esc(x.src))}${td(esc(x.detail || ''))}${td(U.fmtNum(x.mt), 'num')}</tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">Total frais de déplacement</td><td class="num"><b>${U.fmtNum(CM.depl)}</b></td></tr></tfoot></table></div>` : '';
    return `<div class="rap-sec"><h3 class="rap-sec-h">Carburant et frais de déplacement</h3>${carb}${depl}</div>`;
  };

  // Entretiens des véhicules du mois en tableau (10/11 20h08)
  P.rapEntHtml = function (ent) {
    if (!ent || !ent.length) return '';
    const td = (v, c) => `<td class="${c || ''}">${v}</td>`;
    const L2 = ent.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const tot = U.sum(L2.map(x => U.n0(x.montant)));
    const parV = {}; L2.forEach(x => { const k = x.vehicule || 'Véhicule non indiqué'; parV[k] = (parV[k] || 0) + U.n0(x.montant); });
    return `<div class="rap-sec"><h3 class="rap-sec-h">Entretien des véhicules</h3><div class="rap-blk rap-tb"><h3>Entretiens et réparations du mois <small>${L2.length}</small><span class="rap-tb-s">Total ${esc(money(tot))} · ${Object.keys(parV).length} véhicule(s)</span></h3>
      <table class="rap-s rap-t2"><thead><tr><th>Date</th><th>Véhicule</th><th>Travaux</th><th>Garage</th><th class="num">Kilométrage</th><th class="num">Montant (FCFA)</th></tr></thead><tbody>${L2.map(x => `<tr>${td(esc(U.fmtDate(x.date)), 'nowrap')}${td('<b>' + esc(x.vehicule || '') + '</b>')}${td(esc([x.type, x.note].filter(Boolean).join(' · ')))}${td(esc(x.garage || ''))}${td(x.km ? U.fmtNum(x.km, 0) : '', 'num')}${td('<b>' + U.fmtNum(U.n0(x.montant)) + '</b>', 'num')}</tr>`).join('')}</tbody>
      <tfoot>${Object.keys(parV).length > 1 ? Object.entries(parV).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr class="sub"><td colspan="5">${esc(k)}</td><td class="num">${U.fmtNum(v)}</td></tr>`).join('') : ''}<tr><td colspan="5">Total entretien des véhicules</td><td class="num"><b>${U.fmtNum(tot)}</b></td></tr></tfoot></table></div></div>`;
  };

  // ---------- Maintenance et entretien par prestataire ----------
  P.maintParPrestataire = function (m) {
    const SRC = [
      ['interventions', 'Maintenance et travaux', r => r.prestataire, r => r.montant, r => r.equipement || r.objet || r.domaine],
      ['entretien', 'Garage (véhicules)', r => r.garage, r => r.montant, r => r.vehicule],
      ['imprimantes_maint', 'Imprimantes', r => r.prestataire, r => r.cout, r => r.imprimante],
      ['parc_info_suivi', 'Informatique', r => r.prestataire, r => r.cout, r => r.poste]
    ];
    const M = new Map(), app = new Map();
    for (const [t, lib, fp, fm, fa] of SRC) for (const r of S.all(t).filter(r => !r.annule && ym(r.date) === m)) {
      const brut = String(fp(r) || '').trim(); const p = brut ? S.all('prestataires').find(x => memeNom(x.nom, brut)) : null;
      const k = p ? 'p' + p.id : brut ? 'n' + n(brut) : '-';
      const o = M.get(k) || { nom: p ? p.nom : brut || 'Prestataire non indiqué', connu: !!p, id: p ? p.id : null, par: {}, nb: 0, mt: 0 };
      o.par[lib] = (o.par[lib] || 0) + U.n0(fm(r)); o.nb++; o.mt += U.n0(fm(r)); M.set(k, o);
      const a = String(fa(r) || '').trim(); if (a) app.set(lib + ' · ' + a, (app.get(lib + ' · ' + a) || 0) + 1);
    }
    return { L: [...M.values()].sort((a, b) => b.mt - a.mt || b.nb - a.nb), cols: SRC.map(s => s[1]), app: [...app.entries()].sort((a, b) => b[1] - a[1]) };
  };
  P.rapPrestHtml = function (m) {
    if (!oui('rapport_bloc_prestataires')) return '';
    const R = P.maintParPrestataire(m); if (!R.L.length) return '';
    const cols = R.cols.filter(c => R.L.some(o => o.par[c] !== undefined));
    const td = (v, c) => `<td class="${c || ''}">${v}</td>`;
    return `<div class="rap-sec"><h3 class="rap-sec-h">Maintenance et entretien par prestataire</h3>
      <div class="rap-blk rap-tb"><h3>Prestataires et garages du mois <small>${R.L.length}</small><span class="rap-tb-s">Total ${esc(money(U.sum(R.L.map(o => o.mt))))} · ${U.sum(R.L.map(o => o.nb))} intervention(s)</span></h3>
      <table class="rap-s rap-t2"><thead><tr><th>Prestataire</th>${cols.map(c => `<th class="num">${esc(c)}</th>`).join('')}<th class="num">Interv.</th><th class="num">Total (FCFA)</th></tr></thead><tbody>${R.L.map(o => `<tr>${td('<b>' + esc(o.nom) + '</b>' + (o.connu || o.nom === 'Prestataire non indiqué' ? '' : ' <small>(pas dans Prestataires)</small>'))}${cols.map(c => td(o.par[c] ? U.fmtNum(o.par[c]) : (o.par[c] === 0 ? '0' : ''), 'num')).join('')}${td(o.nb, 'num')}${td('<b>' + U.fmtNum(o.mt) + '</b>', 'num')}</tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td>${cols.map(c => `<td class="num">${U.fmtNum(U.sum(R.L.map(o => o.par[c] || 0)))}</td>`).join('')}<td class="num">${U.sum(R.L.map(o => o.nb))}</td><td class="num"><b>${U.fmtNum(U.sum(R.L.map(o => o.mt)))}</b></td></tr></tfoot></table></div>
      ${R.app.length ? `<p class="rap-note"><b>Appareils et véhicules entretenus :</b> ${R.app.slice(0, 25).map(([k, v]) => esc(k) + (v > 1 ? ' (' + v + ')' : '')).join(' ; ')}${R.app.length > 25 ? ' ; …' : ''}</p>` : ''}</div>`;
  };

  // ---------- Ajouter un prestataire (depuis Parc automobile, Maintenance, ou un nom tapé) ----------
  P.ajouterPrestataire = async function (pre) {
    if (!CFG.prestataires) return null;
    const cfg = Object.assign({}, CFG.prestataires(App.C));
    cfg.newRow = () => Object.assign({ ordre: S.all('prestataires').length + 1 }, pre || {});
    const r = await S.undoable('Prestataire ajouté', () => UI.addForm(cfg, cfg.columns.filter(c => !c.calc)));
    if (r) { UI.toast('Prestataire ajouté : ' + (r.nom || (pre && pre.nom) || ''), 'ok'); App.render(); }
    return r;
  };
  const demandes = new Set();
  P.proposerPrestataire = async function (nom, activite) {
    nom = String(nom || '').trim();
    if (!nom || !oui('prest_proposer_ajout') || demandes.has(n(nom)) || S.all('prestataires').some(p => memeNom(p.nom, nom))) return;
    demandes.add(n(nom));
    const ok = await UI.confirm('Nouveau prestataire', '« ' + nom + ' » n’est pas encore dans Prestataires. L’ajouter pour le retrouver avec ses documents, ses bons de commande et ses interventions ?');
    if (ok) P.ajouterPrestataire({ nom, activite: activite || '' });
  };
  // Colonnes « prestataire » et « garage » : liste des prestataires, et proposition d’ajout pour un nom nouveau
  const CHAMPS = { entretien: ['garage', 'Garage, entretien des véhicules'], interventions: ['prestataire', 'Maintenance et travaux'], imprimantes_maint: ['prestataire', 'Maintenance des imprimantes'], parc_info_suivi: ['prestataire', 'Maintenance informatique'], equipements: ['prestataire', 'Maintenance des équipements'], extincteurs: ['prestataire', 'Extincteurs'], prestataire_docs: ['prestataire', ''] };
  const noms = () => S.all('prestataires').map(p => p.nom).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'));
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    const ch = cfg && CHAMPS[cfg.table];
    if (ch) {
      const [k, act] = ch;
      cfg = Object.assign({}, cfg, { columns: (cfg.columns || []).map(c => (c.key === k && !c.calc && !c.options && !c.list ? Object.assign({}, c, { options: () => noms(), combo: true }) : c)) });
      const oe = cfg.onEdit;
      cfg.onEdit = function (o, key, v) { const r = oe ? oe.apply(this, arguments) : null; if (key === k && v) setTimeout(() => P.proposerPrestataire(v, act), 400); return r; };
    }
    return grid0.call(this, container, cfg);
  };

  // ---------- Liens dans les deux sens ----------
  const l0 = P.liensDe;
  if (l0) P.liensDe = function (table, r) {
    const out = l0.apply(this, arguments);
    if (!r) return out;
    const ad = (icone, quoi, page, t, id) => { if (!out.some(x => x.quoi === quoi)) out.push({ icone, quoi, go: () => App.go(page, { table: t, id }) }); };
    if (table === 'entretien' && r.garage) { const p = S.all('prestataires').find(x => memeNom(x.nom, r.garage)); if (p) ad('truck', 'Garage (prestataire) : ' + p.nom, 'prestataires', 'prestataires', p.id); else out.push({ icone: 'plus', quoi: 'Ajouter « ' + r.garage + ' » aux prestataires', go: () => P.ajouterPrestataire({ nom: r.garage, activite: 'Garage, entretien des véhicules' }) }); }
    if (table === 'prestataires') {
      for (const e of S.all('entretien').filter(x => memeNom(x.garage, r.nom)).slice(0, 15)) ad('car', 'Entretien du ' + U.fmtDate(e.date) + ' · ' + (e.vehicule || '') + ' · ' + (e.type || ''), 'parc', 'entretien', e.id);
      for (const m of S.all('imprimantes_maint').filter(x => memeNom(x.prestataire, r.nom)).slice(0, 10)) ad('printer', 'Imprimante ' + (m.imprimante || '') + ' · ' + U.fmtDate(m.date) + ' · ' + (m.type || ''), 'encres', 'imprimantes_maint', m.id);
      for (const m of S.all('parc_info_suivi').filter(x => memeNom(x.prestataire, r.nom)).slice(0, 10)) ad('monitor', 'Ordinateur ' + (m.poste || '') + ' · ' + U.fmtDate(m.date) + ' · ' + (m.type || ''), 'informatique', 'parc_info_suivi', m.id);
      for (const x of S.all('extincteurs').filter(x => memeNom(x.prestataire, r.nom)).slice(0, 10)) ad('flame', 'Extincteur ' + (x.code || '') + ' · ' + (x.site || ''), 'maintenance', 'extincteurs', x.id);
    }
    if (table === 'interventions' && r.equipement) { const e = S.all('equipements').find(x => n(x.code) === n(r.equipement)); if (e && e.prestataire && !memeNom(e.prestataire, r.prestataire)) { const p = S.all('prestataires').find(x => memeNom(x.nom, e.prestataire)); if (p) ad('truck', 'Prestataire habituel de l’équipement : ' + p.nom, 'prestataires', 'prestataires', p.id); } }
    return out;
  };

  // ---------- Fiche prestataire : carte « Maintenance et entretien » ----------
  const f0 = P.fiche;
  if (f0) P.fiche = function (el, C, p) {
    const out = f0.apply(this, arguments);
    try {
      const L2 = [];
      for (const r of S.all('interventions').filter(x => memeNom(x.prestataire, p.nom))) L2.push({ d: r.date, quoi: 'Maintenance', obj: [r.equipement, r.objet || r.domaine].filter(Boolean).join(' · '), mt: r.montant, page: 'maintenance', t: 'interventions', id: r.id });
      for (const r of S.all('entretien').filter(x => memeNom(x.garage, p.nom))) L2.push({ d: r.date, quoi: 'Garage', obj: [r.vehicule, r.type].filter(Boolean).join(' · '), mt: r.montant, page: 'parc', t: 'entretien', id: r.id });
      for (const r of S.all('imprimantes_maint').filter(x => memeNom(x.prestataire, p.nom))) L2.push({ d: r.date, quoi: 'Imprimante', obj: [r.imprimante, r.type].filter(Boolean).join(' · '), mt: r.cout, page: 'encres', t: 'imprimantes_maint', id: r.id });
      for (const r of S.all('parc_info_suivi').filter(x => memeNom(x.prestataire, p.nom))) L2.push({ d: r.date, quoi: 'Informatique', obj: [r.poste, r.type].filter(Boolean).join(' · '), mt: r.cout, page: 'informatique', t: 'parc_info_suivi', id: r.id });
      if (!L2.length) return out;
      L2.sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')));
      const an = String(U.ymd(U.todayReal()).y);
      const c = document.createElement('div'); c.className = 'card mt-fiche';
      c.innerHTML = `<h2>Maintenance et entretien (${L2.length})</h2><p class="help">Total ${esc(money(U.sum(L2.map(x => x.mt))))} · cette année ${esc(money(U.sum(L2.filter(x => String(x.d || '').startsWith(an)).map(x => x.mt))))}. Un clic ouvre la ligne.</p><table class="evlist"><thead><tr><th>Date</th><th>Type</th><th>Appareil ou véhicule</th><th class="num">Montant</th></tr></thead><tbody>${L2.slice(0, 30).map((x, i) => `<tr class="link" data-mf="${i}"><td>${esc(U.fmtDate(x.d))}</td><td>${esc(x.quoi)}</td><td>${esc(x.obj)}</td><td class="num">${x.mt ? esc(U.fmtNum(U.n0(x.mt))) : ''}</td></tr>`).join('')}</tbody></table>`;
      const bc = el.querySelector('.bc-fiche'), kp = el.querySelector('.kpis');
      if (bc) bc.after(c); else if (kp) kp.after(c); else el.appendChild(c);
      c.querySelectorAll('[data-mf]').forEach(tr => tr.onclick = () => { const x = L2[Number(tr.dataset.mf)]; if (x.t === 'entretien') P.parcTab = 'entretien'; App.go(x.page, { table: x.t, id: x.id }); if (x.t === 'entretien') { P.parcTab = 'entretien'; App.render(); } });
    } catch (e) { console.warn('fiche maint', e); }
    return out;
  };

  // ---------- Rendu : accueil, Parc automobile ----------
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const main = document.getElementById('main');
      if (App.page === 'accueil' && !/^o/i.test(String(S.param('accueil_urg_sujet', 'non')))) { const d = main.querySelector('.dd[data-ddk="urgOpen"]'); if (d) d.remove(); }
      if (App.page === 'parc') {
        const hb = main.querySelector('.page-head .head-btns');
        if (hb && !hb.querySelector('[data-addprest]')) {
          const b = document.createElement('button'); b.className = 'btn'; b.dataset.addprest = '1'; b.title = 'Ajouter un garage ou un autre prestataire (il apparaît aussi dans Prestataires)';
          b.innerHTML = UI.lu('plus') + ' Prestataire ou garage';
          b.onclick = () => P.ajouterPrestataire({ activite: 'Garage, entretien des véhicules' });
          hb.appendChild(b);
        }
        // Onglet « Dépenses garage » : chaque garage ouvre sa fiche prestataire, ou propose de l’ajouter
        const t = main.querySelector('.gar .gar-cols .card table');
        if (t && !t.dataset.lie) {
          t.dataset.lie = '1';
          t.querySelectorAll('tbody tr').forEach(tr => {
            const b = tr.querySelector('td b'); if (!b) return; const nom = b.textContent.trim(); if (!nom || /non indiqu/i.test(nom)) return;
            const p = S.all('prestataires').find(x => memeNom(x.nom, nom));
            if (p) { tr.classList.add('link'); tr.title = 'Ouvrir la fiche du prestataire'; tr.onclick = () => App.go('prestataires', { table: 'prestataires', id: p.id }); }
            else { const a = document.createElement('button'); a.className = 'mini'; a.title = 'Ajouter ce garage aux prestataires'; a.innerHTML = UI.lu('plus'); a.style.marginLeft = '6px'; a.onclick = ev => { ev.stopPropagation(); P.ajouterPrestataire({ nom, activite: 'Garage, entretien des véhicules' }); }; b.after(a); }
          });
        }
      }
    } catch (e) { console.warn('lot 19h43', e); }
    return out;
  };
})(window);

// En ouvrant une page depuis le menu ou une autre page, tout s’affiche (10/11 20h08 : « montrer directement
// tous les prestataires ») : plus de fiche restée ouverte, plus de filtre ni de recherche gardés dans les tableaux.
// Réglage « nav_vue_complete » (oui / non).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'nav_vue_complete')) L.PARAMS.push({ cle: 'nav_vue_complete', libelle: 'En ouvrant une page, montrer toute la liste (sans fiche ouverte, filtre ni recherche gardés) (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const go0 = App.go;
  App.go = function (page, hl) {
    try {
      if (page && page !== App.page && !(hl && hl.table) && /^o/i.test(String(S.param('nav_vue_complete', 'oui')))) {
        P.ficheId = null; P.keepFiche = false;
        if (page === 'prestataires') P.prestTab = 'liste';
        P.pvFiltre = 'tous'; P.pvCherche = '';
        if (UI.gridState) for (const st of UI.gridState.values()) if (st && typeof st === 'object' && 'q' in st) { st.q = ''; st.status = ''; }
      }
    } catch (e) { /* rien */ }
    return go0.apply(this, arguments);
  };
})(window);

// Thèmes (10/11 20h14) : supprimer ou remettre une apparence dans Paramètres › Menus et onglets.
// Un thème supprimé n’est plus proposé par le bouton palette (réglage « themes_masques », noms séparés par ;).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'themes_masques')) L.PARAMS.push({ cle: 'themes_masques', libelle: 'Apparences supprimées du bouton palette (codes séparés par ;)', def: '', type: 'text', groupe: 'Apparence et navigation' });
  App.themesMasques = () => String(S.param('themes_masques', '') || '').split(/\s*;\s*/).filter(Boolean);
  const ecrire = async l => { await S.setParam('themes_masques', [...new Set(l)].join(';')); };
  P.cardThemes = function (el) {
    const T = App.THEMES ? App.THEMES() : []; if (!T.length) return;
    const m = App.themesMasques(), cur = App.apparence().theme;
    const c = P.card(el, 'Apparences (thèmes)');
    c.innerHTML = `<p class="help">« Supprimer » retire l’apparence du bouton palette en haut. « Remettre » la propose à nouveau. L’apparence utilisée ne peut pas être supprimée.</p>
      <table class="evlist th-l"><thead><tr><th>Apparence</th><th>Description</th><th>État</th><th></th></tr></thead><tbody>${T.map(([v, l, d]) => `<tr><td><b>${esc(l)}</b></td><td>${esc(d || '')}</td><td>${v === cur ? UI.chip('OK').replace('OK', 'utilisée') : m.includes(v) ? '<span class="muted">supprimée</span>' : 'proposée'}</td><td class="r nowrap">${v !== cur ? `<button class="btn mini-b" data-thu="${v}">Utiliser</button> ` : ''}${m.includes(v) ? `<button class="btn mini-b" data-thr="${v}">Remettre</button>` : v !== cur ? `<button class="btn mini-b danger" data-ths="${v}">Supprimer</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
    c.querySelectorAll('[data-thu]').forEach(b => b.onclick = async () => { const v = b.dataset.thu; if (m.includes(v)) await ecrire(m.filter(x => x !== v)); App.appliquerApparence(Object.assign(App.apparence(), { theme: v })); App.render(); });
    c.querySelectorAll('[data-ths]').forEach(b => b.onclick = async () => { const v = b.dataset.ths; const l = (T.find(x => x[0] === v) || [])[1] || v; if (!(await UI.confirm('Supprimer l’apparence', 'Retirer « ' + l + ' » du bouton palette ? Tu pourras la remettre ici.'))) return; await ecrire(m.concat([v])); UI.toast('Apparence supprimée : ' + l, 'ok'); App.render(); });
    c.querySelectorAll('[data-thr]').forEach(b => b.onclick = async () => { await ecrire(m.filter(x => x !== b.dataset.thr)); UI.toast('Apparence remise', 'ok'); App.render(); });
  };
  const par0 = P.parametres;
  if (par0) P.parametres = function (el) {
    const out = par0.apply(this, arguments);
    try { if (el.querySelector('.param-tabs') && P.paramTab === 'menus') P.cardThemes(el); } catch (e) { console.warn('thèmes', e); }
    return out;
  };
  // Lien « Gérer les apparences » dans le panneau palette
  const obs = new MutationObserver(() => {
    const d = document.getElementById('appar'); if (!d || d.querySelector('[data-gth]')) return;
    const b = document.createElement('button'); b.className = 'btn appar-gth'; b.dataset.gth = '1'; b.textContent = 'Gérer les apparences (supprimer, remettre)…';
    b.onclick = () => { d.remove(); App.go('parametres'); P.paramTab = 'menus'; App.render(); setTimeout(() => { const h = [...document.querySelectorAll('#main .card > h2')].find(x => /Apparences/.test(x.textContent)); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 200); };
    d.appendChild(b);
  });
  obs.observe(document.body, { childList: true });
})(window);

// Accueil : 6e carte « Reste à payer ce mois » (10/11 20h42 : « une bonne carte qui transmet une information
// importante »). Factures et abonnements du mois pas encore payés, montant total, retards et prochaine échéance.
// Un clic ouvre la page Factures. Réglage « accueil_carte_apayer » (oui / non).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'accueil_carte_apayer')) L.PARAMS.push({ cle: 'accueil_carte_apayer', libelle: 'Accueil : carte « Reste à payer ce mois » (factures et abonnements non payés) (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  P.resteAPayer = function (C) {
    const L1 = (C.factures || []).filter(o => o.statut && o.statut !== 'payé');
    const j = o => U.num(o.row.jour_limite);
    const prochaine = L1.filter(o => o.statut !== 'EN RETARD' && j(o) !== null).sort((a, b) => j(a) - j(b))[0];
    return { n: L1.length, mt: U.sum(L1.map(o => U.n0(o.row.montant))), retard: L1.filter(o => o.statut === 'EN RETARD').length, bientot: L1.filter(o => o.statut === 'bientôt').length, prochaine };
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'accueil' || !/^o/i.test(String(S.param('accueil_carte_apayer', 'oui')))) return out;
      const row = document.querySelector('#main .kpis'); if (!row || row.querySelector('[data-apayer]')) return out;
      const C = App.C || {}; const R = P.resteAPayer(C);
      const nomMois = U.MOIS_LONG ? U.MOIS_LONG[(C.month || 1) - 1] : '';
      const sub = R.n ? [R.retard ? R.retard + ' en retard' : '', R.bientot ? R.bientot + ' bientôt' : '', R.prochaine ? 'prochaine : ' + (R.prochaine.row.fournisseur || '') + ' le ' + U.num(R.prochaine.row.jour_limite) : ''].filter(Boolean).join(' · ') : 'tout est payé pour ' + nomMois;
      const box = document.createElement('div');
      box.innerHTML = UI.kpi({ label: 'Reste à payer ce mois', value: U.fmtNum(R.mt), sub: 'FCFA · ' + (R.n ? R.n + ' facture(s) ou abonnement(s) · ' : '') + sub, tone: R.retard ? 'red' : R.bientot ? 'orange' : 'green', go: 'factures' });
      const k = box.firstElementChild; k.dataset.apayer = '1'; k.title = 'Factures et abonnements du mois pas encore payés. Clic : page Factures.';
      k.onclick = () => App.go('factures');
      row.appendChild(k);
      row.classList.add('kpis-6');
    } catch (e) { console.warn('carte à payer', e); }
    return out;
  };
})(window);

// Accueil (10/11 21h05) : « Ajouter une priorité » et « Voir les urgences » passent à l’extrême droite de la ligne
// « Accès rapides », et le bandeau rouge des urgences est retiré (le bandeau d’accueil donne déjà le nombre d’urgences).
// Réglage « accueil_bandeau_urgences » (oui = garder le bandeau rouge).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'accueil_bandeau_urgences')) L.PARAMS.push({ cle: 'accueil_bandeau_urgences', libelle: 'Accueil : garder le bandeau rouge des urgences au-dessus des accès rapides (oui / non)', def: 'non', type: 'text', groupe: 'Apparence et navigation' });
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'accueil' || /^o/i.test(String(S.param('accueil_bandeau_urgences', 'non')))) return out;
      const main = document.getElementById('main');
      const bar = main.querySelector('.rapides'); if (!bar || bar.querySelector('.rap-droite')) return out;
      const ban = main.querySelector('.banner');
      const grp = document.createElement('div'); grp.className = 'rap-droite';
      const prio = document.createElement('button'); prio.className = 'btn prio-btn'; prio.innerHTML = UI.lu('flag') + ' Ajouter une priorité'; prio.title = 'Ajouter une tâche dans Priorité absolue';
      prio.onclick = e => { e.stopPropagation(); if (P.ajouterPriorite) P.ajouterPriorite(); else App.go('priorite'); };
      const voir = document.createElement('button'); voir.className = 'btn primary'; voir.innerHTML = UI.lu('siren') + ' Voir les urgences ›'; voir.title = 'Ouvrir la page Urgences';
      voir.onclick = () => App.go('urgences');
      grp.append(prio, voir); bar.appendChild(grp);
      if (ban) ban.remove();
    } catch (e) { console.warn('accès rapides', e); }
    return out;
  };
})(window);

// Accueil plus soigné (10/11 20h17 : « plus de design, des animations importantes »).
// Règles retenues (bonnes pratiques des tableaux de bord) : animations courtes (≤ 0,8 s), une seule fois à l’arrivée sur
// l’accueil (pas à chaque mise à jour), seulement opacité / déplacement / chiffres, et aucune si Windows demande moins
// d’animations (prefers-reduced-motion). Réglages « accueil_animations » et « accueil_bandeau » (oui / non).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const add = p => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
  add({ cle: 'accueil_animations', libelle: 'Accueil : animations à l’arrivée (chiffres qui montent, cartes qui apparaissent, barre qui se remplit) (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  add({ cle: 'accueil_bandeau', libelle: 'Accueil : bandeau d’accueil avec salutation, date et résumé du jour (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const oui = k => /^o/i.test(String(S.param(k, 'oui')));
  const calme = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  let animer = true; // vrai à l’ouverture du logiciel et à chaque arrivée sur l’accueil
  const go0 = App.go;
  App.go = function (page) { if (page === 'accueil' && App.page !== 'accueil') animer = true; return go0.apply(this, arguments); };
  let dernierePage = null; // retour à l’accueil par le menu, « Précédent » ou un lien : l’animation repart (10/11 22h03)

  const compter = (el, delai) => {
    const t = el.textContent.trim();
    if (!/^\d[\d\s  ]*$/.test(t)) return;
    const fin = Number(t.replace(/\D/g, '')); if (!fin || fin < 2) return;
    const sep = (t.match(/[\s  ]/) || [' '])[0];
    const fmt = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    const dur = 700, t0 = performance.now() + delai;
    el.textContent = fmt(0);
    const pas = now => { const k = Math.min(1, Math.max(0, (now - t0) / dur)); el.textContent = fmt(fin * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); else el.textContent = t; };
    requestAnimationFrame(pas);
  };

  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'accueil') { dernierePage = App.page; return out; }
      const main = document.getElementById('main'); const C = App.C || {};
      // Bandeau d’accueil
      if (oui('accueil_bandeau') && !main.querySelector('.acc-hero')) {
        const h = new Date().getHours();
        const salut = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
        // Nom : la personne connectée, sinon le nom affiché sur l’accueil (Paramètres), sans la fonction après la virgule
        const defU = ((L.PARAMS || []).find(x => x.cle === 'utilisateur') || {}).def || '';
        const user = String((App.session && App.session.user) || S.param('utilisateur', defU) || '').split(',')[0].trim();
        const d = U.fmtDateLong ? U.fmtDateLong(U.todayReal()) : U.fmtDate(U.iso(U.todayReal()));
        const nbU = C.nbUrgences || (C.events || []).length || 0, nbR = (C.events || []).filter(e => e.statut === 'EN RETARD').length;
        const nbP = C.nbPriorites !== undefined ? C.nbPriorites : (C.priorites || []).filter(o => o.statut && o.statut !== 'fait').length;
        const perf = C.perf !== undefined ? Math.round((C.perf || 0) * 100) + ' %' : '';
        const b = document.createElement('div'); b.className = 'acc-hero';
        b.innerHTML = `<div class="ah-t"><div class="ah-s">${esc(salut)}${user ? ', ' + esc(user) : ''}</div><div class="ah-d">${esc(d.charAt(0).toUpperCase() + d.slice(1))}</div></div>
          <div class="ah-c">
            <button class="ah-k ${nbR ? 'r' : nbU ? 'o' : 'g'}" data-ahgo="urgences" title="Ouvrir les urgences">${UI.lu('siren')}<b>${nbU}</b><span>Urgences${nbR ? '<small>' + nbR + ' en retard</small>' : '<small>sous 7 jours</small>'}</span><i>›</i></button>
            <button class="ah-k ${nbP ? 'r' : 'g'}" data-ahgo="priorite" title="Ouvrir la priorité absolue">${UI.lu('flag')}<b>${nbP}</b><span>Priorités<small>absolues</small></span><i>›</i></button>
            ${perf ? `<button class="ah-k ${(C.perf || 0) >= (C.ciblePerf || 0.8) ? 'g' : 'o'}" data-ahgo="indicateurs" title="Ouvrir les indicateurs">${UI.lu('gauge')}<b>${perf}</b><span>Performance<small>du mois</small></span><i>›</i></button>` : ''}
          </div>`;
        main.prepend(b);
        b.querySelectorAll('[data-ahgo]').forEach(x => x.onclick = () => App.go(x.dataset.ahgo));
      }
      if (dernierePage !== 'accueil') animer = true;
      dernierePage = 'accueil';
      if (!animer) return out;
      animer = false;
      if (!oui('accueil_animations')) return out;
      const blocs = [...main.querySelectorAll('.acc-hero, .kpis > .kpi, .tiles > .tile, #main > .section > .card, #main > .card, .two > .card, .two > div > .card')];
      blocs.forEach((x, i) => { x.classList.add('anim-in'); x.style.animationDelay = Math.min(i * 35, 600) + 'ms'; setTimeout(() => { x.classList.remove('anim-in'); x.style.animationDelay = ''; }, 1300); });
      main.querySelectorAll('.kpis .kpi-v, .tiles .t-v, .acc-hero .ah-k b').forEach((el, i) => compter(el, Math.min(i * 35, 600) + 150));
      const f = main.querySelector('.perf-bar .pb-f');
      if (f) { const w = f.style.width; f.style.transition = 'none'; f.style.width = '0%'; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'width .9s cubic-bezier(.2,.8,.2,1)'; f.style.width = w; })); }
    } catch (e) { console.warn('accueil design', e); }
    return out;
  };
})(window);

// Rapport du mois : il commence par la Synthèse, plus riche (10/11 20h22) : chaque chiffre du mois avec le mois
// précédent et l’évolution, le total des dépenses, puis « Points à retenir » écrits tout seuls à partir des chiffres.
// Réglage « rapport_synthese_seuil » : écart (en %) à partir duquel une hausse ou une baisse est signalée.
(function (G) {
  const P = G.Pages, S = G.S, U = G.U, L = G.L, App = G.App;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'rapport_synthese_seuil')) L.PARAMS.push({ cle: 'rapport_synthese_seuil', libelle: 'Rapport du mois : signaler une hausse ou une baisse à partir de (%)', def: 20, type: 'number', groupe: 'Rapport du mois' });
  const ym = v => String(v || '').slice(0, 7);
  const prec = m => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const nomMois = m => (P.moisLabel ? P.moisLabel(m) : m);
  const estBC = r => /commande/i.test(r.type || '');
  P.rapChiffres = function (m, C) {
    C = C || App.C || {};
    const docs = S.all('prestataire_docs').filter(d => ym(d.date_doc) === m);
    const bcs = docs.filter(estBC), fac = docs.filter(d => /facture/i.test(d.type || ''));
    const dev = S.all('devis').filter(x => ym(x.date_envoi) === m), obt = S.all('devis').filter(x => ym(x.bc_date) === m);
    const fp = S.all('factures_paiements').filter(x => Number(x.annee) === Number(m.slice(0, 4)) && Number(x.mois) === Number(m.slice(5)) && P.facturePayee && P.facturePayee(x)).map(x => U.n0(x.montant) || U.n0((S.get('factures', x.facture_id) || {}).montant));
    const cour = S.all('courrier').filter(x => ym(x.date) === m), arr = cour.filter(x => (x.sens || 'Arrivée') === 'Arrivée');
    const CM = P.carbMois ? P.carbMois(m) : { tot: 0, carb: 0, depl: 0, nbConso: 0, parCat: [] };
    const ent = S.all('entretien').filter(x => !x.annule && ym(x.date) === m);
    let mt = []; try { mt = P.maintCalc ? P.maintCalc().duMois(m) : []; } catch (e) { mt = []; }
    const flotte = S.all('flotte').filter(r => r.credit_mois === m);
    const pdgK = ((C.pdg && C.pdg.mois) || []).find(x => U.iso(x.mois).slice(0, 7) === m);
    const pdgRows = ((C.pdg && C.pdg.rows) || []).filter(o => ym(o.row.date) === m);
    const pan = P.hsSynthese ? P.hsSynthese(m) : [];
    const so = S.all('stock_mouvements').filter(x => /sortie/i.test(x.sens || '') && !x.annule && ym(x.date) === m);
    const v = {
      pdgDu: U.sum(pdgRows.map(o => o.du)), pdgFin: pdgK ? pdgK.fin : null,
      devN: dev.length, devM: U.sum(dev.map(x => U.n0(x.montant))), obtN: obt.length, obtM: U.sum(obt.map(x => U.n0(x.montant))),
      bcN: bcs.length, bcM: U.sum(bcs.map(d => U.n0(d.montant))), facN: fac.length, facM: U.sum(fac.map(d => U.n0(d.montant))),
      fpN: fp.length, fpM: U.sum(fp), carb: CM.carb || 0, depl: CM.depl || 0, nbConso: CM.nbConso || 0, carbCat: CM.parCat, entN: ent.length, entM: U.sum(ent.map(x => U.n0(x.montant))),
      mtN: mt.length, mtM: U.sum(mt.map(o => U.n0(o.row.montant))), flotte: U.sum(flotte.map(r => U.n0(r.credit))),
      arr: arr.length, dep: cour.length - arr.length, sansRep: arr.filter(x => !['Répondu', 'Classé'].includes(x.statut)).length,
      rdv: S.all('agenda').filter(x => ym(x.date) === m && x.statut !== 'Annulé').length,
      prio: S.all('priorites').filter(x => ym(x.fait_le) === m).length, stockSorties: so.length,
      panier: U.sum(pan.map(s => s.total))
    };
    v.depenses = v.pdgDu + v.bcM + v.facM + v.fpM + v.carb + v.depl + v.entM + v.mtM + v.flotte;
    return v;
  };
  P.rapSyntheseHtml = function (m, C) {
    const a = P.rapChiffres(m, C), b = P.rapChiffres(prec(m), C);
    const seuil = Number(S.param('rapport_synthese_seuil', 20)) || 20;
    const f = x => U.fmtNum(Math.round(x || 0));
    const evo = (x, y, argent) => {
      if (!x && !y) return '';
      if (!y) return '<span class="ev-n">nouveau</span>';
      const p = Math.round((x - y) / Math.abs(y) * 100);
      if (Math.abs(p) < 1) return '<span class="ev-0">=</span>';
      return `<span class="${p > 0 ? 'ev-up' : 'ev-dn'}${argent ? ' ev-m' : ''}">${p > 0 ? '▲ +' : '▼ '}${p} %</span>`;
    };
    // [libellé, valeur ce mois, mois précédent, unité, détail, dépense ?]
    const R = [
      ['Dépenses du mois (tous postes)', a.depenses, b.depenses, 'FCFA', 'compte PDG, BC, factures, carburant, déplacements, entretien, maintenance, flotte', true, 'tot'],
      ['Compte PDG : dû dans le mois', a.pdgDu, b.pdgDu, 'FCFA', a.pdgFin !== null ? 'total dû en fin de mois ' + f(a.pdgFin) + ' FCFA' : '', true],
      ['Carburant des véhicules', a.carb, b.carb, 'FCFA', a.nbConso + ' véhicule(s) ou groupe(s) ayant consommé', true],
      ['Frais de déplacement', a.depl, b.depl, 'FCFA', 'dotations du personnel', true],
      ['Entretien des véhicules', a.entM, b.entM, 'FCFA', a.entN + ' intervention(s)', true],
      ['Maintenance et travaux', a.mtM, b.mtM, 'FCFA', a.mtN + ' intervention(s)', true],
      ['Bons de commande émis', a.bcM, b.bcM, 'FCFA', a.bcN + ' BC', true],
      ['Factures reçues des prestataires', a.facM, b.facM, 'FCFA', a.facN + ' facture(s)', true],
      ['Factures du siège et du PDG payées', a.fpM, b.fpM, 'FCFA', a.fpN + ' paiement(s)', true],
      ['Recharges de la flotte Orange', a.flotte, b.flotte, 'FCFA', '', true],
      ['Devis émis', a.devM, b.devM, 'FCFA', a.devN + ' devis', false],
      ['BC clients obtenus', a.obtM, b.obtM, 'FCFA', a.obtN + ' BC', false],
      ['Courrier arrivé', a.arr, b.arr, '', a.sansRep + ' sans réponse · ' + a.dep + ' départ(s)', false],
      ['Rendez-vous du PDG', a.rdv, b.rdv, '', '', false],
      ['Sorties de stock', a.stockSorties, b.stockSorties, '', 'vers les unités', false],
      ['Primes de panier des chauffeurs', a.panier, b.panier, 'j', '', false],
      ['Priorités réglées', a.prio, b.prio, '', '', false]
    ].filter(r => r[1] || r[2] || r[6] === 'tot');
    // Points à retenir
    const pts = [];
    const postes = R.filter(r => r[5] && r[6] !== 'tot' && r[1] > 0).sort((x, y) => y[1] - x[1]);
    if (postes.length) pts.push(`Premier poste de dépense : <b>${esc(postes[0][0])}</b>, ${f(postes[0][1])} FCFA${a.depenses ? ' (' + Math.round(postes[0][1] / a.depenses * 100) + ' % des dépenses)' : ''}.`);
    if (b.depenses) { const p = Math.round((a.depenses - b.depenses) / b.depenses * 100); if (Math.abs(p) >= seuil) pts.push(`Dépenses ${p > 0 ? 'en hausse' : 'en baisse'} de <b>${Math.abs(p)} %</b> par rapport à ${esc(nomMois(prec(m)))} (${f(b.depenses)} FCFA).`); }
    for (const r of R.filter(r => r[5] && r[6] !== 'tot' && r[2] && r[1])) { const p = Math.round((r[1] - r[2]) / r[2] * 100); if (Math.abs(p) >= seuil && Math.abs(r[1] - r[2]) >= 50000) pts.push(`${esc(r[0])} : ${p > 0 ? 'hausse' : 'baisse'} de ${Math.abs(p)} % (${f(r[2])} → ${f(r[1])} FCFA).`); }
    if (a.sansRep) pts.push(`<b>${a.sansRep}</b> courrier(s) arrivé(s) sans réponse.`);
    if (a.pdgFin) pts.push(`Reste dû au PDG en fin de mois : <b>${f(a.pdgFin)} FCFA</b>.`);
    if (a.obtN) pts.push(`${a.obtN} BC client(s) obtenu(s) pour ${f(a.obtM)} FCFA.`);
    const moisCourant = m === U.iso(U.todayReal()).slice(0, 7), C2 = App.C || {};
    if (moisCourant) { const ret = (C2.events || []).filter(e => e.statut === 'EN RETARD').length; if (ret) pts.push(`<b>${ret}</b> urgence(s) en retard à ce jour.`); const st = C2.stock || {}; const bas = (st.bas || 0) + (st.critique || 0) + (st.rupture || 0); if (bas) pts.push(`${bas} article(s) du stock à racheter (bas, critique ou en rupture).`); }
    const td = (x, c) => `<td class="${c || ''}">${x}</td>`;
    return `<div class="rap-blk rap-syn"><h3>Synthèse du mois <span class="rap-tb-s">comparée à ${esc(nomMois(prec(m)))}</span></h3>
      ${pts.length ? `<div class="rap-pts"><b>Points à retenir</b><ul>${pts.slice(0, 8).map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''}
      <table class="rap-s rap-t2"><thead><tr><th>Sujet</th><th class="num">Ce mois</th><th class="num">Mois précédent</th><th class="num">Évolution</th><th>Détail</th></tr></thead><tbody>
      ${R.map(r => `<tr class="${r[6] === 'tot' ? 'rap-tot' : ''}">${td(r[6] === 'tot' ? '<b>' + esc(r[0]) + '</b>' : esc(r[0]))}${td('<b>' + f(r[1]) + (r[3] ? ' ' + r[3] : '') + '</b>', 'num nowrap')}${td(r[2] ? f(r[2]) + (r[3] ? ' ' + r[3] : '') : '—', 'num nowrap muted')}${td(evo(r[1], r[2], r[5]), 'num nowrap')}${td(esc(r[4] || ''))}</tr>`).join('')}
      </tbody></table></div>`;
  };
  const rap0 = P.rapport;
  P.rapport = function (el, C) {
    const out = rap0.apply(this, arguments);
    try {
      const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
      const a4 = el.querySelector('.rap-a4'); if (!a4) return out;
      const old = [...a4.querySelectorAll('.rap-blk')].find(x => /^Synthèse du mois/.test((x.querySelector('h3') || {}).textContent || ''));
      const box = document.createElement('div'); box.innerHTML = P.rapSyntheseHtml(mois, C);
      const neu = box.firstElementChild;
      const hd = a4.querySelector('.rap-hd');
      if (hd) hd.after(neu); else a4.prepend(neu);
      if (old) old.remove();
    } catch (e) { console.warn('Synthèse', e); }
    return out;
  };
})(window);

// Pilotage : rapport trimestriel, semestriel, annuel ou sur des mois choisis (10/11 21h05).
// Dans « Rapport du mois », le choix « Type de rapport » ; le rapport de période reprend les chiffres de chaque mois
// (P.rapChiffres) : synthèse avec total, moyenne par mois, période précédente et évolution, points à retenir,
// tableau mois par mois, graphique, carburant par véhicule, maintenance par prestataire, devis et BC.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const auj = () => U.iso(U.todayReal()).slice(0, 7);
  const ajout = (m, k) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const MC = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_COURT ? U.MOIS_COURT[mo - 1] + ' ' + String(y).slice(2) : m; };
  const ML = m => (P.moisLabel ? P.moisLabel(m) : m);
  const f = x => U.fmtNum(Math.round(x || 0));
  P.rapPer = P.rapPer || { type: 'mois' };
  P.periodeMois = function (R) {
    const y = Number(R.an) || Number(auj().slice(0, 4));
    let de, n;
    if (R.type === 'trim') { de = y + '-' + String((Number(R.n) - 1) * 3 + 1).padStart(2, '0'); n = 3; }
    else if (R.type === 'sem') { de = y + '-' + (Number(R.n) === 2 ? '07' : '01'); n = 6; }
    else if (R.type === 'an') { de = y + '-01'; n = 12; }
    else { de = R.de || auj(); const a = R.a && R.a >= de ? R.a : de; n = 1; while (ajout(de, n - 1) < a && n < 36) n++; }
    return Array.from({ length: n }, (_, i) => ajout(de, i));
  };
  P.periodeLabel = function (R, L) {
    const y = L[0].slice(0, 4);
    if (R.type === 'trim') return ['1er', '2e', '3e', '4e'][Number(R.n) - 1] + ' trimestre ' + y;
    if (R.type === 'sem') return (Number(R.n) === 2 ? '2e' : '1er') + ' semestre ' + y;
    if (R.type === 'an') return 'Année ' + y;
    return L.length === 1 ? ML(L[0]) : ML(L[0]) + ' à ' + ML(L[L.length - 1]).toLowerCase();
  };
  const TITRE = { trim: 'Rapport trimestriel', sem: 'Rapport semestriel', an: 'Rapport annuel', libre: 'Rapport de période' };
  // [libellé, clé, unité, dépense ?, clé du nombre]
  const MET = [
    ['Dépenses de la période (tous postes)', 'depenses', 'FCFA', 'tot'],
    ['Compte PDG : dû', 'pdgDu', 'FCFA', 1],
    ['Carburant des véhicules', 'carb', 'FCFA', 1],
    ['Frais de déplacement', 'depl', 'FCFA', 1],
    ['Entretien des véhicules', 'entM', 'FCFA', 1, 'entN'],
    ['Maintenance et travaux', 'mtM', 'FCFA', 1, 'mtN'],
    ['Bons de commande émis', 'bcM', 'FCFA', 1, 'bcN'],
    ['Factures reçues des prestataires', 'facM', 'FCFA', 1, 'facN'],
    ['Factures du siège et du PDG payées', 'fpM', 'FCFA', 1, 'fpN'],
    ['Recharges de la flotte Orange', 'flotte', 'FCFA', 1],
    ['Devis émis', 'devM', 'FCFA', 0, 'devN'],
    ['BC clients obtenus', 'obtM', 'FCFA', 0, 'obtN'],
    ['Courrier arrivé', 'arr', '', 0],
    ['Rendez-vous du PDG', 'rdv', '', 0],
    ['Sorties de stock', 'stockSorties', '', 0],
    ['Primes de panier des chauffeurs', 'panier', 'j', 0],
    ['Priorités réglées', 'prio', '', 0]
  ];
  P.rapPeriodeHtml = function (R, C) {
    const L = P.periodeMois(R), lab = P.periodeLabel(R, L);
    const Lp = L.map((m, i) => ajout(L[0], i - L.length));
    const A = L.map(m => P.rapChiffres(m, C)), B = Lp.map(m => P.rapChiffres(m, C));
    const som = (X, k) => U.sum(X.map(x => x[k] || 0));
    const evo = (x, y, dep) => { if (!x && !y) return ''; if (!y) return '<span class="ev-n">nouveau</span>'; const p = Math.round((x - y) / Math.abs(y) * 100); if (Math.abs(p) < 1) return '<span class="ev-0">=</span>'; return `<span class="${p > 0 ? 'ev-up' : 'ev-dn'}${dep ? ' ev-m' : ''}">${p > 0 ? '▲ +' : '▼ '}${p} %</span>`; };
    const lignes = MET.filter(m => som(A, m[1]) || som(B, m[1]) || m[3] === 'tot');
    const td = (x, c) => `<td class="${c || ''}">${x}</td>`;
    const user = String(S.param('utilisateur', '') || '');
    // Points à retenir
    const pts = [], seuil = Number(S.param('rapport_synthese_seuil', 20)) || 20;
    const dep = MET.filter(m => m[3] === 1).map(m => [m[0], som(A, m[1])]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const tot = som(A, 'depenses'), totP = som(B, 'depenses');
    if (dep.length) pts.push(`Premier poste de dépense : <b>${esc(dep[0][0])}</b>, ${f(dep[0][1])} FCFA${tot ? ' (' + Math.round(dep[0][1] / tot * 100) + ' %)' : ''}.`);
    if (tot) pts.push(`Dépenses totales : <b>${f(tot)} FCFA</b>, soit ${f(tot / L.length)} FCFA par mois en moyenne.`);
    if (totP) { const p = Math.round((tot - totP) / totP * 100); if (Math.abs(p) >= seuil) pts.push(`Dépenses ${p > 0 ? 'en hausse' : 'en baisse'} de <b>${Math.abs(p)} %</b> par rapport à la période précédente (${f(totP)} FCFA).`); }
    const fort = L.map((m, i) => [m, A[i].depenses]).sort((a, b) => b[1] - a[1])[0];
    if (fort && fort[1] && L.length > 1) pts.push(`Mois le plus coûteux : <b>${esc(ML(fort[0]))}</b> (${f(fort[1])} FCFA).`);
    for (const m of MET.filter(m => m[3] === 1)) { const a = som(A, m[1]), b = som(B, m[1]); if (a && b) { const p = Math.round((a - b) / b * 100); if (Math.abs(p) >= seuil && Math.abs(a - b) >= 100000) pts.push(`${esc(m[0])} : ${p > 0 ? 'hausse' : 'baisse'} de ${Math.abs(p)} % (${f(b)} → ${f(a)} FCFA).`); } }
    if (som(A, 'obtN')) pts.push(`${som(A, 'obtN')} BC client(s) obtenu(s) pour ${f(som(A, 'obtM'))} FCFA ; ${som(A, 'devN')} devis émis pour ${f(som(A, 'devM'))} FCFA.`);
    // Carburant par véhicule et maintenance par prestataire sur la période
    const V = new Map();
    for (const m of L) for (const x of (P.carbMois ? P.carbMois(m).Lcarb || [] : [])) { const k = U.norm(x.qui); const o = V.get(k) || { qui: x.qui, cat: x.cat, mt: 0, litres: 0, mois: new Set() }; o.mt += x.mt; o.litres += x.litres || 0; o.mois.add(m); V.set(k, o); }
    const veh = [...V.values()].sort((a, b) => b.mt - a.mt);
    const PR = new Map();
    for (const m of L) for (const o of (P.maintParPrestataire ? P.maintParPrestataire(m).L : [])) { const k = U.norm(o.nom); const x = PR.get(k) || { nom: o.nom, nb: 0, mt: 0 }; x.nb += o.nb; x.mt += o.mt; PR.set(k, x); }
    const prs = [...PR.values()].sort((a, b) => b.mt - a.mt);
    const parMoisCols = MET.filter(m => m[3] === 1 && som(A, m[1]));
    return `<div class="rap-a4 rap-per">
      <div class="rap-hd"><img src="img/logo-dc.png" alt=""><div class="rap-hd-t"><div class="rap-k">${esc(TITRE[R.type] || 'Rapport')}</div><h2>${esc(lab)}</h2><div class="rap-sub">Attaché(e) de direction · Moyens généraux et relations publiques · ${L.length} mois</div></div>
        <div class="rap-hd-r"><div>Édité le ${U.fmtDate(U.iso(U.todayReal()))}</div>${user ? `<div>Par ${esc(user)}</div>` : ''}</div></div>
      <div class="rap-blk rap-syn"><h3>Synthèse de la période <span class="rap-tb-s">comparée à ${esc(ML(Lp[0]))} – ${esc(ML(Lp[Lp.length - 1]).toLowerCase())}</span></h3>
        ${pts.length ? `<div class="rap-pts"><b>Points à retenir</b><ul>${pts.slice(0, 9).map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''}
        <table class="rap-s rap-t2"><thead><tr><th>Sujet</th><th class="num">Total période</th><th class="num">Moyenne / mois</th><th class="num">Période précédente</th><th class="num">Évolution</th></tr></thead><tbody>
        ${lignes.map(m => { const a = som(A, m[1]), b = som(B, m[1]), u = m[2] ? ' ' + m[2] : ''; return `<tr class="${m[3] === 'tot' ? 'rap-tot' : ''}">${td((m[3] === 'tot' ? '<b>' : '') + esc(m[0]) + (m[4] && som(A, m[4]) ? ' <small class="muted">(' + som(A, m[4]) + ')</small>' : '') + (m[3] === 'tot' ? '</b>' : ''))}${td('<b>' + f(a) + u + '</b>', 'num nowrap')}${td(f(a / L.length) + u, 'num nowrap')}${td(b ? f(b) + u : '—', 'num nowrap muted')}${td(evo(a, b, m[3]), 'num nowrap')}</tr>`; }).join('')}
        </tbody></table></div>
      ${parMoisCols.length ? `<div class="rap-blk rap-tb"><h3>Dépenses mois par mois (FCFA)</h3><div class="rap-ch rap-ch-per"><div class="rap-cv"><canvas id="rpc1"></canvas></div></div>
        <table class="rap-s rap-t2 rap-pm"><thead><tr><th>Mois</th>${parMoisCols.map(m => `<th class="num">${esc(m[0].replace('Factures du siège et du PDG payées', 'Factures payées').replace('Factures reçues des prestataires', 'Factures reçues').replace('Recharges de la flotte Orange', 'Flotte'))}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
        ${L.map((m, i) => `<tr>${td(esc(ML(m)), 'nowrap')}${parMoisCols.map(c => td(A[i][c[1]] ? f(A[i][c[1]]) : '', 'num')).join('')}${td('<b>' + f(A[i].depenses) + '</b>', 'num')}</tr>`).join('')}</tbody>
        <tfoot><tr><td>Total</td>${parMoisCols.map(c => `<td class="num">${f(som(A, c[1]))}</td>`).join('')}<td class="num"><b>${f(tot)}</b></td></tr></tfoot></table></div>` : ''}
      ${veh.length ? `<div class="rap-blk rap-tb"><h3>Carburant des véhicules sur la période <small>${veh.length}</small><span class="rap-tb-s">Total ${f(som(A, 'carb'))} FCFA</span></h3><table class="rap-s rap-t2"><thead><tr><th>Véhicule ou groupe</th><th>Type</th><th class="num">Mois avec consommation</th><th class="num">Litres</th><th class="num">Montant (FCFA)</th></tr></thead><tbody>${veh.map(o => `<tr>${td('<b>' + esc(o.qui) + '</b>')}${td(esc(o.cat === 'Véhicules' ? 'Véhicule' : o.cat))}${td(o.mois.size, 'num')}${td(o.litres ? f(o.litres) : '', 'num')}${td('<b>' + f(o.mt) + '</b>', 'num')}</tr>`).join('')}</tbody></table></div>` : ''}
      ${prs.length ? `<div class="rap-blk rap-tb"><h3>Maintenance et entretien par prestataire <small>${prs.length}</small><span class="rap-tb-s">Total ${f(U.sum(prs.map(x => x.mt)))} FCFA</span></h3><table class="rap-s rap-t2"><thead><tr><th>Prestataire ou garage</th><th class="num">Interventions</th><th class="num">Montant (FCFA)</th></tr></thead><tbody>${prs.map(x => `<tr>${td('<b>' + esc(x.nom) + '</b>')}${td(x.nb, 'num')}${td('<b>' + f(x.mt) + '</b>', 'num')}</tr>`).join('')}</tbody></table></div>` : ''}
      <div class="rap-sign"><div><span>L’Attaché(e) de direction</span>${user ? `<b>${esc(user)}</b>` : ''}</div><div><span>Visa du PDG</span></div></div>
    </div>`;
  };
  const graph = (wrap, R, C) => {
    const cv = wrap.querySelector('#rpc1'); if (!cv || !UI.chart) return;
    const L = P.periodeMois(R), A = L.map(m => P.rapChiffres(m, C));
    const cols = MET.filter(m => m[3] === 1 && U.sum(A.map(a => a[m[1]] || 0)));
    const PAL = ['#dc1d24', '#666b70', '#b9bcc0', '#2F5597', '#e38a2e', '#3f9a4a', '#8e5ea2', '#3a3e42', '#c9a227'];
    UI.chart(cv, { type: 'bar', data: { labels: L.map(MC), datasets: cols.map((c, i) => ({ label: c[0], data: A.map(a => a[c[1]] || 0), backgroundColor: PAL[i % PAL.length], borderRadius: 3 })) }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }, scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => U.fmtNum(v) } } } } });
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'rapport') return out;
      const main = document.getElementById('main'), tool = main.querySelector('.rap-tool'); if (!tool || tool.querySelector('[data-rtype]')) return out;
      const R = P.rapPer, an = Number(auj().slice(0, 4)), moisN = Number(auj().slice(5));
      R.an = R.an || an; R.n = R.n || (R.type === 'sem' ? (moisN > 6 ? 2 : 1) : Math.ceil(moisN / 3)); R.de = R.de || ajout(auj(), -2); R.a = R.a || auj();
      const ans = []; for (let y = an; y >= an - 5; y--) ans.push(y);
      const d = document.createElement('div'); d.className = 'rap-per-tool';
      d.innerHTML = `<label>Type de rapport <select data-rtype>${[['mois', 'Mensuel'], ['trim', 'Trimestriel'], ['sem', 'Semestriel'], ['an', 'Annuel'], ['libre', 'Mois choisis']].map(([v, l]) => `<option value="${v}" ${R.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        ${['trim', 'sem', 'an'].includes(R.type) ? `<label>Année <select data-ran>${ans.map(y => `<option ${Number(R.an) === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>` : ''}
        ${R.type === 'trim' ? `<label>Trimestre <select data-rn>${[1, 2, 3, 4].map(i => `<option value="${i}" ${Number(R.n) === i ? 'selected' : ''}>T${i} (${['janv. à mars', 'avril à juin', 'juil. à sept.', 'oct. à déc.'][i - 1]})</option>`).join('')}</select></label>` : ''}
        ${R.type === 'sem' ? `<label>Semestre <select data-rn><option value="1" ${Number(R.n) === 1 ? 'selected' : ''}>1er (janvier à juin)</option><option value="2" ${Number(R.n) === 2 ? 'selected' : ''}>2e (juillet à décembre)</option></select></label>` : ''}
        ${R.type === 'libre' ? `<label>Du <input type="month" data-rde value="${R.de}"></label><label>au <input type="month" data-ra value="${R.a}"></label>` : ''}`;
      tool.prepend(d);
      const maj = () => App.render();
      d.querySelector('[data-rtype]').onchange = e => { R.type = e.target.value; R.n = null; maj(); };
      const sa = d.querySelector('[data-ran]'); if (sa) sa.onchange = e => { R.an = Number(e.target.value); maj(); };
      const sn = d.querySelector('[data-rn]'); if (sn) sn.onchange = e => { R.n = Number(e.target.value); maj(); };
      const de = d.querySelector('[data-rde]'); if (de) de.onchange = e => { R.de = e.target.value || R.de; if (R.a < R.de) R.a = R.de; maj(); };
      const a = d.querySelector('[data-ra]'); if (a) a.onchange = e => { R.a = e.target.value || R.a; if (R.a < R.de) R.de = R.a; maj(); };
      if (R.type === 'mois') return out;
      // Rapport de période : on cache le choix du mois et on remplace le contenu
      [...tool.children].forEach(x => { if (x !== d) x.style.display = 'none'; });
      const wrap = main.querySelector('.rap-wrap'); if (!wrap) return out;
      wrap.innerHTML = P.rapPeriodeHtml(R, App.C);
      graph(wrap, R, App.C);
      const L = P.periodeMois(R), lab = P.periodeLabel(R, L);
      const h1 = main.querySelector('.page-head h1'); if (h1) { const ic = h1.querySelector('.h-ic'); h1.textContent = TITRE[R.type]; if (ic) h1.prepend(ic); }
      const pb = main.querySelector('.page-head .btn.primary');
      if (pb) { const nb = pb.cloneNode(true); nb.innerHTML = UI.lu('printer') + ' Imprimer le rapport (A4)'; nb.onclick = () => { UI.printNode((TITRE[R.type] || 'Rapport') + ' · ' + lab, wrap); const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'rap-print'); const st = document.getElementById('printpage'); if (st) st.textContent = '@page { size: A4 portrait; margin: 10mm 10mm 12mm; } #printzone { width: auto; } #printzone .pbody { zoom: 1; }'; }; pb.replaceWith(nb); }
    } catch (e) { console.warn('rapport de période', e); }
    return out;
  };
})(window);

// Rapport du mois (10/11 21h21) :
// - les cartes « Courrier arrivé » et « Urgences en retard » (ou « Factures reçues ») deviennent « Dépenses du mois »
//   (avec l’évolution) et « Factures payées » ;
// - bouton « Éléments affichés » : cases à cocher pour chaque partie et chaque carte du rapport, choix gardé
//   (réglage « rapport_masques »), valable pour le rapport mensuel et les rapports de période.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'rapport_masques')) L.PARAMS.push({ cle: 'rapport_masques', libelle: 'Rapport du mois : éléments masqués (choisis avec le bouton « Éléments affichés »)', def: '', type: 'text', groupe: 'Rapport du mois' });
  const masques = () => String(S.param('rapport_masques', '') || '').split('|').filter(Boolean);
  const NOMS = { 'rap-kpis': 'Cartes chiffrées', 'rap-charts': 'Graphiques', 'rap-cols': 'Listes (courrier, agenda, priorités, retards)', 'rap-sign': 'Signatures', 'rap-pts': 'Points à retenir' };
  const nomDe = el => {
    for (const c of Object.keys(NOMS)) if (el.classList.contains(c)) return NOMS[c];
    const h = el.querySelector('h3, h2'); if (!h) return null;
    const t = [...h.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !/^(SMALL|SPAN)$/.test(n.tagName))).map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    return t ? t.replace(/\s+\d+$/, '') : null;
  };
  const elements = a4 => {
    const out = [];
    for (const el of a4.children) {
      if (el.classList.contains('rap-hd')) continue;
      const n = nomDe(el); if (n) out.push({ cle: 'p:' + U.norm(n), nom: n, el });
      if (el.classList.contains('rap-syn')) { const p = el.querySelector('.rap-pts'); if (p) out.push({ cle: 'p:points', nom: 'Points à retenir', el: p, sous: true }); }
      if (el.classList.contains('rap-kpis')) for (const k of el.querySelectorAll('.rk')) { const l = (k.querySelector('.rk-l') || {}).textContent || ''; if (l) out.push({ cle: 'c:' + U.norm(l), nom: 'Carte : ' + l, el: k, sous: true }); }
      if (el.classList.contains('rap-charts')) for (const k of el.querySelectorAll('.rap-ch')) { const l = (k.querySelector('h3') || {}).textContent || ''; if (l) out.push({ cle: 'g:' + U.norm(l), nom: 'Graphique : ' + l, el: k, sous: true }); }
    }
    return out;
  };
  const carte = (ic, l, v, s, tone) => `<div class="rk ${tone || ''}">${UI.lu(ic)}<div><div class="rk-l">${esc(l)}</div><div class="rk-v">${v}</div><div class="rk-s">${s || ''}</div></div></div>`;
  P.rapElements = async function () {
    // rendu sans masquage pour lister aussi les éléments déjà masqués (et pouvoir les remettre)
    P._relTout = true; try { App.render(); } finally { P._relTout = false; }
    const a4 = document.querySelector('#main .rap-a4'); if (!a4) return;
    const M = masques();
    // éléments visibles + éléments déjà masqués (pour pouvoir les remettre)
    const E = elements(a4);
    const html = `<p class="help">Coche ce qui doit apparaître dans le rapport (écran et impression). Le choix est gardé pour les prochains rapports.</p>
      <div class="rel-l">${E.map(x => `<label class="${x.sous ? 'sous' : ''}"><input type="checkbox" data-rel="${esc(x.cle)}" ${M.includes(x.cle) ? '' : 'checked'}> ${esc(x.nom)}</label>`).join('')}</div>
      <p class="help"><button type="button" class="btn" data-relall>Tout afficher</button></p>`;
    let ov0 = null;
    const r = await UI.modal('Éléments affichés dans le rapport', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; ov.querySelector('[data-relall]').onclick = () => ov.querySelectorAll('[data-rel]').forEach(c => { c.checked = true; }); } });
    if (!r || !ov0) { App.render(); return; }
    const vus = new Set(E.map(x => x.cle));
    const garder = M.filter(k => !vus.has(k)); // masqués qui ne sont pas sur ce rapport : on les garde
    ov0.querySelectorAll('[data-rel]').forEach(c => { if (!c.checked) garder.push(c.dataset.rel); });
    await S.setParam('rapport_masques', [...new Set(garder)].join('|'));
    App.render();
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'rapport') return out;
      const main = document.getElementById('main'), a4 = main.querySelector('.rap-a4'); if (!a4) return out;
      // Cartes remplacées (rapport mensuel)
      if (!a4.classList.contains('rap-per') && !a4.dataset.cartes) {
        a4.dataset.cartes = '1';
        const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
        const [y, m] = mois.split('-').map(Number); const pm = new Date(y, m - 2, 1); const prec = pm.getFullYear() + '-' + String(pm.getMonth() + 1).padStart(2, '0');
        const A = P.rapChiffres ? P.rapChiffres(mois, App.C) : null, B = P.rapChiffres ? P.rapChiffres(prec, App.C) : null;
        if (A) for (const k of a4.querySelectorAll('.rap-kpis .rk')) {
          const l = ((k.querySelector('.rk-l') || {}).textContent || '').trim();
          if (/^Courrier arrivé/i.test(l)) {
            const p = B && B.depenses ? Math.round((A.depenses - B.depenses) / B.depenses * 100) : null;
            k.outerHTML = carte('trending-up', 'Dépenses du mois', U.fmtNum(Math.round(A.depenses)), 'FCFA, tous postes' + (p !== null ? ' · ' + (p > 0 ? '+' : '') + p + ' % sur un mois' : ''), p !== null && p > 0 ? 'orange' : 'green');
          } else if (/^Urgences en retard|^Factures reçues/i.test(l)) {
            k.outerHTML = carte('receipt', 'Factures payées', A.fpN, U.fmtNum(Math.round(A.fpM)) + ' FCFA · siège et PDG', A.fpN ? 'green' : '');
          }
        }
      }
      // Bouton « Éléments affichés »
      const tool = main.querySelector('.rap-tool');
      if (tool && !tool.querySelector('[data-relbtn]')) { const b = document.createElement('button'); b.className = 'btn'; b.dataset.relbtn = '1'; b.innerHTML = UI.lu('list-checks') + ' Éléments affichés'; b.title = 'Choisir les parties et les cartes du rapport'; b.onclick = () => P.rapElements(); tool.appendChild(b); }
      // Masquage
      const M = masques();
      if (M.length && !P._relTout) for (const x of elements(a4)) if (M.includes(x.cle)) x.el.remove();
    } catch (e) { console.warn('rapport éléments', e); }
    return out;
  };
})(window);

// Bouton « Haut du tableau » (10/11 21h25) : quand un tableau plus long que l’écran a été défilé jusqu’à la fin,
// un bouton apparaît en bas à droite du tableau pour revenir à sa première ligne. Réglage « app_haut_tableau » (oui / non).
(function (G) {
  const S = G.S, UI = G.UI, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'app_haut_tableau')) L.PARAMS.push({ cle: 'app_haut_tableau', libelle: 'Tableaux : bouton « Haut du tableau » quand on arrive à la fin d’un long tableau (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const actif = () => { try { return !/^n/i.test(String(S.param('app_haut_tableau', 'oui') || 'oui')); } catch (e) { return true; } };
  const b = document.createElement('button');
  b.className = 'hauttab'; b.hidden = true; b.type = 'button'; b.title = 'Revenir à la première ligne du tableau';
  b.innerHTML = (UI.lu ? UI.lu('arrow-up') : '↑') + ' Haut du tableau';
  document.body.appendChild(b);
  let cible = null;
  const cacher = () => { b.hidden = true; cible = null; };
  const placer = () => {
    if (!cible || !cible.isConnected) return cacher();
    const r = cible.getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 40) return cacher();
    b.style.left = ''; b.style.right = Math.max(cible.id === 'main' ? 78 : 12, innerWidth - r.right + 16) + 'px';
    b.style.bottom = Math.max(12, innerHeight - Math.min(r.bottom, innerHeight) + 16) + 'px';
  };
  // conteneur de tableau qui défile lui-même, ou page (#main) qui contient un tableau long
  const tableauDe = el => {
    if (!el || el.nodeType !== 1) return null;
    if (el.matches('.grid-scroll') || (el.id !== 'main' && el.querySelector(':scope table') && !el.closest('.modal-ov, #login'))) return el;
    return null;
  };
  b.onclick = () => { const c = cible; cacher(); if (!c) return; c.scrollTo({ top: 0, behavior: 'smooth' }); };
  document.addEventListener('scroll', e => {
    try {
      const el = e.target === document ? null : e.target;
      if (cible && el === cible && el.scrollTop < 80) return cacher();
      const t = tableauDe(el); if (!t) { if (cible) placer(); return; }
      if (!actif() || t.scrollHeight <= t.clientHeight + 40) return;
      if (t.scrollTop + t.clientHeight >= t.scrollHeight - 30) { cible = t; b.hidden = false; placer(); }
      else if (t === cible && t.scrollTop + t.clientHeight < t.scrollHeight - 200) cacher();
    } catch (err) { /* */ }
  }, { passive: true, capture: true });
  addEventListener('resize', () => cible && placer());
  // Page entière : tableau qui dépasse l’écran et défilé jusqu’à sa fin dans #main
  document.addEventListener('scroll', e => {
    try {
      const m = e.target; if (!m || m.id !== 'main' || !actif()) return;
      if (cible && cible.classList && cible.classList.contains('grid-scroll')) return placer();
      const fin = m.scrollTop + m.clientHeight >= m.scrollHeight - 30 && m.scrollTop > 300;
      const tab = fin && [...m.querySelectorAll('table')].some(t => t.offsetHeight > m.clientHeight * 0.8);
      if (tab) { cible = m; b.hidden = false; placer(); } else if (cible === m) cacher();
    } catch (err) { /* */ }
  }, { passive: true, capture: true });
  const r0 = G.App.render;
  G.App.render = function () { const out = r0.apply(this, arguments); if (cible && cible.id !== 'main' && !cible.isConnected) cacher(); else if (cible) placer(); return out; };
})(window);

// Tableau toujours visible en défilant (10/11 21h27) : quand on fait défiler un tableau avec la molette et que son bas
// est caché sous le bord de l’écran, la page défile d’abord pour montrer tout le tableau, puis le tableau défile.
// Arrivé à la fin (ou au début) du tableau, la page continue de défiler. Réglage « app_tableau_suit_page » (oui / non).
(function (G) {
  const S = G.S, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'app_tableau_suit_page')) L.PARAMS.push({ cle: 'app_tableau_suit_page', libelle: 'Tableaux : la page défile pour garder le tableau entier à l’écran pendant qu’on le fait défiler (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const actif = () => { try { return !/^n/i.test(String(S.param('app_tableau_suit_page', 'oui') || 'oui')); } catch (e) { return true; } };
  document.addEventListener('wheel', e => {
    try {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX) || !actif()) return;
      const g = e.target.closest && e.target.closest('#main .grid-scroll'); if (!g) return;
      const m = document.getElementById('main'); if (!m || m.scrollHeight <= m.clientHeight + 2) return;
      const rg = g.getBoundingClientRect(), rm0 = m.getBoundingClientRect();
      // les en-têtes et barres fixés en haut cachent le début de la page : on en tient compte
      const fixes = [...m.querySelectorAll('.page-head.ph-fixe.colle, .barre-fixe')].filter(x => x.getBoundingClientRect().top <= m.getBoundingClientRect().top + (parseFloat(x.style.top) || 0) + 30).reduce((s, x) => s + x.getBoundingClientRect().height, 0);
      const rm = { top: rm0.top + fixes, bottom: rm0.bottom };
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * m.clientHeight : e.deltaY;
      const pageBas = m.scrollTop + m.clientHeight < m.scrollHeight - 1, pageHaut = m.scrollTop > 0;
      const finTab = g.scrollTop + g.clientHeight >= g.scrollHeight - 1, debutTab = g.scrollTop <= 0;
      let bouger = 0;
      if (dy > 0 && pageBas && (rg.bottom > rm.bottom + 1 || finTab)) bouger = finTab ? dy : Math.min(dy, rg.bottom - rm.bottom + 8);
      else if (dy < 0 && pageHaut && (rg.top < rm.top - 1 || debutTab)) bouger = debutTab ? dy : Math.max(dy, rg.top - rm.top - 8);
      if (!bouger) return;
      e.preventDefault();
      m.scrollTop += bouger;
    } catch (err) { /* */ }
  }, { passive: false, capture: true });
})(window);

// En-têtes fixes (10/11 21h54) : le nom de chaque page et ses boutons restent en haut pendant le défilement,
// les boutons sur une seule ligne (ceux qui ne tiennent pas passent dans « Plus »). À l’accueil, le bandeau
// « Bonsoir » et la ligne Accès rapides restent en haut. Réglages « entete_fixe » et « accueil_haut_fixe » (oui / non).
(function (G) {
  const App = G.App, S = G.S, UI = G.UI, L = G.L;
  const add = (cle, libelle) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def: 'oui', type: 'text', groupe: 'Apparence et navigation' }); };
  add('entete_fixe', 'Pages : garder le nom de la page et ses boutons en haut pendant le défilement (oui / non)');
  add('tableau_pleine_hauteur', 'Tableaux : quand on descend, les cartes remontent et le tableau prend toute la hauteur de l’écran (oui / non)');
  add('menus_fixes', 'Pages : garder les onglets et les barres de filtres (Factures, Coupons, Personnel…) en haut pendant le défilement (oui / non)');
  add('accueil_haut_fixe', 'Accueil : garder le bandeau « Bonsoir » et les accès rapides en haut pendant le défilement (oui / non)');
  const oui = k => { try { return !/^n/i.test(String(S.param(k, 'oui') || 'oui')); } catch (e) { return true; } };

  // Boutons sur une ligne : on range dans « Plus » ce qui dépasse
  const plusDe = hb => {
    let w = hb.querySelector(':scope > .hb-plus'); if (w) return w;
    w = document.createElement('div'); w.className = 'hb-plus';
    w.innerHTML = `<button type="button" class="btn hb-plus-b" aria-haspopup="true" aria-expanded="false">${UI.lu('ellipsis') || '⋯'} Plus</button><div class="hb-menu" hidden></div>`;
    const m = w.querySelector('.hb-menu'), t = w.querySelector('.hb-plus-b');
    t.onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); };
    const ico = hb.querySelector(':scope > .icon-only'); hb.insertBefore(w, ico || null);
    return w;
  };
  const uneLigne = head => {
    const hb = head.querySelector(':scope > .head-btns'); if (!hb) return;
    const titre = head.firstElementChild; const minTitre = 260;
    for (let n = 0; n < 8; n++) {
      if (head.clientWidth - hb.scrollWidth - 16 >= Math.min(minTitre, (titre && titre.scrollWidth) || minTitre)) break;
      const bs = [...hb.children].filter(x => x.tagName === 'BUTTON' && !x.classList.contains('icon-only') && !x.classList.contains('primary'));
      const b = bs.pop() || [...hb.children].filter(x => x.tagName === 'BUTTON' && !x.classList.contains('icon-only')).slice(1).pop();
      if (!b) break;
      const w = plusDe(hb), m = w.querySelector('.hb-menu');
      b.classList.add('hb-item'); b.addEventListener('click', () => { m.hidden = true; });
      m.insertBefore(b, m.firstChild);
    }
  };
  const main = () => document.getElementById('main');
  // Épingle (10/11 22h41) : un clic détache ou rattache l’en-tête en haut de l’écran
  const epingle = (ou, cle, quoi) => {
    if (ou.querySelector('.ph-pin')) return;
    const on = oui(cle);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ph-pin' + (on ? ' on' : '');
    b.innerHTML = UI.lu('pin'); b.title = on ? 'Épinglé : ' + quoi + ' reste' + (/ et /.test(quoi) ? 'nt' : '') + ' en haut. Clic pour détacher.' : 'Détaché : clic pour garder ' + quoi + ' en haut pendant le défilement.';
    b.onclick = async e => { e.stopPropagation(); await S.setParam(cle, on ? 'non' : 'oui'); const m = main(); const y = m ? m.scrollTop : 0; App.render(); if (m) m.scrollTop = y; UI.toast && UI.toast(on ? 'En-tête détaché' : 'En-tête épinglé en haut'); };
    ou.appendChild(b);
  };
  const coller = enDefilement => {
    const m = main(); if (!m) return;
    // deux seuils pour éviter le clignotement quand l’en-tête se resserre ; la hauteur perdue est rendue en marge
    // sous l’en-tête, pour que la page garde la même hauteur (sinon l’écran fait un va-et-vient en remontant)
    for (const el of m.querySelectorAll('.page-head.ph-fixe, .acc-fixe')) {
      if (m.scrollTop > 60 && !el.classList.contains('colle')) {
        const h0 = el.offsetHeight, mb = parseFloat(getComputedStyle(el).marginBottom) || 0;
        el.classList.add('colle');
        const d = h0 - el.offsetHeight; if (d > 0) { el.dataset.mb0 = mb; el.style.marginBottom = (mb + d) + 'px'; }
      } else if (m.scrollTop < 8 && el.classList.contains('colle')) {
        el.classList.remove('colle'); if (el.dataset.mb0 !== undefined) { el.style.marginBottom = ''; delete el.dataset.mb0; }
      }
    }
    // hauteur de l’en-tête fixé : les barres de filtres (Factures : « Par fournisseur ») se fixent juste dessous
    const h = m.querySelector('.page-head.ph-fixe');
    let top = (h ? h.offsetHeight : 0) - 18;
    for (const b of m.querySelectorAll('.barre-fixe')) { b.style.top = top + 'px'; top += b.offsetHeight; }
    // Tableaux (11/11 07h48) : quand on descend, les cartes remontent et le tableau prend toute la hauteur libre,
    // comme dans Bons de commande (hauteur de l’écran moins l’en-tête et les menus fixés)
    // la hauteur des tableaux n’est calculée qu’à l’affichage de la page, jamais pendant le défilement
    if (enDefilement === true) return;
    if (oui('tableau_pleine_hauteur')) { const hc = h ? 72 : 0; let bars = 0; m.querySelectorAll('.barre-fixe').forEach(b => { bars += b.offsetHeight; }); m.style.setProperty('--gs-max', Math.max(260, m.clientHeight - Math.max(0, hc - 18) - bars - 56) + 'px'); m.classList.add('gs-plein'); }
    else m.classList.remove('gs-plein');
    plein(m);
  };
  // Le tableau plus long que l’écran prend toute la hauteur libre : la page défile, les cartes remontent, les menus restent en haut
  const plein = m => {
    if (!m.classList.contains('gs-plein')) return;
    const gs = parseInt(m.style.getPropertyValue('--gs-max'), 10); if (!gs) return;
    m.querySelectorAll('.grid-wrap > .grid-scroll').forEach(sc => {
      if (!(sc.scrollHeight > sc.clientHeight + 4 || sc.dataset.plein)) return;
      sc.dataset.plein = '1';
      if (Math.abs((parseInt(sc.style.maxHeight, 10) || 0) - gs) > 3) sc.style.maxHeight = gs + 'px';
    });
  };
  // Espace en bas de page (11/11 08h44, Prestataires…) : quand la page défile, on peut toujours la faire monter
  // jusqu’à ce que le tableau principal arrive sous l’en-tête et les menus fixés ; les cartes passent entièrement au-dessus
  const espace = m => {
    let sp = m.querySelector('.gs-espace');
    const wrap = m.querySelector('.page .grid-wrap');
    const avant = wrap && [...m.querySelectorAll('.page .kpis, .page .tiles, .page .card.bc-syn')].some(k => k.compareDocumentPosition(wrap) & Node.DOCUMENT_POSITION_FOLLOWING);
    const cur = sp ? sp.offsetHeight : 0;
    if (!oui('tableau_pleine_hauteur') || !wrap || !avant || m.scrollHeight - cur <= m.clientHeight + 20) { if (sp) sp.remove(); return; }
    const h = m.querySelector('.page-head.ph-fixe');
    let bars = 0; m.querySelectorAll('.barre-fixe').forEach(b => { bars += b.offsetHeight; });
    const fixe = (h ? (h.classList.contains('colle') ? h.offsetHeight : 64) - 18 : 0) + bars;
    const reduit = h && !h.classList.contains('colle') ? Math.max(0, h.offsetHeight - 64) : 0; // l’en-tête se resserre en défilant
    const mr = m.getBoundingClientRect();
    const kz = wrap.offsetHeight / (wrap.getBoundingClientRect().height || wrap.offsetHeight || 1); // zoom du logiciel
    const voulu = (wrap.getBoundingClientRect().top - mr.top) * kz + m.scrollTop - reduit - fixe - 6;
    const manque = Math.max(0, Math.round(voulu + m.clientHeight - (m.scrollHeight - cur - reduit)));
    if (!manque) { if (sp) sp.remove(); return; }
    if (!sp) { sp = document.createElement('div'); sp.className = 'gs-espace'; sp.setAttribute('aria-hidden', 'true'); m.querySelector('.page').appendChild(sp); }
    if (Math.abs(cur - manque) > 3) sp.style.height = manque + 'px';
  };
  G.Pages._espaceTableau = () => { const m = main(); if (m) espace(m); };
  // Cartes automatiques (11/11 08h48, partout) : on descend dans le tableau → la page monte d’un coup jusqu’au tableau
  // (les cartes passent au-dessus) ; on revient à la première ligne → la page redescend et les cartes réapparaissent
  const cible = m => {
    const wrap = m.querySelector('.page .grid-wrap'); if (!wrap) return 0;
    const h = m.querySelector('.page-head.ph-fixe');
    let bars = 0; m.querySelectorAll('.barre-fixe').forEach(b => { bars += b.offsetHeight; });
    const reduit = h && !h.classList.contains('colle') ? Math.max(0, h.offsetHeight - 64) : 0;
    const fixe = (h ? (h.classList.contains('colle') ? h.offsetHeight : 64) - 18 : 0) + bars;
    const k = wrap.offsetHeight / (wrap.getBoundingClientRect().height || wrap.offsetHeight || 1); // zoom du logiciel
    return Math.max(0, Math.min(m.scrollHeight - m.clientHeight, Math.round((wrap.getBoundingClientRect().top - m.getBoundingClientRect().top) * k + m.scrollTop - reduit - fixe - 6)));
  };
  // Les cartes montent ou descendent d’un seul mouvement, déclenché par la molette (jamais par le défilement lui-même) ;
  // pendant le mouvement, la molette est ignorée : pas de va-et-vient quand le haut du tableau touche les cartes
  let auto = 0;
  window.addEventListener('wheel', e => {
    try {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX) || !oui('tableau_pleine_hauteur')) return;
      const m = main(); if (!m || !m.contains(e.target) || e.target.closest('.modal-ov, .pv-ov')) return;
      if (Date.now() < auto) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (m.scrollHeight <= m.clientHeight + 20 || !m.querySelector('.page .grid-wrap')) return;
      const c = cible(m); if (c < 40) return;
      const g = e.target.closest('.grid-scroll');
      if (e.deltaY > 0 && m.scrollTop < c - 8) {
        e.preventDefault(); e.stopImmediatePropagation(); auto = Date.now() + 550; m.scrollTo({ top: c, behavior: 'smooth' });
      } else if (e.deltaY < 0 && m.scrollTop > 2 && m.scrollTop <= c + 8 && (!g || g.scrollTop <= 0)) {
        e.preventDefault(); e.stopImmediatePropagation(); auto = Date.now() + 550; m.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) { /* */ }
  }, { passive: false, capture: true });
  const fg0 = App.fitGrids;
  if (fg0) App.fitGrids = function () { const r = fg0.apply(this, arguments); try { const m = main(); if (m) { m.querySelectorAll('.grid-scroll[data-plein]').forEach(x => delete x.dataset.plein); plein(m); espace(m); } } catch (e) { /* */ } return r; };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const m = main(); if (!m) return out;
      if (App.page === 'accueil') {
        const hero = m.querySelector('.acc-hero .ah-t'); if (hero) epingle(hero, 'accueil_haut_fixe', 'le bandeau et les accès rapides');
        if (oui('accueil_haut_fixe') && !m.querySelector('.acc-fixe')) {
          const hero = m.querySelector('.acc-hero'), rap = m.querySelector('.rapides');
          if (hero || rap) {
            const f = document.createElement('div'); f.className = 'acc-fixe';
            const ref = hero || rap; ref.parentNode.insertBefore(f, ref);
            if (hero) f.appendChild(hero); if (rap) f.appendChild(rap);
            if (f.parentNode !== m) m.insertBefore(f, m.firstChild);
          }
        }
        // Accès rapides sur une ligne : on resserre, puis on passe à deux lignes si l’écran est trop étroit
        const rap = m.querySelector('.rapides');
        if (rap && rap.scrollWidth > rap.clientWidth + 2) { rap.classList.add('serre'); if (rap.scrollWidth > rap.clientWidth + 2) rap.classList.add('deux-lignes'); }
      } else {
        const head = m.querySelector('.page > .page-head');
        if (head) { const h1 = head.querySelector('h1'); if (h1) epingle(h1, 'entete_fixe', 'le nom de la page et ses boutons'); }
        if (head && oui('entete_fixe') && !head.classList.contains('ph-fixe')) { head.classList.add('ph-fixe'); uneLigne(head); }
        // Menus et filtres (onglets, « Par fournisseur », « Par fonction »…) fixés sous l’en-tête ; les cartes défilent
        if (oui('menus_fixes')) for (const b of m.querySelectorAll('.page > .section.tabs, .page > .tabs, .page > .section.etudes, .ff-bar, .pf-bar')) b.classList.add('barre-fixe');
      }
      coller(); espace(m);
    } catch (e) { console.warn('en-têtes fixes', e); }
    return out;
  };
  document.addEventListener('scroll', e => { if (e.target && e.target.id === 'main') coller(true); }, { passive: true, capture: true });
  addEventListener('resize', () => { try { const h = document.querySelector('#main .page-head.ph-fixe'); if (h) uneLigne(h); } catch (e) { /* */ } });
})(window);

// Impression « Avancement des projets » (point du jeudi) remise en forme (10/11 21h59) : en-tête DC, cartes chiffrées,
// tableau de synthèse (état, avancement en barre, prochaine action), points bloquants, une fiche par projet avec ses volets
// (étape, point, avancement), bons de commande à vérifier, prestations à facturer avec total, échéances des 7 jours, signatures.
// En A4 portrait. Réglage « avancement_detail » (oui / non : fiches par projet).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'avancement_detail')) L.PARAMS.push({ cle: 'avancement_detail', libelle: 'Impression « Avancement des projets » : ajouter une fiche par projet avec ses volets (oui / non)', def: 'oui', type: 'text', groupe: 'Impressions' });
  const pc = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
  const TON = { red: '#dc1d24', orange: '#f0a030', green: '#3aa55b', grey: '#9aa0a6' };
  const LIB = { red: 'Bloqué', orange: 'À traiter', green: 'À jour', grey: 'Terminé' };
  const VOL = { pb: ['Permis de bâtir (commune)', 'etape_commune', 'point_commune', 'pCommune'], ai: ['Autorisation d’implantation (MINEE)', 'etape_minee', 'point_minee', 'pMinee'], eies: ['EIES (MINEPDED)', 'etape_eies', 'point_eies', 'pEies'], eval: ['Évaluation de site', 'etape_eval', 'point_eval', 'pEval'] };
  const barre = (v, c) => `<span class="pa-bar"><i style="width:${Math.max(0, Math.min(100, Math.round((v || 0) * 100)))}%;background:${c || '#666b70'}"></i></span><b class="pa-pc">${pc(v)}</b>`;
  const dot = t => `<span class="sp-dot" style="background:${TON[t]}"></span>${LIB[t]}`;

  P.avancementHtml = function (C) {
    const O = P.syOutils, T = C.today;
    const sel = P.etudesSel ? P.etudesSel() : ['pb', 'ai', 'eies', 'eval'];
    const tous = (C.projetsRang || C.projets).filter(o => o.row.nom && !o.veille);
    const pr = sel.length < 4 ? tous.filter(o => sel.some(e => !U.isBlank(o.row[VOL[e][1]]))) : tous;
    const L2 = pr.map(o => {
      const dv = S.all('devis').filter(r => U.norm(r.projet || '') === U.norm(o.row.nom)).map(r => P.devisInfo ? P.devisInfo(r, T) : { row: r });
      return Object.assign({ o }, P.projEtat ? P.projEtat(o, dv) : { ton: o.situation === 'BLOQUÉ' ? 'red' : 'green', score: 0, raisons: [] });
    }).sort((a, b) => b.score - a.score || (b.o.global || 0) - (a.o.global || 0));
    const nb = t => L2.filter(x => x.ton === t).length;
    const bloq = L2.filter(x => !U.isBlank(x.o.row.point_bloquant) && !x.o.fini);
    const maj = pr.filter(o => o.maj === 'À METTRE À JOUR');
    const bcv = C.bc.filter(o => o.aVerifier > 0);
    const bcf = C.bc.filter(o => o.reste > 0);
    const totF = bcf.reduce((s, o) => s + (U.n0 ? U.n0(o.reste) : (+o.reste || 0)), 0);
    const veilles = C.projets.filter(o => o.row.nom && o.veille).map(o => U.norm(o.row.nom));
    const dva = S.all('devis').map(r => P.devisInfo ? P.devisInfo(r, T) : null).filter(d => d && d.attente && !veilles.includes(U.norm(d.row.projet || ''))).sort((a, b) => (b.du ? 1 : 0) - (a.du ? 1 : 0) || (b.jours || 0) - (a.jours || 0));
    const moy = U.avg(pr.filter(o => !o.fini).map(o => o.global));
    const volets = sel.map(e => VOL[e][0].replace(/ \(.*\)$/, '')).join(', ');
    let h = `<div class="sy pa">
      ${O.entete('AVANCEMENT DES PROJETS', 'Point du jeudi ' + esc(U.fmtDate(U.iso(C.prochainPoint))) + ' · ' + pr.length + ' projet(s) · volets : ' + esc(volets))}
      <div class="sy-ks sy-auto">${O.carte('Projets suivis', pr.length, nb('grey') ? nb('grey') + ' terminé(s)' : '', 'main')}${O.carte('Avancement moyen', pc(moy), 'projets en cours')}${O.carte('Bloqués', nb('red'), '', nb('red') ? 'red' : 'green')}${O.carte('À mettre à jour', maj.length, 'point du jeudi', maj.length ? 'orange' : 'green')}${O.carte('N° de BC à vérifier', C.bcTotals ? C.bcTotals.aVerifier : bcv.length, 'avec le DG', bcv.length ? 'orange' : 'green')}${O.carte('Reste à facturer', U.fmtNum(Math.round(totF)), 'FCFA estimés')}${O.carte('Devis en attente', dva.length, dva.filter(d => d.du).length ? dva.filter(d => d.du).length + ' à relancer' : 'de BC', dva.filter(d => d.du).length ? 'orange' : 'green')}</div>
      <h2>1. Vue d’ensemble</h2>
      <table class="sy-tb pa-tb"><thead><tr><th class="pa-n">N°</th><th>Projet</th><th>État</th><th class="pa-av">Avancement</th><th>Prochaine action</th><th class="pa-d">Dernier point</th></tr></thead><tbody>
      ${L2.map((x, i) => `<tr><td class="pa-n">${i + 1}</td><td><b>${esc(x.o.row.nom)}</b></td><td class="pa-et">${dot(x.ton)}</td><td class="pa-av">${barre(x.o.global, TON[x.ton])}</td><td>${esc(x.o.row.prochaine_action || '')}</td><td class="pa-d">${x.o.row.date_point ? esc(U.fmtDate(x.o.row.date_point)) : '—'}</td></tr>`).join('')}
      </tbody></table>
      ${veilles.length ? `<p class="sy-note">${veilles.length} projet(s) en veille, non repris dans ce rapport.</p>` : ''}
      <p class="sy-note">Rouge = bloqué · orange = point à mettre à jour, BC manquant, étude à facturer ou devis à relancer · vert = à jour · gris = terminé.</p>`;
    let n = 2;
    if (bloq.length) h += `<h2>${n++}. Points bloquants (${bloq.length})</h2><table class="sy-tb pa-tb"><thead><tr><th>Projet</th><th>Point bloquant</th><th>Prochaine action</th></tr></thead><tbody>${bloq.map(x => `<tr><td><b>${esc(x.o.row.nom)}</b></td><td class="rouge">${esc(x.o.row.point_bloquant)}</td><td>${esc(x.o.row.prochaine_action || '')}</td></tr>`).join('')}</tbody></table>`;
    if (!/^n/i.test(String(S.param('avancement_detail', 'oui') || 'oui'))) {
      h += `<h2 class="sp-saut">${n++}. Détail par projet et par volet</h2>`;
      h += L2.map((x, i) => {
        const o = x.o, r = o.row; const vs = sel.filter(e => !U.isBlank(r[VOL[e][1]]) || !U.isBlank(r[VOL[e][2]]));
        return `<div class="pa-f" style="border-left-color:${TON[x.ton]}">
          <div class="pa-fh"><span class="pa-fn">${i + 1}</span><b>${esc(r.nom)}</b><span class="sp-rag" style="background:${TON[x.ton]}">${LIB[x.ton]}</span><span class="pa-fp">${barre(o.global, TON[x.ton])}</span></div>
          ${vs.length ? `<table class="pa-vt"><thead><tr><th>Volet</th><th>Étape</th><th>Point</th><th class="pa-av">Avancement</th></tr></thead><tbody>${vs.map(e => `<tr><td><b>${esc(VOL[e][0])}</b></td><td>${esc(r[VOL[e][1]] || '')}</td><td>${esc(r[VOL[e][2]] || '')}</td><td class="pa-av">${barre(o[VOL[e][3]], '#666b70')}</td></tr>`).join('')}</tbody></table>` : '<div class="sy-vide">Aucun volet renseigné.</div>'}
          <div class="pa-fb">${r.point_bloquant ? `<div class="pa-bl"><b>Point bloquant :</b> ${esc(r.point_bloquant)}</div>` : ''}${r.prochaine_action ? `<div><b>Prochaine action :</b> ${esc(r.prochaine_action)}</div>` : ''}${x.raisons.filter(z => !/^Bloqué/.test(z)).length ? `<div class="pa-rs">${x.raisons.filter(z => !/^Bloqué/.test(z)).map(esc).join(' · ')}</div>` : ''}${(() => { const dv = dva.filter(d => U.norm(d.row.projet || '') === U.norm(r.nom)); return dv.length ? `<div class="pa-dvp"><b>Devis en attente :</b> ${dv.map(d => esc((d.row.prestation || d.row.objet || 'devis') + (d.row.numero ? ' n° ' + d.row.numero : '') + (d.jours !== null && d.jours !== undefined ? ' (' + d.jours + ' j)' : '') + (d.du ? ', à relancer' : ''))).join(' · ')}</div>` : ''; })()}<div class="pa-dp">Dernier point : ${r.date_point ? esc(U.fmtDate(r.date_point)) : 'jamais'}</div></div>
        </div>`;
      }).join('');
    }
    if (bcv.length) h += `<div class="sy-bloc"><h2>${n++}. Bons de commande : N° à vérifier avec le DG (${bcv.length})</h2><table class="sy-tb pa-tb pa-bc"><thead><tr><th>Projet</th><th>EIES</th><th>Permis de bâtir</th><th>Évaluation de site</th><th>Autorisation</th></tr></thead><tbody>${bcv.map(o => `<tr><td><b>${esc(o.row.projet || '')}</b></td>${['eies_num', 'pb_num', 'eval_num', 'ai_num'].map(k => { const v = String(o.row[k] || ''); return `<td class="${/vérifier/i.test(v) ? 'rouge' : ''}">${esc(v || '—')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (bcf.length) h += `<div class="sy-bloc"><h2>${n++}. Prestations obtenues à facturer (${bcf.length})</h2><table class="sy-tb pa-tb pa-fac"><thead><tr><th>Projet</th><th>Reste à facturer (FCFA, estimé)</th></tr></thead><tbody>${bcf.map(o => `<tr><td><b>${esc(o.row.projet || '')}</b></td><td class="r">${U.fmtNum(Math.round(o.reste))}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${U.fmtNum(Math.round(totF))}</td></tr></tbody></table></div>`;
    // Devis en attente (11/11 08h37) : reliés au projet, à la prestation et au bon de commande ; les projets en veille n’y figurent pas
    if (dva.length) h += `<div class="sy-bloc"><h2>${n++}. Devis en attente de bon de commande (${dva.length})</h2><table class="sy-tb pa-tb pa-dv"><thead><tr><th>Projet</th><th>Prestation</th><th>N° devis</th><th class="pa-d">Envoyé le</th><th class="r">Attente</th><th class="r">Montant (FCFA)</th><th>Suivi</th><th>BC du projet</th></tr></thead><tbody>${dva.map(d => { const r = d.row; const b = C.bc.find(x => x.row.projet && U.norm(x.row.projet) === U.norm(r.projet || '')); return `<tr><td><b>${esc(r.projet || r.client || '—')}</b></td><td>${esc(r.prestation || r.objet || '')}</td><td>${esc(r.numero || '—')}</td><td class="pa-d">${r.date_envoi ? esc(U.fmtDate(r.date_envoi)) : '—'}</td><td class="r">${d.jours === null || d.jours === undefined ? '—' : d.jours + ' j'}</td><td class="r">${r.montant ? U.fmtNum(Math.round(r.montant)) : '—'}</td><td class="${d.du ? 'rouge' : ''}">${d.du ? 'À relancer' : (d.prochain ? 'relance le ' + esc(U.fmtDate(U.iso(d.prochain))) : 'en attente')}${r.suivi_note ? '<br><span class="pa-sn">' + esc(r.suivi_note) + '</span>' : ''}</td><td>${b ? esc(b.situation || '') + (b.recus ? ' · ' + b.recus + ' reçu(s)' : '') : 'pas de suivi BC'}</td></tr>`; }).join('')}<tr class="tot"><td colspan="5">Total</td><td class="r">${U.fmtNum(Math.round(dva.reduce((t, d) => t + (+d.row.montant || 0), 0)))}</td><td colspan="2"></td></tr></tbody></table></div>`;
    h += O.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction')) + '</div>';
    return h;
  };
  P.rapportJeudi = function () {
    UI.printDoc('Avancement des projets', P.avancementHtml(App.C), true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };
})(window);

// Impressions soignées (10/11 22h01) : tableau vide annoncé clairement, nombre de lignes à droite, sous-titre de l’en-tête.
(function (G) {
  const UI = G.UI;
  const pd = UI.printDoc;
  UI.printDoc = function (title, html, rich) {
    const r = pd.apply(this, arguments);
    try {
      const z = document.getElementById('printzone'); if (!z) return r;
      z.querySelectorAll('.pbody table.ptab, .pbody table.grid').forEach(t => {
        const tb = t.tBodies[0]; const nc = (t.tHead && t.tHead.rows[0] ? t.tHead.rows[0].cells.length : 1);
        if (tb && !tb.rows.length) { const tr = tb.insertRow(); tr.className = 'pvide'; const td = tr.insertCell(); td.colSpan = nc; td.textContent = 'Aucune ligne à imprimer.'; }
      });
      // page imprimée telle quelle : le titre est déjà dans l’en-tête, on garde seulement la description
      z.querySelectorAll('.pbody .page-head').forEach(h => { const sub = h.querySelector('.sub'); if (sub) { const p = document.createElement('p'); p.className = 'pnote'; p.textContent = sub.textContent; h.replaceWith(p); } else h.remove(); });
      z.querySelectorAll('.pbody > p.pnote').forEach(p => { if (/^\d+ ligne\(s\)$/.test(p.textContent.trim())) p.classList.add('pcount'); });
    } catch (e) { /* */ }
    return r;
  };
})(window);

// Effet 3D léger (10/11 22h25) : classe « d3 » sur la page et inclinaison en perspective des cartes chiffrées
// qui suit la souris (4° au plus), avec un reflet de lumière. Réglage « design_3d » (oui / non).
(function (G) {
  const App = G.App, S = G.S, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'design_3d')) L.PARAMS.push({ cle: 'design_3d', libelle: 'Design : effet 3D léger (ombres en relief, cartes qui s’inclinent au survol, boutons qui s’enfoncent) (oui / non)', def: 'oui', type: 'text', groupe: 'Apparence et navigation' });
  const actif = () => { try { return !/^n/i.test(String(S.param('design_3d', 'oui') || 'oui')); } catch (e) { return true; } };
  const r0 = App.render;
  App.render = function () { const out = r0.apply(this, arguments); try { document.documentElement.classList.toggle('d3', actif()); } catch (e) { /* */ } return out; };
  const MAX = 4;
  let cur = null;
  document.addEventListener('mousemove', e => {
    if (!document.documentElement.classList.contains('d3')) return;
    const c = e.target.closest && e.target.closest('#main .kpi, #main .tile');
    if (document.documentElement.classList.contains('defile')) return;
    if (cur && cur !== c) { cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur = null; }
    if (!c) return;
    cur = c;
    const r = c.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.setProperty('--rx', ((0.5 - y) * MAX * 2).toFixed(2) + 'deg'); c.style.setProperty('--ry', ((x - 0.5) * MAX * 2).toFixed(2) + 'deg');
    c.style.setProperty('--mx', Math.round(x * 100) + '%'); c.style.setProperty('--my', Math.round(y * 100) + '%');
  }, { passive: true });
  document.addEventListener('mouseleave', () => { if (cur) { cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur = null; } });
  // Pendant le défilement, les cartes ne réagissent pas au survol (plus de vibration quand elles passent sous la souris)
  let tdef = null;
  document.addEventListener('scroll', () => {
    const h = document.documentElement; h.classList.add('defile');
    if (cur) { cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur = null; }
    clearTimeout(tdef); tdef = setTimeout(() => h.classList.remove('defile'), 180);
  }, { passive: true, capture: true });
})(window);

// Type de travaux à choisir ou à ajouter directement (10/11 22h40) : dans « Entretiens et réparations » (Parc auto),
// interventions, imprimantes et informatique, la case « Type » propose la liste et accepte un nouveau type tapé au clavier.
// Le nouveau type rejoint tout de suite la liste de ce tableau (Paramètres › Listes de choix), sans se mélanger aux autres.
(function (G) {
  const UI = G.UI, S = G.S, U = G.U, L = G.L;
  const LK = { entretien: 'col_entretien_type', imprimantes_maint: 'col_imprimantes_maint_type', parc_info_suivi: 'col_parc_info_suivi_type', interventions: 'maint_types' };
  const DEF = {}; // valeurs d’origine de chaque tableau
  const valeurs = t => {
    const k = LK[t]; let v = []; try { v = S.listValues(k); } catch (e) { /* */ }
    if (!v.length) v = (L.LISTES_COL && L.LISTES_COL[k] && L.LISTES_COL[k].defaults) || DEF[t] || [];
    const vus = new Set(v.map(x => U.norm(x)));
    const plus = S.all(t).map(r => r.type).filter(x => x && !vus.has(U.norm(x)) && vus.add(U.norm(x)));
    return v.concat(plus);
  };
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    const t = cfg && cfg.table;
    if (t && LK[t] && Array.isArray(cfg.columns)) {
      cfg = Object.assign({}, cfg, { columns: cfg.columns.map(c => {
        if (c.key !== 'type' || c.calc) return c;
        if (!DEF[t]) { try { DEF[t] = Array.isArray(c.options) ? c.options.slice() : typeof c.options === 'function' ? c.options() : c.list ? S.listValues(c.list) : []; } catch (e) { DEF[t] = []; } }
        const k = LK[t];
        if (/^col_/.test(k) && L.LISTES_COL && !L.LISTES_COL[k]) L.LISTES_COL[k] = { label: (cfg.title || t) + ' · ' + (c.label || 'Type'), defaults: DEF[t].slice() };
        const n = Object.assign({}, c, { options: () => valeurs(t), combo: true, noList: true, help: 'Choisis dans la liste ou tape un nouveau type : il sera ajouté à la liste.' });
        delete n.list;
        return n;
      }) });
    }
    return grid0.call(this, container, cfg);
  };
  // Valeurs d’origine d’un tableau, même s’il n’a pas encore été affiché
  const defauts = t => {
    const k = LK[t];
    if (L.LISTES_COL && L.LISTES_COL[k] && L.LISTES_COL[k].defaults && L.LISTES_COL[k].defaults.length) return L.LISTES_COL[k].defaults;
    if (DEF[t] && DEF[t].length) return DEF[t];
    const CFG = G.GridCfg || {};
    for (const fn of Object.values(CFG)) {
      if (typeof fn !== 'function') continue;
      try { const c = fn(G.App && G.App.C); if (c && c.table === t) { const col = (c.columns || []).find(x => x.key === 'type'); if (col) { DEF[t] = Array.isArray(col.options) ? col.options.slice() : typeof col.options === 'function' ? col.options() : col.list ? S.listValues(col.list) : []; if (!DEF[t].length && col.list && L.LISTES_COL && L.LISTES_COL[col.list]) DEF[t] = L.LISTES_COL[col.list].defaults.slice(); return DEF[t]; } } } catch (e) { /* page qui demande d’autres arguments */ }
    }
    return [];
  };
  // Un type nouveau rejoint la liste du tableau
  const ajouter = async (t, v) => {
    try {
      const k = LK[t]; v = String(v || '').trim(); if (!k || !v) return;
      const cur = S.listValues(k);
      if (cur.some(x => U.norm(x) === U.norm(v))) return;
      if (!cur.length) {
        const d = defauts(t);
        if (!d.length || d.some(x => U.norm(x) === U.norm(v))) return; // liste d’origine inconnue : on ne la remplace pas
        await S.batchInsert('listes', d.map((x, i) => ({ liste: k, valeur: String(x), ordre: i + 1 })));
      }
      await S.insert('listes', { liste: k, valeur: v, nombre: null, ordre: S.list(k).length + 1 });
      UI.toast && UI.toast('Type « ' + v + ' » ajouté à la liste', 'ok');
    } catch (e) { console.warn('type de travaux', e); }
  };
  const ins0 = S.insert, upd0 = S.update;
  S.insert = async function (t, row) { const r = await ins0.apply(this, arguments); if (LK[t] && row && row.type) setTimeout(() => ajouter(t, row.type), 50); return r; };
  S.update = async function (t, id, row) { const r = await upd0.apply(this, arguments); if (LK[t] && row && row.type) setTimeout(() => ajouter(t, row.type), 50); return r; };
})(window);

// Fiche de vie des véhicules (10/11 22h40 et 23h04) : identité, papiers (assurance, visite technique, carte grise…),
// chiffres (entretiens, coût cumulé, carburant, dernier kilométrage, prochaine vidange), historique complet des entretiens
// et réparations, pleins de l’année. Bouton « Fiche de vie » sur chaque véhicule et sur chaque ligne d’entretien,
// « Fiches de vie (toutes) » en haut du Parc auto. Même présentation que les fiches des équipements et imprimantes.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, CFG = G.GridCfg;
  const esc = U.esc, f = v => U.fmtNum(Math.round(U.n0(v)));
  const meme = (a, b) => U.norm(a || '') === U.norm(b || '') && !!a;
  const L1 = (a, b) => `<tr><td class="mt-l">${esc(a)}</td><td>${b === null || b === undefined || b === '' ? '—' : b}</td></tr>`;
  const PAP = [['assurance', 'Assurance'], ['visite_technique', 'Visite technique'], ['carte_grise', 'Carte grise'], ['stationnement', 'Stationnement'], ['carte_bleue', 'Carte bleue'], ['tracking', 'Tracking GSEC']];
  const ton = s => ({ 'EXPIRÉ': '#c41a1f', 'RENOUVELER': '#c41a1f', 'préparer': '#b4500f', 'OK': '#2e7d32' }[s] || '#666b70');
  P.ficheVieVehiculeHtml = function (v) {
    const O = P.syOutils, C = App.C || {};
    const o = (C.vehicules || []).find(x => x.row && x.row.id === v.id) || { st: {} };
    const E = S.all('entretien').filter(r => meme(r.vehicule, v.nom)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const an = String(U.ymd(U.todayReal()).y);
    const Cb = S.all('carburant').filter(r => meme(r.vehicule, v.nom) && String(r.date || '').startsWith(an)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const ch = S.all('personnel').filter(p => String(p.vehicule || '').split(/\s*;\s*/).some(x => meme(x, v.nom))).map(p => p.nom).join(', ');
    const tot = U.sum(E.map(r => U.n0(r.montant))), totAn = U.sum(E.filter(r => String(r.date || '').startsWith(an)).map(r => U.n0(r.montant)));
    const carbAn = U.sum(Cb.map(r => U.n0(r.montant)));
    const km = E.map(r => U.num(r.km)).filter(x => x !== null);
    const vid = E.find(r => /vidange/i.test(r.type || ''));
    const prochaine = vid ? [vid.prochain_km ? f(vid.prochain_km) + ' km' : '', vid.prochaine_date ? 'le ' + U.fmtDate(vid.prochaine_date) : ''].filter(Boolean).join(' ou ') : '';
    const rep = E.filter(r => /répar|panne|frein|batter|pneu/i.test(r.type || '')).length;
    const parType = {}; E.forEach(r => { const t = r.type || 'Autre'; parType[t] = parType[t] || { n: 0, m: 0 }; parType[t].n++; parType[t].m += U.n0(r.montant); });
    return `<div class="sy mt-fv fv-veh">${O.entete('FICHE DE VIE DU VÉHICULE', esc([v.nom, v.immatriculation].filter(Boolean).join(' · ')) + ' · montants en FCFA')}
      <div class="sy-2c"><div><h2>Identification</h2><table class="mt-id">${L1('Véhicule', esc(v.nom))}${L1('Immatriculation', esc(v.immatriculation || ''))}${L1('Chauffeur', esc(ch))}${L1('Dernier kilométrage noté', km.length ? f(Math.max(...km)) + ' km' : '')}${L1('Prochaine vidange', esc(prochaine))}${v.note ? L1('Note', esc(v.note)) : ''}</table></div>
      <div><h2>Papiers du véhicule</h2><table class="mt-id">${PAP.map(([k, l]) => L1(l, v[k] ? esc(U.fmtDate(v[k])) + (o.st && o.st[k] ? ` <b style="color:${ton(o.st[k])}">· ${esc(o.st[k])}</b>` : '') : '')).join('')}</table></div></div>
      <h2>Chiffres</h2><div class="sy-ks">${O.carte('Entretiens et réparations', String(E.length), E.length ? 'depuis le ' + U.fmtDate(E[E.length - 1].date) : '', 'main')}${O.carte('Coût cumulé', f(tot), 'FCFA, toutes années')}${O.carte('Garage ' + an, f(totAn), 'FCFA')}${O.carte('Carburant ' + an, f(carbAn), Cb.length + ' plein(s)')}${O.carte('Réparations', String(rep), 'pannes, freins, pneus, batterie', rep >= 4 ? 'orange' : '')}</div>
      ${Object.keys(parType).length ? `<h2>Par type de travaux</h2><table class="sy-tb fv-pt"><thead><tr><th>Type</th><th>Nombre</th><th>Montant</th></tr></thead><tbody>${Object.entries(parType).sort((a, b) => b[1].m - a[1].m).map(([t, x]) => `<tr><td>${esc(t)}</td><td class="r">${x.n}</td><td class="r">${f(x.m)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${E.length}</td><td class="r">${f(tot)}</td></tr></tbody></table>` : ''}
      <h2>Historique des entretiens et réparations</h2>
      <table class="sy-tb fv-h"><thead><tr><th>Date</th><th>Type</th><th>Garage</th><th>Km</th><th>Travaux, pièces</th><th>Montant</th></tr></thead><tbody>${E.length ? E.map(r => `<tr><td class="nw">${esc(U.fmtDate(r.date))}</td><td>${esc(r.type || '')}</td><td>${esc(r.garage || '')}</td><td class="r nw">${U.num(r.km) !== null ? f(r.km) : ''}</td><td>${esc(r.note || '')}</td><td class="r nw">${U.num(r.montant) !== null ? f(r.montant) : ''}</td></tr>`).join('') : '<tr><td colspan="6">Aucun entretien enregistré.</td></tr>'}</tbody></table>
      ${Cb.length ? `<h2>Carburant ${an}</h2><table class="sy-tb fv-h"><thead><tr><th>Date</th><th>Litres</th><th>Note</th><th>Montant</th></tr></thead><tbody>${Cb.slice(0, 24).map(r => `<tr><td class="nw">${esc(U.fmtDate(r.date))}</td><td class="r">${U.num(r.litres) !== null ? U.fmtNum(r.litres) : ''}</td><td>${esc(r.note || r.station || '')}</td><td class="r">${f(r.montant)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td></td><td></td><td class="r">${f(carbAn)}</td></tr></tbody></table>` : ''}
      ${O.signatures('Le Responsable des Moyens Généraux', 'Le chauffeur')}</div>`;
  };
  const imprimer = (titre, html) => { UI.printDoc(titre, html, true); const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; } };
  P.ficheVieVehicule = v => imprimer('Fiche de vie · ' + (v.nom || ''), P.ficheVieVehiculeHtml(v));
  P.fichesVieVehicules = () => { const V = S.all('vehicules').filter(v => v.nom); imprimer('Fiches de vie des véhicules', V.map((v, i) => (i ? '<div class="sp-saut"></div>' : '') + P.ficheVieVehiculeHtml(v)).join('')); };
  const vehDe = nom => S.all('vehicules').find(v => meme(v.nom, nom));
  // Boutons dans les tableaux
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && cfg.table === 'vehicules') cfg = Object.assign({}, cfg, { actions: (cfg.actions || []).filter(a => a.label !== 'Fiche de vie').concat([{ label: 'Fiche de vie', icon: 'file-text', text: 'Fiche de vie', title: 'Imprimer la fiche de vie du véhicule', show: o => !!o.row.nom, run: o => P.ficheVieVehicule(o.row) }]) });
    if (cfg && cfg.table === 'entretien') cfg = Object.assign({}, cfg, { actions: (cfg.actions || []).filter(a => a.label !== 'Fiche de vie').concat([{ label: 'Fiche de vie', icon: 'file-text', title: 'Fiche de vie du véhicule de cette ligne', show: o => !!vehDe(o.row.vehicule), run: o => P.ficheVieVehicule(vehDe(o.row.vehicule)) }]) });
    return grid0.call(this, container, cfg);
  };
  // Liens d’une ligne
  const l0 = P.liensDe;
  if (l0) P.liensDe = function (table, r) {
    const out = l0.apply(this, arguments);
    try {
      if (table === 'vehicules' && r && r.nom) out.push({ icone: 'file-text', quoi: 'Fiche de vie du véhicule', go: () => P.ficheVieVehicule(r) });
      if (table === 'entretien' && r && vehDe(r.vehicule)) out.push({ icone: 'file-text', quoi: 'Fiche de vie de ' + r.vehicule, go: () => P.ficheVieVehicule(vehDe(r.vehicule)) });
    } catch (e) { /* */ }
    return out;
  };
  // Bouton « Fiches de vie (toutes) » en haut du Parc auto
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'parc') return out;
      const hb = document.querySelector('#main .page-head .head-btns');
      if (hb && !hb.querySelector('[data-fvall]')) {
        const b = document.createElement('button'); b.className = 'btn'; b.dataset.fvall = '1'; b.innerHTML = UI.lu('file-text') + ' Fiches de vie'; b.title = 'Imprimer la fiche de vie de chaque véhicule (une page par véhicule)';
        b.onclick = () => P.fichesVieVehicules();
        const m = hb.querySelector('.hb-menu');
        if (m) { b.classList.add('hb-item'); m.prepend(b); } else hb.insertBefore(b, hb.querySelector('.icon-only'));
      }
    } catch (e) { console.warn('fiches de vie', e); }
    return out;
  };
})(window);

// Liens et automatismes (10/11 23h06) :
// - un véhicule mène à son chauffeur, à ses derniers entretiens et à ses pleins ; un entretien mène à son véhicule ;
//   un chauffeur mène à son véhicule et à sa fiche de vie ;
// - une visite technique notée dans les entretiens propose de mettre à jour la date de la visite du véhicule
//   (réglage « vt_mois », 12 par défaut : durée de validité en mois).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'vt_mois')) L.PARAMS.push({ cle: 'vt_mois', libelle: 'Parc auto : validité d’une visite technique (mois), pour proposer la prochaine date après un entretien « Visite technique »', def: 12, type: 'number', groupe: 'Parc automobile' });
  const meme = (a, b) => !!a && U.norm(a || '') === U.norm(b || '');
  const vehDe = nom => S.all('vehicules').find(v => meme(v.nom, nom));
  const l0 = P.liensDe;
  if (l0) P.liensDe = function (table, r) {
    const out = l0.apply(this, arguments);
    try {
      const ad = (icone, quoi, go) => { if (!out.some(x => x.quoi === quoi)) out.push({ icone, quoi, go }); };
      if (table === 'vehicules' && r && r.nom) {
        for (const p of S.all('personnel').filter(p => String(p.vehicule || '').split(/\s*;\s*/).some(x => meme(x, r.nom)))) ad('user', 'Chauffeur : ' + p.nom, () => App.go('personnel', { table: 'personnel', id: p.id }));
        for (const e of S.all('entretien').filter(x => meme(x.vehicule, r.nom)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 8)) ad('wrench', 'Entretien du ' + U.fmtDate(e.date) + ' · ' + (e.type || '') + (U.num(e.montant) ? ' · ' + U.fmtNum(e.montant) + ' FCFA' : ''), () => { P.parcTab = 'entretien'; P.carbTab = 'entretien'; App.go('parc', { table: 'entretien', id: e.id }); });
        const n = S.all('carburant').filter(x => meme(x.vehicule, r.nom)).length;
        if (n) ad('fuel', n + ' plein(s) de carburant', () => { P.parcTab = 'entretien'; P.carbTab = 'carburant'; App.go('parc'); });
      }
      if (table === 'entretien' && r) { const v = vehDe(r.vehicule); if (v) ad('car', 'Véhicule : ' + v.nom + (v.immatriculation ? ' (' + v.immatriculation + ')' : ''), () => { P.parcTab = 'vehicules'; App.go('parc', { table: 'vehicules', id: v.id }); }); }
      if (table === 'personnel' && r && r.vehicule) for (const nom of String(r.vehicule).split(/\s*;\s*/)) { const v = vehDe(nom); if (v) { ad('car', 'Véhicule : ' + v.nom, () => { P.parcTab = 'vehicules'; App.go('parc', { table: 'vehicules', id: v.id }); }); if (P.ficheVieVehicule) ad('file-text', 'Fiche de vie de ' + v.nom, () => P.ficheVieVehicule(v)); } }
    } catch (e) { console.warn('liens', e); }
    return out;
  };
  // Visite technique notée dans les entretiens : proposer la date de la prochaine visite sur le véhicule
  const deja = new Set();
  const verifierVT = async row => {
    try {
      if (!row || !/visite\s*tech|contr[ôo]le\s*tech/i.test(row.type || '') || !row.date) return;
      const v = vehDe(row.vehicule); if (!v) return;
      const d0 = U.dn(row.date); if (d0 === null) return;
      const prochaine = U.iso(U.edate(d0, S.paramNum ? S.paramNum('vt_mois', 12) : 12));
      if (v.visite_technique && String(v.visite_technique) >= prochaine) return;
      const k = v.id + prochaine; if (deja.has(k)) return; deja.add(k);
      if (await UI.confirm('Visite technique', 'Visite technique de ' + v.nom + ' notée le ' + U.fmtDate(row.date) + '. Mettre la prochaine visite au ' + U.fmtDate(prochaine) + ' dans le Parc automobile ?')) {
        await S.update('vehicules', v.id, { visite_technique: prochaine }); UI.toast('Visite technique de ' + v.nom + ' mise à jour', 'ok'); App.render();
      }
    } catch (e) { console.warn('visite technique', e); }
  };
  const ins0 = S.insert, upd0 = S.update;
  S.insert = async function (t, row) { const r = await ins0.apply(this, arguments); if (t === 'entretien') setTimeout(() => verifierVT(Object.assign({}, row)), 300); return r; };
  S.update = async function (t, id, row) { const r = await upd0.apply(this, arguments); if (t === 'entretien' && row && ('type' in row || 'date' in row || 'vehicule' in row)) setTimeout(() => verifierVT(S.get ? S.get('entretien', id) : S.all('entretien').find(x => x.id === id)), 300); return r; };
})(window);

// Chauffeurs et personnel PDG : barre « Par poste » (Chauffeurs, Gardiens, Ménagères…) comme « Par fournisseur » dans Factures
// (11/11 07h04). Un clic filtre le tableau ; la barre reste en haut pendant le défilement.
(function (G) {
  const App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'personnel') return out;
      const m = document.getElementById('main');
      if (m.querySelector('.pf-bar')) return out;
      const gw = m.querySelector('.grid-wrap[data-grid="personnel"]'), tabs = m.querySelector('.page > .section.tabs');
      if (!gw && !tabs) return out;
      const L = S.all('personnel').filter(r => r.nom);
      const grp = {}; L.forEach(r => { const k = r.poste || 'Sans poste'; grp[k] = grp[k] || { n: 0, actifs: 0 }; grp[k].n++; if (r.statut !== 'Parti') grp[k].actifs++; });
      const st = UI.gridState.get('personnel') || {};
      const cur = gw ? (st.status || '') : null;
      const bar = document.createElement('div'); bar.className = 'ff-bar pf-bar';
      bar.innerHTML = `<span class="ff-l">${UI.lu('users')} Par poste :</span><button class="ff-c ${cur === '' ? 'on' : ''}" data-pf=""><b>Tous</b><span>${L.length} personne(s)</span></button>`
        + Object.entries(grp).sort((a, b) => (/chauffeur/i.test(b[0]) - /chauffeur/i.test(a[0])) || b[1].n - a[1].n).map(([k, x]) => `<button class="ff-c ${cur === k ? 'on' : ''}" data-pf="${esc(k === 'Sans poste' ? '' : k)}"><b>${esc(k)}</b><span>${x.actifs} en poste${x.n > x.actifs ? ' · ' + (x.n - x.actifs) + ' parti(s)' : ''}</span></button>`).join('');
      if (gw) { const sec = gw.closest('.section') || gw.parentElement; sec.parentElement.insertBefore(bar, sec); } else tabs.after(bar);
      // un clic ouvre l’onglet « Équipe » filtré sur ce poste
      bar.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => { const s2 = Object.assign({}, UI.gridState.get('personnel') || {}, { status: b.dataset.pf }); UI.gridState.set('personnel', s2); G.Pages.persTab = 'equipe'; App.render(); });
      bar.classList.add('barre-fixe');
      const mm = document.getElementById('main'); if (mm) mm.dispatchEvent(new Event('scroll'));
    } catch (e) { console.warn('barre personnel', e); }
    return out;
  };
})(window);

// Notes de service : « Signée par » propose la liste « Unités, directions, départements » du Stock et accepte une saisie libre ;
// une saisie libre est proposée ensuite, sans modifier la liste du Stock (11/11 07h01).
(function (G) {
  const UI = G.UI, S = G.S, U = G.U, L = G.L;
  const unites = () => { let v = []; try { v = S.listValues('unites'); } catch (e) { /* */ } if (!v.length && L.DEFAULT_LISTES && L.DEFAULT_LISTES.unites) v = L.DEFAULT_LISTES.unites.map(x => (Array.isArray(x) ? x[0] : x)); const vus = new Set(v.map(U.norm)); return v.concat(S.all('notes_service').map(r => r.signataire).filter(x => x && !vus.has(U.norm(x)) && vus.add(U.norm(x)))); };
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && cfg.table === 'notes_service' && Array.isArray(cfg.columns)) {
      cfg = Object.assign({}, cfg, { columns: cfg.columns.map(c => c.key === 'signataire' ? Object.assign({}, c, { options: unites, combo: true, noList: true, width: 190, help: 'Choisis une direction ou un service (liste du Stock), ou tape un nom.' }) : c) });
    }
    return grid0.call(this, container, cfg);
  };
  // Une saisie libre (un nom) reste dans la note et revient dans les propositions, sans changer la liste du Stock.
})(window);

// Versements banques et mobiles (11/11 07h15) : la carte « Versements faits en retard » devient « Orange Money et MoMo »
// (montant du mois, détail OM et MoMo, cumul de l’année), et la carte du cumul « Versé ce mois » passe en dernier.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const mob = r => { const t = P.typeVersement ? P.typeVersement(r.banque) : ''; return t === 'Dépôt OM' ? 'om' : t === 'Dépôt MoMo' ? 'momo' : ''; };
  if (P.CARTES_REGLES && P.CARTES_REGLES.versements) P.CARTES_REGLES.versements.unshift({ re: /orange money et momo/i, tab: () => UI.gridState.set('vers-tab', 'journal'), grid: 'versements', titre: 'Dépôts Orange Money et MoMo', pred: o => !!mob(o.row) });
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'versements') return out;
      const k = document.querySelector('#main .kpis'); if (!k || k.dataset.om) return out;
      k.dataset.om = '1';
      const kpis = [...k.querySelectorAll(':scope > .kpi')];
      const lab = x => ((x.querySelector('.kpi-l, .kpi-label') || x).textContent || '').trim();
      const ret = kpis.find(x => /faits en retard/i.test(lab(x)));
      const cumul = kpis.find(x => /versé ce mois/i.test(lab(x)));
      const m = U.iso(U.todayReal()).slice(0, 7), an = m.slice(0, 4);
      const V = S.all('versements');
      const somme = (f, per) => U.sum(V.filter(r => mob(r) === f && String(r.date || '').startsWith(per)).map(r => U.n0(r.montant)));
      const om = somme('om', m), mo = somme('momo', m), omA = somme('om', an), moA = somme('momo', an);
      const n = V.filter(r => mob(r) && String(r.date || '').startsWith(m)).length;
      if (ret) {
        const t = document.createElement('div'); t.innerHTML = UI.kpi({ label: 'Orange Money et MoMo', value: U.fmtNum(om + mo), sub: 'FCFA ce mois · ' + n + ' dépôt(s)<br>OM ' + U.fmtNum(om) + ' · MoMo ' + U.fmtNum(mo) + '<br>cumul ' + an + ' : ' + U.fmtNum(omA + moA), tone: '' });
        const nk = t.firstElementChild; ret.replaceWith(nk);
        nk.style.cursor = 'pointer';
        nk.dataset.carte = '1'; nk.classList.add('link', 'pi-k'); nk.title = 'Voir ces dépôts dans le journal';
        nk.onclick = () => { UI.gridState.set('vers-tab', 'journal'); P.gridFiltre = { versements: { titre: 'Dépôts Orange Money et MoMo', pred: o => !!mob(o.row) } }; App.render(); setTimeout(() => { const g = document.querySelector('#main .grid-wrap'); if (g) g.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); };
      }
      if (cumul) k.appendChild(cumul);
    } catch (e) { console.warn('versements OM', e); }
    return out;
  };
})(window);

// Toutes les cartes cliquables (11/11 07h01) : les cartes ajoutées après coup sont reliées à leur tableau, et une carte
// d’une page sans tableau mène au bloc qui la détaille (ex. Assistant : « À faire tout de suite », « À prévoir », « Incohérences »).
(function (G) {
  const P = G.Pages, App = G.App;
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (P.brancherCartes) P.brancherCartes();
      const main = document.getElementById('main'); if (!main) return out;
      main.querySelectorAll('.kpis .kpi, .tiles .tile').forEach(k => {
        if (k.onclick || k.dataset.go || k.closest('a') || getComputedStyle(k).cursor === 'pointer') return;
        const lab = ((k.querySelector('.kpi-l, .t-l') || k).textContent || '').trim().split(/\s+/).slice(0, 3).join(' ');
        const n = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const cible = [...main.querySelectorAll('.card h2, .card h3, .section h2, details summary')].find(h => lab && n(h.textContent).includes(n(lab))) || main.querySelector('.grid-wrap') || [...main.querySelectorAll('.card')].find(c => !c.contains(k) && c.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_PRECEDING);
        if (!cible) return;
        k.classList.add('link', 'pi-k'); k.title = 'Voir le détail';
        k.onclick = () => { const c = cible.closest('.card, details, .section') || cible; if (c.tagName === 'DETAILS') c.open = true; c.scrollIntoView({ block: 'start', behavior: 'smooth' }); c.classList.add('pi-flash'); setTimeout(() => c.classList.remove('pi-flash'), 1200); };
      });
    } catch (e) { console.warn('cartes cliquables', e); }
    return out;
  };
})(window);

// Projet ou étude en veille (11/11 08h34) : un bouton dans Études et projets et dans Bons de commande met le projet
// en stand-by. Il reste visible (grisé) dans les deux tableaux, mais sort des rapports, de l’avancement, des BC à vérifier,
// de la facturation et des urgences. « Réactiver » le remet « En cours ».
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  const veille = v => /veille|stand/i.test(v || '');
  const projDe = nom => S.all('projets').find(p => p.nom && U.norm(p.nom) === U.norm(nom || ''));
  const ens0 = App.ensureDefaults;
  if (ens0) App.ensureDefaults = async function () {
    const r = await ens0.apply(this, arguments);
    try { if (S.list('statuts_projet').length && !S.listValues('statuts_projet').some(veille)) await S.batchInsert('listes', [{ liste: 'statuts_projet', valeur: 'En veille', nombre: null, ordre: S.list('statuts_projet').length + 1 }]); } catch (e) { console.warn(e); }
    return r;
  };
  P.projetVeille = async function (nom, on) {
    const p = projDe(nom);
    if (!p) { UI.toast('« ' + (nom || '') + ' » n’est pas dans Études et projets : ajoute-le d’abord au tableau du jeudi.', 'warn'); return; }
    if (on && !(await UI.confirm('Mettre en veille', '« ' + p.nom + ' » reste dans les tableaux, grisé, mais ne figure plus dans les rapports, l’avancement des projets, les BC à vérifier, la facturation et les urgences. Le mettre en veille ?'))) return;
    await S.update('projets', p.id, { statut_projet: on ? 'En veille' : 'En cours' });
    UI.toast('« ' + p.nom + ' » ' + (on ? 'mis en veille' : 'réactivé'), 'ok');
    App.render();
  };
  // Les urgences des projets en veille (devis à relancer, BC…) ne remontent plus
  const c0 = L.compute;
  L.compute = function () {
    const C = c0.apply(this, arguments);
    try {
      const noms = new Set((C.projets || []).filter(o => o.veille && o.row.nom).map(o => U.norm(o.row.nom)));
      if (!noms.size || !C.events) return C;
      const ids = new Set((C.projets || []).filter(o => o.veille).map(o => 'projets:' + o.id).concat((C.bc || []).filter(o => o.veille).map(o => 'bons_commande:' + o.id)));
      const hors = e => ids.has(e.table + ':' + e.rowId) || (e.table === 'devis' && (() => { const r = S.get('devis', e.rowId); return r && noms.has(U.norm(r.projet || '')); })());
      const n0 = C.events.length;
      C.events = C.events.filter(e => !hors(e));
      if (C.events.length !== n0) {
        const urg = C.events.filter(e => e.urgent);
        C.nbUrgences = urg.length; C.nbPriorites = C.events.filter(e => e.priorite).length;
        const subj = {}; for (const e of urg) subj[e.sujet] = (subj[e.sujet] || 0) + 1; C.parSujet = subj;
        if (C.parGroupe) C.parGroupe = C.parGroupe.map((g, i) => [g[0], urg.filter(e => e.bloc === i + 1).length]);
      }
    } catch (e) { console.warn('veille', e); }
    return C;
  };
  // Les projets en veille restent affichés (grisés) dans le tableau du jeudi
  const pj = CFG.projets;
  CFG.projets = C => {
    const c = pj(C); const rows = c.rows;
    c.rows = () => { const x = rows(); return x.concat(C.projets.filter(o => o.veille && o.row.nom && !x.includes(o))); };
    const rc = c.rowClass; c.rowClass = o => ((rc ? rc(o) : '') + (o.veille ? ' row-veille' : '')).trim();
    const col = c.columns.find(x => x.key === 'statut_projet');
    if (col && col.tone) { const t0 = col.tone; col.tone = (o, v) => (veille(v) ? 'grey' : t0(o, v)); }
    return c;
  };
  const bc0 = CFG.bc || CFG.bons_commande;
  const kbc = CFG.bc ? 'bc' : 'bons_commande';
  if (bc0) CFG[kbc] = C => { const c = bc0(C); const rc = c.rowClass; c.rowClass = o => ((rc ? rc(o) : '') + (o.veille ? ' row-veille' : '')).trim(); return c; };
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && (cfg.table === 'projets' || cfg.table === 'bons_commande') && !(cfg.actions || []).some(a => a.veille)) {
      const nomDe = o => (cfg.table === 'projets' ? o.row.nom : o.row.projet);
      // Fiche du projet (11/11 08h40) : la même fiche s’ouvre depuis le projet et depuis son bon de commande ;
      // elle modifie à la fois le projet (étapes, points, situation) et le BC (reçu, N°, observation, facturé)
      const fiche = { label: 'Fiche', icon: 'pencil', text: 'Fiche', veille: true, title: 'Ouvrir la fiche du projet : projet et bon de commande modifiables ensemble', show: o => !!nomDe(o), run: o => P.ficheProjetBC(nomDe(o)) };
      cfg = Object.assign({}, cfg, { actions: [fiche].concat(cfg.actions || []).concat([
        { label: 'Veille', icon: 'hourglass', veille: true, title: 'Mettre ce projet en veille (stand-by) : il sort des rapports et de l’avancement', show: o => !!nomDe(o) && !o.veille, run: o => P.projetVeille(nomDe(o), true) },
        { label: 'Réactiver', icon: 'refresh-cw', veille: true, text: 'Réactiver', title: 'Sortir ce projet de la veille', show: o => !!nomDe(o) && !!o.veille, run: o => P.projetVeille(nomDe(o), false) }
      ]) });
    }
    return grid0.call(this, container, cfg);
  };
  const ic0 = UI.icFor; UI.icFor = l => (/veille/i.test(l || '') ? 'hourglass' : ic0(l));
  P.ficheProjetBC = async function (nom) {
    let pr = projDe(nom);
    if (!pr) {
      if (!(await UI.confirm('Fiche projet', '« ' + nom + ' » n’a pas encore de ligne dans Études et projets. L’ajouter pour suivre ses études et ouvrir sa fiche ?'))) return;
      await S.insert('projets', { nom, ordre: S.all('projets').length + 1, statut_projet: 'En cours' });
      App.C = L.compute(); pr = projDe(nom); if (!pr) return;
    }
    if (P.ficheProjet) await P.ficheProjet(pr.id);
    App.render();
  };
  // Carte « En veille » (cliquable : montre les projets en veille dans le tableau du jeudi)
  const p0 = P.projets;
  P.projets = function (el, C) {
    const out = p0.apply(this, arguments);
    try {
      const n = C.projets.filter(o => o.row.nom && o.veille).length;
      const k = el.querySelector('.kpis');
      if (k && !k.querySelector('.kpi-veille')) {
        k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'En veille', value: n, sub: 'hors rapports' }));
        const c = k.lastElementChild; c.classList.add('kpi-veille', 'link'); c.title = 'Voir les projets en veille dans le tableau du jeudi';
        c.onclick = () => { P.projTab = 'jeudi'; P.gridFiltre = { projets: { titre: 'Projets en veille', pred: o => !!o.veille } }; App.render(); };
      }
      // les compteurs ne comptent plus les projets en veille
      const suivis = k && [...k.querySelectorAll('.kpi')].find(x => /projets suivis/i.test(x.textContent));
      if (suivis) { const v = suivis.querySelector('.kpi-v'); if (v) v.textContent = C.projets.filter(o => o.row.nom && !o.fini).length; }
    } catch (e) { console.warn(e); }
    return out;
  };
})(window);

// Urgences : Kanban, « Mes tâches du jour » (règle 1-3-5) et revue de la semaine (11/11 08h53, « tout relier et automatiser »).
// Les trois vues utilisent les mêmes tâches que la matrice d’Eisenhower (C.events) :
// - Kanban : À faire, En cours, En attente d’un retour, Fait. Glisser une carte change sa colonne. « Fait » termine la tâche
//   dans sa page quand c’est possible (même action que le bouton « Fait » des urgences). « Déléguer » dans la matrice
//   la place d’office « En attente d’un retour ».
// - Mes tâches du jour : chaque matin, 1 grosse, 3 moyennes et 5 petites tâches choisies dans la matrice (d’abord
//   « Faire maintenant », puis « Planifier », « Déléguer »), sans celles déjà faites. Les nombres se règlent (taches_135).
// - Revue de la semaine : le jour choisi (vendredi par défaut), une tâche « Revue de la semaine » entre dans les urgences
//   avec le bilan (faits, en cours, en attente, à replanifier) ; « Revue faite » la retire jusqu’à la semaine suivante.
// Les états sont gardés dans les Paramètres (kanban_etat, revue_faite) : partagés avec les postes en réseau.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const add = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Urgences' }); };
  add('kanban_actif', 'Urgences : vues Kanban et « Mes tâches du jour » (oui / non)', 'oui');
  add('taches_135', 'Mes tâches du jour : nombre de grosses, moyennes et petites tâches (ex. 1-3-5)', '1-3-5');
  add('revue_jour', 'Revue de la semaine : jour (lundi … dimanche, ou « aucun »)', 'vendredi');
  const oui = c => !/^n/i.test(String(S.param(c, 'oui') || 'oui'));
  const cle = e => [e.table || '', e.rowId || '', e.quoi || ''].join('|');
  const lire = (c, d) => { try { const v = S.param(c, ''); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const COL = { afaire: ['À faire', 'list-todo'], encours: ['En cours', 'clock'], attente: ['En attente d’un retour', 'hourglass'], fait: ['Fait', 'circle-check-big'] };
  const ic = n => (G.LUCIDE && G.LUCIDE[n] ? n : 'list-checks');
  const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  P.kanbanEtat = () => lire('kanban_etat', {});
  P.kanbanCol = (e, C) => { const st = P.kanbanEtat()[cle(e)]; if (st && COL[st.c]) return st.c; return P.eisCase && P.eisCase(e, C) === 'q3' ? 'attente' : 'afaire'; };
  P.kanbanPoser = async function (e, col) {
    if (col === 'fait' && P.doneLabel && P.doneLabel(e) && P.doneRun && !e.revue) {
      await UI.act('Fait : ' + String(e.quoi).slice(0, 50), () => P.doneRun(e));
    } else if (col === 'fait' && e.revue) { await P.revueFaite(); return; }
    const m = P.kanbanEtat(); m[cle(e)] = { c: col, d: U.iso(U.todayReal()) };
    // on ne garde que les tâches encore présentes, et les « Fait » de moins de 7 jours
    const viv = new Set(App.C.events.map(cle)); const lim = U.dn(U.iso(U.todayReal())) - 7;
    for (const [k, v] of Object.entries(m)) if (!viv.has(k) && !(v.c === 'fait' && U.dn(v.d) >= lim)) delete m[k];
    await S.setParamCalme('kanban_etat', JSON.stringify(m), 'Urgences : colonnes du Kanban');
    UI.toast('Tâche placée dans « ' + COL[col][0] + ' »', 'ok'); App.render();
  };
  // La matrice place une tâche dans « Déléguer » : elle passe « En attente d’un retour » dans le Kanban
  const nb135 = () => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(S.param('taches_135', '1-3-5') || ''); return m ? [+m[1], +m[2], +m[3]] : [1, 3, 5]; };
  P.taches135 = function (C) {
    const etat = P.kanbanEtat(); const [g, mo, pe] = nb135();
    const rang = { q1: 0, q2: 1, q3: 2, q4: 3 };
    const l = C.events.map((e, i) => ({ e, i, q: P.eisCase ? P.eisCase(e, C) : 'q1' }))
      .filter(x => x.q !== 'q4' && !(etat[cle(x.e)] && etat[cle(x.e)].c === 'fait'))
      .sort((a, b) => rang[a.q] - rang[b.q] || (b.e.priorite ? 1 : 0) - (a.e.priorite ? 1 : 0) || (a.e.jours ?? 999) - (b.e.jours ?? 999) || Math.abs(U.n0(b.e.montant)) - Math.abs(U.n0(a.e.montant)));
    return { grosses: l.slice(0, g), moyennes: l.slice(g, g + mo), petites: l.slice(g + mo, g + mo + pe), total: g + mo + pe };
  };
  // Revue de la semaine : tâche ajoutée aux urgences le jour choisi, jusqu’à « Revue faite »
  const revueDate = T => { const j = JOURS.indexOf(String(S.param('revue_jour', 'vendredi') || '').toLowerCase().trim()); if (j < 0) return null; const d = T - ((((U.weekdayMon(T) - 1) - j) % 7 + 7) % 7); return d; };
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T) {
    const r = ex0 ? ex0.apply(this, arguments) : undefined;
    try {
      const d = revueDate(T); const fait = U.dn(S.param('revue_faite', '') || '');
      if (d !== null && !(fait !== null && fait >= d)) ev({ date: d, quoi: 'Revue de la semaine : vider le Kanban, replanifier la matrice, préparer les tâches de lundi', sujet: 'Tâches et projets', statut: d < T ? 'EN RETARD' : 'À FAIRE', page: 'urgences', table: 'revue', rowId: U.iso(d), ord: 331, revue: true });
    } catch (e) { console.warn('revue', e); }
    return r;
  };
  P.revueFaite = async function () {
    const d = revueDate(App.C.today); if (d === null) return;
    await S.setParamCalme('revue_faite', U.iso(d), 'Urgences : dernière revue de la semaine');
    UI.toast('Revue de la semaine notée', 'ok'); App.render();
  };
  const dl0 = P.doneLabel; P.doneLabel = function (e) { if (e && e.revue) return 'Revue faite'; return dl0 ? dl0.apply(this, arguments) : null; };
  const dr0 = P.doneRun; P.doneRun = async function (e) { if (e && e.revue) return P.revueFaite(); return dr0.apply(this, arguments); };

  P.urgVue = 'matrice';
  const u0 = P.urgences;
  P.urgences = function (el, C) {
    const out = u0.apply(this, arguments);
    if (!oui('kanban_actif')) return out;
    try {
      const eis = el.querySelector('.section.eis');
      const t135 = P.taches135(C), etat = P.kanbanEtat();
      const fini = [...t135.grosses, ...t135.moyennes, ...t135.petites].length;
      // Carte chiffrée « Mes tâches du jour »
      const k = el.querySelector('.section.kpis');
      if (k && !k.querySelector('.kpi-135')) {
        k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'Mes tâches du jour', value: fini, sub: nb135().join('-') + ' : grosse, moyennes, petites' }));
        const c = k.lastElementChild; c.classList.add('kpi-135', 'link'); c.onclick = () => { P.urgVue = 'jour'; App.render(); };
      }
      const bar = document.createElement('div'); bar.className = 'section tabs urg-vues';
      bar.innerHTML = [['matrice', 'layout-dashboard', 'Matrice'], ['kanban', 'columns-3', 'Kanban'], ['jour', 'list-checks', 'Mes tâches du jour (' + nb135().join('-') + ')']]
        .map(([id, i, l]) => `<button class="tab ${P.urgVue === id ? 'on' : ''}" data-uv="${id}">${UI.lu(ic(i))} ${esc(l)}</button>`).join('');
      if (eis) eis.before(bar); else if (k) k.after(bar); else el.prepend(bar);
      bar.querySelectorAll('[data-uv]').forEach(b => b.onclick = () => { P.urgVue = b.dataset.uv; App.render(); });
      const delai = e => { const j = e.jours; if (j === null || j === undefined) return ['', '']; return j < 0 ? ['Retard ' + (-j) + ' j', 'r'] : j === 0 ? ['Aujourd’hui', 'o'] : j === 1 ? ['Demain', 'o'] : ['Dans ' + j + ' j', 'g']; };
      const QN = { q1: 'Faire maintenant', q2: 'Planifier', q3: 'Déléguer', q4: 'Reporter' };
      const carte = (e, i, col) => { const [t, c] = delai(e); const q = P.eisCase ? P.eisCase(e, C) : ''; return `<div class="kb-c kb-${q}" draggable="true" data-kb="${i}" tabindex="0" title="Glisser vers une autre colonne, ou cliquer pour ouvrir">
        <div class="kb-q">${esc(e.quoi)}</div><div class="kb-m"><span class="kb-s">${esc(e.sujet || '')}</span>${t ? `<span class="kb-d kb-${c}">${esc(t)}</span>` : ''}<span class="kb-e eis-${q}">${esc(QN[q] || '')}</span></div>
        <select class="kb-sel" title="Changer de colonne">${Object.keys(COL).map(x => `<option value="${x}" ${x === col ? 'selected' : ''}>${esc(COL[x][0])}</option>`).join('')}</select></div>`; };
      const lists = [...el.querySelectorAll('.card')].filter(c => c.querySelector('table.evlist') && !c.closest('.eis'));
      const filtres = [...el.querySelectorAll('.eis-filtre')];
      if (P.urgVue === 'kanban') {
        if (eis) eis.style.display = 'none'; lists.forEach(c => { c.style.display = 'none'; }); filtres.forEach(f => f.remove());
        const par = { afaire: [], encours: [], attente: [], fait: [] };
        C.events.forEach((e, i) => par[P.kanbanCol(e, C)].push(i));
        // tâches terminées dans leur page cette semaine : elles restent visibles dans « Fait »
        const viv = new Set(C.events.map(cle));
        const faits = Object.entries(etat).filter(([kk, v]) => v.c === 'fait' && !viv.has(kk)).map(([kk, v]) => ({ quoi: kk.split('|').slice(2).join('|'), d: v.d }));
        const sec = document.createElement('div'); sec.className = 'section kb';
        sec.innerHTML = `<p class="kb-aide">${UI.lu('info')} Glisse une carte d’une colonne à l’autre. « Fait » termine la tâche dans sa page quand c’est possible ; « Déléguer » dans la matrice la met « En attente d’un retour ».</p>
          <div class="kb-g">${Object.keys(COL).map(col => `<div class="kb-col kb-col-${col}" data-col="${col}"><div class="kb-h">${UI.lu(ic(COL[col][1]))}<b>${esc(COL[col][0])}</b><span class="kb-n">${par[col].length + (col === 'fait' ? faits.length : 0)}</span></div>
            <div class="kb-l">${par[col].map(i => carte(C.events[i], i, col)).join('')}${col === 'fait' ? faits.map(f => `<div class="kb-c kb-fini"><div class="kb-q">${esc(f.quoi)}</div><div class="kb-m"><span class="kb-s">terminé le ${esc(U.fmtDate(f.d))}</span></div></div>`).join('') : ''}${par[col].length || (col === 'fait' && faits.length) ? '' : '<div class="kb-vide">Dépose une tâche ici</div>'}</div></div>`).join('')}</div>`;
        bar.after(sec);
        let drag = null;
        sec.querySelectorAll('.kb-c[data-kb]').forEach(c => {
          const e = C.events[Number(c.dataset.kb)];
          c.ondragstart = ev => { drag = e; c.classList.add('kb-drag'); try { ev.dataTransfer.setData('text/plain', c.dataset.kb); ev.dataTransfer.effectAllowed = 'move'; } catch (x) { /* */ } };
          c.ondragend = () => c.classList.remove('kb-drag');
          c.onclick = ev => { if (ev.target.closest('select')) return; App.go(e.page, e.table && e.rowId && e.table !== 'revue' ? { table: e.table, id: e.rowId } : null); };
          c.onkeydown = ev => { if (ev.key === 'Enter') c.click(); };
          const sl = c.querySelector('select'); sl.onclick = ev => ev.stopPropagation(); sl.onchange = () => P.kanbanPoser(e, sl.value);
        });
        sec.querySelectorAll('.kb-col').forEach(col => {
          col.ondragover = ev => { ev.preventDefault(); col.classList.add('kb-sur'); };
          col.ondragleave = () => col.classList.remove('kb-sur');
          col.ondrop = ev => { ev.preventDefault(); col.classList.remove('kb-sur'); if (drag && P.kanbanCol(drag, C) !== col.dataset.col) P.kanbanPoser(drag, col.dataset.col); drag = null; };
        });
      } else if (P.urgVue === 'jour') {
        if (eis) eis.style.display = 'none'; lists.forEach(c => { c.style.display = 'none'; }); filtres.forEach(f => f.remove());
        const sec = document.createElement('div'); sec.className = 'section j135';
        const bloc = (titre, sous, l, cls) => `<div class="j135-b ${cls}"><div class="j135-h"><b>${esc(titre)}</b><small>${esc(sous)}</small><span class="kb-n">${l.length}</span></div>
          ${l.length ? `<ul>${l.map(x => { const [t, c] = delai(x.e); const dl = P.doneLabel ? P.doneLabel(x.e) : null; const col = P.kanbanCol(x.e, C); return `<li data-ji="${x.i}"><button class="j135-ok" data-jf="${x.i}" title="${dl ? esc(dl) : 'Marquer fait'}">${UI.lu('check')}</button><span class="j135-q">${esc(x.e.quoi)}</span><span class="kb-s">${esc(x.e.sujet || '')}</span>${t ? `<span class="kb-d kb-${c}">${esc(t)}</span>` : ''}${col !== 'afaire' ? `<span class="j135-col">${esc(COL[col][0])}</span>` : ''}</li>`; }).join('')}</ul>` : '<div class="kb-vide">Rien de plus aujourd’hui.</div>'}</div>`;
        const r = revueDate(C.today);
        sec.innerHTML = `<p class="kb-aide">${UI.lu('info')} Choisies chaque matin dans la matrice : d’abord « Faire maintenant », puis « Planifier » et « Déléguer ». Coche une tâche quand elle est faite : elle se termine dans sa page et la suivante prend sa place.</p>
          <div class="j135-g">${bloc('1 grosse tâche', 'à faire en premier', t135.grosses, 'j-g')}${bloc('3 tâches moyennes', 'dans la journée', t135.moyennes, 'j-m')}${bloc('5 petites tâches', 'entre deux', t135.petites, 'j-p')}</div>
          ${r !== null ? `<p class="j135-rv">${UI.lu('calendar-check')} Revue de la semaine : chaque ${esc(S.param('revue_jour', 'vendredi'))}${S.param('revue_faite', '') ? ', dernière le ' + esc(U.fmtDate(S.param('revue_faite', ''))) : ''}.</p>` : ''}`;
        bar.after(sec);
        sec.querySelectorAll('[data-ji]').forEach(li => li.onclick = ev => { if (ev.target.closest('button')) return; const e = C.events[Number(li.dataset.ji)]; App.go(e.page, e.table && e.rowId && e.table !== 'revue' ? { table: e.table, id: e.rowId } : null); });
        sec.querySelectorAll('[data-jf]').forEach(b => b.onclick = ev => { ev.stopPropagation(); P.kanbanPoser(C.events[Number(b.dataset.jf)], 'fait'); });
      }
      // Bilan de la revue (le jour de la revue, ou si elle est en retard)
      const rv = C.events.find(e => e.revue);
      if (rv) {
        const cols = { afaire: 0, encours: 0, attente: 0 }; C.events.forEach(e => { const c = P.kanbanCol(e, C); if (c in cols) cols[c]++; });
        const viv = new Set(C.events.map(cle)); const lim = C.today - 7;
        const nbFaits = Object.entries(etat).filter(([kk, v]) => v.c === 'fait' && U.dn(v.d) >= lim).length;
        const q1 = C.events.filter(e => P.eisCase && P.eisCase(e, C) === 'q1').length;
        const b = document.createElement('div'); b.className = 'card revue';
        b.innerHTML = `<div class="rv-h">${UI.lu('calendar-check')}<b>Revue de la semaine</b><span>${esc(U.fmtDate(U.iso(rv.date)))}</span></div>
          <div class="rv-k"><span><b>${nbFaits}</b> fait(s) cette semaine</span><span><b>${cols.encours}</b> en cours</span><span><b>${cols.attente}</b> en attente d’un retour</span><span><b>${q1}</b> à faire maintenant</span><span><b>${cols.afaire}</b> à faire</span></div>
          <p class="help">Relance les tâches en attente, replanifie ce qui reste dans la matrice, puis note la revue.</p>
          <p><button class="btn" data-rvk>${UI.lu(ic('columns-3'))} Ouvrir le Kanban</button> <button class="btn primary" data-rvf>${UI.lu('check')} Revue faite</button></p>`;
        bar.before(b);
        b.querySelector('[data-rvk]').onclick = () => { P.urgVue = 'kanban'; App.render(); };
        b.querySelector('[data-rvf]').onclick = () => P.revueFaite();
      }
    } catch (e) { console.warn('kanban', e); }
    return out;
  };
  const go0 = App.go;
  App.go = function (page) { if (page && page !== 'urgences' && page !== App.page) P.urgVue = 'matrice'; return go0.apply(this, arguments); };
})(window);
