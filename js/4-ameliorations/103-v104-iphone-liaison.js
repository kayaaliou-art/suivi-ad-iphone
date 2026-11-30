// v104 (30/11, l’utilisateur) : relier l’appli iPhone autonome à ce PC avec un QR code. Plus de nom ni de mot de passe à taper.
// Le QR code contient les adresses du PC et un code de liaison. L’appli le scanne une fois, puis se synchronise
// toute seule dès qu’elle est sur le même Wi-Fi que ce PC (ajouts, modifications et suppressions dans les deux sens).
(function (G) {
  const P = G.Pages, UI = G.UI, U = G.U, API = G.API, QR = G.QR;
  if (!P || !UI || !U || !API || !QR) return;
  const esc = U.esc;
  const APPLI = 'https://kayaaliou-art.github.io/suivi-ad-iphone/';
  if (!document.getElementById('il-style')) {
    const st = document.createElement('style'); st.id = 'il-style';
    st.textContent = `
.il-grille { display: grid; grid-template-columns: auto 1fr; gap: 18px; align-items: start; }
.il-qr { background: #fff; border: 1px solid #dde1e6; border-radius: 14px; padding: 10px; line-height: 0; cursor: zoom-in; }
.il-qr svg { width: 220px; height: 220px; }
.il-code { font: 800 22px/1.2 Consolas, monospace; letter-spacing: .12em; color: #15191e; background: #f5f7f9; border: 1px solid #dde1e6; border-radius: 10px; padding: 6px 12px; display: inline-block; }
.il-etapes { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 13.5px; }
.il-etat { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #5c6975; margin: 10px 0 0; flex-wrap: wrap; }
.il-pt { width: 9px; height: 9px; border-radius: 50%; background: #7b8794; flex: none; }
.il-pt.ok { background: #2f8f5b; } .il-pt.ko { background: #d92d20; }
.il-pied { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.il-grand { display: grid; place-items: center; gap: 10px; text-align: center; }
.il-grand svg { width: min(440px, 80vw); height: auto; }
@media (max-width: 720px) { .il-grille { grid-template-columns: 1fr; } }`;
    document.head.appendChild(st);
  }

  // Adresses à essayer depuis l’iPhone : les IP d’abord (toujours trouvées), puis le nom réseau en .local.
  const adresses = (i) => {
    const l = (i.ips || []).slice();
    if (i.nom) l.push(i.nom + '.local');
    return l;
  };
  const lien = (i) => `${APPLI}#pc=${adresses(i).join(',')}&p=${i.port}&c=${i.code}`;
  const codeLisible = (c) => String(c || '').replace(/(.{5})(?=.)/g, '$1-');

  P.cardIphoneSync = function (el) {
    const c = P.card(el, 'Appli iPhone : synchro automatique');
    const dessiner = (i) => {
      if (!i) { c.innerHTML = '<p class="help">Réglage indisponible.</p>'; return; }
      if (i.mode === 'relie') { c.innerHTML = `<p class="help">${UI.lu('info')} Ce PC est relié à un autre PC : relie l’iPhone depuis le PC principal.</p>`; return; }
      if (!i.relie) {
        c.innerHTML = `<p class="help">L’appli iPhone garde sa propre base et marche sans réseau. Relie-la une fois à ce PC : ensuite, dès que l’iPhone est sur le même Wi-Fi, les ajouts, modifications et suppressions passent tout seuls dans les deux sens.</p>
          <div class="il-pied"><button class="btn primary" data-il="lier">${UI.lu('smartphone')} Relier un iPhone</button></div>`;
        c.querySelector('[data-il="lier"]').onclick = () => agir('iphoneLier');
        return;
      }
      const adrs = adresses(i);
      const etat = !i.actif ? `<span class="il-pt ko"></span>Accès réseau arrêté${i.erreur ? ' : ' + esc(i.erreur) : ''}`
        : i.vu ? `<span class="il-pt ok"></span>Dernière synchro de l’iPhone : ${esc(i.vu)}` : '<span class="il-pt"></span>L’iPhone ne s’est pas encore relié depuis l’ouverture du logiciel.';
      c.innerHTML = `
        <div class="il-grille">
          <div class="il-qr" title="Agrandir">${adrs.length ? QR.svg(lien(i), 220) : ''}</div>
          <div>
            <ol class="il-etapes">
              <li>Mets l’iPhone sur le <b>même Wi-Fi</b> que ce PC.</li>
              <li>Si ce n’est pas déjà fait : installe le <b>certificat</b> de ce PC (carte « Relier un téléphone », QR code 1), puis active-le dans Réglages › Général › Informations › Réglages des certificats.</li>
              <li>Ouvre l’appli <b>Suivi AD</b> de l’iPhone › <b>Paramètres</b> › <b>Synchroniser avec le PC du bureau</b> › <b>Scanner le QR code du PC</b>, et vise ce QR code.</li>
              <li>C’est tout : ce que tu as déjà saisi sur l’iPhone est envoyé à ce PC, puis tout reste à jour tout seul.</li>
            </ol>
            <p class="help" style="margin-top:10px">Sans appareil photo, touche « Taper le code » dans l’appli : adresse <b>${esc(adrs[0] || '?')}</b>, code <span class="il-code">${esc(codeLisible(i.code))}</span></p>
            <p class="il-etat">${etat}</p>
            <p class="help">L’iPhone écrit au nom de <b>${esc(i.compte || 'Administrateur')}</b>. Ce logiciel doit rester ouvert sur ce PC.</p>
          </div>
        </div>
        <div class="il-pied">
          <button class="btn" data-il="maj">${UI.lu('refresh-cw')} Actualiser</button>
          <button class="btn" data-il="nouveau">${UI.lu('key-round')} Changer le code</button>
          <button class="btn" data-il="arret">${UI.lu('power')} Arrêter la synchro iPhone</button>
        </div>`;
      const q = c.querySelector('.il-qr');
      if (q && adrs.length) q.onclick = () => UI.modal('Relier l’appli iPhone', `<div class="il-grand">${QR.svg(lien(i), 440)}<span class="il-code">${esc(codeLisible(i.code))}</span></div>`, [{ label: 'Fermer', value: null, primary: true }]);
      c.querySelector('[data-il="maj"]').onclick = () => lire();
      c.querySelector('[data-il="nouveau"]').onclick = async () => {
        const ok = await UI.modal('Changer le code', '<p>L’iPhone déjà relié ne pourra plus se synchroniser tant qu’il n’aura pas scanné le nouveau QR code. Ce qu’il a saisi entre-temps reste gardé sur l’iPhone.</p>', [{ label: 'Garder', value: false }, { label: 'Changer le code', value: true, primary: true }]);
        if (ok) agir('iphoneLier', { nouveau: true });
      };
      c.querySelector('[data-il="arret"]').onclick = async () => {
        const ok = await UI.modal('Arrêter la synchro iPhone', '<p>L’iPhone garde sa base, mais ne se synchronisera plus avec ce PC. Tu pourras le relier de nouveau plus tard.</p>', [{ label: 'Garder', value: false }, { label: 'Arrêter', value: true, primary: true }]);
        if (ok) agir('iphoneArreter');
      };
    };
    const lire = async () => { let i = null; try { i = await API.call({ op: 'iphoneInfo' }); } catch (e) { /* */ } dessiner(i); };
    const agir = async (op, plus) => {
      try { dessiner(await API.call(Object.assign({ op }, plus || {}))); }
      catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    if (P.estNavigateur && P.estNavigateur()) { c.closest('.card') && c.closest('.card').remove(); return c; }
    lire();
    return c;
  };
  const cr0 = P.cardReseau;
  if (cr0) P.cardReseau = function (el) { const r = cr0.apply(this, arguments); try { if (!document.documentElement.classList.contains('iphone-autonome')) P.cardIphoneSync(el); } catch (e) { console.warn('iPhone', e); } return r; };
})(window);
