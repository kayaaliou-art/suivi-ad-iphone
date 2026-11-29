// v89 (24/11) : rôles et droits par page, sur le modèle d’AURELIUS (admin, direction, intendant, enseignant)
// mais réglables : l’administrateur crée ses rôles et choisit, page par page, Caché / Voir / Modifier.
// - Un compte « utilisateur » reçoit un rôle (sans rôle : « Attaché(e) de direction », qui modifie tout, comme avant).
// - L’administrateur garde tous les droits.
// - 24/11 : cinq niveaux (Tout, Modifier tout, Les siens, Voir, Caché), auteur de chaque ligne, cadenas « Protéger », corbeille.
// - « Voir » : la page s’ouvre en lecture seule (bandeau, et aucun ajout, changement ou suppression n’est enregistré).
// - « Caché » : la page disparaît du menu, de la recherche et des urgences (même mécanisme que « Pages réservées »).
// Réglages rangés dans les paramètres acces_roles et acces_role:<nom> (préfixe acces_ : seul un administrateur peut
// les modifier, contrôle fait aussi par la partie Windows).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  if (!P || !App || !S || !UI) return;
  const esc = U.esc;
  // Niveaux (24/11) : Tout, Modifier tout (supprime ce qu’il a ajouté), Les siens (ajoute, modifie et supprime ce qu’il a ajouté), Voir, Caché.
  const NIV = [['tout', 'Tout'], ['modifier', 'Modifier tout'], ['siens', 'Les siens'], ['voir', 'Voir'], ['cache', 'Caché']];
  const NIV_TXT = { tout: 'Tout', modifier: 'Modifier tout', siens: 'Les siens', voir: 'Voir seulement', cache: 'Caché' };
  const RANG = { tout: 4, modifier: 3, siens: 2, voir: 1, cache: 0 };
  // Pages jamais cachées / réservées à l’admin quel que soit le rôle
  const TOUJOURS = ['accueil'];
  const ADMIN_SEUL = ['securite'];
  const SENSIBLES = ['parametres', 'securite', 'journal', 'reseau', 'sauvegardes', 'import_export'];
  const ROLES_DEFAUT = [
    { id: 'ad', nom: 'Attaché(e) de direction', desc: 'Ajoute, modifie et supprime sur toutes les pages (comme un compte utilisateur jusqu’ici).', defaut: 'tout', pages: {} },
    { id: 'direction', nom: 'Direction', desc: 'Voit tout, ne modifie rien.', defaut: 'voir', pages: {} },
    { id: 'etudes', nom: 'Chargé(e) d’études', desc: 'Études technico-économiques ; voit les projets.', defaut: 'cache', pages: { etudes_dc: 'modifier', projets: 'voir' } },
    { id: 'visiteur', nom: 'Visiteur', desc: 'Lecture seule, sans les réglages ni la sécurité.', defaut: 'voir', pages: Object.fromEntries(SENSIBLES.map(p => [p, 'cache'])) }
  ];
  const lire = (cle, def) => { try { const v = S.param(cle, ''); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  P.roles = () => { const l = lire('acces_roles', null); return Array.isArray(l) && l.length ? l : JSON.parse(JSON.stringify(ROLES_DEFAUT)); };
  P.roleDe = user => { const id = S.param('acces_role:' + user, '') || 'ad'; const L = P.roles(); return L.find(r => r.id === id) || L.find(r => r.id === 'ad') || L[0]; };
  const estAdmin = () => !(P.estUtilisateur && P.estUtilisateur()) || Date.now() < (App.adminJusqua || 0);
  // Niveau de l’utilisateur connecté pour une page
  P.niveau = function (page) {
    if (!page) return 'tout';
    if (estAdmin()) return 'tout';
    if (ADMIN_SEUL.includes(page)) return 'voir';
    const r = P.roleDe(App.session && App.session.user);
    let n = (r.pages || {})[page] || r.defaut || 'tout';
    if (TOUJOURS.includes(page) && n === 'cache') n = 'voir';
    return n;
  };

  // ---------- Pages cachées : ajoutées à celles de « Pages réservées » ----------
  const pc0 = P.pagesCachees;
  if (pc0) P.pagesCachees = function (user) {
    const s = pc0.apply(this, arguments);
    try {
      if (P.estUtilisateur && P.estUtilisateur() && user === (App.session && App.session.user)) {
        (App.MENU || []).forEach(g => (g.items || []).forEach(it => { if (P.niveau(it[0]) === 'cache') s.add(it[0]); }));
        s.delete('accueil');
      }
    } catch (e) { console.warn('Rôles', e); }
    return s;
  };

  // ---------- Lecture seule : rien n’est enregistré depuis une page en « Voir » ----------
  const pageDeTable = t => (t === 'parametres' ? (App.page === 'parametres' ? 'parametres' : null) : (P.pageTable && P.pageTable(t)) || App.page);
  const bloque = t => { const pg = pageDeTable(t); return pg && P.niveau(pg) === 'voir' ? pg : null; };
  let dernierAvis = 0;
  const refus = pg => {
    if (Date.now() - dernierAvis > 3000) { dernierAvis = Date.now(); UI.toast('Lecture seule : ton rôle permet de voir « ' + nomPage(pg) + ' », pas de la modifier.', 'err'); }
    return Promise.reject(Object.assign(new Error('Lecture seule'), { lectureSeule: true }));
  };
  const nomPage = id => { for (const g of App.MENU || []) for (const it of g.items || []) if (it[0] === id) return it[1]; return id; };
  const garder = (nom, tableDe) => { const f0 = S[nom]; if (!f0) return; S[nom] = function () { const pg = bloque(tableDe(arguments)); return pg ? refus(pg) : f0.apply(this, arguments); }; };
  garder('insert', a => a[0]); garder('update', a => a[0]); garder('remove', a => a[0]); garder('batchUpdate', a => a[0]); garder('batchInsert', a => a[0]);

  // ---------- Droits par élément : auteur, protection, « Les siens » ----------
  // La partie Windows refait les mêmes contrôles : ici, ils évitent seulement un aller-retour et expliquent le refus.
  const SANS_PROP = ['parametres', 'listes', 'journal_modifs', 'corbeille_lignes'];
  P.aProprietaire = t => !!t && !SANS_PROP.includes(t);
  const moi = () => String((App.session && App.session.user) || '').trim().toLowerCase();
  P.estAMoi = r => !!(r && r.cree_par && String(r.cree_par).trim().toLowerCase() === moi());
  // Ce que je peux faire sur une ligne : { modifier, supprimer, proteger, pourquoi }
  P.droitsLigne = function (t, r) {
    const tout = { modifier: true, supprimer: true, proteger: true, pourquoi: '' };
    if (!P.aProprietaire(t) || !r || estAdmin()) return tout;
    const pg = pageDeTable(t); const rang = RANG[pg ? P.niveau(pg) : 'tout'] ?? 4;
    const aMoi = P.estAMoi(r), qui = r.cree_par ? ' (ajouté par ' + r.cree_par + ')' : '';
    const prot = Number(r.protege) === 1 && !aMoi;
    return {
      modifier: rang >= 2 && !prot && (rang >= 3 || aMoi),
      supprimer: rang >= 2 && !prot && (rang >= 4 || aMoi),
      proteger: aMoi,
      pourquoi: prot ? 'Élément protégé' + qui + ' : seuls son auteur et l’administrateur le changent.'
        : rang < 2 ? 'Lecture seule.'
        : rang === 2 && !aMoi ? 'Ton rôle permet de changer seulement ce que tu as ajouté' + qui + '.'
        : 'Ton rôle permet de supprimer seulement ce que tu as ajouté' + qui + '.'
    };
  };
  let dernierRefus = 0;
  const refusLigne = msg => {
    if (Date.now() - dernierRefus > 2500) { dernierRefus = Date.now(); UI.toast(msg, 'err'); }
    return Promise.reject(Object.assign(new Error(msg), { lectureSeule: true }));
  };
  const verif = (t, id, quoi, patch) => {
    const r = S.get(t, id); if (!r) return null;
    const d = P.droitsLigne(t, r);
    if (patch && 'protege' in patch && Object.keys(patch).length === 1) return d.proteger || estAdmin() ? null : 'Seule la personne qui a ajouté cette ligne peut la protéger.';
    return d[quoi] ? null : d.pourquoi;
  };
  const up0 = S.update;
  S.update = function (t, id, row) {
    const m = verif(t, id, 'modifier', row); if (m) return refusLigne(m);
    const r = S.get(t, id); const p = up0.apply(this, arguments);
    if (r && P.aProprietaire(t) && App.session && App.session.user) r.maj_par = App.session.user;
    return p;
  };
  const rm0 = S.remove;
  S.remove = function (t, id) { const m = verif(t, id, 'supprimer'); return m ? refusLigne(m) : rm0.apply(this, arguments); };
  const bu0 = S.batchUpdate;
  S.batchUpdate = function (t, pairs) {
    for (const [id, row] of pairs || []) { const m = verif(t, id, 'modifier', row); if (m) return refusLigne(m); }
    return bu0.apply(this, arguments);
  };
  // Une ligne ajoutée porte tout de suite le nom de son auteur (la base l’écrit de son côté).
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const full = await ins0.apply(this, arguments);
    if (full && P.aProprietaire(t) && App.session && App.session.user) { if (!full.cree_par) full.cree_par = App.session.user; full.maj_par = App.session.user; }
    return full;
  };
  const bi0 = S.batchInsert;
  if (bi0) S.batchInsert = async function (t, rows) {
    const n0 = S.all(t).length; const res = await bi0.apply(this, arguments);
    if (P.aProprietaire(t) && App.session && App.session.user) S.all(t).slice(n0).forEach(r => { if (!r.cree_par) r.cree_par = App.session.user; r.maj_par = App.session.user; });
    return res;
  };

  // Tableaux : qui a ajouté la ligne (au survol), cadenas « Protéger », cases verrouillées quand on ne peut pas les changer.
  const g0 = UI.grid;
  UI.grid = function (container, cfg) {
    const out = g0.apply(this, arguments);
    try { if (cfg && P.aProprietaire(cfg.table)) decorer(container, cfg.table); } catch (e) { console.warn('Droits', e); }
    return out;
  };
  const infoLigne = r => [r.cree_par ? 'Ajouté par ' + r.cree_par : '', r.maj_par && r.maj_par !== r.cree_par ? 'modifié en dernier par ' + r.maj_par : '', Number(r.protege) === 1 ? 'protégé' : ''].filter(Boolean).join(' · ');
  function decorer(container, t) {
    // Vue en cartes : même information au survol, cadenas dans le pied de la carte
    container.querySelectorAll('.ui-carte[data-id]').forEach(c => {
      const r = S.get(t, Number(c.dataset.id)); if (!r) return;
      const prot = Number(r.protege) === 1, info = infoLigne(r);
      if (info) c.title = info;
      c.classList.toggle('acc-prot', prot);
      if (prot) { const nb = c.querySelector('.ep-nom'); if (nb && !nb.querySelector('.acc-lock')) nb.insertAdjacentHTML('afterbegin', `<span class="acc-lock on" title="Protégé par ${esc(r.cree_par || 'son auteur')}">${UI.lu('lock')}</span> `); }
    });
    container.querySelectorAll('table.grid tbody tr[data-id]').forEach(tr => {
      const r = S.get(t, Number(tr.dataset.id)); if (!r) return;
      const d = P.droitsLigne(t, r), prot = Number(r.protege) === 1;
      const info = infoLigne(r);
      if (info) tr.title = info;
      tr.classList.toggle('acc-prot', prot);
      if (!d.modifier) {
        tr.classList.add('acc-ro');
        tr.querySelectorAll('td.ed').forEach(td => { td.classList.replace('ed', 'ro'); td.onclick = () => refusLigne(d.pourquoi).catch(() => { }); });
      }
      if (!d.supprimer) tr.querySelectorAll('[data-del]').forEach(b => { b.disabled = true; b.title = d.pourquoi; });
      const act = tr.querySelector('td.act');
      if (act && (prot || d.proteger || estAdmin())) {
        const peut = d.proteger || estAdmin();
        const b = document.createElement(peut ? 'button' : 'span');
        b.className = 'mini acc-lock' + (prot ? ' on' : '');
        b.innerHTML = UI.lu(prot ? 'lock' : 'lock-open');
        b.title = peut ? (prot ? 'Protégé : seuls toi' + (estAdmin() && !P.estAMoi(r) && r.cree_par ? ', ' + r.cree_par : '') + ' et l’administrateur le changent. Clique pour retirer la protection.' : 'Protéger : personne d’autre que toi et l’administrateur ne pourra le changer ni le supprimer.') : 'Protégé par ' + (r.cree_par || 'son auteur');
        b.setAttribute('aria-label', prot ? 'Retirer la protection' : 'Protéger');
        if (peut) { b.type = 'button'; b.setAttribute('aria-pressed', String(prot)); b.onclick = ev => { ev.stopPropagation(); UI.act(prot ? 'Protection retirée' : 'Protection', () => S.update(t, r.id, { protege: prot ? 0 : 1 }), prot ? 'Protection retirée' : 'Ligne protégée'); }; }
        act.prepend(b);
      }
    });
  }

  // Fiche d’une ligne : « Ajoutée par… », case « Protéger », champs verrouillés si on ne peut pas la changer.
  let ficheEnCours = null;
  const fi0 = P.ficheLigne;
  if (fi0) P.ficheLigne = function (cfg, o) {
    ficheEnCours = cfg && cfg.table && o && P.aProprietaire(cfg.table) ? { t: cfg.table, id: o.id } : null;
    try { return fi0.apply(this, arguments); } finally { ficheEnCours = null; }
  };
  const mo0 = UI.modal;
  UI.modal = function (titre, html, btns, opts) {
    const f = ficheEnCours; ficheEnCours = null;
    if (!f) return mo0.apply(this, arguments);
    const r = S.get(f.t, f.id);
    const o2 = Object.assign({}, opts || {});
    const on0 = o2.onOpen;
    o2.onOpen = ov => {
      if (on0) on0(ov);
      try { if (r) ficheDroits(ov, f.t, r); } catch (e) { console.warn('Droits', e); }
    };
    return mo0.call(this, titre, html, btns, o2);
  };
  function ficheDroits(ov, t, r) {
    const d = P.droitsLigne(t, r), prot = Number(r.protege) === 1, peut = d.proteger || estAdmin();
    const hero = ov.querySelector('.encf-hero'); if (!hero) return;
    const z = document.createElement('div'); z.className = 'acc-fiche';
    z.innerHTML = `<span class="acc-qui">${UI.lu('user')} ${r.cree_par ? 'Ajouté par <b>' + esc(r.cree_par) + '</b>' : 'Auteur inconnu (ligne d’avant les comptes)'}${r.maj_par && r.maj_par !== r.cree_par ? ' · modifié en dernier par <b>' + esc(r.maj_par) + '</b>' : ''}</span>`
      + (peut ? `<label class="acc-prot-c"><input type="checkbox" ${prot ? 'checked' : ''}> ${UI.lu('lock')} Protéger : seuls ${P.estAMoi(r) || !r.cree_par ? 'toi' : esc(r.cree_par)} et l’administrateur la changent</label>`
        : prot ? `<span class="acc-prot-c on">${UI.lu('lock')} Protégée par ${esc(r.cree_par || 'son auteur')}</span>` : '');
    hero.insertAdjacentElement('afterend', z);
    const cb = z.querySelector('input[type=checkbox]');
    if (cb) cb.onchange = () => UI.act(cb.checked ? 'Protection' : 'Protection retirée', () => S.update(t, r.id, { protege: cb.checked ? 1 : 0 }), cb.checked ? 'Ligne protégée' : 'Protection retirée').catch(() => { cb.checked = !cb.checked; });
    if (!d.modifier) {
      const pan = ov.querySelector('[data-pan="info"]');
      if (pan) { pan.querySelectorAll('input, select, textarea').forEach(x => { x.disabled = true; }); pan.insertAdjacentHTML('afterbegin', `<p class="acces-bandeau">${UI.lu('lock')}<span>${esc(d.pourquoi)}</span></p>`); }
      const pb = [...ov.querySelectorAll('.modal-f .btn.primary')].pop(); if (pb && /Enregistrer/.test(pb.textContent)) pb.hidden = true;
    }
  }

  // ---------- Paramètres › Réseau et accès : corbeille (administrateur) ----------
  const fmtDate = d => { const m = /^(\d{4})-(\d\d)-(\d\d)T?(\d\d):(\d\d)/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : (d || ''); };
  P.cardCorbeille = function (el) {
    const c = P.card(el, 'Corbeille');
    c.innerHTML += `<p class="help">Une ligne supprimée reste ici 30 jours. Tu peux la remettre à sa place (avec son auteur) ou vider la corbeille. Réservé à l’administrateur.</p><div class="corb-l"><p class="help">Chargement…</p></div>`;
    const zone = c.querySelector('.corb-l');
    const nomT = t => { const pg = P.pageTable && P.pageTable(t); return pg ? nomPage(pg) : t.replace(/_/g, ' '); };
    const charger = async () => {
      let L;
      try { L = await G.API.call({ op: 'corbeille' }); } catch (e) { zone.innerHTML = `<p class="help">${esc(e.message || String(e))} <button class="btn" data-cadm>${UI.lu('lock-keyhole')} Mot de passe administrateur</button></p>`; const b = zone.querySelector('[data-cadm]'); if (b) b.onclick = async () => { if (P.askAdmin && await P.askAdmin()) charger(); }; return; }
      if (!L.length) { zone.innerHTML = '<p class="help">La corbeille est vide.</p>'; return; }
      zone.innerHTML = `<div class="grid-scroll"><table class="evlist corb-t"><thead><tr><th>Supprimé le</th><th>Tableau</th><th>Élément</th><th>Ajouté par</th><th>Supprimé par</th><th class="act"><span class="sr-only">Actions</span></th></tr></thead><tbody>${L.map(e => `<tr><td>${esc(fmtDate(e.date))}</td><td>${esc(nomT(e.table))}</td><td><b>${esc(e.libelle || '(sans nom)')}</b></td><td>${esc(e.auteur || '')}</td><td>${esc(e.par || '')}</td><td class="act"><button class="btn" data-crest="${e.n}">${UI.lu('rotate-ccw')} Remettre</button></td></tr>`).join('')}</tbody></table></div>
        <p><button class="btn" data-cvid>${UI.lu('trash-2')} Vider la corbeille (${L.length})</button></p>`;
      zone.querySelectorAll('[data-crest]').forEach(b => b.onclick = async () => {
        b.disabled = true;
        try { const r = await G.API.call({ op: 'corbeilleRestaurer', n: Number(b.dataset.crest) }); await S.load(); S.changed('*'); UI.toast('Remis dans « ' + nomT(r.table) + ' »', 'ok'); charger(); }
        catch (e) { b.disabled = false; UI.toast(e.message || String(e), 'err'); }
      });
      const v = zone.querySelector('[data-cvid]');
      if (v) v.onclick = async () => {
        if (!(await UI.confirm('Vider la corbeille', 'Effacer pour de bon les ' + L.length + ' élément(s) de la corbeille ? Ils ne pourront plus être remis (les sauvegardes les gardent).'))) return;
        try { const r = await G.API.call({ op: 'corbeilleVider' }); UI.toast(r.removed + ' élément(s) effacé(s)', 'ok'); charger(); } catch (e) { UI.toast(e.message || String(e), 'err'); }
      };
    };
    charger();
  };

  // Bandeau « lecture seule » sur la page
  const rd0 = App.render;
  App.render = function () {
    const r = rd0.apply(this, arguments);
    try {
      const lect = !App.locked && P.niveau(App.page) === 'voir';
      document.body.classList.toggle('acces-lecture', lect);
      const main = document.getElementById('main');
      const old = document.getElementById('acces-bandeau'); if (old) old.remove();
      if (lect && main) {
        const b = document.createElement('div'); b.id = 'acces-bandeau'; b.className = 'acces-bandeau';
        b.innerHTML = `${UI.lu('eye')}<span><b>Lecture seule.</b> Ton rôle « ${esc(P.roleDe(App.session.user).nom)} » permet de voir cette page, pas de la modifier.</span>`;
        main.prepend(b);
      }
    } catch (e) { console.warn('Rôles', e); }
    return r;
  };
  // Études DC intégrée : la rubrique suit le même niveau
  P.niveauEtudesDc = () => P.niveau('etudes_dc');

  // ---------- Paramètres › Réseau et accès : carte « Rôles et droits » ----------
  P.cardRoles = function (el) {
    const c = P.card(el, 'Rôles et droits');
    const roles = P.roles();
    const users = (P.secUsers || []).filter(u => u.role !== 'admin');
    const lignes = []; (App.MENU || []).forEach(g => (g.items || []).forEach(it => { if (!TOUJOURS.includes(it[0])) lignes.push({ id: it[0], nom: it[1], g: g.group || '' }); }));
    const sel = (attrs, v, opts) => `<select ${attrs}>${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    c.innerHTML += `<p class="help">Comme dans AURELIUS, chaque compte a un <b>rôle</b> ; ici c’est toi qui définis les rôles. Pour chaque page : <b>Tout</b> (ajoute, modifie, supprime), <b>Modifier tout</b> (supprime seulement ce qu’il a ajouté), <b>Les siens</b> (ajoute ; modifie et supprime seulement ce qu’il a ajouté), <b>Voir</b> (lecture seule) ou <b>Caché</b>. Chaque ligne garde qui l’a ajoutée ; son auteur peut la <b>protéger</b> (cadenas) pour que personne d’autre ne la change. L’administrateur voit et modifie tout. « Pages réservées » (plus bas) peut encore cacher une page à une personne précise.</p>
      <div class="ro-roles">${roles.map((r, i) => `<div class="ro-r"><div class="ro-h"><input data-rn="${i}" value="${esc(r.nom)}" aria-label="Nom du rôle"><button class="mini" data-rdel="${i}" title="Supprimer ce rôle" ${r.id === 'ad' ? 'disabled' : ''}>${UI.lu('trash-2')}</button></div><input class="ro-d" data-rd="${i}" value="${esc(r.desc || '')}" placeholder="Description"><label class="ro-def">Autres pages ${sel(`data-rdef="${i}"`, r.defaut || 'tout', NIV)}</label></div>`).join('')}
        <button class="btn" data-radd>${UI.lu('plus')} Ajouter un rôle</button></div>
      <h3 class="ro-t">Droits par page</h3>
      <div class="grid-scroll ac-scroll"><table class="evlist ac-t ro-m"><thead><tr><th>Domaine</th><th>Page</th>${roles.map(r => `<th class="ac-c">${esc(r.nom)}</th>`).join('')}</tr></thead><tbody>${lignes.map(l => `<tr><td class="muted">${esc(l.g)}</td><td>${esc(l.nom)}</td>${roles.map((r, i) => { const v = (r.pages || {})[l.id] || ''; return `<td class="ac-c">${ADMIN_SEUL.includes(l.id) ? '<span class="muted">admin</span>' : sel(`data-rp="${i}" data-pg="${esc(l.id)}" class="ro-s ro-${v || 'def'}"`, v, [['', '(' + NIV_TXT[r.defaut || 'tout'] + ')']].concat(NIV))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <h3 class="ro-t">Rôle de chaque compte</h3>
      ${P.secUsers ? (users.length ? `<table class="evlist ro-u"><thead><tr><th>Compte</th><th>Rôle</th></tr></thead><tbody>${users.map(u => `<tr><td><b>${esc(u.name)}</b>${u.actif ? '' : ' <span class="pill grey">bloqué</span>'}</td><td>${sel(`data-ru="${esc(u.name)}"`, P.roleDe(u.name).id, roles.map(r => [r.id, r.nom]))}</td></tr>`).join('')}</tbody></table>` : '<p class="help">Aucun compte utilisateur pour l’instant : crée-les dans Utilisateurs et sécurité.</p>') : `<p class="help">La liste des comptes s’affiche après le mot de passe administrateur. <button class="btn" data-radm>${UI.lu('lock-keyhole')} Ouvrir l’espace administrateur</button></p>`}
      <p class="help">Un visiteur : crée un compte « utilisateur » (Utilisateurs et sécurité) puis donne-lui le rôle Visiteur.</p>
      <p><button class="btn primary" data-rsave>${UI.lu('save')} Enregistrer les rôles</button> <button class="btn" data-rreset>${UI.lu('rotate-ccw')} Revenir aux rôles proposés</button></p>`;
    const lireRoles = () => roles.map((r, i) => {
      const o = Object.assign({}, r, { nom: c.querySelector(`[data-rn="${i}"]`).value.trim() || r.nom, desc: c.querySelector(`[data-rd="${i}"]`).value.trim(), defaut: c.querySelector(`[data-rdef="${i}"]`).value, pages: {} });
      c.querySelectorAll(`[data-rp="${i}"]`).forEach(s => { if (s.value) o.pages[s.dataset.pg] = s.value; });
      return o;
    });
    const enregistrer = async (L, comptes) => {
      if (P.demanderAdmin && !(await P.demanderAdmin('Rôles et droits'))) return;
      const list = [['acces_roles', JSON.stringify(L), 'Rôles et droits par page']];
      if (comptes) c.querySelectorAll('[data-ru]').forEach(s => list.push(['acces_role:' + s.dataset.ru, s.value, 'Rôle de ' + s.dataset.ru]));
      try { await S.setParams(list); UI.toast('Rôles enregistrés', 'ok'); App.render(); } catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    c.querySelectorAll('.ro-s').forEach(s => s.onchange = () => { s.className = 'ro-s ro-' + (s.value || 'def'); });
    c.querySelector('[data-rsave]').onclick = () => enregistrer(lireRoles(), true);
    c.querySelector('[data-rreset]').onclick = async () => { if (await UI.confirm('Rôles proposés', 'Remettre les quatre rôles proposés (Attaché(e) de direction, Direction, Chargé(e) d’études, Visiteur) ? Les comptes gardent leur rôle s’il existe encore.')) enregistrer(JSON.parse(JSON.stringify(ROLES_DEFAUT)), false); };
    c.querySelector('[data-radd]').onclick = async () => {
      const r = await UI.modal('Nouveau rôle', UI.formHtml([{ key: 'nom', label: 'Nom du rôle', type: 'text', required: true, help: 'Ex. Comptable, Secrétaire, Stagiaire' }, { key: 'defaut', label: 'Pages non réglées', type: 'select', options: ['Voir', 'Les siens', 'Modifier tout', 'Tout', 'Caché'], value: 'Voir' }]), [{ label: 'Annuler', value: null }, { label: 'Ajouter', value: 'form', primary: true }]);
      if (!r || U.isBlank(r.nom)) return;
      const L = lireRoles(); L.push({ id: 'r' + Date.now().toString(36), nom: r.nom.trim(), desc: '', defaut: { Voir: 'voir', 'Les siens': 'siens', 'Modifier tout': 'modifier', Tout: 'tout', 'Caché': 'cache' }[r.defaut] || 'voir', pages: {} });
      enregistrer(L, true);
    };
    c.querySelectorAll('[data-rdel]').forEach(b => b.onclick = async () => {
      const i = Number(b.dataset.rdel), r = roles[i];
      if (!(await UI.confirm('Supprimer le rôle', 'Supprimer « ' + r.nom + ' » ? Ses comptes reprendront le rôle Attaché(e) de direction.'))) return;
      enregistrer(lireRoles().filter((x, j) => j !== i), true);
    });
    const adm = c.querySelector('[data-radm]'); if (adm) adm.onclick = async () => { try { if (P.askAdmin && await P.askAdmin()) App.render(); } catch (e) { UI.toast(e.message, 'err'); } };
  };
  // Placée avant « Pages réservées »
  const ca0 = P.cardAcces;
  if (ca0) P.cardAcces = function (el) { P.cardRoles(el); const o = ca0.apply(this, arguments); if (estAdmin()) P.cardCorbeille(el); return o; };

  // Utilisateurs et sécurité : le rôle de chaque compte dans le tableau
  const sec0 = P.securite;
  if (sec0) P.securite = function (el) {
    const out = sec0.apply(this, arguments);
    try {
      if (App.session && App.session.secured) {
        const me = el.querySelector('.sec-cols .card p');
        if (me && App.session.role !== 'admin') me.insertAdjacentHTML('beforeend', ` · rôle <b>${esc(P.roleDe(App.session.user).nom)}</b>`);
        const t = el.querySelector('table.sec-t');
        if (t && P.secUsers) {
          t.querySelectorAll('tbody tr').forEach((tr, i) => { const u = P.secUsers[i]; const td = tr.children[1]; if (u && td && u.role !== 'admin') td.innerHTML = `utilisateur · <span class="pill blue">${esc(P.roleDe(u.name).nom)}</span>`; });
          t.insertAdjacentHTML('afterend', `<p class="help">Les rôles et leurs droits par page se règlent dans Paramètres › Réseau et accès › Rôles et droits. <a href="#" data-goroles>Ouvrir</a></p>`);
          const a = el.querySelector('[data-goroles]'); if (a) a.onclick = ev => { ev.preventDefault(); P.paramTab = 'reseau'; App.go('parametres'); };
        }
      }
    } catch (e) { console.warn('Rôles', e); }
    return out;
  };

  if (!document.getElementById('roles-css')) {
    const s = document.createElement('style'); s.id = 'roles-css';
    s.textContent = `
.acces-bandeau { display: flex; gap: 10px; align-items: center; margin: 0 0 12px; padding: 10px 14px; border-radius: 10px; background: #fff6e5; border: 1px solid #f3d29a; color: #7a4b00; font-size: 13px; }
.acces-bandeau svg { width: 18px; height: 18px; flex: none; }
.ro-roles { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; align-items: start; margin: 10px 0 14px; }
.ro-r { border: 1px solid var(--line, #dde1e6); border-radius: 10px; padding: 10px; display: grid; gap: 6px; background: #fff; }
.ro-h { display: flex; gap: 6px; } .ro-h input { flex: 1; font-weight: 700; }
.ro-r input, .ro-r select { height: 32px; border: 1px solid var(--line, #dde1e6); border-radius: 8px; padding: 0 8px; font: inherit; font-size: 13px; min-width: 0; width: 100%; box-sizing: border-box; }
.ro-def { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted, #6b7280); } .ro-def select { flex: 1; }
.ro-def { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #5c6975; } .ro-def select { flex: 1; }
.acc-fiche { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; justify-content: space-between; margin: 0 0 12px; padding: 8px 12px; border: 1px solid var(--line, #dde1e6); border-radius: 10px; background: #f7f9fb; font-size: 13px; color: #4a4e52; }
.acc-fiche .acc-qui, .acc-fiche .acc-prot-c { display: inline-flex; align-items: center; gap: 6px; } .acc-fiche svg { width: 16px; height: 16px; flex: none; }
.acc-fiche .acc-prot-c { font-weight: 600; cursor: pointer; } .acc-fiche .acc-prot-c.on { color: #dc1d24; cursor: default; }
.ep-nom .acc-lock svg { width: 14px; height: 14px; vertical-align: -2px; }
.acc-lock { color: #7b8794; } .acc-lock.on { color: #dc1d24; } span.acc-lock { display: inline-flex; align-items: center; justify-content: center; }
tr.acc-ro td.ro { cursor: not-allowed; } tr.acc-prot td:first-child { box-shadow: inset 3px 0 0 #dc1d24; }
.grid .mini.del:disabled { opacity: .35; cursor: not-allowed; }
.corb-t td, .corb-t th { white-space: nowrap; } .corb-t td:nth-child(3) { white-space: normal; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.ro-t { margin: 16px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: #4a4e52; border-left: 3px solid #dc1d24; padding-left: 8px; }
.ro-m select, .ro-u select { height: 28px; border-radius: 7px; border: 1px solid var(--line, #dde1e6); font: inherit; font-size: 12px; padding: 0 6px; }
.ro-s.ro-tout { background: #e7f5ec; color: #1f6b43; } .ro-s.ro-modifier { background: #eef7e9; color: #33602a; } .ro-s.ro-siens { background: #fff6e5; color: #7a4b00; } .ro-s.ro-voir { background: #eaf1fb; color: #2c4f86; } .ro-s.ro-cache { background: #fdecec; color: #a1261d; } .ro-s.ro-def { color: #7b8794; }`;
    document.head.appendChild(s);
  }
})(window);
