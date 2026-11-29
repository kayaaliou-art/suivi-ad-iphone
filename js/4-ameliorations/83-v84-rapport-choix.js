// v84 (17/11) : rapport du mois, chaque point se choisit.
// Le bouton « Éléments affichés » liste maintenant chaque partie du rapport ET chacun de ses points : lignes du tableau
// de synthèse, points à retenir, phrases de « L’essentiel du mois », cartes, graphiques, tableaux, listes, signatures.
// « Toujours en retard » (et les phrases sur les retards) est décoché d’office.
// Le choix est gardé dans le réglage « rapport_masques » (valable aussi pour les rapports de période).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  P.rapChoixFin = true; // l’ancien masquage (67-v68) laisse la main à celui-ci
  const masques = () => String(S.param('rapport_masques', '') || '').split('|').filter(Boolean);
  // Masqués d’office (: ne pas cocher ni afficher « toujours en retard »)
  const DEFAUT = ['b:toujours en retard', 'e:echeance(s) encore en retard a ce jour', 't:urgence(s) en', 'r:urgences en retard ce jour', 'c:urgences en retard'];
  const propre = t => String(t || '').replace(/\s+/g, ' ').trim();
  const sansChiffres = t => U.norm(t).replace(/[\d  .,%]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cleTexte = t => { const s = sansChiffres(t); const i = s.indexOf(':'); return (i > 2 ? s.slice(0, i) : s.split(' ').slice(0, 2).join(' ')).trim(); };
  const titreDe = el => { const h = el.querySelector(':scope > h3, :scope > h2'); if (!h) return ''; return propre([...h.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !/^(SMALL|SPAN|I)$/.test(n.tagName))).map(n => n.textContent).join(' ')).replace(/\s+\d+$/, ''); };
  const NOMS = { 'rap-kpis': 'Cartes chiffrées', 'rap-charts': 'Graphiques', 'rap-cols': 'Listes', 'rap-plus': 'Compléments', 'rap-sign': 'Signatures', 'rap-ess': 'L’essentiel du mois' };

  // Liste complète : parties (niveau 0) et points (niveau 1)
  P.rapPoints = function (a4) {
    const out = [];
    const add = (cle, nom, el, niv) => { if (cle && el && !out.some(x => x.cle === cle && x.el === el)) out.push({ cle, nom, el, niv }); };
    for (const el of a4.children) {
      if (el.classList.contains('rap-hd')) continue;
      const k = Object.keys(NOMS).find(c => el.classList.contains(c));
      const nom = k ? NOMS[k] : (titreDe(el) || propre((el.querySelector('h3,h2') || {}).textContent));
      if (!nom) continue;
      add('p:' + U.norm(nom), nom, el, 0);
      if (el.classList.contains('rap-syn')) {
        const pts = el.querySelector('.rap-pts');
        if (pts) { add('p:points', 'Points à retenir', pts, 1); pts.querySelectorAll('li').forEach(li => add('t:' + cleTexte(li.textContent), '· ' + propre(li.textContent).slice(0, 90), li, 2)); }
        el.querySelectorAll('tbody tr').forEach(tr => { const l = propre((tr.firstElementChild || {}).textContent); if (l) add('r:' + U.norm(l), 'Ligne : ' + l, tr, 1); });
      }
      if (el.classList.contains('rap-ess')) el.querySelectorAll('li').forEach(li => add('e:' + cleTexte(li.textContent), propre(li.textContent).slice(0, 90), li, 1));
      if (el.classList.contains('rap-kpis')) el.querySelectorAll('.rk').forEach(c => { const l = propre((c.querySelector('.rk-l') || {}).textContent); if (l) add('c:' + U.norm(l), 'Carte : ' + l, c, 1); });
      if (el.classList.contains('rap-charts')) el.querySelectorAll('.rap-ch').forEach(c => { const l = propre((c.querySelector('h3') || {}).textContent); if (l) add('g:' + U.norm(l), 'Graphique : ' + l, c, 1); });
      if (el.classList.contains('rap-sec') || el.classList.contains('rap-cols') || el.classList.contains('rap-plus')) {
        el.querySelectorAll(':scope > .rap-blk').forEach(b => { const l = titreDe(b); if (l) add('b:' + U.norm(l), l, b, 1); });
        el.querySelectorAll(':scope > .rap-note').forEach((n, i) => add('n:' + U.norm(nom) + ':' + i, 'Note : ' + propre(n.textContent).slice(0, 70), n, 1));
      }
      if (el.classList.contains('rap-sign')) el.querySelectorAll(':scope > div').forEach(d => { const l = propre((d.querySelector('span') || {}).textContent); if (l) add('s:' + U.norm(l), 'Signature : ' + l, d, 1); });
    }
    return out;
  };

  // Choix gardé, avec les masqués d’office tant qu’aucun choix n’a été fait sur eux
  const effectifs = () => { const M = masques(); const vus = String(S.param('rapport_choix_vus', '') || '').split('|'); return M.concat(DEFAUT.filter(k => !vus.includes(k) && !M.includes(k))); };

  P.rapElements = async function () {
    P._relTout = true; try { App.render(); } finally { P._relTout = false; }
    const a4 = document.querySelector('#main .rap-a4'); if (!a4) return;
    const M = effectifs(), E = P.rapPoints(a4);
    const html = `<p class="help">Coche ce qui doit apparaître dans le rapport, à l’écran et à l’impression. Décocher une partie retire tous ses points. Le choix est gardé pour les prochains rapports.</p>
      <div class="rpc-bar"><button type="button" class="btn" data-rpc="tout">Tout cocher</button> <button type="button" class="btn" data-rpc="rien">Tout décocher</button> <button type="button" class="btn" data-rpc="parties">Seulement les grandes parties</button></div>
      <div class="rpc">${E.map((x, i) => `<label class="rpc-n${x.niv}" data-i="${i}"><input type="checkbox" data-rel="${esc(x.cle)}" ${M.includes(x.cle) ? '' : 'checked'}> <span>${esc(x.nom)}</span></label>`).join('')}</div>`;
    let ov0 = null;
    const r = await UI.modal('Points affichés dans le rapport', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], {
      wide: true, onOpen: ov => {
        ov0 = ov; const mo = ov.querySelector('.modal'); if (mo) mo.classList.add('rpc-modal');
        const cases = [...ov.querySelectorAll('.rpc label')];
        // une partie décochée grise ses points ; la recocher les remet
        const sousDe = i => { const out = []; const n0 = E[i].niv; for (let j = i + 1; j < E.length && E[j].niv > n0; j++) out.push(j); return out; };
        const maj = () => cases.forEach((lab, i) => { let p = i; let off = false; while (p > 0) { p--; if (E[p].niv < E[i].niv) { const c = cases[p].querySelector('input'); if (!c.checked) { off = true; break; } if (E[p].niv === 0) break; } } lab.classList.toggle('rpc-off', off); });
        cases.forEach((lab, i) => lab.querySelector('input').addEventListener('change', e => { if (e.target.checked) sousDe(i).forEach(j => { cases[j].querySelector('input').checked = true; }); maj(); }));
        ov.querySelector('[data-rpc="tout"]').onclick = () => { cases.forEach(l => { l.querySelector('input').checked = true; }); maj(); };
        ov.querySelector('[data-rpc="rien"]').onclick = () => { cases.forEach(l => { l.querySelector('input').checked = false; }); maj(); };
        ov.querySelector('[data-rpc="parties"]').onclick = () => { cases.forEach((l, i) => { l.querySelector('input').checked = E[i].niv === 0; }); maj(); };
        maj();
      }
    });
    if (!r || !ov0) { App.render(); return; }
    const vus = new Set(E.map(x => x.cle));
    const garder = masques().filter(k => !vus.has(k));
    ov0.querySelectorAll('[data-rel]').forEach(c => { if (!c.checked) garder.push(c.dataset.rel); });
    const vusAvant = String(S.param('rapport_choix_vus', '') || '').split('|').filter(Boolean);
    await S.setParamCalme('rapport_choix_vus', [...new Set(vusAvant.concat(DEFAUT.filter(k => vus.has(k))))].join('|'), 'Rapport du mois : points déjà choisis une fois');
    await S.setParam('rapport_masques', [...new Set(garder)].join('|'));
    App.render();
  };

  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page !== 'rapport' || P._relTout) return out;
      const a4 = document.querySelector('#main .rap-a4'); if (!a4) return out;
      const M = effectifs(); if (!M.length) return out;
      const E = P.rapPoints(a4);
      E.filter(x => M.includes(x.cle)).forEach(x => { if (x.el.isConnected) x.el.remove(); });
      // une partie vidée de tous ses points disparaît aussi
      a4.querySelectorAll('.rap-sec, .rap-cols, .rap-plus, .rap-ess, .rap-kpis, .rap-charts').forEach(s => {
        const reste = s.matches('.rap-ess') ? s.querySelectorAll('li').length : s.matches('.rap-kpis') ? s.querySelectorAll('.rk').length : s.matches('.rap-charts') ? s.querySelectorAll('.rap-ch').length : s.querySelectorAll(':scope > .rap-blk').length;
        if (!reste) s.remove();
      });
      a4.querySelectorAll('.rap-pts').forEach(p => { if (!p.querySelector('li')) p.remove(); });
      const b = document.querySelector('#main [data-relbtn]'); if (b) { b.innerHTML = UI.lu('list-checks') + ' Points affichés'; b.title = 'Choisir chaque partie et chaque point du rapport'; }
    } catch (e) { console.warn('rapport points', e); }
    return out;
  };
})(window);
