// v85 (18/11) : Encres et imprimantes sur le modèle des Études et projets.
// - Vue d’ensemble : elle commence par les cartes des imprimantes puis des cartouches (même style et mêmes effets
//   que les cartes des projets). Chaque carte donne tout sur l’imprimante et s’ouvre en fiche.
// - Fiche de l’imprimante et fiche de la cartouche, à onglets, ouvertes par une carte, une ligne de tableau,
//   une urgence ou la recherche.
// - Imprimantes compatibles : on choisit des modèles (plusieurs possibles). Toutes les imprimantes du modèle sont reliées.
// - « En veille » : une imprimante en veille, en panne ou hors service ne fait plus commander ses cartouches
//   (réglage imprimantes_etats_sans_commande). La panne reste dans les urgences.
// - Un seul bouton « Signaler une panne » par ligne (avant : deux boutons ouvraient le même formulaire).
// - Rapport par imprimante au style de l’avancement des projets.
// - Colonne « Confirmé par la CI » retirée du tableau des cartouches (les données restent).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, CFG = G.GridCfg;
  if (!P || !App || !UI || !P.encresCalc || !P.encres || !CFG) return;
  const esc = U.esc, lu = n => UI.lu(n);
  if (G.LUCIDE) {
    if (!G.LUCIDE.pause) G.LUCIDE.pause = '<rect x="6" y="4" width="4" height="16" rx="1" /> <rect x="14" y="4" width="4" height="16" rx="1" />';
    if (!G.LUCIDE.play) G.LUCIDE.play = '<polygon points="6 3 20 12 6 21 6 3" />';
  }
  const f = v => (v === null || v === undefined || v === '' || isNaN(v) ? '' : U.fmtNum(Math.round(v)));
  const ym = d => String(d || '').slice(0, 7);
  const up = s => String(s || '').trim().toUpperCase();

  // ---------- Réglages (Paramètres › Moyens généraux) ----------
  const GR = 'Moyens généraux';
  const par = (cle, libelle, def, aide, type) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: type || 'text', groupe: GR, aide }); };
  const SANS_CMD = 'En veille, En panne, Hors service';
  par('imprimantes_etats_sans_commande', 'Imprimantes : états qui ne font plus commander d’encre ni rappeler la maintenance (séparés par des virgules)', SANS_CMD, 'Une cartouche n’est plus « à commander » quand toutes ses imprimantes sont dans un de ces états. Une panne reste dans les urgences.');
  par('encres_vue_cartes', 'Encres : vue d’ensemble en cartes, comme les projets (oui / non)', 'oui');
  par('encres_vue_cartouches', 'Encres : montrer aussi les cartes des cartouches dans la vue d’ensemble (oui / non)', 'oui');
  par('encres_ouvrir_fiche', 'Encres : une urgence ou une recherche sur une imprimante ou une cartouche ouvre sa fiche (oui / non)', 'oui');
  par('encres_panne_urgence', 'Imprimantes : une imprimante notée « En panne » ou « En réparation » apparaît dans les urgences (oui / non)', 'oui');
  par('encres_rapport_detail', 'Rapport par imprimante : ajouter une fiche par imprimante avec ses cartouches (oui / non)', 'oui');
  par('encres_rapport_sig1', 'Rapport par imprimante : première signature', 'Établi par l’Attaché(e) de Direction');
  par('encres_rapport_sig2', 'Rapport par imprimante : deuxième signature', 'Visa du Chef de la Cellule Informatique');
  const oui = cle => { try { const p = (L.PARAMS || []).find(x => x.cle === cle); return !/^n/i.test(String(S.param(cle, p ? p.def : 'oui') || (p ? p.def : 'oui'))); } catch (e) { return true; } };
  const etatsOff = () => String(S.param('imprimantes_etats_sans_commande', SANS_CMD) || '').split(/[,;]+/).map(x => U.norm(x.trim())).filter(Boolean);
  const estVeille = r => U.norm((r && r.etat) || '') === U.norm('En veille');
  const estPanne = r => /panne|r[ée]paration/i.test((r && r.etat) || '');

  // ---------- Modèles d’imprimante ----------
  const modeleDe = r => [r.marque, r.modele].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const jetons = s => String(s || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  const va = (t, r) => { const n = U.norm(t); return n === U.norm(r.code || '') || (!!r.modele && (n === U.norm(modeleDe(r)) || n === U.norm(r.modele))); };
  const impsDe = (val, imps) => (imps || S.all('imprimantes')).filter(r => jetons(val).some(t => va(t, r)));
  P.encModeles = function () {
    const m = new Map();
    for (const r of S.all('imprimantes').slice().sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')))) {
      const k = modeleDe(r); if (!k) continue;
      if (!m.has(U.norm(k))) m.set(U.norm(k), { nom: k, imps: [] });
      m.get(U.norm(k)).imps.push(r);
    }
    return [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  };
  // Texte lisible de la colonne : les modèles, puis les codes ou modèles hors parc
  const resume = val => {
    const imps = S.all('imprimantes'), mods = [], autres = [];
    for (const t of jetons(val)) {
      const r = imps.filter(x => va(t, x));
      if (!r.length) { autres.push(t); continue; }
      for (const x of r) { const k = modeleDe(x) || x.code; if (!mods.some(m => m.k === k)) mods.push({ k, codes: [] }); const m = mods.find(z => z.k === k); if (!m.codes.includes(x.code)) m.codes.push(x.code); }
    }
    return { mods, autres };
  };
  const resumeTxt = val => { const r = resume(val); return r.mods.map(m => m.k + ' (' + m.codes.join(', ') + ')').concat(r.autres.map(a => a + ' (hors parc)')).join(' · '); };
  const pickerHtml = val => {
    const M = P.encModeles(), T = jetons(val);
    const coche = m => T.some(t => m.imps.some(r => va(t, r)));
    const connus = t => S.all('imprimantes').some(r => va(t, r));
    return `<div class="encm"><p class="help">Coche les modèles d’imprimante qui prennent cette cartouche. Toutes les imprimantes du modèle sont reliées, même celles ajoutées plus tard.</p>
      <div class="encm-l">${M.map((m, i) => `<label class="encm-r"><input type="checkbox" data-mod="${i}" ${coche(m) ? 'checked' : ''}><span><b>${esc(m.nom)}</b><small>${m.imps.map(r => esc(r.code + (r.emplacement ? ' · ' + r.emplacement : '') + (r.etat && r.etat !== 'Bon' ? ' · ' + r.etat : ''))).join(' — ')}</small></span></label>`).join('') || '<p class="muted">Aucune imprimante dans l’inventaire.</p>'}</div>
      <label class="fld full"><span>Autres modèles (pas encore dans l’inventaire), séparés par des virgules</span><input type="text" data-autres value="${esc(T.filter(t => !connus(t)).join(', '))}"></label></div>`;
  };
  const pickerVal = root => {
    const M = P.encModeles();
    const ch = [...root.querySelectorAll('[data-mod]')].filter(c => c.checked).map(c => M[Number(c.dataset.mod)].nom);
    const au = jetons((root.querySelector('[data-autres]') || {}).value);
    return [...new Set(ch.concat(au))].join(', ');
  };
  P.choisirModeles = async function (row) {
    let ov0 = null;
    const r = await UI.modal('Imprimantes compatibles · ' + (row.designation || row.reference || ''), pickerHtml(row.imprimantes), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; } });
    if (r !== 'ok' || !ov0) return;
    const v = pickerVal(ov0);
    if (memeLien(v, row.imprimantes) === false) await UI.act('Imprimantes compatibles', () => S.update('encres_cartouches', row.id, { imprimantes: v || null }), 'Imprimantes compatibles enregistrées');
    App.render();
  };
  // Même liaison (mêmes imprimantes et mêmes modèles hors parc) : on ne réécrit pas la case
  const memeLien = (a, b) => {
    const ia = impsDe(a).map(r => r.id).sort().join(','), ib = impsDe(b).map(r => r.id).sort().join(',');
    const imps = S.all('imprimantes');
    const ha = jetons(a).filter(t => !imps.some(r => va(t, r))).map(U.norm).sort().join('|'), hb = jetons(b).filter(t => !imps.some(r => va(t, r))).map(U.norm).sort().join('|');
    return ia === ib && ha === hb;
  };
  // Relier ou délier une imprimante (par son modèle) depuis sa fiche
  const lier = (cart, imp, oui1) => {
    const T = jetons(cart.imprimantes);
    if (oui1) { const k = modeleDe(imp) || imp.code; return T.some(t => va(t, imp)) ? T.join(', ') : T.concat([k]).join(', '); }
    return T.filter(t => !va(t, imp)).join(', ');
  };

  // ---------- Calcul : modèles, veille, commandes ----------
  const c0 = P.encresCalc;
  P.encresCalc = function () {
    const E = c0.apply(this, arguments);
    try {
      const off = etatsOff();
      const rows = E.imp.map(i => i.row);
      const parCode = new Map(E.imp.map(i => [up(i.code), i]));
      E.cart.forEach(c => { c.compat = impsDe(c.row.imprimantes, rows).map(r => up(r.code)); c.imps = c.compat.map(k => parCode.get(k)).filter(Boolean); });
      E.imp.forEach(i => {
        i.compat = E.cart.filter(c => c.compat.includes(up(i.code)));
        i.compatStock = i.compat.map(c => (c.row.designation || c.ref) + ' : ' + (c.statut === 'à saisir' ? '?' : f(c.stock))).join(' · ');
        i.veille = estVeille(i.row);
        i.inactif = off.includes(U.norm(i.row.etat || ''));
        if (i.inactif && i.maintStatut) i.maintStatut = i.veille ? 'en veille' : '';
        if (i.veille && !i.maintStatut) i.maintStatut = 'en veille';
      });
      E.cart.forEach(c => { c.dormante = c.imps.length > 0 && c.imps.every(i => i.inactif); });
      E.aCommanderTous = E.aCommander;
      E.aCommander = E.aCommander.filter(c => !c.dormante);
      E.dormantes = E.cart.filter(c => c.dormante && (c.statut === 'BAS' || c.statut === 'RUPTURE'));
      E.maintAFaire = E.imp.filter(i => i.maintStatut === 'EN RETARD' || i.maintStatut === 'bientôt');
      const an = String(E.mc || '').slice(0, 4);
      E.imp.forEach(i => {
        const so = i.sorties || [];
        i.qteAn = U.sum(so.filter(x => String(x.date || '').startsWith(an)).map(x => U.n0(x.quantite)));
        i.coutAn = U.sum(so.filter(x => String(x.date || '').startsWith(an)).map(x => U.n0(x.quantite) * E.prixDe(x)));
        const nv = i.compat.filter(c => c.statut !== 'à saisir').map(c => Math.max(0, Math.min(1, c.stock / Math.max(1, U.n0(c.row.seuil) * 2 || 2))));
        i.niveau = nv.length ? Math.min.apply(null, nv) : null;
        i.ton = i.veille || i.row.etat === 'Hors service' ? 'grey'
          : (estPanne(i.row) || i.panne || i.compat.some(c => c.statut === 'RUPTURE') || i.maintStatut === 'EN RETARD') ? 'red'
          : (i.compat.some(c => c.statut === 'BAS') || i.maintStatut === 'bientôt' || i.row.etat === 'Moyen, à suivre' || !i.compat.length) ? 'orange' : 'green';
      });
    } catch (e) { console.warn('encres v85', e); }
    return E;
  };
  const TONS = { red: 0, orange: 1, green: 2, blue: 3, grey: 4 };
  const tonCart = c => (c.dormante ? 'grey' : c.statut === 'RUPTURE' ? 'red' : c.statut === 'BAS' ? 'orange' : c.statut === 'à saisir' ? 'blue' : 'green');

  // ---------- Urgences : texte relié et panne d’après l’état ----------
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    const ev2 = e => {
      try {
        if (e && e.page === 'encres' && e.table === 'encres_cartouches' && C.encres) {
          const c = C.encres.cart.find(x => x.id === e.rowId);
          if (c && c.imps && c.imps.length) e.quoi += ' · pour ' + c.imps.map(i => i.code + (i.row.emplacement ? ' (' + i.row.emplacement + ')' : '')).join(', ');
        }
      } catch (er) { /* */ }
      return ev(e);
    };
    const args = [...arguments]; args[1] = ev2;
    if (ex0) ex0.apply(this, args);
    try {
      if (!oui('encres_panne_urgence')) return;
      const E = C.encres || P.encresCalc(T);
      for (const i of E.imp) if (estPanne(i.row) && !i.panne) ev({ date: T, quoi: 'Imprimante ' + i.code + ' ' + String(i.row.etat || '').toLowerCase() + (i.row.emplacement ? ' (' + i.row.emplacement + ')' : '') + ' : faire réparer ou mettre en veille', statut: 'à suivre', sujet: 'Encres et imprimantes', page: 'encres', table: 'imprimantes', rowId: i.id, ord: 142, bloc: 1 });
    } catch (e) { console.warn('urgences imprimantes', e); }
  };

  // ---------- Tableaux ----------
  const ci0 = CFG.imprimantes;
  CFG.imprimantes = function () {
    const cfg = ci0.apply(this, arguments);
    const et = cfg.columns.find(c => c.key === 'etat');
    if (et && Array.isArray(et.options) && !et.options.includes('En veille')) et.options = et.options.concat(['En veille']);
    const co = cfg.columns.find(c => c.key === 'code');
    if (co) { co.onClick = o => P.ficheImprimante(o.row.code); co.render = (o, v) => `<span class="enc-lien" title="Ouvrir la fiche">${esc(v || '')}</span>`; }
    const cp = cfg.columns.find(c => c.key === 'compat');
    if (cp) { cp.onClick = o => P.ficheImprimante(o.row.code, 'cart'); cp.render = o => (o.compat && o.compat.length ? esc(o.compatStock) : '<span class="t-orange">à relier</span>'); }
    const rc = cfg.rowClass;
    cfg.rowClass = o => [rc ? rc(o) : '', o.veille ? 'row-veille' : ''].join(' ');
    return cfg;
  };
  const cc0 = CFG.encresCartouches;
  CFG.encresCartouches = function () {
    const cfg = cc0.apply(this, arguments);
    cfg.columns = cfg.columns.filter(c => c.key !== 'confirme');
    const re = cfg.columns.find(c => c.key === 'reference');
    if (re) { re.onClick = o => P.ficheCartouche(o.ref); re.render = (o, v) => `<span class="enc-lien" title="Ouvrir la fiche">${esc(v || '')}</span>`; }
    const im = cfg.columns.find(c => c.key === 'imprimantes');
    if (im) { im.label = 'Modèles d’imprimante compatibles'; im.width = 260; im.onClick = o => P.choisirModeles(o.row); im.render = (o, v) => (v ? esc(resumeTxt(v)) : '<span class="t-orange">choisir les modèles</span>'); im.help = 'Clique pour choisir les modèles (plusieurs possibles)'; }
    const st = cfg.columns.find(c => c.key === 'statut');
    if (st) { st.get = o => (o.dormante && (o.statut === 'BAS' || o.statut === 'RUPTURE') ? 'EN VEILLE' : o.statut); }
    const rc = cfg.rowClass;
    cfg.rowClass = o => [rc ? rc(o) : '', o.dormante ? 'row-veille' : ''].join(' ');
    return cfg;
  };
  const tone0 = UI.tone;
  UI.tone = s => (s === 'En veille' || s === 'EN VEILLE' || s === 'en veille' ? 'grey' : tone0(s));
  // Boutons au bout des lignes : Fiche, Sortie, Panne, Entretien (un seul « Signaler une panne »)
  const g0 = UI.grid;
  UI.grid = function (container, cfg) {
    try {
      if (cfg && cfg.id === 'imprimantes' && App.page === 'encres') {
        const autres = (cfg.actions || []).filter(a => !/^(Panne|Sortie|Maintenance)$/.test(a.label));
        cfg = Object.assign({}, cfg, { actions: [
          { label: 'Fiche', icon: 'id-card', mapp: true, title: 'Ouvrir la fiche de l’imprimante : informations, cartouches, sorties, maintenance', run: o => P.ficheImprimante(o.row.code) },
          { label: 'Sortie', icon: 'droplet', title: 'Sortie d’encre pour cette imprimante', run: o => P.encresSortie(o.row.code) },
          { label: 'Panne', icon: 'triangle-alert', title: 'Signaler une panne', run: o => P.encresMaint(o.row.code, 'Panne signalée') },
          { label: 'Entretien', icon: 'wrench', title: 'Noter une maintenance ou un entretien', run: o => P.encresMaint(o.row.code) }
        ].concat(autres) });
      }
      if (cfg && cfg.id === 'encres_cartouches' && App.page === 'encres' && !(cfg.actions || []).some(a => a.label === 'Fiche')) {
        cfg = Object.assign({}, cfg, { actions: [{ label: 'Fiche', icon: 'id-card', title: 'Ouvrir la fiche de la cartouche', run: o => P.ficheCartouche(o.ref) }].concat(cfg.actions || []) });
      }
    } catch (e) { /* */ }
    return g0.call(this, container, cfg);
  };

  // ---------- Morceaux d’affichage ----------
  const couleurCls = c => 'col-' + U.norm(String(c.row.couleur || '')).replace(/[^a-z]+/g, '-');
  const jauge = (v, lib, txt) => (v === null || v === undefined ? '' : `<div class="ep-g enc-g" title="${esc(lib)}"><span class="enc-gl">${esc(lib)}</span><span class="ep-g-b"><i style="width:${Math.round(v * 100)}%"></i></span><b>${txt || Math.round(v * 100) + ' %'}</b></div>`);
  const dd = (t, v, cls) => `<div class="${cls || ''}"><dt>${esc(t)}</dt><dd>${v || '<span class="ep-na">—</span>'}</dd></div>`;
  const dateTxt = d => (d ? esc(U.fmtDate(typeof d === 'number' ? U.iso(d) : d)) : '');
  const maintTxt = i => {
    if (i.veille) return '<span class="ep-date">en veille</span>';
    if (i.prochaine === null) return '<span class="ep-date orange">à planifier</span>';
    const t = i.maintStatut === 'EN RETARD' ? 'red' : i.maintStatut === 'bientôt' ? 'orange' : '';
    return `<span class="ep-date ${t}">${i.maintStatut === 'EN RETARD' ? 'retard · ' : ''}${dateTxt(i.prochaine)}</span>`;
  };
  const inkBtn = c => `<button type="button" class="enc-ink k-${c.statut === 'OK' ? 'ok' : c.statut === 'RUPTURE' ? 'ko' : c.statut === 'BAS' ? 'bas' : 'na'}" data-cart="${esc(c.ref)}" title="${esc((c.row.designation || c.ref) + ' : ' + (c.statut === 'à saisir' ? 'stock à saisir' : f(c.stock) + ' en stock, seuil ' + f(c.row.seuil)))}"><i class="enc-col ${couleurCls(c)}"></i><span>${esc(c.row.designation || c.ref)}</span><b>${c.statut === 'à saisir' ? '?' : f(c.stock)}</b></button>`;
  const carteImp = (i, E) => {
    const r = i.row, mc = E.mc;
    const qm = i.qteMois ? i.qteMois(mc) : 0, cm = i.coutMois ? i.coutMois(mc) : 0;
    const etat = i.veille ? 'En veille' : (r.etat || '—');
    const alerte = i.panne ? `<div class="ep-bloc">${lu('triangle-alert')}<span>Panne depuis le ${dateTxt(i.panne.date)} : ${esc(i.panne.description || i.panne.type || '')}</span></div>`
      : estPanne(r) ? `<div class="ep-bloc">${lu('triangle-alert')}<span>${esc(r.etat)} : ses cartouches ne sont plus commandées</span></div>`
      : i.veille ? `<div class="ep-next">${lu('pause')}<span>En veille : ni commande d’encre ni rappel de maintenance</span></div>` : '';
    return `<article class="ep-card enc-card ton-${i.ton}" data-imp="${esc(r.code)}" tabindex="0" aria-label="${esc(r.code)}">
      <header><span class="ep-dot"></span><b class="ep-nom">${esc(r.code)}<small>${esc(modeleDe(r))}</small></b><span class="ep-st">${esc(etat)}</span></header>
      <div class="enc-meta"><span>${lu('map-pin')}${esc(r.emplacement || '—')}</span>${r.utilisateur ? `<span>${lu('user')}${esc(r.utilisateur)}</span>` : ''}${r.departement ? `<span>${lu('building-2')}${esc(r.departement)}</span>` : ''}${r.connexion ? `<span>${lu('network')}${esc(r.connexion)}</span>` : ''}</div>
      ${jauge(i.niveau, 'Encre', '')}
      <div class="enc-inks">${i.compat.length ? i.compat.map(inkBtn).join('') : `<button type="button" class="ep-next vide" data-lier="${esc(r.code)}">${lu('link')}<span>Relier ses cartouches</span></button>`}</div>
      <dl class="enc-dl">${dd('Prochaine maintenance', maintTxt(i))}${dd('Dernière cartouche', dateTxt(i.dernSortie) || 'aucune')}${dd('Sorties ce mois', (f(qm) || '0') + ' cart.' + (cm ? ' · ' + f(cm) + ' F' : ''))}${dd('Sorties cette année', (f(i.qteAn) || '0') + ' cart.' + (i.coutAn ? ' · ' + f(i.coutAn) + ' F' : ''))}${r.mise_service ? dd('Mise en service', dateTxt(r.mise_service)) : ''}${r.garantie ? dd('Garantie', /^\d{4}-/.test(r.garantie) ? dateTxt(r.garantie) : esc(r.garantie)) : ''}</dl>
      ${alerte}
      ${r.note ? `<div class="enc-note" title="${esc(r.note)}">${esc(r.note)}</div>` : ''}
      <footer><span class="enc-four">${r.fournisseur ? lu('truck') + esc(r.fournisseur) : ''}</span><div class="ep-btns">
        <button type="button" class="ep-b main" data-fiche="${esc(r.code)}" title="Ouvrir la fiche">${lu('id-card')} Fiche</button>
        <button type="button" class="ep-b" data-so="${esc(r.code)}" title="Sortie d’encre pour cette imprimante">${lu('droplet')} Sortie</button>
        <button type="button" class="ep-b ic" data-pa="${esc(r.code)}" title="Signaler une panne">${lu('triangle-alert')}</button>
        <button type="button" class="ep-b ic" data-ve="${esc(r.code)}" title="${i.veille ? 'Remettre en service' : 'Mettre en veille'}">${lu(i.veille ? 'play' : 'pause')}</button>
      </div></footer></article>`;
  };
  const carteCart = c => {
    const r = c.row, t = tonCart(c);
    const st = c.dormante && (c.statut === 'BAS' || c.statut === 'RUPTURE') ? 'En veille' : c.statut === 'à saisir' ? 'À saisir' : c.statut === 'OK' ? 'OK' : c.statut === 'BAS' ? 'Stock bas' : 'Rupture';
    const cible = Math.max(1, U.n0(r.seuil) * 2 || 2);
    const R = resume(r.imprimantes);
    return `<article class="ep-card enc-card enc-cart ton-${t}" data-cart="${esc(c.ref)}" tabindex="0" aria-label="${esc(r.designation || c.ref)}">
      <header><i class="enc-col big ${couleurCls(c)}"></i><b class="ep-nom">${esc(r.designation || c.ref)}<small>${esc([c.ref, r.couleur, r.techno].filter(Boolean).join(' · '))}</small></b><span class="ep-st">${esc(st)}</span></header>
      ${c.statut === 'à saisir' ? `<div class="ep-next">${lu('pencil')}<span>Stock de départ à saisir après inventaire</span></div>` : jauge(Math.min(1, Math.max(0, c.stock) / cible), 'Stock', f(c.stock) + ' / seuil ' + f(r.seuil))}
      ${(() => { const it = [['Conso / mois', c.moy3 ? U.fmtNum(Math.round(c.moy3 * 10) / 10) : ''], ['Couvre', c.couverture === null ? '' : U.fmtNum(Math.round(c.couverture * 10) / 10) + ' mois'], ['À commander', c.aCommander && !c.dormante ? '<b class="t-red">' + f(c.aCommander) + '</b>' : ''], ['Valeur du stock', c.valeur ? f(c.valeur) + ' F' : ''], ['Prix unitaire', r.prix ? f(r.prix) + ' F' : ''], ['Rendement', c.pagesMoy === null ? (r.rendement ? f(r.rendement) + ' pages annoncées' : '') : f(c.pagesMoy) + ' pages' + (c.rendementPct ? ' (' + Math.round(c.rendementPct * 100) + ' %)' : '')]].filter(x => x[1]); return it.length ? `<dl class="enc-dl">${it.map(x => dd(x[0], x[1])).join('')}</dl>` : ''; })()}
      <div class="enc-mods">${R.mods.length || R.autres.length ? R.mods.map(m => `<span class="enc-mod">${lu('printer')}<b>${esc(m.k)}</b>${m.codes.map(k => `<button type="button" data-imp2="${esc(k)}" title="Ouvrir la fiche de ${esc(k)}">${esc(k)}</button>`).join('')}</span>`).join('') + R.autres.map(a => `<span class="enc-mod hors">${esc(a)} · hors parc</span>`).join('') : `<button type="button" class="ep-next vide" data-mods="${esc(c.ref)}">${lu('link')}<span>Choisir les modèles d’imprimante</span></button>`}</div>
      <footer><span class="enc-four">${r.fournisseur ? lu('truck') + esc(r.fournisseur) : ''}</span><div class="ep-btns">
        <button type="button" class="ep-b main" data-fichec="${esc(c.ref)}">${lu('id-card')} Fiche</button>
        <button type="button" class="ep-b" data-in="${esc(c.ref)}" title="Enregistrer une réception">${lu('package-plus')} Entrée</button>
        <button type="button" class="ep-b ic" data-mods="${esc(c.ref)}" title="Modèles d’imprimante compatibles">${lu('link')}</button>
      </div></footer></article>`;
  };

  // ---------- Vue d’ensemble ----------
  const st = { q: '', f: 'tous' };
  const FILTRES = [
    ['tous', 'Tout', () => true, () => true],
    ['traiter', 'À traiter', i => i.ton === 'red' || i.ton === 'orange', c => ['red', 'orange'].includes(tonCart(c))],
    ['commander', 'À commander', i => i.compat.some(c => !c.dormante && (c.statut === 'BAS' || c.statut === 'RUPTURE')), c => !c.dormante && (c.statut === 'BAS' || c.statut === 'RUPTURE')],
    ['maint', 'Maintenance', i => i.maintStatut === 'EN RETARD' || i.maintStatut === 'bientôt' || i.maintStatut === 'à planifier', () => false],
    ['panne', 'En panne', i => !!i.panne || estPanne(i.row), () => false],
    ['veille', 'En veille ou hors service', i => i.ton === 'grey', c => c.dormante]
  ];
  const vueHtml = E => {
    const q = U.norm(st.q || '');
    const F = FILTRES.find(x => x[0] === st.f) || FILTRES[0];
    const txtI = i => U.norm([i.code, modeleDe(i.row), i.row.emplacement, i.row.utilisateur, i.row.departement, i.row.etat, i.row.fournisseur, i.compat.map(c => c.ref + ' ' + (c.row.designation || '')).join(' ')].join(' '));
    const txtC = c => U.norm([c.ref, c.row.designation, c.row.couleur, c.row.fournisseur, resumeTxt(c.row.imprimantes)].join(' '));
    const I = E.imp.filter(i => F[2](i) && (!q || txtI(i).includes(q))).sort((a, b) => TONS[a.ton] - TONS[b.ton] || String(a.code).localeCompare(String(b.code)));
    const Cc = oui('encres_vue_cartouches') ? E.cart.filter(c => F[3](c) && (!q || txtC(c).includes(q))).sort((a, b) => TONS[tonCart(a)] - TONS[tonCart(b)] || String(a.row.designation || a.ref).localeCompare(String(b.row.designation || b.ref), 'fr')) : [];
    const actives = I.filter(i => i.ton !== 'grey'), dormies = I.filter(i => i.ton === 'grey');
    const nb = k => { const z = FILTRES.find(x => x[0] === k); return E.imp.filter(z[2]).length + (oui('encres_vue_cartouches') && k !== 'tous' ? E.cart.filter(z[3]).length : 0); };
    const grp = (titre, ton, n) => `<div class="ep-grp-h ton-${ton}" role="heading"><span class="ep-dot"></span><b>${esc(titre)}</b><i>${n}</i></div>`;
    return `<div class="ep-bar enc-bar"><label class="ep-q">${lu('search')}<input type="search" data-encq placeholder="Imprimante, modèle, bureau, cartouche…" value="${esc(st.q)}"></label>
        <div class="ep-chips">${FILTRES.map(z => `<button type="button" class="ep-chip ${st.f === z[0] ? 'on' : ''}" data-encf="${z[0]}">${esc(z[1])}${z[0] === 'tous' ? '' : ` <b>${nb(z[0])}</b>`}</button>`).join('')}</div>
        <span class="grow"></span>${E.aCommander.length ? `<button type="button" class="btn primary" data-enccmd>${lu('shopping-cart')} Commander (${E.aCommander.length})</button>` : ''}<button type="button" class="btn" data-encrap>${lu('printer')} Rapport par imprimante</button></div>
      ${grp('Imprimantes', 'blue', actives.length)}
      ${actives.length ? `<div class="ep-grid enc-gridx">${actives.map(i => carteImp(i, E)).join('')}</div>` : `<div class="ep-zero">${lu('search-x')}<b>Aucune imprimante ne correspond</b><span>Efface la recherche ou choisis « Tout ».</span></div>`}
      ${dormies.length ? grp('En veille ou hors service', 'grey', dormies.length) + `<div class="ep-grid enc-gridx">${dormies.map(i => carteImp(i, E)).join('')}</div>` : ''}
      ${Cc.length ? grp('Cartouches et toners', 'orange', Cc.length) + `<div class="ep-grid enc-gridx">${Cc.map(carteCart).join('')}</div>` : ''}`;
  };
  const brancherVue = (box, E) => {
    const on = (sel, fn) => box.querySelectorAll(sel).forEach(b => { b.onclick = e => { e.stopPropagation(); fn(b); }; });
    on('[data-fiche]', b => P.ficheImprimante(b.dataset.fiche));
    on('[data-so]', b => P.encresSortie(b.dataset.so));
    on('[data-pa]', b => P.encresMaint(b.dataset.pa, 'Panne signalée'));
    on('[data-ve]', b => P.encVeille(b.dataset.ve));
    on('[data-lier]', b => P.ficheImprimante(b.dataset.lier, 'cart'));
    on('.enc-ink[data-cart]', b => P.ficheCartouche(b.dataset.cart));
    on('[data-imp2]', b => P.ficheImprimante(b.dataset.imp2));
    on('[data-fichec]', b => P.ficheCartouche(b.dataset.fichec));
    on('[data-in]', b => P.encresEntree(b.dataset.in));
    on('[data-mods]', b => { const r = S.all('encres_cartouches').find(x => String(x.reference || '').trim() === b.dataset.mods); if (r) P.choisirModeles(r); });
    on('[data-encrap]', () => P.encresRapportImp());
    on('[data-enccmd]', () => P.encresCommander());
    on('[data-encf]', b => { st.f = b.dataset.encf; redessiner(box); });
    const qi = box.querySelector('[data-encq]');
    if (qi) qi.oninput = () => { st.q = qi.value; const pos = qi.selectionStart; redessiner(box); const q2 = box.querySelector('[data-encq]'); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
    box.querySelectorAll('.enc-card[data-imp]').forEach(c => { c.onclick = () => P.ficheImprimante(c.dataset.imp); c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) P.ficheImprimante(c.dataset.imp); }; });
    box.querySelectorAll('.enc-card[data-cart]').forEach(c => { c.onclick = () => P.ficheCartouche(c.dataset.cart); c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) P.ficheCartouche(c.dataset.cart); }; });
  };
  const redessiner = box => { const E = P.encresCalc(); box.innerHTML = vueHtml(E); brancherVue(box, E); };

  const e0 = P.encres;
  P.encres = function (el, C) {
    const out = e0.apply(this, arguments);
    try {
      if ((P.encTab || 'vue') !== 'vue' || !oui('encres_vue_cartes')) return out;
      const body = el.querySelector('.tab-body'); if (!body) return out;
      const vieux = body.querySelector('.enc-grid'); const carte = vieux && vieux.closest('.card'); if (carte) carte.remove();
      const li = body.querySelector('[data-cart2]'); if (li && li.closest('li')) li.closest('li').remove();
      const fa = body.querySelector('.enc-faire ul.pv-todo'); if (fa && !fa.children.length) fa.outerHTML = '<p class="muted">Rien à faire : stock suffisant, maintenances à jour.</p>';
      const box = document.createElement('div'); box.className = 'ep enc-ep';
      body.insertBefore(box, body.firstChild);
      redessiner(box);
      const E = C && C.encres ? C.encres : P.encresCalc();
      if (E.dormantes && E.dormantes.length) {
        const c1 = body.querySelector('.enc-faire .card-b');
        if (c1) c1.insertAdjacentHTML('beforeend', `<p class="help enc-dorm">${lu('pause')} Non commandées car leurs imprimantes sont en veille, en panne ou hors service : ${E.dormantes.map(c => esc(c.row.designation || c.ref)).join(', ')}.</p>`);
      }
    } catch (e) { console.warn('encres vue v85', e); }
    return out;
  };
  // Bouton « Rapport par imprimante » en haut de la page ; sous-titre choisi par l’utilisateur (18/11 12h45)
  const SOUS_DEF = 'Stock des cartouches centralisé chez l’AD (procédure impressions, articles 8 et 10).';
  par('encres_sous_titre', 'Encres : texte sous le titre de la page', SOUS_DEF);
  const h0 = P.head;
  P.head = function (el, titre, sous, btns) {
    if (titre === 'Encres et imprimantes' && Array.isArray(btns) && !btns.some(b => /par imprimante/.test(b.label))) btns = btns.concat([{ label: '🖨 Rapport par imprimante', run: () => P.encresRapportImp() }]);
    if (titre === 'Encres et imprimantes') sous = S.param('encres_sous_titre', SOUS_DEF) || sous;
    return h0.call(this, el, titre, sous, btns);
  };

  // ---------- Veille ----------
  P.encVeille = async function (code) {
    const r = S.all('imprimantes').find(x => up(x.code) === up(code)); if (!r) return;
    if (estVeille(r)) await UI.act('Imprimante remise en service', () => S.update('imprimantes', r.id, { etat: 'Bon' }), r.code + ' remise en service');
    else await UI.act('Imprimante en veille', () => S.update('imprimantes', r.id, { etat: 'En veille' }), r.code + ' en veille : ses cartouches ne sont plus commandées');
    App.render();
  };

  // ---------- Fiches ----------
  const ETATS = ['Bon', 'Moyen, à suivre', 'En panne', 'En réparation', 'En veille', 'Hors service'];
  const onglets = (L1, actif) => `<div class="pf-tabs enc-tabs" role="tablist">${L1.map(([k, l, n]) => `<button type="button" role="tab" class="pf-tab ${k === actif ? 'on' : ''}" data-encp="${k}">${esc(l)}${n ? ` <small>${n}</small>` : ''}</button>`).join('')}</div>`;
  const panneaux = (ov, actif) => {
    const montre = k => { ov.querySelectorAll('[data-encp]').forEach(b => b.classList.toggle('on', b.dataset.encp === k)); ov.querySelectorAll('[data-pan]').forEach(p => { p.hidden = p.dataset.pan !== k; }); };
    ov.querySelectorAll('[data-encp]').forEach(b => { b.onclick = () => montre(b.dataset.encp); });
    montre(actif);
  };
  const tableau = (tetes, lignes, vide) => `<div class="enc-tw"><table class="enc-tb"><thead><tr>${tetes.map(t => `<th${/^(Qté|Coût|Montant|Quantité)/.test(t) ? ' class="r"' : ''}>${esc(t)}</th>`).join('')}</tr></thead><tbody>${lignes.length ? lignes.join('') : `<tr><td colspan="${tetes.length}" class="muted">${esc(vide)}</td></tr>`}</tbody></table></div>`;
  const kpi = (l, v, s, t) => `<div class="encf-k ${t ? 'ton-' + t : ''}"><span>${esc(l)}</span><b>${v}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`;
  const champsImp = r => [
    { key: 'code', label: 'Code', value: r.code, required: true },
    { key: 'etat', label: 'État', type: 'select', options: ETATS, value: r.etat || 'Bon' },
    { key: 'marque', label: 'Marque', value: r.marque, list: ['HP', 'Canon', 'Epson', 'Brother', 'Kyocera'] },
    { key: 'modele', label: 'Modèle', value: r.modele, list: [...new Set(S.all('imprimantes').map(x => x.modele).filter(Boolean))] },
    { key: 'emplacement', label: 'Emplacement', value: r.emplacement, list: [...new Set(S.all('imprimantes').map(x => x.emplacement).filter(Boolean))] },
    { key: 'utilisateur', label: 'Utilisateur', value: r.utilisateur },
    { key: 'departement', label: 'Unité', value: r.departement, list: [...new Set(S.all('imprimantes').map(x => x.departement).filter(Boolean))] },
    { key: 'connexion', label: 'Connexion', type: 'select', options: ['Locale', 'Réseau'], value: r.connexion || '' },
    { key: 'mise_service', label: 'Mise en service', type: 'date', value: r.mise_service || '' },
    { key: 'garantie', label: 'Garantie jusqu’au', type: 'date', value: /^\d{4}-\d{2}-\d{2}$/.test(r.garantie || '') ? r.garantie : '' },
    { key: 'derniere_maint', label: 'Dernière maintenance', type: 'date', value: r.derniere_maint || '' },
    { key: 'periodicite_maint', label: 'Maintenance tous les (jours, vide = réglage)', type: 'number', value: r.periodicite_maint },
    { key: 'fournisseur', label: 'Fournisseur', value: r.fournisseur, list: P.prestNames ? P.prestNames() : [] },
    { key: 'note', label: 'Note', type: 'textarea', value: r.note }
  ];
  const diff = (r, v, keys) => { const p = {}; for (const k of keys) { const a = v[k] === undefined ? undefined : v[k]; if (a === undefined) continue; const b = r[k] === undefined || r[k] === '' ? null : r[k]; if (String(a === null ? '' : a) !== String(b === null ? '' : b)) p[k] = a; } return p; };

  P.ficheImprimante = async function (code, onglet) {
    const E = P.encresCalc();
    const i = E.imp.find(x => up(x.code) === up(code)); if (!i) { UI.toast('Imprimante introuvable : ' + code, 'err'); return; }
    const r = i.row;
    const SO = (i.sorties || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const MT = S.all('imprimantes_maint').filter(m => up(m.imprimante) === up(r.code)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const garantie = !/^\d{4}-\d{2}-\d{2}$/.test(r.garantie || '') && r.garantie ? `<p class="help">Garantie notée : ${esc(r.garantie)}</p>` : '';
    const html = `<div class="encf ton-${i.ton}">
      <div class="encf-hero"><span class="ep-dot"></span><div class="encf-t"><b>${esc(r.code)} · ${esc(modeleDe(r) || 'modèle à préciser')}</b><span>${esc([r.emplacement, r.utilisateur, r.departement, r.connexion].filter(Boolean).join(' · ') || 'Emplacement à préciser')}</span></div><span class="ep-st">${esc(i.veille ? 'En veille' : r.etat || '—')}</span></div>
      <div class="encf-ks">${kpi('Encre', i.niveau === null ? '—' : Math.round(i.niveau * 100) + ' %', i.compat.length + ' cartouche(s) reliée(s)', i.niveau === null ? '' : i.niveau <= 0 ? 'red' : i.niveau < .5 ? 'orange' : 'green')}${kpi('Sorties cette année', f(i.qteAn) || '0', i.coutAn ? f(i.coutAn) + ' FCFA' : '')}${kpi('Prochaine maintenance', i.veille ? 'en veille' : i.prochaine === null ? 'à planifier' : dateTxt(i.prochaine), i.dern ? 'dernière le ' + U.fmtDate(i.dern) : '', i.maintStatut === 'EN RETARD' ? 'red' : i.maintStatut === 'bientôt' ? 'orange' : '')}${kpi('Pannes et interventions', String(MT.length), MT.filter(m => m.statut !== 'Fait').length + ' en cours', MT.some(m => m.statut !== 'Fait' && /panne|r[ée]par/i.test(m.type || '')) ? 'red' : '')}</div>
      ${onglets([['info', 'Informations'], ['cart', 'Cartouches', i.compat.length], ['so', 'Sorties d’encre', SO.length], ['mt', 'Maintenance et pannes', MT.length]], onglet || 'info')}
      <div data-pan="info">${UI.formHtml(champsImp(r))}${garantie}</div>
      <div data-pan="cart" hidden><p class="help">Coche les cartouches que prend cette imprimante. Le lien se fait par modèle : <b>${esc(modeleDe(r) || r.code)}</b>${P.encModeles().find(m => U.norm(m.nom) === U.norm(modeleDe(r))) && P.encModeles().find(m => U.norm(m.nom) === U.norm(modeleDe(r))).imps.length > 1 ? ' (toutes les imprimantes de ce modèle)' : ''}.</p>
        <div class="encm-l">${E.cart.map(c => `<label class="encm-r"><input type="checkbox" data-lien="${esc(c.ref)}" ${c.compat.includes(up(r.code)) ? 'checked' : ''}><span><b><i class="enc-col ${couleurCls(c)}"></i>${esc(c.row.designation || c.ref)}</b><small>${esc(c.ref)} · stock ${c.statut === 'à saisir' ? 'à saisir' : f(c.stock)} · ${esc(resumeTxt(c.row.imprimantes) || 'aucun modèle')}</small></span><button type="button" class="linkbtn" data-oc="${esc(c.ref)}">fiche</button></label>`).join('') || '<p class="muted">Aucune cartouche enregistrée.</p>'}</div></div>
      <div data-pan="so" hidden><div class="toolbar"><button type="button" class="btn" data-act="sortie">${lu('droplet')} Nouvelle sortie</button></div>${tableau(['Date', 'Cartouche', 'Qté', 'Coût (FCFA)', 'Demandeur', 'Compteur'], SO.map(m => `<tr><td>${dateTxt(m.date)}</td><td>${esc(m.cartouche || '')}</td><td class="r">${f(m.quantite)}</td><td class="r">${f(U.n0(m.quantite) * E.prixDe(m))}</td><td>${esc([m.demandeur, m.unite].filter(Boolean).join(' · '))}</td><td>${f(m.compteur)}</td></tr>`), 'Aucune sortie d’encre pour cette imprimante.')}</div>
      <div data-pan="mt" hidden><div class="toolbar"><button type="button" class="btn" data-act="panne">${lu('triangle-alert')} Signaler une panne</button><button type="button" class="btn" data-act="maint">${lu('wrench')} Noter une maintenance</button><button type="button" class="btn" data-act="vie">${lu('file-text')} Fiche de vie</button><button type="button" class="btn" data-act="mtpage">${lu('arrow-right')} Maintenance et travaux</button></div>${tableau(['Date', 'Type', 'Description', 'Prestataire', 'Coût (FCFA)', 'Statut'], MT.map(m => `<tr class="${m.statut !== 'Fait' ? 'enc-ouvert' : ''}"><td>${dateTxt(m.date)}</td><td>${esc(m.type || '')}</td><td>${esc(m.description || '')}</td><td>${esc(m.prestataire || '')}</td><td class="r">${f(m.cout)}</td><td>${UI.chip ? UI.chip(m.statut || '') : esc(m.statut || '')}</td></tr>`), 'Aucune maintenance ni panne notée.')}</div>
    </div>`;
    let ov0 = null, apres = null;
    const res = await UI.modal('Imprimante · ' + r.code, html, [
      { label: 'Fermer', value: null },
      { label: '🖨 Rapport', value: 'rap' },
      { label: i.veille ? 'Remettre en service' : 'Mettre en veille', value: 'veille' },
      { label: 'Enregistrer', value: 'ok', primary: true }
    ], { wide: true, onOpen: ov => {
      ov0 = ov; const mo = ov.querySelector('.modal'); if (mo) mo.classList.add('pf-modal', 'encf-modal');
      panneaux(ov, onglet || 'info');
      const pb = () => [...ov.querySelectorAll('.modal-f .btn.primary')].pop();
      ov.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => { apres = b.dataset.act; pb().click(); }; });
      ov.querySelectorAll('[data-oc]').forEach(b => { b.onclick = e => { e.preventDefault(); apres = 'c:' + b.dataset.oc; pb().click(); }; });
    } });
    if (!res || !ov0) { App.render(); return; }
    // enregistrer ce qui a changé (informations et cartouches)
    const v = UI.readForm(ov0.querySelector('[data-pan="info"]'));
    if (res === 'veille') v.etat = i.veille ? 'Bon' : 'En veille';
    if (!v.code) v.code = r.code;
    if (up(v.code) !== up(r.code) && S.all('imprimantes').some(x => x.id !== r.id && up(x.code) === up(v.code))) { UI.toast('Le code ' + v.code + ' existe déjà', 'err'); return P.ficheImprimante(r.code, 'info'); }
    const patch = diff(r, v, ['code', 'etat', 'marque', 'modele', 'emplacement', 'utilisateur', 'departement', 'connexion', 'mise_service', 'garantie', 'derniere_maint', 'periodicite_maint', 'fournisseur', 'note']);
    if (patch.garantie === null && r.garantie && !/^\d{4}-\d{2}-\d{2}$/.test(r.garantie)) delete patch.garantie;
    const liens = [...ov0.querySelectorAll('[data-lien]')].map(c => ({ ref: c.dataset.lien, on: c.checked }));
    await UI.act('Fiche de l’imprimante ' + r.code, async () => {
      if (Object.keys(patch).length) await S.update('imprimantes', r.id, patch);
      const r2 = Object.assign({}, r, patch);
      for (const l of liens) {
        const c = E.cart.find(x => x.ref === l.ref); if (!c) continue;
        const avant = c.compat.includes(up(r.code)); if (avant === l.on) continue;
        await S.update('encres_cartouches', c.id, { imprimantes: lier(c.row, l.on ? r2 : r, l.on) || null });
      }
      // le code a changé : les mouvements et maintenances suivent
      if (patch.code) {
        for (const m of S.all('encres_mouvements').filter(x => up(x.imprimante) === up(r.code))) await S.update('encres_mouvements', m.id, { imprimante: patch.code });
        for (const m of S.all('imprimantes_maint').filter(x => up(x.imprimante) === up(r.code))) await S.update('imprimantes_maint', m.id, { imprimante: patch.code });
        for (const c of S.all('encres_cartouches').filter(x => jetons(x.imprimantes).some(t => up(t) === up(r.code)))) await S.update('encres_cartouches', c.id, { imprimantes: jetons(c.imprimantes).map(t => (up(t) === up(r.code) ? patch.code : t)).join(', ') });
      }
    }, 'Fiche de l’imprimante enregistrée');
    const cd = patch.code || r.code;
    if (res === 'rap') return P.encresRapportImp([cd]);
    if (apres === 'sortie') { await P.encresSortie(cd); return P.ficheImprimante(cd, 'so'); }
    if (apres === 'panne') { await P.encresMaint(cd, 'Panne signalée'); return P.ficheImprimante(cd, 'mt'); }
    if (apres === 'maint') { await P.encresMaint(cd); return P.ficheImprimante(cd, 'mt'); }
    if (apres === 'vie' && P.ficheVieAppareilHtml) { const rr = S.all('imprimantes').find(x => up(x.code) === up(cd)); UI.printDoc('Fiche de vie', P.ficheVieAppareilHtml('imprimante', rr), true); const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; } return; }
    if (apres === 'mtpage') { App.go('maintenance'); return; }
    if (apres && apres.startsWith('c:')) return P.ficheCartouche(apres.slice(2));
    App.render();
  };

  P.ficheCartouche = async function (ref, onglet) {
    const E = P.encresCalc();
    const c = E.cart.find(x => x.ref === String(ref || '').trim()); if (!c) { UI.toast('Cartouche introuvable : ' + ref, 'err'); return; }
    const r = c.row, t = tonCart(c);
    const MV = E.MV.filter(m => String(m.cartouche || '').trim() === c.ref).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const BCS = P.encresBCs ? P.encresBCs(c) : [];
    const champs = [
      { key: 'reference', label: 'Référence', value: r.reference, required: true },
      { key: 'designation', label: 'Désignation', value: r.designation },
      { key: 'couleur', label: 'Couleur', type: 'select', options: ['Noir', 'Cyan', 'Magenta', 'Jaune', 'Trois couleurs', 'Tambour', 'Autre'], value: r.couleur || '' },
      { key: 'techno', label: 'Type', type: 'select', options: ['Jet d’encre', 'Toner laser', 'Tambour', 'Autre'], value: r.techno || '' },
      { key: 'stock_initial', label: 'Stock de départ', type: 'number', value: r.stock_initial },
      { key: 'seuil', label: 'Seuil d’alerte', type: 'number', value: r.seuil },
      { key: 'prix', label: 'Prix unitaire (FCFA)', type: 'money', value: r.prix },
      { key: 'rendement', label: 'Rendement annoncé (pages)', type: 'number', value: r.rendement },
      { key: 'fournisseur', label: 'Fournisseur', value: r.fournisseur, list: P.prestNames ? P.prestNames() : [] },
      { key: 'note', label: 'Note', type: 'textarea', value: r.note }
    ];
    const html = `<div class="encf ton-${t}">
      <div class="encf-hero"><span class="ep-dot"></span><i class="enc-col big ${couleurCls(c)}"></i><div class="encf-t"><b>${esc(r.designation || c.ref)}</b><span>${esc([c.ref, r.couleur, r.techno].filter(Boolean).join(' · '))}</span></div><span class="ep-st">${esc(c.dormante && c.statut !== 'OK' ? 'En veille' : c.statut)}</span></div>
      <div class="encf-ks">${kpi('Stock', c.statut === 'à saisir' ? 'à saisir' : f(c.stock), 'seuil ' + (f(r.seuil) || '0'), t === 'grey' ? '' : t)}${kpi('Conso / mois', c.moy3 ? U.fmtNum(Math.round(c.moy3 * 10) / 10) : '0', c.couverture === null ? '' : 'couvre ' + U.fmtNum(Math.round(c.couverture * 10) / 10) + ' mois')}${kpi('À commander', c.dormante ? '—' : f(c.aCommander) || '0', c.dormante ? 'imprimantes en veille' : '', c.aCommander && !c.dormante ? 'red' : '')}${kpi('Valeur du stock', f(c.valeur) || '0', 'FCFA')}</div>
      ${onglets([['info', 'Informations'], ['imp', 'Imprimantes compatibles', c.imps.length], ['mv', 'Entrées, sorties et commandes', MV.length + BCS.length]], onglet || 'info')}
      <div data-pan="info">${UI.formHtml(champs)}</div>
      <div data-pan="imp" hidden>${pickerHtml(r.imprimantes)}${c.imps.length ? `<div class="enc-mods">${c.imps.map(i => `<span class="enc-mod">${lu('printer')}<b>${esc(i.code)}</b><button type="button" data-oi="${esc(i.code)}">${esc([modeleDe(i.row), i.row.emplacement].filter(Boolean).join(' · ') || 'fiche')}</button></span>`).join('')}</div>` : ''}</div>
      <div data-pan="mv" hidden><div class="toolbar"><button type="button" class="btn" data-act="entree">${lu('package-plus')} Entrée</button><button type="button" class="btn" data-act="sortie">${lu('droplet')} Sortie</button><button type="button" class="btn" data-act="cmd">${lu('shopping-cart')} Commander</button></div>${BCS.length ? '<h4 class="encf-h4">Bons de commande</h4>' + tableau(['N° BC', 'Date', 'Fournisseur', 'Quantité', 'Étape'], BCS.map(x => `<tr><td><b>${esc(x.bc.numero || '')}</b></td><td>${dateTxt(x.bc.date_doc)}</td><td>${esc(x.bc.prestataire || '')}</td><td class="r">${f(U.num(x.qte))}</td><td>${esc(x.etape || '')}</td></tr>`), '') + '<h4 class="encf-h4">Entrées et sorties</h4>' : ''}${tableau(['Date', 'Sens', 'Quantité', 'Imprimante', 'Détail'], MV.map(m => `<tr><td>${dateTxt(m.date)}</td><td>${esc(m.sens || '')}</td><td class="r">${f(m.quantite)}</td><td>${m.imprimante ? `<button type="button" class="linkbtn" data-oi="${esc(m.imprimante)}">${esc(m.imprimante)}</button>` : ''}</td><td>${esc([m.demandeur, m.fournisseur, m.bc ? 'BC ' + m.bc : ''].filter(Boolean).join(' · '))}</td></tr>`), 'Aucun mouvement.')}</div>
    </div>`;
    let ov0 = null, apres = null;
    const res = await UI.modal('Cartouche · ' + (r.designation || c.ref), html, [{ label: 'Fermer', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { wide: true, onOpen: ov => {
      ov0 = ov; const mo = ov.querySelector('.modal'); if (mo) mo.classList.add('pf-modal', 'encf-modal');
      panneaux(ov, onglet || 'info');
      const pb = () => [...ov.querySelectorAll('.modal-f .btn.primary')].pop();
      ov.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => { apres = b.dataset.act; pb().click(); }; });
      ov.querySelectorAll('[data-oi]').forEach(b => { b.onclick = e => { e.preventDefault(); apres = 'i:' + b.dataset.oi; pb().click(); }; });
    } });
    if (!res || !ov0) { App.render(); return; }
    const v = UI.readForm(ov0.querySelector('[data-pan="info"]'));
    if (!v.reference) v.reference = r.reference;
    if (String(v.reference).trim() !== c.ref && S.all('encres_cartouches').some(x => x.id !== r.id && String(x.reference || '').trim() === String(v.reference).trim())) { UI.toast('La référence ' + v.reference + ' existe déjà', 'err'); return P.ficheCartouche(c.ref); }
    const patch = diff(r, v, ['reference', 'designation', 'couleur', 'techno', 'stock_initial', 'seuil', 'prix', 'rendement', 'fournisseur', 'note']);
    const mods = pickerVal(ov0.querySelector('[data-pan="imp"]'));
    if (memeLien(mods, r.imprimantes) === false) patch.imprimantes = mods || null;
    if (Object.keys(patch).length) await UI.act('Fiche de la cartouche ' + c.ref, async () => {
      await S.update('encres_cartouches', r.id, patch);
      if (patch.reference) for (const m of S.all('encres_mouvements').filter(x => String(x.cartouche || '').trim() === c.ref)) await S.update('encres_mouvements', m.id, { cartouche: String(patch.reference).trim() });
    }, 'Fiche de la cartouche enregistrée');
    const rf = patch.reference ? String(patch.reference).trim() : c.ref;
    if (apres === 'cmd') return P.encresCommander([rf]);
    if (apres === 'entree') { await P.encresEntree(rf); return P.ficheCartouche(rf, 'mv'); }
    if (apres === 'sortie') { await P.encresSortie(c.imps.length === 1 ? c.imps[0].code : ''); return P.ficheCartouche(rf, 'mv'); }
    if (apres && apres.startsWith('i:')) return P.ficheImprimante(apres.slice(2));
    App.render();
  };

  // ---------- Rapport par imprimante (style « Avancement des projets ») ----------
  const TON = { red: '#dc1d24', orange: '#f0a030', green: '#3aa55b', grey: '#9aa0a6', blue: '#2f5597' };
  const LIB = { red: 'À traiter', orange: 'À surveiller', green: 'En ordre', grey: 'En veille / hors service', blue: 'À compléter' };
  const pc = v => (v === null || v === undefined ? '—' : Math.round(v * 100) + ' %');
  const barre = (v, c) => (v === null || v === undefined ? '<span class="pa-pc">—</span>' : `<span class="pa-bar"><i style="width:${Math.max(0, Math.min(100, Math.round(v * 100)))}%;background:${c}"></i></span><b class="pa-pc">${pc(v)}</b>`);
  const dot = t => `<span class="sp-dot" style="background:${TON[t]}"></span>${LIB[t]}`;
  const points = i => {
    const p = [];
    if (i.panne) p.push('Panne depuis le ' + U.fmtDate(i.panne.date) + ' : ' + (i.panne.description || i.panne.type || ''));
    else if (estPanne(i.row)) p.push(i.row.etat);
    i.compat.filter(c => !c.dormante && (c.statut === 'RUPTURE' || c.statut === 'BAS')).forEach(c => p.push((c.statut === 'RUPTURE' ? 'Rupture' : 'Stock bas') + ' : ' + (c.row.designation || c.ref) + ' (' + f(c.stock) + ')' + (c.aCommander ? ', commander ' + f(c.aCommander) : '')));
    if (i.maintStatut === 'EN RETARD') p.push('Maintenance en retard depuis le ' + U.fmtDate(U.iso(i.prochaine)));
    else if (i.maintStatut === 'bientôt') p.push('Maintenance prévue le ' + U.fmtDate(U.iso(i.prochaine)));
    else if (i.maintStatut === 'à planifier') p.push('Maintenance à planifier (aucune date)');
    if (!i.compat.length) p.push('Cartouches à relier');
    return p;
  };
  P.encresRapportImpHtml = function (codes, detail) {
    const O = P.syOutils, E = P.encresCalc(), an = String(E.mc).slice(0, 4);
    const I = E.imp.filter(i => !codes || codes.map(up).includes(up(i.code))).sort((a, b) => TONS[a.ton] - TONS[b.ton] || String(a.code).localeCompare(String(b.code)));
    const nb = t => I.filter(i => i.ton === t).length;
    const qte = U.sum(I.map(i => i.qteAn || 0)), cout = U.sum(I.map(i => i.coutAn || 0));
    const aT = I.filter(i => points(i).length && i.ton !== 'grey');
    let h = `<div class="sy pa">
      ${O.entete(I.length === 1 ? 'FICHE IMPRIMANTE · ' + esc(I[0].code) : 'RAPPORT PAR IMPRIMANTE', 'Situation au ' + esc(U.fmtDate(U.iso(U.todayReal()))) + ' · ' + I.length + ' imprimante(s) · sorties et coûts de ' + an)}
      <div class="sy-ks sy-auto">${O.carte('Imprimantes', I.length, I.filter(i => i.row.connexion === 'Réseau').length + ' en réseau', 'main')}${O.carte('En ordre', nb('green'), '', 'green')}${O.carte('À traiter', nb('red') + nb('orange'), nb('red') + ' urgente(s)', nb('red') ? 'red' : nb('orange') ? 'orange' : 'green')}${O.carte('En veille ou hors service', nb('grey'), 'pas de commande d’encre', '')}${O.carte('Cartouches sorties', f(qte) || '0', an, '')}${O.carte('Coût de l’encre', f(cout) || '0', 'FCFA · ' + an, '')}</div>
      <h2>1. Vue d’ensemble</h2>
      <table class="sy-tb pa-tb"><thead><tr><th class="pa-n">N°</th><th>Imprimante</th><th>Emplacement</th><th>État</th><th class="pa-av">Encre</th><th class="r">Sorties ${an}</th><th class="r">Coût (FCFA)</th><th class="pa-d">Prochaine maintenance</th></tr></thead><tbody>
      ${I.map((i, k) => `<tr><td class="pa-n">${k + 1}</td><td><b>${esc(i.code)}</b><br><small>${esc(modeleDe(i.row))}</small></td><td>${esc(i.row.emplacement || '')}</td><td class="pa-et">${dot(i.ton)}<br><small>${esc(i.veille ? 'En veille' : i.row.etat || '')}</small></td><td class="pa-av">${barre(i.niveau, TON[i.ton])}</td><td class="r">${f(i.qteAn) || '0'}</td><td class="r">${f(i.coutAn) || '0'}</td><td class="pa-d">${i.veille ? 'en veille' : i.prochaine === null ? 'à planifier' : esc(U.fmtDate(U.iso(i.prochaine)))}</td></tr>`).join('')}
      </tbody></table>
      <p class="sy-note">Encre = niveau de la cartouche la plus basse de l’imprimante (100 % = deux fois le seuil d’alerte). Rouge = panne, rupture ou maintenance en retard · orange = stock bas, maintenance proche ou cartouches à relier · vert = en ordre · gris = en veille ou hors service.</p>`;
    let n = 2;
    if (aT.length) h += `<h2>${n++}. Points à traiter (${aT.length})</h2><table class="sy-tb pa-tb"><thead><tr><th>Imprimante</th><th>Point</th></tr></thead><tbody>${aT.map(i => `<tr><td><b>${esc(i.code)}</b> · ${esc(i.row.emplacement || '')}</td><td class="${i.ton === 'red' ? 'rouge' : ''}">${points(i).map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table>`;
    if (detail) {
      h += `<h2 class="sp-saut">${n++}. Détail par imprimante</h2>`;
      h += I.map((i, k) => {
        const r = i.row, MT = S.all('imprimantes_maint').filter(m => up(m.imprimante) === up(r.code)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3);
        return `<div class="pa-f" style="border-left-color:${TON[i.ton]}">
          <div class="pa-fh"><span class="pa-fn">${k + 1}</span><b>${esc(r.code)} · ${esc(modeleDe(r))}</b><span class="sp-rag" style="background:${TON[i.ton]}">${esc(i.veille ? 'En veille' : LIB[i.ton])}</span><span class="pa-fp">${barre(i.niveau, TON[i.ton])}</span></div>
          ${i.compat.length ? `<table class="pa-vt"><thead><tr><th>Cartouche</th><th>Référence</th><th class="r">Stock</th><th class="r">Seuil</th><th>Statut</th><th class="r">Sorties ${an}</th></tr></thead><tbody>${i.compat.map(c => `<tr><td><b>${esc(c.row.designation || c.ref)}</b></td><td>${esc(c.ref)}</td><td class="r">${c.statut === 'à saisir' ? '?' : f(c.stock)}</td><td class="r">${f(c.row.seuil)}</td><td class="${c.statut === 'RUPTURE' && !c.dormante ? 'rouge' : ''}">${esc(c.dormante && c.statut !== 'OK' ? 'en veille' : c.statut)}</td><td class="r">${f(U.sum((i.sorties || []).filter(m => String(m.cartouche || '').trim() === c.ref && String(m.date || '').startsWith(an)).map(m => U.n0(m.quantite)))) || '0'}</td></tr>`).join('')}</tbody></table>` : '<div class="sy-vide">Aucune cartouche reliée.</div>'}
          <div class="pa-fb"><div><b>Emplacement :</b> ${esc([r.emplacement, r.utilisateur, r.departement, r.connexion].filter(Boolean).join(' · ') || '—')}</div>
          <div><b>Maintenance :</b> dernière ${i.dern ? esc(U.fmtDate(i.dern)) : '—'} · prochaine ${i.veille ? 'en veille' : i.prochaine === null ? 'à planifier' : esc(U.fmtDate(U.iso(i.prochaine)))}${MT.length ? ' · ' + MT.map(m => esc(U.fmtDate(m.date) + ' ' + (m.type || '') + (m.statut && m.statut !== 'Fait' ? ' (' + m.statut + ')' : ''))).join(' ; ') : ''}</div>
          ${points(i).length ? `<div class="pa-rs">${points(i).map(esc).join(' · ')}</div>` : ''}${r.note ? `<div><b>Note :</b> ${esc(r.note)}</div>` : ''}</div>
        </div>`;
      }).join('');
    }
    h += O.signatures(S.param('encres_rapport_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('encres_rapport_sig2', 'Visa du Chef de la Cellule Informatique')) + '</div>';
    return h;
  };
  P.encresRapportImp = async function (codes) {
    const E = P.encresCalc();
    const I = E.imp.slice().sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const sel = codes && codes.length ? codes.map(up) : null;
    let ov0 = null;
    const r = await UI.modal('Rapport par imprimante', `<p class="help">Coche les imprimantes et les parties à imprimer.</p>
      <div class="rpc-bar"><button type="button" class="btn" data-t="1">Tout cocher</button> <button type="button" class="btn" data-t="0">Tout décocher</button> <button type="button" class="btn" data-t="a">Seulement les actives</button></div>
      <div class="encm-l">${I.map(i => `<label class="encm-r"><input type="checkbox" data-rc="${esc(i.code)}" ${sel ? (sel.includes(up(i.code)) ? 'checked' : '') : 'checked'}><span><b><span class="ep-dot-s" style="background:${TON[i.ton]}"></span>${esc(i.code)} · ${esc(modeleDe(i.row))}</b><small>${esc([i.row.emplacement, i.veille ? 'En veille' : i.row.etat].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>
      <label class="encm-r"><input type="checkbox" data-det ${oui('encres_rapport_detail') ? 'checked' : ''}><span><b>Détail par imprimante</b><small>cartouches, stock, maintenance et note de chaque imprimante</small></span></label>`,
    [{ label: 'Annuler', value: null }, { label: 'Aperçu et impression', value: 'ok', primary: true }], { wide: true, onOpen: ov => {
      ov0 = ov;
      ov.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => ov.querySelectorAll('[data-rc]').forEach(c => { const i = I.find(x => x.code === c.dataset.rc); c.checked = b.dataset.t === 'a' ? !!i && i.ton !== 'grey' : b.dataset.t === '1'; }); });
    } });
    if (r !== 'ok' || !ov0) return;
    const ch = [...ov0.querySelectorAll('[data-rc]')].filter(c => c.checked).map(c => c.dataset.rc);
    if (!ch.length) { UI.toast('Aucune imprimante cochée', 'err'); return; }
    const det = ov0.querySelector('[data-det]').checked;
    UI.printDoc(ch.length === 1 ? 'Fiche imprimante ' + ch[0] : 'Rapport par imprimante', P.encresRapportImpHtml(ch, det), true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };

  // ---------- Commande des encres : bon de commande au modèle déjà défini ----------
  // Les cartouches à commander sont regroupées par fournisseur ; un BC par fournisseur (même fenêtre que les autres BC,
  // fiche du prestataire, numérotation, conditions et signataire des réglages). Le BC apparaît dans Achats › Circuit des BC.
  const parseJ = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  par('encres_bc_objet', 'Encres : objet du bon de commande des cartouches', 'Fourniture de cartouches d’encre et toners');
  par('encres_bc_conditionnement', 'Encres : conditionnement par défaut sur le bon de commande', 'Unité');
  P.encresBCs = function (c) {
    const cle = [c.ref, c.row.designation].filter(Boolean).map(U.norm);
    const bcs = P.achatsBCs ? P.achatsBCs() : S.all('prestataire_docs').filter(r => /commande/i.test(r.type || ''));
    const out = [];
    for (const b of bcs) for (const l of (parseJ(b.lignes) || [])) if (l && l.lib && cle.some(k => k && U.norm(l.lib).includes(k))) out.push({ bc: b, qte: l.qte, etape: P.achatsEtape ? (P.achatsEtape(b) || [''])[0] : '' });
    return out.sort((a, b) => String(b.bc.date_doc || '').localeCompare(String(a.bc.date_doc || '')));
  };
  P.encresCommander = async function (refs) {
    if (!P.creerBC) { UI.toast('Bons de commande indisponibles', 'err'); return; }
    const E = P.encresCalc();
    const pre = refs && refs.length ? refs : E.aCommander.map(c => c.ref);
    const L1 = E.cart.slice().sort((a, b) => (pre.includes(b.ref) ? 1 : 0) - (pre.includes(a.ref) ? 1 : 0) || String(a.row.fournisseur || '').localeCompare(String(b.row.fournisseur || '')));
    const noms = P.prestNames ? P.prestNames() : [];
    let ov0 = null;
    const r = await UI.modal('Commander des encres', `<p class="help">Coche les cartouches à commander et vérifie les quantités. Un bon de commande est préparé pour chaque fournisseur, au modèle habituel ; tu le relis avant de l’enregistrer.</p>
      <datalist id="enc-four">${noms.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="enc-tw"><table class="enc-tb enc-cmd"><thead><tr><th></th><th>Cartouche</th><th class="r">Stock</th><th class="r">Quantité</th><th class="r">Prix unitaire</th><th>Fournisseur</th></tr></thead><tbody>
      ${L1.map((c, i) => `<tr class="${c.dormante ? 'enc-dorm-r' : ''}"><td><input type="checkbox" data-ci="${i}" ${pre.includes(c.ref) ? 'checked' : ''}></td><td><b>${esc(c.row.designation || c.ref)}</b><small>${esc(c.ref)}${c.imps.length ? ' · ' + esc(c.imps.map(x => x.code).join(', ')) : ''}${c.dormante ? ' · imprimantes en veille' : ''}</small></td><td class="r">${c.statut === 'à saisir' ? '?' : f(c.stock)}</td><td class="r"><input class="mini-in" data-cq="${i}" value="${c.aCommander || Math.max(1, U.n0(c.row.seuil)) || 1}"></td><td class="r"><input class="mini-in" data-cp="${i}" value="${esc(c.row.prix ? String(c.row.prix) : '')}"></td><td><input class="mini-in w" data-cf="${i}" list="enc-four" value="${esc(c.row.fournisseur || '')}" placeholder="Fournisseur"></td></tr>`).join('')}
      </tbody></table></div>
      <label class="encm-r"><input type="checkbox" data-memo checked><span><b>Retenir le prix et le fournisseur sur chaque cartouche</b><small>la prochaine commande les reprend</small></span></label>`,
    [{ label: 'Annuler', value: null }, { label: 'Préparer le bon de commande', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; } });
    if (r !== 'ok' || !ov0) return;
    const choix = [...ov0.querySelectorAll('[data-ci]')].filter(x => x.checked).map(x => { const i = Number(x.dataset.ci); return { c: L1[i], qte: U.num(ov0.querySelector(`[data-cq="${i}"]`).value) || 1, pu: U.num(ov0.querySelector(`[data-cp="${i}"]`).value), four: String(ov0.querySelector(`[data-cf="${i}"]`).value || '').trim() }; });
    if (!choix.length) { UI.toast('Aucune cartouche cochée', 'err'); return; }
    if (ov0.querySelector('[data-memo]').checked) await UI.act('Prix et fournisseurs des cartouches', async () => { for (const x of choix) { const p = {}; if (x.pu !== null && x.pu !== U.num(x.c.row.prix)) p.prix = x.pu; if (x.four && x.four !== (x.c.row.fournisseur || '')) p.fournisseur = x.four; if (Object.keys(p).length) await S.update('encres_cartouches', x.c.id, p); } });
    const groupes = new Map();
    for (const x of choix) { const k = x.four || ''; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(x); }
    let n = 0;
    for (const [four, G1] of groupes) {
      const lignes = G1.map(x => ({ lib: (x.c.row.designation || x.c.ref) + (x.c.row.designation && x.c.ref ? ' (réf. ' + x.c.ref + ')' : ''), cond: S.param('encres_bc_conditionnement', 'Unité') || 'Unité', qte: x.qte, pu: x.pu === null ? '' : x.pu, montant: '' }));
      const id = await P.creerBC({ prestataire: four, objet: S.param('encres_bc_objet', 'Fourniture de cartouches d’encre et toners'), lignes: JSON.stringify(lignes), bc: JSON.stringify({ titre: S.param('encres_bc_objet', 'Fourniture de cartouches d’encre et toners') }) }, true);
      if (id) n++;
    }
    if (n) UI.toast(n + ' bon(s) de commande préparé(s). Suis-les dans Achats › Circuit des BC ; à la livraison, fais « Entrée » sur chaque cartouche avec le N° du BC.', 'ok');
    App.render();
  };
  // Bouton dans l’en-tête de la page
  const h1 = P.head;
  P.head = function (el, titre, sous, btns) {
    if (titre === 'Encres et imprimantes' && Array.isArray(btns) && !btns.some(b => /Commander/.test(b.label))) btns = [{ label: '🛒 Commander les encres', run: () => P.encresCommander() }].concat(btns);
    return h1.call(this, el, titre, sous, btns);
  };
  // L’entrée d’encre propose les N° des BC d’encre
  const en0 = P.encresEntree;
  P.encresEntree = function (ref) {
    const r = en0.apply(this, arguments);
    setTimeout(() => {
      try {
        const ov = [...document.querySelectorAll('.modal-ov')].pop(); const inp = ov && ov.querySelector('[name="bc"]'); if (!inp || inp.getAttribute('list')) return;
        const c = P.encresCalc().cart.find(x => x.ref === ref);
        const L2 = c ? P.encresBCs(c).map(x => x.bc.numero).filter(Boolean) : (P.achatsBCs ? P.achatsBCs().map(b => b.numero).filter(Boolean).slice(-15) : []);
        if (!L2.length) return;
        inp.insertAdjacentHTML('afterend', `<datalist id="enc-bcl">${[...new Set(L2)].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`); inp.setAttribute('list', 'enc-bcl');
        if (!inp.value && c && P.encresBCs(c)[0]) inp.value = P.encresBCs(c)[0].bc.numero || '';
      } catch (e) { /* */ }
    }, 30);
    return r;
  };

  // ---------- Tout relié : urgences, recherche, liens ----------
  const go0 = App.go;
  App.go = function (page, hl) {
    const out = go0.apply(this, arguments);
    try {
      if (page === 'encres' && hl && hl.id && hl.table && oui('encres_ouvrir_fiche')) {
        let fn = null;
        if (hl.table === 'imprimantes') { const x = S.get('imprimantes', hl.id); if (x) fn = () => P.ficheImprimante(x.code); }
        else if (hl.table === 'encres_cartouches') { const x = S.get('encres_cartouches', hl.id); if (x) fn = () => P.ficheCartouche(x.reference); }
        else if (hl.table === 'imprimantes_maint') { const x = S.get('imprimantes_maint', hl.id); if (x && x.imprimante && S.all('imprimantes').some(r => up(r.code) === up(x.imprimante))) fn = () => P.ficheImprimante(x.imprimante, 'mt'); }
        if (fn) setTimeout(() => { if (App.page === 'encres' && !document.querySelector('.modal-ov')) fn(); }, 180);
      }
    } catch (e) { /* */ }
    return out;
  };
  const idx0 = App.searchIndex;
  if (idx0) App.searchIndex = function () {
    const idx = idx0.apply(this, arguments);
    try {
      const E = P.encresCalc();
      for (const it of idx) {
        if (it.table === 'encres_cartouches') { const c = E.cart.find(x => x.id === it.id); if (c) { const m = resumeTxt(c.row.imprimantes); it.detail = 'Cartouche ' + c.ref + ' · stock ' + (c.statut === 'à saisir' ? 'à saisir' : f(c.stock)) + (m ? ' · ' + m : ''); it.txt = (it.txt || '') + ' ' + U.norm(m + ' ' + c.statut); } }
        if (it.table === 'imprimantes') { const i = E.imp.find(x => x.id === it.id); if (i) { it.txt = (it.txt || '') + ' ' + U.norm(i.compat.map(c => c.ref + ' ' + (c.row.designation || '')).join(' ') + ' ' + (i.row.etat || '') + ' veille'); } }
      }
    } catch (e) { /* */ }
    return idx;
  };
  // « Maintenance d’un appareil » sur une imprimante : sa fiche, onglet maintenance
  const ma0 = P.maintAppareil;
  if (ma0) P.maintAppareil = function (a) {
    if (a && a.kind === 'imprimante' && a.row && a.row.code && oui('encres_ouvrir_fiche')) return P.ficheImprimante(a.row.code, 'mt');
    return ma0.apply(this, arguments);
  };
  // Liens d’une imprimante ou d’une cartouche (bouton « Liens ») : cartouches et imprimantes par modèle
  const l0 = P.liensDe;
  if (l0) P.liensDe = function (table, r) {
    const out = l0.apply(this, arguments);
    try {
      if (!r) return out;
      const add = (icone, quoi, go) => { if (!out.some(x => x.quoi === quoi)) out.push({ icone, quoi, go }); };
      if (table === 'imprimantes') {
        add('id-card', 'Fiche de l’imprimante ' + r.code, () => P.ficheImprimante(r.code));
        for (const c of S.all('encres_cartouches').filter(c => impsDe(c.imprimantes).some(x => x.id === r.id))) add('droplet', 'Cartouche : ' + (c.designation || c.reference), () => P.ficheCartouche(c.reference));
      }
      if (table === 'encres_cartouches') {
        add('id-card', 'Fiche de la cartouche ' + (r.designation || r.reference), () => P.ficheCartouche(r.reference));
        for (const i of impsDe(r.imprimantes)) add('printer', 'Imprimante : ' + [i.code, modeleDe(i), i.emplacement].filter(Boolean).join(' · '), () => P.ficheImprimante(i.code));
      }
    } catch (e) { /* */ }
    return out;
  };
})(window);
