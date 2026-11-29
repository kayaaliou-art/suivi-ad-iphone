// Version 1 (suite) : « Versements bancaires/Mobiles ».
// Engagements récurrents modifiables (crayon), dépôts Orange Money (OM) et MTN MoMo avec bénéficiaire,
// numéro, montant, date, effectué par, ID de transaction et frais.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());

  // ---------- Types de dépôt ----------
  const TYPES = [['Banque', '', ''], ['Dépôt OM', 'Orange Money', 'Dépôt OM'], ['Dépôt MoMo', 'MTN MoMo', 'Dépôt MoMo']];
  P.typeVersement = b => /orange|^om$/i.test(String(b || '').trim()) ? 'Dépôt OM' : (/momo|mtn/i.test(String(b || '')) ? 'Dépôt MoMo' : 'Banque');
  const estMobile = b => P.typeVersement(b) !== 'Banque';
  // Préfixes Cameroun (9 chiffres) : MTN 67, 650-654, 680-684 ; Orange 69, 655-659, 686-689
  P.operateurNumero = n => {
    const d = String(n || '').replace(/\D/g, '').replace(/^237/, '');
    if (d.length !== 9 || d[0] !== '6') return '';
    const p2 = d.slice(0, 2), p3 = Number(d.slice(0, 3));
    if (p2 === '67' || (p3 >= 650 && p3 <= 654) || (p3 >= 680 && p3 <= 684)) return 'MTN MoMo';
    if (p2 === '69' || (p3 >= 655 && p3 <= 659) || (p3 >= 686 && p3 <= 689)) return 'Orange Money';
    return '';
  };
  const fmtTel = n => { const d = String(n || '').replace(/\D/g, '').replace(/^237/, ''); return d.length === 9 ? d.replace(/(\d)(\d{2})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4 $5') : String(n || ''); };

  // Listes : ajoute Orange Money, MTN MoMo et les objets « Dépôt OM / MoMo » une seule fois
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    const r = await ens0.apply(this, arguments);
    try {
      const ops = [];
      const add = (liste, vals) => { const have = S.listValues(liste).map(v => U.norm(v)); let o = S.list(liste).length; vals.forEach(v => { if (!have.includes(U.norm(v))) ops.push({ liste, valeur: v, nombre: null, ordre: ++o }); }); };
      add('banques', ['Orange Money', 'MTN MoMo']);
      add('objets_versement', ['Dépôt OM', 'Dépôt MoMo']);
      if (ops.length) await S.batchInsert('listes', ops);
    } catch (e) { console.warn(e); }
    return r;
  };
  const banques = extra => [...new Set([...S.listValues('banques'), 'Orange Money', 'MTN MoMo', ...(extra || [])].filter(Boolean))];
  const objets = extra => [...new Set([...S.listValues('objets_versement'), 'Dépôt OM', 'Dépôt MoMo', ...S.all('engagements_bancaires').map(e => e.objet), ...(extra || [])].filter(Boolean))];

  // Le champ « Type » remplit tout seul la banque et l’objet
  const lierType = ov => {
    const t = ov.querySelector('[name="type"]'), b = ov.querySelector('[name="banque"]'), o = ov.querySelector('[name="objet"]');
    const maj = () => {
      const m = t && TYPES.find(x => x[0] === t.value);
      ov.querySelectorAll('[data-mob]').forEach(f => f.style.display = t && t.value !== 'Banque' ? '' : 'none');
      // Liste des banques filtrée selon le type choisi
      if (b && b.tagName === 'SELECT' && t) {
        const avant = b.value;
        [...b.options].forEach(op => { if (!op.value) return; const ty = P.typeVersement(op.value); op.hidden = op.disabled = ty !== t.value; });
        if (avant && P.typeVersement(avant) !== t.value) b.value = '';
        if (t.value === 'Banque' && !b.value) { const o1 = [...b.options].find(op => op.value && !op.hidden); if (o1 && [...b.options].filter(op => op.value && !op.hidden).length === 1) b.value = o1.value; }
        if (t.value === 'Banque' && o && /^Dépôt (OM|MoMo)$/.test(o.value)) o.value = '';
      }
      if (!m || !m[1]) return;
      if (b) b.value = m[1];
      if (o && (!o.value || /^Dépôt (OM|MoMo)$/.test(o.value) || /cotisation|^versement$/i.test(o.value))) o.value = m[2];
    };
    if (t) t.addEventListener('change', maj);
    if (b && t) b.addEventListener('change', () => { t.value = P.typeVersement(b.value); ov.querySelectorAll('[data-mob]').forEach(f => f.style.display = t.value !== 'Banque' ? '' : 'none'); });
    // Champs propres au mobile money
    ['beneficiaire', 'numero', 'frais'].forEach(k => { const el = ov.querySelector(`[name="${k}"]`); const f = el && el.closest('.fld'); if (f) f.dataset.mob = '1'; });
    maj();
  };
  const controleNumero = (ov, f) => {
    if (!estMobile(f.banque)) return true;
    if (U.isBlank(f.beneficiaire)) return UI.fieldError(ov, 'beneficiaire', 'Écris le nom du bénéficiaire du dépôt.');
    const d = String(f.numero || '').replace(/\D/g, '').replace(/^237/, '');
    if (d.length !== 9) return UI.fieldError(ov, 'numero', 'Le numéro doit avoir 9 chiffres (ex. 6 99 00 00 00).');
    const op = P.operateurNumero(d);
    if (op && op !== (P.typeVersement(f.banque) === 'Dépôt OM' ? 'Orange Money' : 'MTN MoMo') && !UI.fieldWarn(ov, 'numero', 'Ce numéro ressemble à un numéro ' + op + '.')) return false;
    return true;
  };

  // ---------- Engagements récurrents : ajouter et modifier ----------
  P.formEngagement = async function (e, typeDefaut) {
    const nouveau = !e; e = e || {};
    const type = e.banque ? P.typeVersement(e.banque) : (typeDefaut || 'Banque');
    const m = TYPES.find(x => x[0] === type);
    const r = await UI.modal(nouveau ? 'Nouvel engagement récurrent' : 'Modifier l’engagement', UI.formHtml([
      { key: 'type', label: 'Type', type: 'select', options: TYPES.map(x => x[0]), value: type, required: true },
      { key: 'banque', label: 'Banque ou opérateur', type: 'select', options: banques([e.banque]), value: e.banque || (m && m[1]) || '', required: true },
      { key: 'objet', label: 'Objet', type: 'select', options: objets([e.objet]), value: e.objet || (m && m[2]) || '' },
      { key: 'beneficiaire', label: 'Nom du bénéficiaire', type: 'text', value: e.beneficiaire || '', help: 'Le nom affiché par OM ou MoMo avant de valider le dépôt.' },
      { key: 'numero', label: 'Numéro du bénéficiaire', type: 'text', value: e.numero || '', help: '9 chiffres, sans +237.' },
      { key: 'compte', label: 'Compte / N° (banque)', type: 'text', value: e.compte || '' },
      { key: 'montant_prevu', label: 'Montant prévu (FCFA)', type: 'money', value: e.montant_prevu ?? '' },
      { key: 'jour_limite', label: 'Avant le (jour du mois)', type: 'number', value: e.jour_limite ?? '', help: 'Vide = fin du mois.' },
      { key: 'effectue_par', label: 'Effectué par (habituellement)', type: 'text', value: e.effectue_par || '' },
      { key: 'note', label: 'Note', type: 'text', value: e.note || '' }
    ]), [{ label: 'Annuler', value: null }, { label: nouveau ? 'Créer l’engagement' : 'Enregistrer les modifications', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.banque) return UI.fieldError(ov, 'banque', 'Choisis la banque ou l’opérateur.');
      if (f.jour_limite !== null && f.jour_limite !== '' && (f.jour_limite < 1 || f.jour_limite > 31)) return UI.fieldError(ov, 'jour_limite', 'Un jour entre 1 et 31.');
      return controleNumero(ov, f);
    } }], { onOpen: lierType });
    if (!r) return;
    delete r.type;
    if (r.numero) r.numero = fmtTel(r.numero);
    if (nouveau) {
      const row = await S.insert('engagements_bancaires', Object.assign(r, { ordre: S.all('engagements_bancaires').length + 1 }));
      UI.highlight = { table: 'engagements_bancaires', id: row.id, scroll: true };
      UI.toast('Engagement créé', 'ok');
    } else {
      await (S.undoable ? S.undoable('Engagement modifié', () => S.update('engagements_bancaires', e.id, r)) : S.update('engagements_bancaires', e.id, r));
      UI.highlight = { table: 'engagements_bancaires', id: e.id, scroll: true };
      UI.toast('Engagement modifié', 'ok');
    }
    UI.gridState.set('vers-tab', 'eng');
    App.render();
  };

  const e0 = CFG.engagements;
  CFG.engagements = C => {
    const c = e0(C);
    const cols = c.columns.slice();
    const i = cols.findIndex(x => x.key === 'compte');
    cols.splice(i < 0 ? 2 : i, 0,
      { key: 'type', label: 'Type', calc: true, get: o => P.typeVersement(o.row.banque) },
      { key: 'beneficiaire', label: 'Bénéficiaire', width: 150 },
      { key: 'numero', label: 'Numéro', width: 120 });
    cols.push({ key: 'effectue_par', label: 'Effectué par', width: 130 });
    c.columns = cols;
    c.addForm = () => P.formEngagement(null);
    if (P.versBanque) { const r0 = c.rows; c.rows = () => r0().filter(o => o.row.banque === P.versBanque); c.title += ' · ' + P.versBanque; }
    c.actions = [{ label: 'Modifier', icon: 'pencil', title: 'Modifier cet engagement', run: o => P.formEngagement(o.row) }].concat(c.actions || []);
    c.help = 'Clique sur le crayon pour modifier un engagement (montant, jour limite, bénéficiaire, numéro…). Tu peux aussi corriger une case directement.';
    return c;
  };

  // ---------- Noter et modifier un versement ou un dépôt ----------
  P.formVersement = async function (v, eng, typeDefaut) {
    const nouveau = !v || !v.id; v = v || {};
    const base = Object.assign({}, eng ? { banque: eng.banque, objet: eng.objet, montant: eng.montant_prevu, beneficiaire: eng.beneficiaire, numero: eng.numero, deposant: eng.effectue_par } : {}, v);
    if (!base.banque && typeDefaut) { const m = TYPES.find(x => x[0] === typeDefaut); if (m) { base.banque = m[1]; base.objet = base.objet || m[2]; } }
    const type = base.banque ? P.typeVersement(base.banque) : (typeDefaut || 'Banque');
    const r = await UI.modal(nouveau ? (type === 'Banque' ? 'Noter un versement' : 'Noter un ' + type.replace('Dépôt', 'dépôt')) : 'Modifier le versement', UI.formHtml([
      { key: 'type', label: 'Type', type: 'select', options: TYPES.map(x => x[0]), value: type, required: true },
      { key: 'date', label: 'Date', type: 'date', value: base.date || todayIso(), required: true },
      { key: 'banque', label: 'Banque ou opérateur', type: 'select', options: banques([base.banque]), value: base.banque || '', required: true },
      { key: 'objet', label: 'Objet', type: 'select', options: objets([base.objet]), value: base.objet || '' },
      { key: 'beneficiaire', label: 'Nom du bénéficiaire', type: 'text', value: base.beneficiaire || '', suggest: ['versements', 'beneficiaire'] },
      { key: 'numero', label: 'Numéro du bénéficiaire', type: 'text', value: base.numero || '', suggest: ['versements', 'numero'] },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money', value: base.montant ?? '' },
      { key: 'frais', label: 'Frais et taxe (FCFA)', type: 'money', value: base.frais ?? '', help: 'Frais de l’opérateur et taxe, lus sur le SMS.' },
      { key: 'mois_concerne', label: 'Mois concerné (facultatif, sinon le mois de la date)', type: 'date', value: base.mois_concerne || '' },
      { key: 'reference', label: 'Réf. bordereau ou ID de transaction', type: 'text', value: base.reference || '', suggest: ['versements', 'reference'] },
      { key: 'deposant', label: 'Effectué par', type: 'text', value: base.deposant || '', suggest: ['versements', 'deposant'] },
      { key: 'observations', label: 'Observations', type: 'text', value: base.observations || '', suggest: ['versements', 'observations'] }
    ]), [{ label: 'Annuler', value: null }, { label: nouveau ? 'Enregistrer' : 'Enregistrer les modifications', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.banque) return UI.fieldError(ov, 'banque', 'Choisis la banque ou l’opérateur.');
      if (f.montant === null || f.montant <= 0) return UI.fieldError(ov, 'montant', 'Écris le montant (plus grand que 0).');
      if (f.date > todayIso() && !UI.fieldWarn(ov, 'date', 'Cette date est dans le futur.')) return false;
      if (!controleNumero(ov, f)) return false;
      if (estMobile(f.banque) && U.isBlank(f.reference) && !UI.fieldWarn(ov, 'reference', 'Note l’ID de transaction reçu par SMS : c’est la preuve du dépôt.')) return false;
      return true;
    } }], { onOpen: lierType });
    if (!r) return;
    delete r.type;
    if (r.numero) r.numero = fmtTel(r.numero);
    if (nouveau) {
      const row = await S.insert('versements', r);
      UI.highlight = { table: 'versements', id: row.id, scroll: true };
      UI.toast(estMobile(r.banque) ? 'Dépôt enregistré' : 'Versement enregistré', 'ok');
    } else {
      await (S.undoable ? S.undoable('Versement modifié', () => S.update('versements', v.id, r)) : S.update('versements', v.id, r));
      UI.highlight = { table: 'versements', id: v.id, scroll: true };
      UI.toast('Versement modifié', 'ok');
    }
    UI.gridState.set('vers-tab', 'journal');
    App.render();
  };
  P.noterVersement = eng => P.formVersement(null, eng || null);
  P.modifierVersement = v => v && P.formVersement(v, null);
  P.noterDepot = type => P.formVersement(null, null, type);

  const v0 = CFG.versements;
  CFG.versements = C => {
    const c = v0(C);
    const cols = c.columns.slice();
    const i = cols.findIndex(x => x.key === 'objet');
    cols.splice(i + 1, 0,
      { key: 'type', label: 'Type', calc: true, get: o => P.typeVersement(o.row.banque) },
      { key: 'beneficiaire', label: 'Bénéficiaire', width: 150 },
      { key: 'numero', label: 'Numéro', width: 120 });
    const j = cols.findIndex(x => x.key === 'montant');
    cols.splice(j + 1, 0,
      { key: 'frais', label: 'Frais et taxe', type: 'money' },
      { key: 'cout', label: 'Coût total', calc: true, type: 'money', get: o => U.n0(o.row.montant) + U.n0(o.row.frais) });
    cols.forEach(x => { if (x.key === 'deposant') x.label = 'Effectué par'; if (x.key === 'reference') x.label = 'Réf. / ID transaction'; if (x.key === 'banque') x.label = 'Banque / opérateur'; });
    c.columns = cols;
    c.addForm = () => P.noterVersement(null);
    if (P.versBanque) { const r0 = c.rows; c.rows = () => r0().filter(o => o.row.banque === P.versBanque); c.title += ' · ' + P.versBanque; }
    return c;
  };

  // ---------- Page : boutons OM / MoMo et chiffres du mois ----------
  const pv0 = P.versements;
  P.versements = function (el, C) {
    pv0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb) {
      const mk = (txt, run, cls) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.innerHTML = UI.lu('smartphone') + ' ' + esc(txt); b.onclick = run; return b; };
      const first = hb.firstElementChild;
      hb.insertBefore(mk('Dépôt OM', () => P.noterDepot('Dépôt OM'), 'om'), first ? first.nextSibling : null);
      hb.insertBefore(mk('Dépôt MoMo', () => P.noterDepot('Dépôt MoMo'), 'momo'), hb.children[2] || null);
      const ne = document.createElement('button'); ne.className = 'btn bt-eng'; ne.innerHTML = UI.lu('plus') + ' Engagement'; ne.title = 'Ajouter un engagement récurrent (banque, OM ou MoMo)';
      ne.onclick = () => P.formEngagement(null); hb.appendChild(ne);
    }
    // Cartes : on retire les cartes de statut des dépôts OM / MoMo (la page va à l’essentiel)
    const k = el.querySelector('.section.kpis');
    if (k) k.querySelectorAll('.kpi').forEach(c => { const l = ((c.querySelector('.kpi-l') || {}).textContent || ''); if (/orange money|mtn momo|momo|dépôt om|frais et taxes/i.test(l)) c.remove(); });
    // Filtre par banque ou opérateur, au-dessus des onglets
    const bar = el.querySelector('.section.tabs');
    if (bar) {
      const rows = C.versements.rows, engs = C.versements.engagements;
      const vals = [...new Set([...S.listValues('banques'), ...rows.map(x => x.row.banque), ...engs.map(x => x.row.banque)].filter(Boolean))];
      const nb = v => rows.filter(x => v === 'tous' || x.row.banque === v).length;
      const f = document.createElement('div'); f.className = 'section vt-f';
      f.innerHTML = `<span class="vt-l">Afficher :</span>` + [['tous', 'Tout']].concat(vals.map(v => [v, v])).map(([v, l]) => `<button class="chip ${(P.versBanque || 'tous') === v ? 'on' : ''}" data-vb="${esc(v)}">${esc(l)} <b>${nb(v)}</b></button>`).join('');
      f.querySelectorAll('[data-vb]').forEach(b => b.onclick = () => { P.versBanque = b.dataset.vb === 'tous' ? null : b.dataset.vb; App.render(); });
      bar.before(f);
    }
  };
})(window);
