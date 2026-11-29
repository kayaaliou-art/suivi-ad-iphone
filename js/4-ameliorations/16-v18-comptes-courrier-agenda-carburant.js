// Version 1.8 : comptes et mot de passe, verrouillage, bons de commande imprimés, courrier, agenda du PDG,
// carburant et entretien, rapport du mois.
(function (G) {
  const P = G.Pages;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const dn = s => (U.isBlank(s) ? null : U.dn(s));
  const money = v => (U.num(v) ? U.fmtNum(v) + ' FCFA' : '');
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  const today = () => U.todayReal();
  const addBtn = id => setTimeout(() => { const b = document.querySelector(`.grid-wrap[data-grid="${id}"] [data-add]`); if (b) b.click(); }, 250);
  let LS = null; try { LS = window.localStorage; } catch (e) { LS = null; }
  const lsGet = k => { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (LS) LS.setItem(k, v); } catch (e) { } };

  const TONES = { 'À traiter': 'orange', 'En cours': 'blue', 'Répondu': 'green', 'Classé': 'green', 'Envoyé': 'blue',
    'Prévu': 'blue', 'Confirmé': 'green', 'Reporté': 'orange', 'Annulé': 'grey', 'Fait': 'green', 'VIDANGE': 'red', 'bientôt': 'orange' };
  const tone0 = UI.tone;
  UI.tone = s => TONES[s] || tone0(s);

  // ================= MONTANT EN LETTRES =================
  const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
  function below100(n) {
    if (n < 20) return UNITS[n];
    const t = Math.floor(n / 10), u = n % 10;
    if (t === 7 || t === 9) { const rest = 10 + u; return TENS[t] + (t === 7 && u === 1 ? ' et ' : '-') + UNITS[rest]; }
    if (u === 0) return TENS[t] + (t === 8 ? 's' : '');
    if (u === 1 && t !== 8) return TENS[t] + ' et un';
    return TENS[t] + '-' + UNITS[u];
  }
  function below1000(n, final) {
    const c = Math.floor(n / 100), r = n % 100;
    let s = '';
    if (c) s = (c > 1 ? UNITS[c] + ' ' : '') + 'cent' + (c > 1 && r === 0 && final ? 's' : '');
    if (r) { let w = below100(r); if (!final && /quatre-vingts$/.test(w)) w = w.replace(/s$/, ''); s += (s ? ' ' : '') + w; }
    return s;
  }
  P.enLettres = function (v) {
    let n = Math.round(Math.abs(U.n0(v)));
    if (n === 0) return 'zéro';
    const parts = [];
    const md = Math.floor(n / 1e9); n %= 1e9;
    const mi = Math.floor(n / 1e6); n %= 1e6;
    const th = Math.floor(n / 1e3); const rest = n % 1e3;
    if (md) parts.push(below1000(md, true) + ' milliard' + (md > 1 ? 's' : ''));
    if (mi) parts.push(below1000(mi, true) + ' million' + (mi > 1 ? 's' : ''));
    if (th) parts.push((th === 1 ? '' : below1000(th, false) + ' ') + 'mille');
    if (rest) parts.push(below1000(rest, true));
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  };

  // ================= BONS DE COMMANDE (modèle COME INNOV) =================
  const BC_DEF = { lieu: 'Douala', avance: 'Avance : 70%', reste: 'Reste : 30% à la Livraison', signataire: 'Nom du signataire', fonction: 'Président Directeur Général' };
  const bcParam = k => S.param('bc_' + k, BC_DEF[k]);
  const parseJ = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const RE_BCNUM = /^(\d{3})(\d{2})(\d{2})(\d{4})$/;
  P.bcNumero = function (iso) {
    const d = dn(iso) ?? today(); const t = U.ymd(d);
    let max = 0;
    for (const r of S.all('prestataire_docs')) { const m = RE_BCNUM.exec(String(r.numero || '').trim()); if (m && Number(m[4]) === t.y) max = Math.max(max, Number(m[1])); }
    return String(max + 1).padStart(3, '0') + String(t.d).padStart(2, '0') + String(t.m).padStart(2, '0') + t.y;
  };
  const bcRef = iso => { const t = U.ymd(dn(iso) ?? today()); return 'N° ….../DC/PDG/ad/' + String(t.m).padStart(2, '0') + '-' + t.y; };
  const fmtQ = v => (U.num(v) === null ? esc(v || '') : U.fmtNum(v));
  const lineAmount = l => { const m = U.num(l.montant); if (m !== null && (U.num(l.pu) === null || U.num(l.qte) === null)) return m; const q = U.num(l.qte), p = U.num(l.pu); return q !== null && p !== null ? (G.L.formuleOu || ((i, v, r) => r))('bc_montant_ligne', { qte: q, pu: p }, Math.round(q * p)) : (m || 0); };

  P.bcHtml = function (doc) {
    const meta = parseJ(doc.bc) || {};
    const lignes = parseJ(doc.lignes) || [];
    const pr = S.all('prestataires').find(x => P.matchName(x.nom, doc.prestataire)) || {};
    const f = k => meta[k] !== undefined && meta[k] !== null ? meta[k] : (pr[k] || '');
    const d = dn(doc.date_doc) ?? today(); const t = U.ymd(d);
    const total = U.sum(lignes.map(lineAmount));
    const cond = lignes.some(l => !U.isBlank(l.cond));
    const tel = f('telephone'), mail = f('email');
    return `<div class="bcp">
      <img class="doc-logo" src="img/logo-dc.png" alt="Downstream Consulting S.A.">
      <div class="bcp-date">${esc(meta.lieu || bcParam('lieu'))}, le ${t.d === 1 ? '1er' : t.d} ${U.MOIS_LONG[t.m - 1]} ${t.y}</div>
      <div class="bcp-ref">${esc(meta.ref || bcRef(doc.date_doc))}</div>
      <h1>BON DE COMMANDE N°${esc(doc.numero || '')}</h1>
      <table class="bcp-p">
        <tr><th>PRESTATAIRE</th><td><b>${esc(f('raison') || doc.prestataire || '')}</b></td></tr>
        <tr><th>Adresse</th><td>${esc(f('adresse'))}</td></tr>
        <tr><th>Contacts</th><td><b>Portable :</b> ${esc(tel)} - <b>Mail :</b> ${esc(mail)}</td></tr>
        <tr><th>RCCM</th><td>${esc(f('rccm'))}</td></tr>
        <tr><th>NIU</th><td>${esc(f('niu'))}</td></tr>
      </table>
      <h2>DETAIL DE LA COMMANDE${meta.titre ? ' : ' + esc(String(meta.titre).toUpperCase()) : ''}</h2>
      <table class="bcp-l"><thead><tr><th class="n">N°</th><th>Libellé</th>${cond ? '<th>Conditionnement</th>' : ''}<th class="c">Quantité</th><th class="c">Prix Unitaire</th><th class="r">Montant HT (FCFA)</th></tr></thead>
      <tbody>${lignes.map((l, i) => `<tr><td class="n">${i + 1}</td><td>${esc(l.lib || '')}</td>${cond ? `<td>${esc(l.cond || '')}</td>` : ''}<td class="c">${fmtQ(l.qte)}</td><td class="c">${fmtQ(l.pu)}</td><td class="r">${U.fmtNum(lineAmount(l))}</td></tr>`).join('')}
      <tr class="tot"><td colspan="${cond ? 5 : 4}"><b>Total HT</b></td><td class="r"><b>${U.fmtNum(total)}</b></td></tr></tbody></table>
      <p class="bcp-arr">Arrêté le présent bon de commande à la somme de : <b>${esc(P.enLettres(total).toUpperCase())} FCFA HT.</b></p>
      <div class="bcp-cond"><b><u>CONDITIONS DE PAIEMENT</u></b><ul>${[meta.avance ?? bcParam('avance'), meta.reste ?? bcParam('reste')].filter(x => !U.isBlank(x)).map(x => `<li><b>${esc(x)}</b></li>`).join('')}</ul></div>
      <div class="bcp-sig"><b>${esc(meta.signataire || bcParam('signataire'))}</b><div class="bcp-sp"></div><b>${esc(meta.fonction || bcParam('fonction'))}</b></div>
    </div>`;
  };
  P.printBC = function (doc) {
    UI.printDoc('Bon de commande N°' + (doc.numero || '') + ' · ' + (doc.prestataire || ''), P.bcHtml(doc), true);
    if (P.fitA4) P.fitA4(); else { const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print'); }
  };

  // Fenêtre de création ou de modification d’un bon de commande
  P.creerBC = async function (nomOuDoc, copie) {
    const doc = nomOuDoc && typeof nomOuDoc === 'object' ? nomOuDoc : null;
    const meta = doc ? (parseJ(doc.bc) || {}) : {};
    let lignes = doc ? (parseJ(doc.lignes) || []) : [];
    if (!lignes.length) lignes = [{ lib: '', cond: '', qte: '', pu: '', montant: '' }];
    const date0 = doc && !copie ? doc.date_doc : U.iso(today());
    const noms = P.prestNames();
    const nom0 = doc ? doc.prestataire : (nomOuDoc || '');
    const html = `<div class="form bc-f">
      <label class="fld"><span>Prestataire *</span><input type="text" name="prestataire" list="bc-pr" value="${esc(nom0 || '')}" data-req autocomplete="off"><datalist id="bc-pr">${noms.map(n => `<option value="${esc(n)}">`).join('')}</datalist><small class="muted" id="bc-info"></small></label>
      <label class="fld"><span>Date</span><input type="date" name="date_doc" value="${esc(date0)}"></label>
      <label class="fld"><span>N° du bon de commande</span><input type="text" name="numero" value="${esc(doc && !copie ? doc.numero || '' : P.bcNumero(date0))}"><small>N° d’ordre de l’année + date (ex. 002 + 14102026)</small></label>
      <label class="fld"><span>Référence courrier</span><input type="text" name="ref" value="${esc(doc && !copie && meta.ref ? meta.ref : bcRef(date0))}"></label>
      <label class="fld full"><span>Titre du détail (facultatif)</span><input type="text" name="titre" value="${esc(meta.titre || (doc ? doc.objet || '' : ''))}" placeholder="ex. Matériel des stations de Yaoundé"></label>
    </div>
    <div class="bc-lines"><table class="bc-t"><thead><tr><th>N°</th><th>Libellé</th><th>Conditionnement</th><th>Quantité</th><th>Prix unitaire</th><th>Montant HT</th><th></th></tr></thead><tbody></tbody></table>
      <div class="bc-act"><button type="button" class="btn" data-addl>${UI.lu('plus')} Ajouter une ligne</button><span class="grow"></span><span>Total HT : <b class="bc-tot">0</b> FCFA</span></div>
      <p class="bc-let muted"></p></div>
    <div class="form"><label class="fld"><span>Condition 1</span><input type="text" name="avance" value="${esc(meta.avance ?? bcParam('avance'))}"></label><label class="fld"><span>Condition 2</span><input type="text" name="reste" value="${esc(meta.reste ?? bcParam('reste'))}"></label>
      <label class="fld"><span>Signataire</span><input type="text" name="signataire" value="${esc(meta.signataire || bcParam('signataire'))}"></label><label class="fld"><span>Fonction</span><input type="text" name="fonction" value="${esc(meta.fonction || bcParam('fonction'))}"></label>
      <label class="fld"><span>Livraison attendue le (facultatif)</span><input type="date" name="echeance" value="${esc(doc && !copie ? doc.echeance || '' : '')}"></label></div>
    <p class="help">Le prix unitaire peut être un mot (ex. « Lot ») : tape alors le montant à la main. Adresse, contacts, RCCM et NIU viennent de la fiche du prestataire.</p>`;
    let state = lignes.map(l => Object.assign({}, l));
    const draw = ov => {
      const tb = ov.querySelector('.bc-t tbody');
      tb.innerHTML = state.map((l, i) => {
        const auto = U.num(l.pu) !== null && U.num(l.qte) !== null;
        return `<tr data-i="${i}"><td class="n">${i + 1}</td><td><input data-k="lib" value="${esc(l.lib || '')}"></td><td><input data-k="cond" value="${esc(l.cond || '')}" list="bc-cond"></td><td><input data-k="qte" class="num" value="${esc(l.qte ?? '')}"></td><td><input data-k="pu" class="num" value="${esc(l.pu ?? '')}"></td><td><input data-k="montant" class="num" value="${auto ? U.fmtNum(lineAmount(l)) : esc(l.montant ?? '')}" ${auto ? 'readonly tabindex="-1"' : ''}></td><td><button type="button" class="icon-btn" data-rm="${i}" title="Retirer la ligne">${UI.lu('trash-2')}</button></td></tr>`;
      }).join('') + `<datalist id="bc-cond">${['Unité', 'Sac', 'Bidon', 'Bidon de 5 L', 'Carton', 'Carton de 48', 'Paquet', 'Ballot', 'Litre', 'Rame', 'Boîte', 'Lot', 'Forfait'].map(x => `<option value="${x}">`).join('')}</datalist>`;
      tb.querySelectorAll('input[data-k]').forEach(inp => {
        inp.oninput = () => {
          const i = Number(inp.closest('tr').dataset.i);
          state[i][inp.dataset.k] = inp.value;
          if (inp.dataset.k === 'qte' || inp.dataset.k === 'pu') {
            const l = state[i], m = inp.closest('tr').querySelector('[data-k="montant"]');
            const auto = U.num(l.pu) !== null && U.num(l.qte) !== null;
            m.readOnly = auto; if (auto) m.value = U.fmtNum(lineAmount(l));
          }
          totals(ov);
        };
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (Number(inp.closest('tr').dataset.i) === state.length - 1) { state.push({}); draw(ov); const ins = ov.querySelectorAll('.bc-t tbody tr:last-child input'); if (ins[0]) ins[0].focus(); } } };
      });
      tb.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { state.splice(Number(b.dataset.rm), 1); if (!state.length) state.push({}); draw(ov); });
      totals(ov);
    };
    const clean = () => state.map(l => ({ lib: (l.lib || '').trim(), cond: (l.cond || '').trim(), qte: U.num(l.qte) ?? (l.qte || ''), pu: U.num(l.pu) ?? (l.pu || ''), montant: lineAmount(l) })).filter(l => l.lib || l.montant);
    const totals = ov => {
      const tot = U.sum(clean().map(l => l.montant));
      ov.querySelector('.bc-tot').textContent = U.fmtNum(tot);
      ov.querySelector('.bc-let').textContent = tot ? 'Arrêté à la somme de : ' + P.enLettres(tot).toUpperCase() + ' FCFA HT.' : '';
    };
    const info = ov => {
      const n = ov.querySelector('[name="prestataire"]').value;
      const p = S.all('prestataires').find(x => P.matchName(x.nom, n));
      ov.querySelector('#bc-info').textContent = p ? [p.adresse, p.telephone, p.rccm ? 'RCCM ' + p.rccm : '', p.niu ? 'NIU ' + p.niu : ''].filter(Boolean).join(' · ') || 'Fiche sans coordonnées : complète-la dans Prestataires' : (n.trim() ? 'Nouveau prestataire : une fiche sera créée' : '');
    };
    let printAfter = false;
    const r = await UI.modal(doc && !copie ? 'Modifier le bon de commande' : 'Créer un bon de commande prestation', html, [
      { label: 'Annuler', value: null },
      { label: 'Enregistrer', value: 'form', validate: () => { printAfter = false; return true; } },
      { label: 'Enregistrer et imprimer', value: 'form', primary: true, validate: () => { printAfter = true; return true; } }
    ], { wide: true, onOpen: ov => {
      ov.querySelector('.modal').classList.add('xwide');
      draw(ov); info(ov);
      ov.querySelector('[data-addl]').onclick = () => { state.push({}); draw(ov); const ins = ov.querySelectorAll('.bc-t tbody tr:last-child input'); if (ins[0]) ins[0].focus(); };
      ov.querySelector('[name="prestataire"]').oninput = () => info(ov);
      ov.querySelector('[name="date_doc"]').onchange = e => { if (!doc || copie) { ov.querySelector('[name="numero"]').value = P.bcNumero(e.target.value); ov.querySelector('[name="ref"]').value = bcRef(e.target.value); } };
    } });
    if (!r) return null;
    const L1 = clean();
    if (!L1.length) { UI.toast('Aucune ligne : bon de commande non enregistré', 'err'); return null; }
    const nom = String(r.prestataire || '').trim();
    if (nom && !S.all('prestataires').some(x => P.matchName(x.nom, nom))) await S.insert('prestataires', { nom, ordre: S.all('prestataires').length + 1 });
    const m = { ref: r.ref, titre: r.titre, avance: r.avance || '', reste: r.reste || '', signataire: r.signataire, fonction: r.fonction, lieu: meta.lieu || bcParam('lieu') };
    if (r.signataire && r.signataire !== bcParam('signataire')) await S.setParam('bc_signataire', r.signataire, 'Bon de commande : signataire');
    if (r.fonction && r.fonction !== bcParam('fonction')) await S.setParam('bc_fonction', r.fonction, 'Bon de commande : fonction du signataire');
    const row = { prestataire: nom, type: 'Bon de commande envoyé', numero: r.numero, date_doc: r.date_doc, objet: r.titre || L1.map(l => l.lib).slice(0, 3).join(', ') + (L1.length > 3 ? '…' : ''), montant: U.sum(L1.map(l => l.montant)), echeance: r.echeance || null, lignes: JSON.stringify(L1), bc: JSON.stringify(m) };
    let id;
    if (doc && !copie) { await S.undoable('Bon de commande modifié', () => S.update('prestataire_docs', doc.id, row)); id = doc.id; }
    else { row.statut = 'Envoyé'; row.ordre = S.all('prestataire_docs').length + 1; const res = await S.undoable('Bon de commande créé', () => S.insert('prestataire_docs', row)); id = res && res.id; }
    UI.toastUndo ? UI.toastUndo('Bon de commande N°' + r.numero + ' enregistré') : UI.toast('Bon de commande enregistré', 'ok');
    UI.highlight = { table: 'prestataire_docs', id, scroll: true };
    if (App.page === 'prestataires') App.render(); else App.go('prestataires', { table: 'prestataire_docs', id });
    if (printAfter && id) setTimeout(() => P.printBC(S.get('prestataire_docs', id)), 300);
    return id;
  };
  // Boutons sur les lignes des documents : imprimer, modifier, dupliquer
  const pd0 = CFG.prestDocs;
  CFG.prestDocs = (C, nom) => {
    const c = pd0(C, nom);
    c.actions = [
      { label: 'Imprimer le BC', icon: 'printer', title: 'Imprimer ce bon de commande', show: o => !!o.row.lignes, run: o => P.printBC(o.row) },
      { label: 'Modifier le BC', icon: 'pencil', title: 'Modifier les lignes du bon de commande', show: o => !!o.row.lignes, run: o => P.creerBC(o.row) },
      { label: 'Dupliquer le BC', icon: 'copy', title: 'Nouveau bon de commande à partir de celui-ci', show: o => !!o.row.lignes, run: o => P.creerBC(o.row, true) }
    ].concat(c.actions || []);
    return c;
  };

  // ================= DONNÉES DE DÉPART v1.8 =================
  const L_AOUT = [{ lib: 'PRODUCTION DES BADGES -PERSONNEL DE PISTE DOWNSTREAM CONSULTING S.A', cond: '', qte: 1200, pu: 2900, montant: 3480000 }];
  const L_OCT = [['Savon en poudre', 'Sac', 65, 6800], ['Savon en cube', 'Unité', 199, 500], ['Eau de Javel', 'Bidon', 84, 1700], ['Papier hygiénique', 'Carton de 48', 86, 13200], ['Serviettes friperie premium', 'Ballot', 242, 'Lot', 200000], ['Balai en paille', 'Unité', 229, 450], ['Raclette service glace', 'Unité', 166, 4000], ['Déodorant pour toilettes', 'Carton', 206, 1500], ['Seau 10 L bordeaux ou gris', 'Unité', 224, 2300], ['Raclette sol', 'Unité', 130, 1800], ['Liquide lave-mains', 'Bidon de 5 L', 127, 5000], ['Balai brosse', 'Unité', 84, 1700], ['Raclette pour ménage', 'Unité', 130, 1500], ['Fronde', 'Unité', 140, 800], ['Décapant carreaux', 'Litre', 84, 2000], ['Tampon métallique', 'Paquet', 405, 300], ['Gel hydroalcoolique', 'Bidon de 5 L', 63, 9500]]
    .map(([lib, cond, qte, pu, m]) => ({ lib, cond, qte, pu, montant: m || qte * pu }));
  const ensure0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure0();
    if (S.param('init_v18', '') === 'oui') return;
    App.step && App.step('Bons de commande COME INNOV et primes de panier…');
    const fiche = { nom: 'COME INNOV SARL', activite: 'Badges, matériel d’entretien des stations', adresse: 'Douala, Cameroun', telephone: '', rccm: '', niu: '' };
    const ex = S.all('prestataires').find(x => /come\s*innov/i.test(x.nom || ''));
    if (!ex) await S.insert('prestataires', Object.assign({ ordre: S.all('prestataires').length + 1 }, fiche));
    else { const up = {}; for (const k of Object.keys(fiche)) if (k !== 'nom' && U.isBlank(ex[k])) up[k] = fiche[k]; if (Object.keys(up).length) await S.update('prestataires', ex.id, up); }
    const nomP = ex ? ex.nom : fiche.nom;
    const bcs = [
      { numero: '00124082026', date_doc: '2026-08-24', objet: 'Production des badges, personnel de piste', lignes: L_AOUT, meta: { ref: 'N° ….../DC/PDG/ad/08-2026', titre: '' } },
      { numero: '00214102026', date_doc: '2026-10-14', objet: 'Matériel des stations de Yaoundé', lignes: L_OCT, meta: { ref: 'N° ….../DC/PDG/ad/10-2026', titre: 'Matériel des stations de Yaoundé' } }];
    const rows = bcs.filter(b => !S.all('prestataire_docs').some(d => String(d.numero || '').trim() === b.numero)).map(b => ({
      prestataire: nomP, type: 'Bon de commande envoyé', numero: b.numero, date_doc: b.date_doc, objet: b.objet, montant: U.sum(b.lignes.map(l => l.montant)), statut: 'Envoyé',
      lignes: JSON.stringify(b.lignes), bc: JSON.stringify(Object.assign({ avance: BC_DEF.avance, reste: BC_DEF.reste, signataire: BC_DEF.signataire, fonction: BC_DEF.fonction, lieu: 'Douala' }, b.meta)), ordre: S.all('prestataire_docs').length + 1 }));
    if (rows.length) await S.batchInsert('prestataire_docs', rows);
    // La tâche « heures sup. » devient le mémo des primes de panier
    await S.batchUpdate('taches', S.all('taches').filter(t => /heures sup/i.test(t.tache || '')).map(t => [t.id, { tache: 'Mémo des primes de panier des chauffeurs' }]));
    // Anciennes lignes « Heures sup. (week-end) » : 1 journée
    const old = S.all('personnel_suivi').filter(r => /heures sup\. \(week-end\)/i.test(r.type || '') && U.num(r.journees) === null);
    await S.batchUpdate('personnel_suivi', old.map(r => [r.id, { type: 'Prime de panier', journees: P.journees(r) }]));
    await S.setParam('init_v18', 'oui', 'Données de départ v1.8 chargées');
  };

  // ================= REGISTRE DU COURRIER =================
  const STATUTS_COUR = ['À traiter', 'En cours', 'Répondu', 'Classé'];
  const COUR_FINI = ['Répondu', 'Classé'];
  const NATURES = ['Lettre', 'Note', 'Mémo', 'Facture', 'Convocation', 'Invitation', 'Mise en demeure', 'Courrier administratif', 'Colis', 'Email imprimé', 'Autre'];
  P.courNumero = function (sens, iso) {
    const y = (iso || U.iso(today())).slice(0, 4), pre = (sens === 'Départ' ? 'D' : 'A') + '-' + y + '-';
    let max = 0;
    for (const r of S.all('courrier')) if (String(r.numero || '').startsWith(pre)) max = Math.max(max, Number(String(r.numero).slice(pre.length)) || 0);
    return pre + String(max + 1).padStart(3, '0');
  };
  P.courTab = 'Arrivée';
  CFG.courrier = (C, sens) => ({
    id: 'courrier-' + (sens === 'Départ' ? 'd' : 'a'), table: 'courrier', title: sens === 'Départ' ? 'Courrier départ' : 'Courrier arrivée',
    rows: () => C.courrier.filter(o => (o.row.sens || 'Arrivée') === sens).sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || '')) || String(b.row.numero || '').localeCompare(String(a.row.numero || ''))),
    statusKey: o => o.row.statut, statusLabel: 'Tous les statuts',
    newRow: () => ({ sens, date: U.iso(today()), numero: P.courNumero(sens), statut: sens === 'Départ' ? 'Envoyé' : 'À traiter', ordre: S.all('courrier').length + 1 }),
    rowClass: o => (o.etat === 'EN RETARD' ? 'row-red' : ''),
    onEdit: (o, k, v) => (k === 'date' && !o.id ? { numero: P.courNumero(sens, v) } : null),
    help: sens === 'Départ' ? 'Si ce courrier répond à un courrier arrivé, choisis-le dans « Répond au N° » : l’arrivée passe seule à « Répondu ».' : 'Le délai de réponse met le courrier dans les urgences. Le trombone garde le scan.',
    columns: [
      { key: 'numero', label: 'N° d’ordre', cellCls: 'nowrap strong' },
      { key: 'date', label: sens === 'Départ' ? 'Envoyé le' : 'Reçu le', type: 'date' },
      { key: 'correspondant', label: sens === 'Départ' ? 'Destinataire' : 'Expéditeur', width: 180, cellCls: 'strong' },
      { key: 'reference', label: 'Réf. du courrier', cellCls: 'nowrap' },
      { key: 'nature', label: 'Nature', options: NATURES },
      { key: 'objet', label: 'Objet', type: 'longtext', width: 240 },
      sens === 'Départ' ? { key: 'reponse_a', label: 'Répond au N°', options: () => [''].concat(S.all('courrier').filter(r => (r.sens || 'Arrivée') === 'Arrivée').sort((a, b) => String(b.numero).localeCompare(String(a.numero))).map(r => r.numero).filter(Boolean)) }
        : { key: 'imputation', label: 'Imputé à', width: 130 },
      sens === 'Départ' ? { key: 'signataire', label: 'Signé par' } : { key: 'delai', label: 'Répondre avant le', type: 'date' },
      { key: 'statut', label: 'Statut', options: sens === 'Départ' ? ['Envoyé', 'Reçu', 'Classé'] : STATUTS_COUR },
      { key: 'etat', label: 'Délai', calc: true, status: true, get: o => o.etat },
      sens === 'Départ' ? { key: 'mode', label: 'Envoyé par', options: ['Coursier', 'Poste', 'Email', 'Main propre', 'DHL', 'Autre'] } : { key: 'date_reponse', label: 'Répondu le', type: 'date' },
      { key: 'note', label: 'Suite donnée, note', type: 'longtext', width: 200 }
    ]
  });
  P.courrier = function (el, C) {
    const cfgA = CFG.courrier(C, 'Arrivée'), cfgD = CFG.courrier(C, 'Départ');
    const A = C.courrier.filter(o => (o.row.sens || 'Arrivée') === 'Arrivée'), D = C.courrier.filter(o => o.row.sens === 'Départ');
    const mois = U.iso(today()).slice(0, 7);
    P.head(el, 'Registre du courrier', 'Courrier arrivée et départ, numéroté tout seul (A-2026-001, D-2026-001). Un départ qui répond à une arrivée la marque « Répondu ».', [
      { label: '＋ Courrier arrivé', primary: true, run: () => { P.courTab = 'Arrivée'; App.render(); addBtn(cfgA.id); } },
      { label: '＋ Courrier départ', run: () => { P.courTab = 'Départ'; App.render(); addBtn(cfgD.id); } },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: cfgA, sheet: 'Arrivée' }, { cfg: cfgD, sheet: 'Départ' }], 'Registre du courrier') }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Courrier à traiter', value: A.filter(o => !COUR_FINI.includes(o.row.statut)).length, sub: 'arrivées sans réponse', tone: A.some(o => !COUR_FINI.includes(o.row.statut)) ? 'orange' : 'green' }),
      UI.kpi({ label: 'Réponses en retard', value: A.filter(o => o.etat === 'EN RETARD').length, tone: A.some(o => o.etat === 'EN RETARD') ? 'red' : 'green' }),
      UI.kpi({ label: 'Arrivées ce mois', value: A.filter(o => String(o.row.date || '').startsWith(mois)).length, sub: P.moisLabel(mois) }),
      UI.kpi({ label: 'Départs ce mois', value: D.filter(o => String(o.row.date || '').startsWith(mois)).length, sub: P.moisLabel(mois) })
    ].join('');
    const bar = P.section(el, 'tabs');
    bar.innerHTML = [['Arrivée', 'Arrivée (' + A.length + ')'], ['Départ', 'Départ (' + D.length + ')']].map(([id, l]) => `<button class="tab ${P.courTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.courTab = b.dataset.tab; App.render(); });
    UI.grid(P.section(el, 'tab-body'), P.courTab === 'Départ' ? cfgD : cfgA);
  };
  // Un départ « Répond au N° » marque l’arrivée comme répondue
  S.onChange && S.onChange(() => {
    if (App.locked || P._courSync) return;
    const arr = S.all('courrier').filter(r => (r.sens || 'Arrivée') === 'Arrivée');
    const todo = [];
    for (const d of S.all('courrier').filter(r => r.sens === 'Départ' && r.reponse_a)) {
      const a = arr.find(x => x.numero === d.reponse_a);
      if (a && !COUR_FINI.includes(a.statut)) todo.push([a.id, { statut: 'Répondu', date_reponse: a.date_reponse || d.date || U.iso(today()) }]);
    }
    if (todo.length) { P._courSync = true; Promise.all(todo.map(([id, row]) => S.update('courrier', id, row))).finally(() => { P._courSync = false; }); }
  });

  // ================= AGENDA DU PDG =================
  const TYPES_AG = ['Réunion', 'Rendez-vous', 'Voyage', 'Mission', 'Cérémonie', 'Audience', 'Appel', 'Repas', 'Personnel', 'Autre'];
  const STATUTS_AG = ['Prévu', 'Confirmé', 'Reporté', 'Annulé', 'Fait'];
  P.agWeek = null;
  CFG.agenda = C => ({
    id: 'agenda', table: 'agenda', title: 'Rendez-vous du PDG',
    rows: () => C.agenda.slice().sort((a, b) => String(a.row.date || '').localeCompare(String(b.row.date || '')) || String(a.row.heure || '').localeCompare(String(b.row.heure || ''))),
    statusKey: o => o.quand, statusLabel: 'Toutes les dates',
    newRow: () => ({ date: U.iso(today()), statut: 'Prévu', type: 'Rendez-vous', ordre: S.all('agenda').length + 1 }),
    rowClass: o => (o.quand === 'Passé' ? 'row-grey' : (o.quand === 'Aujourd’hui' ? 'row-orange' : '')),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'heure', label: 'Heure', cellCls: 'nowrap' },
      { key: 'fin', label: 'Fin', cellCls: 'nowrap' },
      { key: 'titre', label: 'Objet', width: 220, cellCls: 'strong' },
      { key: 'type', label: 'Type', options: TYPES_AG },
      { key: 'lieu', label: 'Lieu', width: 150 },
      { key: 'participants', label: 'Avec', width: 160 },
      { key: 'statut', label: 'Statut', options: STATUTS_AG },
      { key: 'quand', label: 'Quand', calc: true, status: true, get: o => o.quand },
      { key: 'chauffeur', label: 'Chauffeur', options: () => [''].concat(P.chauffeurs ? P.chauffeurs().map(r => r.nom) : []) },
      { key: 'note', label: 'À préparer, note', type: 'longtext', width: 200 }
    ]
  });
  const mondayOf = d => d - (U.weekdayMon(d) - 1);
  P.agenda = function (el, C) {
    const cfg = CFG.agenda(C);
    const T = today();
    const w0 = P.agWeek ?? mondayOf(T);
    P.head(el, 'Agenda du PDG', 'Réunions, rendez-vous, voyages. La veille et le jour même, le rendez-vous passe dans les urgences.', [
      { label: '＋ Rendez-vous', primary: true, run: () => addBtn('agenda') },
      { label: '🖨 Imprimer la semaine', run: () => { const n = el.querySelector('.ag-week') || document.querySelector('#main .ag-week'); if (!n) return UI.toast('Ouvre l’onglet de la semaine pour l’imprimer.'); UI.printNode('Agenda du PDG · semaine du ' + U.fmtDate(U.iso(w0)), n); } },
      { label: 'Exporter (Excel)', run: () => Exporter.grid(cfg, 'Agenda du PDG') }
    ]);
    const act = C.agenda.filter(o => !['Annulé', 'Reporté'].includes(o.row.statut));
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Aujourd’hui', value: act.filter(o => dn(o.row.date) === T).length, sub: 'rendez-vous', tone: act.some(o => dn(o.row.date) === T) ? 'orange' : '' }),
      UI.kpi({ label: 'Demain', value: act.filter(o => dn(o.row.date) === T + 1).length, sub: 'rendez-vous' }),
      UI.kpi({ label: 'Cette semaine', value: act.filter(o => { const d = dn(o.row.date); return d !== null && d >= mondayOf(T) && d < mondayOf(T) + 7; }).length }),
      UI.kpi({ label: 'À confirmer', value: act.filter(o => o.row.statut === 'Prévu' && dn(o.row.date) >= T).length, sub: 'statut « Prévu »' })
    ].join('');
    const c = P.card(P.section(el, 'ag-week'), '');
    const days = [...Array(7)].map((_, i) => w0 + i);
    c.innerHTML = `<div class="toolbar"><button class="btn" data-w="-7" title="Semaine précédente">${UI.lu('chevron-left')}</button><button class="btn" data-w="0">Cette semaine</button><button class="btn" data-w="7" title="Semaine suivante">${UI.lu('chevron-right')}</button><b class="ag-title">Semaine du ${U.fmtDate(U.iso(w0))} au ${U.fmtDate(U.iso(w0 + 6))}</b></div>
      <div class="ag-grid">${days.map(d => {
        const evs = C.agenda.filter(o => dn(o.row.date) === d).sort((a, b) => String(a.row.heure || '').localeCompare(String(b.row.heure || '')));
        return `<div class="ag-day ${d === T ? 'today' : ''} ${U.weekdayMon(d) > 5 ? 'we' : ''}"><div class="ag-dh"><b>${U.JOURS[U.weekday(d)]}</b> ${U.ymd(d).d} ${U.MOIS_COURT[U.ymd(d).m - 1]}</div>${evs.map(o => `<div class="ag-ev ${UI.tone(o.row.statut) || ''} ${['Annulé', 'Reporté'].includes(o.row.statut) ? 'off' : ''}" data-ag="${o.id}" title="${esc([o.row.titre, o.row.lieu, o.row.participants, o.row.statut].filter(Boolean).join(' · '))}"><span class="ag-h">${esc(o.row.heure || '')}${o.row.fin ? '–' + esc(o.row.fin) : ''}</span> <b>${esc(o.row.titre || '')}</b>${o.row.lieu ? `<small>${UI.lu('map-pin')} ${esc(o.row.lieu)}</small>` : ''}</div>`).join('')}<button class="ag-add" data-day="${U.iso(d)}" title="Ajouter ce jour-là">${UI.lu('plus')}</button></div>`;
      }).join('')}</div>`;
    c.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const n = Number(b.dataset.w); P.agWeek = n ? w0 + n : null; App.render(); });
    c.querySelectorAll('[data-ag]').forEach(x => x.onclick = () => { UI.highlight = { table: 'agenda', id: Number(x.dataset.ag), scroll: true }; App.render(); });
    c.querySelectorAll('[data-day]').forEach(b => b.onclick = async () => {
      const g = CFG.agenda(C); const day = b.dataset.day; const nr = g.newRow; g.newRow = () => Object.assign(nr(), { date: day });
      const r = await S.undoable('Rendez-vous ajouté', () => UI.addForm(g, g.columns.filter(x => !x.calc)));
      if (r) App.render();
    });
    UI.grid(P.section(el, ''), cfg);
  };

  // ================= CARBURANT ET ENTRETIEN =================
  const TYPES_ENT = ['Vidange', 'Pneus', 'Freins', 'Batterie', 'Révision', 'Réparation', 'Climatisation', 'Lavage', 'Contrôle', 'Autre'];
  P.vehNames = () => S.all('vehicules').map(v => v.nom).filter(Boolean);
  P.carbTab = 'synthese';
  CFG.carburant = C => ({
    id: 'carburant', table: 'carburant', title: 'Bons et pleins de carburant',
    rows: () => C.carburant.slice().sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || ''))),
    statusKey: o => o.row.vehicule, statusLabel: 'Tous les véhicules',
    newRow: () => ({ date: U.iso(today()), ordre: S.all('carburant').length + 1 }),
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'vehicule', label: 'Véhicule', width: 160, cellCls: 'strong', options: () => P.vehNames() },
      { key: 'chauffeur', label: 'Chauffeur', options: () => [''].concat(P.chauffeurs ? P.chauffeurs().map(r => r.nom) : []) },
      { key: 'litres', label: 'Litres', type: 'number', dec: 1 },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
      { key: 'prix', label: 'Prix du litre', calc: true, type: 'int', get: o => (U.num(o.row.litres) && U.num(o.row.montant) ? Math.round(o.row.montant / o.row.litres) : '') },
      { key: 'km', label: 'Kilométrage', type: 'int' },
      { key: 'station', label: 'Station', width: 140 },
      { key: 'bon', label: 'N° bon ou carte', cellCls: 'nowrap' },
      { key: 'note', label: 'Note (mission…)', type: 'longtext', width: 180 }
    ]
  });
  CFG.entretien = C => ({
    id: 'entretien', table: 'entretien', title: 'Entretiens et réparations',
    rows: () => C.entretien.slice().sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || ''))),
    statusKey: o => o.row.type, statusLabel: 'Tous les types',
    newRow: () => ({ date: U.iso(today()), type: 'Vidange', ordre: S.all('entretien').length + 1 }),
    onEdit: (o, k, v) => {
      if (k === 'km' && /vidange/i.test(o.row.type || '') && U.num(v) && U.isBlank(o.row.prochain_km)) return { prochain_km: U.num(v) + S.paramNum('vidange_km', 5000) };
      if (k === 'date' && /vidange/i.test(o.row.type || '') && U.isBlank(o.row.prochaine_date) && dn(v) !== null) return { prochaine_date: U.iso(U.edate(dn(v), S.paramNum('vidange_mois', 6))) };
      return null;
    },
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'vehicule', label: 'Véhicule', width: 160, cellCls: 'strong', options: () => P.vehNames() },
      { key: 'type', label: 'Type', options: TYPES_ENT },
      { key: 'garage', label: 'Garage', width: 140 },
      { key: 'km', label: 'Kilométrage', type: 'int' },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
      { key: 'prochain_km', label: 'Prochaine au km', type: 'int' },
      { key: 'prochaine_date', label: 'Prochaine le', type: 'date' },
      { key: 'etat', label: 'Prochaine', calc: true, status: true, get: o => o.etat },
      { key: 'note', label: 'Travaux, pièces', type: 'longtext', width: 200 }
    ]
  });
  P.vehSynthese = function (C, annee) {
    const an = String(annee);
    return P.vehNames().map(v => {
      const pl = S.all('carburant').filter(r => r.vehicule === v);
      const plA = pl.filter(r => String(r.date || '').startsWith(an));
      const kms = pl.filter(r => U.num(r.km)).sort((a, b) => U.num(a.km) - U.num(b.km));
      let conso = null;
      if (kms.length >= 2) { const d = U.num(kms[kms.length - 1].km) - U.num(kms[0].km); const lit = U.sum(kms.slice(1).map(r => r.litres)); if (d > 0 && lit) conso = lit / d * 100; }
      const ent = S.all('entretien').filter(r => r.vehicule === v);
      const lastKm = Math.max(0, ...pl.concat(ent).map(r => U.n0(r.km)));
      const alerte = (C.entretien || []).find(o => o.row.vehicule === v && (o.etat === 'VIDANGE' || o.etat === 'bientôt'));
      return { v, litres: U.sum(plA.map(r => r.litres)), carb: U.sum(plA.map(r => r.montant)), ent: U.sum(ent.filter(r => String(r.date || '').startsWith(an)).map(r => r.montant)), conso, lastKm, alerte };
    });
  };
  P.carburant = function (el, C) {
    const cfgC = CFG.carburant(C), cfgE = CFG.entretien(C);
    const an = U.ymd(today()).y, mois = U.iso(today()).slice(0, 7);
    const syn = P.vehSynthese(C, an);
    P.head(el, 'Entretien Véhicules', 'Pleins de carburant, vidanges et réparations par véhicule. La prochaine vidange (date ou kilométrage) passe dans les urgences.', [
      { label: '＋ Plein de carburant', primary: true, run: () => { P.carbTab = 'carburant'; App.render(); addBtn('carburant'); } },
      { label: '＋ Entretien', run: () => { P.carbTab = 'entretien'; App.render(); addBtn('entretien'); } },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: cfgC, sheet: 'Carburant' }, { cfg: cfgE, sheet: 'Entretien' }], 'Carburant et entretien') }
    ]);
    const cm = S.all('carburant').filter(r => String(r.date || '').startsWith(mois));
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Carburant ' + P.moisLabel(mois), value: U.fmtNum(U.sum(cm.map(r => r.montant))), sub: U.fmtNum(U.sum(cm.map(r => r.litres)), 0) + ' litres' }),
      UI.kpi({ label: 'Carburant ' + an, value: U.fmtNum(U.sum(syn.map(s => s.carb))), sub: 'FCFA' }),
      UI.kpi({ label: 'Entretien ' + an, value: U.fmtNum(U.sum(syn.map(s => s.ent))), sub: 'FCFA' }),
      UI.kpi({ label: 'Vidanges à faire', value: (C.entretien || []).filter(o => o.etat === 'VIDANGE').length, sub: (C.entretien || []).filter(o => o.etat === 'bientôt').length + ' bientôt', tone: (C.entretien || []).some(o => o.etat === 'VIDANGE') ? 'red' : ((C.entretien || []).some(o => o.etat === 'bientôt') ? 'orange' : 'green') })
    ].join('');
    const bar = P.section(el, 'tabs');
    bar.innerHTML = [['synthese', 'Par véhicule'], ['carburant', 'Carburant (' + C.carburant.length + ')'], ['entretien', 'Entretien (' + C.entretien.length + ')']].map(([id, l]) => `<button class="tab ${P.carbTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.carbTab = b.dataset.tab; App.render(); });
    const box = P.section(el, 'tab-body');
    if (P.carbTab === 'carburant') UI.grid(box, cfgC);
    else if (P.carbTab === 'entretien') UI.grid(box, cfgE);
    else {
      const c = P.card(box, 'Synthèse ' + an + ' par véhicule');
      c.innerHTML = syn.length ? `<table class="evlist"><thead><tr><th>Véhicule</th><th class="num">Litres</th><th class="num">Carburant (FCFA)</th><th class="num">L/100 km</th><th class="num">Entretien (FCFA)</th><th class="num">Dernier km</th><th>Prochaine vidange</th></tr></thead><tbody>${syn.map(s => `<tr><td><b>${esc(s.v)}</b></td><td class="num">${s.litres ? U.fmtNum(s.litres, 0) : ''}</td><td class="num">${s.carb ? U.fmtNum(s.carb) : ''}</td><td class="num">${s.conso ? U.fmtNum(s.conso, 1) : ''}</td><td class="num">${s.ent ? U.fmtNum(s.ent) : ''}</td><td class="num">${s.lastKm ? U.fmtNum(s.lastKm) : ''}</td><td>${s.alerte ? `<span class="pill ${s.alerte.etat === 'VIDANGE' ? 'red' : 'orange'}">${esc(s.alerte.txt)}</span>` : ''}</td></tr>`).join('')}
        <tr class="tot"><td>Total</td><td class="num">${U.fmtNum(U.sum(syn.map(s => s.litres)), 0)}</td><td class="num">${U.fmtNum(U.sum(syn.map(s => s.carb)))}</td><td></td><td class="num">${U.fmtNum(U.sum(syn.map(s => s.ent)))}</td><td></td><td></td></tr></tbody></table>
        <p class="help">L/100 km : litres entre le premier et le dernier plein qui ont un kilométrage. Une vidange enregistrée propose seule la suivante (+${U.fmtNum(S.paramNum('vidange_km', 5000))} km ou ${S.paramNum('vidange_mois', 6)} mois, réglable dans Paramètres).</p>`
        : '<p class="muted">Aucun véhicule : ajoute-les dans Parc automobile.</p>';
    }
  };

  // ================= CALCULS ET URGENCES =================
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0(C, ev, T, X);
    C.courrier = S.all('courrier').map(r => {
      const d = dn(r.delai);
      const arr = (r.sens || 'Arrivée') === 'Arrivée';
      const fini = COUR_FINI.includes(r.statut) || !arr;
      const etat = fini ? (arr ? 'OK' : '') : (d === null ? '' : (d < T ? 'EN RETARD' : (d - T <= X.jUrg ? 'bientôt' : 'à suivre')));
      if (arr && !fini && d !== null && d - T <= X.horizon) ev({ date: d, quoi: 'Répondre au courrier ' + (r.numero || '') + ' · ' + (r.correspondant || '') + (r.objet ? ' : ' + String(r.objet).slice(0, 60) : ''), statut: d < T ? 'EN RETARD' : 'à suivre', sujet: 'Courrier', page: 'courrier', table: 'courrier', rowId: r.id, ord: 130, bloc: 1 });
      return { row: r, id: r.id, etat };
    });
    C.agenda = S.all('agenda').map(r => {
      const d = dn(r.date);
      const quand = d === null ? '' : (d < T ? 'Passé' : (d === T ? 'Aujourd’hui' : (d === T + 1 ? 'Demain' : (d < mondayOf(T) + 7 ? 'Cette semaine' : 'Plus tard'))));
      if (d !== null && (d === T || d === T + 1) && !['Annulé', 'Reporté', 'Fait'].includes(r.statut)) ev({ date: d, quoi: 'Agenda du PDG · ' + (r.heure ? r.heure + ' ' : '') + (r.titre || '') + (r.lieu ? ' (' + r.lieu + ')' : ''), statut: d === T ? 'aujourd’hui' : 'demain', sujet: 'Agenda du PDG', page: 'agenda', table: 'agenda', rowId: r.id, ord: 131, bloc: 1 });
      return { row: r, id: r.id, quand };
    });
    C.carburant = S.all('carburant').map(r => ({ row: r, id: r.id }));
    const kmMax = {};
    for (const r of S.all('carburant').concat(S.all('entretien'))) if (r.vehicule && U.num(r.km)) kmMax[r.vehicule] = Math.max(kmMax[r.vehicule] || 0, U.num(r.km));
    const ents = S.all('entretien');
    C.entretien = ents.map(r => {
      // Seule la dernière opération du même type et du même véhicule donne une alerte
      const later = ents.some(x => x !== r && x.vehicule === r.vehicule && x.type === r.type && String(x.date || '') > String(r.date || ''));
      const pd = dn(r.prochaine_date), pk = U.num(r.prochain_km), km = kmMax[r.vehicule] || 0;
      let etat = '', txt = '';
      if (!later && (pd !== null || pk)) {
        const parDate = pd !== null && pd < T, parKm = pk && km >= pk;
        const bientotDate = pd !== null && pd - T <= X.jUrg * 2, bientotKm = pk && km >= pk - 500;
        etat = parDate || parKm ? 'VIDANGE' : (bientotDate || bientotKm ? 'bientôt' : 'OK');
        txt = (r.type || 'Entretien') + (pd !== null ? ' le ' + U.fmtDate(r.prochaine_date) : '') + (pk ? (pd !== null ? ' ou ' : ' à ') + U.fmtNum(pk) + ' km' : '');
        if (etat !== 'OK') ev({ date: pd ?? T, quoi: (r.type || 'Entretien') + ' à faire · ' + (r.vehicule || '') + (pk ? ' (' + U.fmtNum(pk) + ' km, compteur ' + U.fmtNum(km) + ')' : ''), statut: etat === 'VIDANGE' ? 'EN RETARD' : 'bientôt', sujet: 'Parc automobile', page: 'carburant', table: 'entretien', rowId: r.id, ord: 132, bloc: 2 });
      }
      if (etat === 'VIDANGE' && !/vidange/i.test(r.type || '')) etat = 'EN RETARD';
      return { row: r, id: r.id, etat, txt };
    });
  };
  if (L.PARAMS) {
    const add = p => { if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
    add({ cle: 'vidange_km', libelle: 'Vidange : tous les (km)', def: 5000, type: 'number', aide: 'Propose le kilométrage de la vidange suivante' });
    add({ cle: 'vidange_mois', libelle: 'Vidange : au plus tard tous les (mois)', def: 6, type: 'number' });
    add({ cle: 'verrou_minutes', libelle: 'Verrouiller après (minutes sans rien toucher, 0 = jamais)', def: 10, type: 'number', aide: 'Seulement si le mot de passe est en place' });
  }

  // ================= RAPPORT DU MOIS =================
  P.rapMois = null;
  P.rapport = function (el, C) {
    const mois = P.rapMois || U.iso(today()).slice(0, 7);
    const inM = v => String(v || '').startsWith(mois);
    const lab = P.moisLabel(mois);
    P.head(el, 'Rapport du mois', 'Ce qui s’est passé dans le mois, prêt à imprimer pour le PDG ou pour ton propre suivi.', [
      { label: '🖨 Imprimer le rapport', primary: true, run: () => UI.printNode('Rapport d’activité · ' + lab, el.querySelector('.rap')) }
    ]);
    const tb = P.section(el, '');
    tb.innerHTML = `<div class="toolbar"><label>Mois : <input type="month" id="rapm" value="${mois}"></label></div>`;
    tb.querySelector('#rapm').onchange = e => { P.rapMois = e.target.value || null; App.render(); };
    const r = P.section(el, 'rap');
    const docs = S.all('prestataire_docs').filter(d => inM(d.date_doc));
    const bcs = docs.filter(d => /commande/i.test(d.type || ''));
    const fac = docs.filter(d => /facture/i.test(d.type || ''));
    const cour = S.all('courrier').filter(x => inM(x.date));
    const ag = S.all('agenda').filter(x => inM(x.date) && x.statut !== 'Annulé');
    const carb = S.all('carburant').filter(x => inM(x.date));
    const ent = S.all('entretien').filter(x => inM(x.date));
    const pan = P.hsSynthese ? P.hsSynthese(mois) : [];
    const pers = S.all('personnel_suivi').filter(x => inM(x.date) && !/panier|heures sup/i.test(x.type || ''));
    const prio = S.all('priorites').filter(x => inM(x.fait_le));
    const urg = (C.events || []).filter(e => e.statut === 'EN RETARD');
    const row = (k, v, s) => `<tr><td>${esc(k)}</td><td class="num"><b>${v}</b></td><td>${s || ''}</td></tr>`;
    const list = (title, items) => items.length ? `<h3>${esc(title)}</h3><ul class="rap-l">${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
    r.innerHTML = `<div class="card"><div class="card-b">
      <h2 class="rap-t">Rapport d’activité · ${esc(lab)}</h2>
      <p class="muted">Attaché de direction · Moyens généraux et relations publiques · édité le ${U.fmtDate(U.iso(today()))}</p>
      <table class="evlist rap-s"><thead><tr><th>Sujet</th><th class="num">Nombre</th><th>Détail</th></tr></thead><tbody>
        ${row('Bons de commande émis', bcs.length, esc(money(U.sum(bcs.map(d => d.montant)))))}
        ${row('Factures reçues', fac.length, esc(money(U.sum(fac.map(d => d.montant)))))}
        ${row('Courrier arrivé', cour.filter(x => (x.sens || 'Arrivée') === 'Arrivée').length, cour.filter(x => (x.sens || 'Arrivée') === 'Arrivée' && !COUR_FINI.includes(x.statut)).length + ' sans réponse')}
        ${row('Courrier départ', cour.filter(x => x.sens === 'Départ').length, '')}
        ${row('Rendez-vous du PDG', ag.length, ag.filter(x => x.statut === 'Fait').length + ' faits')}
        ${row('Carburant', U.fmtNum(U.sum(carb.map(x => x.montant))) + ' FCFA', U.fmtNum(U.sum(carb.map(x => x.litres)), 0) + ' litres, ' + carb.length + ' plein(s)')}
        ${P.etatDotations && P.etatDotations(mois).L.length ? row('Dotations carburant (coupons + espèces)', U.fmtNum(P.etatDotations(mois).distribue) + ' FCFA', 'coupons ' + U.fmtNum(P.etatDotations(mois).cou) + ' · espèces ' + U.fmtNum(P.etatDotations(mois).esp) + ' · écart ' + U.fmtNum(P.etatDotations(mois).ecart)) : ''}
        ${S.all('flotte_factures').some(h => h.mois === mois) ? row('Recharges de la flotte Orange', U.fmtNum(U.sum(S.all('flotte').filter(r => r.credit_mois === mois).map(r => r.credit))) + ' FCFA', S.all('flotte').filter(r => r.credit_mois === mois).length + ' numéros de la flotte') : ''}
        ${row('Entretien des véhicules', ent.length, esc(money(U.sum(ent.map(x => x.montant)))))}
        ${row('Primes de panier des chauffeurs', (P.fmtTotal ? P.fmtTotal(U.sum(pan.map(s => s.total))) : U.sum(pan.map(s => s.total))) + ' j', pan.filter(s => s.total).map(s => esc(s.nom) + ' ' + P.fmtTotal(s.total)).join(', '))}
        ${row('Congés, absences, avances', pers.length, '')}
        ${row('Priorités réglées', prio.length, '')}
        ${row('Urgences en retard ce jour', urg.length, '')}
      </tbody></table>
      ${list('Bons de commande', bcs.map(d => `N°${esc(d.numero || '')} · ${esc(d.prestataire || '')} · ${esc(d.objet || '')} · ${esc(money(d.montant))}`))}
      ${list('Courrier arrivé', cour.filter(x => (x.sens || 'Arrivée') === 'Arrivée').map(x => `${esc(x.numero || '')} · ${esc(x.correspondant || '')} · ${esc(x.objet || '')} · <i>${esc(x.statut || '')}</i>`))}
      ${list('Agenda du PDG', ag.sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => `${U.fmtDate(x.date)} ${esc(x.heure || '')} · ${esc(x.titre || '')}${x.lieu ? ' · ' + esc(x.lieu) : ''}`))}
      ${list('Entretiens', ent.map(x => `${U.fmtDate(x.date)} · ${esc(x.vehicule || '')} · ${esc(x.type || '')} · ${esc(money(x.montant))}`))}
      ${list('Priorités réglées', prio.map(x => `${esc(x.tache || '')} (${U.fmtDate(x.fait_le)})`))}
      ${list('Toujours en retard', urg.slice(0, 25).map(e => esc(e.quoi)))}
    </div></div>`;
  };

  // ================= MENU, RECHERCHE, CRÉER, RACCOURCIS, BADGES =================
  const grp = n => App.MENU.find(g => g.group === n);
  const ins = (g, after, item) => { const gg = grp(g); if (!gg || gg.items.some(i => i[0] === item[0])) return; const k = gg.items.findIndex(i => i[0] === after); gg.items.splice(k < 0 ? gg.items.length : k + 1, 0, item); };
  ins('Moyens généraux', 'parc', ['carburant', 'Entretien Véhicules', 'fuel']);
  ins('Moyens généraux', 'flotte', ['courrier', 'Courrier', 'mail']);
  ins('PDG', null, ['agenda', 'Agenda du PDG', 'calendar-clock']);
  { const g = grp('PDG'); if (g) { const a = g.items.findIndex(i => i[0] === 'agenda'); if (a > 0) g.items.unshift(g.items.splice(a, 1)[0]); } }
  ins('Pilotage', 'indicateurs', ['rapport', 'Rapport du mois', 'file-chart-column-increasing']);
  ins('Système', 'parametres', ['securite', 'Utilisateurs et sécurité', 'shield-check']);

  const idx0 = App.searchIndex;
  App.searchIndex = function () {
    const idx = idx0(), C = App.C;
    const add = (label, detail, page, table, id, extra) => { if (!U.isBlank(label)) idx.push({ label: String(label), detail: detail || '', page, table, id, txt: U.norm(label + ' ' + (detail || '') + ' ' + (extra || '')) }); };
    for (const o of C.courrier || []) add((o.row.numero || '') + ' · ' + (o.row.correspondant || ''), 'Courrier ' + ((o.row.sens || 'Arrivée') === 'Arrivée' ? 'arrivé' : 'départ') + ' · ' + [U.fmtDate(o.row.date), o.row.objet, o.row.statut].filter(Boolean).join(' · '), 'courrier', 'courrier', o.id, [o.row.reference, o.row.imputation, o.row.note, o.row.nature].join(' '));
    for (const o of C.agenda || []) add(o.row.titre, 'Agenda du PDG · ' + [U.fmtDate(o.row.date), o.row.heure, o.row.lieu, o.row.statut].filter(Boolean).join(' · '), 'agenda', 'agenda', o.id, [o.row.participants, o.row.note, o.row.type].join(' '));
    for (const o of C.entretien || []) add((o.row.type || 'Entretien') + ' · ' + (o.row.vehicule || ''), 'Entretien · ' + [U.fmtDate(o.row.date), o.row.garage, money(o.row.montant)].filter(Boolean).join(' · '), 'carburant', 'entretien', o.id, o.row.note);
    for (const d of S.all('prestataire_docs').filter(x => x.lignes)) { const l = parseJ(d.lignes) || []; add('BC N°' + (d.numero || '') + ' · ' + (d.prestataire || ''), 'Bon de commande · ' + l.map(x => x.lib).slice(0, 4).join(', '), 'prestataires', 'prestataire_docs', d.id, l.map(x => x.lib).join(' ')); }
    return idx;
  };
  const go0 = App.go;
  App.go = function (page, hl) {
    if (hl && hl.table === 'courrier') { const r = S.get('courrier', hl.id); if (r) P.courTab = r.sens === 'Départ' ? 'Départ' : 'Arrivée'; }
    if (hl && hl.table === 'entretien') P.carbTab = 'entretien';
    if (hl && hl.table === 'carburant') P.carbTab = 'carburant';
    if (hl && hl.table === 'agenda') { const r = S.get('agenda', hl.id); if (r && dn(r.date) !== null) P.agWeek = mondayOf(dn(r.date)); }
    return go0.call(App, page, hl);
  };
  const IC18 = [[/^dus\b|^dû/i, 'hand-coins'], [/crédit orange/i, 'coins'], [/coupons|dotation|écart du mois|espèces/i, 'ticket'], [/courrier|réponses/i, 'mail'], [/arrivées/i, 'inbox'], [/départs/i, 'send'], [/aujourd|demain|semaine|confirmer/i, 'calendar-clock'], [/carburant/i, 'fuel'], [/entretien|vidange/i, 'wrench'], [/compte|utilisateur/i, 'users-round']];
  const icFor0 = UI.icFor;
  UI.icFor = l => { for (const [re, n] of IC18) if (re.test(l)) return n; return icFor0(l); };
  if (App.CREER) {
    const g = n => App.CREER.find(x => x[0] === n);
    const moy = g('Moyens généraux');
    if (moy) {
      const i = moy[1].findIndex(x => /BC envoyé/.test(x[0]));
      moy[1].splice(i < 0 ? 0 : i, 0, ['Bon de commande (à imprimer)', 'file-text', () => P.creerBC()]);
      moy[1].push(['Courrier arrivé', 'inbox', () => { P.courTab = 'Arrivée'; App.go('courrier'); addBtn('courrier-a'); }],
        ['Courrier départ', 'send', () => { P.courTab = 'Départ'; App.go('courrier'); addBtn('courrier-d'); }],
        ['Plein de carburant', 'fuel', () => { P.carbTab = 'carburant'; App.go('carburant'); addBtn('carburant'); }],
        ['Entretien ou vidange', 'wrench', () => { P.carbTab = 'entretien'; App.go('carburant'); addBtn('entretien'); }]);
    }
    const pdg = g('PDG');
    if (pdg) pdg[1].unshift(['Rendez-vous du PDG', 'calendar-plus', () => { App.go('agenda'); addBtn('agenda'); }]);
  }
  if (App.ALT) {
    Object.assign(App.ALT, { j: 'courrier', n: 'agenda', z: 'carburant', o: 'rapport' });
    if (App.RACCOURCIS && App.RACCOURCIS[2]) App.RACCOURCIS[2][1] = Object.keys(App.ALT).map(k => ['Alt + ' + k.toUpperCase(), App.title(App.ALT[k])]);
    if (App.RACCOURCIS && App.RACCOURCIS[0] && Array.isArray(App.RACCOURCIS[0][1])) App.RACCOURCIS[0][1].push(['Ctrl + L', 'Verrouiller le logiciel (si mot de passe)']);
  }
  const badge0 = App.badge;
  App.badge = function (id, C) {
    if (id === 'courrier') { const n = (C.courrier || []).filter(o => o.etat === 'EN RETARD').length; return [n, 'red']; }
    if (id === 'agenda') { const n = (C.agenda || []).filter(o => o.quand === 'Aujourd’hui' && !['Annulé', 'Reporté'].includes(o.row.statut)).length; return [n, 'orange']; }
    if (id === 'carburant') { const n = (C.entretien || []).filter(o => o.etat === 'VIDANGE').length; return [n, 'red']; }
    return badge0(id, C);
  };
  const lab0 = P.doneLabel, run0 = P.doneRun;
  P.doneLabel = e => (e.ord === 130 ? '✓ Répondu' : (e.ord === 131 ? '✓ Fait' : (e.ord === 132 ? '✓ Fait aujourd’hui' : lab0(e))));
  P.doneRun = async e => {
    if (e.ord === 130) return S.update('courrier', e.rowId, { statut: 'Répondu', date_reponse: U.iso(today()) });
    if (e.ord === 131) return S.update('agenda', e.rowId, { statut: 'Fait' });
    if (e.ord === 132) {
      const r = S.get('entretien', e.rowId); if (!r) return;
      const res = await UI.modal('Entretien fait', UI.formHtml([{ key: 'km', label: 'Kilométrage du jour', type: 'number', value: '' }, { key: 'montant', label: 'Montant (FCFA)', type: 'money', value: '' }, { key: 'garage', label: 'Garage', type: 'text', value: r.garage || '' }]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
      if (!res) return;
      const km = U.num(res.km);
      const row = { date: U.iso(today()), vehicule: r.vehicule, type: r.type, garage: res.garage, km, montant: U.num(res.montant), ordre: S.all('entretien').length + 1 };
      if (/vidange/i.test(r.type || '')) { row.prochaine_date = U.iso(U.edate(today(), S.paramNum('vidange_mois', 6))); if (km) row.prochain_km = km + S.paramNum('vidange_km', 5000); }
      return S.insert('entretien', row);
    }
    return run0(e);
  };

  // ================= CONNEXION =================
  App.session = { secured: false };
  const salut = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour'; };
  const pwField = (name, label, ac) => `<label class="lg-f"><span>${label}</span><div class="lg-in">${UI.lu('lock-keyhole')}<input type="password" name="${name}" autocomplete="${ac || 'current-password'}" required><button type="button" class="lg-eye" tabindex="-1" title="Afficher ou masquer">${UI.lu('eye')}</button></div></label>`;
  function loginScreen() {
    return new Promise(resolve => {
      const last = lsGet('tdb_dernier_utilisateur') || '';
      const ov = document.createElement('div');
      ov.id = 'login';
      ov.innerHTML = `${P.lgDecor ? P.lgDecor() : '<div class="lg-bg"></div>'}
        <div class="lg-clock"><div class="lg-time"></div><div class="lg-date"></div></div>
        <div class="lg-center"><div class="lg-card">
          <div class="lg-logo"><img src="img/logo-dc.png" alt="Downstream Consulting S.A."></div>
          <div class="lg-app"><span class="lg-s">SUIVI</span><b>ATTACHÉ(E) DE DIRECTION</b><small>Votre logiciel de suivi</small></div>
          <form class="lg-form" data-f="login" autocomplete="on">
            <h1>${salut()}${last ? ', ' + esc(last) : ''}</h1><p class="muted">Connectez-vous pour ouvrir votre logiciel de suivi.</p>
            <label class="lg-f"><span>Nom d’utilisateur</span><div class="lg-in">${UI.lu('user')}<input type="text" name="name" value="${esc(last)}" autocomplete="username" required></div></label>
            ${pwField('password', 'Mot de passe')}
            <div class="lg-caps" hidden>${UI.lu('triangle-alert')} Majuscules activées</div>
            <div class="lg-err" hidden></div>
            <button class="lg-btn" type="submit"><span class="lg-spin" hidden></span><span class="lg-bt">${UI.lu('log-in')} Se connecter</span></button>
            <button type="button" class="lg-link" data-mode="recover">Mot de passe oublié ? Utiliser la clé de secours</button>
          </form>
          <form class="lg-form" data-f="recover" hidden>
            <h1>Clé de secours</h1><p class="muted">Tape la clé imprimée lors de la mise en place (32 caractères), puis choisis un nouveau mot de passe pour le compte administrateur.</p>
            <label class="lg-f"><span>Clé de secours</span><div class="lg-in">${UI.lu('key-round')}<input type="text" name="code" placeholder="XXXX-XXXX-XXXX-…" autocomplete="off" spellcheck="false" required></div></label>
            ${pwField('np1', 'Nouveau mot de passe', 'new-password')}${pwField('np2', 'Répète le nouveau mot de passe', 'new-password')}
            <div class="lg-err" hidden></div>
            <button class="lg-btn" type="submit"><span class="lg-spin" hidden></span><span class="lg-bt">${UI.lu('key-round')} Ouvrir avec la clé</span></button>
            <button type="button" class="lg-link" data-mode="login">← Retour à la connexion</button>
          </form>
        </div>
        <ul class="lg-pts"><li>${UI.lu('shield-check')} Données chiffrées</li><li>${UI.lu('lock')} Verrouillage automatique</li><li>${UI.lu('key-round')} Clé de secours</li></ul>
        </div><div class="lg-foot">Kaya Aliou, 2026 · SUIVI ATTACHÉ(E) DE DIRECTION · v1</div>`;
      document.body.appendChild(ov);
      document.body.classList.add('locked');
      const clock = () => { const n = new Date(); ov.querySelector('.lg-time').textContent = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'); ov.querySelector('.lg-date').textContent = cap(U.fmtDateLong(U.todayReal())); };
      clock(); const tick = setInterval(clock, 10000);
      ov.querySelectorAll('.lg-eye').forEach(b => b.onclick = () => { const i = b.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; b.innerHTML = UI.lu(i.type === 'password' ? 'eye' : 'eye-off'); });
      ov.addEventListener('keyup', e => { if (e.getModifierState) ov.querySelector('.lg-caps').hidden = !e.getModifierState('CapsLock'); });
      const show = m => { ov.querySelectorAll('.lg-form').forEach(f => { f.hidden = f.dataset.f !== m; }); const f = ov.querySelector(`[data-f="${m}"] input`); if (f) f.focus(); };
      ov.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => show(b.dataset.mode));
      const busy = (f, on) => { f.querySelector('.lg-spin').hidden = !on; f.querySelector('.lg-btn').disabled = on; };
      const fail = (f, msg) => { const e = f.querySelector('.lg-err'); e.textContent = msg; e.hidden = false; const c = ov.querySelector('.lg-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); };
      const done = (res) => { clearInterval(tick); ov.classList.add('out'); document.body.classList.remove('locked'); setTimeout(() => ov.remove(), 250); App.session = { secured: true, user: res.user, role: res.role }; resolve(res); };
      ov._done = done; // connexion par un autre bouton (poste relié : nom d’utilisateur seul)
      ov.querySelector('[data-f="login"]').onsubmit = async e => {
        e.preventDefault(); const f = e.target; f.querySelector('.lg-err').hidden = true;
        const name = f.name.value.trim(), password = f.password.value;
        if (!name || !password) return fail(f, 'Tape ton nom d’utilisateur et ton mot de passe.');
        busy(f, true);
        try {
          const r = await API.call({ op: 'login', name, password });
          if (r && r.ok) { lsSet('tdb_dernier_utilisateur', r.user || name); return done(r); }
          f.password.value = ''; f.password.focus();
          if (r && r.bloque) fail(f, 'Trop d’essais : connexion bloquée encore ' + (r.bloque >= 90 ? Math.ceil(r.bloque / 60) + ' minute(s)' : r.bloque + ' seconde(s)') + '. Les essais sont notés dans le journal de sécurité.');
          else fail(f, 'Nom d’utilisateur ou mot de passe incorrect.' + (r && r.reste && r.reste <= 2 ? ' Encore ' + r.reste + ' essai(s) avant le blocage.' : (r && r.fails >= 3 ? ' Attends quelques secondes entre deux essais.' : '')));
        } catch (err) { fail(f, err.message || String(err)); }
        finally { busy(f, false); }
      };
      ov.querySelector('[data-f="recover"]').onsubmit = async e => {
        e.preventDefault(); const f = e.target; f.querySelector('.lg-err').hidden = true;
        if (f.np1.value !== f.np2.value) return fail(f, 'Les deux mots de passe ne sont pas pareils.');
        if (f.np1.value.length < 6 && !/^\d{4,}$/.test(f.np1.value)) return fail(f, 'Mot de passe trop court : 6 caractères au moins, ou un code de 4 chiffres.');
        busy(f, true);
        try {
          const r = await API.call({ op: 'recover', code: f.code.value, password: f.np1.value });
          if (r && r.ok) { UI.toast('Nouveau mot de passe enregistré pour ' + r.user, 'ok'); lsSet('tdb_dernier_utilisateur', r.user); return done(r); }
          fail(f, r && r.bloque ? 'Trop d’essais : connexion bloquée encore ' + Math.ceil(r.bloque / 60) + ' minute(s).' : 'Clé de secours incorrecte.');
        } catch (err) { fail(f, err.message || String(err)); }
        finally { busy(f, false); }
      };
      setTimeout(() => (last ? ov.querySelector('[name="password"]') : ov.querySelector('[name="name"]')).focus(), 50);
    });
  }
  App.authGate = async function () {
    let st;
    try { st = await API.call({ op: 'authState' }); } catch (e) { st = null; }
    App._authSt = st;
    if (!st || !st.secured) { App.session = { secured: false }; return; }
    App.session = { secured: true, user: st.user, role: st.role };
    if (st.locked || !st.user) await loginScreen();
  };

  // ================= VERROUILLAGE =================
  App.locked = false;
  const render0 = App.render;
  App.render = function () { if (App.locked) return; return render0.apply(App, arguments); };
  App.lock = async function (pourquoi) {
    if (!App.session.secured || App.locked) return;
    try { await API.call({ op: 'lock', reason: typeof pourquoi === 'string' ? pourquoi : '' }); } catch (e) { }
    App.locked = true;
    document.querySelectorAll('.modal-ov').forEach(m => m.remove());
    S.tables = {};
    document.getElementById('main').innerHTML = '';
    await loginScreen();
    App.busy && App.busy(true, 'Ouverture…');
    try { await S.load(); } finally { App.busy && App.busy(false); }
    App.locked = false;
    lastAct = Date.now();
    App.render();
  };
  let lastAct = Date.now();
  ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'].forEach(t => document.addEventListener(t, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    if (!App.session.secured || App.locked || !S.schema) return;
    const m = S.paramNum('verrou_minutes', 10);
    if (m > 0 && Date.now() - lastAct > m * 60000) App.lock();
  }, 15000);
  document.addEventListener('keydown', e => { if (e.ctrlKey && !e.shiftKey && (e.key === 'l' || e.key === 'L') && App.session.secured && !App.locked) { e.preventDefault(); App.lock(); } });

  // Bouton « Verrouiller » dans la barre du haut
  const lockBtn = () => {
    let b = document.getElementById('lockbtn');
    if (!App.session.secured) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'lockbtn'; b.className = 'zbtn'; b.title = 'Verrouiller (Ctrl + L)';
      b.innerHTML = UI.lu('lock'); b.onclick = () => App.lock();
      const u = document.getElementById('urgbtn'); u.parentElement.insertBefore(b, u);
    }
  };
  const render1 = App.render;
  App.render = function () { const r = render1.apply(App, arguments); if (!App.locked) lockBtn(); return r; };

  // ================= PAGE UTILISATEURS ET SÉCURITÉ =================
  P.secUsers = null;
  const codeBox = (code, intro) => `<p>${intro}</p><div class="rc-code">${esc(code)}</div>
    <p class="help">Imprime-la ou recopie-la sur papier et range-la loin de l’ordinateur. Sans mot de passe et sans cette clé, personne ne pourra rouvrir les données, pas même l’informaticien.</p>
    <label class="col-it"><input type="checkbox" name="noted"> J’ai imprimé ou noté la clé de secours</label>`;
  async function showCode(code, title, intro) {
    const ok = await UI.modal(title, codeBox(code, intro), [{ label: 'Imprimer la clé', value: 'print' }, { label: 'C’est noté', value: 'form', primary: true, validate: ov => { if (!ov.querySelector('[name="noted"]').checked) { UI.toast('Coche la case quand la clé est notée', 'err'); return false; } return true; } }]);
    if (ok === 'print') {
      UI.printDoc('Clé de secours · SUIVI ATTACHÉ(E) DE DIRECTION', `<p>Clé de secours du logiciel SUIVI ATTACHÉ(E) DE DIRECTION, créée le ${U.fmtDate(U.iso(today()))}.</p><p style="font:600 22px Consolas,monospace;letter-spacing:2px;border:2px solid #000;padding:14px;text-align:center">${esc(code)}</p><p>Elle remplace le mot de passe de l’administrateur s’il est oublié (écran de connexion, « Mot de passe oublié »). À garder sous clé.</p>`, true);
      setTimeout(() => showCode(code, title, intro), 800);
    }
  }
  async function askAdmin() {
    const r = await UI.modal('Espace administrateur', `<p>Tape le nom et le mot de passe d’un administrateur.</p>` + UI.formHtml([{ key: 'name', label: 'Administrateur', type: 'text', value: App.session.user || '' }, { key: 'password', label: 'Mot de passe', type: 'text' }]), [{ label: 'Annuler', value: null }, { label: 'Ouvrir', value: 'form', primary: true }], { onOpen: ov => { const p = ov.querySelector('[name="password"]'); p.type = 'password'; p.focus(); } });
    if (!r) return false;
    const res = await API.call({ op: 'adminCheck', name: r.name || '', password: r.password || '' });
    if (!res.ok) { UI.toast('Mot de passe administrateur incorrect', 'err'); return false; }
    P.secUsers = await API.call({ op: 'users' });
    return true;
  }
  P.askAdmin = askAdmin;
  const adminCall = async op => {
    try { return await API.call(op); }
    catch (e) { if (/administrateur demandé/i.test(e.message)) { P.secUsers = null; if (await askAdmin()) return API.call(op); return null; } throw e; }
  };
  async function userForm(u) {
    const html = UI.formHtml([
      { key: 'name', label: 'Nom d’utilisateur', type: 'text', value: u ? u.name : '', required: true },
      { key: 'role', label: 'Rôle', type: 'select', options: ['utilisateur', 'admin'], value: u ? u.role : 'utilisateur', help: 'Un admin gère les comptes et la protection' },
      { key: 'password', label: u ? 'Nouveau mot de passe (vide = ne pas changer)' : 'Mot de passe (6 caractères, ou code de 4 chiffres)', type: 'text' },
      { key: 'password2', label: 'Répète le mot de passe', type: 'text' }
    ]) + `<label class="col-it"><input type="checkbox" name="actif" ${!u || u.actif ? 'checked' : ''}> Compte actif (peut se connecter)</label>`;
    const r = await UI.modal(u ? 'Modifier ' + u.name : 'Nouvel utilisateur', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if ((f.password || '') !== (f.password2 || '')) return UI.fieldError(ov, 'password2', 'Les deux mots de passe ne sont pas pareils.');
      if (!u && String(f.password || '').length < 6 && !/^\d{4,}$/.test(String(f.password || ''))) return UI.fieldError(ov, 'password', '6 caractères au moins, ou un code de 4 chiffres.');
      return true;
    } }], { onOpen: ov => ov.querySelectorAll('[name="password"],[name="password2"]').forEach(i => { i.type = 'password'; i.autocomplete = 'new-password'; }) });
    if (!r) return;
    try {
      const res = await adminCall({ op: 'userSave', name: r.name, role: r.role || 'utilisateur', actif: r.actif === true, password: r.password || '', oldName: u ? u.name : '' });
      if (res) { P.secUsers = res; UI.toast('Compte enregistré', 'ok'); App.render(); }
    } catch (e) { UI.toast(e.message, 'err'); }
  }
  P.securite = function (el, C) {
    const sec = App.session.secured;
    P.head(el, 'Utilisateurs et sécurité', sec ? 'Les données sont chiffrées. Chaque personne a son nom et son mot de passe ; l’administrateur gère la liste. Les mots de passe ne sont jamais affichés ni gardés en clair : on peut seulement les remplacer.' : 'Le logiciel s’ouvre aujourd’hui sans mot de passe. Mets en place ton compte administrateur : la base et les sauvegardes seront chiffrées.', []);
    if (!sec) {
      const c = P.card(P.section(el, ''), 'Protéger le logiciel par mot de passe');
      c.innerHTML = `<div class="sec-intro"><div class="sec-ic">${UI.lu('shield-check')}</div><div><p>Ce qui change :</p><ul><li>un écran de connexion à l’ouverture ;</li><li>la base et toutes les sauvegardes du dossier Donnees sont chiffrées : sans mot de passe, le fichier est illisible ;</li><li>le logiciel se verrouille après ${S.paramNum('verrou_minutes', 10)} minutes sans activité (réglable) ;</li><li>une clé de secours, à imprimer, remplace le mot de passe s’il est oublié.</li></ul>
        <p class="help">Les copies déjà faites sur clé USB ou OneDrive avant la protection restent lisibles : supprime-les après la mise en place. Les copies suivantes seront chiffrées.</p></div></div>
        ${UI.formHtml([{ key: 'name', label: 'Nom de l’administrateur', type: 'text', value: 'l’utilisateur', required: true }, { key: 'p1', label: 'Mot de passe (6 caractères, ou code de 4 chiffres)', type: 'text', required: true }, { key: 'p2', label: 'Répète le mot de passe', type: 'text', required: true }])}
        <div class="toolbar"><span class="grow"></span><button class="btn primary" id="secgo">${UI.lu('lock')} Mettre en place la protection</button></div>`;
      c.querySelectorAll('[name="p1"],[name="p2"]').forEach(i => { i.type = 'password'; i.autocomplete = 'new-password'; });
      c.querySelector('#secgo').onclick = async () => {
        const f = UI.readForm(c);
        if (U.isBlank(f.name)) return UI.fieldError(c, 'name', 'Nom obligatoire.');
        if (String(f.p1 || '').length < 6 && !/^\d{4,}$/.test(String(f.p1 || ''))) return UI.fieldError(c, 'p1', '6 caractères au moins, ou un code de 4 chiffres.');
        if (f.p1 !== f.p2) return UI.fieldError(c, 'p2', 'Les deux mots de passe ne sont pas pareils.');
        if (!(await UI.confirm('Protéger le logiciel', 'La base et les sauvegardes vont être chiffrées. Garde bien ton mot de passe. Continuer ?'))) return;
        App.busy && App.busy(true, 'Chiffrement de la base et des sauvegardes…');
        let res;
        try { res = await API.call({ op: 'secure', name: f.name.trim(), password: f.p1 }); await S.load(); }
        catch (e) { App.busy && App.busy(false); UI.toast(e.message, 'err'); return; }
        App.busy && App.busy(false);
        App.session = { secured: true, user: res.user, role: 'admin' };
        lsSet('tdb_dernier_utilisateur', res.user);
        P.secUsers = null;
        App.render();
        await showCode(res.code, 'Protection en place', `La base et ${res.backups} sauvegarde(s) sont chiffrées. Voici ta <b>clé de secours</b> :`);
      };
      return;
    }
    // Mon compte
    const me = P.card(P.section(el, 'sec-cols'), 'Mon compte');
    me.innerHTML = `<p>Connecté : <b>${esc(App.session.user || '')}</b> · ${App.session.role === 'admin' ? 'administrateur' : 'utilisateur'}</p>
      <div class="toolbar"><button class="btn" id="mypw">${UI.lu('key-round')} Changer mon mot de passe</button><button class="btn" id="mylock">${UI.lu('lock')} Verrouiller maintenant</button></div>
      <p class="help">Verrouillage automatique après <b>${S.paramNum('verrou_minutes', 10) || 'jamais'}</b>${S.paramNum('verrou_minutes', 10) ? ' minute(s)' : ''} sans activité · Ctrl + L pour verrouiller tout de suite.</p>`;
    me.querySelector('#mylock').onclick = () => App.lock();
    me.querySelector('#mypw').onclick = async () => {
      const r = await UI.modal('Changer mon mot de passe', UI.formHtml([{ key: 'old', label: 'Mot de passe actuel', type: 'text' }, { key: 'p1', label: 'Nouveau mot de passe', type: 'text' }, { key: 'p2', label: 'Répète le nouveau', type: 'text' }]),
        [{ label: 'Annuler', value: null }, { label: 'Changer', value: 'form', primary: true, validate: ov => { const f = UI.readForm(ov); if (String(f.p1 || '').length < 6 && !/^\d{4,}$/.test(String(f.p1 || ''))) return UI.fieldError(ov, 'p1', '6 caractères au moins.'); if (f.p1 !== f.p2) return UI.fieldError(ov, 'p2', 'Les deux ne sont pas pareils.'); return true; } }],
        { onOpen: ov => ov.querySelectorAll('input[name]').forEach(i => { i.type = 'password'; }) });
      if (!r) return;
      try { await API.call({ op: 'changeMyPassword', old: r.old || '', password: r.p1 }); UI.toast('Mot de passe changé', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    };
    // Espace administrateur
    const ad = P.card(P.section(el, ''), 'Espace administrateur');
    if (!P.secUsers) {
      ad.innerHTML = `<div class="sec-intro"><div class="sec-ic">${UI.lu('user-cog')}</div><div><p>${App.session.role === 'admin' ? '' : '<b>Seul un administrateur peut ajouter ou modifier des utilisateurs.</b> '}La liste des utilisateurs, la clé de secours et le retrait de la protection demandent le mot de passe d’un administrateur.</p><button class="btn primary" id="adgo">${UI.lu('lock-keyhole')} Ouvrir l’espace administrateur</button></div></div>`;
      ad.querySelector('#adgo').onclick = async () => { try { if (await askAdmin()) App.render(); } catch (e) { UI.toast(e.message, 'err'); } };
      return;
    }
    const us = P.secUsers;
    ad.innerHTML = `<div class="toolbar"><button class="btn primary" id="uadd">${UI.lu('plus')} Ajouter un utilisateur</button><span class="grow"></span><button class="btn" id="urec">${UI.lu('key-round')} Nouvelle clé de secours</button><button class="btn danger" id="uoff">${UI.lu('lock-open')} Retirer la protection</button><button class="btn" id="uclose">Fermer l’espace admin</button></div>
      <table class="evlist sec-t"><thead><tr><th>Utilisateur</th><th>Rôle</th><th>État</th><th>Créé le</th><th>Dernière connexion</th><th>Mot de passe</th><th></th></tr></thead><tbody>${us.map((u, i) => `<tr><td><b>${esc(u.name)}</b>${u.name === App.session.user ? ' <small class="muted">(toi)</small>' : ''}</td><td>${u.role === 'admin' ? '<span class="pill blue">admin</span>' : 'utilisateur'}</td><td>${u.actif ? '<span class="pill green">actif</span>' : '<span class="pill grey">bloqué</span>'}</td><td>${esc(u.created || '')}</td><td>${esc(u.lastLogin || '—')}</td><td class="muted">•••••• <small>(jamais affiché)</small></td><td class="nowrap"><button class="mini" data-ue="${i}">${UI.lu('pencil')} Modifier</button> <button class="mini" data-ud="${i}" title="Supprimer">${UI.lu('trash-2')}</button></td></tr>`).join('')}</tbody></table>
      <p class="help">Pour un oubli de mot de passe d’un utilisateur : « Modifier », puis tape un nouveau mot de passe et donne-le lui. Tous les comptes ouvrent les mêmes données.</p>`;
    ad.querySelector('#uadd').onclick = () => userForm(null);
    ad.querySelector('#uclose').onclick = () => { P.secUsers = null; App.render(); };
    ad.querySelectorAll('[data-ue]').forEach(b => b.onclick = () => userForm(us[Number(b.dataset.ue)]));
    ad.querySelectorAll('[data-ud]').forEach(b => b.onclick = async () => {
      const u = us[Number(b.dataset.ud)];
      if (!(await UI.confirm('Supprimer le compte', 'Supprimer le compte « ' + u.name + ' » ? Cette personne ne pourra plus se connecter.'))) return;
      try { const res = await adminCall({ op: 'userDelete', name: u.name }); if (res) { P.secUsers = res; App.render(); } } catch (e) { UI.toast(e.message, 'err'); }
    });
    ad.querySelector('#urec').onclick = async () => {
      if (!(await UI.confirm('Nouvelle clé de secours', 'L’ancienne clé ne marchera plus. Continuer ?'))) return;
      try { const res = await adminCall({ op: 'newRecovery' }); if (res) await showCode(res.code, 'Nouvelle clé de secours', 'Voici la nouvelle clé de secours :'); } catch (e) { UI.toast(e.message, 'err'); }
    };
    ad.querySelector('#uoff').onclick = async () => {
      if (!(await UI.confirm('Retirer la protection', 'La base et les sauvegardes redeviendront lisibles sans mot de passe, et les comptes seront supprimés. Continuer ?'))) return;
      App.busy && App.busy(true, 'Déchiffrement…');
      try { await adminCall({ op: 'unsecure' }); await S.load(); App.session = { secured: false }; P.secUsers = null; }
      catch (e) { UI.toast(e.message, 'err'); }
      finally { App.busy && App.busy(false); }
      App.render();
    };
  };
  // Invitation, une seule fois, à mettre un mot de passe
  const ensure1 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure1();
    if (!App.session.secured && !App.setupScreen && S.param('invite_securite', '') !== 'vu') {
      await S.setParam('invite_securite', 'vu', 'Invitation au mot de passe montrée');
      setTimeout(async () => {
        while (document.querySelector('.modal-ov') || document.getElementById('login')) await new Promise(r => setTimeout(r, 1500));
        const r = await UI.modal('Nouveau : mot de passe', `<p>La version 1.8 peut protéger le logiciel par un mot de passe et chiffrer la base. Tu peux aussi créer des comptes pour d’autres personnes.</p>`, [{ label: 'Plus tard', value: null }, { label: 'Mettre en place', value: 'go', primary: true }]);
        if (r === 'go') App.go('securite');
      }, 2500);
    }
  };
})(window);

// Flotte DC : crédit mensuel lu dans la facture de l’opérateur (fichier texte de la facture Orange)
(function (G) {
  const P = G.Pages;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const digits = s => String(s || '').replace(/\D/g, '').replace(/^237(?=\d{9}$)/, '');
  // Découpe une suite de nombres écrits avec des espaces (« 10 200 ») en n montants dont le dernier est la somme des autres
  function splitNums(tokens, n) {
    const sols = [];
    (function rec(i, acc) {
      if (sols.length > 1) return;
      if (acc.length === n) { if (i === tokens.length && acc.slice(0, -1).reduce((a, b) => a + b, 0) === acc[n - 1]) sols.push(acc.slice()); return; }
      if (i >= tokens.length || tokens[i].replace('-', '').length > 3) return;
      for (let k = 1; k <= 3 && i + k <= tokens.length; k++) {
        const g = tokens.slice(i, i + k);
        if (g.slice(1).some(x => x.length !== 3)) break;
        if (k > 1 && /^-?0$/.test(g[0])) break;
        rec(i + k, acc.concat([Number(g.join(''))]));
      }
    })(0, []);
    return sols.length === 1 ? sols[0] : null;
  }
  P.parseFactureOrange = function (txt) {
    txt = String(txt || '').replace(/\r/g, '');
    const fac = (/N° de facture (\d+)/.exec(txt) || [])[1] || '';
    const m = /consommation du (\d\d)\/(\d\d)\/(\d{4}) au/.exec(txt);
    const mois = m ? m[3] + '-' + m[2] : '';
    const lignes = new Map();
    for (const raw of txt.split('\n')) {
      const mm = /^(\d{9}) (.*)$/.exec(raw.trim());
      if (!mm || lignes.has(mm[1])) continue;
      const toks = mm[2].split(/\s+/);
      let j = toks.length; while (j > 0 && /^-?\d+$/.test(toks[j - 1])) j--;
      const nums = toks.slice(j);
      if (nums.length < 12) continue;
      let s = null;
      for (let off = 0; off + 12 <= nums.length && !s; off++) s = splitNums(nums.slice(off), 12);
      if (!s) continue;
      lignes.set(mm[1], { numero: mm[1], internet: s[0], recharge: s[6], total: s[11], resiliee: /^terminated/i.test(toks.slice(0, j).join(' ')) ? 1 : 0 });
    }
    return { facture: fac, mois, operateur: /orange/i.test(txt) ? 'Orange' : '', lignes: [...lignes.values()] };
  };
  // Met à jour la flotte : seuls les numéros déjà dans la flotte reçoivent le crédit ; les autres ne bougent pas
  P.appliquerFacture = async function (f, quiet) {
    const flotte = S.all('flotte');
    const byNum = new Map();
    for (const r of flotte) { const d = digits(r.numero); if (d) { if (!byNum.has(d)) byNum.set(d, []); byNum.get(d).push(r); } }
    const maj = [], absents = [], hist = [];
    for (const l of f.lignes) {
      hist.push({ numero: l.numero, mois: f.mois, facture: f.facture, operateur: f.operateur || 'Orange', internet: l.internet, recharge: l.recharge, total: l.total, resiliee: l.resiliee ? 1 : 0, ordre: 0 });
      const rows = byNum.get(l.numero);
      if (rows) for (const r of rows) maj.push([r.id, { credit: l.recharge, credit_mois: f.mois }]);
      else absents.push(l);
    }
    const pasFact = flotte.filter(r => digits(r.numero) && !f.lignes.some(l => l.numero === digits(r.numero)) && (P.operateur(r.numero) || r.operateur) === 'Orange');
    if (!quiet) {
      const tot = f.lignes.reduce((a, l) => a + l.total, 0);
      const res = f.lignes.filter(l => l.resiliee);
      const html = `<p>Facture <b>N° ${esc(f.facture)}</b> · consommation de <b>${esc(P.moisLabel ? P.moisLabel(f.mois) : f.mois)}</b> · ${f.lignes.length} lignes · ${U.fmtNum(tot)} FCFA TTC.</p>
        <ul><li><b>${maj.length}</b> ligne(s) de la flotte reçoivent leur crédit.</li>
        <li><b>${pasFact.length}</b> numéro(s) Orange de la flotte absents de la facture : laissés tels quels.</li>
        <li><b>${absents.length}</b> numéro(s) de la facture absents de la flotte : non ajoutés (liste ci-dessous).</li>
        ${res.length ? `<li class="red"><b>${res.length}</b> ligne(s) résiliée(s) encore facturée(s) : ${res.map(l => P.fmtTel(l.numero) + ' (' + U.fmtNum(l.total) + ')').join(', ')}</li>` : ''}</ul>
        ${absents.length ? `<details><summary>Numéros de la facture hors flotte (${absents.length})</summary><p class="muted">${absents.map(l => P.fmtTel(l.numero) + ' : ' + U.fmtNum(l.total)).join(' · ')}</p></details>` : ''}`;
      const ok = await UI.modal('Facture Orange', html, [{ label: 'Annuler', value: false }, { label: 'Mettre à jour la flotte', value: true, primary: true }], { wide: true });
      if (!ok) return null;
    }
    let old = S.all('flotte_factures').filter(h => h.mois === f.mois && (h.operateur || 'Orange') === (f.operateur || 'Orange'));
    // Déjà une facture pour ce mois : toujours demander fusionner ou remplacer
    if (old.length && !quiet) {
      const v = await UI.modal('Facture déjà importée pour ce mois', `<p>${old.length} ligne(s) existent déjà pour ce mois.</p><p><b>Fusionner</b> : les numéros de la nouvelle facture remplacent leurs anciennes lignes, les autres sont gardées. <b>Remplacer</b> : toutes les anciennes lignes du mois sont effacées.</p>`, [{ label: 'Annuler', value: null }, { label: 'Remplacer', value: 'rempl', danger: true }, { label: 'Fusionner', value: 'fusion', primary: true }]);
      if (!v) return null;
      if (v === 'fusion') { const nums = new Set(hist.map(h => String(h.numero || ''))); old = old.filter(h => nums.has(String(h.numero || ''))); }
    }
    await S.undoable('Facture Orange ' + f.mois, async () => {
      if (old.length) { await API.call({ op: 'batch', ops: old.map(h => ({ op: 'delete', table: 'flotte_factures', id: h.id })) }); const ids = new Set(old.map(h => h.id)); S.tables.flotte_factures = S.all('flotte_factures').filter(h => !ids.has(h.id)); }
      if (hist.length) await S.batchInsert('flotte_factures', hist);
      await S.batchUpdate('flotte', maj);
    });
    if (!quiet) { UI.toastUndo ? UI.toastUndo(maj.length + ' ligne(s) de la flotte mises à jour') : UI.toast('Flotte mise à jour', 'ok'); App.render(); }
    return { maj: maj.length, absents: absents.length };
  };
  P.importFactureOrange = function () {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.txt,text/plain';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0]; if (!file) return;
      const txt = await file.text();
      const f = P.parseFactureOrange(txt);
      if (!f.lignes.length) { UI.toast('Aucune ligne de flotte trouvée dans ce fichier (il faut le texte de la facture Orange, partie « Récapitulatif »).', 'err'); return; }
      await P.appliquerFacture(f);
    };
    inp.click();
  };
  // Données de départ : facture Orange de mai 2026 (reçue le 01/06/2026)
  const ensure0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure0();
    if (S.param('init_v18_orange', '') === 'oui') return;
    App.step && App.step('Crédit de la flotte (facture Orange)…');
    try {
      const j = await fetch('flotte-orange-2026-05.json').then(r => r.json());
      const f = { facture: j.facture, mois: j.mois, operateur: j.operateur, lignes: j.lignes.map(([numero, internet, recharge, total, resiliee]) => ({ numero, internet, recharge, total, resiliee })) };
      if (!S.all('flotte_factures').some(h => h.mois === f.mois)) await P.appliquerFacture(f, true);
    } catch (e) { console.warn('Facture Orange de départ non chargée', e); }
    await S.setParam('init_v18_orange', 'oui', 'Crédit de la flotte (facture Orange mai 2026) chargé');
  };
  // v1.8.2 : la flotte ne garde que la recharge de chaque numéro
  const ensure2 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure2();
    if (S.param('init_v182_flotte', '') === 'oui') return;
    const H = new Map(S.all('flotte_factures').map(h => [h.numero + '|' + h.mois, h]));
    const pairs = S.all('flotte').filter(r => r.credit_mois || r.facture_total !== null && r.facture_total !== undefined).map(r => { const h = H.get(digits(r.numero) + '|' + r.credit_mois); return [r.id, { credit: h ? h.recharge : r.credit, facture_total: null }]; });
    await S.batchUpdate('flotte', pairs);
    await S.setParam('init_v182_flotte', 'oui', 'Flotte : recharge seule (v1.8.2)');
  };
  // Colonnes, contrôles et cartes de la page Flotte
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    ex0(C, ev, T, X);
    const H = S.all('flotte_factures');
    const moisList = [...new Set(H.map(h => h.mois))].sort();
    const last = moisList[moisList.length - 1], prev = moisList[moisList.length - 2];
    const hist = new Map();
    for (const h of H) hist.set(h.numero + '|' + h.mois, h);
    C.flotteMois = last || '';
    C.flotteHist = { last, prev, lignes: H.filter(h => h.mois === last), resiliees: H.filter(h => h.mois === last && h.resiliee) };
    for (const o of C.flotte || []) {
      const d = digits(o.row.numero);
      const a = hist.get(d + '|' + last), b = prev ? hist.get(d + '|' + prev) : null;
      o.facture = a || null;
      o.ecart = a && b ? a.total - b.total : null;
    }
  };
  const TONES = { 'Hausse': 'orange' };
  const tone0 = UI.tone; UI.tone = s => TONES[s] || (/^Facturée mais/.test(s || '') ? 'red' : tone0(s));
  const cf0 = CFG.flotte;
  CFG.flotte = C => {
    const c = cf0(C);
    const i = c.columns.findIndex(x => x.key === 'montant');
    c.columns.splice(i + 1, 0, { key: 'credit', label: 'Recharge (FCFA)', type: 'money', title: 'Recharge de la dernière facture Orange importée' });
    return c;
  };
  const pf0 = P.flotte;
  P.flotte = function (el, C) {
    pf0(el, C);
    const hb = el.querySelector('.head-btns');
    if (hb) {
      const b = document.createElement('button'); b.className = 'btn primary'; b.innerHTML = UI.lu('file-input') + ' Importer une facture Orange (.txt)'; b.onclick = () => P.importFactureOrange();
      hb.insertBefore(b, hb.firstChild);
    }
  };
})(window);

// Dotations de transport et coupons de carburant (état mensuel sur le modèle de l’utilisateur)
(function (G) {
  const P = G.Pages;
  const CFG = G.GridCfg;
  const esc = U.esc;
  const today = () => U.todayReal();
  const moisIso = d => U.iso(d).slice(0, 7);
  const moisPrec = m => { const [y, mo] = m.split('-').map(Number); return moisIso(U.make(y, mo - 1, 1)); };
  const moisSuiv = m => { const [y, mo] = m.split('-').map(Number); return moisIso(U.make(y, mo + 1, 1)); };
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const VALEURS = [['c10000', 10000], ['c5000', 5000], ['c3000', 3000]];
  const parCarnet = () => Math.max(1, Math.round(U.n0(S.param("coupons_par_carnet", 10)) || 10)); // un carnet = 10 coupons par défaut : carnet de 5 000 = 50 000 FCFA
  P.couponsParCarnet = parCarnet;
  const sortiesMois = m => S.all('coupons_sorties').filter(r => (r.mois || String(r.date || '').slice(0, 7)) === m);
  P.sortiesCoupons = sortiesMois;
  const montantSortie = r => U.n0(r.valeur) * U.n0(r.nombre);
  // Écart d’une ligne : coupons + espèces − dotation (formule modifiable dans Paramètres > Formules et calculs)
  P.ecartDotation = r => (P.formuleOu ? P.formuleOu('coupons_ecart', { dotation: U.n0(r.dotation), coupons: U.n0(r.coupons), especes: U.n0(r.especes) }, U.n0(r.coupons) + U.n0(r.especes) - U.n0(r.dotation)) : U.n0(r.coupons) + U.n0(r.especes) - U.n0(r.dotation));
  P.dotMois = null;
  P.dotTab = 'etat';
  const curMois = () => P.dotMois || moisIso(today());
  const lignesMois = m => S.all('dotations_mois').filter(r => r.mois === m).sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre));
  const coupMois = m => S.all('coupons_mois').find(r => r.mois === m);
  // Calcul de l’état d’un mois
  P.etatDotations = function (m) {
    const L1 = lignesMois(m), c = coupMois(m) || {};
    const aut = U.sum(L1.map(r => r.dotation)), cou = U.sum(L1.map(r => r.coupons)), esp = U.sum(L1.map(r => r.especes));
    const commande = VALEURS.reduce((a, [k, v]) => a + U.n0(c[k]) * v * parCarnet(), 0);
    const sorties = U.sum(sortiesMois(m).map(montantSortie));
    const EN = S.all('coupons_entrees').filter(r => (r.mois || String(r.date || '').slice(0, 7)) === m);
    const entrees = U.sum(EN.map(r => (G.L.formuleOu || ((i, v, r) => r))('coupons_montant_entree', { valeur: U.n0(r.valeur), carnets: U.n0(r.carnets), par_carnet: parCarnet(), coupons: U.n0(r.coupons) }, U.n0(r.valeur) * (U.n0(r.carnets) * parCarnet() + U.n0(r.coupons)))));
    const solde = U.num(c.solde_debut);
    const restant = solde === null ? null : solde - cou - sorties;
    const aExpliquer = L1.filter(r => U.n0(r.coupons) + U.n0(r.especes) !== U.n0(r.dotation) && U.isBlank(r.explication));
    const compte = ['compte_10000', 'compte_5000', 'compte_3000'].some(k => U.num(c[k]) !== null) ? U.n0(c.compte_10000) * 10000 + U.n0(c.compte_5000) * 5000 + U.n0(c.compte_3000) * 3000 : null;
    return { m, L: L1, c, compte, aut, cou, esp, sorties, nbSorties: sortiesMois(m).length, distribue: cou + esp, ecart: P.formuleOu ? P.formuleOu('coupons_ecart', { dotation: aut, coupons: cou, especes: esp }, cou + esp - aut) : cou + esp - aut, commande, solde, restant, apres: restant === null ? null : restant + (EN.length ? entrees : commande), entrees, nbEntrees: EN.length, aExpliquer };
  };
  // Solde de début proposé : solde du mois précédent − coupons distribués + commande reçue
  P.soldePropose = m => { const e = P.etatDotations(moisPrec(m)); return e.apres; };
  P.preparerMois = async function (m) {
    if (lignesMois(m).length) { UI.toast('L’état de ' + mLong(m) + ' existe déjà', 'err'); return; }
    const benef = S.all('dotations').filter(r => r.actif !== 'Non').sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre));
    const prev = lignesMois(moisPrec(m));
    if (!benef.length && !prev.length) { UI.toast('Ajoute d’abord les bénéficiaires (onglet Bénéficiaires)', 'err'); P.dotTab = 'benef'; App.render(); return; }
    const src = benef.length ? benef.map(b => ({ utilisateur: b.utilisateur, dotation: b.dotation, repartition: b.repartition })) : prev.map(r => ({ utilisateur: r.utilisateur, dotation: r.dotation, repartition: U.n0(r.coupons) >= U.n0(r.especes) ? 'Coupons' : 'Espèces' }));
    const rows = src.map((b, i) => ({ mois: m, utilisateur: b.utilisateur, dotation: U.n0(b.dotation), coupons: b.repartition === 'Coupons' ? U.n0(b.dotation) : 0, especes: b.repartition === 'Espèces' ? U.n0(b.dotation) : 0, explication: 'RAS', ordre: i + 1 }));
    await S.undoable('État des dotations ' + mLong(m), async () => {
      await S.batchInsert('dotations_mois', rows);
      if (!coupMois(m)) await S.insert('coupons_mois', { mois: m, solde_debut: P.soldePropose(m), c10000: 0, c5000: 0, c3000: 0 });
    });
    UI.toastUndo ? UI.toastUndo('État de ' + mLong(m) + ' préparé : ajuste les montants et les explications') : UI.toast('État préparé', 'ok');
    App.render();
  };
  CFG.dotMois = (C, m) => ({
    id: 'dotations_mois', table: 'dotations_mois', title: 'Dotations de ' + mLong(m),
    rows: () => lignesMois(m).map(r => ({ row: r, id: r.id, ecart: P.ecartDotation(r) })),
    newRow: () => ({ mois: m, explication: 'RAS', ordre: lignesMois(m).length + 1 }),
    rowClass: o => (o.ecart !== 0 && U.isBlank(o.row.explication) ? 'row-red' : (o.ecart !== 0 ? 'row-orange' : '')),
    help: 'Coupons + espèces différent de la dotation : la ligne passe en orange, et en rouge sans explication (intérim, prorata…).',
    columns: [
      { key: 'utilisateur', label: 'Utilisateur', width: 360, cellCls: 'strong' },
      { key: 'dotation', label: 'Dotation autorisée', type: 'money' },
      { key: 'coupons', label: 'Coupons', type: 'money' },
      { key: 'especes', label: 'Espèces', type: 'money' },
      { key: 'ecart', label: 'Écart', calc: true, type: 'int', get: o => (o.ecart ? o.ecart : '') },
      { key: 'explication', label: 'Explications', width: 420 }
    ]
  });
  CFG.dotBenef = C => ({
    id: 'dotations', table: 'dotations', title: 'Bénéficiaires et dotations autorisées',
    rows: () => S.all('dotations').slice().sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre)).map(r => ({ row: r, id: r.id })),
    statusKey: o => o.row.repartition, statusLabel: 'Coupons et espèces',
    newRow: () => ({ repartition: 'Coupons', actif: 'Oui', ordre: S.all('dotations').length + 1 }),
    help: 'Liste de départ de chaque mois : « Préparer le mois » reprend ces lignes. La répartition dit si la dotation est donnée en coupons ou en espèces.',
    columns: [
      { key: 'utilisateur', label: 'Utilisateur', width: 280, cellCls: 'strong' },
      { key: 'dotation', label: 'Dotation autorisée', type: 'money' },
      { key: 'repartition', label: 'Donnée en', options: ['Coupons', 'Espèces'], noList: true },
      { key: 'actif', label: 'Actif', options: ['Oui', 'Non'] },
      { key: 'note', label: 'Note', width: 200 }
    ]
  });
  // Document A4 : même mise en forme que le fichier Excel de l’utilisateur
  P.dotHtml = function (m) {
    const e = P.etatDotations(m), f = v => (v === null || v === undefined ? '' : U.fmtNum(v));
    const [yy, mo] = m.split('-').map(Number);
    const nomMois = U.MOIS_LONG[mo - 1];
    const deMois = (/^[aeiouéèh]/i.test(nomMois) ? 'D’' : 'DE ') + nomMois.toUpperCase() + ' ' + yy;
    const auj = U.ymd(today());
    const sorties = (P.sortiesCoupons ? P.sortiesCoupons(m) : []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const nbCarnets = VALEURS.reduce((a, [k]) => a + U.n0(e.c[k]), 0);
    const nbBenef = e.L.filter(r => U.n0(r.dotation)).length;
    const lignesCmd = VALEURS;
    return `<div class="dot dot2">
      <div class="dot-top"><img class="doc-logo" src="img/logo-dc.png" alt=""><div class="dot-ref"><div>Douala, le ${auj.d === 1 ? '1er' : auj.d} ${U.MOIS_LONG[auj.m - 1]} ${auj.y}</div><div>N° ……/DC/PDG/ad/${String(mo).padStart(2, '0')}-${yy}</div></div></div>
      <h1>ÉTAT DES DOTATIONS DE FRAIS DE TRANSPORT<br>EN ESPÈCES ET BONS DE CARBURANT</h1>
      <div class="dot-mois">MOIS ${esc(deMois)}</div>
      <div class="dot-chif"><div><span>Bénéficiaires</span><b>${nbBenef}</b></div><div><span>Dotations autorisées</span><b>${f(e.aut)}</b></div><div><span>Coupons</span><b>${f(e.cou)}</b></div><div><span>Espèces</span><b>${f(e.esp)}</b></div><div><span>Écart</span><b>${f(e.ecart)}</b></div></div>
      <h2>1. Répartition des dotations du mois</h2>
      <table class="dot-t"><thead><tr><th rowspan="2" class="n">N°</th><th rowspan="2" class="l">UTILISATEURS</th><th rowspan="2">DOTATIONS<br>AUTORISÉES</th><th colspan="2">RÉPARTITION</th><th rowspan="2">ÉCART</th><th rowspan="2">EXPLICATIONS</th></tr><tr><th>COUPONS</th><th>ESPÈCES</th></tr></thead>
      <tbody>${e.L.map((r, i) => { const ec = P.ecartDotation(r); return `<tr class="${/coffre/i.test(r.explication || '') ? 'hl' : ''}"><td class="n">${i + 1}</td><td class="l"><b>${esc(r.utilisateur || '')}</b></td><td class="r">${f(U.n0(r.dotation))}</td><td class="r">${f(U.n0(r.coupons))}</td><td class="r">${f(U.n0(r.especes))}</td><td class="r">${ec ? f(ec) : ''}</td><td class="${/interim|intérim|prorata|coffre/i.test(r.explication || '') ? 'b' : ''}">${esc(r.explication || '')}</td></tr>`; }).join('')}
      <tr class="tot"><td></td><td class="l">TOTAL</td><td class="r">${f(e.aut)}</td><td class="r">${f(e.cou)}</td><td class="r">${f(e.esp)}</td><td class="r">${e.ecart ? f(e.ecart) : ''}</td><td></td></tr>
      <tr class="tot"><td></td><td class="l">TOTAL DISTRIBUÉ ${esc(deMois)} (coupons + espèces)</td><td></td><td class="r" colspan="2">${f(e.distribue)}</td><td></td><td class="b">${esc(U.isBlank(e.c.note) ? '' : e.c.note)}</td></tr></tbody></table>
      <div class="dot-2c">
        <div><h2>2. Coupons dans le coffre</h2>
          <table class="dot-t dot-s"><tbody>
            <tr><td class="l">Solde des coupons au 1er ${esc(nomMois)} ${yy}</td><td class="sg"></td><td class="r"><b>${f(e.solde)}</b></td></tr>
            <tr><td class="l">Coupons distribués (dotations du mois)</td><td class="sg">−</td><td class="r">${f(e.cou)}</td></tr>
            <tr><td class="l">Sorties de coupons en cours de mois${sorties.length ? ' (' + sorties.length + ')' : ''}</td><td class="sg">−</td><td class="r">${f(e.sorties)}</td></tr>
            <tr class="tot"><td class="l">Restant dans le coffre avant commande</td><td class="sg">=</td><td class="r">${f(e.restant)}</td></tr>
            ${e.nbEntrees ? `<tr><td class="l">Coupons entrés au coffre (${e.nbEntrees} entrée(s))</td><td class="sg">+</td><td class="r">${f(e.entrees)}</td></tr>` : `<tr><td class="l">Commande du mois</td><td class="sg">+</td><td class="r">${f(e.commande)}</td></tr>`}
            <tr class="tot"><td class="l">Solde des coupons ${e.nbEntrees ? 'après entrées' : 'après commande'}</td><td class="sg">=</td><td class="r">${f(e.apres)}</td></tr>
            ${e.compte !== null ? `<tr><td class="l">Comptage du coffre${e.c.date_comptage ? ' le ' + esc(U.fmtDate(e.c.date_comptage)) : ''}</td><td class="sg"></td><td class="r"><b>${f(e.compte)}</b></td></tr><tr><td class="l">Écart comptage / solde après commande</td><td class="sg"></td><td class="r"><b>${f(e.compte - U.n0(e.apres))}</b></td></tr>` : ''}</tbody></table></div>
        <div><h2>3. Commande des coupons pour le mois ${esc(deMois)}</h2>
          <table class="dot-t dot-s dot-cmd"><colgroup><col style="width:30%"><col style="width:13%"><col style="width:14%"><col style="width:21%"><col style="width:22%"></colgroup><thead><tr><th class="l">Carnets</th><th>Nombre</th><th>Coupons</th><th>Valeur carnet</th><th>Montant</th></tr></thead><tbody>
            ${lignesCmd.map(([k, v]) => `<tr><td class="l">Carnets de ${U.fmtNum(v)}</td><td>${U.n0(e.c[k])}</td><td>${U.n0(e.c[k]) * parCarnet()}</td><td class="r">${f(v * parCarnet())}</td><td class="r">${f(U.n0(e.c[k]) * v * parCarnet())}</td></tr>`).join('')}
            <tr class="tot"><td class="l">Total commande</td><td>${nbCarnets}</td><td>${nbCarnets * parCarnet()}</td><td></td><td class="r">${f(e.commande)}</td></tr></tbody></table>
          </div>
      </div>
      ${sorties.length ? `<h2>Détail des sorties de coupons en cours de mois</h2>
      <table class="dot-t dot-s"><thead><tr><th>Date</th><th>Réf. coupon</th><th class="l">Remis à</th><th class="l">Motif</th><th>Coupons</th><th>Montant</th></tr></thead><tbody>
        ${sorties.map(r => `<tr><td>${esc(U.fmtDate(r.date) || '')}</td><td>${esc(r.ref_coupon || '')}</td><td class="l">${esc(r.beneficiaire || '')}</td><td class="l">${esc(r.motif || '')}${r.note ? ' · ' + esc(r.note) : ''}</td><td>${U.n0(r.nombre)} × ${f(U.n0(r.valeur))}</td><td class="r">${f(U.n0(r.valeur) * U.n0(r.nombre))}</td></tr>`).join('')}</tbody></table>` : ''}
      <h2>4. Besoins nets du mois (coupons et frais de déplacement)</h2>
      <table class="dot-t dot-s dot-bes"><tbody><tr><td class="l">Coupons</td><td class="r">${f(e.cou)}</td><td class="l">Espèces</td><td class="r">${f(e.esp)}</td><td class="l"><b>TOTAL</b></td><td class="r"><b>${f(e.distribue)}</b></td></tr></tbody></table>
      <table class="dot-t dot-sig"><tr>${[1, 2, 3, 4].map(i => S.param('dot_sig' + i, ['', 'Préparé par l’AD', 'Vérifié par : DRE et DFC', 'Certifié par : DRHJ', 'Approuvé par : DGA'][i])).map(x => `<td>${esc(x || '')}</td>`).join('')}</tr><tr class="sp"><td></td><td></td><td></td><td></td></tr></table>
    </div>`;
  };
  // Une seule page A4 : on réduit un peu si le document dépasse la hauteur
  P.fitA4 = function () {
    const z = document.getElementById('printzone'); if (!z) return;
    z.classList.add('memo-print');
    const body = z.querySelector('.pbody'), st = document.getElementById('printpage');
    const h = body ? body.scrollHeight : 0;
    if (h > 1030 && st) st.textContent += ` #printzone .pbody { zoom: ${Math.max(0.6, 1030 / h).toFixed(3)}; }`;
  };
  P.printDotations = m => { UI.printDoc('Dotations carburant · ' + mLong(m), P.dotHtml(m), true); P.fitA4(); };
  P.dotations = function (el, C) {
    const m = curMois();
    const e = P.etatDotations(m);
    P.head(el, 'Coupons carburant mois', 'État mensuel des dotations de transport (coupons et espèces) et du stock de coupons dans le coffre. « Préparer le mois » reprend la liste des bénéficiaires et le solde du mois précédent.', [
      { label: '🖨 Imprimer l’état du mois (A4)', primary: true, run: () => (e.L.length ? P.printDotations(m) : UI.toast('Prépare d’abord l’état du mois', 'err')) },
      { label: 'Exporter (Excel)', run: () => Exporter.many([{ cfg: CFG.dotMois(C, m), sheet: 'Dotations ' + m }, { cfg: CFG.dotBenef(C), sheet: 'Bénéficiaires' }], 'Dotations carburant ' + m) }
    ]);
    const nextNeed = U.sum(S.all('dotations').filter(r => r.actif !== 'Non' && r.repartition === 'Coupons').map(r => r.dotation)) || e.cou;
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Dotations autorisées', value: U.fmtNum(e.aut), sub: e.L.length + ' bénéficiaire(s)' }),
      UI.kpi({ label: 'Coupons distribués', value: U.fmtNum(e.cou), sub: 'FCFA' }),
      UI.kpi({ label: 'Espèces', value: U.fmtNum(e.esp), sub: 'FCFA' }),
      UI.kpi({ label: 'Écart du mois', value: U.fmtNum(e.ecart), sub: e.aExpliquer.length ? e.aExpliquer.length + ' ligne(s) à expliquer' : (P.formuleTexte ? P.formuleTexte('coupons_ecart') : 'coupons + espèces − dotation'), tone: e.aExpliquer.length ? 'red' : (e.ecart ? 'orange' : 'green') }),
      UI.kpi({ label: 'Coupons dans le coffre', value: e.apres === null ? '—' : U.fmtNum(e.apres), sub: 'après distribution et commande', tone: e.apres !== null && e.apres < nextNeed ? 'red' : 'green' })
    ].join('');
    const bar = P.section(el, 'tabs');
    bar.innerHTML = [['etat', 'État du mois'], ['sorties', 'Sorties de coupons (' + sortiesMois(m).length + ')'], ['benef', 'Bénéficiaires (' + S.all('dotations').length + ')'], ['histo', 'Historique']].map(([id, l]) => `<button class="tab ${P.dotTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.dotTab = b.dataset.tab; App.render(); });
    const box = P.section(el, 'tab-body');
    if (P.dotTab === 'benef') { UI.grid(box, CFG.dotBenef(C)); return; }
    if (P.dotTab === 'sorties' && P.dotSorties) { P.dotSorties(box, C, m); return; }
    if (P.dotTab === 'histo') {
      const mois = [...new Set(S.all('dotations_mois').map(r => r.mois))].sort().reverse();
      const c = P.card(box, 'Mois enregistrés');
      c.innerHTML = `<table class="evlist"><thead><tr><th>Mois</th><th class="num">Autorisé</th><th class="num">Coupons</th><th class="num">Espèces</th><th class="num">Écart</th><th class="num">Commande</th><th class="num">Coffre après</th><th></th></tr></thead><tbody>${mois.map(x => { const k = P.etatDotations(x); return `<tr><td><b>${esc(cap(mLong(x)))}</b></td><td class="num">${U.fmtNum(k.aut)}</td><td class="num">${U.fmtNum(k.cou)}</td><td class="num">${U.fmtNum(k.esp)}</td><td class="num">${U.fmtNum(k.ecart)}</td><td class="num">${U.fmtNum(k.commande)}</td><td class="num">${k.apres === null ? '' : U.fmtNum(k.apres)}</td><td class="nowrap"><button class="mini" data-om="${x}">Ouvrir</button> <button class="mini" data-pm="${x}">${UI.lu('printer')}</button></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Aucun mois</td></tr>'}</tbody></table>`;
      c.querySelectorAll('[data-om]').forEach(b => b.onclick = () => { P.dotMois = b.dataset.om; P.dotTab = 'etat'; App.render(); });
      c.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => P.printDotations(b.dataset.pm));
      return;
    }
    const tb = P.card(box, '');
    tb.innerHTML = `<div class="toolbar"><button class="btn" data-mm="-1">${UI.lu('chevron-left')}</button><label>Mois : <input type="month" id="dotm" value="${m}"></label><button class="btn" data-mm="1">${UI.lu('chevron-right')}</button><span class="grow"></span>${e.L.length ? '' : `<button class="btn primary" id="dotprep">${UI.lu('plus')} Préparer l’état de ${esc(mLong(m))}</button>`}</div>`;
    tb.querySelector('#dotm').onchange = ev => { P.dotMois = ev.target.value || null; App.render(); };
    tb.querySelectorAll('[data-mm]').forEach(b => b.onclick = () => { P.dotMois = b.dataset.mm === '1' ? moisSuiv(m) : moisPrec(m); App.render(); });
    const pb = tb.querySelector('#dotprep'); if (pb) pb.onclick = () => P.preparerMois(m);
    if (!e.L.length) { tb.insertAdjacentHTML('beforeend', `<p class="muted">Pas encore d’état pour ${esc(mLong(m))}. Le bouton le prépare à partir des bénéficiaires, avec le solde du coffre repris du mois précédent${P.soldePropose(m) !== null ? ' (' + U.fmtNum(P.soldePropose(m)) + ' FCFA)' : ''}.</p>`); return; }
    const wrap = P.section(box, 'dot-wrap');
    UI.grid(P.section(wrap, ''), CFG.dotMois(C, m));
    const side = P.section(wrap, 'dot-side');
    const cc = P.card(side, 'Coupons dans le coffre');
    const c = e.c;
    cc.innerHTML = `<div class="form">
      <label class="fld"><span>Solde au 1er ${esc(mLong(m))}</span><input type="text" data-num data-money name="solde_debut" value="${c.solde_debut === null || c.solde_debut === undefined ? '' : U.fmtNum(c.solde_debut)}"><small>Proposé : ${P.soldePropose(m) === null ? '—' : U.fmtNum(P.soldePropose(m))}</small></label>
      ${VALEURS.map(([k, v]) => `<label class="fld"><span>Carnets de ${U.fmtNum(v)} commandés</span><input type="text" data-num name="${k}" value="${U.n0(c[k]) || ''}"><small>1 carnet = ${parCarnet()} coupons = ${U.fmtNum(v * parCarnet())} FCFA</small></label>`).join('')}
      <label class="fld full"><span>Note sur l’écart</span><input type="text" name="note" value="${esc(c.note || '')}" placeholder="ex. 90 000 dans le coffre (GE Douala et fourgonnettes)"></label></div>
      <table class="evlist"><tr><td>Coupons distribués</td><td class="num">${U.fmtNum(e.cou)}</td></tr><tr><td>Sorties en cours de mois${e.nbSorties ? ' (' + e.nbSorties + ')' : ''}</td><td class="num">${U.fmtNum(e.sorties)}</td></tr><tr><td>Restant avant commande</td><td class="num"><b>${e.restant === null ? '—' : U.fmtNum(e.restant)}</b></td></tr><tr><td>Commande</td><td class="num">${U.fmtNum(e.commande)}</td></tr><tr class="tot"><td>Solde après commande</td><td class="num">${e.apres === null ? '—' : U.fmtNum(e.apres)}</td></tr></table>
      ${e.apres !== null && e.apres < nextNeed ? `<p class="lg-err">${UI.lu('triangle-alert')} Le coffre ne couvre pas la prochaine distribution (${U.fmtNum(nextNeed)}). Commande à prévoir : ${U.fmtNum(nextNeed - e.apres)} FCFA.</p>` : ''}`;
    cc.querySelectorAll('input[name]').forEach(inp => inp.onchange = async () => {
      const v = inp.hasAttribute('data-num') ? U.num(inp.value) : (inp.value || null);
      const row = { [inp.name]: v };
      if (c.id) await S.update('coupons_mois', c.id, row); else await S.insert('coupons_mois', Object.assign({ mois: m }, row));
    });
    if (P.dotCommande) P.dotCommande(side, m, e, nextNeed);
    const pv = P.card(side, 'Aperçu A4');
    pv.innerHTML = `<div class="memo-screen dot-prev">${P.dotHtml(m)}</div>`;
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Urgences : écart sans explication, coffre insuffisant, état du mois pas encore prêt
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    ex0(C, ev, T, X);
    const m = moisIso(T), e = P.etatDotations(m);
    C.dotations = e;
    if (S.all('dotations').length && !e.L.length && U.ymd(T).d >= S.paramNum('jour_dotations', 1)) ev({ date: T, quoi: 'Préparer l’état des dotations carburant de ' + mLong(m), statut: 'à faire', sujet: 'Carburant', page: 'dotations', ord: 134, bloc: 1 });
    if (e.aExpliquer.length) ev({ date: T, quoi: 'Dotations carburant : ' + e.aExpliquer.length + ' écart(s) sans explication', statut: 'à suivre', sujet: 'Carburant', page: 'dotations', ord: 135, bloc: 2 });
    const need = U.sum(S.all('dotations').filter(r => r.actif !== 'Non' && r.repartition === 'Coupons').map(r => r.dotation));
    if (e.L.length && e.apres !== null && need && e.apres < need) ev({ date: T, quoi: 'Commander des coupons carburant : il manque ' + U.fmtNum(need - e.apres) + ' FCFA pour la prochaine distribution', statut: 'à faire', sujet: 'Carburant', page: 'dotations', ord: 136, bloc: 1 });
  };
  if (L.PARAMS && !L.PARAMS.some(p => p.cle === 'jour_dotations')) L.PARAMS.push({ cle: 'jour_dotations', libelle: 'Dotations carburant : rappeler de préparer l’état à partir du (jour du mois)', def: 1, type: 'number' });
  // Données de départ : état d’octobre 2026 tiré du fichier de l’utilisateur
  const ensure0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ensure0();
    if (S.param('init_v18_dot', '') === 'oui') return;
    App.step && App.step('Coupons carburant d’octobre…');
    try {
      const j = await fetch('dotations-2026-10.json').then(r => r.json());
      if (!S.all('dotations').length) await S.batchInsert('dotations', j.lignes.map(([u, d, c, e2], i) => ({ utilisateur: u, dotation: d, repartition: c >= e2 && c > 0 ? 'Coupons' : 'Espèces', actif: 'Oui', ordre: i + 1 })));
      if (!lignesMois(j.mois).length) await S.batchInsert('dotations_mois', j.lignes.map(([u, d, c, e2, x], i) => ({ mois: j.mois, utilisateur: u, dotation: d, coupons: c, especes: e2, explication: x || null, ordre: i + 1 })));
      if (!coupMois(j.mois)) await S.insert('coupons_mois', { mois: j.mois, solde_debut: j.solde_debut, c10000: j.c10000, c5000: j.c5000, c3000: j.c3000, note: 'L’écart de 90 000 FCFA correspond aux coupons GE Douala et fourgonnettes gardés dans le coffre' });
    } catch (e) { console.warn('Dotations de départ non chargées', e); }
    await S.setParam('init_v18_dot', 'oui', 'Dotations carburant d’octobre 2026 chargées');
  };
  const badge0 = App.badge;
  App.badge = (id, C) => (id === 'dotations' ? [C.dotations ? C.dotations.aExpliquer.length : 0, 'red'] : badge0(id, C));
  if (App.CREER) { const g = App.CREER.find(x => x[0] === 'Moyens généraux'); if (g) g[1].push(['État des dotations carburant', 'ticket', () => { P.dotTab = 'etat'; App.go('dotations'); }]); }
  const idx0 = App.searchIndex;
  App.searchIndex = function () { const idx = idx0(); for (const r of S.all('dotations')) idx.push({ label: r.utilisateur, detail: 'Dotation carburant · ' + U.fmtNum(r.dotation) + ' FCFA · ' + (r.repartition || ''), page: 'dotations', table: 'dotations', id: r.id, txt: U.norm(r.utilisateur + ' dotation carburant coupons') }); return idx; };
  const go0 = App.go;
  App.go = function (page, hl) { if (hl && hl.table === 'dotations') P.dotTab = 'benef'; return go0.call(App, page, hl); };
})(window);

// Menu moderne : groupes avec icône, repliables, ordre par domaine
(function (G) {
  const esc = U.esc;
  const ALL = {};
  for (const g of App.MENU) for (const it of g.items) ALL[it[0]] = it;
  ALL.dotations = ['dotations', 'Coupons carburant mois', 'ticket'];
  const pick = ids => ids.filter(id => ALL[id]).map(id => ALL[id]);
  const used = new Set();
  const NEW = [
    { group: null, items: ['accueil', 'urgences', 'priorite'] },
    { group: 'PDG', icon: 'crown', items: ['agenda', 'pdg', 'versements', 'docs_pdg', 'personnel'] },
    { group: 'Études & Projets', icon: 'folder-kanban', items: ['projets', 'bc', 'historique'] },
    { group: 'Finances et achats', icon: 'wallet', items: ['factures', 'prestataires'] },
    { group: 'Véhicules et carburant', icon: 'car', items: ['parc', 'dotations'] },
    { group: 'Moyens généraux', icon: 'package', items: ['stock', 'contrats', 'dossiers', 'taches'] },
    { group: 'Communication', icon: 'mail', items: ['courrier', 'flotte', 'contacts'] },
    { group: 'Pilotage', icon: 'chart-column', items: ['indicateurs', 'rapport'] },
    { group: 'Système', icon: 'settings', items: ['securite', 'parametres', 'donnees', 'aide'] }
  ].map(g => { g.items.forEach(i => used.add(i)); return { group: g.group, icon: g.icon, items: pick(g.items) }; });
  used.add('carburant'); used.add('acf'); // ACF : onglet de Parc automobile depuis la v1.10.15 // Entretien Véhicules : onglet de Parc automobile depuis la v1.10.15
  const rest = Object.keys(ALL).filter(id => !used.has(id));
  if (rest.length) NEW[NEW.length - 2].items.push(...pick(rest));
  App.MENU.splice(0, App.MENU.length, ...NEW);
  if (App.ALT) { App.ALT.k = 'dotations'; if (App.RACCOURCIS && App.RACCOURCIS[2]) App.RACCOURCIS[2][1] = Object.keys(App.ALT).map(k => ['Alt + ' + k.toUpperCase(), App.title(App.ALT[k])]); }
  // Menus en groupes dépliables : tous pliés au démarrage ; un groupe ouvert le reste jusqu'au clic suivant.
  const ouverts = {};
  let pageVue;
  App.renderNav = function () {
    const C = App.C, nav = document.getElementById('nav');
    const sc = nav.scrollTop;
    const o = ouverts;
    // En arrivant sur une page d'un groupe fermé (recherche, raccourci), ce groupe s'ouvre et reste ouvert
    if (App.page !== pageVue) {
      const premier = pageVue === undefined;
      pageVue = App.page;
      const g = !premier && App.MENU.find(x => x.group && x.items.some(i => i[0] === App.page));
      if (g) o[g.group] = true;
    }
    nav.innerHTML = App.MENU.map(g => {
      const items = g.items.map(([id, label, ic]) => { const [n, tone] = App.badge(id, C); return { id, label, ic, n, tone }; });
      const shut = g.group && !o[g.group];
      const sum = items.reduce((a, i) => a + (i.n || 0), 0), red = items.some(i => i.n && i.tone === 'red');
      const head = g.group ? `<button class="nav-g2 ${shut ? 'shut' : ''}" data-g="${esc(g.group)}" aria-expanded="${!shut}">${g.icon ? UI.lu(g.icon, 'gi') : ''}<span>${esc(g.group)}</span>${shut && sum ? `<b class="pill ${red ? 'red' : 'orange'}">${sum}</b>` : ''}${UI.lu('chevron-down', 'chev')}</button>` : '';
      return `<div class="nav-sec">${head}<div class="nav-items" ${shut ? 'hidden' : ''}>${items.map(i => `<a class="nav-i ${App.page === i.id ? 'on' : ''}" href="#/${i.id}" data-id="${i.id}" title="${esc(i.label)}">${App.icon(i.ic)}<span>${esc(i.label)}</span>${i.n ? `<b class="pill ${i.tone}">${i.n}</b>` : ''}</a>`).join('')}</div></div>`;
    }).join('');
    nav.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const k = b.dataset.g; o[k] = !o[k]; App.renderNav(); });
    nav.scrollTop = sc;
  };
})(window);
