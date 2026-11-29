// Lot du 13/11 09h30 () : Urgences, Priorité absolue et Tâches récurrentes réorganisées.
//  1. Couleurs des lignes en dégradé, de la plus pressée à la moins pressée (attribut data-niv 1 à 4 sur la ligne) :
//     1 = en retard, 2 = aujourd’hui / à faire, 3 = bientôt, 4 = plus tard. Plus de lignes blanches intercalées.
//  2. Urgences : nouvel onglet « Liste » (par défaut) : une seule liste à cocher, rangée En retard / Aujourd’hui /
//     Cette semaine / Plus tard, avec recherche et filtre par sujet. La matrice, le Kanban et le 1-3-5 restent en onglets.
//  3. Priorité absolue : mes priorités d’abord, puis les priorités automatiques en liste à cocher par groupe.
//  4. Tâches récurrentes : compteurs cliquables (à faire, bientôt, faites) au-dessus du tableau.
// Réglages (groupe « Alertes et urgences ») : urgences_vue, urgences_revue_repliee, lignes_degrade, priorite_auto_liste, taches_compteurs.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc, lu = n => (UI.lu ? UI.lu(n) : '');
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Alertes et urgences' }); };
  par('urgences_vue', 'Urgences : onglet ouvert en premier (liste, matrice, kanban, jour)', 'liste');
  par('urgences_revue_repliee', 'Urgences : bloc « Revue de la semaine » replié (oui / non)', 'oui');
  par('lignes_degrade', 'Urgences, priorités, tâches : couleur des lignes en dégradé selon l’urgence (oui / non)', 'oui');
  par('priorite_auto_liste', 'Priorité absolue : priorités automatiques en liste à cocher, sous mes priorités (oui / non)', 'oui');
  par('taches_compteurs', 'Tâches récurrentes : compteurs cliquables au-dessus du tableau (oui / non)', 'oui');
  const p = (cle, def) => { try { const v = S.param(cle, def); return v === null || v === undefined || v === '' ? def : String(v); } catch (e) { return def; } };
  const oui = (cle, def) => !/^n/i.test(p(cle, def || 'oui'));

  // ---------- Liste d’échéances à cocher (même présentation que « Ma journée ») ----------
  const ligne = (e, i, T) => {
    const dl = P.doneLabel ? P.doneLabel(e) : null, j = e.date - T;
    const quand = j < 0 ? `${-j} j de retard` : j === 0 ? 'aujourd’hui' : j === 1 ? 'demain' : 'dans ' + j + ' j';
    const niv = j < 0 ? 1 : j === 0 ? 2 : j <= 7 ? 3 : 4;
    return `<li class="mj-l ${e.priorite ? 'prio' : ''} ${j < 0 ? 'retard' : ''}" data-ue="${i}" data-niv="${niv}" data-txt="${esc(U.norm((e.quoi || '') + ' ' + (e.sujet || '')))}">
      ${dl ? `<button type="button" class="mj-ok" data-uedone="${i}" title="${esc(dl.replace(/^✓\s*/, ''))}" aria-label="${esc(dl.replace(/^✓\s*/, ''))}">${lu('check')}</button>` : `<span class="mj-ok vide" title="Se règle dans sa page : clique sur la ligne">${lu('arrow-right')}</span>`}
      <span class="mj-q">${esc(P.sansJeudi ? P.sansJeudi(e.quoi || '') : (e.quoi || ''))}</span>
      ${e.montant ? `<span class="mj-m">${U.fmtNum(Math.abs(U.n0(e.montant)))} FCFA</span>` : ''}
      <span class="mj-s">${esc(e.sujet || '')}</span>
      <span class="mj-d">${esc(U.fmtDate(U.iso(e.date)))} · ${esc(quand)}</span>
    </li>`;
  };
  const groupeHtml = (titre, ton, l, C) => l.length ? `<div class="mj-g mj-${ton}"><h3><i></i>${esc(titre)} <small>${l.length}</small></h3><ul>${l.map(e => ligne(e, C.events.indexOf(e), C.today)).join('')}</ul></div>` : '';
  const brancher = box => {
    box.querySelectorAll('[data-ue]').forEach(li => li.onclick = () => { const e = App.C.events[Number(li.dataset.ue)]; if (e) App.go(e.page, e.table && e.rowId ? { table: e.table, id: e.rowId } : null); });
    box.querySelectorAll('[data-uedone]').forEach(b => b.onclick = x => {
      x.stopPropagation();
      const e = App.C.events[Number(b.dataset.uedone)]; if (!e) return;
      if (e.ord === 213) { P.doneRun(e); return; }
      const li = b.closest('li'); li.classList.add('fait');
      const nom = e.quoi.length > 50 ? e.quoi.slice(0, 48) + '…' : e.quoi;
      setTimeout(() => UI.act(nom, () => P.doneRun(e), 'Fait : ' + nom).catch(err => { console.error(err); li.classList.remove('fait'); }), 220);
    });
  };

  // ---------- 1. Dégradé des lignes ----------
  const nivTexte = t => (/RETARD|EXPIR|BLOQU|DÉPASS/i.test(t) ? 1 : /^(à faire|urgent|aujourd)/i.test(t.trim()) ? 2 : /bient[oô]t|à renouveler|à préparer/i.test(t) ? 3 : 0);
  const degrade = () => {
    const on = oui('lignes_degrade'); document.documentElement.classList.toggle('niv-on', on);
    if (!on || !['priorite', 'taches', 'urgences', 'accueil'].includes(App.page)) return;
    document.querySelectorAll('#main table.grid tbody tr, #main table.evlist tbody tr').forEach(tr => {
      let n = 0;
      if (tr.classList.contains('pa-retard')) n = 1; else if (tr.classList.contains('pa-auj')) n = 2; else if (tr.classList.contains('pa-bientot')) n = 3;
      else { const c = tr.querySelector('.chip'); if (c) n = nivTexte(c.textContent || ''); }
      if (!n && App.page !== 'taches') { const d = [...tr.cells].map(x => x.textContent.trim()).find(t => /^(\d+ j de retard|aujourd’hui|demain|dans \d+ j)$/i.test(t)); if (d) n = /retard/i.test(d) ? 1 : /aujourd/i.test(d) ? 2 : /demain/i.test(d) || parseInt(d.replace(/\D/g, ''), 10) <= 7 ? 3 : 4; }
      if (n) tr.dataset.niv = n; else tr.removeAttribute('data-niv');
    });
  };

  // ---------- 2. Urgences : onglet « Liste » ----------
  const VUES = ['liste', 'matrice', 'kanban', 'jour'];
  const vueDef = () => { const v = p('urgences_vue', 'liste').toLowerCase().trim(); return VUES.includes(v) ? v : 'liste'; };
  let init = false; const etat = { q: '', sujet: '' };
  const go0 = App.go;
  App.go = function (page) { const autre = page && page !== 'urgences' && page !== App.page; const r = go0.apply(this, arguments); if (autre) P.urgVue = vueDef(); return r; };
  const urgences = () => {
    const el = document.querySelector('#main .page'); if (!el) return;
    const bar = el.querySelector('.urg-vues'); if (!bar || bar.querySelector('[data-uv="liste"]')) return;
    if (!init) { init = true; if (P.urgVue === 'matrice' && vueDef() !== 'matrice') { P.urgVue = vueDef(); if (P.urgVue !== 'liste') { App.render(); return; } } }
    const b = document.createElement('button'); b.className = 'tab ' + (P.urgVue === 'liste' ? 'on' : ''); b.dataset.uv = 'liste'; b.innerHTML = lu('list') + ' Liste';
    b.onclick = () => { P.urgVue = 'liste'; App.render(); };
    bar.prepend(b);
    // « Revue de la semaine » repliée sous les vues
    const rv = el.querySelector('.card.revue');
    if (rv && oui('urgences_revue_repliee') && !rv.closest('details')) { const d = document.createElement('details'); d.className = 'ul-det'; d.innerHTML = `<summary>${lu('chevron-right')}<b>Revue de la semaine</b><span>${esc([...rv.querySelectorAll('.rv-k span')].map(x => x.textContent.trim()).join(' · '))}</span></summary>`; rv.before(d); d.appendChild(rv); el.appendChild(d); }
    if (P.urgVue !== 'liste') return;
    bar.querySelectorAll('.tab').forEach(t => { if (t.dataset.uv && t.dataset.uv !== 'liste') t.classList.remove('on'); });
    // la vue Liste remplace la matrice et les tableaux détaillés
    [...el.children].forEach(c => { if (c.matches('.section.eis') || (c.matches('.card') && c.querySelector('table.evlist'))) c.style.display = 'none'; });
    const C = App.C, T = C.today, ev = C.events || [];
    const tri = l => l.slice().sort((a, b) => a.date - b.date || (b.priorite ? 1 : 0) - (a.priorite ? 1 : 0));
    const sujets = [...new Set(ev.map(e => e.sujet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const box = document.createElement('div'); box.className = 'section mj ul';
    const dessiner = () => {
      const q = U.norm(etat.q || ''), l = ev.filter(e => (!etat.sujet || e.sujet === etat.sujet) && (!q || U.norm((e.quoi || '') + ' ' + (e.sujet || '')).includes(q)));
      const g = groupeHtml('En retard', 'rouge', tri(l.filter(e => e.date < T)), C) + groupeHtml('Aujourd’hui', 'noir', tri(l.filter(e => e.date === T)), C)
        + groupeHtml('Dans les 7 jours', 'ambre', tri(l.filter(e => e.date > T && e.date <= T + 7)), C) + groupeHtml('Plus tard', 'gris', tri(l.filter(e => e.date > T + 7)), C);
      box.querySelector('.ul-corps').innerHTML = g || `<p class="mj-vide">${lu('circle-check')} ${ev.length ? 'Aucune ligne ne correspond à ce filtre.' : 'Aucune échéance dans les 30 jours.'}</p>`;
      brancher(box);
    };
    box.innerHTML = `<div class="ul-outils"><label class="ul-q">${lu('search')}<input type="search" placeholder="Filtrer les échéances…" value="${esc(etat.q)}" aria-label="Filtrer les échéances"></label>
      <div class="ul-chips"><button type="button" class="${etat.sujet ? '' : 'on'}" data-us="">Tout <small>${ev.length}</small></button>${sujets.map(s => `<button type="button" class="${etat.sujet === s ? 'on' : ''}" data-us="${esc(s)}">${esc(s)} <small>${ev.filter(e => e.sujet === s).length}</small></button>`).join('')}</div></div><div class="ul-corps"></div>`;
    bar.after(box);
    dessiner();
    const inp = box.querySelector('.ul-q input'); inp.oninput = () => { etat.q = inp.value; dessiner(); };
    box.querySelectorAll('[data-us]').forEach(x => x.onclick = () => { etat.sujet = x.dataset.us; box.querySelectorAll('[data-us]').forEach(y => y.classList.toggle('on', y === x)); dessiner(); });
  };

  // ---------- 3. Priorité absolue ----------
  const priorite = () => {
    const el = document.querySelector('#main .page'); if (!el || el.dataset.pa2) return;
    const auto = el.querySelector('.card.prio-auto'), grille = [...el.children].find(c => c.matches('.section') && c.querySelector('.grid-wrap'));
    if (!auto || !grille || !oui('priorite_auto_liste')) return;
    el.dataset.pa2 = '1';
    auto.before(grille); // mes priorités d’abord
    const C = App.C, T = C.today;
    const idx = [...auto.querySelectorAll('table.evlist tbody tr')].length;
    const ev = (C.events || []).filter(e => e.priorite && e.page !== 'priorite');
    const tri = l => l.slice().sort((a, b) => a.date - b.date);
    const t = auto.querySelector('table.evlist'); if (t) t.style.display = 'none';
    const h = auto.querySelector('h2'); if (h) h.textContent = 'Priorités automatiques (' + ev.length + ')';
    const box = document.createElement('div'); box.className = 'mj ul pa-liste';
    box.innerHTML = (groupeHtml('En retard', 'rouge', tri(ev.filter(e => e.date < T)), C) + groupeHtml('Aujourd’hui', 'noir', tri(ev.filter(e => e.date === T)), C) + groupeHtml('Dans les prochains jours', 'ambre', tri(ev.filter(e => e.date > T)), C)) || `<p class="mj-vide">${lu('circle-check')} Aucune priorité automatique.</p>`;
    (auto.querySelector('.card-b') || auto).appendChild(box); brancher(box); void idx;
  };

  // ---------- 4. Tâches récurrentes ----------
  const taches = () => {
    const el = document.querySelector('#main .page'); if (!el || el.querySelector('.tr-k') || !oui('taches_compteurs')) return;
    const gw = el.querySelector('.grid-wrap'); if (!gw) return;
    const sel = [...gw.querySelectorAll('.grid-tools select')].find(s => [...s.options].some(o => /statut/i.test(o.textContent)));
    const lignes = [...gw.querySelectorAll('table.grid tbody tr')];
    const st = tr => ((tr.querySelector('.chip') || {}).textContent || '').trim();
    const compte = re => lignes.filter(tr => re.test(st(tr))).length;
    const cur = sel ? sel.value : '';
    const cartes = [['', 'Toutes', lignes.length, 'gris'], ['EN RETARD', 'En retard', compte(/retard/i), 'rouge'], ['À FAIRE', 'À faire', compte(/^à faire/i), 'orange'], ['bientôt', 'Bientôt', compte(/bient/i), 'ambre'], ['fait', 'Faites', compte(/^fait/i), 'vert']];
    const box = document.createElement('div'); box.className = 'section tr-k';
    box.innerHTML = cartes.filter(c => c[0] === '' || c[2] || cur === c[0]).map(([v, l, n, ton]) => `<button type="button" class="tr-c ton-${ton} ${sel && cur === v ? 'on' : ''}" data-tv="${esc(v)}"><b>${n}</b><span>${esc(l)}</span></button>`).join('');
    gw.closest('.section').before(box);
    box.querySelectorAll('[data-tv]').forEach(b => b.onclick = () => {
      if (!sel) return;
      const o = [...sel.options].find(x => x.value === b.dataset.tv || x.textContent.trim().toLowerCase() === b.dataset.tv.toLowerCase()) || sel.options[0];
      sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page === 'urgences') urgences();
      else if (App.page === 'priorite') priorite();
      else if (App.page === 'taches') taches();
      degrade();
    } catch (e) { console.warn('urgences, priorités, tâches', e); }
    return out;
  };
})(window);
