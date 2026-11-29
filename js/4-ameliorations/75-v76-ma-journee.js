// Lot du 13/11 (choix de l’utilisateur : amélioration 2). « Ma journée » en haut de l’Accueil : une seule liste à cocher avec
// ce qui est en retard, ce qui est à faire aujourd’hui (factures, priorités, actions de projet, agenda, rappels…)
// et les tâches du jour 1-3-5. Tout vient des urgences déjà calculées (App.C.events) : rien n’est compté deux fois.
// Réglages : ma_journee (oui / non), ma_journee_lignes (lignes montrées par groupe), ma_journee_135 (oui / non).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc, lu = n => (UI.lu ? UI.lu(n) : '');
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Alertes et urgences' }); };
  par('ma_journee', 'Accueil : liste « Ma journée » (oui / non)', 'non');
  par('ma_journee_lignes', 'Accueil, « Ma journée » : nombre de lignes montrées par groupe', '8');
  par('accueil_suggestions', 'Accueil : bloc « À faire maintenant » (suggestions) en plus de « Ma journée » (oui / non)', 'non');
  par('ma_journee_135', 'Accueil, « Ma journée » : ajouter les tâches du jour 1-3-5 (oui / non)', 'oui');
  // valeur de départ lue dans L.PARAMS (« Ma journée » : non depuis le 17/11)
  const defDe = cle => { const p = (L.PARAMS || []).find(x => x.cle === cle); return p && p.def ? String(p.def) : 'oui'; };
  const oui = (cle) => { try { const d = defDe(cle); return !/^n/i.test(String(S.param(cle, d) || d)); } catch (e) { return true; } };
  const maxi = () => { const v = U.n0(S.param('ma_journee_lignes', '8')); return v > 0 ? Math.min(40, v) : 8; };
  const ouverts = {}; // groupes dépliés en entier pendant la session

  P.maJournee = function (C) {
    const T = C.today, ev = C.events || [];
    const idx = new Map(ev.map((e, i) => [e, i]));
    const tri = l => l.slice().sort((a, b) => (b.priorite ? 1 : 0) - (a.priorite ? 1 : 0) || a.date - b.date);
    const retard = tri(ev.filter(e => e.date < T));
    const auj = tri(ev.filter(e => e.date === T));
    let plus = [];
    if (oui('ma_journee_135') && P.taches135) {
      try { const t = P.taches135(C); const pris = new Set(retard.concat(auj)); plus = t.grosses.concat(t.moyennes, t.petites).map(x => x.e).filter(e => !pris.has(e)); } catch (e) { /* 1-3-5 indisponible */ }
    }
    const demain = ev.filter(e => e.date === T + 1).length;
    return { retard, auj, plus, demain, idx };
  };
  const ligne = (e, i, T) => {
    const dl = P.doneLabel ? P.doneLabel(e) : null;
    const j = e.date - T;
    const quand = j < 0 ? `${-j} j de retard` : (j === 0 ? '' : (j === 1 ? 'demain' : 'le ' + U.fmtDate(U.iso(e.date))));
    return `<li class="mj-l ${e.priorite ? 'prio' : ''} ${j < 0 ? 'retard' : ''}" data-mj="${i}">
      ${dl ? `<button type="button" class="mj-ok" data-mjdone="${i}" title="${esc(dl.replace(/^✓\s*/, ''))}" aria-label="${esc(dl.replace(/^✓\s*/, ''))}">${lu('check')}</button>` : `<span class="mj-ok vide" title="Se règle dans la page">${lu('arrow-right')}</span>`}
      <span class="mj-q">${esc(e.quoi || '')}</span>
      ${e.montant ? `<span class="mj-m">${U.fmtNum(Math.abs(U.n0(e.montant)))} FCFA</span>` : ''}
      <span class="mj-s">${esc(e.sujet || '')}</span>
      ${quand ? `<span class="mj-d">${esc(quand)}</span>` : ''}
    </li>`;
  };
  const groupe = (cle, titre, ton, l, d, T) => {
    if (!l.length) return '';
    const n = ouverts[cle] ? l.length : maxi();
    return `<div class="mj-g mj-${ton}"><h3><i></i>${esc(titre)} <small>${l.length}</small></h3><ul>${l.slice(0, n).map(e => ligne(e, d.idx.get(e), T)).join('')}</ul>
      ${l.length > n ? `<button type="button" class="mj-plus" data-mjplus="${cle}">Voir les ${l.length - n} autres</button>` : ''}</div>`;
  };
  const html = C => {
    const d = P.maJournee(C), T = C.today;
    const total = d.retard.length + d.auj.length;
    const corps = groupe('retard', 'En retard', 'rouge', d.retard, d, T) + groupe('auj', 'Aujourd’hui', 'noir', d.auj, d, T) + groupe('plus', 'À avancer aujourd’hui (tâches 1-3-5)', 'gris', d.plus, d, T);
    return `<div class="mj-h"><div><h2>${lu('list-checks')} Ma journée</h2><span>${total ? `<b>${total}</b> chose${total > 1 ? 's' : ''} à faire${d.retard.length ? `, dont <b class="r">${d.retard.length}</b> en retard` : ''}` : 'Rien d’urgent aujourd’hui'}${d.demain ? ` · ${d.demain} pour demain` : ''}</span></div>
      <button type="button" class="btn mini" data-go="urgences">Toutes les urgences ${lu('chevron-right')}</button></div>
      ${corps || `<p class="mj-vide">${lu('circle-check')} Tout est fait pour aujourd’hui.</p>`}`;
  };
  const brancher = (box) => {
    box.querySelectorAll('[data-go]').forEach(x => x.onclick = () => App.go(x.dataset.go));
    box.querySelectorAll('[data-mjplus]').forEach(b => b.onclick = () => { ouverts[b.dataset.mjplus] = true; App.render(); });
    box.querySelectorAll('[data-mj]').forEach(li => li.onclick = () => { const e = App.C.events[Number(li.dataset.mj)]; if (e) App.go(e.page, e.table && e.rowId ? { table: e.table, id: e.rowId } : null); });
    box.querySelectorAll('[data-mjdone]').forEach(b => b.onclick = x => {
      x.stopPropagation();
      const e = App.C.events[Number(b.dataset.mjdone)]; if (!e) return;
      if (e.ord === 213) { P.doneRun(e); return; } // même règle que le bouton « Fait » des urgences
      const li = b.closest('li'); li.classList.add('fait');
      const nom = e.quoi.length > 50 ? e.quoi.slice(0, 48) + '…' : e.quoi;
      setTimeout(() => UI.act(nom, () => P.doneRun(e), 'Fait : ' + nom).catch(err => { console.error(err); li.classList.remove('fait'); }), 220);
    });
  };
  const r0 = App.render;
  App.render = function () {
    const r = r0.apply(this, arguments);
    try {
      if (App.page === 'accueil' && oui('ma_journee') && App.C && !document.querySelector('#main .mj')) {
        const page = document.querySelector('#main .page-accueil');
        const avant = page && (page.querySelector(':scope > .section.as-home') || page.querySelector(':scope > .section.kpis'));
        // Simplification (13/11) : « À faire maintenant » répète « Ma journée » ; il est masqué sauf réglage contraire
        const sug = page && page.querySelector(':scope > .section.as-home'); if (sug && /^n/i.test(String(S.param('accueil_suggestions', 'non') || 'non'))) sug.style.display = 'none';
        if (avant) { const box = document.createElement('div'); box.className = 'section mj'; box.innerHTML = html(App.C); avant.before(box); brancher(box); }
      }
    } catch (e) { console.warn('ma journée', e); }
    return r;
  };
})(window);
