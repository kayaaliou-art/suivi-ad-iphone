// v90 (24/11) : accès par le navigateur, comme AURELIUS.
// Le PC serveur (poste principal) ouvre https://<nom>.local:<port> ; les autres postes ou un téléphone s’y connectent
// avec leur nom et leur mot de passe, sans rien installer. Les droits (rôles) sont contrôlés par le PC serveur.
// 1. Dans le navigateur : les opérations propres au poste Windows (enregistrer un fichier, ouvrir un dossier…)
//    deviennent des téléchargements ou un message clair.
// 2. Sur le PC serveur : Paramètres › Réseau et accès › « Accès par le navigateur » (adresse, nom réseau fixe, port),
//    et l’adresse affichée au démarrage.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  if (!P || !App || !S || !UI || !API) return;
  const esc = U.esc;
  const NAV = API.host === 'web' && (location.protocol === 'https:' || /[?&]navigateur\b/.test(location.search));
  P.estNavigateur = () => NAV;

  // ---------- 1. Dans le navigateur ----------
  if (NAV) {
    document.documentElement.classList.add('acces-navigateur');
    const b64Blob = (b64, type) => { const s = atob(b64 || ''); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: type || 'application/octet-stream' }); };
    const TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
    const typeDe = n => TYPES[String(n || '').split('.').pop().toLowerCase()] || 'application/octet-stream';
    const telecharger = (nom, b64) => {
      const url = URL.createObjectURL(b64Blob(b64, typeDe(nom)));
      const a = document.createElement('a'); a.href = url; a.download = String(nom || 'fichier').split(/[\\/]/).pop();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { path: a.download, navigateur: true };
    };
    const ouvrirOnglet = (nom, b64) => {
      const t = typeDe(nom);
      if (!/^(application\/pdf|image\/|text\/plain)/.test(t)) return telecharger(nom, b64);
      const url = URL.createObjectURL(b64Blob(b64, t));
      const w = window.open(url, '_blank', 'noopener');
      if (!w) return telecharger(nom, b64);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      return { path: nom, navigateur: true };
    };
    const SUR_SERVEUR = 'Dans le navigateur, ce réglage se fait sur le PC serveur.';
    const RIEN = { zoom: 1, notify: 1, showFile: 1, etudesDcOuvrir: 1, etudesDcMontrer: 1, reseauNePlusProposer: 1 };
    const SERVEUR = ['reseauSave', 'reseauTest', 'reseauChercher', 'ipInfo', 'ipFixer', 'restartApp', 'reseauFusionGarder', 'reseauFusionLire', 'reseauFusionFin', 'restore', 'secure', 'unsecure', 'copyNow', 'recover', 'backupMail', 'chooseCopyDir', 'openDataFolder', 'openAttachFolder', 'importComplet'];
    const call0 = API.call;
    API.call = async function (op) {
      const n = op && op.op;
      if (RIEN[n]) return {};
      if (n === 'attachCompressMode') return { on: false };
      if (SERVEUR.includes(n)) throw new Error(SUR_SERVEUR);
      if (n === 'saveFile') return op.open ? ouvrirOnglet(op.name, op.base64) : telecharger(op.name, op.base64);
      if (n === 'etudesDcSortie') return telecharger(op.nom, op.base64);
      if (n === 'etudesDcPdf') throw new Error('Dans le navigateur, le PDF se fait sur le PC serveur. Ici : ouvre le fichier téléchargé et choisis « Enregistrer en PDF », ou imprime la page.');
      if (n === 'openAttachment' || n === 'showAttachment') { const r = await call0.call(API, { op: 'readAttachment', path: op.path }); return ouvrirOnglet(op.path, r.base64); }
      if (n === 'backupCopy') { const r = await call0.call(API, { op: 'backupData' }); return telecharger('Sauvegarde-' + new Date().toISOString().slice(0, 10) + '.sqlite', r.base64); }
      return call0.apply(this, arguments);
    };
    // Écran de connexion : rappel de l’adresse et du rôle « navigateur »
    document.addEventListener('DOMContentLoaded', () => { document.title = (document.title || '') + ' · navigateur'; });
  }

  // ---------- 2. Sur le PC serveur : carte « Accès par le navigateur » ----------
  const admin = async quoi => !P.demanderAdmin || await P.demanderAdmin(quoi);
  P.cardNavigateur = function (el) {
    const c = P.card(el, 'Accès par le navigateur (comme AURELIUS)');
    c.insertAdjacentHTML('beforeend', '<p class="muted nv-wait">Lecture du réglage…</p>');
    (async () => {
      let i; try { i = await API.call({ op: 'reseauInfo' }); } catch (e) { i = null; }
      const w = c.querySelector('.nv-wait'); if (w) w.remove();
      if (NAV) { c.insertAdjacentHTML('beforeend', `<p class="help">${UI.lu('globe')} Tu utilises le logiciel par le navigateur. L’adresse et le nom se règlent sur le PC serveur.</p>`); return; }
      const nv = i && i.navigateur;
      if (!i || !nv) { c.insertAdjacentHTML('beforeend', '<p class="help">Réglage indisponible sur ce poste.</p>'); return; }
      if (i.mode !== 'principal') {
        c.insertAdjacentHTML('beforeend', `<p class="help">${UI.lu('info')} Active d’abord le partage (ci-dessus, « Partager la base de ce PC ») : ce PC devient le serveur. Les autres postes pourront alors ouvrir <b>${esc(nv.adresse)}</b> dans leur navigateur, sans rien installer.</p>`);
        return;
      }
      const etat = nv.actif ? `<span class="pill green">En marche</span>` : nv.voulu ? `<span class="pill red">Arrêté</span>` : `<span class="pill grey">Désactivé</span>`;
      c.insertAdjacentHTML('beforeend', `
        <div class="nv-tete">${etat}<div class="nv-adr"><small>Adresse à ouvrir sur les autres postes</small><b class="nv-url">${esc(nv.adresse)}</b></div>
          <button class="btn" data-nv-copier>${UI.lu('copy')} Copier</button></div>
        ${nv.erreur ? `<p class="nv-err">${UI.lu('triangle-alert')} ${esc(nv.erreur)}</p>` : ''}
        <details class="nv-plus"><summary>Autres adresses (si celle-ci ne marche pas sur un poste)</summary><ul>${(nv.adresses || []).slice(1).map(a => `<li><code>${esc(a)}</code></li>`).join('')}</ul>
          <p class="help">L’adresse principale utilise le nom de ce PC (<b>${esc(nv.pc || '')}</b>) : elle répond sur tous les postes du réseau. Le nom en <b>.local</b> ne répond que sur certains réseaux. Si un poste ne trouve pas le nom du PC, prends l’adresse IP, et réserve-la dans la box (ou « Adresse fixe » plus haut).</p></details>
        <p class="help">${UI.lu('shield-check')} Lien chiffré. La première fois, le navigateur affiche « Votre connexion n’est pas privée » : clique sur <b>Paramètres avancés</b> puis <b>Continuer</b>. Vérifie que l’empreinte affichée dans le cadenas commence par <code>${esc((nv.empreinte || '').slice(0, 9))}</code>. Pour ne plus voir l’alerte, installe le <a href="#" data-nv-cert>certificat</a> sur chaque poste (facultatif).</p>
        <div class="nv-form">
          <label>Nom réseau <span class="nv-suf"><input data-nv-nom value="${esc(nv.nom)}" spellcheck="false" autocomplete="off"><em>.local</em></span></label>
          <label>Port <input data-nv-port type="number" min="1024" max="65535" value="${nv.port}"></label>
          <label class="nv-ck"><input type="checkbox" data-nv-on ${nv.voulu ? 'checked' : ''}> Autoriser l’accès par le navigateur</label>
          <button class="btn primary" data-nv-save>${UI.lu('save')} Enregistrer</button>
        </div>
        <p class="help">Par défaut : <b>${esc(nv.nomDefaut)}</b>, port <b>${nv.portDefaut}</b>. Chaque logiciel DC a son nom (suivi-ad, dc-etudes, dc-pilote) : ils peuvent tourner sur le même PC. Seul un administrateur change ce réglage.</p>`);
      const q = s => c.querySelector(s);
      q('[data-nv-copier]').onclick = () => { try { navigator.clipboard.writeText(nv.adresse); UI.toast('Adresse copiée', 'ok'); } catch (e) { UI.toast(nv.adresse); } };
      q('[data-nv-cert]').onclick = e => { e.preventDefault(); UI.modal('Installer le certificat (facultatif)', `<p>Sur chaque poste qui utilise le navigateur :</p><ol><li>Ouvre <code>${esc(nv.adresse)}/certificat</code> : le fichier se télécharge.</li><li>Double-clique dessus, <b>Installer le certificat</b>, « Utilisateur actuel », puis <b>Placer tous les certificats dans le magasin suivant</b> › <b>Autorités de certification racines de confiance</b>.</li><li>Ferme et rouvre le navigateur.</li></ol><p class="help">Si tu changes le nom réseau, un nouveau certificat est créé : refais l’installation.</p>`, [{ label: 'Fermer', value: null, primary: true }]); };
      q('[data-nv-save]').onclick = async () => {
        const nom = String(q('[data-nv-nom]').value || '').trim().toLowerCase().replace(/\.local$/, '');
        const port = Number(q('[data-nv-port]').value) || 0;
        const on = q('[data-nv-on]').checked;
        if (!/^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/.test(nom)) { UI.toast('Nom réseau : lettres minuscules, chiffres et tirets (2 caractères au moins).', 'err'); return; }
        if (!(await admin('Accès par le navigateur'))) return;
        try {
          const r = await API.call({ op: 'reseauSave', mode: i.mode, port: i.port, serveur: i.serveur || '', nomPoste: i.nomPoste || '', auto: i.auto !== false, idPrincipal: i.idPrincipal || '', navigateur: on, nomWeb: nom, portWeb: port });
          if (!r.restart) { UI.toast('Réglage enregistré', 'ok'); App.render(); return; }
          const v = await UI.modal('Redémarrer le logiciel', `<p>Nouvelle adresse : <b>https://${esc(nom)}.local:${port}</b>.</p><p>Le logiciel doit redémarrer pour l’appliquer. Les personnes connectées par le navigateur devront rouvrir la nouvelle adresse.</p>`, [{ label: 'Plus tard', value: null }, { label: 'Redémarrer maintenant', value: 'go', primary: true }]);
          if (v === 'go') await API.call({ op: 'restartApp' });
        } catch (e) { UI.toast(e.message || String(e), 'err'); }
      };
    })();
    return c;
  };
  const cr0 = P.cardReseau;
  if (cr0) P.cardReseau = function (el) { const r = cr0.apply(this, arguments); try { P.cardNavigateur(el); } catch (e) { console.warn('Navigateur', e); } return r; };

  // Adresse affichée au démarrage du PC serveur
  const sr0 = App.startRappels;
  App.startRappels = function () {
    const r = sr0 ? sr0.apply(this, arguments) : undefined;
    if (!NAV && API.host === 'windows') setTimeout(async () => {
      try {
        const i = await API.call({ op: 'reseauInfo' });
        const nv = i && i.navigateur;
        if (i.mode === 'principal' && nv && nv.actif) UI.toast('Accès par le navigateur : ' + nv.adresse, 'info');
        const ind = document.getElementById('reseau-ind');
        if (ind && nv && nv.actif) ind.title += ' · navigateur : ' + nv.adresse;
      } catch (e) { /* poste seul */ }
    }, 2500);
    return r;
  };

  const css = document.createElement('style');
  css.textContent = `
.nv-tete { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 6px 0 10px; }
.nv-adr { display: grid; flex: 1; min-width: 220px; } .nv-adr small { color: var(--muted, #6b7280); font-size: 12px; }
.nv-url { display: block; margin-top: 4px; padding: 12px 16px; border: 2px solid #17233d; border-radius: 12px; background: #fff; color: #17233d; font: 700 26px/1.2 Consolas, 'Cascadia Mono', monospace; letter-spacing: .02em; word-break: break-all; user-select: all; }
.nv-err { color: #b91c1c; font-size: 13px; }
.nv-plus { margin: 0 0 8px; font-size: 13px; } .nv-plus summary { cursor: pointer; color: var(--muted, #6b7280); } .nv-plus ul { margin: 6px 0; }
.nv-form { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: flex-end; margin: 10px 0; }
.nv-form label { display: grid; gap: 4px; font-size: 12px; color: var(--muted, #6b7280); }
.nv-form input[type=number], .nv-form input[data-nv-nom] { height: 34px; border: 1px solid var(--line, #dde1e6); border-radius: 8px; padding: 0 10px; font: inherit; font-size: 14px; color: inherit; }
.nv-form input[type=number] { width: 110px; }
.nv-suf { display: flex; align-items: center; gap: 4px; } .nv-suf em { font-style: normal; color: var(--muted, #6b7280); }
.nv-form .nv-ck { display: flex; align-items: center; gap: 6px; font-size: 13px; color: inherit; height: 34px; }
`;
  document.head.appendChild(css);
})(window);
