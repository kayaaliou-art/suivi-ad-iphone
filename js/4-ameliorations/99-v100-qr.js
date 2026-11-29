// v100 (28/11) : QR code sans Internet, pour relier un téléphone au PC (adresse, certificat, liaison).
// Encodeur QR (mode octets, correction M, versions 1 à 20), d’après l’algorithme public de Nayuki (licence MIT).
(function (G) {
  const ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const BLOCS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  const brut = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const utiles = (v) => Math.floor(brut(v) / 8) - ECC[v] * BLOCS[v];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  function diviseur(d) { const r = new Array(d).fill(0); r[d - 1] = 1; let root = 1; for (let i = 0; i < d; i++) { for (let j = 0; j < d; j++) { r[j] = mul(r[j], root); if (j + 1 < d) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
  function reste(data, div) { const r = div.map(() => 0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }

  function coder(texte) {
    const oct = [...new TextEncoder().encode(String(texte))];
    let v = 1; for (; v <= 20; v++) { const nb = 4 + (v <= 9 ? 8 : 16) + oct.length * 8; if (nb <= utiles(v) * 8) break; }
    if (v > 20) throw new Error('Texte trop long pour un QR code.');
    const bits = []; const ajout = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    ajout(4, 4); ajout(oct.length, v <= 9 ? 8 : 16); oct.forEach((b) => ajout(b, 8));
    const cap = utiles(v) * 8; ajout(0, Math.min(4, cap - bits.length)); ajout(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) ajout(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    // Correction d’erreurs et entrelacement
    const nbB = BLOCS[v], le = ECC[v], tot = Math.floor(brut(v) / 8), courts = nbB - tot % nbB, lc = Math.floor(tot / nbB), div = diviseur(le);
    const blocs = []; for (let i = 0, k = 0; i < nbB; i++) { const d = data.slice(k, k + lc - le + (i < courts ? 0 : 1)); k += d.length; const e = reste(d, div); if (i < courts) d.push(0); blocs.push(d.concat(e)); }
    const mots = []; for (let i = 0; i < blocs[0].length; i++) blocs.forEach((b, j) => { if (i !== lc - le || j >= courts) mots.push(b[i]); });
    // Dessin
    const n = v * 4 + 17, M = [...Array(n)].map(() => Array(n).fill(false)), F = [...Array(n)].map(() => Array(n).fill(false));
    const fx = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
    for (let i = 0; i < n; i++) { fx(6, i, i % 2 === 0); fx(i, 6, i % 2 === 0); }
    const repere = (x, y) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy; if (xx >= 0 && xx < n && yy >= 0 && yy < n) fx(xx, yy, d !== 2 && d !== 4); } };
    repere(3, 3); repere(n - 4, 3); repere(3, n - 4);
    if (v > 1) {
      const na = Math.floor(v / 7) + 2, pas = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6];
      for (let p = n - 7; pos.length < na; p -= pas) pos.splice(1, 0, p);
      pos.forEach((a, i) => pos.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fx(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    }
    const format = (masque) => {
      const d = (0 << 3) | masque; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i <= 5; i++) fx(8, i, bit(b, i)); fx(8, 7, bit(b, 6)); fx(8, 8, bit(b, 7)); fx(7, 8, bit(b, 8));
      for (let i = 9; i < 15; i++) fx(14 - i, 8, bit(b, i)); for (let i = 0; i < 8; i++) fx(n - 1 - i, 8, bit(b, i));
      for (let i = 8; i < 15; i++) fx(8, n - 15 + i, bit(b, i)); fx(8, n - 8, true);
    };
    format(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); fx(a, c, bit(b, i)); fx(c, a, bit(b, i)); } }
    let i = 0;
    for (let droite = n - 1; droite >= 1; droite -= 2) {
      if (droite === 6) droite = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = droite - j, haut = ((droite + 1) & 2) === 0, y = haut ? n - 1 - vert : vert;
        if (!F[y][x] && i < mots.length * 8) { M[y][x] = bit(mots[i >>> 3], 7 - (i & 7)); i++; }
      }
    }
    const inv = (m, x, y) => [(x + y) % 2 === 0, y % 2 === 0, x % 3 === 0, (x + y) % 3 === 0, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, x * y % 2 + x * y % 3 === 0, (x * y % 2 + x * y % 3) % 2 === 0, ((x + y) % 2 + x * y % 3) % 2 === 0][m];
    const appliquer = (m) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && inv(m, x, y)) M[y][x] = !M[y][x]; };
    const penalite = () => {
      let p = 0, noirs = 0;
      for (let y = 0; y < n; y++) { let lx = 0, ly = 0; for (let x = 0; x < n; x++) {
        if (M[y][x]) noirs++;
        lx = x > 0 && M[y][x] === M[y][x - 1] ? lx + 1 : 1; if (lx === 5) p += 3; else if (lx > 5) p++;
        ly = x > 0 && M[x][y] === M[x - 1][y] ? ly + 1 : 1; if (ly === 5) p += 3; else if (ly > 5) p++;
        if (x > 0 && y > 0 && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x] && M[y][x] === M[y - 1][x - 1]) p += 3;
      } }
      return p + Math.floor(Math.abs(noirs * 20 - n * n * 10) / (n * n)) * 10;
    };
    let meilleur = 0, min = Infinity;
    for (let m = 0; m < 8; m++) { format(m); appliquer(m); const p = penalite(); if (p < min) { min = p; meilleur = m; } appliquer(m); }
    format(meilleur); appliquer(meilleur);
    return M;
  }

  // Image SVG du QR code (marge de 4 modules, noir sur blanc pour tous les lecteurs).
  function svg(texte, taille) {
    const M = coder(texte), n = M.length, t = n + 8; let d = '';
    M.forEach((ligne, y) => ligne.forEach((v, x) => { if (v) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" width="' + (taille || 220) + '" height="' + (taille || 220) + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }
  G.QR = { coder, svg };
})(window);

// v100 (28/11) : Paramètres › Réseau › « Relier un téléphone ».
// Deux QR codes à viser avec l’appareil photo : 1. le certificat (une seule fois), 2. l’appli. Étapes iPhone et Android.
(function (G) {
  const P = G.Pages, UI = G.UI, U = G.U, API = G.API, QR = G.QR;
  if (!P || !UI || !U || !API || !QR) return;
  const esc = U.esc;
  if (!document.getElementById('rt-style')) {
    const st = document.createElement('style'); st.id = 'rt-style';
    st.textContent = `
.rt-intro { margin: 0 0 12px; color: #5c6975; }
.rt-qrs { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
.rt-qr { border: 1px solid #dde1e6; border-radius: 14px; background: #f5f7f9; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
.rt-qr h3 { margin: 0; font: 700 14.5px Montserrat, "Segoe UI", sans-serif; display: flex; align-items: center; gap: 8px; align-self: stretch; }
.rt-qr h3 b { width: 24px; height: 24px; border-radius: 50%; background: #1d2126; color: #fff; display: grid; place-items: center; font-size: 12.5px; flex: none; }
.rt-qr h3 small { margin-left: auto; font: 600 11.5px "Segoe UI", sans-serif; color: #5c6975; }
.rt-img { background: #fff; border-radius: 12px; padding: 6px; box-shadow: 0 1px 2px rgba(23,35,61,.08); cursor: zoom-in; line-height: 0; }
.rt-img svg { width: 180px; height: 180px; }
.rt-qr code { font-size: 11.5px; word-break: break-all; color: #4a4e52; }
.rt-qr.fait { opacity: .75; }
.rt-adr { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 12px 0 0; font-size: 13px; color: #5c6975; }
.rt-adr select { height: 32px; border: 1px solid #dde1e6; border-radius: 9px; padding: 0 8px; background: #fff; font: inherit; color: #15191e; }
.rt-seg { display: inline-grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; background: #eef0f2; border-radius: 12px; margin: 14px 0 8px; }
.rt-seg button { border: 0; background: transparent; border-radius: 9px; padding: 7px 18px; font: 600 13px "Segoe UI", sans-serif; color: #666b70; cursor: pointer; }
.rt-seg button[aria-pressed="true"] { background: #fff; color: #15191e; box-shadow: 0 1px 2px rgba(23,35,61,.12); }
.rt-etapes { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.rt-etapes section { border-left: 3px solid #eb2227; padding: 2px 0 2px 12px; }
.rt-etapes h4 { margin: 0 0 6px; font: 700 13.5px Montserrat, "Segoe UI", sans-serif; }
.rt-etapes ol { margin: 0; padding-left: 18px; display: grid; gap: 5px; font-size: 13.5px; }
.rt-empr { font-family: Consolas, monospace; background: #fff; border: 1px solid #dde1e6; border-radius: 6px; padding: 0 5px; white-space: nowrap; }
.rt-pied { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.rt-grand { display: grid; place-items: center; gap: 10px; text-align: center; }
.rt-grand svg { width: min(420px, 80vw); height: auto; }
html.tel .rt-img svg { width: 150px; height: 150px; }`;
    document.head.appendChild(st);
  }

  // Adresses proposées : les IP d’abord (un téléphone ne trouve pas toujours le nom du PC), puis le nom du PC.
  const adressesDe = nv => {
    const l = (nv.ips || []).map(ip => 'https://' + ip + ':' + nv.port);
    if (nv.pc) l.push('https://' + nv.pc + ':' + nv.port);
    (nv.adresses || []).forEach(a => { a = String(a).replace(/\s.*$/, ''); if (/^https:\/\//.test(a) && !/\.local:/.test(a) && !l.includes(a)) l.push(a); });
    return l;
  };
  const ETAPES = {
    iphone: (e) => `
      <section><h4>1. Certificat (une seule fois)</h4><ol>
        <li>Ouvre l’<b>Appareil photo</b>, vise le QR code 1 et touche le lien jaune.</li>
        <li>Safari prévient « connexion non privée » : touche <b>Afficher les détails</b> puis <b>visiter ce site web</b>.</li>
        <li>Touche <b>Autoriser</b> pour télécharger le profil.</li>
        <li>Ouvre <b>Réglages</b> › <b>Profil téléchargé</b> › <b>Installer</b>.</li>
        <li>Puis <b>Réglages</b> › <b>Général</b> › <b>Informations</b> › <b>Réglages des certificats</b> : active «&nbsp;Downstream Consulting racine&nbsp;».</li>
        ${e ? `<li>L’empreinte SHA-256 du profil doit commencer par <span class="rt-empr">${esc(e)}</span>.</li>` : ''}
      </ol></section>
      <section><h4>2. Appli</h4><ol>
        <li>Vise le QR code 2 : Safari ouvre Suivi AD.</li>
        <li>Connecte-toi avec ton nom et ton mot de passe.</li>
        <li>Touche <b>Partager</b>, puis <b>Sur l’écran d’accueil</b> et <b>Ajouter</b>.</li>
        <li>Ouvre ensuite Suivi AD depuis son icône.</li>
      </ol></section>`,
    android: (e) => `
      <section><h4>1. Certificat (une seule fois)</h4><ol>
        <li>Ouvre l’<b>Appareil photo</b> (ou Google Lens), vise le QR code 1 et touche le lien.</li>
        <li>Chrome prévient « connexion non privée » : touche <b>Paramètres avancés</b> puis <b>Continuer</b>. Le fichier se télécharge.</li>
        <li>Ouvre <b>Paramètres</b>, cherche «&nbsp;<b>Certificat CA</b>&nbsp;», touche-le puis <b>Installer quand même</b>.</li>
        <li>Choisis le fichier <b>DC-racine</b> dans Téléchargements.</li>
        ${e ? `<li>Son empreinte SHA-256 doit commencer par <span class="rt-empr">${esc(e)}</span>.</li>` : ''}
      </ol></section>
      <section><h4>2. Appli</h4><ol>
        <li>Vise le QR code 2 : Chrome ouvre Suivi AD.</li>
        <li>Connecte-toi avec ton nom et ton mot de passe.</li>
        <li>Touche le menu <b>⋮</b> puis <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>).</li>
        <li>Ouvre ensuite Suivi AD depuis son icône.</li>
      </ol></section>`,
  };

  P.cardTelephone = function (el) {
    const c = P.card(el, 'Relier un téléphone');
    c.parentElement && c.parentElement.classList.add('rt-carte');
    (async () => {
      let i; try { i = await API.call({ op: 'reseauInfo' }); } catch (e) { i = null; }
      const nv = i && i.navigateur;
      if (P.estNavigateur && P.estNavigateur()) { c.innerHTML = `<p class="help">${UI.lu('smartphone')} Ce réglage s’affiche sur le PC serveur. Sur ce téléphone, ouvre ton compte en haut à droite puis « Installer sur ce téléphone ».</p>`; return; }
      if (!i || !nv) { c.innerHTML = '<p class="help">Réglage indisponible sur ce poste.</p>'; return; }
      if (i.mode !== 'principal' || !nv.actif) {
        c.innerHTML = `<p class="help">${UI.lu('info')} Pour relier un téléphone, ce PC doit partager sa base (« Partager la base de ce PC ») et l’accès par le navigateur doit être en marche (carte ci-dessus).</p>`;
        return;
      }
      const adrs = adressesDe(nv);
      if (!adrs.length) { c.innerHTML = '<p class="help">Aucune adresse réseau trouvée. Vérifie que ce PC est bien sur le Wi-Fi ou le réseau du bureau.</p>'; return; }
      const empr = (String(nv.empreinteRacine || '').replace(/\s/g, '').slice(0, 8).match(/../g) || []).join(' ');
      let adr = adrs[0], os = 'iphone';
      c.innerHTML = `
        <p class="rt-intro">Mets le téléphone sur le même Wi-Fi que ce PC (pas le Wi-Fi invité), puis vise les QR codes avec son appareil photo. Ce logiciel doit rester ouvert sur ce PC.</p>
        <div class="rt-qrs">
          <div class="rt-qr" data-rt="cert"><h3><b>1</b>Certificat<small>une seule fois</small></h3><div class="rt-img" title="Agrandir"></div><code></code></div>
          <div class="rt-qr" data-rt="appli"><h3><b>2</b>Appli Suivi AD</h3><div class="rt-img" title="Agrandir"></div><code></code></div>
        </div>
        ${adrs.length > 1 ? `<label class="rt-adr">Adresse utilisée <select data-rt-adr>${adrs.map(a => `<option>${esc(a)}</option>`).join('')}</select><span>Si le téléphone ne trouve pas le PC, essaie une autre adresse.</span></label>` : ''}
        <div class="rt-seg" role="group" aria-label="Type de téléphone"><button type="button" data-os="iphone">iPhone</button><button type="button" data-os="android">Android</button></div>
        <div class="rt-etapes"></div>
        <p class="help">Réserve l’adresse IP de ce PC dans la box (ou « Adresse fixe » plus haut) : sinon elle peut changer et il faudra relier le téléphone à nouveau.</p>
        <div class="rt-pied"><button class="btn" data-rt-imp>${UI.lu('printer')} Imprimer la fiche</button></div>`;
      const q = s => c.querySelector(s);
      const url = k => k === 'cert' ? adr + '/certificat' : adr + '/?appli=1';
      const dessiner = () => {
        ['cert', 'appli'].forEach(k => { const b = q(`[data-rt="${k}"]`); b.querySelector('.rt-img').innerHTML = QR.svg(url(k), 180); b.querySelector('code').textContent = url(k); });
        c.querySelectorAll('[data-os]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.os === os)));
        q('.rt-etapes').innerHTML = ETAPES[os](empr);
      };
      dessiner();
      const sel = q('[data-rt-adr]'); if (sel) sel.onchange = () => { adr = sel.value; dessiner(); };
      c.querySelectorAll('[data-os]').forEach(b => { b.onclick = () => { os = b.dataset.os; dessiner(); }; });
      c.querySelectorAll('.rt-qr').forEach(b => { b.querySelector('.rt-img').onclick = () => {
        const k = b.dataset.rt;
        UI.modal(k === 'cert' ? '1. Certificat' : '2. Appli Suivi AD', `<div class="rt-grand">${QR.svg(url(k), 420)}<code>${esc(url(k))}</code></div>`, [{ label: 'Fermer', value: null, primary: true }]);
      }; });
      q('[data-rt-imp]').onclick = () => {
        const bloc = (n, k, t) => `<div style="border:1px solid #d5d8dc;border-radius:8px;padding:10px;text-align:center"><h2 style="margin:0 0 6px">${n}. ${t}</h2>${QR.svg(url(k), 210)}<div style="font-size:9px;word-break:break-all">${esc(url(k))}</div></div>`;
        UI.printDoc('Relier un téléphone à Suivi AD', `<div class="sy-top"><img src="img/logo-dc.png" alt="" style="height:34px"><div><b style="font-size:15px">Relier un téléphone à Suivi AD</b><div style="font-size:9.5px;color:#666">Même Wi-Fi que le PC du bureau. Vise les QR codes avec l’appareil photo.</div></div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:14px 0">${bloc(1, 'cert', 'Certificat (une seule fois)')}${bloc(2, 'appli', 'Appli')}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:10px"><div><h2>iPhone</h2>${ETAPES.iphone(empr)}</div><div><h2>Android</h2>${ETAPES.android(empr)}</div></div>`);
      };
    })();
    return c;
  };
  const cr0 = P.cardReseau;
  if (cr0) P.cardReseau = function (el) { const r = cr0.apply(this, arguments); try { P.cardTelephone(el); } catch (e) { console.warn('Téléphone', e); } return r; };
})(window);
