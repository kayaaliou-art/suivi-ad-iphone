// Version 1 (suite) : écran de connexion modernisé aux couleurs DC.
// Carte en verre à droite, utilisateur mémorisé en « pastille », choix « Code » ou « Mot de passe »,
// cases du code à 4 chiffres et connexion automatique au 4e chiffre en mode Code.
(function (G) {
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  const initiales = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || '?';

  function moderniser(ov) {
    if (!ov || ov.classList.contains('setup') || ov.dataset.v38) return;
    const f = ov.querySelector('[data-f="login"]'); if (!f) return;
    ov.dataset.v38 = '1'; ov.classList.add('lg-v38');
    const nom = f.querySelector('[name="name"]'), pw = f.querySelector('[name="password"]');
    const champNom = nom && nom.closest('.lg-f'), champPw = pw && pw.closest('.lg-f');
    // 1. Utilisateur mémorisé : pastille avec initiales
    const last = (nom && nom.value) || lsGet('tdb_dernier_utilisateur') || '';
    if (last && champNom) {
      const chip = document.createElement('div'); chip.className = 'lg-user';
      chip.innerHTML = `<span class="lg-av">${U.esc(initiales(last))}</span><span class="lg-un"><b>${U.esc(last)}</b><small>Dernière connexion sur ce poste</small></span><button type="button" class="lg-chg">Changer</button>`;
      champNom.before(chip); champNom.style.display = 'none';
      chip.querySelector('.lg-chg').onclick = () => { chip.remove(); champNom.style.display = ''; nom.value = ''; nom.focus(); };
    }
    // 2. Choix Code / Mot de passe
    if (champPw) {
      let mode = lsGet('tdb_mode_connexion') || 'mdp';
      const seg = document.createElement('div'); seg.className = 'lg-seg'; seg.setAttribute('role', 'tablist');
      seg.innerHTML = `<button type="button" data-m="code">${UI.lu('key-round')} Code à 4 chiffres</button><button type="button" data-m="mdp">${UI.lu('lock-keyhole')} Mot de passe</button>`;
      champPw.before(seg);
      const pins = document.createElement('div'); pins.className = 'lg-pins'; pins.innerHTML = '<i></i><i></i><i></i><i></i>';
      champPw.querySelector('.lg-in').after(pins);
      const maj = () => {
        seg.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
        champPw.classList.toggle('lg-code', mode === 'code');
        pw.setAttribute('inputmode', mode === 'code' ? 'numeric' : 'text');
        const lab = champPw.querySelector('span'); if (lab) lab.textContent = mode === 'code' ? 'Code' : 'Mot de passe';
        pins.style.display = mode === 'code' ? '' : 'none';
        dessiner();
      };
      const dessiner = () => { const n = pw.value.length; pins.querySelectorAll('i').forEach((x, i) => x.classList.toggle('on', i < n)); };
      seg.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; lsSet('tdb_mode_connexion', mode); pw.value = ''; maj(); pw.focus(); });
      pw.addEventListener('input', () => {
        if (mode === 'code') { pw.value = pw.value.replace(/\D/g, '').slice(0, 8); dessiner(); if (/^\d{4}$/.test(pw.value) && nom.value.trim()) setTimeout(() => { if (pw.value.length === 4 && f.requestSubmit) f.requestSubmit(); }, 180); }
      });
      // Après une erreur, on vide les cases
      new MutationObserver(() => dessiner()).observe(f.querySelector('.lg-err'), { attributes: true });
      pins.onclick = () => pw.focus();
      maj();
    }
    setTimeout(() => { const cible = (last && pw) ? pw : nom; if (cible) cible.focus(); }, 80);
  }
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.id === 'login') moderniser(n); }).observe(document.body, { childList: true });
  const deja = document.getElementById('login'); if (deja) moderniser(deja);
})(window);
