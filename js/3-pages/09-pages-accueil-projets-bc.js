// Pages : accueil, urgences, priorité, projets, bons de commande, historique.
(function (G) {
  const P = G.Pages = G.Pages || {};
  const CFG = G.GridCfg = G.GridCfg || {};
  const esc = U.esc;

  P.head = function (el, title, sub, buttons) {
    const h = document.createElement('div');
    h.className = 'page-head';
    const bIc = l => /^export/i.test(l) ? 'file-spreadsheet' : (/imprim|🖨/i.test(l) ? 'printer' : (/archiv/i.test(l) ? 'bookmark' : (/période/i.test(l) ? 'calendar-days' : (/saisie|noter|＋/i.test(l) ? 'plus' : null))));
    const clean = l => l.replace(/^[🖨📅＋±]\s*/u, '');
    h.innerHTML = `<div><h1><span class="h-ic">${App.pageIcon(App.page)}</span>${esc(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div><div class="head-btns">${(buttons || []).map((b, i) => `<button class="btn ${b.primary ? 'primary' : ''}" data-hb="${i}">${bIc(b.label) ? UI.lu(bIc(b.label)) + ' ' : ''}${esc(clean(b.label))}</button>`).join('')}</div>`;
    el.appendChild(h);
    (buttons || []).forEach((b, i) => h.querySelector(`[data-hb="${i}"]`).onclick = b.run);
    return h;
  };
  P.section = function (el, cls) { const d = document.createElement('div'); d.className = 'section ' + (cls || ''); el.appendChild(d); return d; };
  P.card = function (el, title, cls) {
    const d = document.createElement('div');
    d.className = 'card ' + (cls || '');
    d.innerHTML = title ? `<h2>${esc(title)}</h2><div class="card-b"></div>` : `<div class="card-b"></div>`;
    el.appendChild(d);
    return d.querySelector('.card-b');
  };
  P.bindGo = function (root) {
    root.querySelectorAll('[data-go]').forEach(x => x.onclick = () => App.go(x.dataset.go));
    root.querySelectorAll('[data-done]').forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      const e = App.C.events[Number(b.dataset.done)];
      if (e.ord === 213) { P.doneRun(e); return; }
      const tr = b.closest('tr');
      tr.classList.add('gone');
      setTimeout(() => UI.act(e.quoi.length > 50 ? e.quoi.slice(0, 48) + '…' : e.quoi, () => P.doneRun(e), 'Fait : ' + (e.quoi.length > 50 ? e.quoi.slice(0, 48) + '…' : e.quoi)).catch(err => { console.error(err); tr.classList.remove('gone'); }), 180);
    });
    root.querySelectorAll('[data-ev]').forEach(x => x.onclick = () => {
      const e = App.C.events[Number(x.dataset.ev)];
      App.go(e.page, e.table && e.rowId ? { table: e.table, id: e.rowId } : null);
    });
  };
  const today = () => App.C.today;
  const pct = v => v === null || v === undefined ? '' : Math.round(v * 100) + ' %';

  // Ligne d'urgence
  // « Fait » depuis une liste d'urgences : la ligne disparaît et la liste remonte.
  P.doneLabel = function (e) {
    if (!e.rowId && e.ord !== 100) return null;
    switch (e.ord) {
      case 6: return '✓ Payé';
      case 32: case 69: case 100: case 180: return '✓ Fait';
      case 213: return '＋ Noter';
      default: return null;
    }
  };
  P.doneRun = async function (e) {
    const td = U.iso(U.todayReal());
    switch (e.ord) {
      case 6: {
        const d = U.ymd(e.date);
        const cur = S.all('factures_paiements').find(p => p.facture_id === e.rowId && p.annee === d.y && p.mois === d.m);
        if (cur) await S.update('factures_paiements', cur.id, { valeur: td });
        else await S.insert('factures_paiements', { facture_id: e.rowId, annee: d.y, mois: d.m, valeur: td });
        return;
      }
      case 32: await S.update('dossiers', e.rowId, { fait: 'oui' }); return;
      case 69: await S.update('taches', e.rowId, { fait_le: td }); return;
      case 180: await S.update('priorites', e.rowId, { fait_le: td }); return;
      case 100: {
        const A = App.C.acf;
        const d = U.ymd(A.statut === 'EN RETARD' && A.derniere !== null ? A.derniere : A.prochaine);
        const cur = S.all('acf_demandes').find(a => a.annee === d.y && a.mois === d.m);
        if (cur) await S.update('acf_demandes', cur.id, { valeur: td });
        else await S.insert('acf_demandes', { annee: d.y, mois: d.m, valeur: td });
        return;
      }
      case 213: { const r = S.get('engagements_bancaires', e.rowId); if (r && P.noterVersement) P.noterVersement(r); return; }
    }
  };
  P.eventRow = function (e, i, T, withDone) {
    const tone = e.priorite ? 'red' : UI.tone(e.statut);
    const dl = withDone ? P.doneLabel(e) : null;
    const done = withDone ? `<td class="done-c">${dl ? `<button class="mini" data-done="${i}" title="Marquer comme fait">${dl}</button>` : ''}</td>` : '';
    return `<tr class="ev ${e.priorite ? 'prio' : ''}" data-ev="${i}" tabindex="0"><td class="nowrap">${U.fmtDate(U.iso(e.date))}</td><td class="quoi"><a>${esc(e.quoi)}</a></td><td class="muted">${esc(e.sujet)}</td><td class="nowrap tone-${e.jours < 0 ? 'red' : (e.jours <= App.C.P.jUrg ? 'orange' : '')}">${esc(L.delaiTexte(e, T))}</td><td>${UI.chip(e.statut)}</td>${done}</tr>`;
  };

  // =============== ACCUEIL ===============
  P.accueil = function (el, C) {
    const T = C.today;
    const first = C.events.filter(e => e.urgent).slice(0, 2).map(e => e.quoi.length > 46 ? e.quoi.slice(0, 45) + '…' : e.quoi);
    const banner = document.createElement('div');
    banner.className = 'banner ' + (C.nbUrgences ? 'red' : 'green');
    banner.innerHTML = C.nbUrgences
      ? `<span class="b-ico">⚠</span><span><b>${C.nbUrgences} ${C.nbUrgences > 1 ? 'URGENCES' : 'URGENCE'}</b> : ${esc(first.join('  ·  '))}${C.nbUrgences > 2 ? '  ·  et ' + (C.nbUrgences - 2) + ' autres' : ''}</span><button class="btn light" data-go="urgences">Voir les urgences ›</button>`
      : `<span class="b-ico">✓</span><span>Aucune urgence pour les ${C.P.jUrg} prochains jours.</span>`;
    el.appendChild(banner);

    const V = C.versements;
    const engTxt = V.engagements.map(e => `${esc(e.row.banque)} ${e.statut === 'fait' ? '✓' : '·'} ${esc(e.statut)}`).join('<br>');
    const k = P.section(el, 'kpis');
    const trend = C.perfPrec === undefined ? '' : (C.perfPrec === null ? 'tendance dès le mois prochain' : ((C.perf - C.perfPrec >= 0 ? '▲ +' : '▼ ') + Math.round((C.perf - C.perfPrec) * 100) + ' pts sur un mois'));
    k.innerHTML = [
      UI.kpi({ label: 'Performance générale', value: pct(C.perf), sub: `cible ${pct(C.ciblePerf)} · ${C.perfEtat}<br>${trend}`, tone: C.perf >= C.ciblePerf ? 'green' : 'orange', go: 'indicateurs' }),
      UI.kpi({ label: 'Urgences', value: C.nbUrgences, sub: C.nbUrgences ? `à traiter sous ${C.P.jUrg} jours` : `rien sous ${C.P.jUrg} jours`, tone: C.nbUrgences ? 'red' : 'green', go: 'urgences' }),
      UI.kpi({ label: 'Factures en retard', value: C.factures.filter(o => o.statut === 'EN RETARD').length, sub: 'à payer tout de suite', tone: C.factures.some(o => o.statut === 'EN RETARD') ? 'red' : 'green', go: 'factures' }),
      UI.kpi({ label: 'Solde frais du PDG', value: U.fmtNum(C.pdg.solde), sub: C.pdg.soldeSigne >= 0 ? 'FCFA dus au PDG' : 'FCFA trop versés au PDG', tone: C.pdg.soldeSigne > 0 ? 'orange' : 'green', go: 'pdg' }),
      UI.kpi({ label: 'Versements bancaires/Mobiles', value: U.fmtNum(V.totalMois), sub: 'FCFA ce mois<br>' + engTxt, tone: V.enRetard ? 'red' : (V.aFaire ? 'orange' : 'green'), go: 'versements' }),
      UI.kpi({ label: 'Stock : achats urgents', value: C.stock.urgent, sub: 'rupture, critique ou en panne', tone: C.stock.urgent ? 'red' : 'green', go: 'stock' })
    ].join('');

    const two = P.section(el, 'two');
    const left = P.card(two, C.nbPriorites ? `Priorité absolue (${C.nbPriorites}) en rouge, puis urgences, retards et échéances (${C.P.horizon} jours)` : `Urgences, retards et échéances (${C.P.horizon} jours)`, 'grow2');
    const list = C.events.slice(0, 15);
    left.innerHTML = list.length
      ? `<table class="evlist"><thead><tr><th>Date</th><th>Quoi</th><th>Sujet</th><th>Délai</th><th>Statut</th><th></th></tr></thead><tbody>${list.map((e, i) => P.eventRow(e, i, T, true)).join('')}</tbody></table>${C.events.length > 15 ? `<p class="more"><a data-go="urgences">Voir les ${C.events.length} lignes ›</a></p>` : ''}`
      : `<p class="help">Rien à signaler pour les ${C.P.horizon} prochains jours.</p>`;
    const right = P.card(two, '');
    right.innerHTML = `<div class="dd ${P.indOpen ? 'open' : ''}" data-ddk="indOpen"><button class="dd-btn" data-dd><span>Indicateurs du mois · performance ${pct(C.perf)}</span><span class="arr">▾</span></button>
      <div class="dd-body"><div><table class="mini-t">${C.indicateurs.map(i => `<tr data-go="indicateurs" class="link"><td>${esc(i.nom)}</td><td class="num">${pct(i.reel)}</td><td>${UI.chip(i.etat === 'action urgente' ? 'urgent' : i.etat)}</td></tr>`).join('')}<tr class="tot"><td>Performance générale</td><td class="num">${pct(C.perf)}</td><td>${UI.chip(C.perfEtat)}</td></tr></table></div></div></div>
      <div class="dd mt ${P.urgOpen ? 'open' : ''}" data-ddk="urgOpen"><button class="dd-btn ${C.nbUrgences ? 'red' : ''}" data-dd><span>Urgences par sujet · ${C.parGroupe.reduce((a, x) => a + x[1], 0)}</span><span class="arr">▾</span></button>
      <div class="dd-body"><div><table class="mini-t">${C.parGroupe.map(([s, n]) => `<tr data-go="urgences" class="link"><td>${esc(s)}</td><td class="num"><b class="${n ? 'redtext' : 'greentext'}">${n}</b></td></tr>`).join('')}</table></div></div></div>`;

    const pieces = C.vehicules.filter(o => o.row.nom).flatMap(o => ['assurance', 'visite_technique', 'carte_grise'].map(k => o.st[k]));
    const fact = C.factures.filter(o => o.statut);
    const g = P.section(el, 'tiles');
    const tile = (label, value, sub, go, tone) => `<div class="tile ${tone || ''}" data-go="${go}">${UI.icFor(label) ? `<span class="kpi-ic">${UI.lu(UI.icFor(label))}</span>` : ''}<div class="t-l">${esc(label)}</div><div class="t-v">${value}</div><div class="t-s">${esc(sub)}</div></div>`;
    const projets = C.projets.filter(o => o.row.nom);
    g.innerHTML = `<h2 class="tiles-h">Finances, parc, frais du PDG et stock</h2>` +
      tile('Factures payées ce mois', fact.filter(o => o.statut === 'payé').length + ' / ' + fact.length, 'lignes réglées / total', 'factures') +
      tile('Pièces expirées', pieces.filter(s => s === 'EXPIRÉ').length, 'assurance, VT, carte grise', 'parc', pieces.includes('EXPIRÉ') ? 'red' : '') +
      tile('Pièces à renouveler', pieces.filter(s => s === 'RENOUVELER').length, 'moins d’un mois', 'parc', pieces.includes('RENOUVELER') ? 'orange' : '') +
      tile('Prochaine demande ACF', C.acf.prochaine ? U.fmtDate(U.iso(C.acf.prochaine)) : '—', (C.acf.statut || '') + (C.acf.jours !== undefined ? ' · dans ' + C.acf.jours + ' jours' : ''), 'acf', UI.tone(C.acf.statut)) +
      tile('Lignes non réglées', C.pdg.nonRegles + (C.pdg.omNonRegles > 0 ? ' <small>(dont ' + C.pdg.omNonRegles + ' OM)</small>' : ''), C.pdg.plusAncienne ? 'Compte PDG (Missions) · la plus ancienne du ' + U.fmtDate(U.iso(C.pdg.plusAncienne)) + ', en attente depuis ' + C.pdg.attente + ' j' : 'Frais du PDG · tout est réglé', 'pdg', C.pdg.attente !== null && C.pdg.attente >= 30 ? 'red' : (C.pdg.nonRegles ? 'orange' : 'green')) +
      tile('Stock bas', C.stock.bas, 'sous le seuil, à prévoir', 'stock', C.stock.bas ? 'orange' : '') +
      `<h2 class="tiles-h">Projets et organisation</h2>` +
      tile('Projets bloqués', C.counts.nbBloq, 'point bloquant renseigné', 'projets', C.counts.nbBloq ? 'red' : '') +
      tile('Projets à mettre à jour', C.counts.nbMaj, 'depuis le dernier jeudi', 'projets', C.counts.nbMaj ? 'orange' : '') +
      tile('Avancement moyen', pct(U.avg(projets.map(o => o.global))), 'tous les volets', 'projets') +
      tile('N° de BC à vérifier', C.bcTotals.aVerifier, 'avec le DG · ' + C.counts.nbSansBc + ' projet(s) sans BC', 'bc', C.bcTotals.aVerifier ? 'orange' : '') +
      tile('Reste à facturer', U.fmtNum(C.bcTotals.reste / 1e6, 1), 'millions FCFA, estimé', 'bc') +
      tile('Tâches à faire', C.taches.filter(o => o.statut === 'À FAIRE').length, 'pour leur période', 'taches');

    const ch = P.section(el, 'charts');
    ch.innerHTML = `<div class="card"><h2>Factures : lignes payées chaque mois</h2><div class="chart-box"><canvas id="c3"></canvas></div></div>
      <div class="card"><h2>Papiers des véhicules (assurance, VT, carte grise)</h2><div class="chart-box"><canvas id="c4"></canvas></div></div>
      <div class="card"><h2>Bons de commande par prestation</h2><div class="chart-box"><canvas id="c5"></canvas></div></div>
      <div class="card"><h2>Compte PDG (Missions) : 12 derniers mois (FCFA)</h2><div class="chart-box"><canvas id="c2"></canvas></div></div>`;
    const bs = C.bcSummary;
    UI.chart(ch.querySelector('#c5'), { type: 'bar', data: { labels: ['EIES', 'Permis de bâtir', 'Évaluation site', 'Autorisation implantation'], datasets: [{ label: 'BC reçus', data: bs.map(r => r.recus), backgroundColor: '#2F5597' }, { label: 'Facturées', data: bs.map(r => r.facturees), backgroundColor: '#70AD47' }, { label: 'N° à vérifier', data: bs.map(r => r.aVerifier), backgroundColor: '#ED7D31' }, { label: 'Pas de BC', data: bs.map(r => r.pasDeBc), backgroundColor: '#C00000' }] }, options: { scales: { y: { ticks: { precision: 0 } } } } });
    UI.chart(ch.querySelector('#c2'), { type: 'bar', data: { labels: C.pdg.douze.map(x => U.fmtMonth(x.mois)), datasets: [{ label: 'Missions et dépenses', data: C.pdg.douze.map(x => x.du), backgroundColor: '#ED7D31' }, { label: 'Payé ou avancé', data: C.pdg.douze.map(x => x.paye), backgroundColor: '#2F5597' }] }, options: { scales: { y: { ticks: { callback: v => U.fmtNum(v) } } } } });
    const paid = [], rest = [];
    for (let m = 1; m <= 12; m++) {
      const n = S.all('factures').filter(f => { const p = C.payKey.get(f.id + ':' + C.year + ':' + m); return p && !U.isBlank(p.valeur); }).length;
      paid.push(n); rest.push(m <= C.month ? fact.length - n : 0);
    }
    UI.chart(ch.querySelector('#c3'), { type: 'bar', data: { labels: U.MOIS_COURT, datasets: [{ label: 'Payées', data: paid, backgroundColor: '#70AD47' }, { label: 'Restant à payer', data: rest, backgroundColor: '#C00000' }] }, options: { scales: { x: { stacked: true }, y: { stacked: true } } } });
    const allSt = C.vehicules.filter(o => o.row.nom).flatMap(o => ['assurance', 'visite_technique', 'carte_grise'].map(k => o.st[k]));
    const cats = [['OK', 'À jour', '#70AD47'], ['préparer', 'À préparer', '#FFC000'], ['RENOUVELER', 'À renouveler', '#ED7D31'], ['EXPIRÉ', 'Expirée', '#C00000'], ['à saisir', 'Date manquante', '#A6A6A6']];
    UI.chart(ch.querySelector('#c4'), { type: 'doughnut', data: { labels: cats.map(c => c[1]), datasets: [{ data: cats.map(c => allSt.filter(s => s === c[0]).length), backgroundColor: cats.map(c => c[2]) }] } });
    right.querySelectorAll('.dd').forEach(dd => { const k = dd.dataset.ddk; dd.querySelector('[data-dd]').onclick = () => { P[k] = !P[k]; dd.classList.toggle('open', P[k]); }; });
    P.bindGo(el);
  };

  // =============== URGENCES ===============
  P.urgences = function (el, C) {
    const T = C.today;
    // Compté sur l’échéance, que la ligne soit en priorité absolue ou non
    const n = g => C.events.filter(e => (g === 'retard' ? e.jours < 0 : g === 'aujourdhui' ? e.jours === 0 : g === 'semaine' ? e.jours > 0 && e.jours <= C.P.jUrg : g === 'plustard' ? e.jours > C.P.jUrg : e.groupe === g)).length;
    P.head(el, 'Urgences et échéances', `Du plus ancien retard à la prochaine échéance (${C.P.horizon} jours). Clique sur une ligne pour l’ouvrir.`);
    const s = P.section(el, 'kpis small');
    s.innerHTML = [
      UI.kpi({ label: 'En retard', value: n('retard'), tone: n('retard') ? 'red' : 'green' }),
      UI.kpi({ label: 'Aujourd’hui', value: n('aujourdhui'), tone: n('aujourdhui') ? 'orange' : 'green' }),
      UI.kpi({ label: `Sous ${C.P.jUrg} jours`, value: n('semaine'), tone: n('semaine') ? 'orange' : 'green' }),
      UI.kpi({ label: `Plus tard (${C.P.horizon} j)`, value: n('plustard') })
    ].join('');
    const groups = [['prio', 'Priorité absolue'], ['retard', 'En retard'], ['aujourdhui', 'Aujourd’hui'], ['semaine', `Sous ${C.P.jUrg} jours`], ['plustard', `Plus tard (jusqu’à ${C.P.horizon} jours)`]];
    for (const [g, label] of groups) {
      const items = C.events.map((e, i) => [e, i]).filter(([e]) => g === 'prio' ? e.priorite : (!e.priorite && e.groupe === g));
      if (!items.length) continue;
      const c = P.card(el, label + ' (' + items.length + ')', g === 'prio' || g === 'retard' ? 'red-top' : '');
      c.innerHTML = `<table class="evlist"><thead><tr><th>Date</th><th>Quoi</th><th>Sujet</th><th>Délai</th><th>Statut</th><th></th></tr></thead><tbody>${items.map(([e, i]) => P.eventRow(e, i, T, true)).join('')}</tbody></table>`;
    }
    if (!C.events.length) P.card(el).innerHTML = '<p class="help">Rien à signaler.</p>';
    P.bindGo(el);
  };

  // =============== PRIORITÉ ===============
  CFG.priorite = C => ({
    id: 'priorite', table: 'priorites', title: 'Priorité absolue',
    rows: () => C.priorites, statusKey: o => o.statut,
    newRow: () => ({ demandee_le: U.iso(C.today) }),
    columns: [
      { key: 'tache', label: 'Tâche de priorité absolue', width: 280 },
      { key: 'demandee_par', label: 'Demandée par', width: 120 },
      { key: 'demandee_le', label: 'Demandée le', type: 'date' },
      { key: 'delai', label: 'Délai (date limite)', type: 'date' },
      { key: 'fait_le', label: 'Fait le', type: 'date' },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'observations', label: 'Observations', type: 'longtext', width: 220 }
    ],
    actions: [{ label: '✓ Marquer la date', title: 'La date du jour va dans « Fait le »', show: o => U.isBlank(o.row.fait_le), run: o => S.update('priorites', o.id, { fait_le: U.iso(U.todayReal()) }).then(() => UI.toast('Tâche marquée faite aujourd’hui', 'ok')) }],
    rowClass: o => o.statut && o.statut !== 'fait' ? 'row-red' : ''
  });
  P.priorite = function (el, C) {
    const cfg = CFG.priorite(C);
    P.head(el, 'Priorité absolue', 'À faire tout de suite. Tant que « Fait le » est vide, la tâche reste en rouge en tête des urgences de l’accueil. Quand c’est fait, clique « Marquer la date ».', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Priorité') }]);
    UI.grid(P.section(el), cfg);
  };

  // =============== PROJETS ===============
  CFG.projets = C => ({
    id: 'projets', table: 'projets', title: 'Point d’avancement du jeudi',
    rows: () => C.projets, statusKey: o => o.situation, defaultSort: 'rang',
    newRow: () => ({ ordre: S.all('projets').length + 1 }),
    // comme la macro du classeur : un changement dans les colonnes C à J (MINEE, commune, point bloquant, prochaine action) met la date du point
    onEdit: (o, k) => (['etape_minee', 'point_minee', 'etape_commune', 'point_commune', 'point_bloquant', 'prochaine_action'].includes(k) && !U.isBlank(o.row.nom) ? { date_point: U.iso(U.todayReal()) } : null),
    columns: [
      { key: 'nom', label: 'Projet', width: 170, options: () => [...new Set(S.all('bons_commande').map(b => b.projet).filter(Boolean))].sort(), cellCls: 'strong' },
      { key: 'etape_commune', etude: 'pb', label: 'Étape permis de bâtir (Commune / CU)', list: 'etapes_commune', width: 170 },
      { key: 'pCommune', etude: 'pb', label: 'Avancement permis de bâtir', calc: true, type: 'pct', get: o => o.pCommune },
      { key: 'point_commune', etude: 'pb', label: 'Point permis de bâtir', type: 'longtext', width: 200 },
      { key: 'bcPermis', etude: 'pb', label: 'BC permis de bâtir', calc: true, get: o => o.bcPermis },
      { key: 'etape_minee', etude: 'ai', label: 'Étape autorisation d’implantation (MINEE)', list: 'etapes_minee', width: 170 },
      { key: 'pMinee', etude: 'ai', label: 'Avancement autorisation', calc: true, type: 'pct', get: o => o.pMinee },
      { key: 'point_minee', etude: 'ai', label: 'Point autorisation (MINEE)', type: 'longtext', width: 240 },
      { key: 'bcAi', etude: 'ai', label: 'BC autorisation d’implantation', calc: true, get: o => o.bcAi },
      { key: 'etape_eies', etude: 'eies', label: 'Étape EIES (MINEPDED)', list: 'etapes_eies', width: 160 },
      { key: 'pEies', etude: 'eies', label: 'Avancement EIES', calc: true, type: 'pct', get: o => o.pEies },
      { key: 'point_eies', etude: 'eies', label: 'Point EIES', type: 'longtext', width: 180 },
      { key: 'bcEies', etude: 'eies', label: 'BC EIES', calc: true, get: o => o.bcEies },
      { key: 'etape_eval', etude: 'eval', label: 'Étape évaluation de site', list: 'etapes_eval', width: 160 },
      { key: 'pEval', etude: 'eval', label: 'Avancement évaluation', calc: true, type: 'pct', get: o => o.pEval },
      { key: 'point_eval', etude: 'eval', label: 'Point évaluation de site', type: 'longtext', width: 180 },
      { key: 'bcEval', etude: 'eval', label: 'BC évaluation de site', calc: true, get: o => o.bcEval },
      { key: 'point_bloquant', label: 'Point bloquant', type: 'longtext', width: 200, cellCls: 'redtext' },
      { key: 'prochaine_action', label: 'Prochaine action', type: 'longtext', width: 200 },
      { key: 'date_point', label: 'Date du dernier point', type: 'date' },
      { key: 'maj', label: 'Mise à jour', calc: true, status: true, get: o => o.maj },
      { key: 'global', label: 'Avancement global', calc: true, type: 'pct', get: o => o.global, render: o => o.global === null || o.global === undefined ? '' : `<div class="bar"><span style="width:${Math.round(o.global * 100)}%"></span><b>${Math.round(o.global * 100)} %</b></div>` },
      { key: 'situation', label: 'Situation', calc: true, status: true, get: o => o.situation },
      { key: 'bcManquants', label: 'BC manquants (volet commencé sans BC)', calc: true, get: o => o.bcManquants, tone: (o, v) => v ? 'red' : '' },
      { key: 'aFacturer', label: 'À facturer (obtenu, pas encore facturé)', calc: true, get: o => o.aFacturer, tone: (o, v) => v ? 'orange' : '' },
      { key: 'rang', label: 'Rang (avancement)', calc: true, type: 'int', get: o => o.rang }
    ],
    actions: [
      { label: '✓ Point fait', title: 'Met la date du jour comme date du dernier point', run: o => S.update('projets', o.id, { date_point: U.iso(U.todayReal()) }).then(() => UI.toast('Point du jour noté pour ' + o.row.nom, 'ok')) },
      { label: 'BC ›', title: 'Ouvrir la ligne dans Bons de commande', show: o => !!o.bc, run: o => App.go('bc', { table: 'bons_commande', id: o.bc.id }) }
    ],
    rowClass: o => o.situation === 'BLOQUÉ' ? 'row-red' : ''
  });
  P.archiverPoint = async function () {
    const C = App.C;
    const d = U.iso(C.today);
    const rows = C.projets.filter(o => o.row.nom).map(o => ({ date_point: d, projet: o.row.nom, etape_minee: o.row.etape_minee, point_minee: o.row.point_minee, etape_commune: o.row.etape_commune, point_commune: o.row.point_commune, point_bloquant: o.row.point_bloquant, prochaine_action: o.row.prochaine_action, etape_eies: o.row.etape_eies, etape_eval: o.row.etape_eval, avancement: o.global }));
    if (S.all('historique_projets').some(h => h.date_point === d) && !(await UI.confirm('Archiver le point du jeudi', 'Un point est déjà archivé à la date du ' + U.fmtDate(d) + '. En ajouter un second ?'))) return;
    await S.batchInsert('historique_projets', rows);
    UI.toast(rows.length + ' projet(s) archivé(s) au ' + U.fmtDate(d), 'ok');
  };
  P.projets = function (el, C) {
    const cfg = CFG.projets(C);
    const pr = C.projets.filter(o => o.row.nom);
    P.head(el, 'Suivi Projets & Études', `Point d’avancement du jeudi. Prochain point le <b>${U.fmtDate(U.iso(C.prochainPoint))}</b>. Choisis l’étape dans la liste, écris le point : la date du point se met à jour seule.`, [
      { label: 'Archiver le point du jeudi', primary: true, run: P.archiverPoint },
      { label: '🖨 Avancement des projets', run: () => P.rapportJeudi() },
      { label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Projets') }
    ]);
    const k = P.section(el, 'kpis small');
    k.innerHTML = [
      UI.kpi({ label: 'Projets suivis', value: pr.length }),
      UI.kpi({ label: 'À mettre à jour', value: C.counts.nbMaj, tone: C.counts.nbMaj ? 'orange' : 'green' }),
      UI.kpi({ label: 'Bloqués', value: C.counts.nbBloq, tone: C.counts.nbBloq ? 'red' : 'green' }),
      UI.kpi({ label: 'Sans BC', value: C.counts.nbSansBc, tone: C.counts.nbSansBc ? 'orange' : 'green' }),
      UI.kpi({ label: 'Obtenus à facturer', value: C.counts.nbAFact, tone: C.counts.nbAFact ? 'orange' : 'green' }),
      UI.kpi({ label: 'Avancement moyen', value: pct(U.avg(pr.map(o => o.global))) })
    ].join('');
    // Filtre par étude : on peut en cocher une ou plusieurs pour faire le point
    const sel = P.etudesSel();
    const f = P.section(el, 'etudes');
    f.innerHTML = `<span class="et-l">Études :</span>${P.ETUDES.map(([id, l]) => `<button class="et ${'et-' + id} ${sel.includes(id) ? 'on' : ''}" data-et="${id}">${sel.includes(id) ? '☑' : '☐'} ${esc(l)}</button>`).join('')}
      <button class="et all ${sel.length === 4 ? 'on' : ''}" data-et="all">Toutes</button>
      <label class="et-only"><input type="checkbox" ${P.etudesOnly ? 'checked' : ''} data-only> seulement les projets concernés</label>`;
    f.querySelectorAll('[data-et]').forEach(b => b.onclick = () => {
      let cur = P.etudesSel();
      const id = b.dataset.et;
      if (id === 'all') cur = P.ETUDES.map(x => x[0]);
      else if (cur.includes(id)) { if (cur.length > 1) cur = cur.filter(x => x !== id); }
      else cur = cur.concat([id]);
      P.etudesSet(cur);
    });
    f.querySelector('[data-only]').onchange = e => { P.etudesOnly = e.target.checked; App.render(); };
    const etapeKey = { pb: 'etape_commune', ai: 'etape_minee', eies: 'etape_eies', eval: 'etape_eval' };
    cfg.columns.forEach(c => { if (c.etude) { c.hidden = !sel.includes(c.etude); c.cls = (c.cls || '') + ' g-' + c.etude; } });
    if (sel.length < 4 && P.etudesOnly) {
      const base = cfg.rows;
      cfg.rows = () => base().filter(o => sel.some(e => !U.isBlank(o.row[etapeKey[e]])));
    }
    cfg.printTitle = 'Projets : ' + (sel.length === 4 ? 'toutes les études' : sel.map(e => P.ETUDES.find(x => x[0] === e)[1]).join(', '));
    UI.grid(P.section(el), cfg);
  };
  P.ETUDES = [['pb', 'Permis de bâtir (Commune / CU)'], ['ai', 'Autorisation d’implantation (MINEE)'], ['eies', 'EIES (MINEPDED)'], ['eval', 'Évaluation de site']];
  P.etudesOnly = true;
  P.etudesSel = function () {
    const v = String(S.param('projets_etudes', 'pb,ai,eies,eval')).split(',').filter(x => P.ETUDES.some(e => e[0] === x));
    return v.length ? v : P.ETUDES.map(e => e[0]);
  };
  P.etudesSet = function (list) { S.setParam('projets_etudes', P.ETUDES.map(e => e[0]).filter(x => list.includes(x)).join(','), 'Études affichées dans Projets'); };

  // =============== BONS DE COMMANDE ===============
  CFG.bc = C => ({
    id: 'bc', table: 'bons_commande', title: 'Devis et bons de commande',
    rows: () => C.bc, statusKey: o => o.situation, check: (o, k, v) => UI.checkBc(o, k, v),
    newRow: () => ({ ordre: S.all('bons_commande').length + 1 }),
    onDelete: async o => {
      const p = S.all('projets').find(x => x.nom === o.row.projet);
      if (p && await UI.confirm('Supprimer aussi le projet ?', 'Le projet « ' + o.row.projet + ' » existe aussi dans Projets. Le supprimer également ?')) await S.remove('projets', p.id);
    },
    columns: [
      { key: 'projet', label: 'Projet', width: 170, cellCls: 'strong' },
      { key: 'date_devis', label: 'Date décharge du devis', type: 'date' },
      { key: 'eies_bc', label: 'EIES BC', list: 'reponses_bc' },
      { key: 'eies_num', label: 'EIES N° commande' },
      { key: 'eies_obs', label: 'EIES Observation', list: 'observations_bc' },
      { key: 'pb_bc', label: 'Permis de bâtir BC', list: 'reponses_bc' },
      { key: 'pb_num', label: 'Permis de bâtir N° commande' },
      { key: 'pb_obs', label: 'Permis de bâtir Observation', list: 'observations_bc' },
      { key: 'eval_bc', label: 'Évaluation site BC', list: 'reponses_bc' },
      { key: 'eval_num', label: 'Évaluation site N° commande' },
      { key: 'eval_obs', label: 'Évaluation site Observation', list: 'observations_bc' },
      { key: 'ai_bc', label: 'Autorisation implantation BC', list: 'reponses_bc' },
      { key: 'ai_num', label: 'Autorisation implantation N° commande' },
      { key: 'ai_obs', label: 'Autorisation implantation Observation', list: 'observations_bc' },
      { key: 'recus', label: 'BC reçus', calc: true, type: 'int', get: o => o.recus },
      { key: 'aVerifier', label: 'N° à vérifier', calc: true, type: 'int', get: o => o.aVerifier, tone: (o, v) => v ? 'orange' : '' },
      { key: 'factures', label: 'Prestations facturées', calc: true, type: 'int', get: o => o.factures },
      { key: 'reste', label: 'Reste à facturer (estimé)', calc: true, type: 'money', get: o => o.reste },
      { key: 'situation', label: 'Situation', calc: true, status: true, get: o => o.situation },
      { key: 'dansProjets', label: 'Dans Projets', calc: true, get: o => o.row.projet ? (o.dansProjets ? 'oui' : 'pas dans Projets') : '' },
      { key: 'fEies', label: 'EIES facturé', calc: true, status: true, get: o => o.fEies },
      { key: 'fPb', label: 'Permis facturé', calc: true, status: true, get: o => o.fPb },
      { key: 'fEval', label: 'Évaluation facturée', calc: true, status: true, get: o => o.fEval },
      { key: 'fAi', label: 'Autorisation facturée', calc: true, status: true, get: o => o.fAi }
    ],
    actions: [{ label: 'Projet ›', show: o => !!o.projetId, run: o => App.go('projets', { table: 'projets', id: o.projetId }) },
      { label: '＋ Projet', title: 'Créer la ligne dans Projets', show: o => o.row.projet && !o.projetId, run: async o => { const r = await S.insert('projets', { nom: o.row.projet, ordre: S.all('projets').length + 1 }); App.go('projets', { table: 'projets', id: r.id }); } }]
  });
  P.bc = function (el, C) {
    const cfg = CFG.bc(C);
    P.head(el, 'Bons de commande', 'Pour chaque prestation : BC reçu (Oui, Non, Obtenu par TRADEX), numéro de commande, observation. Une prestation est « Facturée » quand l’étape « Facturé » est choisie dans Projets.', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Bons de commande') }, { label: '🖨 Avancement des projets', run: () => P.rapportJeudi() }]);
    const s = P.card(el, 'Synthèse par prestation');
    const t = C.bcSummary;
    s.innerHTML = `<div class="grid-scroll"><table class="grid"><thead><tr><th>Prestation</th><th class="num">BC reçus</th><th class="num">Pas de BC</th><th class="num">N° à vérifier</th><th class="num">Facturées</th><th class="num">Reçues, à facturer</th><th class="num">Reste à facturer (FCFA)</th><th class="num">Projets en cours sans BC</th></tr></thead><tbody>${t.map(r => `<tr><td>${esc(r.nom)}</td><td class="num">${r.recus}</td><td class="num">${r.pasDeBc}</td><td class="num">${r.aVerifier}</td><td class="num">${r.facturees}</td><td class="num">${r.aFacturer}</td><td class="num">${U.fmtNum(r.montant)}</td><td class="num">${r.sansBc}</td></tr>`).join('')}<tr class="tot"><td>Total</td>${['recus', 'pasDeBc', 'aVerifier', 'facturees', 'aFacturer', 'montant', 'sansBc'].map(k => `<td class="num">${U.fmtNum(U.sum(t, r => r[k]))}</td>`).join('')}</tr></tbody></table></div>
      <p class="help">Projets de l’onglet Projets sans ligne ici : <b>${C.bcCoherence.projetsSansBc}</b> · lignes ici absentes de Projets : <b>${C.bcCoherence.bcSansProjet}</b>. Tarifs dans Paramètres.</p>`;
    UI.grid(P.section(el), cfg);
  };

  // =============== HISTORIQUE DES POINTS ===============
  CFG.historique = C => ({
    id: 'historique', table: 'historique_projets', title: 'Historique des points du jeudi', canAdd: false,
    rows: () => S.all('historique_projets').map(r => ({ row: r, id: r.id })), defaultSort: 'date_point', defaultDesc: true,
    columns: [
      { key: 'date_point', label: 'Date du point', type: 'date' },
      { key: 'projet', label: 'Projet', cellCls: 'strong' },
      { key: 'etape_minee', label: 'Étape MINEE', list: 'etapes_minee' },
      { key: 'point_minee', label: 'Point MINEE', type: 'longtext', width: 220 },
      { key: 'etape_commune', label: 'Étape commune', list: 'etapes_commune' },
      { key: 'point_commune', label: 'Point commune', type: 'longtext', width: 200 },
      { key: 'point_bloquant', label: 'Point bloquant', type: 'longtext', width: 180 },
      { key: 'prochaine_action', label: 'Prochaine action', type: 'longtext', width: 180 },
      { key: 'avancement', label: 'Avancement', type: 'pct' }
    ]
  });
  P.historique = function (el, C) {
    const cfg = CFG.historique(C);
    P.head(el, 'Historique des points', 'Le bouton « Archiver le point du jeudi » (page Projets) ajoute ici une copie datée de chaque projet.', [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Historique projets') }]);
    const dates = [...new Set(S.all('historique_projets').map(h => h.date_point).filter(Boolean))].sort();
    if (dates.length > 1) {
      const c = P.card(el, 'Évolution de l’avancement par point');
      c.innerHTML = '<div class="chart-box"><canvas id="h1"></canvas></div>';
      const projs = [...new Set(S.all('historique_projets').map(h => h.projet))].slice(0, 12);
      UI.chart(c.querySelector('canvas'), { type: 'line', data: { labels: dates.map(U.fmtDate), datasets: projs.map((p, i) => ({ label: p, borderColor: UI.PAL[i % UI.PAL.length], backgroundColor: UI.PAL[i % UI.PAL.length], data: dates.map(d => { const h = S.all('historique_projets').find(x => x.projet === p && x.date_point === d); return h && h.avancement !== null ? Math.round(h.avancement * 100) : null; }) })) }, options: { scales: { y: { max: 100 } } } });
    }
    UI.grid(P.section(el), cfg);
  };
})(window);
