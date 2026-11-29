// v99 (28/11) : téléphone, version 2. Même fonctionnement, mise en page refaite (voir css/telephone-pro.css).
// Barre du haut : titre de la page (apparaît en défilant), loupe, compte (aide, apparence, installer, déconnexion).
// Bouton rouge flottant : l’action principale de la page (sinon « Créer »). Les boutons d’origine restent la cible.
(function (G) {
  const MQ = matchMedia('(max-width: 760px)');
  const H = document.documentElement;
  const IC = {
    loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
    plus: 'M12 5v14M5 12h14',
    aide: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.1-2.4 3.6M12 17h.01',
    theme: 'M12 21a9 9 0 1 1 0-18c4.9 0 9 3.6 9 8 0 2.5-2 4-4.4 4H15a2 2 0 0 0-1.6 3.2A1.7 1.7 0 0 1 12 21zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01',
    tel: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
    param: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    sortir: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
    synchro: 'M20 12a8 8 0 0 1-14 5M4 12a8 8 0 0 1 14-5M18 3v4h-4M6 21v-4h4'
  };
  const svg = (d) => '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const $ = (s, r) => (r || document).querySelector(s);
  const vis = (e) => !!e && e.offsetParent !== null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function nomUtilisateur() { const u = $('#user'); return (u && u.textContent.trim().split(',')[0]) || 'Mon compte'; }
  function initiales() { const n = nomUtilisateur().split(/\s+/).filter(Boolean); return ((n[0] || '?')[0] + ((n[1] || '')[0] || '')).toUpperCase(); }
  function titrePage() { const h = $('#main .page-head h1'); return h ? h.textContent.replace(/\s+/g, ' ').trim() : ''; }

  // ---- Barre du haut ----
  function barre() {
    let b = $('#tel-bar'); if (b) return b;
    const top = $('#top'); if (!top) return null;
    b = document.createElement('div'); b.id = 'tel-bar';
    b.innerHTML = '<span class="tb-logo"><img src="img/logo-barre.png" alt="Downstream Consulting S.A."></span><span class="tb-app">SUIVI AD</span><span class="tb-titre"></span>' +
      '<button type="button" class="tb-b tb-loupe" aria-label="Rechercher">' + svg(IC.loupe) + '</button>' +
      '<button type="button" class="tb-b tb-moi" aria-label="Mon compte"><span></span><i></i></button>';
    top.prepend(b);
    b.querySelector('.tb-loupe').onclick = () => { const o = !H.classList.contains('tel-cherche'); H.classList.toggle('tel-cherche', o); if (o) setTimeout(() => { const q = $('#q'); if (q) q.focus(); }, 30); };
    b.querySelector('.tb-moi').onclick = compte;
    return b;
  }
  function majBarre(b) {
    const t = titrePage(), el = b.querySelector('.tb-titre');
    const accueil = !t || /accueil/i.test((location.hash || '#/accueil'));
    el.textContent = accueil ? 'SUIVI AD' : t; el.classList.toggle('tb-marque', accueil);
    b.querySelector('.tb-moi span').textContent = initiales();
    b.querySelector('.tb-moi i').classList.toggle('hors', navigator.onLine === false);
  }

  // ---- Feuille (compte, aide d’installation) ----
  function feuille(titre, sous, items) {
    let f = $('#tel-feuille');
    if (!f) {
      f = document.createElement('div'); f.id = 'tel-feuille'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
      const v = document.createElement('div'); v.className = 'tel-feuille-voile'; v.onclick = fermerFeuille;
      document.body.append(v, f);
    }
    f.innerHTML = '<div class="tf-poignee"></div><div class="tf-tete"><b>' + esc(titre) + (sous ? '<small>' + esc(sous) + '</small>' : '') + '</b>' +
      '<button type="button" class="tb-b tf-x" aria-label="Fermer" style="width:44px;height:44px;border:0;border-radius:50%;background:#f1f3f5">' + svg('M6 6l12 12M18 6 6 18') + '</button></div><div class="tf-corps"></div>';
    const c = f.querySelector('.tf-corps');
    items.forEach((it) => {
      if (it === '-') { c.insertAdjacentHTML('beforeend', '<div class="tf-sep"></div>'); return; }
      if (it.html) { c.insertAdjacentHTML('beforeend', it.html); return; }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tf-i' + (it.rouge ? ' rouge' : '');
      b.innerHTML = svg(it.ic) + '<span>' + esc(it.t) + (it.s ? '<small>' + esc(it.s) + '</small>' : '') + '</span>';
      b.onclick = () => { fermerFeuille(); setTimeout(it.fait, 60); };
      c.appendChild(b);
    });
    f.querySelector('.tf-x').onclick = fermerFeuille;
    H.classList.add('tel-feuille-ouverte');
    // Glisser vers le bas pour fermer.
    let y0 = null; f.ontouchstart = (e) => { y0 = c.scrollTop > 0 ? null : e.touches[0].clientY; };
    f.ontouchmove = (e) => { if (y0 === null) return; const d = e.touches[0].clientY - y0; if (d > 0) f.style.transform = 'translateY(' + d + 'px)'; };
    f.ontouchend = (e) => { if (y0 === null) return; const d = (e.changedTouches[0].clientY - y0); f.style.transform = ''; y0 = null; if (d > 90) fermerFeuille(); };
  }
  function fermerFeuille() { H.classList.remove('tel-feuille-ouverte'); }
  const clic = (s) => () => { const e = $(s); if (e) e.click(); };
  function estIphone() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installe() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function aideInstall() {
    const ios = estIphone();
    const etapes = ios
      ? ['Touche le bouton Partager de Safari (le carré avec une flèche vers le haut).', 'Descends et choisis « Sur l’écran d’accueil ».', 'Touche « Ajouter ». Ouvre ensuite Suivi AD depuis son icône.']
      : ['Ouvre le menu du navigateur (les trois points en haut à droite).', 'Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».', 'Confirme. Suivi AD arrive avec les autres applis.'];
    feuille('Installer sur ce téléphone', ios ? 'iPhone, avec Safari' : 'Android, avec Chrome', [{ html: '<ol class="tf-etapes">' + etapes.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ol>' }]);
  }
  function compte() {
    const items = [
      { ic: IC.aide, t: 'Aide', s: 'Comment utiliser cette page', fait: clic('#aidebtn') },
      { ic: IC.theme, t: 'Apparence', s: 'Thème, taille du texte', fait: clic('#apparbtn') },
      { ic: IC.param, t: 'Paramètres', fait: () => { location.hash = '#/parametres'; } }
    ];
    if (!installe()) items.push({ ic: IC.tel, t: 'Installer sur ce téléphone', s: 'Icône sur l’écran d’accueil, plein écran', fait: aideInstall });
    const sortir = $('#urgbtn');
    if (sortir) items.push('-', { ic: IC.sortir, t: (sortir.textContent || '').trim() || 'Déconnexion', rouge: true, fait: () => sortir.click() });
    feuille(nomUtilisateur(), navigator.onLine === false ? 'Hors connexion' : 'Connecté', items);
  }

  // ---- Bouton rouge flottant ----
  function fab() {
    let f = $('#tel-fab');
    if (!f) { f = document.createElement('button'); f.type = 'button'; f.id = 'tel-fab'; document.body.appendChild(f); }
    document.querySelectorAll('.tel-fab-src').forEach((x) => x.classList.remove('tel-fab-src'));
    const LU = G.LUCIDE || {}, estPlus = (x) => { const g = x.querySelector('svg'); return !!g && ['plus', 'circle-plus', 'square-plus', 'calendar-plus', 'user-plus', 'file-plus', 'package-plus'].some((n) => LU[n] && traits(g.innerHTML) === traits(LU[n])); }, traits = (h) => (String(h).match(/ d="[^"]+"/g) || []).join('|');
    const CREE = /^\s*(\+|nouve|ajout|cr[ée]e|noter|saisi|enregistrer un|d[ée]clarer)/i; // le bouton rouge sert à créer ; un « Imprimer » reste dans le haut de la page
    const src = [...document.querySelectorAll('#main .page-head .head-btns > .btn.primary')].find((x) => vis(x) && !x.disabled && (CREE.test(x.textContent || '') || estPlus(x)));
    document.querySelectorAll('#main .page-head .head-btns > .btn.primary').forEach((x) => { if (x !== src && !x.dataset.court) { const m = (x.textContent || '').replace(/\s+/g, ' ').trim().split(' ')[0]; if (m) x.dataset.court = m.charAt(0).toUpperCase() + m.slice(1); } });
    const cible = src || $('#creerbtn');
    if (!cible || (G.Pages && G.Pages.lectureSeule && G.Pages.lectureSeule())) { f.hidden = true; return; }
    f.hidden = false;
    const t = src ? (src.textContent || '').replace(/\s+/g, ' ').trim() : 'Créer';
    const lib = t.length > 18 ? (t.split(' ').slice(0, 2).join(' ').length <= 18 ? t.split(' ').slice(0, 2).join(' ') : 'Nouveau') : t;
    if (f.dataset.lib !== lib) { f.innerHTML = svg(IC.plus) + '<span>' + esc(lib) + '</span>'; f.dataset.lib = lib; f.setAttribute('aria-label', t); }
    if (src) src.classList.add('tel-fab-src');
    f.onclick = () => cible.click();
  }

  // ---- Aide repliée sous le titre : un toucher l’ouvre ----
  function sousTitres() {
    document.querySelectorAll('#main .page-head .sub:not([data-tel-sub]), #main .page > p.help:not([data-tel-sub])').forEach((p) => {
      p.dataset.telSub = '1'; p.addEventListener('click', () => p.classList.toggle('tel-ouvert'));
    });
  }

  let att = 0, dernier = 0;
  function ajuster() {
    if (!MQ.matches) { fermerFeuille(); H.classList.remove('tel-cherche'); const f = $('#tel-fab'); if (f) f.hidden = true; document.querySelectorAll('.tel-fab-src').forEach((x) => x.classList.remove('tel-fab-src')); return; }
    const b = barre(); if (b) majBarre(b);
    fab(); sousTitres(); boutonsTexte();
  }
  // Boutons avec un nom dans les pages : même taille, deux par ligne (29/11 soir)
  function boutonsTexte() {
    document.querySelectorAll('#main :is(.toolbar, .btn-row, .rs-acts, .rs-h-b, .ap-act) > .btn:not(.tel-bt)').forEach((b) => {
      if (b.closest('.page-head, .hb-menu, table, .modal-ov')) return;
      if ((b.textContent || '').replace(/\s+/g, '').length > 1) b.classList.add('tel-bt');
    });
  }
  new MutationObserver(() => { cancelAnimationFrame(att); att = requestAnimationFrame(ajuster); }).observe(document.getElementById('main') || document.body, { childList: true, subtree: true });
  addEventListener('hashchange', () => { H.classList.remove('tel-cherche'); fermerFeuille(); setTimeout(ajuster, 0); });
  addEventListener('scroll', () => {
    const y = scrollY; H.classList.toggle('tel-defile', y > 60);
    const f = $('#tel-fab'); if (f) f.classList.toggle('court', y > dernier + 4 && y > 120); if (y < dernier - 4) f && f.classList.remove('court');
    dernier = y;
  }, { passive: true });
  addEventListener('online', ajuster); addEventListener('offline', ajuster);
  MQ.addEventListener('change', ajuster);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fermerFeuille(); });
  // Appli installable : le service garde le logiciel dans le téléphone (pas dans la fenêtre Windows).
  if ('serviceWorker' in navigator && !(window.chrome && window.chrome.webview) && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  G.Telephone = Object.assign(G.Telephone || {}, { feuille, fermerFeuille, aideInstall });
  ajuster();
})(window);
