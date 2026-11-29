// Pages : factures, ACF, frais du PDG, versements bancaires.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  const esc = U.esc;
  const pct = v => v === null || v === undefined ? '' : Math.round(v * 100) + ' %';
  const todayIso = () => U.iso(U.todayReal());

  // Case de mois (factures, ACF) : clic = date du jour ; clic sur une case remplie = modifier ou effacer
  function monthCell(table, match, label, cur) { return UI.act(label, () => monthCell0(table, match, label, cur)); }
  async function monthCell0(table, match, label, cur) {
    if (U.isBlank(cur && cur.valeur)) {
      const row = Object.assign({}, match, { valeur: todayIso() });
      if (cur) await S.update(table, cur.id, { valeur: row.valeur }); else await S.insert(table, row);
      return;
    }
    const r = await UI.modal(label, UI.formHtml([{ key: 'valeur', label: 'Valeur (« payé » ou une date jj/mm/aaaa)', type: 'text', value: U.dn(cur.valeur) !== null ? U.fmtDate(cur.valeur) : cur.valeur }]),
      [{ label: 'Effacer la case', value: 'clear', danger: true }, { label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (r === 'clear') { await S.remove(table, cur.id); UI.toast('Case effacée'); }
    else if (r && typeof r === 'object') {
      let v = r.valeur;
      const d = U.parseDate(v);
      if (d) v = d;
      if (U.isBlank(v)) await S.remove(table, cur.id); else await S.update(table, cur.id, { valeur: v });
    }
  }
  const showCell = v => U.isBlank(v) ? '' : (U.dn(v) !== null ? `<span class="paid">${U.fmtDate(v).slice(0, 5)}</span>` : `<span class="paid">${esc(v)}</span>`);

  // =============== FACTURES ===============
  CFG.factures = C => {
    const year = UI.gridState.get('factures-year') || C.year;
    const cols = [
      { key: 'fournisseur', label: 'Fournisseur', width: 140, cellCls: 'strong' },
      { key: 'ligne', label: 'Ligne', width: 200 },
      { key: 'montant', label: 'Montant approx.', type: 'money' },
      { key: 'jour_limite', label: 'Payer avant le (jour)', type: 'int' },
      { key: 'statut', label: 'Statut ce mois', calc: true, status: true, get: o => o.statut }
    ];
    for (let m = 1; m <= 12; m++) {
      cols.push({
        key: 'm' + m, label: U.MOIS_COURT[m - 1], calc: true, noSort: true, cellCls: 'month ' + (year === C.year && m === C.month ? 'curm' : ''),
        get: o => { const p = C.payKey.get(o.id + ':' + year + ':' + m); return p ? p.valeur : ''; },
        render: (o, v) => showCell(v),
        onClick: o => monthCell('factures_paiements', { facture_id: o.id, annee: year, mois: m }, (o.row.fournisseur || '') + ' · ' + U.MOIS_COURT[m - 1] + ' ' + year, C.payKey.get(o.id + ':' + year + ':' + m))
      });
    }
    return {
      id: 'factures', table: 'factures', title: 'Factures Siège & PDG ' + year, rows: () => C.factures, statusKey: o => o.statut, check: (o, k, v) => UI.checkFacture(o, k, v),
      newRow: () => ({ ordre: S.all('factures').length + 1 }), columns: cols,
      onDelete: async o => { for (const p of S.all('factures_paiements').filter(p => p.facture_id === o.id)) await S.remove('factures_paiements', p.id); }
    };
  };
  P.factures = function (el, C) {
    const year = UI.gridState.get('factures-year') || C.year;
    const cfg = CFG.factures(C);
    const years = [...new Set([C.year, C.year - 1, ...S.all('factures_paiements').map(p => p.annee)])].sort();
    P.head(el, 'Factures Siège & PDG', `Clique sur la case du mois pour marquer la facture payée (date du jour). Le statut passe à « bientôt » ${C.P.jFact} jours avant la date limite, puis « EN RETARD ».`, [{ label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Factures Siège et PDG ' + year) }]);
    const bar = P.section(el, 'toolbar');
    bar.innerHTML = `<label>Année : <select id="fy">${years.map(y => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
    bar.querySelector('#fy').onchange = e => { UI.gridState.set('factures-year', Number(e.target.value)); App.render(); };
    const f = C.factures.filter(o => o.statut);
    const k = P.section(el, 'kpis small');
    k.innerHTML = [
      UI.kpi({ label: 'Payées ce mois', value: f.filter(o => o.statut === 'payé').length + ' / ' + f.length, tone: 'green' }),
      UI.kpi({ label: 'En retard', value: f.filter(o => o.statut === 'EN RETARD').length, tone: f.some(o => o.statut === 'EN RETARD') ? 'red' : 'green' }),
      UI.kpi({ label: 'Bientôt', value: f.filter(o => o.statut === 'bientôt').length, tone: f.some(o => o.statut === 'bientôt') ? 'orange' : 'green' }),
      UI.kpi({ label: 'Total mensuel estimé', value: U.fmtNum(U.sum(f, o => o.row.montant)), sub: 'FCFA (lignes avec montant)' })
    ].join('');
    const counts = [];
    for (let m = 1; m <= 12; m++) counts.push(f.filter(o => { const p = C.payKey.get(o.id + ':' + year + ':' + m); return p && !U.isBlank(p.valeur); }).length);
    cfg.foot = 'Lignes payées par mois : ' + counts.map((n, i) => U.MOIS_COURT[i] + ' ' + n).join(' · ');
    UI.grid(P.section(el), cfg);
  };

  // =============== ACF ===============
  P.acf = function (el, C) {
    const A = C.acf;
    const year = C.year;
    P.head(el, 'ACF : demande trimestrielle', 'Chaque trimestre, demande l’ACF à la comptabilité puis clique sur la case du mois. Les mois grisés ne sont pas concernés.');
    const k = P.section(el, 'kpis small');
    k.innerHTML = [
      UI.kpi({ label: 'Statut', value: `<span class="kpi-st">${UI.chip(A.statut)}</span>`, tone: UI.tone(A.statut), sub: 'demande du trimestre' }),
      UI.kpi({ label: 'Dernière échéance', value: A.derniere ? U.fmtDate(U.iso(A.derniere)) : '—' }),
      UI.kpi({ label: 'Prochaine demande', value: A.prochaine ? U.fmtDate(U.iso(A.prochaine)) : '—', sub: A.jours !== undefined ? 'dans ' + A.jours + ' jours' : '' })
    ].join('');
    const c = P.card(el, 'Demandes ' + year);
    const due = new Set();
    if (A.first !== null && A.first !== undefined) for (let i = 0; i < 40; i++) { const d = U.ymd(U.edate(A.first, 3 * i)); if (d.y === year) due.add(d.m); if (d.y > year) break; }
    const cells = S.all('acf_demandes').filter(a => a.annee === year);
    c.innerHTML = `<div class="grid-scroll"><table class="grid"><thead><tr><th>Demande</th><th>Statut</th>${U.MOIS_COURT.map(m => `<th>${m}</th>`).join('')}</tr></thead><tbody><tr><td class="strong">ACF de DC (comptabilité)</td><td>${UI.chip(A.statut)}</td>${U.MOIS_COURT.map((m, i) => { const x = cells.find(a => a.mois === i + 1); return `<td class="month ck ${due.has(i + 1) ? '' : 'off'} ${i + 1 === C.month ? 'curm' : ''}" data-m="${i + 1}">${showCell(x && x.valeur)}</td>`; }).join('')}</tr></tbody></table></div>`;
    c.querySelectorAll('td[data-m]').forEach(td => td.onclick = () => { const m = Number(td.dataset.m); monthCell('acf_demandes', { annee: year, mois: m }, 'ACF · ' + U.MOIS_COURT[m - 1] + ' ' + year, cells.find(a => a.mois === m)); });
    const p = P.card(el, 'Réglages');
    p.innerHTML = UI.formHtml([{ key: 'acf_premiere', label: 'Première demande', type: 'date', value: S.param('acf_premiere', '2026-10-16') }, { key: 'acf_rappel', label: 'Rappel « bientôt » à moins de (jours)', type: 'number', value: S.param('acf_rappel', 10) }]) + '<button class="btn primary" id="acfsave">Enregistrer</button>';
    p.querySelector('#acfsave').onclick = async () => { const f = UI.readForm(p); await S.setParam('acf_premiere', f.acf_premiere); await S.setParam('acf_rappel', f.acf_rappel); UI.toast('Réglages ACF enregistrés', 'ok'); };
  };

  // =============== TABLEAU CROISÉ (TCD) ===============
  P.tcd = function (el, id, rows, dims, measures, defaults) {
    const st = UI.gridState.get(id) || Object.assign({}, defaults);
    UI.gridState.set(id, st);
    const card = P.card(el, 'Tableau croisé dynamique', 'tcd');
    const sel = (name, opts, cur, none) => `<label>${name} <select data-s="${name}">${none ? '<option value="">(aucune)</option>' : ''}${opts.map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const dimList = Object.entries(dims).map(([k, d]) => [k, d.label]);
    card.innerHTML = `<div class="tcd-ctl">${sel('Lignes', dimList, st.rows)}${sel('Colonnes', dimList, st.cols, true)}${sel('Valeur', Object.entries(measures).map(([k, m]) => [k, m.label]), st.val)}</div><div class="tcd-out"></div>`;
    const draw = () => {
      const d = dims[st.rows], c = st.cols ? dims[st.cols] : null, m = measures[st.val];
      card.querySelector('.tcd-out').innerHTML = UI.pivot(rows, d.get, c ? c.get : null, m.get, { corner: d.label + (c ? ' / ' + c.label : ''), label: d.fmt, colLabel: c && c.fmt, rowSort: d.sort, colSort: c && c.sort, fmt: m.fmt });
    };
    card.querySelectorAll('select').forEach(s => s.onchange = () => {
      const k = { Lignes: 'rows', Colonnes: 'cols', Valeur: 'val' }[s.dataset.s];
      st[k] = s.value; draw();
    });
    draw();
  };
  const monthDim = { label: 'Mois', get: o => o.mois, fmt: v => v ? U.fmtMonth(v) : '(sans date)', sort: U.by(x => x) };

  // =============== FRAIS DU PDG ===============
  CFG.pdg = C => ({
    id: 'pdg', table: 'frais_pdg', title: 'Journal des opérations', addForm: () => P.saisiePdg(),
    onEdit: (o, k, v) => {
      if (k !== 'periode' || v !== P.NEWPER) return null;
      setTimeout(async () => { const nom = await P.nouvellePeriode(); if (nom) await S.update('frais_pdg', o.id, { periode: nom }); }, 0);
      return { periode: o.row.periode };
    }, rows: () => C.pdg.rows.slice().reverse(), statusKey: o => o.reglement,
    newRow: () => ({ date: todayIso(), periode: C.pdg.cur }),
    columns: [
      { key: 'n', label: 'N°', calc: true, type: 'int', get: o => C.pdg.rows.indexOf(o) + 1 },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'type', label: 'Type', list: 'types_pdg', width: 150 },
      { key: 'destination', label: 'Destination', list: null, width: 110 },
      { key: 'libelle', label: 'Libellé', width: 260 },
      { key: 'reference', label: 'Réf. pièce (PC, OV)', width: 110 },
      { key: 'montant', label: 'Montant', type: 'money' },
      { key: 'du', label: 'Dû au PDG', calc: true, type: 'money', get: o => o.du },
      { key: 'paye', label: 'Payé ou avancé', calc: true, type: 'money', get: o => o.paye },
      { key: 'solde', label: 'Solde de la période', calc: true, type: 'money', get: o => o.solde },
      { key: 'periode', label: 'Période', options: () => [...C.pdg.periodes.map(p => p.nom), P.NEWPER], width: 130 },
      { key: 'mois', label: 'Mois', calc: true, get: o => o.mois ? U.fmtMonth(o.mois) : '' },
      { key: 'reglement', label: 'Règlement (calculé)', calc: true, status: true, get: o => o.reglement }
    ]
  });
  P.saisiePdg = async function () {
    const C = App.C;
    const datesHtml = `<div class="fld dates"><span>Période de la mission ou de la dépense</span><div class="dates-row"><div><small class="muted">du</small><input type="date" data-du></div><em>au</em><div><small class="muted">au</small><input type="date" data-au></div></div><small>Le libellé se remplit seul avec ces dates. Tu peux le modifier ensuite.</small></div>`;
    const r = await UI.modal('Saisie rapide : opération du PDG', UI.formHtml([
      { key: 'date', label: 'Date de l’opération', type: 'date', value: todayIso(), required: true },
      { key: 'type', label: 'Type', type: 'select', options: S.listValues('types_pdg'), value: 'Ordre de mission', required: true },
      { key: 'destination', label: 'Destination (missions)', type: 'text', suggest: ['frais_pdg', 'destination'] },
      { key: 'reference', label: 'Réf. pièce (PC, OV)', type: 'text', suggest: ['frais_pdg', 'reference'] }
    ]) + datesHtml + UI.formHtml([
      { key: 'libelle', label: 'Libellé', type: 'text', value: 'Ordre de mission du ', suggest: ['frais_pdg', 'libelle'], full: true },
      { key: 'montant', label: 'Montant (FCFA, sans signe ; vide si pas encore chiffré)', type: 'money' },
      { key: 'periode', label: 'Période', type: 'select', options: [...C.pdg.periodes.map(p => p.nom), P.NEWPER], value: C.pdg.cur }
    ]) + P.periodePanel(), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => { const f = UI.readForm(ov); if (!f.type || !f.date) { UI.toast('Date et type obligatoires', 'err'); return false; } if (!f.periode) { UI.toast('Choisis une période, ou « 📅 Nouvelle période » pour la créer avec le calendrier.', 'err'); return false; } if (f.periode === P.NEWPER && !f.np_du) { UI.toast('Choisis au moins la date « du » de la nouvelle période.', 'err'); return false; } const du = ov.querySelector('[data-du]').value, au = ov.querySelector('[data-au]').value; if (du && au && au < du) { UI.toast('La date « au » est avant la date « du ».', 'err'); ov.querySelector('[data-au]').focus(); return false; } if (f.np_au && f.np_du && f.np_au < f.np_du) return UI.fieldError(ov, 'np_au', 'La date « au » est avant la date « du ».'); if (f.type && /mission/i.test(f.type) && f.montant === null && !UI.fieldWarn(ov, 'montant', 'Pas de montant : la mission sera « à chiffrer ».')) return false; return true; } }],
    { wide: true, onOpen: ov => { P.pdgDates(ov); P.periodeWire(ov); } });
    if (!r) return;
    if (r.periode === P.NEWPER) r.periode = await P.creerPeriode(r.np_du, r.np_au, r.np_statut);
    delete r.np_du; delete r.np_au; delete r.np_statut;
    if (r.montant !== null && r.montant !== undefined && r.montant !== '') r.montant = Math.abs(Number(r.montant));
    const row = await S.insert('frais_pdg', r);
    UI.highlight = { table: 'frais_pdg', id: row.id, scroll: true }; UI.rerender();
    UI.toast('Opération enregistrée', 'ok');
  };
  // ---------- Périodes choisies au calendrier ----------
  P.NEWPER = '📅 Nouvelle période (choisir les dates)…';
  P.nomPeriode = (du, au) => au && au !== du ? 'Du ' + U.fmtDate(du) + ' au ' + U.fmtDate(au) : 'Depuis le ' + U.fmtDate(du);
  P.periodePanel = function (always) {
    return `<div class="np ${always ? '' : 'hidden'}"><div class="np-t">Nouvelle période</div><div class="form">
      <label class="fld"><span>Du *</span><input type="date" name="np_du"></label>
      <label class="fld"><span>Au (vide si la période continue)</span><input type="date" name="np_au"></label>
      <label class="fld"><span>Statut</span><select name="np_statut">${S.listValues('statuts_periode').map(v => `<option ${v === 'en cours' ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><small>« en cours » : l’ancienne période en cours passe à « reporté ».</small></label>
      </div><p class="help np-nom"></p></div>`;
  };
  P.periodeWire = function (ov) {
    const sel = ov.querySelector('[name=periode]'), panel = ov.querySelector('.np');
    if (!panel) return;
    const du = panel.querySelector('[name=np_du]'), au = panel.querySelector('[name=np_au]'), st = panel.querySelector('[name=np_statut]'), nom = panel.querySelector('.np-nom');
    const show = () => { if (sel) panel.classList.toggle('hidden', sel.value !== P.NEWPER); };
    const upd = () => {
      if (du.value && au.value && au.value < du.value) au.value = du.value;
      au.min = du.value || '';
      if (au.value && st.value === 'en cours') st.value = 'soldé';
      nom.textContent = du.value ? 'Nom de la période : « ' + P.nomPeriode(du.value, au.value) + ' »' : '';
    };
    if (sel) sel.addEventListener('change', () => { show(); if (sel.value === P.NEWPER) du.focus(); });
    du.addEventListener('change', upd); au.addEventListener('change', upd);
    show();
  };
  P.creerPeriode = async function (du, au, statut) {
    const nom = P.nomPeriode(du, au);
    if (S.all('periodes_pdg').some(p => p.nom === nom)) return nom;
    if (statut === 'en cours') for (const p of S.all('periodes_pdg').filter(p => p.statut === 'en cours')) await S.update('periodes_pdg', p.id, { statut: 'reporté' });
    const ordre = Math.max(0, ...S.all('periodes_pdg').map(p => p.ordre || 0)) + 1;
    await S.insert('periodes_pdg', { nom, statut: statut || 'en cours', ordre });
    UI.toast('Période « ' + nom + ' » créée', 'ok');
    return nom;
  };
  P.nouvellePeriode = async function () {
    const r = await UI.modal('Nouvelle période des frais du PDG', `<p class="help">Choisis les dates au calendrier. Le nom de la période se fait seul.</p>` + P.periodePanel(true),
      [{ label: 'Annuler', value: null }, { label: 'Créer la période', value: 'form', primary: true, validate: ov => { if (!UI.readForm(ov).np_du) { UI.toast('Choisis la date « du »', 'err'); return false; } return true; } }],
      { onOpen: ov => P.periodeWire(ov) });
    if (!r) return null;
    return P.creerPeriode(r.np_du, r.np_au, r.np_statut);
  };

  // Libellé construit avec les dates « du » et « au » (calendriers)
  P.pdgDates = function (ov) {
    const du = ov.querySelector('[data-du]'), au = ov.querySelector('[data-au]');
    const lib = ov.querySelector('[name=libelle]'), type = ov.querySelector('[name=type]'), dest = ov.querySelector('[name=destination]');
    let auto = true;
    lib.addEventListener('input', () => { auto = false; });
    const build = () => {
      if (!auto) return;
      const t = type.value || 'Ordre de mission';
      let txt = t;
      if (du.value && au.value && au.value !== du.value) txt += ' du ' + U.fmtDate(du.value) + ' au ' + U.fmtDate(au.value);
      else if (du.value) txt += ' du ' + U.fmtDate(du.value);
      else txt += ' du ';
      if (dest.value.trim() && du.value) txt += ' à ' + dest.value.trim();
      lib.value = txt;
    };
    du.addEventListener('change', () => { if (du.value && (!au.value || au.value < du.value)) au.value = du.value; au.min = du.value; build(); });
    au.addEventListener('change', build);
    type.addEventListener('change', build);
    dest.addEventListener('change', build);
    UI.enhanceForm(ov.querySelector('.dates'));
  };
  P.pdgTab = 'journal';
  P.pdg = function (el, C) {
    const F = C.pdg;
    const cfg = CFG.pdg(C);
    P.head(el, 'Compte PDG (Missions)', 'Missions, avances et caisse. Une ligne par opération, montant toujours positif : le sens (dû ou payé), le solde et le règlement se calculent seuls.', [
      { label: '＋ Saisie rapide', primary: true, run: P.saisiePdg },
      { label: '📅 Nouvelle période', run: P.nouvellePeriode },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg, sheet: 'Frais du PDG' }, { cfg: CFG.periodes(C), sheet: 'Périodes' }], 'Frais du PDG') }
    ]);
    const V = C.versements;
    const k = P.section(el, 'kpis');
    k.innerHTML = [
      UI.kpi({ label: F.soldeSigne >= 0 ? 'Montant dû au PDG' : 'Trop versé au PDG', value: U.fmtNum(F.solde), sub: 'FCFA au ' + U.fmtDate(U.iso(C.today)) + '<br>période « ' + esc(F.cur || 'aucune période « en cours »') + ' »', tone: F.soldeSigne > 0 && F.relance !== null && F.relance <= C.today ? 'red' : (F.soldeSigne < 0 ? 'orange' : '') }),
      UI.kpi({ label: 'Dus depuis le ' + (F.premiere ? U.fmtDate(U.iso(F.premiere)) : ''), value: U.fmtNum(F.nouveaux), sub: 'FCFA (hors solde reporté ' + U.fmtNum(F.depart) + ')' }),
      UI.kpi({ label: 'Payé ou avancé depuis le ' + (F.premiere ? U.fmtDate(U.iso(F.premiere)) : ''), value: U.fmtNum(F.paye), sub: 'FCFA · paiements ' + U.fmtNum(F.reglements || 0) + ' · avances nettes ' + U.fmtNum((F.avances || 0) - (F.retours || 0)) + (F.dernierPaiement ? '<br>dernier le ' + U.fmtDate(U.iso(F.dernierPaiement)) : '') }),
      UI.kpi({ label: 'Avancé par la caisse', value: U.fmtNum((F.avances || 0) - (F.retours || 0)), sub: 'FCFA · avances ' + U.fmtNum(F.avances || 0) + (F.retours ? ' − retours en caisse ' + U.fmtNum(F.retours) : '') }),
      UI.kpi({ label: 'Lignes non réglées', value: F.nonRegles + (F.omNonRegles > 0 ? ' (dont ' + F.omNonRegles + ' OM)' : ''), sub: F.plusAncienne ? 'la plus ancienne du ' + U.fmtDate(U.iso(F.plusAncienne)) + '<br>en attente depuis ' + F.attente + ' jours' : '', tone: F.attente !== null && F.attente >= 30 ? 'red' : (F.nonRegles ? 'orange' : 'green') }),
      UI.kpi({ label: 'Missions ce mois-ci', value: U.fmtNum(F.montantMissionsMois), sub: 'FCFA · ' + F.missionsMois + ' mission(s)' + (F.aChiffrer ? '<br>' + F.aChiffrer + ' mission(s) à chiffrer' : ''), tone: F.aChiffrer ? 'orange' : '' }),
      UI.kpi({ label: 'Relancer le règlement le', value: F.relance ? U.fmtDate(U.iso(F.relance)) : 'rien à relancer', tone: F.attente !== null && F.attente >= 30 ? 'red' : '' }),
    ].join('');

    const tabs = [['journal', 'Journal des opérations (' + F.rows.length + ')'], ['synthese', 'Totaux et mois par mois'], ['tcd', 'Tableau croisé'], ['periodes', 'Périodes (' + F.tablePeriodes.length + ')']];
    const bar = P.section(el, 'tabs');
    bar.innerHTML = tabs.map(([id, l]) => `<button class="tab ${P.pdgTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.pdgTab = b.dataset.tab; App.render(); });
    const box = P.section(el, 'tab-body');

    if (P.pdgTab === 'journal') {
      UI.grid(box, cfg);
    } else if (P.pdgTab === 'synthese') {
      const two = P.section(box, 'two');
      const t = P.card(two, 'Totaux par type d’opération', 'grow2');
      t.innerHTML = `<div class="grid-scroll"><table class="grid"><thead><tr><th>Type</th><th class="num">${F.mensuel && F.depuis ? 'Depuis le ' + U.fmtDate(U.iso(F.depuis)) + ' (compte actuel)' : 'Période en cours'}</th><th class="num">Opérations ${C.year}</th><th class="num">Tout l’historique</th><th class="num">Lignes</th></tr></thead><tbody>${F.parType.map(r => `<tr><td>${esc(r.type)}</td><td class="num">${U.fmtNum(r.periode)}</td><td class="num">${U.fmtNum(r.annee)}</td><td class="num">${U.fmtNum(r.total)}</td><td class="num">${r.nb}</td></tr>`).join('')}<tr class="tot"><td>${F.mensuel ? 'Montant dû au PDG (dû − payé)' : 'Solde (dû − payé)'}</td><td class="num">${U.fmtNum(F.du - F.paye)}</td><td class="num" title="Dû moins payé sur les opérations datées de l’année (flux de l’année, pas un montant dû)">${U.fmtNum(F.soldeAnnee)}</td><td class="num" title="L’historique contient des périodes soldées hors du journal : ce chiffre n’est pas le montant dû">${F.mensuel ? '—' : U.fmtNum(F.soldeTotal)}</td><td class="num">${F.nbAvecType}</td></tr></tbody></table></div>`;
      const ch = P.card(two, '12 derniers mois');
      ch.innerHTML = '<div class="chart-box"><canvas></canvas></div>';
      UI.chart(ch.querySelector('canvas'), { type: 'bar', data: { labels: F.douze.map(x => U.fmtMonth(x.mois)), datasets: [{ label: 'Missions et dépenses', data: F.douze.map(x => x.du), backgroundColor: '#ED7D31' }, { label: 'Payé ou avancé', data: F.douze.map(x => x.paye), backgroundColor: '#2F5597' }] }, options: { scales: { y: { ticks: { callback: v => U.fmtNum(v) } } } } });
      const mm = P.card(box, 'Mois par mois (12 derniers mois)');
      mm.innerHTML = `<div class="grid-scroll"><table class="grid"><thead><tr><th>Mois</th><th class="num">Ordres de mission</th><th class="num">Autres dépenses dues</th><th class="num">Payé ou avancé</th><th class="num">Net du mois</th></tr></thead><tbody>${F.douzeDetail.map(x => `<tr><td>${U.fmtMonth(x.mois)}</td><td class="num">${U.fmtNum(x.missions)}</td><td class="num">${U.fmtNum(x.autres)}</td><td class="num">${U.fmtNum(x.paye)}</td><td class="num ${x.net > 0 ? 'redtext' : ''}">${U.fmtNum(x.net)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="num">${U.fmtNum(U.sum(F.douzeDetail, x => x.missions))}</td><td class="num">${U.fmtNum(U.sum(F.douzeDetail, x => x.autres))}</td><td class="num">${U.fmtNum(U.sum(F.douzeDetail, x => x.paye))}</td><td class="num">${U.fmtNum(U.sum(F.douzeDetail, x => x.net))}</td></tr></tbody></table></div>`;
    } else if (P.pdgTab === 'tcd') {
      P.tcd(box, 'tcd-pdg', F.rows, {
        type: { label: 'Type', get: o => o.row.type || '(sans type)' },
        periode: { label: 'Période', get: o => o.row.periode || '(sans période)' },
        annee: { label: 'Année', get: o => o.mois ? U.ymd(o.mois).y : '(sans date)' },
        mois: monthDim,
        destination: { label: 'Destination', get: o => o.row.destination || '(aucune)' },
        reglement: { label: 'Règlement', get: o => o.reglement || '(vide)' }
      }, {
        montant: { label: 'Montant', get: o => U.n0(o.du) + U.n0(o.paye) },
        du: { label: 'Dû au PDG', get: o => o.du },
        paye: { label: 'Payé ou avancé', get: o => o.paye },
        solde: { label: 'Solde (dû − payé)', get: o => U.n0(o.du) - U.n0(o.paye) },
        nb: { label: 'Nombre de lignes', get: () => 1 }
      }, { rows: 'type', cols: 'annee', val: 'montant' });
    } else {
      const two2 = P.section(box, 'two');
      UI.grid(P.card(two2, null, 'grow2'), CFG.periodes(C));
      const pr = P.card(two2, 'Comment bien suivre les frais du PDG');
      pr.innerHTML = `<ol class="props">
        <li>Note chaque ordre de mission le jour où le PDG le signe (« Saisie rapide »), avec les dates « du » et « au » et son montant.</li>
        <li>Note chaque avance ou paiement avec sa pièce (PC ou OV) : la colonne « Règlement » se met à jour seule, du plus ancien montant au plus récent.</li>
        <li>Chaque fin de mois, compare le « Montant dû » avec l’état signé par le caissier et le chef comptable.</li>
        <li>Une ligne non réglée depuis ${S.paramNum('relance_pdg', 30)} jours passe dans les urgences : relance alors la comptabilité.</li>
        <li>Quand tout est payé, crée la période suivante avec « 📅 Nouvelle période » : l’ancienne période en cours passe à « reporté », change-la en « soldé » si le solde est nul.</li></ol>`;
    }
  };
  CFG.periodes = C => ({
    id: 'periodes', table: 'periodes_pdg', title: 'Toutes les périodes', rows: () => C.pdg.tablePeriodes, addForm: () => P.nouvellePeriode(),
    newRow: () => ({ ordre: S.all('periodes_pdg').length + 1, statut: 'en cours' }),
    onEdit: (o, k, v) => {
      if (k === 'statut' && v === 'en cours') {
        const others = S.all('periodes_pdg').filter(p => p.id !== o.id && p.statut === 'en cours');
        if (others.length) setTimeout(() => UI.toast('Attention : une autre période est déjà « en cours ». Passe-la à « soldé ».', 'err'), 50);
      }
      if (k === 'nom' && o.row.nom) {
        const old = o.row.nom;
        const lines = S.all('frais_pdg').filter(f => f.periode === old);
        if (lines.length) setTimeout(async () => { for (const f of lines) await S.update('frais_pdg', f.id, { periode: v }); UI.toast(lines.length + ' opération(s) renommée(s)'); }, 0);
      }
      return null;
    },
    columns: [
      { key: 'nom', label: 'Période', width: 150 },
      { key: 'du', label: 'Dû au PDG', calc: true, type: 'money', get: o => o.du },
      { key: 'paye', label: 'Payé', calc: true, type: 'money', get: o => o.paye },
      { key: 'solde', label: 'Solde', calc: true, type: 'money', get: o => o.solde },
      { key: 'statut', label: 'Statut', list: 'statuts_periode', render: o => UI.chip(o.row.statut) },
      { key: 'nb', label: 'Lignes', calc: true, type: 'int', get: o => o.nb }
    ]
  });

  // =============== VERSEMENTS BANCAIRES DU PDG ===============
  CFG.engagements = C => ({
    id: 'engagements', table: 'engagements_bancaires', title: 'Engagements récurrents (chaque mois)', rows: () => C.versements.engagements, statusKey: o => o.statut,
    newRow: () => ({ ordre: S.all('engagements_bancaires').length + 1 }),
    columns: [
      { key: 'banque', label: 'Banque', list: 'banques', cellCls: 'strong' },
      { key: 'objet', label: 'Objet', list: 'objets_versement', width: 180 },
      { key: 'compte', label: 'Compte / N°', width: 120 },
      { key: 'montant_prevu', label: 'Montant prévu', type: 'money' },
      { key: 'jour_limite', label: 'Avant le (jour)', type: 'int' },
      { key: 'verseMois', label: 'Versé ce mois', calc: true, type: 'money', get: o => o.verseMois },
      { key: 'prochaine', label: 'Prochaine échéance', calc: true, type: 'date', get: o => o.prochaine ? U.iso(o.prochaine) : '' },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'verseAnnee', label: 'Versé cette année', calc: true, type: 'money', get: o => o.verseAnnee },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ],
    actions: [{ label: '＋ Noter', title: 'Noter un versement pour cet engagement', run: o => P.noterVersement(o.row) }]
  });
  CFG.versements = C => ({
    id: 'versements', table: 'versements', title: 'Journal des versements', addForm: () => P.noterVersement(null), rows: () => C.versements.rows.slice().reverse(), statusKey: o => o.aTemps,
    newRow: () => ({ date: todayIso() }),
    columns: [
      { key: 'n', label: 'N°', calc: true, type: 'int', get: o => C.versements.rows.indexOf(o) + 1 },
      { key: 'date', label: 'Date du versement', type: 'date' },
      { key: 'banque', label: 'Banque', list: 'banques' },
      { key: 'objet', label: 'Objet', options: () => [...new Set([...S.listValues('objets_versement'), ...S.all('engagements_bancaires').map(e => e.objet).filter(Boolean)])], width: 170 },
      { key: 'mois_concerne', label: 'Mois concerné', type: 'date' },
      { key: 'montant', label: 'Montant', type: 'money' },
      { key: 'reference', label: 'Réf. bordereau' },
      { key: 'deposant', label: 'Déposant' },
      { key: 'observations', label: 'Observations', type: 'longtext', width: 160 },
      { key: 'moisRetenu', label: 'Mois retenu', calc: true, get: o => o.moisRetenu ? U.fmtMonth(o.moisRetenu) : '' },
      { key: 'aTemps', label: 'À temps ?', calc: true, status: true, get: o => o.aTemps }
    ]
  });
  P.noterVersement = async function (eng) {
    const C = App.C;
    const engs = S.all('engagements_bancaires');
    const r = await UI.modal('Noter un versement', UI.formHtml([
      { key: 'date', label: 'Date du versement', type: 'date', value: todayIso(), required: true },
      { key: 'banque', label: 'Banque', type: 'select', options: S.listValues('banques'), value: eng ? eng.banque : '', required: true },
      { key: 'objet', label: 'Objet', type: 'select', options: [...new Set([...S.listValues('objets_versement'), ...engs.map(e => e.objet).filter(Boolean)])], value: eng ? eng.objet : '' },
      { key: 'mois_concerne', label: 'Mois concerné (facultatif, sinon le mois de la date)', type: 'date' },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money', value: eng && eng.montant_prevu ? eng.montant_prevu : '' },
      { key: 'reference', label: 'Réf. bordereau', type: 'text', suggest: ['versements', 'reference'] },
      { key: 'deposant', label: 'Déposant', type: 'text', suggest: ['versements', 'deposant'] },
      { key: 'observations', label: 'Observations', type: 'text', suggest: ['versements', 'observations'] }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.banque) return UI.fieldError(ov, 'banque', 'Choisis la banque.');
      if (f.montant === null || f.montant <= 0) return UI.fieldError(ov, 'montant', 'Écris le montant versé (plus grand que 0).');
      if (f.date > todayIso() && !UI.fieldWarn(ov, 'date', 'Cette date est dans le futur.')) return false;
      return true;
    } }]);
    if (!r) return;
    const row = await S.insert('versements', r);
    UI.gridState.set('vers-tab', 'journal');
    UI.highlight = { table: 'versements', id: row.id, scroll: true }; UI.rerender();
    UI.toast('Versement enregistré', 'ok');
  };
  P.versements = function (el, C) {
    const V = C.versements;
    const cfgE = CFG.engagements(C), cfgV = CFG.versements(C);
    P.head(el, 'Versements bancaires/Mobiles', 'Cotisations BICEC pour le CLUB HARMONY (avant le 10 de chaque mois), versements ECOBANK, dépôts Orange Money (OM) et MTN MoMo. Un engagement non fait passe dans les échéances, puis dans les urgences.', [
      { label: '＋ Noter un versement', primary: true, run: () => P.noterVersement(null) },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: cfgV, sheet: 'Versements PDG' }, { cfg: cfgE, sheet: 'Engagements' }], 'Versements PDG') }
    ]);
    const k = P.section(el, 'kpis');
    const bi = V.annee.reduce((s, x) => s + x.bicec, 0), eco = V.annee.reduce((s, x) => s + x.ecobank, 0);
    k.innerHTML = UI.kpi({ label: 'Engagements faits ce mois', value: V.faits + ' sur ' + V.engagements.length, sub: V.aFaire === 0 ? 'tout est fait ce mois-ci' : 'prochaine échéance le ' + U.fmtDate(U.iso(V.prochaine)), tone: V.enRetard ? 'red' : (V.aFaire ? 'orange' : 'green') }) +
      UI.kpi({ label: 'BICEC en ' + C.year, value: U.fmtNum(bi), sub: 'FCFA' }) + UI.kpi({ label: 'ECOBANK en ' + C.year, value: U.fmtNum(eco), sub: 'FCFA' }) +
      V.engagements.map(e => UI.kpi({ label: (e.row.objet || '') + ' · ' + (e.row.banque || ''), value: UI.chip(e.statut), sub: 'versé ce mois : ' + U.fmtNum(e.verseMois) + ' FCFA<br>' + (e.statut === 'fait' ? 'prochaine échéance ' : 'à verser avant le ') + U.fmtDate(U.iso(e.prochaine)), tone: UI.tone(e.statut) })).join('') +
      UI.kpi({ label: 'Versé ce mois', value: U.fmtNum(V.totalMois), sub: Object.entries(V.parBanqueMois).map(([b, m]) => esc(b) + ' ' + U.fmtNum(m)).join('<br>') || 'aucun versement noté' }) +
      UI.kpi({ label: 'Versements faits en retard', value: V.retardsJournal, sub: 'après le jour limite du mois', tone: V.retardsJournal ? 'orange' : 'green' });
    const TABS = [['eng', 'Engagements récurrents (chaque mois)'], ['tcd', 'Tableau croisé : versements par mois, année ' + C.year], ['journal', 'Journal des versements (' + V.rows.length + ')']];
    const tab = UI.gridState.get('vers-tab') || 'eng';
    const bar = P.section(el, 'tabs');
    bar.innerHTML = TABS.map(([id, l]) => `<button class="tab ${tab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { UI.gridState.set('vers-tab', b.dataset.tab); App.render(); });
    if (tab === 'eng') { UI.grid(P.section(el), cfgE); return; }
    if (tab === 'journal') { UI.grid(P.section(el), cfgV); return; }
    const ty = P.card(el, 'Tableau croisé : versements par mois, année ' + C.year);
    const tot = f => U.fmtNum(V.annee.reduce((s, x) => s + f(x), 0));
    ty.innerHTML = `<div class="grid-scroll"><table class="grid"><thead><tr><th>Mois</th><th class="num">BICEC</th><th class="num">ECOBANK</th><th class="num">Orange Money</th><th class="num">MTN MoMo</th><th class="num">Autres</th><th class="num">Total</th><th class="num">Nombre</th><th class="num">En retard</th></tr></thead><tbody>${V.annee.map(x => `<tr class="${x.mois === U.make(C.year, C.month, 1) ? 'hl0' : ''}"><td>${U.fmtMonth(x.mois)}</td><td class="num">${U.fmtNum(x.bicec)}</td><td class="num">${U.fmtNum(x.ecobank)}</td><td class="num">${U.fmtNum(x.om)}</td><td class="num">${U.fmtNum(x.momo)}</td><td class="num">${U.fmtNum(x.autres)}</td><td class="num"><b>${U.fmtNum(x.total)}</b></td><td class="num">${x.nb}</td><td class="num ${x.retard ? 'redtext' : ''}">${x.retard}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="num">${tot(x => x.bicec)}</td><td class="num">${tot(x => x.ecobank)}</td><td class="num">${tot(x => x.om)}</td><td class="num">${tot(x => x.momo)}</td><td class="num">${tot(x => x.autres)}</td><td class="num">${tot(x => x.total)}</td><td class="num">${tot(x => x.nb)}</td><td class="num">${tot(x => x.retard)}</td></tr></tbody></table></div>`;
    const two = P.section(el, 'two');
    const ch = P.card(two, '12 derniers mois par banque', 'grow2');
    ch.innerHTML = '<div class="chart-box"><canvas></canvas></div>';
    const banks = [...new Set([...S.listValues('banques'), ...V.rows.map(x => x.row.banque).filter(Boolean)])];
    UI.chart(ch.querySelector('canvas'), { type: 'bar', data: { labels: V.douze.map(x => U.fmtMonth(x.mois)), datasets: banks.map((b, i) => ({ label: b, data: V.douze.map(x => x.parBanque[b] || 0), backgroundColor: UI.PAL[i % UI.PAL.length] })) }, options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => U.fmtNum(v) } } } } });
    const pr = P.card(two, 'Propositions pour un meilleur suivi');
    pr.innerHTML = `<ol class="props"><li>Note chaque versement le jour même avec la référence du bordereau : le statut de l’engagement passe à « fait ».</li><li>Renseigne le « Montant prévu » de chaque engagement : le logiciel saura dire si le versement est complet ou « partiel ».</li><li>Garde le « Mois concerné » quand une cotisation est payée en avance ou en retard : le suivi se fait sur le bon mois.</li><li>Ajoute un engagement par compte si le PDG en a plusieurs (bouton « Ajouter » du tableau des engagements).</li><li>Chaque fin de mois, compare le total avec le relevé de la banque.</li><li>Pour un dépôt OM ou MoMo, vérifie le nom du bénéficiaire affiché avant de valider, puis note l’ID de transaction reçu par SMS.</li><li>Garde la capture du SMS de confirmation en pièce jointe (trombone de la ligne) : c’est la preuve du dépôt.</li><li>Note les frais et la taxe du dépôt : le logiciel calcule le coût total réel.</li></ol>`;
    P.tcd(el, 'tcd-vers', V.rows, {
      banque: { label: 'Banque', get: o => o.row.banque || '(sans banque)' },
      objet: { label: 'Objet', get: o => o.row.objet || '(sans objet)' },
      mois: { label: 'Mois retenu', get: o => o.moisRetenu, fmt: v => v ? U.fmtMonth(v) : '(sans date)', sort: U.by(x => x) },
      annee: { label: 'Année', get: o => o.moisRetenu ? U.ymd(o.moisRetenu).y : '(sans date)' },
      deposant: { label: 'Déposant', get: o => o.row.deposant || '(inconnu)' },
      atemps: { label: 'À temps ?', get: o => o.aTemps || '(vide)' }
    }, { montant: { label: 'Montant', get: o => o.row.montant }, nb: { label: 'Nombre de versements', get: () => 1 } }, { rows: 'banque', cols: 'mois', val: 'montant' });
  };
})(window);
