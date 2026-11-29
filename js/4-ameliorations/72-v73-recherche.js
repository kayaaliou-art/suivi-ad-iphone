// Barre de recherche refaite (13/11 05h57 : « tout sur barre de recherche »).
// Une seule barre trouve tout et fait tout :
//  - Actions : nouveau projet, faire le point du jeudi, créer, imprimer, synthèses, sauvegarder, apparence, zoom, verrouiller…
//  - Pages et onglets : chaque page du menu et chaque onglet déjà ouvert une fois.
//  - Réglages : les réglages de Paramètres (le logiciel ouvre le bon groupe et montre le réglage).
//  - Données : toutes les lignes de toutes les tables (même index qu’avant), rangées par type, avec des boutons
//    rapides sur les projets (Mettre à jour, Dossier).
// Un clic dans la barre vide (ou Ctrl + K) propose les actions courantes et les dernières pages ouvertes.
// Flèches haut et bas pour choisir, Entrée pour ouvrir, Échap pour fermer. Entrée sans choix : page de tous les résultats.
// Paramètres > Réglages reçoit aussi une case « Chercher un réglage » (les réglages sont nombreux).
// Réglages : recherche_palette (oui / non : non remet l’ancienne liste), recherche_max (lignes par type, 6).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc, lu = n => UI.lu(n) || '';
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Apparence et navigation' }); };
  par('recherche_palette', 'Barre de recherche : actions, pages, réglages et données rangés par type (oui / non)', 'oui');
  par('recherche_max', 'Barre de recherche : nombre de lignes montrées par type', '6');
  const actif = () => { try { return !/^n/i.test(String(S.param('recherche_palette', 'oui') || 'oui')); } catch (e) { return true; } };
  const maxi = () => { const v = U.n0(S.param('recherche_max', '6')); return v > 0 ? Math.min(30, v) : 6; };
  const clic = id => { const b = document.getElementById(id); if (b) b.click(); };

  // ---------- Actions ----------
  const ACTIONS = () => [
    ['Nouveau projet', 'plus', 'creer ajouter projet etude station', () => (P.bcNouveauProjet || P.nouveauProjet)(), P.bcNouveauProjet || P.nouveauProjet],
    ['Faire le point des projets', 'play', 'point jeudi avancement mettre a jour projets', () => { App.go('projets'); setTimeout(() => P.epPoint(), 200); }, P.epPoint],
    ['Créer : projet, opération, contrat, pense-bête…', 'circle-plus', 'creer nouveau ajouter saisir', () => clic('creerbtn'), document.getElementById('creerbtn')],
    ['Synthèse des projets (A4)', 'chart-line', 'imprimer rapport synthese avancement projets direction dg tableau point', () => { App.go('projets'); setTimeout(() => P.rapportJeudi(), 200); }, P.rapportJeudi],
    ['Synthèse des versements (A4)', 'landmark', 'imprimer synthese versements banque mobile orange momo bicec ecobank', () => { App.go('versements'); setTimeout(() => P.imprimerSyntheseVersements(), 200); }, P.imprimerSyntheseVersements],
    ['Synthèse du Compte PDG (A4)', 'wallet', 'imprimer synthese compte pdg missions', () => { App.go('pdg'); setTimeout(() => P.imprimerSynthesePdg(), 200); }, P.imprimerSynthesePdg],
    ['Ma journée : ce qui est à faire aujourd’hui', 'list-checks', 'ma journee aujourd hui a faire taches', () => App.go('accueil'), P.maJournee],
    ['Ajouter une priorité absolue', 'flag', 'priorite absolue ajouter urgent', () => App.go('priorite'), P.priorite],
    ['Tâches récurrentes', 'repeat', 'taches recurrentes chaque mois semaine', () => App.go('taches'), P.taches],
    ['Rapport du mois', 'chart-column', 'imprimer rapport mensuel bilan', () => App.go('rapport'), P.rapport],
    ['Voir les urgences', 'triangle-alert', 'urgences retard echeances a faire aujourd hui', () => App.go('urgences'), P.urgences],
    ['Imprimer la page affichée', 'printer', 'imprimer page apercu', () => App.printPage(), App.printPage],
    ['Annuler la dernière action', 'rotate-ccw', 'annuler defaire retour ctrl z', () => UI.undo(), UI.undo],
    ['Changer l’apparence : couleurs, menu, tableaux', 'palette', 'theme couleurs apparence design sombre clair compact', () => clic('apparbtn'), document.getElementById('apparbtn')],
    ['Atelier du design : couleurs, cadres, animations, mode sombre', 'palette', 'atelier design couleurs accent survol cadre animations sombre nuit arrondi ombres police verre', () => P.atelierDesign(), P.atelierDesign],
    ['Aide de cette page : à quoi elle sert, ses boutons', 'circle-help', 'aide page comment faire debutant expliquer f1 que faire', () => P.aidePage(), P.aidePage],
    ['Visite guidée du logiciel', 'graduation-cap', 'visite guidee decouvrir tutoriel debutant premiers pas apprendre', () => P.visite(), P.visite],
    ['Délais et échéances : tous les délais du logiciel', 'calendar-clock', 'delais echeances delai rappel jours date limite urgence modifier', () => { P.paramTab = 'delais'; App.go('parametres'); if (App.page === 'parametres') App.render(); }, P.delaisHtml],
    ['Constantes : tarifs, taux, quantités, signataires', 'sliders-horizontal', 'constantes tarif taux tva montant carnet coupons signataire reference valeur fixe', () => App.go('constantes'), P.constantes],
    ['Date limite des besoins annuels', 'shopping-cart', 'besoins annuels date limite envoi etat achats directions', () => { App.go('achats'); setTimeout(() => P.besoinsChoisirDate(), 250); }, P.besoinsChoisirDate],
    ['Commander les encres (bon de commande)', 'shopping-cart', 'commander encre cartouche toner bon de commande bc fournisseur imprimante', () => { App.go('encres'); setTimeout(() => P.encresCommander(), 250); }, P.encresCommander],
    ['Rapport par imprimante (A4)', 'printer', 'imprimer rapport imprimante imprimantes encre cartouche etat panne veille', () => { App.go('encres'); setTimeout(() => P.encresRapportImp(), 250); }, P.encresRapportImp],
    ['Mettre une imprimante en veille', 'printer', 'veille imprimante pause arreter commande encre panne hors service', () => { P.encTab = 'imprimantes'; App.go('encres'); }, P.encVeille],
    ['Rapport du mois : choisir les points affichés', 'list-checks', 'rapport mois points affiches elements choisir masquer retard', () => { App.go('rapport'); setTimeout(() => P.rapElements(), 300); }, P.rapElements],
    ['Régler le zoom', 'zoom-in', 'zoom taille agrandir reduire', () => App.zoomDialog(), App.zoomDialog],
    ['Raccourcis clavier', 'keyboard', 'raccourcis clavier aide touches', () => clic('kbbtn'), document.getElementById('kbbtn')],
    ['Sauvegardes et données', 'database', 'sauvegarde sauvegarder copie export import base', () => App.go('donnees'), P.donnees],
    ['Paramètres', 'settings', 'parametres reglages listes configuration', () => App.go('parametres'), P.parametres],
    ['Verrouiller le logiciel', 'lock', 'verrouiller fermer session mot de passe', () => App.lock && App.lock(), App.lock && App.session && App.session.secured]
  ].filter(a => a[4]).map(a => ({ type: 'Actions', label: a[0], icone: a[1], txt: U.norm(a[0] + ' ' + a[2]), run: a[3] }));

  // ---------- Pages et onglets ----------
  const pages = () => {
    const out = [];
    document.querySelectorAll('#nav a[href^="#/"]').forEach(a => {
      const id = a.getAttribute('href').slice(2);
      const nom = ((a.querySelector('span') || a).textContent || '').trim();
      if (id && nom && !out.some(x => x.page === id)) out.push({ type: 'Pages', label: nom, detail: 'Ouvrir la page', icone: 'arrow-right', page: id, txt: U.norm(nom + ' ' + id), run: () => App.go(id) });
    });
    try {
      const k = JSON.parse(S.param('onglets_connus', '{}') || '{}');
      for (const [cle, orig] of Object.entries(k)) {
        const [pg, tab] = cle.split('|'); if (!pg || !tab || !P[pg] || /^[pg]:/.test(tab) && false) continue;
        const nom = S.param('nom_onglet_' + cle, '') || orig; if (U.isBlank(nom)) continue;
        out.push({ type: 'Pages', label: App.title(pg) + ' › ' + nom, detail: 'Ouvrir l’onglet', icone: 'arrow-right', page: pg, txt: U.norm(nom + ' ' + App.title(pg)), run: () => ouvrirOnglet(pg, nom, orig) });
      }
    } catch (e) { /* onglets inconnus */ }
    return out;
  };
  const sansCompte = t => String(t || '').replace(/\s*\(\d+[^)]*\)\s*$/, '').replace(/\s+\d+$/, '').replace(/×$/, '').trim();
  const ouvrirOnglet = (pg, nom, orig) => {
    App.go(pg);
    setTimeout(() => {
      const b = [...document.querySelectorAll('#main .tabs .tab, #main .tabs button')].find(x => { const t = U.norm(sansCompte(x.textContent)); return t && (t === U.norm(nom) || t === U.norm(orig)); });
      if (b) b.click();
    }, 150);
  };

  // ---------- Réglages ----------
  const groupeDe = p => p.groupe || (L.PARAM_GROUPE && L.PARAM_GROUPE[p.cle]) || 'Général';
  P.ouvrirReglage = function (cle) {
    const p = (L.PARAMS || []).find(x => x.cle === cle); if (!p) return;
    P.paramTab = 'reglages'; UI.gridState.set('param-grp', groupeDe(p)); P.reglageCible = cle;
    App.go('parametres');
  };
  const reglages = () => (L.PARAMS || []).filter(p => p.libelle).map(p => ({ type: 'Réglages', label: p.libelle, detail: 'Paramètres › ' + groupeDe(p), icone: 'sliders-horizontal', txt: U.norm(p.libelle + ' ' + (p.aide || '') + ' ' + p.cle + ' ' + groupeDe(p)), run: () => P.ouvrirReglage(p.cle) }));

  // ---------- Recherche ----------
  const ICONES = [[/^projet|point archiv/i, 'folder-kanban'], [/bon|bc|devis|prestation/i, 'file-check'], [/factur/i, 'receipt'], [/véhicule|parc auto|entretien|carburant|coupon/i, 'car'], [/pdg|mission|période/i, 'wallet'], [/versement|engagement/i, 'landmark'], [/tâche|priorité|dossier/i, 'list-checks'], [/contrat/i, 'signature'], [/stock|article|besoin|réception|inventaire|matériel/i, 'package'], [/contact|annuaire|flotte|personnel/i, 'contact'], [/prestataire|fournisseur/i, 'truck'], [/courrier|note de service/i, 'mail'], [/imprimante|cartouche|encre|informatique/i, 'printer'], [/équipement|intervention|extincteur|maintenance/i, 'wrench'], [/pièce jointe|document/i, 'paperclip'], [/formation/i, 'graduation-cap']];
  const icDe = t => { for (const [re, n] of ICONES) if (re.test(t) && G.LUCIDE[n]) return n; return 'file-text'; };
  const typeDe = it => { const d = String(it.detail || '').split(' · ')[0].trim(); return d || (it.page && App.title ? App.title(it.page) : 'Données'); };
  const rang = (lab, n, mots) => (lab.startsWith(n) ? 0 : lab.split(/[\s·\-(›]+/).some(w => w.startsWith(mots[0])) ? 1 : lab.includes(n) ? 2 : 3);
  const chercher = q => {
    const n = U.norm(q); if (!n) return [];
    const mots = n.split(/\s+/).filter(Boolean);
    const ok = it => mots.every(w => it.txt.includes(w));
    const tri = l => l.map(it => Object.assign({ rang: rang(U.norm(it.label), n, mots) }, it)).sort((a, b) => a.rang - b.rang || a.label.localeCompare(b.label, 'fr'));
    const groupes = [];
    const a = tri(ACTIONS().filter(ok)); if (a.length) groupes.push(['Actions', a]);
    const p = tri(pages().filter(ok)); if (p.length) groupes.push(['Pages et onglets', p]);
    let donnees = [];
    try { donnees = App.search(q).filter(r => r.table || r.page === 'recherche'); } catch (e) { /* index indisponible */ }
    const parType = new Map();
    for (const r of donnees) { const t = typeDe(r); if (!parType.has(t)) parType.set(t, []); parType.get(t).push(Object.assign({ type: t, icone: icDe(t), run: () => App.go(r.page, r.table ? { table: r.table, id: r.id } : null) }, r)); }
    // à rang égal : d’abord ce qui vient de la page ouverte, puis les projets et les bons de commande
    const poids = l => (l.some(r => r.page === App.page) ? 0 : 1) + (l.some(r => r.table === 'projets' || r.table === 'bons_commande') ? 0 : 0.5);
    [...parType.entries()].sort((x, y) => Math.min(...x[1].map(r => r.rank)) - Math.min(...y[1].map(r => r.rank)) || poids(x[1]) - poids(y[1]) || y[1].length - x[1].length).forEach(([t, l]) => groupes.push([t, l]));
    const r = tri(reglages().filter(ok)); if (r.length) groupes.push(['Réglages', r]);
    return groupes;
  };
  const RECENT = 'tdb_pages_recentes';
  const recents = () => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch (e) { return []; } };
  const noter = pg => { try { if (!pg || pg === 'recherche') return; const l = recents().filter(x => x !== pg); l.unshift(pg); localStorage.setItem(RECENT, JSON.stringify(l.slice(0, 6))); } catch (e) { /* mémoire locale indisponible */ } };
  const accueilPalette = () => {
    const pg = pages().filter(x => x.detail === 'Ouvrir la page');
    const rec = recents().map(id => pg.find(x => x.page === id)).filter(Boolean).filter(x => x.page !== App.page).slice(0, 5);
    const g = [];
    if (rec.length) g.push(['Pages récentes', rec.map(x => Object.assign({}, x, { icone: 'history' }))]);
    g.push(['Actions courantes', ACTIONS().slice(0, 7)]);
    return g;
  };

  // ---------- Affichage ----------
  const surligner = (label, q) => {
    const mots = U.norm(q).split(/\s+/).filter(Boolean); const nl = U.norm(label);
    if (nl.length !== String(label).length) return esc(label); // caractères composés : pas de surlignage décalé
    const marques = [];
    for (const w of mots) { const i = nl.indexOf(w); if (i >= 0) marques.push([i, i + w.length]); }
    if (!marques.length) return esc(label);
    marques.sort((a, b) => a[0] - b[0]);
    let out = '', pos = 0;
    for (const [a, b] of marques) { if (a < pos) continue; out += esc(label.slice(pos, a)) + '<mark>' + esc(label.slice(a, b)) + '</mark>'; pos = b; }
    return out + esc(label.slice(pos));
  };
  function installer() {
    const vieux = document.getElementById('q'), vieuxBox = document.getElementById('qres');
    if (!vieux || !vieuxBox || vieux.dataset.palette) return;
    // On repart d’une case neuve : les anciens écouteurs (liste simple) ne s’appliquent plus
    const inp = vieux.cloneNode(true); inp.dataset.palette = '1'; inp.dataset.rech = '1'; inp.value = '';
    inp.placeholder = 'Rechercher ou lancer une action : projet, page, réglage, N° de BC…  (Ctrl + K)';
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', 'qres'); inp.setAttribute('aria-autocomplete', 'list');
    vieux.replaceWith(inp);
    const box = vieuxBox.cloneNode(false); box.hidden = true; box.classList.add('pal'); box.setAttribute('role', 'listbox');
    vieuxBox.replaceWith(box);
    let plat = [], sel = -1, ouvertsTous = new Set(), dernier = '';
    const fermer = () => { box.hidden = true; sel = -1; inp.setAttribute('aria-expanded', 'false'); };
    const ouvrirTout = q => { P.rechercheQ = q; fermer(); inp.blur(); App.go('recherche'); };
    const dessiner = () => {
      const q = inp.value.trim();
      if (q !== dernier) { ouvertsTous = new Set(); dernier = q; }
      const groupes = q ? chercher(q) : accueilPalette();
      plat = [];
      const M = maxi();
      let html = '';
      if (q) { plat.push({ tout: true, run: () => ouvrirTout(q) }); html += `<div class="pal-r pal-tout ${sel === 0 ? 'on' : ''}" data-i="0" role="option">${lu('search')}<div><b>Voir tous les résultats pour « ${esc(q)} »</b><small>toutes les lignes de toutes les pages</small></div><kbd>Entrée</kbd></div>`; }
      for (const [titre, l] of groupes) {
        const tous = ouvertsTous.has(titre), vus = tous ? l.slice(0, 60) : l.slice(0, titre === 'Actions courantes' ? 7 : M);
        html += `<div class="pal-g"><span>${esc(titre)}</span><i>${l.length}</i></div>`;
        for (const it of vus) {
          const i = plat.length; plat.push(it);
          const projet = it.table === 'projets' && it.id;
          html += `<div class="pal-r ${i === sel ? 'on' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}">${lu(it.icone || 'file-text')}<div><b>${q ? surligner(it.label, q) : esc(it.label)}</b>${it.detail ? `<small>${esc(it.detail)}</small>` : ''}</div>${projet ? `<span class="pal-x"><button type="button" data-pm="${it.id}" title="Fiche du projet : étapes, point, prochaine action">Fiche</button><button type="button" data-pd="${it.id}" title="Dossier du projet">Dossier</button></span>` : ''}</div>`;
        }
        if (l.length > vus.length) { const i = plat.length; plat.push({ plus: titre }); html += `<div class="pal-r pal-plus ${i === sel ? 'on' : ''}" data-i="${i}" role="option">${lu('chevron-down')}<div><b>Voir les ${l.length} résultats « ${esc(titre)} »</b></div></div>`; }
      }
      if (q && !groupes.length) html += `<div class="pal-vide">${lu('search-x')}<b>Rien trouvé pour « ${esc(q)} »</b><span>Essaie un autre mot, un numéro ou une date.</span></div>`;
      html += `<div class="pal-f"><span><kbd>↑</kbd><kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>Échap</kbd> fermer</span></div>`;
      box.innerHTML = html; box.hidden = false; inp.setAttribute('aria-expanded', 'true');
      box.querySelectorAll('.pal-r').forEach(d => { d.onmousedown = e => { if (e.target.closest('.pal-x')) return; e.preventDefault(); choisir(Number(d.dataset.i)); }; });
      box.querySelectorAll('[data-pm]').forEach(b => { b.onmousedown = e => { e.preventDefault(); e.stopPropagation(); const id = Number(b.dataset.pm); fermer(); inp.blur(); App.go('projets'); setTimeout(() => P.ficheProjet(id), 180); }; });
      box.querySelectorAll('[data-pd]').forEach(b => { b.onmousedown = e => { e.preventDefault(); e.stopPropagation(); const id = Number(b.dataset.pd); fermer(); inp.blur(); App.go('projets'); setTimeout(() => (P.dossierProjet || P.ficheProjet)(id), 180); }; });
      const on = box.querySelector('.pal-r.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const choisir = i => {
      const it = plat[i]; if (!it) return;
      if (it.plus) { ouvertsTous.add(it.plus); dessiner(); return; }
      fermer(); inp.blur();
      try { it.run(); } catch (e) { UI.toast('Action impossible : ' + (e.message || e), 'err'); }
    };
    inp.addEventListener('input', () => { sel = -1; dessiner(); });
    inp.addEventListener('focus', () => dessiner());
    inp.addEventListener('blur', () => setTimeout(fermer, 160));
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (box.hidden) dessiner(); sel = Math.min(plat.length - 1, sel + 1); dessiner(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(-1, sel - 1); dessiner(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (sel >= 0) choisir(sel); else if (inp.value.trim()) ouvrirTout(inp.value.trim()); }
      else if (e.key === 'Escape') { e.preventDefault(); inp.value = ''; fermer(); inp.blur(); }
    });
    const eff = document.getElementById('qclear');
    if (eff) eff.onclick = () => { inp.value = ''; inp.focus(); dessiner(); };
  }

  // ---------- Paramètres : chercher un réglage, et montrer le réglage ouvert depuis la barre ----------
  const reglagesPage = () => {
    const el = document.querySelector('#main .page'); if (!el) return;
    const grp = el.querySelector('.tabs.pgrp'); if (!grp) return;
    if (!el.querySelector('.rg-cherche')) {
      const d = document.createElement('div'); d.className = 'rg-cherche';
      d.innerHTML = `<label>${lu('search')}<input type="search" placeholder="Chercher un réglage parmi les ${(L.PARAMS || []).length}…" aria-label="Chercher un réglage"></label><div class="rg-res" hidden></div>`;
      grp.before(d);
      const inp = d.querySelector('input'), res = d.querySelector('.rg-res');
      inp.oninput = () => {
        const mots = U.norm(inp.value).split(/\s+/).filter(Boolean);
        if (!mots.length) { res.hidden = true; res.innerHTML = ''; return; }
        const l = reglages().filter(r => mots.every(w => r.txt.includes(w))).slice(0, 12);
        res.hidden = false;
        res.innerHTML = l.length ? l.map((r, i) => `<button type="button" data-i="${i}"><b>${surligner(r.label, inp.value)}</b><small>${esc(r.detail.replace('Paramètres › ', ''))}</small></button>`).join('') : '<p>Aucun réglage ne contient ces mots.</p>';
        res.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => l[Number(b.dataset.i)].run(); });
      };
    }
    if (P.reglageCible) {
      const f = el.querySelector(`.fld[data-f="${P.reglageCible}"]`);
      if (f) { P.reglageCible = null; f.classList.add('rg-cible'); setTimeout(() => { f.scrollIntoView({ block: 'center' }); const i = f.querySelector('input, select, textarea'); if (i) i.focus({ preventScroll: true }); }, 60); setTimeout(() => f.classList.remove('rg-cible'), 4000); }
    }
  };

  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (actif()) installer();
      noter(App.page);
      if (App.page === 'parametres') reglagesPage();
    } catch (e) { console.warn('recherche', e); }
    return out;
  };
  // Ctrl + K ouvre la barre, même depuis une case de saisie
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { const i = document.getElementById('q'); if (i && i.dataset.palette) { e.preventDefault(); i.focus(); i.select(); } } }, true);
})(window);
