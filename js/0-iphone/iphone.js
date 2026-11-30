// Suivi AD sur iPhone : réglages propres au téléphone (la base est dans l’iPhone, voir base-locale.js).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, B = G.BaseIphone;
  if (!P || !App || !UI || !B) return;
  document.documentElement.classList.add('iphone-autonome');
  // Pas de partage réseau sur l’iPhone seul : la page sort du menu.
  try { (App.MENU || []).forEach((g) => { if (g && Array.isArray(g.items)) g.items = g.items.filter((i) => i[0] !== 'reseau'); }); } catch (e) { /* */ }
  const titre = () => { document.title = 'Suivi AD'; };
  document.addEventListener('DOMContentLoaded', () => setTimeout(titre, 0)); titre();
  // Pas de « Relier un téléphone » ni d’accès réseau ici : l’iPhone garde sa propre base.
  P.cardTelephone = function () { };
  P.cardNavigateur = function () { };

  // ---------- Code d’accès de l’iPhone (facultatif) ----------
  // Pas de comptes ici : un code à 4 à 8 chiffres empêche d’ouvrir l’appli si le téléphone est perdu ou prêté.
  const CLE = 'iphone_code';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* */ } };
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  async function empreinte(code, sel) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(sel), iterations: 150000, hash: 'SHA-256' }, k, 256));
  }
  const codeDefini = () => { try { return JSON.parse(lsGet(CLE) || 'null'); } catch (e) { return null; } };
  async function definirCode(code) {
    if (!code) { lsSet(CLE, null); return; }
    const sel = hex(crypto.getRandomValues(new Uint8Array(16)));
    lsSet(CLE, JSON.stringify({ sel, h: await empreinte(code, sel) }));
  }
  if (!document.getElementById('ip-style')) {
    const st = document.createElement('style'); st.id = 'ip-style';
    st.textContent = `
.ip-sync-f { display: grid; gap: 10px; margin: 8px 0; } .ip-sync-f label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; color: #4a4e52; }
.ip-sync-f input { height: 44px; border: 1px solid #dde1e6; border-radius: 10px; padding: 0 12px; font: 16px "Segoe UI", system-ui, sans-serif; background: #fff; }
.ip-scan { position: fixed; inset: 0; z-index: 2000; background: #000; display: grid; place-items: center; }
.ip-scan video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ip-scan-cadre { position: relative; width: min(70vw, 300px); aspect-ratio: 1; border: 3px solid #fff; border-radius: 22px; box-shadow: 0 0 0 100vmax rgba(0,0,0,.45); }
.ip-scan-txt { position: absolute; left: 16px; right: 16px; top: calc(env(safe-area-inset-top) + 28px); margin: 0; text-align: center; color: #fff; font: 600 17px/1.35 "Segoe UI", system-ui, sans-serif; }
.ip-scan-txt small { font-weight: 400; font-size: 14px; opacity: .85; }
.ip-scan-x { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(env(safe-area-inset-bottom) + 28px); min-width: 160px; height: 48px; }
.ip-sync-attente { position: fixed; inset: 0; z-index: 1900; display: grid; place-items: center; background: rgba(20,24,30,.35); }
.ip-sync-attente > div { background: #fff; border-radius: 16px; padding: 18px 22px; display: flex; flex-direction: column; align-items: center; gap: 6px; box-shadow: 0 24px 60px rgba(0,0,0,.3); max-width: 86vw; text-align: center; }
.ip-sync-attente svg { width: 28px; height: 28px; color: #eb2227; animation: ip-tourne 1s linear infinite; }
.ip-sync-attente small { color: #5c6975; word-break: break-all; }
@keyframes ip-tourne { to { transform: rotate(360deg); } }
.ip-choix { display: grid; gap: 8px; margin: 8px 0 12px; }
.ip-choix label { display: flex; gap: 10px; align-items: flex-start; border: 1px solid #dde1e6; border-radius: 12px; padding: 10px 12px; background: #f5f7f9; min-height: 44px; }
.ip-choix input { width: 20px; height: 20px; margin-top: 2px; accent-color: #eb2227; flex: none; }
.ip-choix span { display: flex; flex-direction: column; gap: 2px; } .ip-choix small { color: #5c6975; font-size: 13px; }
.ip-sync-ol { margin: 6px 0 4px 18px; padding: 0; } .ip-sync-ol li { margin: 3px 0; }
.ip-sync-etat { display: flex; gap: 10px; align-items: flex-start; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; background: #e9f7ef; color: #1f6b43; }
.ip-sync-etat.ko { background: #fff4e8; color: #8a5300; } .ip-sync-etat > svg { width: 22px; height: 22px; flex: none; margin-top: 2px; }
.ip-sync-etat div { display: flex; flex-direction: column; gap: 2px; } .ip-sync-etat small { color: #4a4e52; font-size: 12.5px; } .ip-sync-etat .ip-sync-err { color: #b42318; }
#ip-verrou { position: fixed; inset: 0; z-index: 2147483000; background: #dfe4ea; display: grid; place-items: center; padding: 20px; padding-top: max(20px, env(safe-area-inset-top)); }
#ip-verrou .ip-c { width: min(360px, 100%); background: #fff; border: 1px solid #dde1e6; border-radius: 18px; box-shadow: 0 1px 2px rgba(23,35,61,.08), 0 10px 24px -12px rgba(23,35,61,.28); padding: 22px 18px; text-align: center; }
#ip-verrou img { height: 40px; }
#ip-verrou h1 { font: 800 19px/1.25 Montserrat, "Segoe UI", system-ui, sans-serif; margin: 12px 0 4px; color: #15191e; }
#ip-verrou p { margin: 0 0 14px; color: #5c6975; font-size: 14px; }
#ip-verrou input { width: 100%; box-sizing: border-box; height: 52px; border: 1px solid #dde1e6; border-radius: 12px; text-align: center; font: 700 24px system-ui; letter-spacing: .35em; }
#ip-verrou input:focus { outline: none; border-color: #eb2227; box-shadow: 0 0 0 3px rgba(235,34,39,.15); }
#ip-verrou .ip-err { color: #d92d20; font-size: 13.5px; min-height: 20px; margin: 8px 0 0; }
#ip-verrou button { width: 100%; height: 48px; border-radius: 12px; border: 0; font: 700 15.5px system-ui; margin-top: 8px; cursor: pointer; }
#ip-verrou .ip-ok { background: #eb2227; color: #fff; }
#ip-verrou .ip-plus { background: #f1f3f5; color: #15191e; border: 1px solid #dde1e6; }`;
    document.head.appendChild(st);
  }
  function ecran(titre, texte, boutons) {
    return new Promise((fini) => {
      const ov = document.createElement('div'); ov.id = 'ip-verrou';
      ov.innerHTML = `<form class="ip-c" autocomplete="off"><img src="img/logo-dc.png" alt="Downstream Consulting"><h1>${U.esc(titre)}</h1><p>${texte}</p>
        <input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="Code">
        <div class="ip-err"></div><button type="submit" class="ip-ok">${U.esc(boutons[0])}</button>${boutons[1] ? `<button type="button" class="ip-plus">${U.esc(boutons[1])}</button>` : ''}</form>`;
      document.body.appendChild(ov);
      const f = ov.querySelector('form'), i = ov.querySelector('input'), err = ov.querySelector('.ip-err');
      setTimeout(() => i.focus(), 200);
      const fermer = (v) => { ov.remove(); fini(v); };
      f.onsubmit = (e) => { e.preventDefault(); fini2(i.value.trim()); };
      const fini2 = async (v) => { const r = await boutons.valider(v); if (r === true) fermer(v); else { err.textContent = r || ''; i.value = ''; i.focus(); } };
      const plus = ov.querySelector('.ip-plus'); if (plus) plus.onclick = () => fermer(null);
    });
  }
  const ouvrirSansCode = () => { App.session = { secured: false }; document.body.classList.remove('locked'); };
  App.authGate = async function () {
    const c = codeDefini();
    if (c) {
      const b = ['Ouvrir']; b.valider = async (v) => ((await empreinte(v, c.sel)) === c.h ? true : 'Code incorrect.');
      await ecran('Suivi AD', 'Tape le code de cet iPhone.', b);
    } else if (lsGet('iphone_sans_code') !== '1') {
      const b = ['Protéger avec ce code', 'Plus tard']; b.valider = async (v) => (/^\d{4,8}$/.test(v) ? true : 'Le code fait 4 à 8 chiffres.');
      const v = await ecran('Bienvenue dans Suivi AD', 'Les données restent dans cet iPhone. Choisis un code à 4 à 8 chiffres pour protéger l’appli.', b);
      if (v) { await definirCode(v); UI.toast && setTimeout(() => UI.toast('Code enregistré. Il est demandé à chaque ouverture.', 'ok'), 800); }
      else lsSet('iphone_sans_code', '1');
    }
    ouvrirSansCode();
  };
  // Après 5 minutes en arrière-plan, le code est redemandé.
  let cache = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { cache = Date.now(); return; }
    const c = codeDefini();
    if (c && cache && Date.now() - cache > 5 * 60000 && !document.getElementById('ip-verrou')) { const b = ['Ouvrir']; b.valider = async (v) => ((await empreinte(v, c.sel)) === c.h ? true : 'Code incorrect.'); ecran('Suivi AD', 'Tape le code de cet iPhone.', b); }
  });

  const mo = (n) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
  P.cardIphone = function (el) {
    const c = P.card(el, 'Cet iPhone : données et sauvegardes', 'iphone-card');
    c.innerHTML = `<p class="help">${UI.lu('smartphone')} Les données de Suivi AD sont gardées dans cet iPhone, sans le PC. Fais une sauvegarde de temps en temps et garde-la dans Fichiers ou iCloud Drive.</p>
      <div class="ip-etat muted">Lecture…</div>
      <div class="btn-row ip-btns">
        <button class="btn primary" data-ip="sauv">${UI.lu('folder-open')} Sauvegarder dans Fichiers</button>
        <label class="btn file">${UI.lu('upload')} Importer un fichier (.json du PC ou sauvegarde)<input type="file" accept=".json,application/json" hidden></label>
        <button class="btn" data-ip="notif">${UI.lu('bell-ring')} <span class="ip-notif-t"></span></button>
        <button class="btn" data-ip="code">${UI.lu('lock-keyhole')} <span class="ip-code-t"></span></button>
        <button class="btn danger" data-ip="eff">${UI.lu('trash-2')} Tout effacer sur cet iPhone</button>
      </div>
      <p class="help">Pour reprendre les données du PC : sur le PC, Paramètres › « Exporter la base » (.json), envoie le fichier sur l’iPhone (mail, WhatsApp, AirDrop, iCloud), puis touche « Importer ».</p>`;
    (async () => {
      let e = null, p = null;
      try { e = await B.appel({ op: 'iphoneEtat' }); } catch (x) { /* */ }
      try { p = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (x) { /* */ }
      const z = c.querySelector('.ip-etat');
      if (z) z.innerHTML = e ? `<b>${U.fmtNum ? U.fmtNum(e.lignes) : e.lignes}</b> ligne(s) · ${e.fichiers} fichier(s) gardé(s) (pièces jointes, sauvegardes) · base de ${mo(e.taille)}${p === true ? ' · gardée durablement par l’iPhone' : ''}` : '';
    })();
    c.querySelector('[data-ip="sauv"]').onclick = () => P.sauverDansFichiers();
    c.querySelector('input[type=file]').onchange = (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) P.importerBase(f); };
    // Notifications : iOS les autorise seulement pour l’appli ajoutée à l’écran d’accueil, et seulement après un toucher.
    const majNotif = () => {
      const t = c.querySelector('.ip-notif-t'), p = 'Notification' in window ? Notification.permission : 'absent';
      t.textContent = p === 'granted' ? 'Notifications activées' : p === 'denied' ? 'Notifications refusées (Réglages de l’iPhone)' : p === 'absent' ? 'Notifications : ouvre l’appli depuis l’écran d’accueil' : 'Activer les notifications';
    };
    majNotif();
    c.querySelector('[data-ip="notif"]').onclick = async () => {
      if (!('Notification' in window)) { UI.toast('Ajoute d’abord Suivi AD à l’écran d’accueil (Safari › Partager › « Sur l’écran d’accueil »), puis ouvre-la depuis son icône.', 'info'); return; }
      if (Notification.permission === 'denied') { UI.toast('Autorise-les dans Réglages › Notifications › Suivi AD.', 'info'); return; }
      const r = await Notification.requestPermission();
      if (r === 'granted') { try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) reg.showNotification('Suivi AD', { body: 'Les notifications sont activées.', icon: 'img/appli/icone-192.png' }); } catch (e) { /* */ } }
      majNotif();
    };
    const majCode = () => { c.querySelector('.ip-code-t').textContent = codeDefini() ? 'Changer ou retirer le code' : 'Protéger avec un code'; };
    majCode();
    c.querySelector('[data-ip="code"]').onclick = async () => {
      const b = ['Enregistrer ce code', codeDefini() ? 'Retirer le code' : 'Annuler']; b.valider = async (v) => (/^\d{4,8}$/.test(v) ? true : 'Le code fait 4 à 8 chiffres.');
      const v = await ecran('Code de cet iPhone', 'Nouveau code à 4 à 8 chiffres.', b);
      if (v) { await definirCode(v); UI.toast('Code enregistré.', 'ok'); }
      else if (codeDefini() && await UI.confirm('Retirer le code ?', 'Suivi AD s’ouvrira sans code sur cet iPhone.')) { await definirCode(null); lsSet('iphone_sans_code', '1'); UI.toast('Code retiré.', 'ok'); }
      majCode();
    };
    c.querySelector('[data-ip="eff"]').onclick = async () => {
      if (!await UI.confirm('Tout effacer sur cet iPhone ?', 'Toutes les données de Suivi AD de ce téléphone seront supprimées. Le PC n’est pas touché. Fais d’abord une sauvegarde si tu veux les garder.')) return;
      await B.effacer();
    };
    return c;
  };
  // ---------- Synchroniser avec le PC du bureau (même Wi-Fi) ----------
  const quand = (t) => { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
  // ---------- Synchro avec le PC : liaison par QR code (30/11) ----------
  // Scanner : appareil photo arrière + jsQR (lib/jsQR.js, chargé seulement quand on scanne).
  let jsqrPret = null;
  const chargerJsQR = () => jsqrPret || (jsqrPret = new Promise((ok, ko) => { if (G.jsQR) return ok(G.jsQR); const s = document.createElement('script'); s.src = 'lib/jsQR.js'; s.onload = () => ok(G.jsQR); s.onerror = () => { jsqrPret = null; ko(new Error('Lecteur de QR code pas chargé : ouvre l’appli une fois avec internet.')); }; document.head.appendChild(s); }));
  P.scannerQR = function () {
    return new Promise((resoudre) => {
      let flux = null, fini = false, img = 0;
      const ov = document.createElement('div');
      ov.className = 'ip-scan';
      ov.innerHTML = `<video playsinline muted autoplay></video><div class="ip-scan-cadre"></div>
        <p class="ip-scan-txt">Vise le QR code affiché sur le PC<br><small>Paramètres › Réseau et accès › Appli iPhone</small></p>
        <button class="btn ip-scan-x" type="button">Annuler</button>`;
      document.body.appendChild(ov);
      const fin = (v) => { if (fini) return; fini = true; cancelAnimationFrame(img); if (flux) flux.getTracks().forEach((t) => t.stop()); ov.remove(); resoudre(v); };
      ov.querySelector('.ip-scan-x').onclick = () => fin(null);
      const video = ov.querySelector('video'), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      (async () => {
        try {
          const [lire] = await Promise.all([chargerJsQR(), (async () => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Appareil photo indisponible ici : touche « Taper le code ».');
            flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
            video.srcObject = flux; await video.play();
          })()]);
          const boucle = () => {
            if (fini) return;
            if (video.readyState >= 2 && video.videoWidth) {
              const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
              cv.width = Math.round(video.videoWidth * k); cv.height = Math.round(video.videoHeight * k);
              cx.drawImage(video, 0, 0, cv.width, cv.height);
              const d = cx.getImageData(0, 0, cv.width, cv.height);
              const r = lire(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
              if (r && r.data) { try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* */ } return fin(r.data); }
            }
            img = requestAnimationFrame(boucle);
          };
          boucle();
        } catch (e) {
          fin(null);
          UI.toast(e && e.name === 'NotAllowedError' ? 'Accès à l’appareil photo refusé. Autorise-le dans Réglages › Suivi AD (ou Safari), ou touche « Taper le code ».' : (e.message || String(e)), 'err');
        }
      })();
    });
  };
  const NOMS_TABLES = (t) => { const p = (G.S && G.S.schema && G.S.schema.tables && G.S.schema.tables[t]) || null; const n = (p && (p.label || p.titre)) || t.replace(/_/g, ' '); return n.charAt(0).toUpperCase() + n.slice(1); };
  const resumer = (l) => { const n = new Map(); l.forEach(({ t }) => n.set(t, (n.get(t) || 0) + 1)); return [...n].map(([t, k]) => `${U.esc(NOMS_TABLES(t))} ${k}`).join(', '); };
  // Liaison complète : trouver le PC, montrer ce qui va se passer, puis relier.
  P.relierPC = async function (texte, codeTape) {
    const SP = G.SynchroPC; if (!SP) return false;
    const liaison = SP.lireLiaison(texte, codeTape);
    if (!liaison) { UI.toast('Ce QR code n’est pas celui de Suivi AD sur le PC.', 'err'); return false; }
    const att = document.createElement('div'); att.className = 'ip-sync-attente'; att.innerHTML = `<div>${UI.lu('refresh-cw')}<b>Recherche du PC…</b><small>${U.esc(liaison.adresses.join(' · '))}</small></div>`;
    document.body.appendChild(att);
    let prep;
    try { prep = await SP.preparer(liaison); }
    catch (e) { UI.modal('PC pas trouvé', `<p>${U.esc(e.message || String(e))}</p><p class="help">Sur le PC : Suivi AD doit être ouvert, et la carte « Appli iPhone » doit montrer le QR code. Le certificat du PC s’installe avec le QR code 1 de la carte « Relier un téléphone ».</p>`, [{ label: 'Fermer', value: null, primary: true }]); return false; }
    finally { att.remove(); }
    const { nouveaux, diff } = prep.comparaison;
    let choix = 'pc';
    const corps = `<p>PC trouvé : <b>${U.esc(prep.c.pc || prep.c.adresse)}</b>.</p>
      ${nouveaux.length ? `<p>${UI.lu('upload')} <b>${nouveaux.length} fiche(s)</b> de cet iPhone que le PC n’a pas vont partir au PC : ${resumer(nouveaux)}.</p>` : '<p>Rien de nouveau sur cet iPhone à envoyer au PC.</p>'}
      ${diff.length ? `<p>${UI.lu('triangle-alert')} <b>${diff.length} fiche(s)</b> sont différentes sur l’iPhone et sur le PC (${resumer(diff)}). Garder :</p>
        <div class="ip-choix">
          <label><input type="radio" name="choix" value="pc" checked><span><b>La version du PC</b><small>Conseillé si tu as modifié ces fiches sur le PC.</small></span></label>
          <label><input type="radio" name="choix" value="iphone"><span><b>La version de l’iPhone</b><small>Elle remplace celle du PC.</small></span></label>
          <label><input type="radio" name="choix" value="deux"><span><b>Les deux</b><small>La version de l’iPhone est ajoutée au PC comme une nouvelle fiche.</small></span></label>
        </div>` : ''}
      <p class="help">Ensuite, cet iPhone reprend toute la base du PC, puis tout reste à jour tout seul sur ce Wi-Fi. Une copie de la base actuelle de l’iPhone est gardée dans l’appli.</p>`;
    const ok = await UI.modal('Relier cet iPhone au PC', corps, [{ label: 'Annuler', value: false }, { label: 'Relier et synchroniser', value: true, primary: true, validate: (ov) => { const r = ov.querySelector('input[name=choix]:checked'); if (r) choix = r.value; return true; } }]);
    if (!ok) return false;
    const res = await SP.terminer(prep, choix);
    if (res) UI.toast('iPhone relié au PC : la synchro est automatique sur ce Wi-Fi', 'ok');
    return res;
  };
  P.taperCodePC = async function () {
    const v = await UI.modal('Taper le code du PC', `<p class="help">Sur le PC : Paramètres › Réseau et accès › carte « Appli iPhone ». L’adresse et le code sont écrits sous le QR code.</p>
      <div class="ip-sync-f"><label>Adresse du PC<input name="adr" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="ex. 192.168.1.20"></label>
      <label>Code de liaison<input name="code" autocapitalize="characters" autocorrect="off" autocomplete="off" placeholder="ex. ABCDE-FGH23"></label></div>`,
      [{ label: 'Annuler', value: null }, { label: 'Relier', value: 'form', primary: true }]);
    if (v && v.adr) return P.relierPC(v.adr, v.code);
    return false;
  };
  P.cardSynchroPC = function (el) {
    const SP = G.SynchroPC; if (!SP) return null;
    const c = P.card(el, 'Synchroniser avec le PC du bureau', 'iphone-sync-card');
    const dessiner = () => {
      const cfg = SP.config(), et = SP.etat(), att = (B.attenteLire ? B.attenteLire() : []).length;
      if (!cfg) {
        c.innerHTML = `<p class="help">${UI.lu('refresh-cw')} Relie cet iPhone au PC une seule fois. Ensuite, dès que l’iPhone est sur le même Wi-Fi que le PC, les ajouts, modifications et suppressions passent tout seuls dans les deux sens. Rien ne passe par internet.</p>
          <ol class="help ip-sync-ol"><li>Sur le PC : Paramètres › Réseau et accès › carte « Appli iPhone » › <b>Relier un iPhone</b>.</li><li>Ici : touche <b>Scanner le QR code du PC</b> et vise l’écran du PC.</li></ol>
          <p class="help">Ce que tu as déjà saisi sur cet iPhone part au PC : rien n’est effacé.</p>
          <div class="btn-row"><button class="btn primary" data-s="scan">${UI.lu('scan-line')} Scanner le QR code du PC</button><button class="btn" data-s="code">${UI.lu('keyboard')} Taper le code</button></div>`;
        const go = async (ev, f) => { const b = ev.currentTarget; b.disabled = true; try { await f(); } catch (e) { UI.toast(e.message || String(e), 'err'); } finally { if (b.isConnected) b.disabled = false; dessiner(); } };
        c.querySelector('[data-s="scan"]').onclick = (ev) => go(ev, async () => { const t = await P.scannerQR(); if (t) await P.relierPC(t); });
        c.querySelector('[data-s="code"]').onclick = (ev) => go(ev, () => P.taperCodePC());
        return;
      }
      const bon = et.ok && (!et.essai || et.ok >= et.essai);
      const ou = cfg.pc ? cfg.pc + ' (' + String(cfg.adresse || '').replace(/^https?:\/\//, '') + ')' : String(cfg.adresse || '').replace(/^https?:\/\//, '');
      c.innerHTML = `<div class="ip-sync-etat ${bon ? 'ok' : 'ko'}">${UI.lu(bon ? 'circle-check-big' : 'triangle-alert')}<div><b>${bon ? 'Synchronisé avec le PC' : (et.ok ? 'PC pas joignable pour le moment' : 'Pas encore synchronisé')}</b>
          <small>${U.esc(ou)}</small>
          <small>${et.ok ? 'Dernière synchronisation le ' + quand(et.ok) : ''}${att ? ' · ' + att + ' modification(s) en attente d’envoi' : ''}</small>
          ${!bon && et.erreur ? `<small class="ip-sync-err">${U.esc(et.erreur)}</small>` : ''}</div></div>
        <div class="btn-row"><button class="btn primary" data-s="go">${UI.lu('refresh-cw')} Synchroniser maintenant</button><button class="btn" data-s="scan">${UI.lu('scan-line')} Scanner de nouveau</button><button class="btn" data-s="stop">${UI.lu('x')} Arrêter la synchronisation</button></div>
        <p class="help">Automatique quand l’appli est ouverte sur le même Wi-Fi que le PC (toutes les 20 secondes, et juste après chaque modification). Hors du bureau, tu continues à travailler : tout part au PC au retour. Si le PC a changé d’adresse ou de code, touche « Scanner de nouveau ».</p>`;
      c.querySelector('[data-s="go"]').onclick = async (ev) => { ev.currentTarget.disabled = true; await SP.tour(); dessiner(); };
      c.querySelector('[data-s="scan"]').onclick = async () => {
        const t = await P.scannerQR(); if (!t) return;
        const l = SP.lireLiaison(t); if (!l) { UI.toast('Ce QR code n’est pas celui de Suivi AD sur le PC.', 'err'); return; }
        // Même iPhone, nouvelle adresse ou nouveau code : on garde ce qui attend d’être envoyé.
        const cfg2 = Object.assign({}, SP.config(), { adresses: l.adresses, port: l.port, code: l.code, adresse: '' });
        try { localStorage.setItem('iphone_sync', JSON.stringify(cfg2)); localStorage.removeItem('iphone_sync_jeton'); } catch (e) { /* */ }
        await SP.tour(); dessiner();
      };
      c.querySelector('[data-s="stop"]').onclick = async () => {
        const att2 = (B.attenteLire ? B.attenteLire() : []).length;
        if (!await UI.confirm('Arrêter la synchronisation ?', att2 ? att2 + ' modification(s) faite(s) ici ne sont pas encore parties au PC : elles resteront seulement sur cet iPhone.' : 'Les données restent sur cet iPhone. Tu pourras relier l’iPhone au PC plus tard.')) return;
        SP.arreter(); dessiner();
      };
    };
    dessiner();
    const maj = () => { if (!c.isConnected) { removeEventListener('iphone-sync', maj); return; } if (!c.contains(document.activeElement)) dessiner(); };
    addEventListener('iphone-sync', maj);
    return c;
  };
  // Lien du QR code ouvert depuis l’appareil photo : il arrive dans Safari, pas dans l’appli de l’écran d’accueil.
  setTimeout(() => {
    const h = location.hash; if (!/[#&]pc=/.test(h) || !G.SynchroPC) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* */ }
    const appli = (navigator.standalone === true) || (G.matchMedia && G.matchMedia('(display-mode: standalone)').matches);
    if (appli) { P.relierPC(h); return; }
    UI.modal('Ouvre l’appli Suivi AD', `<p>Ce QR code se scanne depuis l’appli : ouvre <b>Suivi AD</b> par son icône sur l’écran d’accueil, puis <b>Paramètres</b> › <b>Synchroniser avec le PC du bureau</b> › <b>Scanner le QR code du PC</b>.</p><p class="help">Si tu utilises Suivi AD dans Safari sans l’avoir ajouté à l’écran d’accueil, tu peux relier Safari.</p>`,
      [{ label: 'Fermer', value: false, primary: true }, { label: 'Relier Safari', value: true }]).then((v) => { if (v) P.relierPC(h); });
  }, 1500);
  // ---------- Sauvegarde dans Fichiers (menu de partage de l’iPhone) et rappel ----------
  const SAUV = 'iphone_sauv_le';
  P.sauverDansFichiers = async function () {
    try {
      const { doc } = P.donneesExport();
      const nom = 'Suivi-AD-iPhone-' + U.iso(U.todayReal()) + '.json';
      const f = new File([JSON.stringify(doc)], nom, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: nom }); }
        catch (e) { if (e && e.name === 'AbortError') return; throw e; }
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      lsSet(SAUV, String(Date.now()));
      UI.toast('Sauvegarde prête : ' + nom, 'ok');
    } catch (e) { UI.toast('Sauvegarde impossible : ' + (e.message || e), 'err'); }
  };
  // Rappel : une fois par semaine s’il y a des données.
  setTimeout(() => {
    try {
      const der = Number(lsGet(SAUV) || 0), S = G.S;
      if (!S || !S.schema) return;
      const n = Object.keys(S.schema.tables).reduce((a, t) => a + S.all(t).length, 0);
      if (n > 20 && Date.now() - der > 7 * 864e5 && Date.now() - Number(lsGet('iphone_rappel') || 0) > 864e5) {
        lsSet('iphone_rappel', String(Date.now()));
        UI.modal('Sauvegarde de la semaine', `<p>${der ? 'Dernière sauvegarde le ' + U.fmtDate(new Date(der).toISOString().slice(0, 10)) + '.' : 'Aucune sauvegarde encore faite sur cet iPhone.'}</p><p class="help">Les données sont seulement dans ce téléphone. Garde une copie dans Fichiers ou iCloud Drive.</p>`,
          [{ label: 'Plus tard', value: false }, { label: 'Sauvegarder dans Fichiers', value: true, primary: true }]).then((v) => { if (v) P.sauverDansFichiers(); });
      }
    } catch (e) { /* */ }
  }, 6000);

  // En tête des Paramètres et de « Données et sauvegardes ».
  for (const page of ['parametres', 'donnees']) {
    const f0 = P[page];
    if (!f0) continue;
    P[page] = function (el) {
      const r = f0.apply(this, arguments);
      try { if (!el.querySelector('.iphone-card')) { P.cardIphone(el); const nc = el.lastElementChild; const first = el.querySelector('.card'); if (first && nc && first !== nc) el.insertBefore(nc, first); const sc = P.cardSynchroPC(el); const scc = sc && sc.closest('.card'); if (scc && nc) nc.after(scc); } } catch (x) { console.warn('iPhone', x); }
      return r;
    };
  }

  // Nouvelle version reçue juste après l’ouverture : on recharge tout de suite pour l’afficher.
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      const t0 = Date.now();
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (Date.now() - t0 < 20000) { try { G.BaseIphone && G.BaseIphone.sauver && G.BaseIphone.sauver(); } catch (e) { /* */ } setTimeout(() => location.reload(), 400); }
        else if (G.UI && UI.toast) UI.toast('Nouvelle version prête : ferme et rouvre l’appli.', 'info');
      });
    }
  } catch (e) { /* */ }
})(window);
