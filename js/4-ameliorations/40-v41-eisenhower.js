// Version 1 (suite) : Urgences rangées en matrice d’Eisenhower (urgent / important).
// 4 cases avec icône : Faire maintenant, Planifier, Déléguer, Reporter ou abandonner.
// Un clic sur une case n’affiche que ses tâches. Chaque tâche peut changer de case à la main.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const Q = {
    q1: { t: 'Faire maintenant', s: 'Urgent et important', ic: 'flame', aide: 'À traiter aujourd’hui, en premier.' },
    q2: { t: 'Planifier', s: 'Important, pas urgent', ic: 'calendar-clock', aide: 'Fixer une date dans l’agenda avant que ça devienne urgent.' },
    q3: { t: 'Déléguer', s: 'Urgent, moins important', ic: 'users', aide: 'Confier à un collègue ou au prestataire, puis vérifier.' },
    q4: { t: 'Reporter ou abandonner', s: 'Ni urgent ni important', ic: 'eye-off', aide: 'À revoir plus tard, ou à retirer.' }
  };
  const IMPORTANTS0 = ['Priorité absolue', 'Docs Important', 'Factures', 'Versements PDG', 'Frais du PDG', 'Compte PDG', 'Contrats', 'Parc automobile', 'Projets et BC', 'Tâches et projets', 'Documents du PDG', 'Agenda du PDG', 'Agenda PDG', 'Dossiers', 'Courrier', 'Personnel', 'Sauvegarde'];
  const lireJson = (cle, def) => { try { const v = S.param(cle, ''); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  P.eisImportants = () => lireJson('eis_sujets', IMPORTANTS0);
  P.eisSeuil = () => U.n0(S.param('eis_seuil', '100000')) || 0;
  const cleEv = e => [e.table || '', e.rowId || '', e.quoi || ''].join('|');
  P.eisChoix = () => lireJson('eis_choix', {});

  // Règles : urgent = priorité absolue ou échéance dans les jours d’urgence (réglage « jours urgents ») ;
  // important = priorité donnée à la main, sujet important, document expiré ou montant au-dessus du seuil.
  P.eisUrgent = (e, C) => !!e.priorite || (e.jours !== null && e.jours !== undefined && e.jours <= C.P.jUrg);
  P.eisImportant = e => {
    if (e.priorite && !e.prioAuto) return true;
    if (P.eisImportants().some(x => U.norm(x) === U.norm(e.sujet || ''))) return true;
    if (/expir/i.test(e.statut || '')) return true;
    const s = P.eisSeuil(); if (s && Math.abs(U.n0(e.montant)) >= s) return true;
    return false;
  };
  P.eisCase = (e, C) => {
    const m = P.eisChoix()[cleEv(e)]; if (Q[m]) return m;
    const u = P.eisUrgent(e, C), i = P.eisImportant(e);
    return u && i ? 'q1' : i ? 'q2' : u ? 'q3' : 'q4';
  };
  P.eisQ = null;
  // Filtre posé par les cartes chiffrées du haut (En retard, Aujourd’hui…)
  P.urgF = null;
  const GRP = { retard: 'En retard', aujourdhui: 'Aujourd’hui', semaine: 'Dans les prochains jours', plustard: 'Plus tard' };
  const groupeOk = (e, C) => { const j = e.jours; if (P.urgF === 'retard') return j < 0; if (P.urgF === 'aujourdhui') return j === 0; if (P.urgF === 'semaine') return j > 0 && j <= C.P.jUrg; if (P.urgF === 'plustard') return j > C.P.jUrg; return true; };

  const changerCase = async (e, q) => {
    const m = P.eisChoix(); const k = cleEv(e);
    if (q && Q[q]) m[k] = q; else delete m[k];
    // On ne garde que les choix des tâches encore présentes
    const vivantes = new Set(App.C.events.map(cleEv));
    for (const x of Object.keys(m)) if (!vivantes.has(x)) delete m[x];
    await S.setParamCalme('eis_choix', JSON.stringify(m), 'Matrice d’Eisenhower : tâches placées à la main');
    UI.toast(q ? 'Tâche placée dans « ' + Q[q].t + ' »' + (q === 'q4' ? ' : elle sort des priorités' : '') : 'Tâche remise à sa case automatique', 'ok');
    App.render();
  };

  P.eisReglages = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Réglages de la matrice'))) return;
    const sujets = [...new Set(IMPORTANTS0.concat(App.C.events.map(e => e.sujet)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const imp = P.eisImportants().map(U.norm);
    const html = `<p class="help">Coche les sujets <b>importants</b>. Une tâche est <b>urgente</b> quand elle est en priorité absolue ou que son échéance tombe dans les ${App.C.P.jUrg} jours (réglage « jours urgents » des Paramètres).</p>
      <div class="eis-sujets">${sujets.map(s => `<label><input type="checkbox" value="${esc(s)}" ${imp.includes(U.norm(s)) ? 'checked' : ''}> ${esc(s)}</label>`).join('')}</div>
      <label class="eis-seuil">Montant à partir duquel une tâche est importante (FCFA, 0 = sans seuil) <input type="number" name="seuil" min="0" step="1000" value="${P.eisSeuil()}"></label>`;
    let lu = null;
    const v = await UI.modal('Réglages de la matrice d’Eisenhower', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], {
      onOpen: ov => { lu = () => ({ sujets: [...ov.querySelectorAll('.eis-sujets input:checked')].map(x => x.value), seuil: ov.querySelector('[name="seuil"]').value }); ov.querySelectorAll('input').forEach(x => x.addEventListener('change', () => { ov._eis = lu(); })); ov._eis = lu(); G.__eisOv = ov; }
    });
    if (!v) return;
    const r = (G.__eisOv && G.__eisOv._eis) || (lu && lu()); if (!r) return;
    await S.setParamCalme('eis_sujets', JSON.stringify(r.sujets), 'Matrice d’Eisenhower : sujets importants');
    await S.setParamCalme('eis_seuil', String(U.n0(r.seuil)), 'Matrice d’Eisenhower : montant important');
    UI.toast('Réglages de la matrice enregistrés', 'ok'); App.render();
  };

  const u0 = P.urgences;
  P.urgences = function (el, C) {
    const out = u0.apply(this, arguments);
    const cases = C.events.map(e => P.eisCase(e, C));
    const par = { q1: [], q2: [], q3: [], q4: [] };
    cases.forEach((q, i) => par[q].push(i));
    const ord = (a, b) => (C.events[a].jours ?? 999) - (C.events[b].jours ?? 999);
    Object.values(par).forEach(l => l.sort(ord));
    // La matrice
    const sec = document.createElement('div'); sec.className = 'section eis';
    const delai = e => { const j = e.jours; if (j === null || j === undefined) return ['', '']; return j < 0 ? ['Retard ' + (-j) + ' j', 'r'] : j === 0 ? ['Aujourd’hui', 'o'] : j === 1 ? ['Demain', 'o'] : ['Dans ' + j + ' j', 'g']; };
    const boite = q => {
      const d = Q[q], l = par[q];
      const taches = l.slice(0, 5).map(i => { const e = C.events[i]; const [t, c] = delai(e); return `<li class="eis-t" data-eis-ev="${i}" title="Ouvrir cette tâche"><span class="eis-tq">${esc(e.quoi)}</span><span class="eis-tm"><span class="eis-ts">${esc(e.sujet || '')}</span>${t ? `<span class="eis-td d-${c}">${esc(t)}</span>` : ''}</span></li>`; }).join('');
      return `<div class="eis-q eis-${q} ${P.eisQ === q ? 'on' : ''} ${l.length ? '' : 'vide'}" data-eis="${q}" tabindex="0" role="button" title="Voir les tâches : ${esc(d.t)}">
        <div class="eis-h"><span class="eis-ic">${UI.lu(d.ic)}</span><div class="eis-ht"><b>${esc(d.t)}</b><small>${esc(d.s)}</small></div><span class="eis-n">${l.length}</span></div>
        ${l.length ? `<ul class="eis-ul">${taches}</ul>` : `<div class="eis-rien">${UI.lu('circle-check-big')}<span>Rien dans cette case</span></div>`}
        <div class="eis-f"><span class="eis-aide">${esc(d.aide)}</span>${l.length ? `<span class="eis-voir">Voir ${l.length > 1 ? 'les ' + l.length + ' tâches' : 'la tâche'} ${UI.lu('arrow-right')}</span>` : ''}</div></div>`;
    };
    const resume = `${par.q1.length} à faire maintenant · ${par.q2.length} à planifier · ${par.q3.length} à déléguer · ${par.q4.length} à reporter`;
    sec.innerHTML = `<div class="eis-top"><div class="eis-tt"><h2>${UI.lu('list-checks', 'h2-ic')} Matrice d’Eisenhower</h2><span class="eis-res">${esc(resume)}</span></div><button class="btn eis-reg">${UI.lu('settings')} Réglages</button></div>
      <div class="eis-grille"><div class="eis-coin"></div><div class="eis-ax eis-ax-u">${UI.lu('siren')} Urgent</div><div class="eis-ax eis-ax-n">${UI.lu('hourglass')} Pas urgent</div>
      <div class="eis-ay eis-ay-i"><span>${UI.lu('star')} Important</span></div>${boite('q1')}${boite('q2')}
      <div class="eis-ay eis-ay-m"><span>Moins important</span></div>${boite('q3')}${boite('q4')}</div>
      <p class="eis-astuce">Clique sur une case pour ne voir que ses tâches, ou sur une tâche pour l’ouvrir.</p>`;
    const kp = el.querySelector('.section.kpis'); if (kp) kp.after(sec); else el.appendChild(sec);
    sec.querySelector('.eis-reg').onclick = () => P.eisReglages();
    sec.querySelectorAll('[data-eis-ev]').forEach(li => li.onclick = ev => { ev.stopPropagation(); const x = C.events[Number(li.dataset.eisEv)]; App.go(x.page, x.table && x.rowId ? { table: x.table, id: x.rowId } : null); });
    sec.querySelectorAll('[data-eis]').forEach(b => {
      const go = () => { P.eisQ = P.eisQ === b.dataset.eis ? null : b.dataset.eis; App.render(); setTimeout(() => { const t = document.querySelector('.eis-filtre'); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); };
      b.onclick = go; b.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
    });

    // Colonne « Case » dans les listes, et filtre de la case choisie
    el.querySelectorAll('table.evlist').forEach(t => {
      const hr = t.querySelector('thead tr'); if (hr && !hr.querySelector('.eis-th')) hr.insertAdjacentHTML('beforeend', '<th class="eis-th">Case</th>');
      t.querySelectorAll('tr.ev[data-ev]').forEach(tr => {
        const i = Number(tr.dataset.ev), q = cases[i], e = C.events[i];
        const manuel = Q[P.eisChoix()[cleEv(e)]];
        const td = document.createElement('td'); td.className = 'eis-td';
        td.innerHTML = `<select class="eis-sel eis-${q}" title="Case de la matrice${manuel ? ' (choisie à la main)' : ' (automatique)'}">${['', 'q1', 'q2', 'q3', 'q4'].map(k => `<option value="${k}" ${(manuel ? k === q : k === '') ? 'selected' : ''}>${k ? Q[k].t : 'Auto : ' + Q[q].t}</option>`).join('')}</select>`;
        const sl = td.querySelector('select');
        sl.onclick = ev => ev.stopPropagation();
        sl.onchange = ev => { ev.stopPropagation(); changerCase(e, sl.value); };
        tr.appendChild(td);
        if (P.eisQ && q !== P.eisQ) tr.style.display = 'none';
        if (P.urgF && !groupeOk(e, C)) tr.style.display = 'none';
      });
    });
    if (P.urgF) {
      const nb = C.events.filter(e => groupeOk(e, C)).length;
      const b = document.createElement('div'); b.className = 'pi-filtre eis-filtre urg-filtre';
      b.innerHTML = `<span>${UI.lu('filter')} Échéances affichées : <b>${esc(GRP[P.urgF])}</b>, ${nb} ligne(s).</span><button class="btn">${UI.lu('x')} Tout afficher</button>`;
      b.querySelector('button').onclick = () => { P.urgF = null; App.render(); };
      sec.after(b);
    }
    if (P.eisQ || P.urgF) {
      el.querySelectorAll('.card').forEach(c => { if (c.closest('.eis')) return; const t = c.querySelector('table.evlist'); if (!t) return; const n = [...t.querySelectorAll('tr.ev')].filter(x => x.style.display !== 'none').length; if (!n) c.style.display = 'none'; else { const h = c.querySelector('h2'); if (h) h.lastChild && (h.lastChild.nodeType === 3) && (h.lastChild.textContent = h.lastChild.textContent.replace(/\(\d+\)\s*$/, '(' + n + ')')); } });
      if (P.eisQ) {
      const d = Q[P.eisQ];
      const b = document.createElement('div'); b.className = 'pi-filtre eis-filtre';
      b.innerHTML = `<span>${UI.lu(d.ic)} Tâches affichées : <b>${esc(d.t)}</b> (${esc(d.s)}), ${par[P.eisQ].length} tâche(s). Clique sur une ligne pour l’ouvrir.</span><button class="btn">${UI.lu('x')} Tout afficher</button>`;
      b.querySelector('button').onclick = () => { P.eisQ = null; App.render(); };
      sec.after(b);
      if (!par[P.eisQ].length) b.insertAdjacentHTML('afterend', '<div class="card"><p class="help">Aucune tâche dans cette case.</p></div>');
      }
    }
    return out;
  };
  // On quitte la page : le filtre de la matrice est retiré
  const go0 = App.go;
  App.go = function (page) { if (page && page !== 'urgences' && page !== App.page) { P.eisQ = null; P.urgF = null; } return go0.apply(this, arguments); };
})(window);
