// Version 1 : impressions de synthèse (cartes et graphiques), synthèse du Compte PDG (Missions),
// bouton pour réduire les urgences de l’accueil.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const ROUGE = '#dc1d24', GRIS = '#666b70', GRIS_C = '#b9bcc0', BLEU = '#2f5597';

  // Graphique dessiné hors écran puis transformé en image (net à l’impression)
  function imageGraphique(cfg, w, h) {
    if (!G.Chart) return '';
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:-30000px;top:0;width:${w}px;height:${h}px;`;
    const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    box.appendChild(cv); document.body.appendChild(box);
    const opt = Object.assign({ responsive: false, animation: false, devicePixelRatio: 2, maintainAspectRatio: false }, cfg.options || {});
    opt.plugins = Object.assign({ legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }, opt.plugins || {});
    let url = '';
    try { const ch = new G.Chart(cv.getContext('2d'), Object.assign({}, cfg, { options: opt })); url = cv.toDataURL('image/png'); ch.destroy(); } catch (e) { console.warn(e); }
    box.remove();
    return url ? `<img class="sy-ch" src="${url}" alt="" style="width:100%;max-width:${w}px">` : '';
  }
  const carte = (lib, val, sub, ton) => `<div class="sy-k ${ton || ''}"><span>${esc(lib)}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const entete = (titre, sousTitre) => `<div class="sy-top"><img src="img/logo-dc.png" alt=""><div><div class="sy-t">${esc(titre)}</div><div class="sy-st">${sousTitre}</div></div><div class="sy-d">${esc(S.param('bc_lieu', 'Douala'))}, le ${U.fmtDate(U.iso(U.todayReal()))}</div></div>`;
  const signatures = (a, b) => `<div class="sy-sig"><div>${esc(a)}<br><br>………………………………</div><div>${esc(b)}<br><br>………………………………</div></div>`;

  P.syOutils = { imageGraphique, carte, entete, signatures, ROUGE, GRIS, GRIS_C, BLEU };
  // ---------- Compte PDG (Missions) : synthèse A4 ----------
  P.syntheseHtmlPdg = function () {
    const C = App.C, F = C.pdg;
    const mois = F.douze.map(x => U.fmtMonth(x.mois));
    let cumul = 0; const soldeCumul = F.douzeDetail.map(x => (cumul += x.net));
    const types = F.parType.filter(t => t.annee > 0);
    const nonRegles = F.rows.filter(o => o.per === F.cur && (o.reglement === 'non réglé' || o.reglement === 'partiel')).sort((a, b) => String(a.row.date || '').localeCompare(String(b.row.date || ''))).slice(0, 8);
    const g1 = imageGraphique({ type: 'bar', data: { labels: mois, datasets: [{ label: 'Dû au PDG (missions et dépenses)', data: F.douze.map(x => x.du), backgroundColor: ROUGE, borderRadius: 3 }, { label: 'Payé ou avancé', data: F.douze.map(x => x.paye), backgroundColor: GRIS, borderRadius: 3 }] }, options: { scales: { y: { ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }, 640, 230);
    const g2 = imageGraphique({ type: 'line', data: { labels: mois, datasets: [{ label: 'Solde cumulé sur 12 mois (dû − payé)', data: soldeCumul, borderColor: ROUGE, backgroundColor: '#dc1d2422', fill: true, tension: .3, pointRadius: 2 }] }, options: { scales: { y: { ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }, 320, 200);
    const g3 = types.length ? imageGraphique({ type: 'doughnut', data: { labels: types.map(t => t.type), datasets: [{ data: types.map(t => t.annee), backgroundColor: [ROUGE, GRIS, BLEU, '#f4a259', GRIS_C, '#7fb069', '#9c6ade', '#e07a5f'] }] }, options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 9, font: { size: 9 } } } } } }, 320, 200) : '';
    const tonDu = F.soldeSigne > 0 && F.relance !== null && F.relance <= C.today ? 'red' : '';
    return `<div class="sy">
      ${entete('COMPTE PDG (MISSIONS) · SYNTHÈSE', 'Période « ' + esc(F.cur || 'aucune période en cours') + ' »' + (F.premiere ? ' · depuis le ' + U.fmtDate(U.iso(F.premiere)) : '') + ' · montants en FCFA')}
      <div class="sy-ks">
        ${carte(F.soldeSigne >= 0 ? 'Montant dû au PDG' : 'Trop versé au PDG', f(F.solde), 'au ' + U.fmtDate(U.iso(C.today)), tonDu || 'main')}
        ${carte(F.mensuel && F.depuis ? 'Dus depuis le ' + U.fmtDate(U.iso(F.depuis)) : 'Dus sur la période', f(F.nouveaux), 'hors solde reporté ' + f(F.depart))}
        ${carte('Payé ou avancé', f(F.paye), 'paiements ' + f(F.reglements || 0))}
        ${carte('Lignes non réglées', F.nonRegles + (F.omNonRegles ? ' <i>(' + F.omNonRegles + ' OM)</i>' : ''), F.attente !== null ? 'attente : ' + F.attente + ' jours' : 'tout est réglé', F.attente !== null && F.attente >= 30 ? 'red' : '')}
      </div>
      <div class="sy-ks sy-ks3">
        ${carte('Missions ce mois-ci', f(F.montantMissionsMois), F.missionsMois + ' mission(s)' + (F.aChiffrer ? ' · ' + F.aChiffrer + ' à chiffrer' : ''), F.aChiffrer ? 'orange' : '')}
        ${carte('Avancé par la caisse', f((F.avances || 0) - (F.retours || 0)), 'avances ' + f(F.avances || 0) + (F.retours ? ' − retours ' + f(F.retours) : ''))}
        ${carte('Relancer le règlement le', F.relance ? U.fmtDate(U.iso(F.relance)) : '—', F.relance ? 'règle : ' + S.paramNum('relance_pdg', 30) + ' jours' : 'rien à relancer')}
      </div>
      <h2>Évolution sur 12 mois</h2>
      <div class="sy-g1">${g1}</div>
      <div class="sy-g2"><div><h3>Solde cumulé</h3>${g2}</div><div><h3>Répartition ${C.year} par type</h3>${g3 || '<p class="sy-vide">Aucune opération cette année.</p>'}</div></div>
      <div class="sy-2c">
        <div><h2>Mois par mois</h2><table class="sy-tb"><thead><tr><th>Mois</th><th>Missions</th><th>Autres dus</th><th>Payé</th><th>Net</th></tr></thead><tbody>
          ${F.douzeDetail.map(x => `<tr><td>${U.fmtMonth(x.mois)}</td><td class="r">${f(x.missions)}</td><td class="r">${f(x.autres)}</td><td class="r">${f(x.paye)}</td><td class="r ${x.net > 0 ? 'rouge' : ''}">${f(x.net)}</td></tr>`).join('')}
          <tr class="tot"><td>Total</td><td class="r">${f(U.sum(F.douzeDetail, x => x.missions))}</td><td class="r">${f(U.sum(F.douzeDetail, x => x.autres))}</td><td class="r">${f(U.sum(F.douzeDetail, x => x.paye))}</td><td class="r">${f(U.sum(F.douzeDetail, x => x.net))}</td></tr></tbody></table></div>
        <div><h2>Totaux par type</h2><table class="sy-tb"><thead><tr><th>Type</th><th>${F.mensuel && F.depuis ? 'Depuis le ' + U.fmtDate(U.iso(F.depuis)) : 'Période'}</th><th>Opérations ${C.year}</th></tr></thead><tbody>
          ${F.parType.filter(t => t.nb).map(t => `<tr><td>${esc(t.type)}</td><td class="r">${f(t.periode)}</td><td class="r">${f(t.annee)}</td></tr>`).join('')}
          <tr class="tot"><td>Montant dû au PDG (dû − payé)</td><td class="r">${f(F.du - F.paye)}</td><td class="r">${f(F.soldeAnnee)}</td></tr></tbody></table>
          ${nonRegles.length ? `<h2>Plus anciennes lignes non réglées</h2><table class="sy-tb"><thead><tr><th>Date</th><th>Opération</th><th>Montant</th></tr></thead><tbody>${nonRegles.map(o => `<tr><td>${U.fmtDate(o.row.date) || ''}</td><td>${esc(o.row.type || '')}${o.row.destination ? ' · ' + esc(o.row.destination) : ''}</td><td class="r">${f(o.du)}</td></tr>`).join('')}</tbody></table>` : ''}
        </div>
      </div>
      ${signatures(S.param('pdg_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('pdg_sig2', 'Vu par la Comptabilité'))}
    </div>`;
  };
  P.imprimerSynthesePdg = function () {
    UI.printDoc('Compte PDG (Missions) · synthèse', P.syntheseHtmlPdg(), true);
    if (P.fitA4) P.fitA4();
  };
  const addP = p => { if (G.L && G.L.PARAMS && !G.L.PARAMS.some(x => x.cle === p.cle)) G.L.PARAMS.push(p); };
  addP({ cle: 'pdg_sig1', libelle: 'Synthèse Compte PDG : signature 1', def: 'Établi par l’Attaché(e) de Direction', type: 'text', groupe: 'Documents et signatures' });
  addP({ cle: 'pdg_sig2', libelle: 'Synthèse Compte PDG : signature 2', def: 'Vu par la Comptabilité', type: 'text', groupe: 'Documents et signatures' });

  // ---------- Synthèse de n’importe quelle page : cartes, graphiques et petits tableaux ----------
  P.imprimerSynthesePage = function () {
    const main = document.getElementById('main'); if (!main) return;
    const titre = App.title ? App.title(App.page) : ((main.querySelector('.page-head h1') || {}).textContent || 'Synthèse');
    const parts = [];
    const sub = main.querySelector('.page-head .sub');
    // Cartes (indicateurs)
    main.querySelectorAll('.kpis, .tiles').forEach(k => {
      if (k.closest('[hidden]') || k.offsetParent === null) return;
      const cartes = [...k.querySelectorAll('.kpi, .tile')].map(x => {
        const lab = (x.querySelector('.kpi-l, .t-l, .lbl, .label, span') || {}).textContent || '';
        const val = (x.querySelector('.kpi-v, .t-v, .val, .value, b, strong') || {}).textContent || '';
        const s = (x.querySelector('.kpi-s, .t-s, .sub, small') || {});
        const ton = /red/.test(x.className) ? 'red' : /orange/.test(x.className) ? 'orange' : /green/.test(x.className) ? 'green' : '';
        return carte(lab.trim(), esc(val.trim()), s.innerHTML ? s.innerHTML : '', ton);
      });
      if (cartes.length) parts.push(`<div class="sy-ks sy-auto">${cartes.join('')}</div>`);
    });
    // Graphiques et petits tableaux des cartes visibles
    main.querySelectorAll('.card').forEach(c => {
      if (c.offsetParent === null || c.closest('.card') !== c) return;
      const h = (c.querySelector(':scope > h2') || {}).textContent || '';
      const cvs = [...c.querySelectorAll('canvas')].filter(x => x.offsetParent !== null);
      const tbs = [...c.querySelectorAll('table')].filter(t => t.offsetParent !== null && t.rows.length <= 25 && !t.closest('.grid-wrap'));
      if (!cvs.length && !tbs.length) return;
      let html = h ? `<h2>${esc(h)}</h2>` : '';
      cvs.forEach(cv => { try { html += `<img class="sy-ch" src="${cv.toDataURL('image/png')}" alt="">`; } catch (e) { /* graphique ignoré */ } });
      tbs.forEach(t => { const cl = t.cloneNode(true); cl.className = 'sy-tb'; cl.querySelectorAll('button, input, select, .act').forEach(x => x.remove()); html += cl.outerHTML; });
      parts.push(`<div class="sy-bloc">${html}</div>`);
    });
    if (!parts.length) { UI.toast('Cette page n’a pas de cartes ni de graphiques à résumer : utilise « Imprimer » du tableau.', 'err'); return; }
    const html = `<div class="sy">${entete(String(titre).toUpperCase() + ' · SYNTHÈSE', sub ? sub.textContent.slice(0, 220) : '')}${parts.join('')}${signatures('Établi par l’Attaché(e) de Direction', 'Visa de la Direction')}</div>`;
    UI.printDoc(titre + ' · synthèse', html, true);
    if (P.fitA4) P.fitA4();
  };
  // Bouton « Synthèse (A4) » sur les pages qui ont des cartes ou des graphiques
  const PAGES_SANS = ['parametres', 'donnees', 'aide', 'securite'];
  const r0 = App.render;
  App.render = function () {
    const r = r0.apply(this, arguments);
    try {
      const main = document.getElementById('main');
      let hb = main && main.querySelector('.page-head .head-btns');
      if (!hb && main && main.querySelector('.page-head') && main.querySelector('.kpis, .tiles, canvas')) { hb = document.createElement('div'); hb.className = 'head-btns'; main.querySelector('.page-head').appendChild(hb); }
      if (!hb && main && App.page === 'accueil') { const ban = main.querySelector('.page-accueil'); if (ban) { hb = document.createElement('div'); hb.className = 'head-btns syn-acc'; ban.insertBefore(hb, ban.children[1] || null); } }
      if (hb && !hb.querySelector('[data-syn]') && !PAGES_SANS.includes(App.page) && (App.page === 'pdg' || main.querySelector('.kpis, .tiles, canvas'))) {
        const b = document.createElement('button'); b.className = 'btn'; b.dataset.syn = '1';
        b.innerHTML = UI.lu('printer') + ' Synthèse (A4)';
        b.title = 'Imprimer une page de synthèse : cartes, graphiques et totaux';
        b.onclick = () => (App.page === 'pdg' ? P.imprimerSynthesePdg() : P.imprimerSynthesePage());
        hb.appendChild(b);
      }
      // Accueil : réduire ou ouvrir les urgences (ouvert à chaque démarrage)
      if (App.page === 'accueil' || App.page === 'home' || App.page === 'dashboard') reduireUrgences(main);
    } catch (e) { console.warn(e); }
    return r;
  };
  let urgFermees = true; // réduit au démarrage (deux urgences visibles), demande de l’utilisateur du 29/10
  function reduireUrgences(main) {
    const h = [...main.querySelectorAll('.card > h2')].find(x => /urgences, retards et échéances/i.test(x.textContent));
    if (!h || h.querySelector('[data-urg]')) return;
    const card = h.parentElement, corps = card.querySelector(':scope > .card-b');
    const b = document.createElement('button'); b.className = 'mini urg-tog'; b.dataset.urg = '1';
    // Réduit : la carte reste à côté du pense-bête et ne montre que les deux premières urgences
    const lignes = corps ? [...corps.querySelectorAll('tbody tr.ev')] : [];
    const tb = lignes.length ? lignes[0].parentElement : null;
    const plus = document.createElement('tr'); plus.className = 'urg-plus';
    plus.innerHTML = `<td colspan="6"><button class="linkbtn" data-urg-open>${UI.lu('chevron-down')} Voir les ${lignes.length} urgences</button></td>`;
    const maj = () => {
      b.innerHTML = UI.lu(urgFermees ? 'chevron-down' : 'chevron-up') + (urgFermees ? ' Ouvrir' : ' Réduire');
      b.title = urgFermees ? 'Afficher toute la liste' : 'Ne garder que deux urgences';
      lignes.forEach((tr, i) => { tr.hidden = urgFermees && i >= 2; });
      card.classList.toggle('urg-shut', urgFermees);
      if (tb) { if (urgFermees && lignes.length > 2) tb.appendChild(plus); else if (plus.parentNode) plus.remove(); }
    };
    b.onclick = e => { e.stopPropagation(); urgFermees = !urgFermees; maj(); };
    plus.querySelector('button').onclick = () => { urgFermees = false; maj(); };
    h.classList.add('urg-h'); h.appendChild(b); maj();
  }
})(window);

// Parc automobile : bouton « Dépenses » réduit à l’icône, et tableau entier dans la largeur de la page
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  const cfg1 = CFG.parc;
  CFG.parc = function () {
    const c = cfg1.apply(this, arguments);
    (c.actions || []).forEach(a => { if (a.label === 'Dépenses') delete a.text; });
    const lg = { nom: 105, immatriculation: 100, note: 110 };
    (c.columns || []).forEach(x => { if (lg[x.key]) x.width = lg[x.key]; });
    return c;
  };
  const ajuster = el => {
    el.querySelectorAll('.grid-scroll > table.grid').forEach(t => {
      t.style.zoom = '';
      const box = t.parentElement, dispo = box.clientWidth - 2, besoin = t.scrollWidth;
      if (besoin > dispo && dispo > 200) t.style.zoom = Math.max(0.6, Math.floor(dispo / besoin * 1000) / 1000);
    });
  };
  const parc1 = P.parc;
  P.parc = function (el) {
    parc1.apply(this, arguments);
    el.classList.add('pk-fit');
    requestAnimationFrame(() => ajuster(el));
  };
  let tm;
  G.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => { const el = document.querySelector('.pk-fit'); if (el) ajuster(el); }, 150); });
})(window);

// Bons de commande des projets : rangés par prestation (BC, N°, observation, Facturé en liste),
// filtres rapides, et facturation reliée au projet.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, S = G.S, U = G.U, L = G.L, UI = G.UI;
  const esc = U.esc;
  const VOL = [['eies', 'EIES', 'eies'], ['pb', 'Permis de bâtir', 'pb'], ['eval', 'Évaluation de site', 'eval'], ['ai', 'Autorisation d’implantation', 'ai']];
  const FILTRES = [['tous', 'Tous'], ['afact', 'À facturer'], ['verif', 'À vérifier'], ['sansbc', 'Sans BC reçu'], ['fact', 'Facturés'], ['ok', 'Tout est OK']];
  P.bcFiltre = 'tous';
  const garde = o => {
    switch (P.bcFiltre) {
      case 'afact': return o.reste > 0;
      case 'verif': return o.aVerifier > 0 || /vérifier/i.test(o.row.situation_bc || '');
      case 'sansbc': return !o.recus;
      case 'fact': return o.recus > 0 && o.factures >= o.recus;
      case 'ok': return !!o.ok;
      default: return true;
    }
  };
  const bc1 = CFG.bc;
  CFG.bc = C => {
    const c = bc1(C);
    const by = k => c.columns.find(x => x.key === k);
    const sel = P.etudesSel ? P.etudesSel() : VOL.map(v => v[2]);
    const cols = [by('projet'), by('situation_bc'), Object.assign(by('facture') || {}, { label: 'Facturé (projet)' }), by('date_devis')];
    for (const [k, nom, et] of VOL) {
      const g = ' g-' + et, cache = !sel.includes(et);
      const bc = by(k + '_bc'), num = by(k + '_num'), obs = by(k + '_obs');
      [bc, num, obs].forEach(x => { if (x) { x.cls = (x.cls || '') + g; x.hidden = cache; } });
      if (bc) bc.label = nom + ' · BC reçu';
      if (num) num.label = nom + ' · N° de commande';
      if (obs) obs.label = nom + ' · Observation';
      cols.push(bc, num, obs, { key: k + '_fact', label: nom + ' · Facturé', list: 'facturation_volet', width: 110, cls: g, hidden: cache,
        get: o => o.row[k + '_fact'] || (o['f' + { eies: 'Eies', pb: 'Pb', eval: 'Eval', ai: 'Ai' }[k]] === 'Facturé' ? 'Facturé' : ''),
        tone: (o, v) => L.estFacture(v) ? 'green' : (L.ieq(o.row[k + '_bc'], 'Oui') ? 'orange' : '') });
    }
    const pris = new Set(cols.filter(Boolean).map(x => x.key));
    const reste = c.columns.filter(x => !pris.has(x.key) && !['fEies', 'fPb', 'fEval', 'fAi'].includes(x.key));
    c.columns = cols.filter(Boolean).concat(reste);
    const rows = c.rows;
    c.rows = () => rows().filter(o => U.isBlank(o.row.projet) || garde(o));
    return c;
  };
  const pbc = P.bc;
  P.bc = function (el, C) {
    pbc.apply(this, arguments);
    const st = el.querySelector('.page-head .sub');
    if (st) st.innerHTML = 'Une ligne par projet, rangée par prestation (EIES, permis de bâtir, évaluation de site, autorisation d’implantation) : BC reçu, N° de commande, observation et <b>Facturé</b>. Les boutons « Afficher » trient les projets à traiter.';
    const grille = el.querySelector('.grid-wrap');
    if (!grille) return;
    const sec = grille.closest('.section') || grille.parentElement;
    const bcs = C.bc.filter(o => !U.isBlank(o.row.projet));
    const sauve = P.bcFiltre; const n = {};
    for (const [id] of FILTRES) { P.bcFiltre = id; n[id] = bcs.filter(garde).length; }
    P.bcFiltre = sauve;
    const sel = P.etudesSel ? P.etudesSel() : [];
    const bar = document.createElement('div'); bar.className = 'section etudes bc-org';
    bar.innerHTML = `<span class="et-l">Afficher :</span>${FILTRES.map(([id, l]) => `<button class="et et-f ${P.bcFiltre === id ? 'on' : ''}" data-bcf="${id}">${esc(l)} <b>${n[id]}</b></button>`).join('')}
      <span class="et-l" style="margin-left:12px">Prestations :</span>${(P.ETUDES || []).map(([id, l]) => `<button class="et et-${id} ${sel.includes(id) ? 'on' : ''}" data-bce="${id}">${sel.includes(id) ? '☑' : '☐'} ${esc(l.replace(/ \(.*\)$/, ''))}</button>`).join('')}`;
    sec.parentNode.insertBefore(bar, sec);
    bar.querySelectorAll('[data-bcf]').forEach(b => b.onclick = () => { P.bcFiltre = b.dataset.bcf; App.render(); });
    bar.querySelectorAll('[data-bce]').forEach(b => b.onclick = () => {
      let cur = P.etudesSel(); const id = b.dataset.bce;
      if (cur.includes(id)) { if (cur.length > 1) cur = cur.filter(x => x !== id); } else cur = cur.concat([id]);
      P.etudesSet(cur);
    });
    const aide = document.createElement('p'); aide.className = 'help';
    aide.innerHTML = 'Chaque prestation a sa colonne <b>Facturé</b> : quand toutes les prestations reçues sont facturées, le projet passe « Facturé » et sort des urgences. Choisir « Facturé » pour le projet met toutes ses prestations reçues à « Facturé ».';
    sec.parentNode.insertBefore(aide, sec);
  };

  // Lien prestations ↔ projet
  const up1 = S.update;
  let enCours = false;
  S.update = async function (t, id, patch) {
    const r = await up1.apply(this, arguments);
    if (enCours || !patch || (t !== 'bons_commande' && t !== 'projets')) return r;
    enCours = true;
    try {
      const cles = Object.keys(patch);
      if (t === 'bons_commande' && cles.some(k => /_fact$/.test(k))) {
        const b = S.get('bons_commande', id) || {};
        const f = L.factureVolets(b);
        if ((b.facture || '') !== f) { enCours = false; await S.update('bons_commande', id, { facture: f }); enCours = true; }
      } else if (cles.includes('facture')) {
        const nom = t === 'projets' ? (S.get('projets', id) || {}).nom : (S.get('bons_commande', id) || {}).projet;
        const v = patch.facture;
        if (!U.isBlank(nom) && (L.estFacture(v) || v === 'Non facturé')) {
          for (const b of S.all('bons_commande').filter(x => U.norm(x.projet) === U.norm(nom))) {
            const p2 = {};
            for (const [k] of VOL) {
              const recu = /^(oui|obt)/i.test(String(b[k + '_bc'] || '').trim()) || !U.isBlank(b[k + '_fact']);
              if (!recu) continue;
              const voulu = L.estFacture(v) ? 'Facturé' : 'Non facturé';
              if ((b[k + '_fact'] || '') !== voulu) p2[k + '_fact'] = voulu;
            }
            if (Object.keys(p2).length) await up1.call(S, 'bons_commande', b.id, p2);
          }
        }
      }
    } catch (e) { console.warn(e); }
    enCours = false;
    return r;
  };
})(window);

// Coupons carburant mois : au passage à un mois sans état, choix « reprendre le mois passé » ou « nouvel état » ;
// la commande des coupons a son propre onglet.
(function (G) {
  const P = G.Pages, App = G.App, S = G.S, U = G.U, UI = G.UI;
  const esc = U.esc;
  const moisIso = d => { const x = U.ymd(d); return x.y + '-' + String(x.m).padStart(2, '0'); };
  const moisPrec = m => { const [y, mo] = m.split('-').map(Number); return moisIso(U.make(y, mo - 1, 1)); };
  const moisSuiv = m => { const [y, mo] = m.split('-').map(Number); return moisIso(U.make(y, mo + 1, 1)); };
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const lignes = m => S.all('dotations_mois').filter(r => r.mois === m).sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre));
  const coup = m => S.all('coupons_mois').find(r => r.mois === m);
  const CARNETS = ['c10000', 'c5000', 'c3000'];

  const prep0 = P.preparerMois;
  P.dupliquerMois = async function (m, avecCommande) {
    const prev = lignes(moisPrec(m));
    if (!prev.length) { UI.toast('Pas d’état en ' + mLong(moisPrec(m)), 'err'); return; }
    const pc = coup(moisPrec(m)) || {};
    const rows = prev.map((r, i) => ({ mois: m, utilisateur: r.utilisateur, dotation: U.n0(r.dotation), coupons: U.n0(r.coupons), especes: U.n0(r.especes), explication: r.explication || null, ordre: i + 1 }));
    await S.undoable('État des dotations ' + mLong(m), async () => {
      await S.batchInsert('dotations_mois', rows);
      const c = coup(m), base = { solde_debut: P.soldePropose(m) };
      CARNETS.forEach(k => { base[k] = avecCommande ? U.n0(pc[k]) : 0; });
      if (c) await S.update('coupons_mois', c.id, base); else await S.insert('coupons_mois', Object.assign({ mois: m }, base));
    });
    UI.toastUndo ? UI.toastUndo('État de ' + mLong(m) + ' repris de ' + mLong(moisPrec(m))) : UI.toast('État repris', 'ok');
    App.render();
  };
  P.preparerMois = async function (m) {
    if (lignes(m).length) { UI.toast('L’état de ' + mLong(m) + ' existe déjà', 'err'); return; }
    const prev = lignes(moisPrec(m)), nb = S.all('dotations').filter(r => r.actif !== 'Non').length;
    const pc = coup(moisPrec(m)) || {}, cmd = CARNETS.some(k => U.n0(pc[k]));
    const body = `<p>Il n’y a pas encore d’état pour <b>${esc(mLong(m))}</b>. Comment veux-tu le commencer ?</p>
      <ul class="dup-l">
        <li><b>Reprendre ${esc(mLong(moisPrec(m)))}</b> : mêmes bénéficiaires, mêmes montants (coupons, espèces) et mêmes explications.${prev.length ? ' ' + prev.length + ' ligne(s).' : ' <span class="redtext">Pas d’état ce mois-là.</span>'}</li>
        <li><b>Nouvel état</b> : la liste des bénéficiaires actifs (${nb}), chacun avec sa dotation, explication « RAS ».</li>
      </ul>
      ${prev.length && cmd ? '<label class="dup-c"><input type="checkbox" data-cmd> Reprendre aussi la commande de carnets du mois passé</label>' : ''}
      <p class="help">Dans les deux cas, le solde du coffre est repris du mois passé. Tu peux tout modifier ensuite.</p>`;
    let avec = false;
    const v = await UI.modal('État de ' + mLong(m), body, [{ label: 'Annuler', value: null }, { label: 'Nouvel état', value: 'nouveau' }].concat(prev.length ? [{ label: 'Reprendre ' + mLong(moisPrec(m)), value: 'dup', primary: true }] : []), {
      onOpen: ov => { const c = ov.querySelector('[data-cmd]'); if (c) c.onchange = () => { avec = c.checked; }; }
    });
    if (v === 'dup') return P.dupliquerMois(m, avec);
    if (v === 'nouveau') return prep0.call(this, m);
  };

  // Question posée une fois par mois vide affiché
  const demandes = new Set();
  const dot1 = P.dotations;
  P.dotations = function (el, C) {
    const m = P.dotMois || moisIso(U.todayReal());
    if (P.dotTab === 'commande') {
      P.dotTab = 'etat';
      dot1.apply(this, arguments);
      P.dotTab = 'commande';
      const body = el.querySelector('.tab-body');
      if (body) { body.innerHTML = ''; P.dotOngletCommande(body, C, m); }
    } else dot1.apply(this, arguments);
    const bar = el.querySelector('.section.tabs');
    if (bar && !bar.querySelector('[data-tab="commande"]')) {
      const b = document.createElement('button');
      b.className = 'tab' + (P.dotTab === 'commande' ? ' on' : ''); b.dataset.tab = 'commande';
      b.innerHTML = UI.lu('shopping-cart') + ' Commande des coupons';
      b.onclick = () => { P.dotTab = 'commande'; App.render(); };
      const et = bar.querySelector('[data-tab="etat"]');
      if (et && et.nextSibling) bar.insertBefore(b, et.nextSibling); else bar.appendChild(b);
      if (P.dotTab === 'commande') bar.querySelectorAll('.tab').forEach(x => { if (x !== b) x.classList.remove('on'); });
    }
    if (P.dotTab === 'etat') {
      // l’état garde le coffre et le comptage ; la commande part dans son onglet
      const side = el.querySelector('.dot-side');
      if (side) {
        side.querySelectorAll('input[name^="c"]').forEach(inp => { if (CARNETS.includes(inp.name)) { const f = inp.closest('.fld'); if (f) f.remove(); } });
        [...side.querySelectorAll('.card')].forEach(cd => { const h = cd.querySelector('h2'); if (h && /^Commande des coupons/.test(h.textContent.trim())) cd.remove(); });
        const coffre = [...side.querySelectorAll('.card')].find(cd => /Coupons dans le coffre/.test((cd.querySelector('h2') || {}).textContent || ''));
        if (coffre) { const p = document.createElement('p'); p.className = 'help'; p.innerHTML = `La commande de carnets se fait dans l’onglet <button class="linkbtn" data-gocmd>Commande des coupons</button>.`; coffre.appendChild(p); p.querySelector('[data-gocmd]').onclick = () => { P.dotTab = 'commande'; App.render(); }; }
      }
      if (!lignes(m).length && !demandes.has(m) && S.all('coupons_mois').length + S.all('dotations_mois').length) {
        demandes.add(m);
        setTimeout(() => { if (App.page === 'dotations' && P.dotTab === 'etat' && !lignes(m).length && !document.querySelector('.modal-ov')) P.preparerMois(m); }, 150);
      }
    }
  };

  P.dotOngletCommande = function (box, C, m) {
    const e = P.etatDotations(m);
    const need = U.sum(S.all('dotations').filter(r => r.actif !== 'Non' && r.repartition === 'Coupons').map(r => r.dotation)) || e.cou;
    const tb = P.card(box, '');
    tb.innerHTML = `<div class="toolbar"><button class="btn" data-mm="-1">${UI.lu('chevron-left')}</button><label>Mois : <input type="month" data-mi value="${m}"></label><button class="btn" data-mm="1">${UI.lu('chevron-right')}</button><span class="grow"></span><span class="muted">Commande passée en ${esc(mLong(m))} pour la distribution de ${esc(mLong(moisSuiv(m)))}</span></div>`;
    tb.querySelector('[data-mi]').onchange = ev => { P.dotMois = ev.target.value || null; App.render(); };
    tb.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { P.dotMois = b.dataset.mm === '1' ? moisSuiv(m) : moisPrec(m); App.render(); });
    const wrap = P.section(box, 'cmd-wrap');
    // 1. Carnets commandés (saisie)
    const c = e.c, par = S.paramNum('coupons_par_carnet', 10) || 10;
    const k1 = P.card(wrap, '1. Carnets commandés');
    k1.innerHTML = `<div class="form">${[['c10000', 10000], ['c5000', 5000], ['c3000', 3000]].map(([k, v]) => `<label class="fld"><span>Carnets de ${U.fmtNum(v)}</span><input type="text" data-num name="${k}" value="${U.n0(c[k]) || ''}"><small>1 carnet = ${par} coupons = ${U.fmtNum(v * par)} FCFA</small></label>`).join('')}</div>
      <table class="evlist"><tr><td>Restant dans le coffre avant commande</td><td class="num">${e.restant === null ? '—' : U.fmtNum(e.restant)}</td></tr><tr><td>Montant de la commande</td><td class="num"><b>${U.fmtNum(e.commande)}</b></td></tr><tr class="tot"><td>Solde après commande</td><td class="num">${e.apres === null ? '—' : U.fmtNum(e.apres)}</td></tr></table>`;
    k1.querySelectorAll('input[name]').forEach(inp => inp.onchange = async () => {
      const row = { [inp.name]: U.num(inp.value) || 0 };
      if (c.id) await S.update('coupons_mois', c.id, row); else await S.insert('coupons_mois', Object.assign({ mois: m }, row));
    });
    // 2. Proposition et bon de commande (carte d’origine, sans le comptage du coffre)
    const tmp = document.createElement('div');
    P.dotCommande(tmp, m, e, need);
    [...tmp.querySelectorAll('.card')].forEach(cd => {
      const h = cd.querySelector('h2'); const t = h ? h.textContent.trim() : '';
      if (/^Commande des coupons/.test(t)) { h.textContent = '2. Proposition et bon de commande'; wrap.appendChild(cd); }
    });
  };
})(window);
