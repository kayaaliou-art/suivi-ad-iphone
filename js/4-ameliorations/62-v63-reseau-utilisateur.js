// Version 1 (suite) : version utilisateur réseau, connexion d’un poste relié, fusion des bases.
// - Poste relié : l’écran de connexion s’ouvre dès que le PC admin répond. Nom d’utilisateur (compte créé par l’admin) :
//   mot de passe vide = entrée comme utilisateur (réglage reseau_sans_mdp) ; compte admin + mot de passe = accès complet.
// - Se relier au PC admin : choix « utiliser la base principale » ou « fusionner ma base avec la base principale ».
//   La base est gardée (fermée par Windows) puis fusionnée après la connexion (P.fusionnerBase, rien n’est effacé).
// - Pages réservées et réglages du journal : visibles par l’administrateur seulement.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  const attendre = ms => new Promise(r => setTimeout(r, ms));

  // ================= Réglages (valeurs de départ ; Paramètres les remplace) =================
  const PRM = [
    { cle: 'reseau_sans_mdp', libelle: 'Réseau : un utilisateur enregistré entre sur un poste relié avec son nom seul, sans mot de passe (1 = oui, 0 = non)', def: 0, type: 'number', aide: 'Par défaut (0), chacun tape son mot de passe. Mets 1 seulement si tous les PC du réseau sont sûrs. Les comptes administrateur demandent toujours leur mot de passe.' },
    { cle: 'reseau_fusion_tables_exclues', libelle: 'Réseau : tables jamais recopiées lors d’une fusion avec la base principale (noms séparés par des virgules)', def: 'parametres,journal_modifs,pieces_jointes', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const exclues = () => String(S.param('reseau_fusion_tables_exclues', PRM[1].def) || '').split(/[,; ]+/).filter(Boolean);

  // ================= Écran de connexion d’un poste relié =================
  function ecranReseau(ov) {
    const st = App._authSt;
    if (!ov || !st || !st.reseau || ov.dataset.rs) return;
    const f = ov.querySelector('[data-f="login"]'); if (!f) return;
    ov.dataset.rs = '1'; ov.classList.add('lg-reseau');
    const lien = f.querySelector('[data-mode="recover"]'); if (lien) lien.style.display = 'none'; // la clé de secours s’utilise sur le PC admin
    const sansMdp = st.sansMdp === true; // v99 : mot de passe demandé sauf réglage contraire
    const pw = f.querySelector('[name="password"]');
    const h = document.createElement('div'); h.className = 'lg-rs-h';
    h.innerHTML = `${UI.lu('network')}<span>Connecté au PC admin <b>${esc(st.poste || '')}</b></span>`;
    f.prepend(h);
    const p = f.querySelector('h1 + p');
    if (p) p.textContent = sansMdp ? 'Tape ton nom d’utilisateur. Utilisateur : laisse le mot de passe vide. Administrateur : tape son mot de passe.' : 'Tape ton nom d’utilisateur et ton mot de passe.';
    if (st.sansComptes && p) p.textContent = 'Le PC admin n’a pas encore de comptes : tape ton nom. Mot de passe : n’importe lequel pour entrer comme administrateur, vide pour entrer comme utilisateur.';
    if (pw && sansMdp) {
      pw.required = false;
      const lab = pw.closest('.lg-f') && pw.closest('.lg-f').querySelector('span');
      if (lab && !/administrateur/.test(lab.textContent)) lab.textContent += ' (administrateur seulement)';
    }
    if (!sansMdp) return;
    // Mot de passe vide : entrée comme utilisateur enregistré, sans mot de passe
    ov.addEventListener('submit', async e => {
      if (e.target !== f || !pw || pw.value) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const err = f.querySelector('.lg-err'); err.hidden = true;
      const name = (f.querySelector('[name="name"]').value || '').trim();
      const echec = m => { err.textContent = m; err.hidden = false; const c = ov.querySelector('.lg-card'); if (c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); } };
      if (!name) return echec('Tape ton nom d’utilisateur.');
      const btn = f.querySelector('.lg-btn'), spin = f.querySelector('.lg-spin');
      btn.disabled = true; if (spin) spin.hidden = false;
      try {
        const r = await API.call({ op: 'loginUtilisateur', name });
        if (r && r.ok && ov._done) { lsSet('tdb_dernier_utilisateur', r.user || name); ov._done(r); return; }
        echec('Connexion refusée.');
      } catch (x) { echec(x.message || String(x)); }
      finally { btn.disabled = false; if (spin) spin.hidden = true; }
    }, true);
  }
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.id === 'login') ecranReseau(n); }).observe(document.body, { childList: true });
  const deja = document.getElementById('login'); if (deja) ecranReseau(deja);

  // ================= Se relier : base principale ou fusion =================
  P.reseauChoixBase = async function (nomPc) {
    const r = await UI.modal('Se connecter au PC admin', `<p>Ce poste va travailler sur la base de <b>${esc(nomPc || 'PC admin')}</b>. Que faire de la base de ce poste ?</p>
      <div class="rs-adr">
        <label class="rs-l"><input type="radio" name="rsb" value="principale" checked> <b>Utiliser la base principale</b> : ce poste travaille sur la base du PC admin. Sa propre base reste rangée dans son dossier, sans être effacée.</label>
        <label class="rs-l"><input type="radio" name="rsb" value="fusion"> <b>Fusionner ma base avec la base principale</b> : après la connexion, ce qui manque dans la base principale y est ajouté. Rien n’est effacé. Le mot de passe administrateur est demandé à ce moment.</label>
      </div>`,
      [{ label: 'Annuler', value: null }, { label: 'Continuer', value: 'ok', primary: true, validate: ov => { P._rsb = (ov.querySelector('[name="rsb"]:checked') || {}).value || 'principale'; return true; } }]);
    if (r !== 'ok') return null;
    const ch = P._rsb || 'principale'; P._rsb = null;
    try {
      if (ch === 'fusion') {
        const sans = exclues(), tables = {}; let n = 0;
        for (const [t, rows] of Object.entries(S.tables || {})) {
          if (sans.includes(t) || !Array.isArray(rows) || !rows.length) continue;
          tables[t] = rows; n += rows.length;
        }
        await API.call({ op: 'reseauFusionGarder', data: JSON.stringify({ format: 'suiviad-fusion', date: new Date().toISOString(), lignes: n, tables }) });
      } else await API.call({ op: 'reseauFusionGarder', data: '' });
    } catch (e) { UI.toast(e.message || String(e), 'err'); return null; }
    return ch;
  };

  // Poste seul qui trouve un PC admin au démarrage (appelé par le logiciel Windows)
  P.reseauPropose = function (p) {
    if (P._rsPropose) return true;
    P._rsPropose = true;
    (async () => {
      while (document.getElementById('login') || document.querySelector('.modal-ov') || !S.schema || App.locked) await attendre(1500);
      const v = await UI.modal('PC admin trouvé sur le réseau', `<p>Le PC admin <b>${esc(p.poste || '?')}</b> (${esc(p.adresse || '')}) partage sa base. Relier ce poste à cette base ?</p><p class="help">Tu choisis ensuite : utiliser la base principale, ou fusionner la base de ce poste avec elle.</p>`,
        [{ label: 'Ne plus proposer', value: 'jamais' }, { label: 'Pas maintenant', value: null }, { label: 'Se connecter', value: 'ok', primary: true }]);
      if (v === 'jamais') { try { await API.call({ op: 'reseauNePlusProposer' }); UI.toast('Ce ne sera plus proposé (Paramètres › Réseau pour se connecter)', 'info'); } catch (e) { } return; }
      if (v !== 'ok') return;
      if (p.code) { UI.toast('Ce PC admin demande un code réseau : tape-le dans Paramètres › Réseau › Réglages avancés.', 'info'); P.paramTab = 'reseau'; App.go('parametres'); return; }
      if (!(await P.reseauChoixBase(p.poste || p.adresse))) return;
      try {
        await API.call({ op: 'reseauSave', mode: 'relie', serveur: p.adresse, port: Number(p.port) || 47800, idPrincipal: p.id || '', auto: true });
        await API.call({ op: 'restartApp' });
      } catch (e) { UI.toast(e.message || String(e), 'err'); }
    })();
    return true;
  };

  // Après la connexion au PC admin : fusion en attente
  P.reseauFusionVerifier = async function () {
    let r;
    try { r = await API.call({ op: 'reseauFusionLire' }); } catch (e) { UI.toast(e.message || String(e), 'err'); return; }
    if (!r || !r.data) return;
    let doc; try { doc = JSON.parse(r.data); } catch (e) { return; }
    while (document.getElementById('login') || document.querySelector('.modal-ov')) await attendre(1500);
    const v = await UI.modal('Fusionner ta base avec la base principale', `<p>La base de ce poste (gardée le ${esc(r.date || '')}, ${Number(doc.lignes) || 0} lignes) attend d’être fusionnée avec la base du PC admin.</p><p>La fusion compare les deux bases : les lignes identiques sont ignorées, les nouvelles ajoutées, et une fenêtre montre celles qui existent déjà avec des différences pour choisir de les remplacer ou de garder les deux.</p>`,
      [{ label: 'Plus tard', value: null }, { label: 'Ne pas fusionner', value: 'non' }, { label: 'Fusionner maintenant', value: 'oui', primary: true }]);
    if (v === 'non') { try { await API.call({ op: 'reseauFusionFin' }); UI.toast('Fusion abandonnée : la base principale reste telle quelle', 'info'); } catch (e) { UI.toast(e.message || String(e), 'err'); } return; }
    if (v !== 'oui') return;
    if (P.demanderAdmin && !(await P.demanderAdmin('Fusion avec la base principale'))) return;
    const tables = {};
    for (const [t, rows] of Object.entries(doc.tables || {})) if (S.schema.tables[t] && Array.isArray(rows) && !exclues().includes(t)) tables[t] = rows;
    App.busy && App.busy(true, 'Fusion avec la base principale…');
    try {
      const rap = await P.fusionnerBase(tables);
      await API.call({ op: 'reseauFusionFin' });
      const nb = rap.reduce((a, x) => a + x.ajout, 0);
      const lignes = rap.filter(x => x.ajout || x.maj).map(x => `<tr><td>${esc(P.nomTable ? P.nomTable(x.table) : x.table)}</td><td class="num">${x.ajout}</td><td class="num">${x.maj || 0}</td><td class="num">${x.deja}</td></tr>`).join('');
      App.render();
      UI.modal('Fusion terminée', `<p>${nb} ligne(s) ajoutée(s) à la base principale.</p><table class="mini-t"><thead><tr><th>Module</th><th>Ajoutées</th><th>Remplacées</th><th>Déjà là</th></tr></thead><tbody>${lignes || '<tr><td colspan="4">Rien de nouveau.</td></tr>'}</tbody></table>`);
    } catch (e) { UI.toast(e && e.annule ? 'Fusion annulée : elle sera proposée à la prochaine connexion' : 'Fusion impossible : ' + (e.message || e), e && e.annule ? 'info' : 'err'); }
    finally { App.busy && App.busy(false); }
  };
  const dem0 = P.reseauDemarrer;
  P.reseauDemarrer = async function () {
    const r = await dem0.apply(this, arguments);
    try { const i = await API.call({ op: 'reseauInfo' }); App.reseauSeul = !!i.reseauSeul; if (i.mode === 'relie' && i.fusionEnAttente && !P._rsFusionVue) { P._rsFusionVue = true; P.reseauFusionVerifier(); } } catch (e) { }
    return r;
  };

  // ================= Pages réservées et journal : administrateur seulement =================
  const estAdmin = async () => { try { const r = await API.call({ op: 'amIAdmin' }); return r === true || !!(r && r.admin); } catch (e) { return false; } };
  const seulAdmin = (f, titre) => function (el) {
    const h = document.createElement('div'); h.className = 'rs-adm';
    el.appendChild(h);
    estAdmin().then(ok => {
      if (!document.body.contains(h)) return;
      if (ok) return f(h);
      const c = P.card(h, titre);
      c.insertAdjacentHTML('beforeend', `<p class="help">${UI.lu('lock')} Réservé à l’administrateur.</p><p><button class="btn" data-adm>${UI.lu('shield-check')} Mot de passe administrateur</button></p>`);
      c.querySelector('[data-adm]').onclick = async () => { if (P.demanderAdmin && await P.demanderAdmin(titre)) App.render(); };
    });
  };
  P.cardAcces = seulAdmin(P.cardAcces, 'Pages réservées');

  // ================= Page « Partage réseau » (Système) : ouverte à tous =================
  // Se connecter au PC admin ou s’en déconnecter : sans mot de passe. Activer ou arrêter le partage, adresse IP : administrateur.
  // Choix des pages de chaque utilisateur : carte « Pages réservées », mot de passe administrateur demandé.
  const sys = App.MENU.find(g => g._id === 'Système' || g.group === 'Système') || App.MENU[App.MENU.length - 1];
  if (!App.MENU.some(g => g.items.some(i => i[0] === 'reseau'))) {
    const iJ = sys.items.findIndex(i => i[0] === 'journal' || i[0] === 'aide');
    sys.items.splice(iJ < 0 ? sys.items.length : iJ, 0, ['reseau', 'Partage réseau', 'network']);
  }
  P.reseau = function (el) {
    P.head(el, 'Partage réseau', 'Se connecter au PC admin (sans mot de passe), ou partager la base de ce PC (administrateur). Les pages de chaque utilisateur se choisissent plus bas, avec le mot de passe administrateur.');
    P.cardReseau(el);
    P.cardAcces(el);
  };
})(window);
