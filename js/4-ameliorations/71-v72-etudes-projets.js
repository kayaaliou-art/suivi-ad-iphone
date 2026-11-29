// Études et projets réorganisés (13/11 05h57 : « bien organiser, simplifier, proposer les boutons, tout lier »).
// La vue d’ensemble est redessinée d’un seul bloc, sans rien retirer :
//  1. « À traiter » en trois colonnes : projets bloqués, prochaines actions datées, BC et facturation.
//     Une ligne par projet, la plus importante d’abord. Le rappel général « point à mettre à jour » devient un seul
//     bandeau avec le bouton « Faire le point du jeudi » (les projets à mettre à jour s’ouvrent l’un après l’autre).
//  2. Les projets en cartes ou en liste (bouton de vue), rangés par groupes : bloqués, à traiter, à jour, études obtenues.
//     Chaque carte montre l’avancement de chaque étude, la prochaine action et sa date, l’état des BC,
//     une seule alerte (la plus grave) et trois boutons : Fiche, Dossier, Liens.
//  3. En-tête : Nouveau projet, Faire le point, Archiver le point, menu Imprimer (4 rapports), menu Plus.
//  4. « Où en sont les études », « Ce qui a bougé » et les indicateurs restent en dessous, repliables.
// Les fenêtres existantes (fiche du projet, dossier, liens, rapports) sont réutilisées telles quelles.
// Réglages (Paramètres > Suivi des projets) : ep_vue (cartes / liste), ep_actions_jours (horizon des actions, 7 j),
// ep_lignes (lignes par colonne « À traiter », 6), ep_nouvelle_vue (oui / non : non remet l’ancienne vue d’ensemble).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const GRP = 'Suivi des projets';
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: GRP }); };
  par('ep_nouvelle_vue', 'Études et projets : nouvelle vue d’ensemble (oui / non)', 'oui');
  par('ep_vue', 'Études et projets : présentation des projets (cartes / liste)', 'cartes');
  par('ep_actions_jours', 'Études et projets : « À traiter » montre les actions prévues dans les N jours', '7');
  par('ep_a_traiter', 'Études et projets : bloc « À traiter » au-dessus des cartes (bandeau et trois colonnes) (oui / non)', 'non');
  par('ep_lignes', 'Études et projets : nombre de lignes par colonne de « À traiter »', '6');
  const oui = c => !/^n/i.test(String(S.param(c, 'oui') || 'oui'));
  const nb = (c, d) => { const v = U.n0(S.param(c, String(d))); return v > 0 ? v : d; };
  const lu = n => UI.lu(n) || '';
  const pct = v => (v === null || v === undefined || isNaN(v) ? '—' : Math.round(v * 100) + ' %');
  const ETUDES = [
    { k: 'pb', nom: 'Permis de bâtir', court: 'Permis', etape: 'etape_commune', p: 'pCommune' },
    { k: 'ai', nom: 'Autorisation d’implantation', court: 'Autorisation', etape: 'etape_minee', p: 'pMinee' },
    { k: 'eies', nom: 'EIES', court: 'EIES', etape: 'etape_eies', p: 'pEies' },
    { k: 'eval', nom: 'Évaluation de site', court: 'Évaluation', etape: 'etape_eval', p: 'pEval' }
  ];
  const GENERAL = /^(Point à mettre à jour|Prochaine action sans date)$/i;
  const sansNumero = e => String(e || '').replace(/^\s*\d+\s*[.)\-]\s*/, '');
  const st = P.epEtat = P.epEtat || { q: '', f: 'tous', plie: {} };

  // ---------- Données d’un projet, prêtes à afficher ----------
  const lire = (o, T) => {
    const r = o.row;
    let etat = { ton: 'green', raisons: [], score: 0 }, s = null, bc = { L: [], sansBc: false, aFacturer: false };
    try { etat = P.etatProjet ? P.etatProjet(o) : etat; } catch (e) { /* météo indisponible */ }
    try { s = P.suiviProjet ? P.suiviProjet(o, T) : null; } catch (e) { /* suivi indisponible */ }
    try { bc = P.projetBC ? P.projetBC(r) : bc; } catch (e) { /* BC indisponibles */ }
    const da = U.dn(r.date_action);
    const action = U.isBlank(r.prochaine_action) ? '' : String(r.prochaine_action).trim();
    const etudes = ETUDES.filter(e => !U.isBlank(r[e.etape])).map(e => ({ e, p: o[e.p], etape: r[e.etape] }));
    // Les deux rappels généraux (point du jeudi, action sans date) ont leur bandeau : ils ne classent pas un projet « à traiter »
    const vraies = (etat.raisons || []).filter(z => !GENERAL.test(z));
    const reste = !!(o.bcManquants || o.aFacturer);
    const groupe = o.veille ? 'veille' : o.fini ? 'fini' : o.situation === 'BLOQUÉ' ? 'bloque' : (o.obtenu && !reste && !vraies.length) ? 'obtenu' : vraies.length ? 'traiter' : !etudes.length ? 'demarrer' : 'ajour';
    return { o, r, etat, s, bc, da, action, etudes, groupe, vraies, retard: da !== null && da < T ? T - da : 0 };
  };
  P.epProjets = function (C) {
    C = C || App.C;
    return C.projets.filter(o => o.row && !U.isBlank(o.row.nom)).map(o => lire(o, C.today));
  };
  const FILTRES = [
    ['tous', 'Tous', () => true],
    ['bloque', 'Bloqués', x => x.groupe === 'bloque'],
    ['action', 'Action en retard', x => x.retard > 0],
    ['sansaction', 'Sans action datée', x => !!(x.s && x.s.sansAction)],
    ['sansbc', 'BC à demander', x => !x.o.fini && (x.bc.sansBc || !!x.o.bcManquants)],
    ['facturer', 'À facturer', x => !x.o.fini && !!x.o.aFacturer],
    ['maj', 'Point à mettre à jour', x => x.o.maj === 'À METTRE À JOUR']
  ];
  const GROUPES = [
    ['bloque', 'Bloqués', 'red'], ['traiter', 'À traiter', 'orange'], ['ajour', 'En cours, rien à signaler', 'green'],
    ['demarrer', 'À démarrer (aucune étude renseignée)', 'grey'],
    ['obtenu', 'Études obtenues', 'blue'], ['fini', 'Terminés et arrêtés', 'grey'], ['veille', 'En veille', 'grey']
  ];

  // ---------- Petits morceaux d’affichage ----------
  const dateChip = (x, T) => {
    if (x.da === null) return '';
    const j = x.da - T;
    const ton = j < 0 ? 'red' : j <= 2 ? 'orange' : 'grey';
    const txt = j < 0 ? 'retard ' + (-j) + ' j' : j === 0 ? 'aujourd’hui' : j === 1 ? 'demain' : U.fmtDate(U.iso(x.da));
    return `<span class="ep-date ${ton}" title="Prochaine action le ${esc(U.fmtDate(U.iso(x.da)))}">${esc(txt)}</span>`;
  };
  const bcPuces = x => (x.bc.L || []).map(b => {
    const etat = b.fact ? 'fact' : b.recu ? 'recu' : 'manque';
    const e = ETUDES.find(z => z.k === b.k);
    const t = (e ? e.nom : b.nom) + ' : ' + (b.fact ? 'BC reçu et facturé' : b.recu ? 'BC reçu' + (b.num ? ' N° ' + b.num : '') + ', à facturer quand l’étude est obtenue' : 'pas de BC');
    return `<span class="ep-bc ${etat}" title="${esc(t)}">${esc(e ? e.court : b.nom)}</span>`;
  }).join('');
  const alerte = x => {
    const r = x.vraies || [];
    if (!r.length) return '';
    return `<div class="ep-al ${x.etat.ton === 'red' ? 'red' : 'orange'}" title="${esc(r.join('\n'))}">${lu('triangle-alert')}<span>${esc(r[0])}</span>${r.length > 1 ? `<b>+${r.length - 1}</b>` : ''}</div>`;
  };
  const etudesHtml = x => x.etudes.length ? x.etudes.map(z => {
    const v = Math.round((z.p || 0) * 100);
    return `<div class="ep-et" title="${esc(z.e.nom + ' : ' + z.etape)}"><span class="ep-et-n">${esc(z.e.court)}</span><span class="ep-et-b"><i class="${v >= 100 ? 'ok' : ''}" style="width:${v}%"></i></span><span class="ep-et-e">${esc(sansNumero(z.etape))}</span><b>${pct(z.p)}</b></div>`;
  }).join('') : '<div class="ep-vide">Aucune étude renseignée</div>';
  const boutons = x => `<div class="ep-btns">
      <button type="button" class="ep-b main" data-maj="${x.o.id}" title="Ouvrir la fiche du projet : étapes, point, prochaine action et BC">${lu('pencil')} Fiche</button>
      <button type="button" class="ep-b" data-dos="${x.o.id}" title="Délais, pièces, journal, facture, interlocuteurs">${lu('folder-open')} Dossier</button>
      <button type="button" class="ep-b ic" data-liens="${x.o.id}" title="Devis, bons de commande et documents reliés">${lu('link') || lu('external-link')}</button>
    </div>`;
  const carte = (x, T) => {
    const o = x.o, ton = x.groupe === 'bloque' ? 'red' : x.groupe === 'traiter' ? (x.etat.ton === 'red' ? 'red' : 'orange') : x.groupe === 'ajour' ? 'green' : x.groupe === 'obtenu' ? 'blue' : 'grey';
    const g = Math.round((o.global || 0) * 100);
    return `<article class="ep-card ton-${ton}" data-id="${o.id}" tabindex="0" aria-label="${esc(x.r.nom)}">
      <header><span class="ep-dot"></span><b class="ep-nom">${esc(x.r.nom)}</b><span class="ep-st">${esc(o.situation || '')}</span></header>
      <div class="ep-g"><span class="ep-g-b"><i style="width:${g}%"></i></span><b>${pct(o.global)}</b></div>
      <div class="ep-ets">${etudesHtml(x)}</div>
      ${x.groupe === 'bloque' ? `<div class="ep-bloc">${lu('octagon-x')}<span>${esc(x.r.point_bloquant)}</span></div>` : ''}
      ${x.action ? `<div class="ep-next">${lu('arrow-right')}<span>${esc(x.action)}</span>${dateChip(x, T)}</div>` : (o.fini || o.obtenu ? '' : `<button type="button" class="ep-next vide" data-act="${o.id}">${lu('plus')}<span>Définir la prochaine action</span></button>`)}
      ${x.groupe === 'bloque' ? '' : alerte(x)}
      <footer><div class="ep-bcs">${bcPuces(x) || '<span class="ep-bc aucun">Pas de BC suivi</span>'}</div>${boutons(x)}</footer>
    </article>`;
  };
  const ligne = (x, T) => {
    const o = x.o, ton = x.groupe === 'bloque' || x.etat.ton === 'red' ? 'red' : x.groupe === 'traiter' ? 'orange' : x.groupe === 'ajour' ? 'green' : x.groupe === 'obtenu' ? 'blue' : 'grey';
    const g = Math.round((o.global || 0) * 100);
    const cell = e => { const z = x.etudes.find(q => q.e.k === e.k); return `<td class="ep-l-p" title="${z ? esc(z.e.nom + ' : ' + z.etape) : ''}">${z ? pct(z.p) : '<span class="ep-na">·</span>'}</td>`; };
    return `<tr class="ton-${ton}" data-id="${o.id}" tabindex="0">
      <td class="ep-l-n"><span class="ep-dot"></span><b>${esc(x.r.nom)}</b><small>${esc(o.situation || '')}</small></td>
      <td class="ep-l-g"><span class="ep-g-b"><i style="width:${g}%"></i></span><b>${pct(o.global)}</b></td>
      ${ETUDES.map(cell).join('')}
      <td class="ep-l-a">${x.groupe === 'bloque' ? `<span class="ep-l-bl">${esc(x.r.point_bloquant)}</span>` : (x.action ? esc(x.action) : '<span class="ep-na">—</span>')} ${dateChip(x, T)}</td>
      <td class="ep-l-bc"><div class="ep-bcs">${bcPuces(x)}</div></td>
      <td class="ep-l-x">${boutons(x)}</td>
    </tr>`;
  };

  // ---------- « À traiter » ----------
  const colonne = (titre, icone, ton, lignes, vide, max, filtre) => `<section class="ep-col ton-${ton}">
      <h3>${lu(icone)}<span>${esc(titre)}</span><b>${lignes.length}</b></h3>
      ${lignes.length ? `<ul>${lignes.slice(0, max).map(l => `<li><button type="button" data-${l.ouvre || 'maj'}="${l.id}"><b>${esc(l.nom)}</b><span>${esc(l.txt)}</span>${l.chip || ''}</button></li>`).join('')}</ul>${lignes.length > max ? `<button type="button" class="ep-plus" data-f="${filtre}">Voir les ${lignes.length} projets</button>` : ''}` : `<p class="ep-rien">${lu('circle-check')} ${esc(vide)}</p>`}
    </section>`;
  const aTraiter = (X, T) => {
    const H = nb('ep_actions_jours', 7), max = nb('ep_lignes', 6);
    const actifs = X.filter(x => !x.o.fini);
    const bloques = actifs.filter(x => x.groupe === 'bloque').map(x => ({ id: x.o.id, nom: x.r.nom, txt: x.r.point_bloquant, ouvre: 'maj' }));
    const actions = actifs.filter(x => x.da !== null && x.action && x.da - T <= H).sort((a, b) => a.da - b.da).map(x => ({ id: x.o.id, nom: x.r.nom, txt: x.action, chip: dateChip(x, T), ouvre: 'maj' }));
    const argent = [];
    for (const x of actifs) {
      const t = [];
      if (x.o.bcManquants) t.push('BC à demander : ' + x.o.bcManquants);
      if (x.o.aFacturer) t.push('à facturer : ' + x.o.aFacturer);
      if (x.s && x.s.relPaie) t.push('paiement attendu depuis ' + x.s.relPaie + ' j');
      const dv = (x.etat.raisons || []).find(z => /devis à relancer/i.test(z)); if (dv) t.push(dv);
      if (t.length) argent.push({ id: x.o.id, nom: x.r.nom, txt: t.join(' · '), ouvre: 'dos', poids: (x.o.aFacturer ? 2 : 0) + (x.s && x.s.relPaie ? 3 : 0) + (x.o.bcManquants ? 1 : 0) });
    }
    argent.sort((a, b) => b.poids - a.poids);
    const sansAction = actifs.filter(x => x.s && x.s.sansAction).length;
    const aMaj = actifs.filter(x => x.o.maj === 'À METTRE À JOUR');
    const C = App.C;
    const bandeau = aMaj.length ? `<div class="ep-jeudi">${lu('calendar-check') || lu('calendar-days')}<div><b>${aMaj.length} projet${aMaj.length > 1 ? 's' : ''} à mettre à jour</b><span>avant le point du jeudi ${esc(U.fmtDate(U.iso(C.prochainPoint)))}${sansAction ? ' · ' + sansAction + ' sans prochaine action datée' : ''}</span></div><span class="grow"></span><button type="button" class="btn primary" data-point>${lu('play') || lu('arrow-right')} Faire le point (${aMaj.length})</button></div>`
      : `<div class="ep-jeudi ok">${lu('circle-check')}<div><b>Tous les projets sont à jour</b><span>prochain point le jeudi ${esc(U.fmtDate(U.iso(C.prochainPoint)))}${sansAction ? ' · ' + sansAction + ' sans prochaine action datée' : ''}</span></div><span class="grow"></span>${sansAction ? '<button type="button" class="btn" data-f="sansaction">Voir ces projets</button>' : ''}</div>`;
    return `<div class="ep-focus">${bandeau}<div class="ep-cols">
      ${colonne('Bloqués', 'octagon-x', 'red', bloques, 'Aucun projet bloqué', max, 'bloque')}
      ${colonne('Actions des ' + H + ' prochains jours', 'list-checks', 'blue', actions, 'Aucune action datée dans les ' + H + ' jours', max, 'action')}
      ${colonne('BC et facturation', 'receipt', 'orange', argent, 'Rien à demander ni à facturer', max, 'facturer')}
    </div></div>`;
  };

  // ---------- Actions ----------
  const vue = () => (/^l/i.test(String(S.param('ep_vue', 'cartes') || '')) ? 'liste' : 'cartes');
  P.epPoint = async function () {
    // Le point du jeudi, projet après projet : la fiche de chaque projet à mettre à jour s’ouvre, puis la suivante
    const file = P.epProjets().filter(x => !x.o.fini && x.o.maj === 'À METTRE À JOUR');
    const tri = P.trierProjets ? P.trierProjets(file.map(x => x.o)) : file.map(x => x.o);
    if (!tri.length) { UI.toast('Tous les projets sont à jour', 'ok'); return; }
    for (let i = 0; i < tri.length; i++) {
      await P.ficheProjet(tri[i].id);
      await new Promise(r => setTimeout(r, 120));
      if (i === tri.length - 1) break;
      const reste = tri.length - i - 1;
      const v = await UI.modal('Point du jeudi', `<p><b>${i + 1}</b> projet${i ? 's' : ''} vu${i ? 's' : ''} sur ${tri.length}.</p><p>Projet suivant : <b>${esc(tri[i + 1].row.nom)}</b>${reste > 1 ? ' (encore ' + reste + ')' : ''}.</p>`, [{ label: 'Arrêter là', value: null }, { label: 'Projet suivant', value: 'ok', primary: true }]);
      if (v !== 'ok') break;
    }
    App.render();
  };
  P.epAction = async function (id) {
    const r = S.get('projets', id); if (!r) return;
    const v = await UI.modal('Prochaine action · ' + r.nom, UI.formHtml([
      { key: 'prochaine_action', label: 'Prochaine action', type: 'textarea', value: U.isBlank(r.prochaine_action) ? '' : String(r.prochaine_action).trim(), required: true },
      { key: 'date_action', label: 'À faire le', type: 'date', value: r.date_action || '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!v) return;
    await UI.act('Prochaine action : ' + r.nom, () => S.update('projets', id, { prochaine_action: v.prochaine_action, date_action: v.date_action || null }), 'Prochaine action enregistrée');
  };
  const brancher = root => {
    const on = (sel, f) => root.querySelectorAll(sel).forEach(b => { b.onclick = e => { e.stopPropagation(); f(b); }; });
    on('[data-maj]', b => P.ficheProjet(Number(b.dataset.maj)));
    on('[data-dos]', b => (P.dossierProjet ? P.dossierProjet(Number(b.dataset.dos)) : P.ficheProjet(Number(b.dataset.dos))));
    on('[data-liens]', b => { const r = S.get('projets', Number(b.dataset.liens)); if (r && P.ouvrirLiens) P.ouvrirLiens('projets', r); });
    on('[data-act]', b => P.epAction(Number(b.dataset.act)));
    on('[data-point]', () => P.epPoint());
    on('[data-f]', b => { st.f = b.dataset.f; App.render(); const z = document.querySelector('#main .ep-liste'); if (z) z.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    root.querySelectorAll('.ep-card[data-id], tr[data-id]').forEach(c => {
      c.onclick = () => P.ficheProjet(Number(c.dataset.id));
      c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) P.ficheProjet(Number(c.dataset.id)); };
    });
  };

  // ---------- La liste des projets ----------
  const listeHtml = (X, T) => {
    const q = U.norm(st.q || '');
    const f = (FILTRES.find(z => z[0] === st.f) || FILTRES[0])[2];
    const voirFinis = !!P.voirFinis || st.f !== 'tous' && false;
    let V = X.filter(x => (voirFinis || !(x.groupe === 'fini' || x.groupe === 'veille')) && f(x));
    if (q) V = V.filter(x => U.norm([x.r.nom, x.r.client, x.action, x.r.point_bloquant, x.r.point_commune, x.r.point_minee, x.r.point_eies, x.r.point_eval, x.etudes.map(z => z.etape).join(' '), (x.bc.L || []).map(b => b.num || '').join(' ')].join(' ')).includes(q));
    const ordre = new Map((P.trierProjets ? P.trierProjets(V.map(x => x.o)) : V.map(x => x.o)).map((o, i) => [o.id, i]));
    V.sort((a, b) => ordre.get(a.o.id) - ordre.get(b.o.id));
    const mode = String(S.param('tri_projets', '') || '');
    const grouper = !mode || /^prio/i.test(mode);
    const corps = l => vue() === 'liste'
      ? `<div class="ep-tw"><table class="ep-table"><thead><tr><th>Projet</th><th>Avancement</th>${ETUDES.map(e => `<th title="${esc(e.nom)}">${esc(e.court)}</th>`).join('')}<th>Prochaine action</th><th>BC</th><th></th></tr></thead><tbody>${l.map(x => ligne(x, T)).join('')}</tbody></table></div>`
      : `<div class="ep-grid">${l.map(x => carte(x, T)).join('')}</div>`;
    if (!V.length) return `<div class="ep-zero">${lu('search-x')}<b>Aucun projet ne correspond</b><span>Efface la recherche ou choisis « Tous ».</span><button type="button" class="btn" data-raz>Tout afficher</button></div>`;
    if (!grouper) return corps(V);
    return GROUPES.map(([k, titre, ton]) => {
      const l = V.filter(x => x.groupe === k); if (!l.length) return '';
      const plie = st.plie[k] === undefined ? (k === 'obtenu' || k === 'fini' || k === 'veille' || k === 'demarrer') && st.f === 'tous' && !q : st.plie[k];
      return `<section class="ep-grp ton-${ton} ${plie ? 'plie' : ''}"><button type="button" class="ep-grp-h" data-plie="${k}" aria-expanded="${!plie}">${lu(plie ? 'chevron-right' : 'chevron-down')}<span class="ep-dot"></span><b>${esc(titre)}</b><i>${l.length}</i></button>${plie ? '' : corps(l)}</section>`;
    }).join('');
  };
  const TRIS = [['priorite', 'Priorités d’abord'], ['az', 'De A à Z'], ['plus', 'Du plus avancé au moins avancé'], ['moins', 'Du moins avancé au plus avancé']];
  const dessiner = function (pv, C) {
    const T = C.today, X = P.epProjets(C);
    const garde = ['.pv-pipe', '.pv-bouge', '.pv-ind'].map(s => pv.querySelector(':scope > ' + s)).filter(Boolean);
    const compte = k => X.filter(x => !(x.groupe === 'fini' || x.groupe === 'veille') || P.voirFinis).filter(FILTRES.find(z => z[0] === k)[2]).length;
    const tri = String(S.param('tri_projets', 'priorite') || 'priorite');
    const nbFinis = X.filter(x => x.groupe === 'fini' || x.groupe === 'veille').length;
    pv.innerHTML = `<div class="ep">
      ${/^o/i.test(String(S.param('ep_a_traiter', 'non') || 'non')) ? aTraiter(X, T) : ''}
      <div class="ep-bar barre-fixe">
        <label class="ep-q">${lu('search')}<input type="search" placeholder="Chercher un projet, une étape, un N° de BC…" value="${esc(st.q)}" aria-label="Chercher un projet"></label>
        <div class="ep-chips" role="group" aria-label="Filtrer les projets">${FILTRES.map(([k, l]) => { const n = compte(k); return k !== 'tous' && !n && st.f !== k ? '' : `<button type="button" class="ep-chip ${st.f === k ? 'on' : ''}" data-f="${k}">${esc(l)}<b>${n}</b></button>`; }).join('')}</div>
        <span class="grow"></span>
        <select class="ep-tri" aria-label="Classer les projets" title="Classer les projets">${TRIS.map(([k, l]) => `<option value="${k}" ${tri === k || (k === 'priorite' && !TRIS.some(z => z[0] === tri)) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <div class="ep-seg" role="group" aria-label="Présentation"><button type="button" class="${vue() === 'cartes' ? 'on' : ''}" data-vue="cartes" title="Cartes">${lu('layout-grid')}</button><button type="button" class="${vue() === 'liste' ? 'on' : ''}" data-vue="liste" title="Liste">${lu('list')}</button></div>
      </div>
      <div class="ep-liste">${listeHtml(X, T)}</div>
      ${nbFinis ? `<label class="ep-finis"><input type="checkbox" ${P.voirFinis ? 'checked' : ''}> Voir aussi les ${nbFinis} projet${nbFinis > 1 ? 's' : ''} terminé${nbFinis > 1 ? 's' : ''}, arrêté${nbFinis > 1 ? 's' : ''} ou en veille</label>` : ''}
      <div class="ep-suite"></div>
    </div>`;
    const suite = pv.querySelector('.ep-suite');
    garde.forEach(c => { c.style.display = ''; const t = (c.querySelector('h2') || {}).textContent || ''; const d = document.createElement('details'); d.className = 'ep-det'; d.open = /bougé/i.test(t); d.innerHTML = `<summary>${lu('chevron-right')}<b>${esc(t.trim())}</b></summary>`; const h = c.querySelector(':scope > h2'); if (h) h.remove(); d.appendChild(c); suite.appendChild(d); });
    brancher(pv);
    const inp = pv.querySelector('.ep-q input');
    inp.oninput = () => { st.q = inp.value; const z = pv.querySelector('.ep-liste'); z.innerHTML = listeHtml(X, T); brancher(z); plier(z); raz(z); };
    const plier = root => root.querySelectorAll('[data-plie]').forEach(b => { b.onclick = () => { const k = b.dataset.plie; st.plie[k] = !b.closest('.ep-grp').classList.contains('plie'); const z = pv.querySelector('.ep-liste'); z.innerHTML = listeHtml(X, T); brancher(z); plier(z); raz(z); }; });
    const raz = root => root.querySelectorAll('[data-raz]').forEach(b => { b.onclick = () => { st.q = ''; st.f = 'tous'; App.render(); }; });
    plier(pv); raz(pv);
    const sel = pv.querySelector('.ep-tri');
    sel.onchange = async () => { await S.setParamCalme('tri_projets', sel.value, 'Études et projets : classement'); const z = pv.querySelector('.ep-liste'); z.innerHTML = listeHtml(X, T); brancher(z); plier(z); raz(z); };
    pv.querySelectorAll('[data-vue]').forEach(b => { b.onclick = async () => { await S.setParamCalme('ep_vue', b.dataset.vue, 'Études et projets : présentation'); App.render(); }; });
    const fin = pv.querySelector('.ep-finis input'); if (fin) fin.onchange = () => { P.voirFinis = fin.checked; App.render(); };
  };

  // ---------- En-tête : cinq boutons clairs ----------
  const menu = (libelle, icone, items) => {
    const w = document.createElement('div'); w.className = 'hb-plus ep-menu';
    w.innerHTML = `<button type="button" class="btn hb-plus-b" aria-haspopup="true" aria-expanded="false">${lu(icone)} ${esc(libelle)} ${lu('chevron-down')}</button><div class="hb-menu" hidden></div>`;
    const m = w.querySelector('.hb-menu'), t = w.querySelector('.hb-plus-b');
    t.onclick = e => { e.stopPropagation(); document.querySelectorAll('#main .hb-menu').forEach(x => { if (x !== m) x.hidden = true; }); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); };
    items.filter(Boolean).forEach(([l, ic, run]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn hb-item'; b.innerHTML = lu(ic) + ' ' + esc(l); b.onclick = () => { m.hidden = true; run(); }; m.appendChild(b); });
    return w;
  };
  const choisirProjet = async (titre, bouton) => {
    const l = (P.trierProjets ? P.trierProjets(App.C.projets.filter(o => o.row.nom), 'az') : App.C.projets.filter(o => o.row.nom));
    const v = await UI.modal(titre, UI.formHtml([{ key: 'p', label: 'Projet', type: 'select', options: l.map(o => o.row.nom), required: true }]), [{ label: 'Annuler', value: null }, { label: bouton, value: 'form', primary: true }]);
    return v && v.p ? l.find(o => o.row.nom === v.p) : null;
  };
  const entete = el => {
    const hb = el.querySelector('.page-head .head-btns'); if (!hb || hb.querySelector('.ep-menu')) return;
    const tous = [...hb.querySelectorAll('button')];
    const trouve = re => tous.find(b => re.test(b.textContent.trim()));
    const archiver = trouve(/^archiver le point/i);
    const retire = [/^synthèse d’avancement/i, /^rapport par étude/i, /^avancement des projets/i, /^fiche synthèse a4/i].map(trouve).filter(Boolean);
    retire.forEach(b => b.remove());
    const imprimer = menu('Imprimer', 'printer', [
      // l’utilisateur (13/11 09h30) : « Synthèse » = l’ancien « Avancement » (tableau du point) ; l’ancienne synthèse est retirée du menu
      P.rapportJeudi ? ['Synthèse des projets (A4)', 'chart-line', () => P.rapportJeudi()] : null,
      P.rapportEtudes ? ['Rapport par étude (A4)', 'layers', () => P.rapportEtudes()] : null,
      P.ficheSyntheseProjet ? ['Fiche A4 d’un projet', 'file-check', async () => { const o = await choisirProjet('Fiche synthèse A4', 'Préparer la fiche'); if (o) P.ficheSyntheseProjet(o.id); }] : null
    ]);
    const nouveau = document.createElement('button'); nouveau.type = 'button'; nouveau.className = 'btn primary ep-nv'; nouveau.innerHTML = lu('plus') + ' Nouveau projet';
    nouveau.onclick = () => (P.bcNouveauProjet || P.nouveauProjet)();
    const point = document.createElement('button'); point.type = 'button'; point.className = 'btn ep-pt'; point.innerHTML = (lu('play') || lu('arrow-right')) + ' Faire le point';
    point.title = 'Ouvre l’un après l’autre les projets à mettre à jour avant le point des projets';
    point.onclick = () => P.epPoint();
    if (archiver) { archiver.classList.remove('primary'); }
    const plus = hb.querySelector(':scope > .hb-plus:not(.ep-menu)');
    const ref = archiver && archiver.parentElement === hb ? archiver : (plus || hb.firstChild);
    hb.insertBefore(nouveau, hb.firstChild);
    nouveau.after(point);
    if (archiver && archiver.parentElement === hb) point.after(archiver);
    (archiver && archiver.parentElement === hb ? archiver : point).after(imprimer);
    if (plus) imprimer.after(plus);
    void ref;
  };
  if (!G.__epFerme) { G.__epFerme = true; document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest('.ep-menu')) document.querySelectorAll('#main .ep-menu .hb-menu').forEach(m => { m.hidden = true; }); }); }

  // ---------- Branchement : après toutes les couches existantes ----------
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'projets' || !oui('ep_nouvelle_vue')) return out;
      const el = document.querySelector('#main .page'); if (!el) return out;
      el.classList.add('ep-page');
      entete(el);
      const pv = el.querySelector('.section.pv');
      if (pv && !pv.querySelector(':scope > .ep')) dessiner(pv, App.C);
    } catch (e) { console.warn('Études et projets', e); }
    return out;
  };
})(window);
