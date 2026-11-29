// v81 (16/11) : import de la base réparé, design et animations poussés plus loin, « Atelier du design ».
// 1. Import : la question « Copie de sauvegarde » s’ouvrait SOUS l’écran d’attente, donc le logiciel « tournait » sans fin.
//    Toute fenêtre ouverte pendant une attente passe maintenant au-dessus, et l’attente ne reste jamais bloquée sans issue.
// 2. Design : classes posées sur <html> (fx2, fx-anim, fx-max, fx-nuit, fx-compact, fx-verre) et variables CSS (--fx-…).
//    Le CSS est dans css/app.css, bloc « v81 ». Tout se règle dans Paramètres › « Design et animations »
//    ou dans la fenêtre « Atelier du design » (bouton palette, recherche, Paramètres).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const GR = 'Design et animations';

  // ---------- Réglages (valeur de départ ici, modifiable dans Paramètres) ----------
  const DEFS = [
    ['design_avance', 'Design avancé : cadres au survol, transitions, finitions (oui / non)', 'oui'],
    ['design_animations', 'Animations : aucune, douces ou completes', 'completes'],
    ['design_vitesse', 'Vitesse des animations (0.5 = deux fois plus rapide, 1 = normale, 2 = lente)', '1'],
    ['design_accent', 'Couleur d’accent du logiciel (code couleur, par exemple #dc1d24)', '#dc1d24'],
    ['design_survol_couleur', 'Cartes : couleur du cadre quand la souris passe dessus (code couleur, ou « etat » = couleur de l’état du projet)', '#dc1d24'],
    ['design_survol_epaisseur', 'Cartes : épaisseur du cadre au survol, en pixels (0 à 4)', '2'],
    ['design_survol_soulever', 'Cartes : la carte se soulève au survol (oui / non)', 'oui'],
    ['design_arrondi', 'Arrondi des cartes et des fenêtres, en pixels (0 à 24)', '14'],
    ['design_ombres', 'Ombres des cartes : legeres, marquees ou aucune', 'legeres'],
    ['design_densite', 'Espacement général : confortable ou compact', 'confortable'],
    ['design_police', 'Taille du texte, en pixels (12 à 18)', '14.5'],
    ['design_verre', 'Barre du haut et fenêtres en verre dépoli (oui / non)', 'oui'],
    ['design_mode_sombre', 'Mode sombre pour travailler le soir (oui / non)', 'non'],
    ['design_compteurs', 'Les chiffres des cartes comptent jusqu’à leur valeur à l’ouverture d’une page (oui / non)', 'oui'],
    ['design_entree_pages', 'Les pages apparaissent en douceur, carte après carte (oui / non)', 'oui'],
    ['design_reflet', 'Reflet lumineux qui suit la souris sur les cartes (oui / non)', 'oui'],
    ['design_barre_defilement', 'Fine barre en haut qui montre où tu en es dans la page (oui / non)', 'oui'],
    ['design_connexion', 'Écran de connexion et première installation au design moderne (oui / non)', 'oui'],
    ['design_lignes_survol', 'Tableaux : ligne survolée marquée d’un trait de couleur (oui / non)', 'oui']
  ];
  DEFS.forEach(([cle, libelle, def]) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: GR }); });
  const DEF = Object.fromEntries(DEFS.map(d => [d[0], d[2]]));
  const lire = cle => { try { const v = S.param(cle, DEF[cle]); return v === null || v === undefined || v === '' ? DEF[cle] : String(v); } catch (e) { return DEF[cle]; } };
  const oui = v => /^o/i.test(String(v || '').trim());
  const couleur = (v, d) => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || '').trim()) ? String(v).trim() : d);
  const nombre = (v, d, min, max) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
  const sansAccent = v => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hex6 = c => (c.length === 4 ? '#' + c.slice(1).split('').map(x => x + x).join('') : c);
  // couleur plus sombre (boutons survolés)
  const fonce = (c, k) => { const h = hex6(c); return '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join(''); };

  // ---------- Application du design ----------
  P.designValeurs = () => Object.fromEntries(DEFS.map(d => [d[0], lire(d[0])]));
  P.appliquerDesign = function (forcees) {
    const v = Object.assign(P.designValeurs(), forcees || {});
    const h = document.documentElement, st = h.style;
    const actif = oui(v.design_avance);
    const anim = actif ? sansAccent(v.design_animations) : 'aucune';
    const cls = {
      fx2: actif,
      'fx-anim': actif && anim !== 'aucune',
      'fx-max': actif && /^compl/.test(anim),
      'fx-nuit': oui(v.design_mode_sombre),
      'fx-compact': actif && /^comp/.test(sansAccent(v.design_densite)),
      'fx-verre': actif && oui(v.design_verre),
      'fx-survol-etat': actif && sansAccent(v.design_survol_couleur) === 'etat',
      'fx-soulever': actif && oui(v.design_survol_soulever),
      'fx-ombres-0': actif && /^auc/.test(sansAccent(v.design_ombres)),
      'fx-ombres-2': actif && /^marq/.test(sansAccent(v.design_ombres)),
      'fx-lignes': actif && oui(v.design_lignes_survol),
      'fx-entree-on': actif && anim !== 'aucune' && oui(v.design_entree_pages),
      'fx-login': actif && oui(v.design_connexion),
      'fx-reflet': actif && /^compl/.test(anim) && oui(v.design_reflet)
    };
    Object.keys(cls).forEach(k => h.classList.toggle(k, !!cls[k]));
    const vars = ['--fx-acc', '--fx-acc2', '--fx-survol', '--fx-survol-ep', '--fx-rayon', '--fx-vit', '--fx-police', '--tb-acc', '--blue', '--f-red', '--f-red2'];
    vars.forEach(k => st.removeProperty(k));
    if (!actif) { if (!forcees && S.tables && S.tables.parametres) { try { localStorage.setItem('tdb_design', JSON.stringify(v)); } catch (e) { /* */ } } P._design = { anim: 'aucune', compteurs: false, barre: false }; barre(false); return v; }
    const acc = couleur(v.design_accent, DEF.design_accent);
    st.setProperty('--fx-acc', acc); st.setProperty('--fx-acc2', fonce(acc, 0.17));
    if (acc.toLowerCase() !== DEF.design_accent) { st.setProperty('--tb-acc', acc); st.setProperty('--blue', acc); st.setProperty('--f-red', acc); st.setProperty('--f-red2', fonce(acc, 0.17)); }
    st.setProperty('--fx-survol', couleur(v.design_survol_couleur, acc));
    st.setProperty('--fx-survol-ep', nombre(v.design_survol_epaisseur, 2, 0, 4) + 'px');
    st.setProperty('--fx-rayon', nombre(v.design_arrondi, 14, 0, 24) + 'px');
    st.setProperty('--fx-vit', String(nombre(v.design_vitesse, 1, 0.3, 3)));
    st.setProperty('--fx-police', nombre(v.design_police, 14.5, 12, 18) + 'px');
    P._design = { anim, compteurs: /^compl/.test(anim) && oui(v.design_compteurs), barre: oui(v.design_barre_defilement), vit: nombre(v.design_vitesse, 1, 0.3, 3) };
    barre(P._design.barre);
    if (!forcees && S.tables && S.tables.parametres) { try { localStorage.setItem('tdb_design', JSON.stringify(v)); } catch (e) { /* */ } }
    return v;
  };
  P._design = { anim: 'aucune', compteurs: false, barre: false };

  // ---------- Barre fine de défilement ----------
  let barreEl = null;
  const defileur = () => { const m = document.getElementById('main'); if (m && m.scrollHeight > m.clientHeight + 4) return m; return document.scrollingElement || document.documentElement; };
  const majBarre = () => {
    if (!barreEl) return;
    const d = defileur(), max = d.scrollHeight - d.clientHeight;
    barreEl.style.transform = 'scaleX(' + (max > 8 ? Math.min(1, d.scrollTop / max) : 0) + ')';
  };
  function barre(on) {
    if (!on) { if (barreEl) { barreEl.remove(); barreEl = null; } return; }
    if (barreEl && barreEl.isConnected) return;
    barreEl = document.createElement('i'); barreEl.id = 'fx-barre'; barreEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(barreEl);
  }
  document.addEventListener('scroll', majBarre, { capture: true, passive: true });

  // ---------- Entrée des pages et chiffres qui comptent ----------
  const reduit = () => { try { return G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const CHIFFRES = '.kpi-v, .tile-v, .hero-kpi b, .ep-chip b';
  function compter(racine) {
    if (!P._design.compteurs || reduit()) return;
    const duree = 650 * (P._design.vit || 1);
    racine.querySelectorAll(CHIFFRES).forEach(el => {
      if (el.children.length) return;
      const fin = el.textContent, m = fin.match(/^(\s*)(\d[\d\s  ]*)(\s*%?\s*)$/);
      if (!m) return;
      const cible = parseInt(m[2].replace(/[\s  ]/g, ''), 10);
      if (!isFinite(cible) || cible < 2 || cible > 1e12) return;
      const t0 = performance.now(), sep = /[   ]/.test(m[2].trim());
      const pas = t => {
        if (!el.isConnected) return;
        const k = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - k, 3);
        if (k >= 1) { el.textContent = fin; return; }
        const n = Math.round(cible * e);
        el.textContent = m[1] + (sep ? U.fmtNum(n) : String(n)) + m[3];
        requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
  }
  let finEntree = 0;
  function entree() {
    const m = document.getElementById('main'); if (!m) return;
    if (!document.documentElement.classList.contains('fx-entree-on') || reduit()) { compter(m); return; }
    m.classList.remove('fx-entree'); void m.offsetWidth; m.classList.add('fx-entree');
    clearTimeout(finEntree);
    finEntree = setTimeout(() => m.classList.remove('fx-entree'), 900 * (P._design.vit || 1) + 200);
    compter(m);
  }
  let routeVue = null;
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const r = location.hash + '|' + (P.paramTab || '');
      if (r !== routeVue) { routeVue = r; entree(); }
      majBarre();
    } catch (e) { /* le design ne doit jamais empêcher une page de s’afficher */ }
    return out;
  };

  // ---------- Reflet qui suit la souris sur les cartes ----------
  let dernier = null;
  document.addEventListener('pointermove', e => {
    if (!document.documentElement.classList.contains('fx-reflet')) return;
    const c = e.target && e.target.closest ? e.target.closest('#main .ep-card, #main .card.fx-r, #main .mj, #main .kpi') : null;
    if (!c) { dernier = null; return; }
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    dernier = c;
  }, { passive: true });

  // ---------- Fenêtres toujours au-dessus de l’écran d’attente (cause de l’import qui « tourne ») ----------
  const m0 = UI.modal;
  UI.modal = function () {
    const avant = new Set(document.querySelectorAll('.modal-ov'));
    const pr = m0.apply(this, arguments);
    try {
      const b = document.getElementById('busy');
      if (b && !b.classList.contains('busy-out')) {
        const ov = [...document.querySelectorAll('.modal-ov')].find(x => !avant.has(x));
        if (ov) ov.classList.add('sur-attente');
      }
    } catch (e) { /* */ }
    return pr;
  };
  // Garde-fou : si une attente dure, on dit ce qui se passe et on laisse une sortie.
  const b0 = App.busy;
  let garde = 0;
  App.busy = function (on, msg) {
    const out = b0.apply(this, arguments);
    clearTimeout(garde);
    if (on) {
      const sec = nombre(lireLibre('attente_secours_secondes', '45'), 45, 10, 600);
      garde = setTimeout(() => {
        const b = document.getElementById('busy');
        if (!b || b.classList.contains('busy-out') || b.classList.contains('busy-intro') || b.querySelector('.busy-secours')) return;
        // une fenêtre attend peut-être une réponse : elle passe devant
        document.querySelectorAll('.modal-ov').forEach(ov => ov.classList.add('sur-attente'));
        b.insertAdjacentHTML('beforeend', '<div class="busy-secours"><p>C’est plus long que prévu. Le logiciel travaille encore : tu peux patienter, ou fermer cet écran d’attente. Ce qui est déjà enregistré est gardé.</p><button class="btn">Fermer l’écran d’attente</button></div>');
        b.querySelector('.busy-secours .btn').onclick = () => { App.busy(false); };
      }, sec * 1000);
    }
    return out;
  };
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'attente_secours_secondes')) L.PARAMS.push({ cle: 'attente_secours_secondes', libelle: 'Écran d’attente : proposer de le fermer après ce nombre de secondes (10 à 600)', def: '45', type: 'text', groupe: 'Sauvegardes' });
  function lireLibre(cle, d) { try { const v = S.param(cle, d); return v === null || v === undefined || v === '' ? d : String(v); } catch (e) { return d; } }

  // ---------- Atelier du design : tous les réglages dans une fenêtre, avec aperçu immédiat ----------
  const TEINTES = ['#dc1d24', '#c2410c', '#b45309', '#15803d', '#0f766e', '#0369a1', '#1d4ed8', '#6d28d9', '#be185d', '#374151'];
  P.atelierDesign = async function () {
    const v0 = P.designValeurs();
    const sel = (cle, opts) => `<select name="${cle}">${opts.map(([k, t]) => `<option value="${k}" ${sansAccent(v0[cle]).startsWith(sansAccent(k).slice(0, 4)) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const on = cle => `<label class="ad-sw"><input type="checkbox" name="${cle}" ${oui(v0[cle]) ? 'checked' : ''}><i></i></label>`;
    const glis = (cle, min, max, pas, unite) => `<span class="ad-gl"><input type="range" name="${cle}" min="${min}" max="${max}" step="${pas}" value="${esc(String(nombre(v0[cle], parseFloat(DEF[cle]), min, max)))}"><output>${esc(String(nombre(v0[cle], parseFloat(DEF[cle]), min, max)))}${unite}</output></span>`;
    const coul = (cle, avecEtat) => {
      const c = couleur(v0[cle], DEF[cle] === 'etat' ? DEF.design_accent : couleur(DEF[cle], DEF.design_accent));
      return `<span class="ad-c" data-c="${cle}">${TEINTES.map(t => `<button type="button" class="ad-t ${t === c.toLowerCase() ? 'on' : ''}" data-t="${t}" style="--c:${t}" title="${t}"></button>`).join('')}<input type="color" value="${hex6(c)}" title="Autre couleur">${avecEtat ? `<button type="button" class="ad-t ad-etat ${sansAccent(v0[cle]) === 'etat' ? 'on' : ''}" data-t="etat" title="Couleur de l’état du projet">État</button>` : ''}<input type="hidden" name="${cle}" value="${esc(sansAccent(v0[cle]) === 'etat' ? 'etat' : c)}"></span>`;
    };
    const ligne = (titre, aide, champ) => `<div class="ad-l"><div><b>${esc(titre)}</b>${aide ? `<small>${esc(aide)}</small>` : ''}</div>${champ}</div>`;
    const html = `<div class="ad">
      <div class="ad-col">
        <h4>${UI.lu('palette')} Couleurs</h4>
        ${ligne('Couleur d’accent', 'Boutons, onglet choisi, menu', coul('design_accent'))}
        ${ligne('Cadre des cartes au survol', '« État » reprend la couleur du projet', coul('design_survol_couleur', true))}
        ${ligne('Épaisseur du cadre', '', glis('design_survol_epaisseur', 0, 4, 1, ' px'))}
        ${ligne('La carte se soulève', '', on('design_survol_soulever'))}
        ${ligne('Mode sombre', 'Pour travailler le soir', on('design_mode_sombre'))}
        <h4>${UI.lu('layout-dashboard')} Formes</h4>
        ${ligne('Arrondi', '', glis('design_arrondi', 0, 24, 1, ' px'))}
        ${ligne('Ombres', '', sel('design_ombres', [['legeres', 'Légères'], ['marquees', 'Marquées'], ['aucune', 'Aucune']]))}
        ${ligne('Espacement', '', sel('design_densite', [['confortable', 'Confortable'], ['compact', 'Compact']]))}
        ${ligne('Taille du texte', '', glis('design_police', 12, 18, 0.5, ' px'))}
        ${ligne('Verre dépoli', 'Barre du haut et fond des fenêtres', on('design_verre'))}
        ${ligne('Écran de connexion moderne', '', on('design_connexion'))}
      </div>
      <div class="ad-col">
        <h4>${UI.lu('sparkles')} Animations</h4>
        ${ligne('Niveau', '', sel('design_animations', [['completes', 'Complètes'], ['douces', 'Douces'], ['aucune', 'Aucune']]))}
        ${ligne('Vitesse', '1 = normale', glis('design_vitesse', 0.5, 2, 0.1, ' ×'))}
        ${ligne('Pages qui apparaissent en douceur', '', on('design_entree_pages'))}
        ${ligne('Chiffres qui comptent', '', on('design_compteurs'))}
        ${ligne('Reflet sous la souris', '', on('design_reflet'))}
        ${ligne('Barre de défilement fine', '', on('design_barre_defilement'))}
        ${ligne('Trait sur la ligne survolée', 'Dans les tableaux', on('design_lignes_survol'))}
        <h4>${UI.lu('eye')} Aperçu</h4>
        <div class="ad-ap"><div class="ep"><article class="ep-card ton-orange" tabindex="0"><header><i class="ep-dot"></i><b class="ep-nom">Projet d’exemple</b><span class="ep-st">En cours</span></header><div class="ep-g"><span class="ep-g-b"><i style="width:64%"></i></span><b>64 %</b></div></article></div>
        <div class="ad-ap-b"><button type="button" class="btn primary">Bouton principal</button> <button type="button" class="btn">Bouton</button></div><p class="help">Passe la souris sur la carte. Les réglages s’appliquent tout de suite au logiciel derrière cette fenêtre.</p></div>
      </div>
    </div>`;
    const lireForm = ov => {
      const o = {};
      DEFS.forEach(([cle]) => {
        const e = ov.querySelector(`[name="${cle}"]`); if (!e) return;
        o[cle] = e.type === 'checkbox' ? (e.checked ? 'oui' : 'non') : String(e.value);
      });
      return o;
    };
    let dernierForm = null;
    const r = await UI.modal('Atelier du design', html, [
      { label: 'Annuler', value: null },
      { label: 'Revenir au design d’origine', value: 'origine' },
      { label: 'Enregistrer', value: 'form', primary: true }
    ], {
      wide: true, onOpen: ov => {
        const mo = ov.querySelector('.modal'); if (mo) mo.classList.add('ad-modal');
        const maj = () => { dernierForm = lireForm(ov); P.appliquerDesign(dernierForm); };
        ov.addEventListener('input', e => { const g = e.target.closest('.ad-gl'); if (g) { const u = g.querySelector('output'); u.textContent = e.target.value + u.textContent.replace(/^[\d.,]+/, ''); } const c = e.target.closest('.ad-c'); if (c && e.target.type === 'color') { c.querySelector('input[type=hidden]').value = e.target.value; c.querySelectorAll('.ad-t').forEach(x => x.classList.remove('on')); } maj(); });
        ov.addEventListener('change', maj);
        ov.querySelectorAll('.ad-t').forEach(b => b.onclick = () => { const c = b.closest('.ad-c'); c.querySelector('input[type=hidden]').value = b.dataset.t; if (b.dataset.t !== 'etat') c.querySelector('input[type=color]').value = b.dataset.t; c.querySelectorAll('.ad-t').forEach(x => x.classList.toggle('on', x === b)); maj(); });
        dernierForm = lireForm(ov);
      }
    });
    if (!r) { P.appliquerDesign(); return false; }
    const cible = r === 'origine' ? Object.assign({}, DEF) : (dernierForm || v0);
    try {
      for (const [cle, libelle] of DEFS) {
        if (String(cible[cle]) !== String(v0[cle])) await (S.setParamCalme || S.setParam).call(S, cle, cible[cle], libelle);
      }
    } catch (e) { UI.toast('Enregistrement du design impossible : ' + (e.message || e), 'err'); }
    P.appliquerDesign();
    UI.toast(r === 'origine' ? 'Design d’origine rétabli' : 'Design enregistré', 'ok');
    return true;
  };

  // Bouton « Atelier du design » dans le panneau Apparence (bouton palette)
  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('#apparbtn')) return;
    setTimeout(() => {
      const a = document.getElementById('appar'); if (!a || a.querySelector('.appar-atelier')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn primary appar-atelier';
      b.innerHTML = UI.lu('sparkles') + ' Atelier du design…';
      b.onclick = () => { a.remove(); P.atelierDesign(); };
      a.appendChild(b);
    }, 30);
  });
  // Carte en haut de Paramètres
  const par0 = P.parametres;
  if (par0) P.parametres = function (el) {
    const out = par0.apply(this, arguments);
    try {
      const c0 = el.querySelector('.base-card');
      if (c0 && !el.querySelector('.ad-carte')) {
        const d = document.createElement('div'); d.className = 'card ad-carte';
        d.innerHTML = `<div class="card-b">${UI.lu('sparkles')}<div><b>Atelier du design</b><p>Couleurs, cadre des cartes au survol, arrondis, animations, mode sombre : tout se règle ici, avec l’aperçu immédiat.</p></div><button class="btn primary" data-atelier>Ouvrir l’atelier</button></div>`;
        c0.parentNode.insertBefore(d, c0);
        d.querySelector('[data-atelier]').onclick = () => P.atelierDesign();
      }
    } catch (e) { /* */ }
    return out;
  };

  // ---------- Branchements ----------
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () { const r = await ens0.apply(this, arguments); try { P.appliquerDesign(); } catch (e) { console.warn('design', e); } return r; };
  ['setParam', 'setParamCalme'].forEach(f => {
    const s0 = S[f]; if (!s0) return;
    S[f] = async function (cle) { const r = await s0.apply(this, arguments); if (/^design_/.test(String(cle))) { try { P.appliquerDesign(); } catch (e) { /* */ } } return r; };
  });
  // Au lancement, la base n’est pas encore lue : on reprend le design gardé sur le poste (écran de connexion compris)
  try { let g = null; try { g = JSON.parse(localStorage.getItem('tdb_design') || 'null'); } catch (e) { g = null; } P.appliquerDesign(g && typeof g === 'object' ? g : {}); } catch (e) { /* valeurs de départ */ }
})(window);
