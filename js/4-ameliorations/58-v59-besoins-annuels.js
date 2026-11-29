// v59 (02/11, 23:34) :
// 1. Achats : fiche d’état des besoins annuels par direction (procédure des achats : besoins exprimés par les unités, art. 3 ;
//    état global visé par l’AD et transmis au Responsable du budget et au DFC, art. 7 ; comparaison avec le stock, art. 42 ;
//    pas d’achat hors budget). Onglet « Besoins annuels » : tableau par année et par direction, fiche Excel à envoyer aux
//    directions, impression A4, import de la fiche remplie (Remplacer, Fusionner ou Ajouter), puis « Commander » qui
//    passe les besoins d’un trimestre ou de l’année dans « Besoins » (état global, bon de commande).
//    Directions : liste « directions_besoins » (Paramètres > Listes), par défaut DG, DFC, DRHJ, DRE, DC TRAINING, QHSE & Études.
// 2. Tous les tableaux : bouton « Exporter / Importer » (Excel ou Word), import en Ajouter, Fusionner ou Remplacer.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(Math.round(v)));
  const n = s => (U.norm ? U.norm(s) : String(s || '').toLowerCase().trim());
  const auj = () => U.iso(U.todayReal());

  // ---------- Valeurs de départ (modifiables dans Paramètres) ----------
  const DIRECTIONS0 = ['DG', 'DFC', 'DRHJ', 'DRE', 'DC TRAINING', 'QHSE & Études'];
  if (L.LISTES && !L.LISTES.directions_besoins) L.LISTES.directions_besoins = 'Achats : directions de la fiche des besoins annuels';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.directions_besoins) L.DEFAULT_LISTES.directions_besoins = DIRECTIONS0.map(x => [x]);
  if (L.LISTES && !L.LISTES.priorites_besoins) L.LISTES.priorites_besoins = 'Achats : priorité d’un besoin annuel';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.priorites_besoins) L.DEFAULT_LISTES.priorites_besoins = [['Haute'], ['Normale'], ['Basse']];
  const PRM = [
    { cle: 'besoins_an_titre', libelle: 'Besoins annuels : titre de la fiche', def: 'FICHE D’ÉTAT DES BESOINS ANNUELS', type: 'text' },
    { cle: 'besoins_an_lignes', libelle: 'Besoins annuels : lignes vides ajoutées à la fiche Excel', def: 20, type: 'number' },
    { cle: 'besoins_an_visas', libelle: 'Besoins annuels : visas en bas de la fiche (séparés par ;)', def: 'Le Chef de direction;L’Attaché de Direction;Le Responsable du budget / Le DFC;Le PDG', type: 'text' },
    { cle: 'besoins_an_limite_jour', libelle: 'Besoins annuels : date limite de remise, jour', def: 15, type: 'number' },
    { cle: 'besoins_an_limite_mois', libelle: 'Besoins annuels : date limite de remise, mois (11 = novembre de l’année précédente)', def: 11, type: 'number' },
    { cle: 'besoins_an_rappel', libelle: 'Besoins annuels : rappel dans les urgences (jours avant la date limite)', def: 10, type: 'number' },
    { cle: 'besoins_an_statut', libelle: 'Besoins annuels : statut des besoins créés par « Commander » (Exprimé ou Validé)', def: 'Validé', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => t === 'besoins_annuels' ? 'Besoins annuels' : n0(t); }

  const directions = () => { let l = []; try { l = S.listValues('directions_besoins') || []; } catch (e) { } return l.length ? l : DIRECTIONS0; };
  const priorites = () => { let l = []; try { l = S.listValues('priorites_besoins') || []; } catch (e) { } return l.length ? l : ['Haute', 'Normale', 'Basse']; };
  const PER = [['t1', 'T1', '1er trimestre'], ['t2', 'T2', '2e trimestre'], ['t3', 'T3', '3e trimestre'], ['t4', 'T4', '4e trimestre']];
  P.besoinAnQte = r => { const s = PER.reduce((a, [k]) => a + (U.num(r[k]) || 0), 0); return s || U.num(r.quantite) || 0; };
  const qtePer = (r, per) => { if (per === 'an') return P.besoinAnQte(r); const q = U.num(r[per]); if (q !== null) return q; return PER.every(([k]) => U.num(r[k]) === null) && U.num(r.quantite) !== null ? null : 0; };
  const stockDispo = des => { const a = (S.all('stock_articles') || []).find(x => n(x.designation) === n(des)); if (!a) return null; const C = App.C; const o = C && C.stock && (C.stock.articles || C.stock.rows || []).find && (C.stock.articles || C.stock.rows || []).find(x => x.row && x.row.id === a.id); return o && o.actuel !== undefined ? o.actuel : null; };
  const prixStock = des => { const a = (S.all('stock_articles') || []).find(x => n(x.designation) === n(des)); return a ? U.num(a.prix || a.prix_unitaire || a.pu) : null; };

  // ---------- Entrées et sorties du stock rapprochées des besoins annuels ----------
  // Une sortie de stock porte la direction (colonne « Direction ou département », liste « unites » : « DG : Direction générale »).
  // On compare par le code avant « : » (DG, DFC, DRHJ, DRE, DC TRAINING, QHSE & Études).
  const code = v => n(String(v || '').split(':')[0]).replace(/\s+/g, ' ').trim();
  P.besDirCode = code;
  P.besMouvements = function (an) {
    const ent = new Map(), sor = new Map(), sorDir = new Map(), horsFiche = [];
    const fiche = new Set(lignesAn(an).map(r => code(r.direction) + '|' + n(r.article)));
    for (const m of S.all('stock_mouvements')) {
      if (/oui/i.test(m.annule || '') || String(m.date || '').slice(0, 4) !== String(an)) continue;
      const q = U.num(m.quantite) || 0, a = n(m.article);
      if (/^entr/i.test(m.sens || '')) ent.set(a, (ent.get(a) || 0) + q);
      if (/^sort/i.test(m.sens || '')) {
        sor.set(a, (sor.get(a) || 0) + q);
        const d = code(m.unite || m.pour_qui), k = d + '|' + a;
        sorDir.set(k, (sorDir.get(k) || 0) + q);
        if (!fiche.has(k)) horsFiche.push(m);
      }
    }
    return { ent, sor, sorDir, horsFiche, sortiDir: (dir, art) => sorDir.get(code(dir) + '|' + n(art)) || 0 };
  };
  let MV = null, MVcle = '';
  const mv = an => { const k = an + '|' + S.all('stock_mouvements').length + '|' + S.all('besoins_annuels').length; if (!MV || MVcle !== k) { MV = P.besMouvements(an); MVcle = k; } return MV; };

  P.besAn = P.besAn || String(new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0));
  const lignesAn = (an, dir) => S.all('besoins_annuels').filter(r => String(r.annee || '') === String(an) && (!dir || n(r.direction) === n(dir))).sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0) || a.id - b.id);

  // Les directions de la fiche existent aussi dans la liste « unites » (sorties de stock), sinon elles y sont ajoutées
  const ed0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    const r = await ed0.apply(this, arguments);
    try {
      const U1 = S.list('unites');
      if (U1.length) { const manque = directions().filter(d => !U1.some(x => code(x.valeur) === code(d))); if (manque.length) await S.batchInsert('listes', manque.map((v, i) => ({ liste: 'unites', valeur: v, nombre: null, ordre: U1.length + i + 1 }))); }
    } catch (e) { console.warn(e); }
    return r;
  };

  // ---------- Date limite : l’état des besoins de l’année N+1 se remet au plus tard le 15 novembre de l’année N ----------
  P.besoinsEcheance = function () {
    const d0 = U.ymd(U.todayReal()), y = d0.y;
    const j = Number(prm('besoins_an_limite_jour')) || 15, m = Number(prm('besoins_an_limite_mois')) || 11, av = Number(prm('besoins_an_rappel')) || 10;
    const lim = y + '-' + String(m).padStart(2, '0') + '-' + String(j).padStart(2, '0'), cible = String(y + 1);
    const manquent = directions().filter(d => !lignesAn(cible).some(r => code(r.direction) === code(d)));
    const t = U.dn(U.iso(U.todayReal())), dl = U.dn(lim);
    return { annee: cible, limite: lim, manquent, jours: dl - t, actif: t >= dl - av, retard: t > dl };
  };
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const E = P.besoinsEcheance();
      if (!E.actif || !E.manquent.length) return;
      for (const d of E.manquent) ev({ date: U.dn(E.limite), quoi: 'État des besoins annuels ' + E.annee + ' à recevoir : ' + d + ' (au plus tard le ' + U.fmtDate(E.limite) + ')', statut: E.retard ? 'EN RETARD' : 'à faire', sujet: 'Achats', page: 'achats', table: 'besoins_annuels', ord: 157, bloc: E.retard ? 1 : 2 });
    } catch (e) { console.warn('Besoins annuels', e); }
  };

  // ---------- Tableau ----------
  CFG.besoinsAnnuels = an => ({
    id: 'besoins_annuels', table: 'besoins_annuels', title: 'Besoins annuels ' + an,
    rows: () => lignesAn(an).map(r => ({ row: r, id: r.id })),
    statusKey: o => o.row.direction, statusLabel: 'Toutes les directions',
    newRow: () => ({ annee: String(an), priorite: 'Normale', ordre: S.all('besoins_annuels').length + 1 }),
    help: 'Une ligne = un article ou une prestation demandé par une direction pour l’année, réparti par trimestre. Le montant estimé sert à vérifier le budget avant d’engager (lettre du PDG). « Commander » passe les quantités d’un trimestre dans l’onglet Besoins.',
    columns: [
      { key: 'direction', label: 'Direction', width: 130, combo: true, options: () => directions() },
      { key: 'article', label: 'Désignation (article ou prestation)', width: 220, cellCls: 'strong', combo: true, options: () => S.all('stock_articles').map(a => a.designation).filter(Boolean) },
      { key: 'specification', label: 'Spécifications', width: 160 },
      { key: 'unite_mesure', label: 'Unité', width: 70 },
      ...PER.map(([k, l]) => ({ key: k, label: 'Qté ' + l, type: 'number', width: 64 })),
      { key: 'qte_an', label: 'Qté annuelle', calc: true, type: 'int', get: o => P.besoinAnQte(o.row) },
      { key: 'dispo', label: 'En stock', calc: true, type: 'int', noTotal: true, get: o => stockDispo(o.row.article), tone: (o, v) => (v !== null && v !== undefined && v >= P.besoinAnQte(o.row) ? 'green' : '') },
      { key: 'sorti', label: 'Sorti du stock pour la direction', calc: true, type: 'int', get: o => mv(an).sortiDir(o.row.direction, o.row.article) },
      { key: 'reste', label: 'Reste à servir', calc: true, type: 'int', get: o => Math.max(0, P.besoinAnQte(o.row) - mv(an).sortiDir(o.row.direction, o.row.article)), tone: (o, v) => (v === 0 && P.besoinAnQte(o.row) ? 'green' : '') },
      { key: 'conso', label: 'Consommé', calc: true, noTotal: true, get: o => { const q = P.besoinAnQte(o.row); return q ? Math.round(100 * mv(an).sortiDir(o.row.direction, o.row.article) / q) + ' %' : ''; }, tone: (o, v) => (parseInt(v, 10) > 100 ? 'red' : (parseInt(v, 10) >= 80 ? 'orange' : '')) },
      { key: 'prix', label: 'Prix unitaire estimé', type: 'money' },
      { key: 'montant', label: 'Montant estimé', calc: true, type: 'money', get: o => { const p = U.num(o.row.prix) ?? prixStock(o.row.article); return p === null ? null : p * P.besoinAnQte(o.row); } },
      { key: 'justification', label: 'Justification', type: 'longtext', width: 180 },
      { key: 'priorite', label: 'Priorité', options: () => priorites(), tone: (o, v) => /haute/i.test(v || '') ? 'red' : '' },
      { key: 'commande', label: 'Déjà commandé', width: 110, tone: (o, v) => v ? 'green' : '' },
      { key: 'note', label: 'Note', type: 'longtext', width: 140 }
    ]
  });

  // ---------- Fiche A4 ----------
  P.besoinsAnnuelsHtml = function (an, dir) {
    const O = P.syOutils || { entete: t => '<h2>' + esc(t) + '</h2>' };
    const R = lignesAn(an, dir);
    const tot = U.sum(R.map(r => { const p = U.num(r.prix) ?? prixStock(r.article); return p === null ? 0 : p * P.besoinAnQte(r); }));
    const visas = String(prm('besoins_an_visas')).split(';').map(x => x.trim()).filter(Boolean);
    const vides = Math.max(0, 8 - R.length);
    return `<div class="sy ba-fiche">${O.entete(prm('besoins_an_titre') + ' ' + an, 'Direction : <b>' + esc(dir) + '</b> · procédure des achats DC (besoins des unités, art. 3 et 7) · montants en FCFA')}
      <table class="sy-tb ba-tb"><thead><tr><th>N°</th><th>Désignation (article ou prestation)</th><th>Spécifications</th><th>Unité</th>${PER.map(([, l]) => `<th>${l}</th>`).join('')}<th>Qté annuelle</th><th>Prix unitaire estimé</th><th>Montant estimé</th><th>Justification</th><th>Priorité</th></tr></thead><tbody>
      ${R.map((r, i) => { const p = U.num(r.prix) ?? prixStock(r.article); const q = P.besoinAnQte(r); return `<tr><td class="r">${i + 1}</td><td>${esc(r.article || '')}</td><td>${esc(r.specification || '')}</td><td>${esc(r.unite_mesure || '')}</td>${PER.map(([k]) => `<td class="r">${f(U.num(r[k]))}</td>`).join('')}<td class="r"><b>${f(q)}</b></td><td class="r">${f(p)}</td><td class="r">${p === null ? '' : f(p * q)}</td><td>${esc(r.justification || '')}</td><td>${esc(r.priorite || '')}</td></tr>`; }).join('')}
      ${Array.from({ length: vides }, (x, i) => `<tr class="ba-vide"><td class="r">${R.length + i + 1}</td>${'<td></td>'.repeat(12)}</tr>`).join('')}
      <tr class="tot"><td></td><td colspan="10"><b>Total estimé</b></td><td class="r"><b>${f(tot)}</b></td><td colspan="2"></td></tr></tbody></table>
      <p class="sy-note">À remplir par la direction et à remettre à l’Attaché de Direction, qui établit l’état global des besoins et le transmet au Responsable du budget et au DFC. Aucun achat hors budget.</p>
      <div class="ba-visas">${visas.map(v => `<div><b>${esc(v)}</b><br><br><br>………………………………</div>`).join('')}</div></div>`;
  };
  P.besoinsAnnuelsImprimer = function (an, dirs) {
    const html = dirs.map(d => P.besoinsAnnuelsHtml(an, d)).join('<div class="page-break"></div>');
    UI.printDoc(prm('besoins_an_titre') + ' ' + an + (dirs.length === 1 ? ' · ' + dirs[0] : ''), html, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('ba-print'); z.dataset.multi = '1'; }
  };

  // ---------- Fiche Excel (une feuille par direction) ----------
  const charges = {};
  const script = src => charges[src] || (charges[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque introuvable : ' + src)); document.head.appendChild(s); }));
  const libExcel = async () => { if (!G.ExcelJS) await script('lib/exceljs.min.js'); return G.ExcelJS; };
  async function enregistrer(nom, b64, mime) {
    if (G.API.host === 'windows') { const r = await G.API.call({ op: 'saveFile', name: nom, base64: b64, open: true }); if (r && r.path) UI.toast('Fichier enregistré et ouvert : ' + r.path, 'ok'); return; }
    const a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + b64; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); UI.toast('Export prêt : ' + nom, 'ok');
  }
  const b64De = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const ENTETES = ['N°', 'Désignation (article ou prestation)', 'Spécifications', 'Unité', 'Qté T1', 'Qté T2', 'Qté T3', 'Qté T4', 'Qté annuelle', 'Prix unitaire estimé (FCFA)', 'Montant estimé (FCFA)', 'Justification', 'Priorité'];
  const LARG = [5, 34, 22, 9, 8, 8, 8, 8, 10, 14, 15, 30, 10];
  P.besoinsAnnuelsExcel = async function (an, dirs) {
    const X = await libExcel(); const wb = new X.Workbook();
    let logo = null; try { const r = await fetch('img/logo-dc.png'); logo = wb.addImage({ base64: b64De(await r.arrayBuffer()), extension: 'png' }); } catch (e) { }
    const fin = { style: 'thin' }, epais = { style: 'medium' }, gris = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }, rose = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFBE4D5' } };
    const vides = Math.max(0, Number(prm('besoins_an_lignes')) || 0);
    const visas = String(prm('besoins_an_visas')).split(';').map(x => x.trim()).filter(Boolean);
    for (const d of dirs) {
      const ws = wb.addWorksheet(String(d).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0, footer: 0.3 } }, views: [{ state: 'frozen', ySplit: 8 }] });
      ws.columns = LARG.map(w => ({ width: w }));
      if (logo !== null) ws.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 150, height: 46 } });
      ws.mergeCells('C1:M2'); const t = ws.getCell('C1'); t.value = prm('besoins_an_titre') + ' ' + an; t.font = { name: 'Helvetica', size: 14, bold: true }; t.alignment = { horizontal: 'center', vertical: 'middle' };
      // Bloc d’identification : lu à l’import (ne pas déplacer les étiquettes)
      const info = [['Direction :', d], ['Année :', String(an)], ['Établie par :', ''], ['Date :', '']];
      info.forEach(([l, v], i) => { const r = 4 + i; ws.getCell(r, 2).value = l; ws.getCell(r, 2).font = { name: 'Helvetica', size: 10, bold: true }; ws.mergeCells(r, 3, r, 6); const c = ws.getCell(r, 3); c.value = v; c.font = { name: 'Helvetica', size: 10 }; c.border = { bottom: fin }; });
      ws.getCell(1, 1).note = 'Fiche besoins annuels · logiciel Suivi AD';
      const h = ws.getRow(8); ENTETES.forEach((e, j) => { const c = h.getCell(j + 1); c.value = e; c.font = { name: 'Helvetica', size: 10, bold: true }; c.fill = gris; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = { top: epais, bottom: epais, left: j ? fin : epais, right: j === ENTETES.length - 1 ? epais : fin }; }); h.height = 32;
      const R = lignesAn(an, d);
      const nb = R.length + vides;
      for (let i = 0; i < nb; i++) {
        const r = 9 + i, x = R[i] || {};
        const v = [i + 1, x.article || null, x.specification || null, x.unite_mesure || null, U.num(x.t1), U.num(x.t2), U.num(x.t3), U.num(x.t4), null, U.num(x.prix) ?? (x.article ? prixStock(x.article) : null), null, x.justification || null, x.priorite || null];
        if (PER.every(([k]) => U.num(x[k]) === null) && U.num(x.quantite) !== null) v[4] = U.num(x.quantite); // quantité annuelle sans trimestres : mise en T1
        const row = ws.getRow(r);
        v.forEach((val, j) => { const c = row.getCell(j + 1); if (val !== null && val !== undefined) c.value = val; c.font = { name: 'Helvetica', size: 10 }; c.alignment = { vertical: 'middle', horizontal: j === 1 || j === 2 || j === 11 ? 'left' : 'center', wrapText: true }; c.border = { top: fin, bottom: i === nb - 1 ? epais : fin, left: j ? fin : epais, right: j === ENTETES.length - 1 ? epais : fin }; if (j >= 4 && j <= 10) c.numFmt = '# ##0'; });
        row.getCell(9).value = { formula: `IF(SUM(E${r}:H${r})=0,"",SUM(E${r}:H${r}))` };
        row.getCell(11).value = { formula: `IF(OR(I${r}="",J${r}=""),"",I${r}*J${r})` };
        row.getCell(13).dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + priorites().join(',') + '"'] };
        row.height = 20;
      }
      const rt = 9 + nb; ws.mergeCells(rt, 1, rt, 10); const lt = ws.getCell(rt, 1); lt.value = 'Total estimé'; lt.font = { name: 'Helvetica', size: 10, bold: true }; lt.alignment = { horizontal: 'right' }; lt.fill = rose;
      const ct = ws.getCell(rt, 11); ct.value = { formula: `SUM(K9:K${rt - 1})` }; ct.font = { name: 'Helvetica', size: 10, bold: true }; ct.numFmt = '# ##0'; ct.fill = rose;
      for (let j = 1; j <= 13; j++) ws.getCell(rt, j).border = { top: epais, bottom: epais, left: j === 1 ? epais : fin, right: j === 13 ? epais : fin };
      const rn = rt + 2; ws.mergeCells(rn, 1, rn, 13); const nt = ws.getCell(rn, 1); nt.value = 'À remplir par la direction et à remettre à l’Attaché de Direction (état global des besoins transmis au Responsable du budget et au DFC). Aucun achat hors budget.'; nt.font = { name: 'Helvetica', size: 9, italic: true };
      const rv = rn + 2, pas = Math.floor(13 / Math.max(1, visas.length));
      visas.forEach((v, i) => { const c1 = 1 + i * pas, c2 = i === visas.length - 1 ? 13 : c1 + pas - 1; ws.mergeCells(rv, c1, rv, c2); const c = ws.getCell(rv, c1); c.value = v; c.font = { name: 'Helvetica', size: 10, bold: true }; c.alignment = { horizontal: 'center' }; ws.mergeCells(rv + 4, c1, rv + 4, c2); const s = ws.getCell(rv + 4, c1); s.value = '………………………………'; s.alignment = { horizontal: 'center' }; });
      ws.pageSetup.printArea = 'A1:M' + (rv + 4); ws.pageSetup.printTitlesRow = '8:8';
    }
    const nom = (prm('besoins_an_titre') + ' ' + an + (dirs.length === 1 ? ' ' + dirs[0] : '')).replace(/[\\/:*?"<>|’]+/g, ' ').replace(/\s+/g, ' ').trim();
    await enregistrer(nom + '.xlsx', b64De(await wb.xlsx.writeBuffer()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };

  // ---------- Import de fiches remplies (ou d’un export du tableau) ----------
  const texte = v => { if (v === null || v === undefined) return ''; if (typeof v === 'object') { if (v.richText) return v.richText.map(x => x.text).join(''); if ('result' in v) return texte(v.result); if (v.text) return String(v.text); if (v instanceof Date) return U.iso(v); } return String(v).trim(); };
  const nombre = v => { const t = texte(v); if (!t) return null; const x = U.num(t.replace(/\s| | /g, '').replace(',', '.')); return x; };
  const CHAMPS = [['article', /^d[ée]signation|^article/], ['specification', /^sp[ée]cif/], ['unite_mesure', /^unit[ée]$|^unit[ée] de|^unit[ée]\b/], ['t1', /t1\b|1er trim/], ['t2', /t2\b|2e trim/], ['t3', /t3\b|3e trim/], ['t4', /t4\b|4e trim/], ['quantite', /^qt[ée] annuelle|^quantit[ée]/], ['prix', /^prix/], ['justification', /^justif/], ['priorite', /^priorit/], ['direction', /^direction/], ['annee', /^ann[ée]e/], ['note', /^note|^observ/], ['commande', /^d[ée]j[aà] command/]];
  async function lireFiches(file, anDefaut) {
    const X = await libExcel(); const wb = new X.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    const out = [];
    wb.eachSheet(ws => {
      let dir = '', an = '', hRow = 0;
      for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
        const row = ws.getRow(r);
        for (let c = 1; c <= Math.min(20, ws.columnCount || 20); c++) {
          const t = n(texte(row.getCell(c).value));
          if (/^direction\s*:?$/.test(t) && !dir) { for (let k = c + 1; k <= c + 6; k++) { const v = texte(row.getCell(k).value); if (v) { dir = v; break; } } }
          if (/^annee\s*:?$|^année\s*:?$/.test(t) && !an) { for (let k = c + 1; k <= c + 6; k++) { const v = texte(row.getCell(k).value); if (v) { an = v.replace(/\D/g, '').slice(0, 4); break; } } }
          if (!hRow && /^d[ée]signation|^designation/.test(t)) hRow = r;
        }
        if (hRow) break;
      }
      if (!hRow) return;
      const map = []; ws.getRow(hRow).eachCell({ includeEmpty: true }, (c, i) => { const t = n(texte(c.value)); const ch = CHAMPS.find(([, re]) => re.test(t)); map[i] = ch ? ch[0] : null; });
      const rows = [];
      for (let r = hRow + 1; r <= ws.rowCount; r++) {
        const o = {}; ws.getRow(r).eachCell({ includeEmpty: false }, (c, i) => { const k = map[i]; if (!k) return; const v = c.value; o[k] = ['t1', 't2', 't3', 't4', 'quantite', 'prix'].includes(k) ? nombre(v) : texte(v); });
        if (/^total/i.test(o.article || '') || /^total/i.test(texte(ws.getRow(r).getCell(1).value))) break;
        if (!o.article) continue;
        // « Qté annuelle » calculée par la fiche : gardée seulement s’il n’y a pas de trimestres
        if (PER.some(([k]) => o[k] !== null && o[k] !== undefined)) delete o.quantite;
        o.direction = o.direction || dir || ws.name; o.annee = String(o.annee || an || anDefaut);
        Object.keys(o).forEach(k => { if (o[k] === '' || o[k] === undefined) delete o[k]; });
        rows.push(o);
      }
      if (rows.length) out.push({ feuille: ws.name, rows });
    });
    return out;
  }
  P.besoinsAnnuelsImporter = async function (file) {
    const an = P.besAn;
    let lu;
    try { lu = await lireFiches(file, an); } catch (e) { UI.modal('Import impossible', `<p>Le fichier n’a pas pu être lu : ${esc(e.message || e)}</p>`); return; }
    const rows = lu.flatMap(x => x.rows);
    if (!rows.length) { UI.modal('Rien à importer', '<p>Aucune ligne remplie trouvée. La fiche doit garder la ligne de titres (« Désignation », « Qté T1 »…) et, au-dessus, « Direction : » et « Année : ».</p>'); return; }
    // Regroupement par direction et année
    const g = new Map(); rows.forEach(r => { const k = r.annee + '|' + r.direction; if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
    const html = `<p>Contenu trouvé dans <b>${esc(file.name)}</b> :</p><table class="evlist"><thead><tr><th>Direction</th><th>Année</th><th class="num">Lignes du fichier</th><th class="num">Lignes déjà dans le logiciel</th></tr></thead><tbody>
      ${[...g.entries()].map(([k, L1]) => { const [a, d] = k.split('|'); return `<tr><td><b>${esc(d)}</b></td><td>${esc(a)}</td><td class="num">${L1.length}</td><td class="num">${lignesAn(a, d).length}</td></tr>`; }).join('')}</tbody></table>
      <p class="help"><b>Remplacer</b> efface les lignes actuelles de ces directions pour ces années, puis met celles du fichier. <b>Fusionner</b> met à jour les articles déjà présents (même désignation) et ajoute les nouveaux. <b>Ajouter</b> garde tout et ajoute les lignes du fichier.</p>
      <label class="chk"><input type="checkbox" id="ba_cmd"> Ensuite, passer ces besoins en commande</label>`;
    let enchaîner = false;
    const v = await UI.modal('Importer les besoins annuels', html, [{ label: 'Annuler', value: null }, { label: 'Remplacer', value: 'rempl', danger: true }, { label: 'Fusionner', value: 'fusion' }, { label: 'Ajouter', value: 'ajout', primary: true }], { wide: true, onOpen: ov => { const c = ov.querySelector('#ba_cmd'); c.onchange = () => { enchaîner = c.checked; }; } });
    if (!v) return;
    if (v !== 'ajout' && P.estUtilisateur && P.estUtilisateur() && P.demanderAdmin && !(await P.demanderAdmin('Remplacer ou fusionner les besoins annuels'))) return;
    let aj = 0, maj = 0, sup = 0;
    await S.undoable('Import des besoins annuels', async () => {
      for (const [k, L1] of g.entries()) {
        const [a, d] = k.split('|');
        const exist = lignesAn(a, d);
        if (v === 'rempl') { for (const r of exist) { await S.remove('besoins_annuels', r.id); sup++; } }
        const nouveaux = [];
        for (const r of L1) {
          const ex = v === 'fusion' ? exist.find(x => n(x.article) === n(r.article) && n(x.specification || '') === n(r.specification || '')) || exist.find(x => n(x.article) === n(r.article)) : null;
          if (ex) { const p = {}; Object.entries(r).forEach(([c, val]) => { if (val !== null && val !== undefined && String(val) !== String(ex[c] ?? '')) p[c] = val; }); if (Object.keys(p).length) { await S.update('besoins_annuels', ex.id, p); maj++; } }
          else nouveaux.push(r);
        }
        const base = S.all('besoins_annuels').length;
        if (nouveaux.length) { await S.batchInsert('besoins_annuels', nouveaux.map((r, i) => Object.assign({ priorite: 'Normale', ordre: base + i + 1 }, r))); aj += nouveaux.length; }
      }
    });
    UI.toast(aj + ' ligne(s) ajoutée(s)' + (maj ? ', ' + maj + ' mise(s) à jour' : '') + (sup ? ', ' + sup + ' remplacée(s)' : ''), 'ok');
    const ans = [...new Set(rows.map(r => r.annee))]; if (ans.length === 1) P.besAn = ans[0];
    P.achTab = 'annuel'; App.render();
    if (enchaîner) setTimeout(() => P.besoinsAnnuelsCommander([...new Set(rows.map(r => r.direction))]), 300);
  };

  // ---------- Commander : besoins d’un trimestre (ou de l’année) → onglet Besoins ----------
  P.besoinsAnnuelsCommander = async function (dirsPre) {
    const an = P.besAn;
    const toutes = [...new Set(directions().concat(lignesAn(an).map(r => r.direction).filter(Boolean)))].filter(d => lignesAn(an, d).length);
    if (!toutes.length) { UI.toast('Aucun besoin annuel pour ' + an, 'warn'); return; }
    const m = new Date().getMonth(), perDef = String(new Date().getFullYear()) === String(an) ? PER[Math.floor(m / 3)][0] : 't1';
    const html = `<p class="help">Les quantités choisies passent dans l’onglet « Besoins » (une ligne par article et par direction). Elles suivent ensuite le circuit : état global, validation, bon de commande. Une période déjà commandée n’est pas reprise.</p>
      <label class="fld"><span>Période</span><select id="ba_per">${PER.map(([k, l, ll]) => `<option value="${k}" ${k === perDef ? 'selected' : ''}>${l} · ${ll} ${esc(an)}</option>`).join('')}<option value="an">Toute l’année ${esc(an)}</option></select></label>
      <label class="fld"><span>Statut des besoins créés</span><select id="ba_st">${['Validé', 'Exprimé'].map(s => `<option ${s === prm('besoins_an_statut') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <div class="fld"><span>Directions</span><div class="ann-grp">${toutes.map(d => `<label><input type="checkbox" data-d="${esc(d)}" ${!dirsPre || dirsPre.some(x => n(x) === n(d)) ? 'checked' : ''}> ${esc(d)} <small>(${lignesAn(an, d).length})</small></label>`).join('')}</div></div>`;
    let lu = null;
    const ok = await UI.modal('Commander les besoins annuels ' + an, html, [{ label: 'Annuler', value: null }, { label: 'Passer en besoins', value: 1, primary: true }], { wide: true, onOpen: ov => { const lire = () => { lu = { per: ov.querySelector('#ba_per').value, st: ov.querySelector('#ba_st').value, dirs: [...ov.querySelectorAll('[data-d]')].filter(c => c.checked).map(c => c.dataset.d) }; }; ov.addEventListener('change', lire, true); lire(); } });
    if (!ok || !lu || !lu.dirs.length) return;
    const lib = lu.per === 'an' ? 'Année' : PER.find(p => p[0] === lu.per)[1];
    const deja = r => String(r.commande || '').split(/[,;]\s*/).map(x => x.trim()).filter(Boolean);
    const lignes = [], marques = [];
    let dejaFait = 0;
    for (const d of lu.dirs) for (const r of lignesAn(an, d)) {
      const faits = deja(r);
      if (faits.includes(lib) || faits.includes('Année') || (lib === 'Année' && faits.length)) { dejaFait++; continue; }
      const q = lu.per === 'an' ? P.besoinAnQte(r) : (qtePer(r, lu.per) ?? (lu.per === 't1' ? U.num(r.quantite) : 0));
      if (!q) continue;
      lignes.push({ date: auj(), unite: r.direction, demandeur: r.direction, article: r.article, quantite: q, justification: [r.justification, r.specification ? 'Spécifications : ' + r.specification : ''].filter(Boolean).join(' · ') || null, urgence: /haute/i.test(r.priorite || '') ? 'Urgente' : 'Normale', statut: lu.st, source: 'Besoins annuels ' + an + ' · ' + lib, note: r.unite_mesure ? 'Unité : ' + r.unite_mesure : null });
      marques.push([r.id, faits.concat(lib).join(', ')]);
    }
    if (!lignes.length) { UI.toast(dejaFait ? 'Ces besoins sont déjà commandés pour cette période' : 'Aucune quantité pour cette période', 'warn'); return; }
    await S.undoable('Commande des besoins annuels ' + an + ' ' + lib, async () => {
      // Les articles absents du stock y sont créés (stock initial 0) : ils entreront à la réception et sortiront par direction
      const connus = new Set(S.all('stock_articles').map(a => n(a.designation)));
      const nouveaux = [...new Map(lignes.filter(r => r.article && !connus.has(n(r.article))).map(r => [n(r.article), r.article])).values()];
      if (nouveaux.length) { const b0 = S.all('stock_articles').length; await S.batchInsert('stock_articles', nouveaux.map((a, i) => ({ designation: a, stock_initial: 0, etat: 'Bon', observations: 'Créé depuis les besoins annuels ' + an, ordre: b0 + i + 1 }))); }
      const base = S.all('achats_besoins').length;
      await S.batchInsert('achats_besoins', lignes.map((r, i) => Object.assign({ ordre: base + i + 1 }, r)));
      for (const [id, c] of marques) await S.update('besoins_annuels', id, { commande: c });
    });
    UI.toast(lignes.length + ' besoin(s) ajouté(s) dans « Besoins »' + (dejaFait ? ' · ' + dejaFait + ' déjà commandé(s)' : ''), 'ok');
    P.achTab = 'besoins'; App.render();
  };

  // ---------- Choix des directions (fiche Excel ou A4) ----------
  async function choisirDirections(titre, an) {
    const L1 = [...new Set(directions().concat(lignesAn(an).map(r => r.direction).filter(Boolean)))];
    let lu = L1.slice();
    const html = `<p class="help">Une feuille (ou une page) par direction, avec les besoins déjà saisis et des lignes vides à remplir.</p><div class="ann-grp">${L1.map((d, i) => `<label><input type="checkbox" data-i="${i}" checked> ${esc(d)} <small>(${lignesAn(an, d).length})</small></label>`).join('')}</div>`;
    const ok = await UI.modal(titre, html, [{ label: 'Annuler', value: null }, { label: 'Continuer', value: 1, primary: true }], { onOpen: ov => ov.addEventListener('change', () => { lu = [...ov.querySelectorAll('[data-i]')].filter(c => c.checked).map(c => L1[Number(c.dataset.i)]); }, true) });
    return ok && lu.length ? lu : null;
  }

  // ---------- Onglet « Besoins annuels » dans Achats ----------
  const ach0 = P.achats;
  P.achats = function (el) {
    const annuel = P.achTab === 'annuel';
    if (annuel) P.achTab = '__annuel';
    let out;
    try { out = ach0.apply(this, arguments); } finally { if (annuel) P.achTab = 'annuel'; }
    const bar = el.querySelector('.section.tabs');
    if (bar && !bar.querySelector('[data-tab="annuel"]')) {
      const b = document.createElement('button'); b.className = 'tab' + (annuel ? ' on' : ''); b.dataset.tab = 'annuel';
      b.innerHTML = UI.lu('calendar-range') + ' Besoins annuels (' + lignesAn(P.besAn).length + ')';
      b.onclick = () => { P.achTab = 'annuel'; App.render(); };
      const apres = bar.querySelector('[data-tab="besoins"]'); if (apres) apres.after(b); else bar.appendChild(b);
      if (annuel) bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    }
    if (!annuel) return out;
    const body = el.querySelector('.section.tab-body'); if (!body) return out;
    body.innerHTML = '';
    const an = P.besAn;
    const t = P.section(body, 'toolbar ach-tb');
    t.innerHTML = `<label class="ach-m">Année <input type="number" min="2020" max="2100" value="${esc(an)}" data-an style="width:90px"></label>
      <button class="btn primary" data-fx>${UI.lu('file-spreadsheet')} Fiche par direction (Excel)</button>
      <button class="btn" data-pr>${UI.lu('printer')} Imprimer la fiche (A4)</button>
      <button class="btn" data-im>${UI.lu('upload')} Importer des fiches remplies</button>
      <button class="btn" data-cmd>${UI.lu('shopping-cart')} Commander</button>`;
    t.querySelector('[data-an]').onchange = e => { const v = String(e.target.value || '').replace(/\D/g, '').slice(0, 4); if (v.length === 4) { P.besAn = v; App.render(); } };
    t.querySelector('[data-fx]').onclick = async () => { const d = await choisirDirections('Fiche des besoins annuels ' + an + ' (Excel)', an); if (d) try { await P.besoinsAnnuelsExcel(an, d); } catch (e) { UI.toast('Export impossible : ' + e.message, 'err'); } };
    t.querySelector('[data-pr]').onclick = async () => { const d = await choisirDirections('Fiche des besoins annuels ' + an + ' (A4)', an); if (d) P.besoinsAnnuelsImprimer(an, d); };
    t.querySelector('[data-im]').onclick = () => P.choisirFichier('.xlsx,.xlsm', file => P.besoinsAnnuelsImporter(file));
    t.querySelector('[data-cmd]').onclick = () => P.besoinsAnnuelsCommander();
    // Rappel de la date limite (15 novembre pour l’année suivante)
    { const E = P.besoinsEcheance(); const bn = P.section(body, 'ba-lim');
      bn.innerHTML = `${UI.lu(E.retard && E.manquent.length ? 'triangle-alert' : 'calendar-clock')} <span>État des besoins <b>${esc(E.annee)}</b> à remettre au plus tard le <b>${U.fmtDate(E.limite)}</b>${E.manquent.length ? (E.retard ? ' : <b>en retard</b>' : (E.jours >= 0 ? ' (dans ' + E.jours + ' jour' + (E.jours > 1 ? 's' : '') + ')' : '')) + ' · fiches manquantes : ' + esc(E.manquent.join(', ')) : ' · toutes les directions ont remis leur fiche.'}</span>`;
      bn.classList.add(E.manquent.length ? (E.retard ? 'ko' : (E.actif ? 'warn' : 'info')) : 'ok'); }
    // Cartes par direction : besoins et montant estimé, un clic filtre le tableau
    const R = lignesAn(an);
    const mt = r => { const p = U.num(r.prix) ?? prixStock(r.article); return p === null ? 0 : p * P.besoinAnQte(r); };
    const dirs = [...new Set(directions().concat(R.map(r => r.direction).filter(Boolean)))];
    const k = P.section(body, 'kpis');
    k.innerHTML = [UI.kpi({ label: 'Total ' + an, value: U.fmtNum(Math.round(U.sum(R.map(mt)))), sub: R.length + ' ligne(s) · FCFA estimés', go: '' })].concat(dirs.map(d => { const L1 = R.filter(r => n(r.direction) === n(d)); return UI.kpi({ label: d, value: L1.length, sub: L1.length ? U.fmtNum(Math.round(U.sum(L1.map(mt)))) + ' FCFA' : 'fiche à recevoir', tone: L1.length ? '' : 'orange' }); })).join('');
    k.querySelectorAll('.kpi').forEach((c, i) => { c.classList.add('link'); c.onclick = () => { const st = UI.gridState.get('besoins_annuels') || { q: '', status: '', sort: null, desc: false }; st.status = i === 0 ? '' : dirs[i - 1]; UI.gridState.set('besoins_annuels', st); App.render(); }; });
    UI.grid(P.section(body), CFG.besoinsAnnuels(an));
    P.besoinsSuivi(body, an);
    return out;
  };

  // Suivi : prévu par la fiche, entré en stock, sorti par direction, reste, et articles à recommander
  P.besoinsSuivi = function (body, an) {
    const M = P.besMouvements(an), R = lignesAn(an);
    const prix = r => U.num(r.prix) ?? prixStock(r.article) ?? 0;
    const dirs = [...new Set(directions().concat(R.map(r => r.direction).filter(Boolean)))];
    const parDir = dirs.map(d => { const L1 = R.filter(r => code(r.direction) === code(d)); const prevu = U.sum(L1.map(r => P.besoinAnQte(r) * prix(r))); const sorti = U.sum(L1.map(r => M.sortiDir(d, r.article) * prix(r))); const hors = M.horsFiche.filter(m => code(m.unite || m.pour_qui) === code(d)); return { d, n: L1.length, prevu, sorti, hors, horsVal: U.sum(hors.map(m => (U.num(m.quantite) || 0) * (U.num(m.prix) ?? prixStock(m.article) ?? 0))) }; });
    const arts = new Map();
    R.forEach(r => { const a = n(r.article); const x = arts.get(a) || { art: r.article, besoin: 0, reste: 0 }; x.besoin += P.besoinAnQte(r); x.reste += Math.max(0, P.besoinAnQte(r) - M.sortiDir(r.direction, r.article)); arts.set(a, x); });
    const A = [...arts.values()].map(x => { const st = stockDispo(x.art); return Object.assign(x, { entre: M.ent.get(n(x.art)) || 0, sorti: M.sor.get(n(x.art)) || 0, stock: st, manque: st === null ? x.reste : Math.max(0, x.reste - st) }); }).sort((a, b) => b.manque - a.manque || String(a.art).localeCompare(String(b.art), 'fr'));
    const c = P.card(body, 'Entrées et sorties du stock par direction · ' + an);
    c.innerHTML += `<p class="help">Les articles commandés entrent en stock à la réception (onglet Réception). Chaque sortie se saisit dans Stock avec la direction ou le département qui reçoit : elle vient en déduction de ses besoins annuels. Les sorties hors fiche sont signalées.</p>
      <div class="grid-scroll"><table class="evlist ba-suivi"><thead><tr><th>Direction</th><th class="num">Lignes prévues</th><th class="num">Prévu (FCFA)</th><th class="num">Sorti (FCFA)</th><th class="num">Consommé</th><th class="num">Sorties hors fiche</th></tr></thead><tbody>
      ${parDir.map(x => `<tr><td><b>${esc(x.d)}</b></td><td class="num">${x.n}</td><td class="num">${f(x.prevu)}</td><td class="num">${f(x.sorti)}</td><td class="num">${x.prevu ? Math.round(100 * x.sorti / x.prevu) + ' %' : '—'}</td><td class="num ${x.hors.length ? 't-o' : ''}">${x.hors.length ? x.hors.length + ' · ' + f(x.horsVal) + ' FCFA' : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <h4 class="ba-h">Par article : entré, sorti, stock et ce qu’il reste à acheter</h4>
      <div class="grid-scroll"><table class="evlist ba-suivi"><thead><tr><th>Article</th><th class="num">Besoin annuel</th><th class="num">Entré en ${esc(an)}</th><th class="num">Sorti en ${esc(an)}</th><th class="num">Stock actuel</th><th class="num">Reste à servir</th><th class="num">À acheter</th></tr></thead><tbody>
      ${A.map(x => `<tr><td><b>${esc(x.art)}</b>${x.stock === null ? ' <small class="muted">(pas encore dans le stock)</small>' : ''}</td><td class="num">${f(x.besoin)}</td><td class="num">${f(x.entre)}</td><td class="num">${f(x.sorti)}</td><td class="num">${x.stock === null ? '—' : f(x.stock)}</td><td class="num">${f(x.reste)}</td><td class="num ${x.manque ? 't-r' : ''}"><b>${f(x.manque)}</b></td></tr>`).join('') || '<tr><td colspan="7">Aucun besoin annuel saisi pour ' + esc(an) + '.</td></tr>'}
      </tbody></table></div>`;
  };

  // ---------- Tous les tableaux : Exporter / Importer ----------
  const SANS = ['pieces_jointes', 'modeles', 'parametres'];
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    const out = grid0.apply(this, arguments);
    try {
      if (!cfg || !cfg.table || SANS.includes(cfg.table) || cfg.noImportExport || !P.exporterExcelTables) return out;
      const root = container.querySelector(`.grid-wrap[data-grid="${cfg.id}"]`) || container;
      const tools = root.querySelector('.grid-tools'); if (!tools || tools.querySelector('[data-ie-grid]')) return out;
      const b = document.createElement('button'); b.className = 'btn'; b.dataset.ieGrid = '1'; b.title = 'Exporter ce tableau (Excel ou Word) ou importer des lignes';
      b.innerHTML = UI.lu('arrow-left-right') + ' Exporter / Importer';
      const nomT = String(cfg.title || (P.nomTable ? P.nomTable(cfg.table) : cfg.table)).replace(/\s+·.*$/, '');
      b.onclick = async () => {
        const v = await UI.modal('Exporter ou importer : ' + nomT, `<p class="help"><b>Exporter</b> = toutes les lignes du tableau, avec les titres des colonnes. <b>Modèle vide</b> = le même fichier sans lignes, à remplir. <b>Importer</b> = lit un fichier Excel ou Word rempli sur ce modèle (ou un export), puis propose d’ajouter, de fusionner ou de remplacer.</p>`,
          [{ label: 'Fermer', value: null }, { label: 'Modèle vide (Excel)', value: 'mx' }, { label: 'Exporter (Word)', value: 'w' }, { label: 'Exporter (Excel)', value: 'x' }, { label: 'Importer…', value: 'i', primary: true }]);
        if (v === 'x') P.exporterExcelTables([cfg.table], true, nomT);
        else if (v === 'w') P.exporterWordTables([cfg.table], true, nomT);
        else if (v === 'mx') P.exporterExcelTables([cfg.table], false, nomT);
        else if (v === 'i') P.choisirFichier(cfg.table === 'besoins_annuels' ? '.xlsx,.xlsm,.docx' : '.xlsx,.docx', file => (cfg.table === 'besoins_annuels' && !/\.docx$/i.test(file.name) ? P.besoinsAnnuelsImporter(file) : P.importerFichierDonnees(file, cfg.table)));
      };
      const pr = tools.querySelector('[data-print]'); if (pr) pr.before(b); else tools.appendChild(b);
    } catch (e) { console.warn(e); }
    return out;
  };
})(window);
