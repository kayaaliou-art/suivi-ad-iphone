// Version 1 : impressions et extractions réglées par l’administrateur (choix des lignes et colonnes,
// « Ouvrir avec… », orientation par défaut), sauvegarde datée dans un dossier et envoi par mail.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  const esc = U.esc;
  const norm = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const estAdmin = () => !(P.estUtilisateur && P.estUtilisateur());

  // ---------- Réglages ----------
  const OUVRIR = [['auto', 'Ouvrir avec le programme habituel (Word, Excel)'], ['choisir', 'Demander avec quel programme ouvrir (« Ouvrir avec… »)'], ['non', 'Ne pas ouvrir, seulement enregistrer']];
  const ORIENT = [['auto', 'Automatique'], ['portrait', 'Portrait'], ['landscape', 'Paysage']];
  P.imprReglage = (cle, def) => S.param(cle, def);
  P.ouvrirAvec = null; // choix fait dans l’aperçu pour l’export en cours

  // Les exports Word et Excel passent par « saveFile » : on y ajoute le programme d’ouverture choisi
  const call0 = API.call;
  API.call = function (op) {
    if (op && op.op === 'saveFile' && op.open && !op.openWith) op = Object.assign({}, op, { openWith: P.ouvrirAvec || String(S.param('impr_ouvrir', 'auto')) });
    return call0.apply(this, [op].concat([].slice.call(arguments, 1)));
  };

  // ---------- Aperçu : choix des lignes et des colonnes ----------
  const cleDoc = z => {
    if (z._doc && z._doc.id) return 'doc:' + z._doc.id;
    const b = z.querySelector('.phead b');
    const t = (b && b.textContent) || (z.querySelector('h1, h2, h3') || {}).textContent || 'document';
    return 'titre:' + norm(t).replace(/\d+/g, '').replace(/\b(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/g, '').replace(/[^a-z]+/g, ' ').trim().slice(0, 60);
  };
  const tablesDe = z => [...z.querySelectorAll('.pbody table, table')].filter((t, i, a) => a.indexOf(t) === i && t.rows.length > 1 && !t.closest('.pv-side'));
  function grille(tb) {
    const g = [];
    [...tb.rows].forEach((tr, i) => {
      g[i] = g[i] || [];
      let c = 0;
      [...tr.cells].forEach(td => {
        while (g[i][c]) c++;
        const span = Number(td.dataset.cs0 || td.colSpan) || 1, rs = Number(td.rowSpan) || 1;
        for (let a = 0; a < rs && i + a < tb.rows.length; a++) { g[i + a] = g[i + a] || []; for (let b = 0; b < span; b++) g[i + a][c + b] = { td, c0: c, span }; }
        c += span;
      });
    });
    return g;
  }
  function colonnes(tb) {
    const g = grille(tb), nc = Math.max(0, ...g.map(r => r.length));
    const head = tb.tHead ? [...tb.tHead.rows] : [tb.rows[0]];
    const iLast = head.length ? [...tb.rows].indexOf(head[head.length - 1]) : 0;
    const out = [];
    for (let c = 0; c < nc; c++) {
      let lab = '';
      for (let i = iLast; i >= 0 && !lab; i--) { const x = g[i] && g[i][c]; if (x) lab = x.td.textContent.replace(/\s+/g, ' ').trim(); }
      out.push(lab || 'Colonne ' + (c + 1));
    }
    return out;
  }
  function appliquerColonnes(tb, cachees) {
    [...tb.querySelectorAll('.pv-coff')].forEach(td => td.classList.remove('pv-coff'));
    [...tb.querySelectorAll('[data-cs0]')].forEach(td => { td.colSpan = Number(td.dataset.cs0); delete td.dataset.cs0; });
    if (!cachees.size) return;
    const g = grille(tb), vus = new Set();
    g.forEach(r => r.forEach(x => {
      if (!x || vus.has(x.td)) return; vus.add(x.td);
      let visibles = 0; for (let b = 0; b < x.span; b++) if (!cachees.has(x.c0 + b)) visibles++;
      if (!visibles) x.td.classList.add('pv-coff');
      else if (visibles < x.span) { x.td.dataset.cs0 = x.span; x.td.colSpan = visibles; }
    }));
  }
  const titreTableau = (tb, i) => {
    let p = tb.previousElementSibling, n = 0;
    while (p && n < 3) { if (/^H[1-6]$/.test(p.tagName) || p.classList.contains('sy-h') || p.classList.contains('ptitle')) return p.textContent.trim().slice(0, 50); p = p.previousElementSibling; n++; }
    const cap = tb.caption && tb.caption.textContent.trim();
    return cap || 'Tableau ' + (i + 1);
  };
  // Les cases cachées sont retirées le temps de l’export Word ou Excel, puis remises
  function retirerCaches(z) {
    const mis = [];
    z.querySelectorAll('.pv-coff, tr.pv-rowoff').forEach(n => { const m = document.createComment('pv'); n.replaceWith(m); mis.push([m, n]); });
    return () => mis.forEach(([m, n]) => m.replaceWith(n));
  }

  function enrichir(ov) {
    if (ov._v23) return; ov._v23 = true;
    const z = ov.querySelector('#printzone'); if (!z) return;
    const side = ov.querySelector('.pv-side'), btnPrint = side.querySelector('[data-print]');
    const relancer = () => { const s = side.querySelector('[data-o]'); if (s) s.dispatchEvent(new Event('change')); };
    // Orientation par défaut choisie par l’administrateur
    const o = String(S.param('impr_orient', 'auto'));
    if (o !== 'auto') { const s = side.querySelector('[data-o]'); if (s && s.value === 'auto') { s.value = o; setTimeout(relancer, 0); } }
    // « Ouvrir avec » pour les exports Word et Excel
    P.ouvrirAvec = String(S.param('impr_ouvrir', 'auto'));
    const bw = side.querySelector('[data-word]');
    if (bw) {
      const l = document.createElement('label'); l.className = 'pv-ow';
      l.innerHTML = `Après l’export Word ou Excel<select data-ow>${OUVRIR.map(([v, t]) => `<option value="${v}" ${v === P.ouvrirAvec ? 'selected' : ''}>${esc(t.replace(/ \(.*\)$/, ''))}</option>`).join('')}</select>`;
      bw.before(l);
      l.querySelector('select').onchange = e => { P.ouvrirAvec = e.target.value; };
    }
    ['[data-word]', '[data-xls]'].forEach(sel => {
      const b = side.querySelector(sel); if (!b || !b.onclick) return;
      const f0 = b.onclick;
      b.onclick = async ev => { const remettre = retirerCaches(z); try { await f0.call(b, ev); } finally { remettre(); } };
    });
    const fermer = () => { document.body.classList.remove('pv-pick'); P.ouvrirAvec = null; };
    side.querySelectorAll('[data-x], [data-print]').forEach(b => b.addEventListener('click', fermer));
    new MutationObserver((m, obs) => { if (!document.body.contains(ov)) { fermer(); obs.disconnect(); } }).observe(document.body, { childList: true });

    // Lignes et colonnes
    const tbs = tablesDe(z).filter(t => colonnes(t).length >= 2);
    if (!tbs.length) return;
    const cle = 'impr_choix:' + cleDoc(z);
    let defaut = null; try { defaut = JSON.parse(S.param(cle, '') || 'null'); } catch (e) { defaut = null; }
    const etat = tbs.map((tb, i) => ({ tb, cols: colonnes(tb), cachees: new Set(defaut && defaut[i] ? defaut[i].filter(n => n < colonnes(tb).length) : []) }));
    etat.forEach(x => appliquerColonnes(x.tb, x.cachees));
    if (defaut && defaut.some(a => a && a.length)) setTimeout(relancer, 0);
    const permis = estAdmin() || String(S.param('impr_choix_user', '1')) !== '0';
    if (!permis) return;
    const box = document.createElement('details'); box.className = 'pv-lc'; box.open = !!(defaut && defaut.some(a => a && a.length));
    box.innerHTML = `<summary>${UI.lu('list-checks')} Lignes et colonnes</summary>
      <p class="pv-aide">Décoche les colonnes à ne pas imprimer. Pour les lignes, active le choix puis clique sur une ligne du tableau pour la retirer ou la remettre.</p>
      ${etat.map((x, i) => `<div class="pv-tb" data-i="${i}">${etat.length > 1 ? `<b>${esc(titreTableau(x.tb, i))}</b>` : ''}<div class="pv-cols">${x.cols.map((c, k) => `<label class="pv-ck"><input type="checkbox" data-c="${k}" ${x.cachees.has(k) ? '' : 'checked'}> ${esc(c.slice(0, 40))}</label>`).join('')}</div></div>`).join('')}
      <label class="pv-ck"><input type="checkbox" data-pick> Choisir les lignes (clic sur une ligne)</label>
      <div class="pv-lc-b"><button class="btn mini" data-tout>Tout remettre</button>${estAdmin() ? '<button class="btn mini" data-def title="Ce choix de colonnes s’appliquera à chaque impression de ce document, pour tous">Garder ce choix par défaut</button>' : ''}</div>
      <p class="pv-aide pv-nb"></p>`;
    btnPrint.before(box);
    const compter = () => { const n = z.querySelectorAll('tr.pv-rowoff').length, c = etat.reduce((s, x) => s + x.cachees.size, 0); box.querySelector('.pv-nb').textContent = n || c ? `${c} colonne(s) et ${n} ligne(s) retirée(s)` : ''; };
    box.querySelectorAll('.pv-tb').forEach(d => d.addEventListener('change', e => {
      const x = etat[Number(d.dataset.i)], k = Number(e.target.dataset.c);
      if (e.target.checked) x.cachees.delete(k); else x.cachees.add(k);
      if (x.cachees.size >= x.cols.length) { x.cachees.delete(k); e.target.checked = true; UI.toast('Garde au moins une colonne'); }
      appliquerColonnes(x.tb, x.cachees); compter(); relancer();
    }));
    const edit = side.querySelector('[data-ed]');
    box.querySelector('[data-pick]').onchange = e => {
      document.body.classList.toggle('pv-pick', e.target.checked);
      z.contentEditable = e.target.checked ? 'false' : (edit && edit.checked ? 'true' : 'false');
      relancer();
    };
    z.addEventListener('click', e => {
      if (!document.body.classList.contains('pv-pick')) return;
      const tr = e.target.closest('tr'); if (!tr || !z.contains(tr) || (tr.parentElement && tr.parentElement.tagName === 'THEAD')) return;
      e.preventDefault(); tr.classList.toggle('pv-rowoff'); compter();
    });
    box.querySelector('[data-tout]').onclick = () => {
      etat.forEach(x => { x.cachees.clear(); appliquerColonnes(x.tb, x.cachees); });
      z.querySelectorAll('tr.pv-rowoff').forEach(tr => tr.classList.remove('pv-rowoff'));
      box.querySelectorAll('[data-c]').forEach(c => { c.checked = true; });
      compter(); relancer();
    };
    const bd = box.querySelector('[data-def]');
    if (bd) bd.onclick = async () => {
      if (!(await P.demanderAdmin('Garder ce choix'))) return;
      const v = etat.map(x => [...x.cachees].sort((a, b) => a - b));
      await S.setParamCalme(cle, v.some(a => a.length) ? JSON.stringify(v) : null, 'Impression : colonnes retirées par défaut');
      S.changed && S.changed('parametres');
      UI.toast(v.some(a => a.length) ? 'Choix gardé pour ce document' : 'Plus de colonnes retirées par défaut', 'ok');
    };
    compter();
  }
  const print0 = window.print;
  window.print = function () {
    const r = print0.apply(this, arguments);
    const ov = document.querySelector('.pv-ov');
    if (ov) enrichir(ov);
    return r;
  };
  P.enrichirApercu = enrichir;

  // ---------- Paramètres > Impressions et extractions (administrateur) ----------
  P.cardImpressions = function (el) {
    const c = P.card(el, 'Impressions et extractions');
    const v = (k, d) => String(S.param(k, d));
    const choix = S.all('parametres').filter(p => /^impr_choix:/.test(p.cle) && p.valeur);
    const nomCle = k => k.replace(/^impr_choix:(doc|titre):/, '').replace(/^./, m => m.toUpperCase());
    c.innerHTML = `<p class="help">Ces réglages valent pour tout le monde. L’utilisateur trouve ce que l’administrateur a défini et imprime normalement.</p>
      <div class="form-grid ip-f">
        <label>Montrer la mise en page avant d’imprimer<select data-k="impr_apercu"><option value="1" ${v('impr_apercu', '1') !== '0' ? 'selected' : ''}>Oui</option><option value="0" ${v('impr_apercu', '1') === '0' ? 'selected' : ''}>Non, imprimer tout de suite</option></select></label>
        <label>Marges (cm)<input type="number" step="0.5" min="0" max="6" data-k="impr_marge" value="${esc(v('impr_marge', '2.5'))}"></label>
        <label>Orientation par défaut<select data-k="impr_orient">${ORIENT.map(([k, t]) => `<option value="${k}" ${v('impr_orient', 'auto') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Après un export Word ou Excel<select data-k="impr_ouvrir">${OUVRIR.map(([k, t]) => `<option value="${k}" ${v('impr_ouvrir', 'auto') === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <label>Les utilisateurs peuvent choisir les lignes et colonnes<select data-k="impr_choix_user"><option value="1" ${v('impr_choix_user', '1') !== '0' ? 'selected' : ''}>Oui, pour leur impression</option><option value="0" ${v('impr_choix_user', '1') === '0' ? 'selected' : ''}>Non, seulement l’administrateur</option></select></label>
      </div>
      <div class="btn-row"><button class="btn primary" data-save>${UI.lu('save')} Enregistrer</button><button class="btn" data-mod>${UI.lu('file-text')} Modèles d’impression Word et Excel</button></div>
      <h3 class="ip-h">Colonnes retirées par défaut</h3>
      ${choix.length ? `<table class="evlist"><thead><tr><th>Document</th><th>Colonnes retirées</th><th></th></tr></thead><tbody>${choix.map(p => { let a = []; try { a = JSON.parse(p.valeur); } catch (e) { a = []; } return `<tr><td>${esc(nomCle(p.cle))}</td><td>${a.map((x, i) => x.length ? (a.length > 1 ? 'tableau ' + (i + 1) + ' : ' : '') + 'colonnes ' + x.map(n => n + 1).join(', ') : '').filter(Boolean).join(' ; ')}</td><td><button class="mini" data-del="${esc(p.cle)}">${UI.lu('x')} Effacer</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">Aucun pour l’instant. Dans l’aperçu d’une impression, décoche des colonnes puis clique sur « Garder ce choix par défaut ».</p>'}
      <h3 class="ip-h">Modèles Word et Excel chargés</h3>
      <p class="help">Un modèle chargé dans « Modèles d’impression » sort tel quel : police, tailles, couleurs, logo, marges et colonnes restent ceux du fichier. Seuls les mots entre accolades, comme {prestataire}, sont remplacés par les données.</p>`;
    c.querySelector('[data-save]').onclick = async () => {
      if (!(await P.demanderAdmin('Réglages d’impression'))) return;
      const lib = { impr_apercu: 'Impressions : montrer la mise en page avant d’imprimer (1 = oui, 0 = non)', impr_marge: 'Impressions : marges en cm (haut, bas, gauche, droite)', impr_orient: 'Impressions : orientation par défaut', impr_ouvrir: 'Exports : programme d’ouverture', impr_choix_user: 'Impressions : choix des lignes et colonnes par les utilisateurs' };
      await S.setParams([...c.querySelectorAll('[data-k]')].map(x => [x.dataset.k, x.value, lib[x.dataset.k]]));
      UI.toast('Réglages d’impression enregistrés', 'ok');
    };
    c.querySelector('[data-mod]').onclick = () => { P.paramTab = 'modeles'; App.render(); };
    c.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!(await P.demanderAdmin('Effacer'))) return;
      await S.setParams([[b.dataset.del, null]]); UI.toast('Choix effacé', 'ok'); App.render();
    });
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    const bar = el.querySelector('.param-tabs');
    if (!bar) return;
    const b = document.createElement('button'); b.className = 'tab' + (P.paramTab === 'impr' ? ' on' : ''); b.dataset.pt = 'impr';
    b.innerHTML = UI.lu('printer') + ' Impressions et extractions';
    b.onclick = () => { P.paramTab = 'impr'; App.render(); };
    const mod = bar.querySelector('[data-pt="modeles"]');
    if (mod) mod.before(b); else bar.appendChild(b);
    if (P.paramTab === 'impr') {
      bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
      [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
      P.cardImpressions(el);
    }
  };
})(window);

// Sauvegarde : rappel, copie datée dans un dossier, envoi par mail avec la sauvegarde en pièce jointe.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  const esc = U.esc;
  const jours = () => { const n = U.num(S.param('sauv_rappel_jours', 7)); return n === null ? 7 : n; };
  const derniere = () => S.param('sauv_derniere', '');
  const noter = () => S.setParamCalme('sauv_derniere', U.iso(U.todayReal()), 'Sauvegarde : dernière copie hors de l’ordinateur');
  const depuis = () => { const d = U.dn(derniere()); return d === null ? null : U.todayReal() - d; };

  P.sauvCopieDatee = async function (choisir) {
    try {
      const r = await API.call({ op: 'backupCopy', dir: S.param('dossier_sauvegarde', ''), choose: !!choisir });
      if (!r || r.cancelled) return false;
      if (r.dir && r.dir !== S.param('dossier_sauvegarde', '')) await S.setParamCalme('dossier_sauvegarde', r.dir, 'Sauvegarde : dossier des copies datées');
      await noter();
      UI.toast('Sauvegarde datée enregistrée : ' + r.path, 'ok');
      App.render();
      return r;
    } catch (e) { UI.toast('Sauvegarde impossible : ' + (e.message || e), 'err'); return false; }
  };
  P.sauvMail = async function () {
    const auj = U.fmtDate(U.iso(U.todayReal()));
    const to = S.param('sauv_mail', '');
    try {
      const r = await API.call({ op: 'backupMail', to, subject: 'Sauvegarde Suivi AD du ' + auj, body: `Bonjour,\n\nCi-joint la sauvegarde du logiciel Suivi AD du ${auj}.\nPour la remettre en place : Données et sauvegardes > Restaurer une sauvegarde.\n${App.session && App.session.secured ? 'Le fichier est protégé : il ne s’ouvre qu’avec le mot de passe du logiciel.\n' : ''}\nCordialement,\n` });
      if (!r) return false;
      await noter();
      const ko = await UI.modal('Mail préparé', `<p>Le brouillon s’ouvre dans ta messagerie avec la sauvegarde en pièce jointe${to ? ' pour <b>' + esc(to) + '</b>' : ''}. Vérifie puis clique sur Envoyer.</p><p class="help">Si rien ne s’ouvre, ou si ta messagerie est en ligne (Gmail, Outlook sur le web), ouvre le dossier et glisse le fichier « ${esc(String(r.attachment || '').split(/[\\/]/).pop())} » dans un nouveau mail.</p>`, [{ label: 'Fermer', value: null }, { label: 'Montrer le fichier', value: 'show', primary: true }]);
      if (ko === 'show') API.call({ op: 'showFile', path: r.attachment || r.path }).catch(() => {});
      App.render();
      return r;
    } catch (e) { UI.toast('Mail non préparé : ' + (e.message || e), 'err'); return false; }
  };
  P.sauvMenu = async function (faite) {
    const d = derniere(), n = depuis();
    const v = await UI.modal(faite ? 'Sauvegarde faite' : 'Sauvegarder', `${faite ? '<p>Les données sont enregistrées dans le dossier des sauvegardes de l’ordinateur.</p>' : ''}
      <p>Pour ne rien perdre si l’ordinateur tombe en panne, garde aussi une copie ailleurs.</p>
      <p class="help">Dernière copie hors de l’ordinateur : <b>${d ? U.fmtDate(d) + (n !== null ? ' (il y a ' + n + ' jour' + (n > 1 ? 's' : '') + ')' : '') : 'jamais'}</b>. Rappel tous les ${jours()} jours.</p>`,
      [{ label: 'Plus tard', value: null }, { label: 'Envoyer par mail', value: 'mail' }, { label: 'Copie datée dans un dossier', value: 'copie', primary: true }]);
    if (v === 'copie') return P.sauvCopieDatee(false);
    if (v === 'mail') return P.sauvMail();
  };
  const sm0 = App.sauverMaintenant;
  App.sauverMaintenant = async function () {
    let ok = true;
    try { await API.call({ op: 'backup' }); } catch (e) { ok = false; }
    if (!ok) return sm0 && sm0.apply(this, arguments);
    return P.sauvMenu(true);
  };

  // Rappel dans les urgences
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0.apply(this, arguments);
    const n = jours(); if (!(n > 0)) return;
    const d = U.dn(derniere());
    if (d !== null && T - d < n) return;
    ev({ date: T, quoi: 'Faire une copie de sauvegarde hors de l’ordinateur (' + (d === null ? 'jamais faite' : 'dernière le ' + U.fmtDate(derniere())) + ')', statut: 'à faire', sujet: 'Sauvegarde', page: 'donnees', ord: 320, bloc: 3 });
  };

  // Carte dans « Données et sauvegardes »
  P.cardSauvDatee = function (el) {
    const c = P.card(el, 'Copie datée et envoi par mail');
    const d = derniere(), n = depuis(), dir = S.param('dossier_sauvegarde', '');
    c.innerHTML = `<p>Dernière copie hors de l’ordinateur : <b>${d ? U.fmtDate(d) + (n !== null ? ' (il y a ' + n + ' j)' : '') : 'jamais'}</b>${dir ? ` · dossier : <code>${esc(dir)}</code>` : ''}</p>
      <div class="btn-row"><button class="btn primary" data-sv="copie">${UI.lu('database-backup')} Copie datée maintenant</button><button class="btn" data-sv="choisir">${UI.lu('folder-open')} Autre dossier…</button><button class="btn" data-sv="mail">${UI.lu('mail')} Envoyer par mail</button></div>
      <p class="help">La copie porte la date et l’heure dans son nom, par exemple « Suivi AD - sauvegarde du 2026-10-28 à 17h30 ». Le mail s’ouvre en brouillon dans Outlook (ou ta messagerie) avec la sauvegarde jointe ; tu n’as plus qu’à l’envoyer.</p>
      <div class="form-grid ip-f">
        <label>Rappel dans les urgences tous les (jours, 0 = jamais)<input type="number" min="0" max="90" data-k="sauv_rappel_jours" value="${esc(String(jours()))}"></label>
        <label>Adresse mail pour l’envoi<input type="email" data-k="sauv_mail" value="${esc(S.param('sauv_mail', ''))}" placeholder="nom@exemple.com"></label>
      </div>
      <div class="btn-row"><button class="btn" data-sv="save">${UI.lu('save')} Enregistrer ces réglages</button></div>`;
    c.querySelectorAll('[data-sv]').forEach(b => b.onclick = async () => {
      const a = b.dataset.sv;
      if (a === 'copie') P.sauvCopieDatee(false);
      else if (a === 'choisir') P.sauvCopieDatee(true);
      else if (a === 'mail') P.sauvMail();
      else if (a === 'save') {
        if (!(await P.demanderAdmin('Réglages de sauvegarde'))) return;
        await S.setParams([['sauv_rappel_jours', c.querySelector('[data-k="sauv_rappel_jours"]').value, 'Sauvegarde : rappel tous les N jours'], ['sauv_mail', c.querySelector('[data-k="sauv_mail"]').value.trim(), 'Sauvegarde : adresse mail']]);
        UI.toast('Réglages enregistrés', 'ok');
      }
    });
    return c.closest('.card');
  };
  const don0 = P.donnees;
  P.donnees = function (el) {
    don0.apply(this, arguments);
    if (!el.querySelector('.card') || el.querySelector('.lock-card, .verrou')) return;
    const k = P.cardSauvDatee(el), first = el.querySelector('.card');
    if (first && k && first !== k) first.after(k);
  };
})(window);

// Design (repères de conception de tableaux de bord) : bouton de densité près de « Colonnes »
// (même réglage que Apparence > Tableaux), suppression bien distincte, « Payé ce mois » comparé au mois d’avant.
(function (G) {
  const UI = G.UI;
  const CLE = 'tdb_apparence';
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || '{}'); } catch (e) { return {}; } };
  const estCompact = () => document.documentElement.classList.contains('dens-compact');
  const poser = d => { document.documentElement.classList.toggle('dens-compact', d); try { const a = lire(); a.densite = d ? 'compact' : 'confortable'; localStorage.setItem(CLE, JSON.stringify(a)); } catch (e) { /* stockage indisponible */ } };
  const g0 = UI.grid;
  UI.grid = function (root) {
    const r = g0.apply(this, arguments);
    try {
      const cb = root && root.querySelector && root.querySelector('[data-cols]');
      if (cb && !root.querySelector('[data-dens]')) {
        const b = document.createElement('button'); b.className = 'btn'; b.dataset.dens = '1';
        b._maj = () => { const d = estCompact(); b.innerHTML = UI.lu(d ? 'list' : 'menu') + (d ? ' Compact' : ' Confort'); b.title = d ? 'Lignes serrées : clique pour des lignes plus aérées' : 'Lignes aérées : clique pour voir plus de lignes à l’écran'; };
        b._maj();
        b.onclick = e => { e.stopPropagation(); poser(!estCompact()); document.querySelectorAll('[data-dens]').forEach(x => x._maj && x._maj()); };
        cb.after(b);
      }
    } catch (e) { /* barre d’outils absente */ }
    return r;
  };
})(window);

// Coupons carburant mois : rapport des entrées et sorties du mois, synthèse annuelle (A4, export Word et Excel par l’aperçu).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc, f = v => (v === null || v === undefined ? '' : U.fmtNum(Math.round(v)));
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const duMois = r => r.mois || String(r.date || '').slice(0, 7);
  const parCarnet = () => (P.couponsParCarnet ? P.couponsParCarnet() : 10);
  const nbEntree = r => U.n0(r.carnets) * parCarnet() + U.n0(r.coupons);
  const mtEntree = r => (G.L.formuleOu || ((i, v, r) => r))('coupons_montant_entree', { valeur: U.n0(r.valeur), carnets: U.n0(r.carnets), par_carnet: parCarnet(), coupons: U.n0(r.coupons) }, U.n0(r.valeur) * nbEntree(r));
  const mtSortie = r => U.n0(r.valeur) * U.n0(r.nombre);
  const parDate = (a, b) => String(a.date || '').localeCompare(String(b.date || ''));
  const sig = () => P.syOutils.signatures(S.param('cp_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('cp_sig2', 'Visa de la Direction'));

  P.couponsBilan = function (m) {
    const e = P.etatDotations(m);
    const EN = S.all('coupons_entrees').filter(r => duMois(r) === m).sort(parDate);
    const SO = S.all('coupons_sorties').filter(r => duMois(r) === m).sort(parDate);
    const entrees = U.sum(EN.map(mtEntree)), sorties = U.sum(SO.map(mtSortie));
    const debut = U.num(e.c.solde_debut);
    const fin = debut === null ? null : (G.L.formuleOu || ((i, v, r) => r))('coupons_coffre_fin', { debut, entrees, distribues: e.cou, sorties }, debut + entrees - e.cou - sorties);
    return { m, e, EN, SO, entrees, sorties, debut, fin, distribue: e.cou, especes: e.esp, nbEntrees: U.sum(EN.map(nbEntree)), nbSorties: U.sum(SO.map(r => U.n0(r.nombre))) };
  };

  P.couponsRapportHtml = function (m) {
    const O = P.syOutils, B = P.couponsBilan(m), e = B.e;
    const L = e.L.filter(r => U.n0(r.dotation) || U.n0(r.coupons) || U.n0(r.especes));
    return `<div class="sy">
      ${O.entete('COUPONS CARBURANT · ENTRÉES ET SORTIES', 'Mois de ' + esc(mLong(m)) + ' · montants en FCFA')}
      <div class="sy-ks sy-ks5">${O.carte('Coffre au début du mois', B.debut === null ? '—' : f(B.debut), 'FCFA')}${O.carte('Entrées', f(B.entrees), B.nbEntrees + ' coupon(s)')}${O.carte('Distribués aux bénéficiaires', f(B.distribue), L.length + ' bénéficiaire(s)')}${O.carte('Sorties hors distribution', f(B.sorties), B.nbSorties + ' coupon(s)')}${O.carte('Coffre en fin de mois', B.fin === null ? '—' : f(B.fin), 'début + entrées − sorties', 'main')}</div>
      <h2>Entrées au coffre</h2>
      ${B.EN.length ? `<table class="sy-tb"><thead><tr><th>Date</th><th>Provenance</th><th>BC</th><th>Valeur</th><th>Carnets</th><th>Coupons</th><th>Montant</th><th>Réf. coupons</th></tr></thead><tbody>${B.EN.map(r => `<tr><td>${esc(U.fmtDate(r.date))}</td><td>${esc(r.provenance || '')}</td><td>${esc(r.bc || '')}</td><td class="r">${f(r.valeur)}</td><td class="r">${f(r.carnets)}</td><td class="r">${f(r.coupons)}</td><td class="r"><b>${f(mtEntree(r))}</b></td><td>${esc(r.ref_coupons || '')}</td></tr>`).join('')}<tr class="tot"><td colspan="6">Total des entrées</td><td class="r">${f(B.entrees)}</td><td></td></tr></tbody></table>` : '<p class="sy-note">Aucune entrée ce mois.</p>'}
      <h2>Distribution du mois (état des dotations)</h2>
      ${L.length ? `<table class="sy-tb"><thead><tr><th>Bénéficiaire</th><th>Dotation</th><th>Coupons</th><th>Espèces</th><th>Explication</th></tr></thead><tbody>${L.map(r => `<tr><td>${esc(r.utilisateur || '')}</td><td class="r">${f(r.dotation)}</td><td class="r">${f(r.coupons)}</td><td class="r">${f(r.especes)}</td><td>${esc(r.explication || '')}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${f(e.aut)}</td><td class="r">${f(e.cou)}</td><td class="r">${f(e.esp)}</td><td></td></tr></tbody></table>` : '<p class="sy-note">Pas encore d’état pour ce mois.</p>'}
      <h2>Sorties en cours de mois (hors distribution)</h2>
      ${B.SO.length ? `<table class="sy-tb"><thead><tr><th>Date</th><th>Réf. coupon</th><th>Bénéficiaire</th><th>Motif</th><th>Valeur</th><th>Nombre</th><th>Montant</th></tr></thead><tbody>${B.SO.map(r => `<tr><td>${esc(U.fmtDate(r.date))}</td><td>${esc(r.ref_coupon || '')}</td><td>${esc(r.beneficiaire || '')}</td><td>${esc(r.motif || '')}</td><td class="r">${f(r.valeur)}</td><td class="r">${f(r.nombre)}</td><td class="r"><b>${f(mtSortie(r))}</b></td></tr>`).join('')}<tr class="tot"><td colspan="6">Total des sorties</td><td class="r">${f(B.sorties)}</td></tr></tbody></table>` : '<p class="sy-note">Aucune sortie hors distribution ce mois.</p>'}
      ${sig()}
    </div>`;
  };

  P.couponsSyntheseHtml = function (y) {
    const O = P.syOutils;
    const mois = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0'));
    const B = mois.map(m => P.couponsBilan(m));
    const tot = k => U.sum(B.map(b => b[k] || 0));
    const fait = B.filter(b => b.e.L.length || b.EN.length || b.SO.length);
    const dernier = fait.length ? fait[fait.length - 1] : null;
    const benef = new Map();
    B.forEach(b => b.e.L.forEach(r => { const k = r.utilisateur || '—'; if (!benef.has(k)) benef.set(k, { nom: k, dot: 0, cou: 0, esp: 0, n: 0 }); const x = benef.get(k); x.dot += U.n0(r.dotation); x.cou += U.n0(r.coupons); x.esp += U.n0(r.especes); x.n++; }));
    const LB = [...benef.values()].sort((a, b) => (b.cou + b.esp) - (a.cou + a.esp));
    const g = O.imageGraphique({ type: 'bar', data: { labels: U.MOIS_COURT, datasets: [{ label: 'Entrées', data: B.map(b => b.entrees), backgroundColor: O.GRIS }, { label: 'Distribués', data: B.map(b => b.distribue), backgroundColor: O.ROUGE, stack: 's' }, { label: 'Sorties hors distribution', data: B.map(b => b.sorties), backgroundColor: '#f4a259', stack: 's' }] }, options: { scales: { x: { ticks: { font: { size: 9 } } }, y: { ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } } } } }, 640, 220);
    const k = v => (v ? f(v / 1000) + 'k' : '');
    return `<div class="sy">
      ${O.entete('COUPONS CARBURANT · SYNTHÈSE ' + y, 'Entrées au coffre, distribution aux bénéficiaires et sorties en cours de mois · FCFA')}
      <div class="sy-ks sy-ks5">${O.carte('Entrées ' + y, f(tot('entrees')), tot('nbEntrees') + ' coupon(s)')}${O.carte('Distribués', f(tot('distribue')), fait.length + ' mois')}${O.carte('Sorties hors distribution', f(tot('sorties')), tot('nbSorties') + ' coupon(s)')}${O.carte('Espèces versées', f(tot('especes')), 'FCFA')}${O.carte('Coffre à la fin de ' + (dernier ? U.MOIS_LONG[Number(dernier.m.slice(5)) - 1] : '—'), dernier && dernier.fin !== null ? f(dernier.fin) : '—', 'FCFA', 'main')}</div>
      <h2>Mois par mois</h2><div class="sy-g1">${g}</div>
      <table class="sy-tb sy-tb12"><thead><tr><th></th>${U.MOIS_COURT.map(x => `<th>${x}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        <tr><td>Coffre au début</td>${B.map(b => `<td class="r">${b.debut === null ? '' : k(b.debut)}</td>`).join('')}<td></td></tr>
        <tr><td>Entrées</td>${B.map(b => `<td class="r">${k(b.entrees)}</td>`).join('')}<td class="r"><b>${f(tot('entrees'))}</b></td></tr>
        <tr><td>Distribués</td>${B.map(b => `<td class="r">${k(b.distribue)}</td>`).join('')}<td class="r"><b>${f(tot('distribue'))}</b></td></tr>
        <tr><td>Sorties hors distribution</td>${B.map(b => `<td class="r">${k(b.sorties)}</td>`).join('')}<td class="r"><b>${f(tot('sorties'))}</b></td></tr>
        <tr><td>Espèces</td>${B.map(b => `<td class="r">${k(b.especes)}</td>`).join('')}<td class="r"><b>${f(tot('especes'))}</b></td></tr>
        <tr class="tot"><td>Coffre en fin de mois</td>${B.map(b => `<td class="r">${b.fin === null ? '' : k(b.fin)}</td>`).join('')}<td></td></tr></tbody></table>
      <p class="sy-note">k = milliers de FCFA. Coffre en fin de mois = début + entrées − distribués − sorties.</p>
      <h2>Par bénéficiaire</h2>
      ${LB.length ? `<table class="sy-tb"><thead><tr><th>Bénéficiaire</th><th>Mois</th><th>Dotations</th><th>Coupons</th><th>Espèces</th></tr></thead><tbody>${LB.map(x => `<tr><td>${esc(x.nom)}</td><td class="r">${x.n}</td><td class="r">${f(x.dot)}</td><td class="r">${f(x.cou)}</td><td class="r">${f(x.esp)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td></td><td class="r">${f(U.sum(LB.map(x => x.dot)))}</td><td class="r">${f(tot('distribue'))}</td><td class="r">${f(tot('especes'))}</td></tr></tbody></table>` : '<p class="sy-note">Aucun état de dotation cette année.</p>'}
      ${sig()}
    </div>`;
  };
  P.couponsRapport = m => { UI.printDoc('Coupons carburant · entrées et sorties ' + mLong(m), P.couponsRapportHtml(m), true); if (P.fitA4) P.fitA4(); };
  P.couponsSynthese = y => { UI.printDoc('Coupons carburant · synthèse ' + y, P.couponsSyntheseHtml(y), true); if (P.fitA4) P.fitA4(); };

  const d0 = P.dotations;
  P.dotations = function (el) {
    d0.apply(this, arguments);
    const m = P.dotMois || U.iso(U.todayReal()).slice(0, 7);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('[data-cprap]')) {
      const a = document.createElement('button'); a.className = 'btn'; a.dataset.cprap = '1';
      a.innerHTML = UI.lu('arrow-left-right') + ' Entrées et sorties du mois (A4)';
      a.onclick = () => P.couponsRapport(m);
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.cpsyn = '1';
      b.innerHTML = UI.lu('chart-column') + ' Synthèse annuelle (A4)';
      b.onclick = () => P.couponsSynthese(Number(m.slice(0, 4)));
      hb.insertBefore(b, hb.children[1] || null); hb.insertBefore(a, b);
    }
  };
})(window);

// Entrées et sorties (stock, coupons, carburant, entretien) : l’utilisateur peut toujours modifier ou ANNULER une ligne
// (elle ne compte plus, reste dans l’historique et se rétablit). Supprimer demande le mot de passe administrateur.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const ANNULABLES = { stock_mouvements: 'mouvement de stock', coupons_entrees: 'entrée de coupons', coupons_sorties: 'sortie de coupons', carburant: 'plein de carburant', entretien: 'entretien' };
  P.ANNULABLES = ANNULABLES;
  const all0 = S.all;
  S.allBrut = all0;
  S.all = t => { const r = all0(t); return ANNULABLES[t] ? r.filter(x => x.annule !== 'Oui') : r; };
  S.get = (t, id) => all0(t).find(r => r.id === id);
  P.annulees = t => all0(t).filter(x => x.annule === 'Oui');
  const resume = (t, r) => {
    const morceaux = [U.fmtDate(r.date || r.annule_le), r.sens, r.article || r.designation, r.beneficiaire || r.provenance || r.vehicule || r.immatriculation, r.motif || r.objet || r.travaux, r.quantite !== undefined && r.quantite !== null ? 'qté ' + U.fmtNum(r.quantite) : '', r.nombre ? r.nombre + ' coupon(s)' : '', r.valeur ? U.fmtNum(r.valeur) + ' FCFA' : '', r.montant ? U.fmtNum(r.montant) + ' FCFA' : ''];
    return morceaux.filter(Boolean).join(' · ') || ('ligne ' + r.id);
  };
  P.annulerLigne = async function (t, id) {
    await S.undoable('Annuler', () => S.update(t, id, { annule: 'Oui', annule_le: U.iso(U.todayReal()) }));
    UI.toastUndo ? UI.toastUndo('Ligne annulée : elle ne compte plus. « Annulées » pour la rétablir.') : UI.toast('Ligne annulée', 'ok');
    App.render();
  };
  P.voirAnnulees = async function (t) {
    const L = P.annulees(t).sort((a, b) => String(b.annule_le || '').localeCompare(String(a.annule_le || '')));
    const ov = UI.modal('Lignes annulées · ' + ANNULABLES[t], L.length ? `<p class="help">Elles ne comptent plus dans les totaux. « Rétablir » les remet comme avant. Seul l’administrateur peut les supprimer pour de bon.</p><table class="evlist"><thead><tr><th>Ligne</th><th>Annulée le</th><th></th></tr></thead><tbody>${L.map(r => `<tr><td>${esc(resume(t, r))}</td><td>${esc(U.fmtDate(r.annule_le))}</td><td class="nowrap"><button class="mini" data-ret="${r.id}">${UI.lu('rotate-ccw')} Rétablir</button> <button class="mini del" data-sup="${r.id}" title="Supprimer pour de bon (administrateur)">${UI.lu('trash-2')}</button></td></tr>`).join('')}</tbody></table>` : '<p>Aucune ligne annulée.</p>', [{ label: 'Fermer', value: null }]);
    setTimeout(() => {
      const m = document.querySelector('.modal-ov:last-of-type'); if (!m) return;
      m.querySelectorAll('[data-ret]').forEach(b => b.onclick = async () => { await S.update(t, Number(b.dataset.ret), { annule: null, annule_le: null }); b.closest('tr').remove(); UI.toast('Ligne rétablie', 'ok'); App.render(); });
      m.querySelectorAll('[data-sup]').forEach(b => b.onclick = async () => { try { await S.remove(t, Number(b.dataset.sup)); b.closest('tr').remove(); UI.toast('Ligne supprimée', 'ok'); App.render(); } catch (e) { /* refusé */ } });
    }, 60);
    return ov;
  };
  const g0 = UI.grid;
  UI.grid = function (root, cfg) {
    if (cfg && cfg.table && ANNULABLES[cfg.table] && !cfg._annul) {
      cfg = Object.assign({}, cfg, { _annul: true, actions: (cfg.actions || []).concat([{ label: 'Annuler', icon: 'rotate-ccw', title: 'Annuler cette ligne : elle ne compte plus et se rétablit quand tu veux (sans mot de passe)', run: o => P.annulerLigne(cfg.table, o.id) }]) });
      const t = cfg.table;
      const r = g0.call(this, root, cfg);
      const n = P.annulees(t).length;
      const cb = root.querySelector('[data-cols]');
      if (cb && n && !root.querySelector('[data-annul]')) {
        const b = document.createElement('button'); b.className = 'btn'; b.dataset.annul = '1';
        b.innerHTML = UI.lu('rotate-ccw') + ' Annulées (' + n + ')';
        b.title = 'Voir et rétablir les lignes annulées';
        b.onclick = e => { e.stopPropagation(); P.voirAnnulees(t); };
        cb.before(b);
      }
      return r;
    }
    return g0.apply(this, arguments);
  };
})(window);
