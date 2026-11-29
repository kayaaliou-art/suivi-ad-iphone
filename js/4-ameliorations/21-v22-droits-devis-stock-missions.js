// Version 1 (suite) : droits utilisateur / administrateur, import et export Word et Excel de toutes les données.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const esc = U.esc;

  // ---------- Droits ----------
  // Utilisateur : remplit et modifie. Ajouter une fiche de référence ou supprimer : mot de passe administrateur.
  P.estUtilisateur = () => !!(App.session && App.session.secured && App.session.role !== 'admin');
  // Tables où l’utilisateur peut ajouter des lignes (saisies du quotidien)
  P.SAISIES = ['priorites', 'historique_projets', 'factures_paiements', 'acf_demandes', 'frais_pdg', 'versements', 'stock_mouvements', 'personnel_suivi', 'courrier', 'agenda', 'carburant', 'entretien', 'flotte_factures', 'dotations_mois', 'coupons_entrees', 'coupons_sorties', 'coupons_mois', 'historique_indicateurs', 'pieces_jointes', 'prestataire_docs', 'notes_service', 'epi_dotations', 'devis', 'missions_pdg', 'factures'];
  P.demanderAdmin = async function (pour) {
    if (!P.estUtilisateur() || Date.now() < (App.adminJusqua || 0)) return true;
    if (!P.askAdmin) return false;
    UI.toast((pour || 'Cette action') + ' : mot de passe administrateur demandé', 'info');
    try { if (await P.askAdmin()) { App.adminJusqua = Date.now() + 10 * 60000; return true; } }
    catch (e) { UI.toast(e.message || String(e), 'err'); }
    return false;
  };
  // Toute suppression faite par un utilisateur demande le mot de passe administrateur (sauf « Annuler » et, depuis le 24/11, une ligne qu’il a ajoutée lui-même)
  const rm0 = S.remove;
  let enAnnulation = false;
  // Saisies courantes (factures, pièces jointes, courrier…) : l’utilisateur efface lui-même ses ajouts, après confirmation.
  // Structure (projets, articles, véhicules, listes…) et entrées/sorties (stock, coupons, carburant, entretien) : mot de passe administrateur.
  P.userPeutSupprimer = t => P.SAISIES.includes(t) && !(P.ANNULABLES && P.ANNULABLES[t]);
  S.remove = async function (t, id) {
    if (!enAnnulation && P.estUtilisateur() && !P.userPeutSupprimer(t) && !(P.estAMoi && P.estAMoi(S.get(t, id))) && !(await P.demanderAdmin('Supprimer'))) { UI.toast('Suppression réservée à l’administrateur', 'err'); throw new Error('Suppression réservée à l’administrateur'); }
    return rm0.apply(this, arguments);
  };
  const undo0 = S.undoLast;
  if (undo0) S.undoLast = async function () { enAnnulation = true; try { return await undo0.apply(this, arguments); } finally { enAnnulation = false; } };
  // Bouton « Ajouter » des tableaux de référence
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) {
    const r = grid0.apply(this, arguments);
    try {
      if (P.estUtilisateur() && cfg && cfg.table && !P.SAISIES.includes(cfg.table)) {
        const add = container.querySelector('[data-add]');
        if (add && add.onclick && !add.dataset.adm) {
          const f = add.onclick; add.dataset.adm = '1';
          add.title = 'Ajout réservé à l’administrateur (mot de passe demandé)';
          add.onclick = async e => { if (await P.demanderAdmin('Ajouter une ligne')) f.call(add, e); };
        }
        
      }
    } catch (e) { console.warn(e); }
    return r;
  };

  // ---------- Import et export des données (Word et Excel) ----------
  const charges = {};
  const script = src => charges[src] || (charges[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque introuvable : ' + src)); document.head.appendChild(s); }));
  const libExcel = async () => { await script('lib/exceljs.min.js'); return G.ExcelJS; };
  const libZip = async () => { await script('lib/pizzip.min.js'); return G.PizZip; };
  const b64 = u => { u = u instanceof Uint8Array ? u : new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const nomFichier = s => String(s || 'export').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
  async function enregistrer(nom, data64, mime, ouvrir) {
    if (API.host === 'windows') { const r = await API.call({ op: 'saveFile', name: nom, base64: data64, open: !!ouvrir }); if (r && r.path) UI.toast('Fichier enregistré : ' + r.path, 'ok'); return; }
    const a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + data64; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    UI.toast('Fichier prêt : ' + nom, 'ok');
  }
  P.enregistrerFichier = enregistrer;
  const XMIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', WMIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const EXCLUES = ['pieces_jointes', 'modeles', 'parametres'];
  const tables = () => Object.keys(S.schema && S.schema.tables ? S.schema.tables : S.tables).filter(t => !EXCLUES.includes(t));
  const nom = t => (P.nomTable ? P.nomTable(t) : t);
  // Libellés et listes des colonnes, repris des tableaux des pages
  let infoCache = null;
  function infos() {
    if (infoCache) return infoCache;
    const I = {};
    for (const f of Object.values(G.GridCfg || {})) {
      if (typeof f !== 'function') continue;
      let c; try { c = f(App.C, U.iso(U.todayReal()).slice(0, 7)); } catch (e) { continue; }
      if (!c || !c.table || !Array.isArray(c.columns)) continue;
      const x = I[c.table] || (I[c.table] = {});
      for (const col of c.columns) if (col && col.key && !col.calc && !x[col.key]) x[col.key] = { label: String(col.label || col.key).replace(/\s+/g, ' ').trim(), list: col.list || null, type: col.type || null };
    }
    infoCache = I; setTimeout(() => { infoCache = null; }, 5000);
    return I;
  }
  function colonnes(t) {
    const sch = (S.schema && S.schema.tables && S.schema.tables[t]) || {};
    const I = infos()[t] || {};
    const vus = new Set();
    return Object.keys(sch).filter(k => k !== 'ordre').map(k => {
      let label = (I[k] && I[k].label) || k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
      if (vus.has(label)) label += ' (' + k + ')';
      vus.add(label);
      const typ = sch[k];
      const date = (I[k] && I[k].type === 'date') || /(^date|_le$|_exp$|^debut$|expire|delivre|echeance|valable)/.test(k);
      return { key: k, label, list: I[k] && I[k].list, num: typ === 'INTEGER' || typ === 'REAL', date };
    });
  }
  const valeursListe = c => { if (!c.list) return []; try { const v = S.listValues(c.list); return v && v.length ? v : (UI.optionsFor ? UI.optionsFor(c, {}) || [] : []); } catch (e) { return []; } };
  const lignes = t => S.all(t).slice().sort((a, b) => U.n0(a.ordre) - U.n0(b.ordre) || a.id - b.id);
  const versExcel = (c, v) => { if (v === null || v === undefined || v === '') return null; if (c.date) { const d = U.dn(v); if (d !== null) { const x = U.ymd(d); return new Date(Date.UTC(x.y, x.m - 1, x.d)); } } if (c.num) { const n = U.num(v); return n === null ? v : n; } return v; };

  async function classeur(liste, avecDonnees) {
    const ExcelJS = await libExcel();
    const wb = new ExcelJS.Workbook(); wb.creator = 'SUIVI ATTACHÉ(E) DE DIRECTION'; wb.created = new Date();
    const noms = new Set();
    for (const t of liste) {
      let n = nom(t).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (noms.has(n)) n = n.slice(0, 28) + ' ' + noms.size; noms.add(n);
      const ws = wb.addWorksheet(n, { views: [{ state: 'frozen', ySplit: 1 }] });
      const cols = colonnes(t);
      ws.columns = cols.map(c => ({ header: c.label, key: c.key, width: Math.min(45, Math.max(12, c.label.length + 4)), style: c.date ? { numFmt: 'dd/mm/yyyy' } : c.num ? { numFmt: '# ##0' } : {} }));
      const h = ws.getRow(1); h.height = 30;
      h.eachCell(cell => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF666B70' } }; cell.alignment = { vertical: 'middle', wrapText: true }; cell.border = { bottom: { style: 'medium', color: { argb: 'FFEB2227' } } }; });
      if (avecDonnees) for (const r of lignes(t)) { const o = {}; cols.forEach(c => { o[c.key] = versExcel(c, r[c.key]); }); ws.addRow(o); }
      const fin = Math.max(ws.rowCount, 1) + 200;
      cols.forEach((c, i) => {
        const vals = valeursListe(c);
        if (!vals.length) return;
        const f = '"' + vals.join(',').replace(/"/g, '') + '"';
        if (f.length > 250) return;
        for (let r = 2; r <= fin; r++) ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [f], showErrorMessage: false };
      });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: Math.max(1, cols.length) } };
      ws.getCell(1, 1).note = 'Table : ' + t + '. Garde la première ligne (titres). Une ligne = une fiche.';
    }
    return b64(await wb.xlsx.writeBuffer());
  }
  P.exporterExcelTables = async function (liste, avecDonnees, titre) {
    try { const d = await classeur(liste, avecDonnees); await enregistrer(nomFichier((avecDonnees ? '' : 'Modèle ') + titre + ' ' + U.iso(U.todayReal())) + '.xlsx', d, XMIME, true); }
    catch (e) { UI.toast('Export Excel impossible : ' + (e.message || e), 'err'); }
  };

  // Word : un tableau par table (paysage)
  const xe = s => String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const para = (txt, o) => `<w:p><w:pPr>${o && o.titre ? '<w:spacing w:before="120" w:after="80"/>' : '<w:spacing w:after="0"/>'}</w:pPr><w:r><w:rPr>${o && o.b ? '<w:b/>' : ''}${o && o.c ? `<w:color w:val="${o.c}"/>` : ''}<w:sz w:val="${o && o.sz || 16}"/></w:rPr><w:t xml:space="preserve">${xe(txt)}</w:t></w:r></w:p>`;
  function tableauWord(t, avecDonnees) {
    const cols = colonnes(t);
    const W = 15000, w = Math.max(600, Math.floor(W / Math.max(1, cols.length)));
    const cel = (v, entete) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${entete ? '<w:shd w:val="clear" w:color="auto" w:fill="666B70"/>' : ''}</w:tcPr>${para(v, entete ? { b: 1, c: 'FFFFFF', sz: 15 } : { sz: 15 })}</w:tc>`;
    const fmt = (c, v) => (v === null || v === undefined ? '' : c.date && U.dn(v) !== null ? U.fmtDate(v) : c.num && U.num(v) !== null ? U.fmtNum(v) : String(v));
    const corps = avecDonnees ? lignes(t).map(r => `<w:tr>${cols.map(c => cel(fmt(c, r[c.key]))).join('')}</w:tr>`).join('') : `<w:tr>${cols.map(() => cel('')).join('')}</w:tr>`;
    return para(nom(t), { b: 1, sz: 24, titre: 1 }) + `<w:tbl><w:tblPr><w:tblW w:w="${w * cols.length}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:color="A0A4A8"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${cols.map(() => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>${cols.map(c => cel(c.label, true)).join('')}</w:tr>${corps}</w:tbl>` + `<w:p><w:r><w:rPr><w:sz w:val="12"/><w:color w:val="808080"/></w:rPr><w:t xml:space="preserve">${xe('table:' + t)}</w:t></w:r></w:p>`;
  }
  P.exporterWordTables = async function (liste, avecDonnees, titre) {
    try {
      const PizZip = await libZip();
      const z = new PizZip();
      const corps = para(titre + (avecDonnees ? ' · exporté le ' + U.fmtDate(U.iso(U.todayReal())) : ' · modèle à remplir'), { b: 1, sz: 28 }) + (avecDonnees ? '' : para('Remplis les lignes du tableau (ajoute des lignes avec Tab dans la dernière case). Garde la ligne des titres et la mention « table:… » sous le tableau, puis importe le fichier dans Paramètres.', { sz: 16, c: '555555' })) + liste.map(t => tableauWord(t, avecDonnees)).join('');
      z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
      z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
      z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corps}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="900" w:bottom="1000" w:left="900" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`);
      await enregistrer(nomFichier((avecDonnees ? '' : 'Modèle ') + titre + ' ' + U.iso(U.todayReal())) + '.docx', z.generate({ type: 'base64' }), WMIME, true);
    } catch (e) { UI.toast('Export Word impossible : ' + (e.message || e), 'err'); }
  };

  // ---------- Lecture d’un fichier à importer ----------
  const norm = s => U.norm ? U.norm(s) : String(s || '').toLowerCase().trim();
  function tableDe(nomFeuille) {
    const n = norm(nomFeuille);
    return tables().find(t => norm(nom(t)).slice(0, 31) === n.slice(0, 31) || norm(t) === n) || null;
  }
  const versValeur = (c, v) => {
    if (v === null || v === undefined) return null;
    if (v && typeof v === 'object' && v.richText) v = v.richText.map(x => x.text).join('');
    if (v && typeof v === 'object' && 'result' in v) v = v.result;
    if (v && typeof v === 'object' && v.text) v = v.text;
    if (v instanceof Date) { const iso = v.getUTCFullYear() + '-' + String(v.getUTCMonth() + 1).padStart(2, '0') + '-' + String(v.getUTCDate()).padStart(2, '0'); return c.date || !c.num ? iso : v.getTime(); }
    if (typeof v === 'string') { v = v.trim(); if (v === '') return null; }
    if (c.num) { const n = typeof v === 'number' ? v : U.num(String(v).replace(/\s/g, '').replace(',', '.')); return n === null ? null : n; }
    if (c.date && typeof v === 'string') { const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v); if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
    return typeof v === 'number' ? v : String(v);
  };
  function associer(t, entetes) {
    const cols = colonnes(t);
    return entetes.map(h => { const n = norm(h); return cols.find(c => norm(c.label) === n || norm(c.key) === n) || cols.find(c => n && norm(c.label).startsWith(n)) || null; });
  }
  async function lireExcel(file) {
    const ExcelJS = await libExcel();
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    const out = [];
    wb.eachSheet(ws => {
      let t = tableDe(ws.name);
      const n1 = ws.getCell(1, 1).note; const mn = n1 && /Table : (\w+)/.exec(typeof n1 === 'string' ? n1 : (n1.texts || []).map(x => x.text).join(''));
      if (mn && tables().includes(mn[1])) t = mn[1];
      if (!t) return;
      const ent = []; ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { ent[i - 1] = c.value === null ? '' : String(c.value.richText ? c.value.richText.map(x => x.text).join('') : c.value); });
      const map = associer(t, ent);
      const rows = [];
      for (let r = 2; r <= ws.rowCount; r++) {
        const row = {}; let plein = false;
        map.forEach((c, i) => { if (!c) return; const v = versValeur(c, ws.getCell(r, i + 1).value); if (v !== null) { row[c.key] = v; plein = true; } });
        if (plein) rows.push(row);
      }
      out.push({ t, rows, ignorees: ent.filter((h, i) => h && !map[i]) });
    });
    return out;
  }
  async function lireWord(file) {
    const PizZip = await libZip();
    const z = new PizZip(await file.arrayBuffer());
    const xml = z.file('word/document.xml').asText();
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const txt = n => (n.localName === 'p' ? [n] : [...n.getElementsByTagNameNS(W, 'p')]).map(p => [...p.getElementsByTagNameNS(W, 't')].map(x => x.textContent).join('')).join('\n').trim();
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    const out = [];
    let dernierTitre = '';
    const enfants = [...body.childNodes];
    enfants.forEach((n, i) => {
      if (n.localName === 'p') { const s = txt(n); if (s) dernierTitre = s; return; }
      if (n.localName !== 'tbl') return;
      // la mention « table:xxx » juste après le tableau, sinon le titre au-dessus
      let t = null;
      const suiv = enfants.slice(i + 1).find(x => x.localName === 'p' && txt(x));
      const m = suiv && /table:(\w+)/.exec(txt(suiv));
      if (m && tables().includes(m[1])) t = m[1]; else t = tableDe(dernierTitre);
      if (!t) return;
      const trs = [...n.childNodes].filter(x => x.localName === 'tr');
      if (!trs.length) return;
      const cells = tr => [...tr.childNodes].filter(x => x.localName === 'tc').map(txt);
      const ent = cells(trs[0]); const map = associer(t, ent);
      const rows = [];
      for (const tr of trs.slice(1)) { const v = cells(tr); const row = {}; let plein = false; map.forEach((c, j) => { if (!c) return; const x = versValeur(c, v[j]); if (x !== null) { row[c.key] = x; plein = true; } }); if (plein) rows.push(row); }
      out.push({ t, rows, ignorees: ent.filter((h, j) => h && !map[j]) });
    });
    return out;
  }
  P._lire = { lireWord, lireExcel };
  P.colonnesTable = colonnes;
  P.choisirFichier = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { if (i.files[0]) fn(i.files[0]); }; i.click(); };
  // Fusionner : une ligne du fichier met à jour la ligne qui a la même clé (n°, code, désignation, nom…), sinon elle est ajoutée.
  const CLES = ['code', 'numero', 'num', 'reference', 'immatriculation', 'designation', 'article', 'nom', 'titulaire', 'projet', 'prestataire', 'libelle', 'objet', 'valeur'];
  P.cleFusion = function (t, rows) {
    const cols = Object.keys((S.schema && S.schema.tables && S.schema.tables[t]) || {});
    const k = CLES.find(c => cols.includes(c) && rows.some(r => !U.isBlank(r[c])));
    if (!k) return null;
    const avecDate = cols.includes('date') && !['code', 'numero', 'immatriculation'].includes(k) && rows.some(r => !U.isBlank(r.date));
    const extra = ['annee', 'direction', 'unite', 'mois', 'liste'].filter(c => cols.includes(c) && rows.some(r => !U.isBlank(r[c])));
    return [k].concat(avecDate ? ['date'] : [], extra);
  };
  const cleDe = (r, ks) => ks.map(k => norm(r[k] === null || r[k] === undefined ? '' : String(r[k]))).join('|');
  // Fusionne des lignes dans une table : met à jour celles qui ont la même clé, renvoie celles à ajouter
  P.fusionnerLignes = async function (t, rows) {
    const ks = P.cleFusion(t, rows); if (!ks) return { reste: rows, maj: 0, ids: rows.map(() => null) };
    const idx = new Map(); S.all(t).forEach(r => { const c = cleDe(r, ks); if (c.replace(/\|/g, '') && !idx.has(c)) idx.set(c, r); });
    const reste = [], ids = []; let maj = 0;
    for (const r of rows) {
      const ex = idx.get(cleDe(r, ks));
      if (!ex) { reste.push(r); ids.push(null); continue; }
      ids.push(ex.id);
      const p = {}; for (const [k, val] of Object.entries(r)) if (k !== 'id' && k !== 'ordre' && val !== null && val !== undefined && val !== '' && String(val) !== String(ex[k] === null || ex[k] === undefined ? '' : ex[k])) p[k] = val;
      if (Object.keys(p).length) { await S.update(t, ex.id, p); maj++; }
    }
    return { reste, maj, ids };
  };
  P.importerFichierDonnees = async function (file, tableVoulue) {
    let lu;
    try { lu = /\.docx$/i.test(file.name) ? await lireWord(file) : await lireExcel(file); }
    catch (e) { UI.modal('Import impossible', `<p>Le fichier n’a pas pu être lu : ${esc(e.message || e)}</p>`); return; }
    if (tableVoulue) { lu = lu.filter(x => x.t === tableVoulue); if (!lu.length) { UI.toast('Aucun tableau « ' + nom(tableVoulue) + ' » trouvé dans ce fichier', 'err'); return; } }
    lu = lu.filter(x => x.rows.length);
    if (!lu.length) { UI.modal('Rien à importer', '<p>Aucune ligne remplie n’a été trouvée. Vérifie que la première ligne du tableau contient les titres des colonnes, comme dans le modèle.</p>'); return; }
    const html = `<p>Contenu trouvé dans <b>${esc(file.name)}</b> :</p><table class="evlist"><thead><tr><th>Données</th><th class="num">Lignes</th><th>Colonnes non reconnues</th></tr></thead><tbody>${lu.map(x => `<tr><td><b>${esc(nom(x.t))}</b></td><td class="num">${x.rows.length}</td><td class="muted">${esc(x.ignorees.join(', ') || '—')}</td></tr>`).join('')}</tbody></table>
      <p class="help"><b>Ajouter</b> garde ce qui existe et ajoute toutes les lignes du fichier. <b>Fusionner</b> compare avec les données déjà présentes : une fenêtre montre les lignes qui existent déjà (même ${esc(lu.map(x => (P.cleFusion(x.t, x.rows) || ['—']).map(k => { const c = colonnes(x.t).find(y => y.key === k); return c ? c.label : k; }).join(' + ')).join(' ; '))}, ou très ressemblantes) pour choisir de les remplacer ou de garder les deux ; les lignes identiques sont ignorées et les nouvelles ajoutées. <b>Remplacer</b> efface d’abord les lignes actuelles de ces tableaux (une sauvegarde est faite avant).</p>`;
    const v = await UI.modal('Importer des données', html, [{ label: 'Annuler', value: null }, { label: 'Remplacer', value: 'rempl', danger: true }, { label: 'Fusionner', value: 'fusion' }, { label: 'Ajouter', value: 'ajout', primary: true }], { wide: true });
    if (!v) return;
    // Ajouter dans une saisie courante : l’utilisateur peut ; fusionner ou remplacer : mot de passe administrateur
    const libre = v === 'ajout' && lu.every(x => (P.SAISIES || []).includes(x.t));
    if (!libre && !(await P.demanderAdmin('Importer des données'))) return;
    // v65 : fusion vérifiée, une fenêtre montre les lignes déjà présentes et laisse choisir
    if (v === 'fusion' && P.fusionPreparer && !(await P.fusionPreparer(lu.map(x => ({ t: x.t, rows: x.rows })), 'Vérifier la fusion · ' + file.name))) { UI.toast('Fusion annulée : rien n’a été changé', 'info'); return; }
    let maj = 0;
    try {
      if (v === 'rempl') { try { await API.call({ op: 'backup' }); } catch (e) { /* serveur de test */ } }
      let n = 0;
      await S.undoable('Import ' + file.name, async () => {
        for (const x of lu) {
          if (v === 'rempl') { const ids = S.all(x.t).map(r => r.id); enAnnulation = true; try { for (const id of ids) await rm0.call(S, x.t, id); } finally { enAnnulation = false; } }
          if (v === 'fusion') { const fz = await P.fusionnerLignes(x.t, x.rows); maj += fz.maj; x.rows = fz.reste; }
          const base = S.all(x.t).length;
          const rows = x.rows.map((r, i) => (S.schema && S.schema.tables && S.schema.tables[x.t] && 'ordre' in S.schema.tables[x.t] ? Object.assign({ ordre: base + i + 1 }, r) : r));
          if (!rows.length) continue;
          if (S.batchInsert) await S.batchInsert(x.t, rows); else for (const r of rows) await S.insert(x.t, r);
          n += rows.length;
        }
      });
      UI.toast(n + ' ligne(s) ajoutée(s)' + (v === 'fusion' ? ', ' + maj + ' mise(s) à jour' : ''), 'ok');
      App.render();
    } catch (e) { UI.toast('Import interrompu : ' + (e.message || e), 'err'); }
  };
  const choisirFichier = (accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { if (i.files[0]) fn(i.files[0]); }; i.click(); };

  // ---------- Paramètres : onglet « Import / export » ----------
  P.cardImportExport = function (el) {
    const c = P.card(el, 'Import et export des données');
    const ts = tables();
    c.innerHTML += `<p class="help">Pour chaque type de données : <b>Modèle</b> = fichier vide avec les bonnes colonnes (et les listes déroulantes dans Excel) ; <b>Exporter</b> = toutes les lignes actuelles ; <b>Importer</b> = ajoute (ou remplace) les lignes d’un fichier Excel ou Word rempli sur le modèle. L’import demande le mot de passe administrateur.</p>
      <div class="ie-all"><b>Tout le logiciel :</b>
        <button class="btn" data-ie="all-x">${UI.lu('file-spreadsheet')} Tout exporter (Excel)</button>
        <button class="btn" data-ie="all-w">${UI.lu('file-text')} Tout exporter (Word)</button>
        <button class="btn" data-ie="all-mx">${UI.lu('download')} Modèle complet (Excel)</button>
        <button class="btn primary" data-ie="all-i">${UI.lu('upload')} Importer un fichier (Excel ou Word)</button></div>
      <div class="ie-f"><input type="search" placeholder="Chercher un type de données…" data-ief></div>
      <div class="grid-scroll"><table class="evlist ie-t"><thead><tr><th>Données</th><th class="num">Lignes</th><th>Modèle</th><th>Exporter</th><th>Importer</th></tr></thead><tbody>
      ${ts.map(t => `<tr data-t="${t}"><td><b>${esc(nom(t))}</b><br><small class="muted">${esc(colonnes(t).map(x => x.label).slice(0, 6).join(', '))}${colonnes(t).length > 6 ? '…' : ''}</small></td><td class="num">${S.all(t).length}</td>
        <td class="nowrap"><button class="mini" data-ie="mx" title="Modèle Excel vide">${UI.lu('file-spreadsheet')} Excel</button> <button class="mini" data-ie="mw" title="Modèle Word vide">${UI.lu('file-text')} Word</button></td>
        <td class="nowrap"><button class="mini" data-ie="x">${UI.lu('file-spreadsheet')} Excel</button> <button class="mini" data-ie="w">${UI.lu('file-text')} Word</button></td>
        <td><button class="mini" data-ie="i">${UI.lu('upload')} Importer</button></td></tr>`).join('')}
      </tbody></table></div>`;
    c.querySelector('[data-ief]').oninput = e => { const q = norm(e.target.value); c.querySelectorAll('tr[data-t]').forEach(tr => { tr.hidden = q && !norm(tr.textContent).includes(q); }); };
    c.querySelectorAll('[data-ie]').forEach(b => b.onclick = () => {
      const a = b.dataset.ie, tr = b.closest('tr[data-t]'), t = tr && tr.dataset.t;
      if (a === 'all-x') P.exporterExcelTables(ts, true, 'Toutes les données');
      else if (a === 'all-w') P.exporterWordTables(ts.filter(x => S.all(x).length), true, 'Toutes les données');
      else if (a === 'all-mx') P.exporterExcelTables(ts, false, 'Toutes les données');
      else if (a === 'all-i') choisirFichier('.xlsx,.docx', f => P.importerFichierDonnees(f));
      else if (a === 'mx') P.exporterExcelTables([t], false, nom(t));
      else if (a === 'mw') P.exporterWordTables([t], false, nom(t));
      else if (a === 'x') P.exporterExcelTables([t], true, nom(t));
      else if (a === 'w') P.exporterWordTables([t], true, nom(t));
      else if (a === 'i') choisirFichier('.xlsx,.docx', f => P.importerFichierDonnees(f, t));
    });
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    const bar = el.querySelector('.param-tabs');
    if (!bar) return;
    const b = document.createElement('button'); b.className = 'tab' + (P.paramTab === 'ie' ? ' on' : ''); b.dataset.pt = 'ie';
    b.innerHTML = UI.lu('arrow-left-right') + ' Import / export';
    b.onclick = () => { P.paramTab = 'ie'; App.render(); };
    bar.appendChild(b);
    if (P.paramTab === 'ie') {
      bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
      [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
      P.cardImportExport(el);
    }
  };
})(window);

// Projets : « Situation » en liste (En cours, Terminé, Arrêté). Terminé ou arrêté = plus suivi, compté à part.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U;
  const esc = U.esc;
  P.voirFinis = false;
  // Icônes des nouvelles cartes
  const ic0 = UI.icFor;
  const IC = [[/^termin/i, 'flag'], [/^arr[eê]t/i, 'x'], [/devis/i, 'send'], [/relance|rappel/i, 'bell-ring'], [/sortie/i, 'file-output'], [/entrée/i, 'file-input'], [/direction|unité/i, 'users'], [/chauffeur/i, 'id-card'], [/prime/i, 'hand-coins'], [/voyage/i, 'plane'], [/cumul/i, 'chart-column'], [/sauvegarde/i, 'database-backup'], [/refus|annul/i, 'x'], [/compte pdg/i, 'wallet'], [/mission/i, 'briefcase'], [/^bient[oô]t/i, 'hourglass'], [/moyenne/i, 'trending-up'], [/[ée]lectricit/i, 'zap'], [/\beau\b|camwater/i, 'droplet'], [/canal/i, 'ticket'], [/internet/i, 'globe'], [/t[ée]l[ée]phone/i, 'phone']];
  UI.icFor = label => { for (const [re, n] of IC) if (re.test(label)) return n; return ic0(label); };
  const pj = CFG.projets;
  CFG.projets = C => {
    const c = pj(C);
    const i = c.columns.findIndex(x => x.key === 'situation');
    const col = { key: 'statut_projet', label: 'Situation', list: 'statuts_projet', width: 120, get: o => o.situation || '',
      tone: (o, v) => (v === 'Terminé' ? 'green' : v === 'Arrêté' ? 'orange' : v === 'BLOQUÉ' ? 'red' : '') };
    if (i >= 0) c.columns.splice(i, 1, col); else c.columns.push(col);
    const rows = c.rows;
    c.rows = () => rows().filter(o => P.voirFinis || !o.fini);
    const rc = c.rowClass;
    c.rowClass = o => ((rc ? rc(o) : '') + (o.fini ? ' row-fini' : '')).trim();
    return c;
  };
  const p0 = P.projets;
  P.projets = function (el, C) {
    p0.apply(this, arguments);
    const fin = C.projets.filter(o => o.row.nom && o.fini);
    const k = el.querySelector('.kpis');
    if (k) k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'Terminés', value: C.projets.filter(o => o.row.nom && o.situation === 'Terminé').length, tone: 'green' }) + UI.kpi({ label: 'Arrêtés', value: C.projets.filter(o => o.row.nom && o.situation === 'Arrêté').length }));
    const suivis = k && [...k.querySelectorAll('.kpi')].find(x => /projets suivis/i.test(x.textContent));
    if (suivis) { const v = suivis.querySelector('.kpi-v'); if (v) v.textContent = C.projets.filter(o => o.row.nom && !o.fini).length; }
    const et = el.querySelector('.section.etudes');
    if (et) {
      const b = document.createElement('button');
      b.className = 'et et-f' + (P.voirFinis ? ' on' : '');
      b.innerHTML = (P.voirFinis ? '☑' : '☐') + ' Voir les terminés et arrêtés <b>' + fin.length + '</b>';
      b.onclick = () => { P.voirFinis = !P.voirFinis; App.render(); };
      et.appendChild(b);
    }
  };
})(window);

// Recherche : « Entrée » ou « Voir tous les résultats » ouvre une page avec toutes les lignes qui contiennent le mot,
// rangées par provenance ; un clic mène à la ligne dans sa page d’origine.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const PAGE_DE = { priorites: 'priorite', projets: 'projets', historique_projets: 'historique', bons_commande: 'bc', factures: 'factures', vehicules: 'parc', frais_pdg: 'pdg', versements: 'versements', engagements_bancaires: 'versements', taches: 'taches', dossiers: 'dossiers', contrats: 'contrats', stock_articles: 'stock', stock_mouvements: 'stock', contacts: 'contacts', annuaire: 'contacts', flotte: 'contacts', prestataires: 'prestataires', prestataire_docs: 'prestataires', docs_pdg: 'docs_pdg', personnel: 'personnel', personnel_suivi: 'personnel', courrier: 'courrier', agenda: 'agenda', carburant: 'carburant', entretien: 'carburant', dotations: 'dotations', dotations_mois: 'dotations', coupons_sorties: 'dotations', coupons_entrees: 'dotations', notes_service: 'notes', epi_dotations: 'epi', acf_docs: 'acf', devis: 'bc', missions_pdg: 'agenda' };
  const SANS = ['parametres', 'listes', 'pieces_jointes', 'modeles', 'factures_paiements', 'historique_indicateurs', 'acf_demandes', 'coupons_mois'];
  function pageDe(t) {
    if (PAGE_DE[t] && G.Pages[PAGE_DE[t]]) return PAGE_DE[t];
    try { const it = App.searchIndex().find(x => x.table === t); if (it) return it.page; } catch (e) { /* index indisponible */ }
    return PAGE_DE[t] || null;
  }
  P.rechercheQ = '';
  P.rechercheTout = function (q) {
    const mots = U.norm(q).split(/\s+/).filter(w => w.length > 1 || /\d/.test(w));
    if (!mots.length) return [];
    const out = [];
    for (const t of Object.keys(S.tables)) {
      if (SANS.includes(t)) continue;
      for (const r of S.all(t)) {
        const champs = Object.entries(r).filter(([k, v]) => k !== 'id' && k !== 'ordre' && v !== null && v !== '' && typeof v !== 'object' && !/^(lignes|bc|contenu)$/.test(k));
        const txt = U.norm(champs.map(([, v]) => v).join(' '));
        if (!mots.every(w => txt.includes(w))) continue;
        out.push({ t, r, champs, score: champs.filter(([, v]) => mots.some(w => U.norm(v).includes(w))).length });
      }
    }
    return out;
  };
  const surligne = (v, mots) => { let s = esc(String(v)); for (const w of mots) { const i = U.norm(String(v)).indexOf(w); if (i >= 0) { const raw = String(v); s = esc(raw.slice(0, i)) + '<mark>' + esc(raw.slice(i, i + w.length)) + '</mark>' + esc(raw.slice(i + w.length)); break; } } return s; };
  P.recherche = function (el) {
    const q = P.rechercheQ || '';
    P.head(el, 'Résultats de la recherche', q ? `Toutes les données qui contiennent <b>« ${esc(q)} »</b>. Clique une ligne pour l’ouvrir dans sa page.` : 'Tape un mot dans la barre de recherche puis Entrée.');
    const bar = P.section(el, 'rech-bar');
    bar.innerHTML = `<input type="search" value="${esc(q)}" placeholder="Chercher dans toutes les données…" data-rq><button class="btn primary" data-rgo>${UI.lu('search')} Chercher</button>`;
    const go = () => { P.rechercheQ = bar.querySelector('[data-rq]').value.trim(); App.render(); };
    bar.querySelector('[data-rgo]').onclick = go;
    bar.querySelector('[data-rq]').onkeydown = e => { if (e.key === 'Enter') go(); };
    if (!q) return;
    const mots = U.norm(q).split(/\s+/).filter(w => w.length > 1 || /\d/.test(w));
    const res = P.rechercheTout(q);
    const groupes = new Map();
    for (const x of res) { if (!groupes.has(x.t)) groupes.set(x.t, []); groupes.get(x.t).push(x); }
    const pages = (() => { try { return App.search(q).filter(r => !r.table); } catch (e) { return []; } })();
    P.section(el, 'kpis small').innerHTML = [UI.kpi({ label: 'Lignes trouvées', value: res.length }), UI.kpi({ label: 'Types de données', value: groupes.size }), UI.kpi({ label: 'Pages', value: pages.length })].join('');
    if (pages.length) { const c = P.card(el, 'Pages'); c.innerHTML += `<div class="rech-pages">${pages.map(r => `<button class="btn" data-pg="${esc(r.page)}">${App.pageIcon(r.page)} ${esc(r.label)}</button>`).join('')}</div>`; c.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => App.go(b.dataset.pg)); }
    if (!res.length) { P.card(el, '').innerHTML = `<p class="muted">Aucune ligne ne contient « ${esc(q)} ».</p>`; return; }
    const nom = t => (P.nomTable ? P.nomTable(t) : t);
    for (const [t, l] of [...groupes.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const pg = pageDe(t);
      const c = P.card(el, nom(t) + ' · ' + l.length);
      l.sort((a, b) => b.score - a.score);
      c.innerHTML += `<table class="evlist rech-t"><tbody>${l.slice(0, 100).map((x, i) => {
        const touches = x.champs.filter(([, v]) => mots.some(w => U.norm(v).includes(w)));
        const autres = x.champs.filter(c2 => !touches.includes(c2)).slice(0, 3);
        return `<tr class="${pg ? 'link' : ''}" data-ri="${i}"><td>${touches.slice(0, 3).map(([, v]) => `<b>${surligne(String(v).slice(0, 140), mots)}</b>`).join(' · ')}<br><small class="muted">${autres.map(([, v]) => esc(String(v).slice(0, 60))).join(' · ')}</small></td><td class="nowrap">${pg ? `<span class="linkbtn">${App.pageIcon(pg)} ${esc(App.title(pg))} ›</span>` : ''}</td></tr>`;
      }).join('')}</tbody></table>${l.length > 100 ? `<p class="help">100 premières lignes sur ${l.length}. Précise la recherche.</p>` : ''}`;
      c.querySelectorAll('tr[data-ri]').forEach(tr => { if (pg) tr.onclick = () => { const x = l[Number(tr.dataset.ri)]; App.go(pg, { table: t, id: x.r.id }); }; });
    }
  };
  // Barre de recherche : Entrée sans choix = page de résultats ; une ligne « Voir tous les résultats » en tête
  const ouvrirResultats = q => { P.rechercheQ = q; const inp = document.getElementById('q'); if (inp) inp.blur(); App.go('recherche'); };
  function brancher() {
    const inp = document.getElementById('q'), box = document.getElementById('qres');
    if (!inp || !box || inp.dataset.rech) return;
    inp.dataset.rech = '1';
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      if (box.querySelector('.qr.on')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (inp.value.trim()) { box.hidden = true; ouvrirResultats(inp.value.trim()); }
    }, true);
    new MutationObserver(() => {
      if (box.hidden || !inp.value.trim() || box.querySelector('.qr-all')) return;
      const d = document.createElement('div'); d.className = 'qr qr-all';
      d.innerHTML = `<b>${UI.lu('search')} Voir tous les résultats pour « ${esc(inp.value.trim())} »</b><small>toutes les lignes de toutes les pages</small>`;
      d.onmousedown = e => { e.preventDefault(); box.hidden = true; ouvrirResultats(inp.value.trim()); };
      box.insertBefore(d, box.firstChild);
    }).observe(box, { childList: true });
  }
  const r0 = App.render;
  App.render = function () { const r = r0.apply(this, arguments); try { brancher(); } catch (e) { /* barre absente */ } return r; };
  const t0 = App.title;
  App.title = id => (id === 'recherche' ? 'Recherche' : t0(id));
})(window);

// Bons de commande : onglet « Devis » (devis envoyés en attente, relances périodiques, suivi fait, BC obtenu)
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const LISTES = {
    statuts_devis: ['Devis envoyé, en attente', 'BC obtenu', 'Refusé', 'Annulé'],
    rappels_devis: ['Chaque semaine', 'Toutes les 2 semaines', 'Chaque mois', 'Tous les 2 mois', 'Chaque trimestre', 'Tous les 6 mois', 'Pas de rappel'],
    prestations_devis: ['EIES', 'Permis de bâtir', 'Évaluation de site', 'Autorisation d’implantation', 'Autre']
  };
  if (L.DEFAULT_LISTES) for (const [k, v] of Object.entries(LISTES)) if (!L.DEFAULT_LISTES[k]) L.DEFAULT_LISTES[k] = v.map(x => [x]);
  if (L.LISTES) Object.assign(L.LISTES, { statuts_devis: 'Statut d’un devis', rappels_devis: 'Rappel des devis en attente', prestations_devis: 'Prestation d’un devis' });
  const liste = k => { try { const v = S.listValues(k); return v && v.length ? v : LISTES[k]; } catch (e) { return LISTES[k]; } };
  const enAttente = r => U.isBlank(r.statut) || /attente|envoy/i.test(r.statut);
  const obtenu = r => /obtenu/i.test(r.statut || '');
  const JOURS = { semaine: 7, '2 semaines': 14, mois: 30, '2 mois': 61, trimestre: 91, '6 mois': 182 };
  const pas = r => { const s = String(r.rappel || 'Chaque mois').toLowerCase(); if (/pas de/.test(s)) return null; for (const [k, j] of Object.entries(JOURS).sort((a, b) => b[0].length - a[0].length)) if (s.includes(k)) return j; return 30; };
  P.devisInfo = function (r, T) {
    T = T === undefined ? U.dn(U.iso(U.todayReal())) : T;
    const o = { row: r, id: r.id, attente: enAttente(r), obtenu: obtenu(r) };
    const base = U.dn(r.suivi_le) ?? U.dn(r.date_envoi);
    const j = pas(r);
    o.prochain = o.attente && base !== null && j ? base + j : null;
    o.du = o.prochain !== null && o.prochain <= T;
    o.jours = U.dn(r.date_envoi) === null ? null : T - U.dn(r.date_envoi);
    o.etat = !o.attente ? (r.statut || '') : o.du ? 'À RELANCER' : 'en attente';
    return o;
  };
  const VOL = { 'EIES': 'eies', 'Permis de bâtir': 'pb', 'Évaluation de site': 'eval', 'Autorisation d’implantation': 'ai' };
  P.devisBcObtenu = async function (r) {
    const f = await UI.modal('BC obtenu · ' + (r.projet || r.objet || 'devis'), UI.formHtml([
      { key: 'bc_num', label: 'N° du bon de commande', type: 'text', value: r.bc_num || '' },
      { key: 'bc_date', label: 'Reçu le', type: 'date', value: r.bc_date || U.iso(U.todayReal()) }
    ]) + `<p class="help">Le devis passe « BC obtenu » et sort des relances.${r.projet && VOL[r.prestation] ? ' La ligne du projet dans Bons de commande est mise à jour (' + esc(r.prestation) + ' : BC reçu « Oui » et N°).' : ''}</p>`, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!f) return;
    await S.undoable('BC obtenu', async () => {
      await S.update('devis', r.id, { statut: 'BC obtenu', bc_num: f.bc_num || null, bc_date: f.bc_date || null });
      const k = VOL[r.prestation];
      if (r.projet && k) {
        const b = S.all('bons_commande').find(x => U.norm(x.projet) === U.norm(r.projet));
        const patch = { [k + '_bc']: 'Oui' }; if (f.bc_num) patch[k + '_num'] = f.bc_num;
        if (b) { if (U.isBlank(b.date_devis) && r.date_envoi) patch.date_devis = r.date_envoi; await S.update('bons_commande', b.id, patch); }
        else await S.insert('bons_commande', Object.assign({ projet: r.projet, date_devis: r.date_envoi || null, ordre: S.all('bons_commande').length + 1 }, patch));
      }
    });
    UI.toast('BC obtenu enregistré', 'ok');
  };
  P.devisSuiviFait = async function (r) {
    const f = await UI.modal('Suivi du devis · ' + (r.projet || r.objet || ''), UI.formHtml([
      { key: 'suivi_le', label: 'Suivi fait le', type: 'date', value: U.iso(U.todayReal()) },
      { key: 'suivi_note', label: 'Ce qui a été dit (facultatif)', type: 'text', value: '' }
    ]) + '<p class="help">Le rappel disparaît des urgences jusqu’à la prochaine période.</p>', [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!f) return;
    await S.update('devis', r.id, { suivi_le: f.suivi_le || U.iso(U.todayReal()), suivi_note: f.suivi_note || r.suivi_note || null });
    UI.toast('Suivi noté', 'ok');
  };
  CFG.devis = C => {
    const T = C.today;
    return {
      id: 'devis', table: 'devis', title: 'Devis envoyés',
      rows: () => S.all('devis').map(r => P.devisInfo(r, T)), statusKey: o => o.etat, defaultSort: 'date_envoi', defaultDesc: true,
      newRow: () => ({ date_envoi: U.iso(U.todayReal()), statut: 'Devis envoyé, en attente', rappel: 'Chaque mois', ordre: S.all('devis').length + 1 }),
      columns: [
        { key: 'projet', label: 'Projet', combo: true, width: 150, cellCls: 'strong', options: () => [...new Set(S.all('projets').map(x => x.nom).concat(S.all('bons_commande').map(x => x.projet)).filter(Boolean))].sort() },
        { key: 'client', label: 'Client', width: 120 },
        { key: 'prestation', label: 'Prestation', list: 'prestations_devis', width: 140 },
        { key: 'objet', label: 'Objet du devis', type: 'longtext', width: 180 },
        { key: 'numero', label: 'N° du devis' },
        { key: 'date_envoi', label: 'Envoyé le', type: 'date' },
        { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
        { key: 'statut', label: 'Statut', list: 'statuts_devis', width: 160, tone: (o, v) => (/obtenu/i.test(v) ? 'green' : /refus|annul/i.test(v) ? '' : 'orange') },
        { key: 'rappel', label: 'Rappel', list: 'rappels_devis', width: 130 },
        { key: 'suivi_le', label: 'Dernier suivi', type: 'date' },
        { key: 'suivi_note', label: 'Note du suivi', type: 'longtext', width: 160 },
        { key: 'prochain', label: 'Prochain rappel', calc: true, type: 'date', get: o => (o.prochain === null ? null : U.iso(o.prochain)), tone: o => (o.du ? 'red' : '') },
        { key: 'jours', label: 'Jours depuis l’envoi', calc: true, type: 'int', get: o => (o.attente ? o.jours : null) },
        { key: 'etat', label: 'État', calc: true, status: true, get: o => o.etat },
        { key: 'bc_num', label: 'N° BC obtenu' },
        { key: 'bc_date', label: 'BC reçu le', type: 'date' },
        { key: 'note', label: 'Note', type: 'longtext', width: 140 }
      ],
      actions: [
        { label: '✓ Suivi fait', title: 'Noter la relance du jour : le rappel sort des urgences jusqu’à la prochaine période', show: o => o.attente, run: o => P.devisSuiviFait(o.row) },
        { label: 'BC obtenu', title: 'Le client a envoyé le bon de commande', show: o => o.attente, run: o => P.devisBcObtenu(o.row) }
      ],
      rowClass: o => (o.du ? 'row-red' : o.obtenu ? 'row-ok' : '')
    };
  };
  P.bcTab = 'bc';
  P.devisFiltre = 'tous';
  P.devisPage = function (el, C) {
    const D = S.all('devis').map(r => P.devisInfo(r, C.today));
    const att = D.filter(o => o.attente), ob = D.filter(o => o.obtenu), du = D.filter(o => o.du), ko = D.filter(o => !o.attente && !o.obtenu);
    const tot0 = att.length + ob.length + ko.length; const tr = (G.L.formuleOu || ((i, v, r) => r))('devis_taux', { obtenus: ob.length, total: tot0 }, tot0 ? Math.round(ob.length / tot0 * 100) : 0);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Devis envoyés en attente du BC', value: att.length, tone: att.length ? 'orange' : 'green', sub: U.fmtNum(U.sum(att.map(o => o.row.montant))) + ' FCFA' }),
      UI.kpi({ label: 'Relances à faire', value: du.length, tone: du.length ? 'red' : 'green', sub: 'rappel arrivé' }),
      UI.kpi({ label: 'BC obtenus', value: ob.length, tone: 'green', sub: U.fmtNum(U.sum(ob.map(o => o.row.montant))) + ' FCFA' }),
      UI.kpi({ label: 'Taux de BC obtenus', value: tr + ' %', sub: 'sur ' + D.length + ' devis' }),
      UI.kpi({ label: 'Refusés ou annulés', value: ko.length })
    ].join('');
    const F = [['tous', 'Tous', D.length], ['attente', 'En attente', att.length], ['relance', 'À relancer', du.length], ['obtenu', 'BC obtenus', ob.length], ['ko', 'Refusés, annulés', ko.length]];
    const bar = P.section(el, 'etudes');
    bar.innerHTML = '<span class="et-l">Afficher :</span>' + F.map(([id, l, n]) => `<button class="et et-f ${P.devisFiltre === id ? 'on' : ''}" data-df="${id}">${esc(l)} <b>${n}</b></button>`).join('');
    bar.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { P.devisFiltre = b.dataset.df; App.render(); });
    const cfg = CFG.devis(C);
    const rows = cfg.rows;
    const garde = { tous: () => true, attente: o => o.attente, relance: o => o.du, obtenu: o => o.obtenu, ko: o => !o.attente && !o.obtenu }[P.devisFiltre] || (() => true);
    cfg.rows = () => rows().filter(garde);
    const h = document.createElement('p'); h.className = 'help';
    h.innerHTML = 'Un devis « envoyé, en attente » revient dans les urgences à chaque période choisie dans <b>Rappel</b>. Après la relance, clique <b>✓ Suivi fait</b>. Quand le client envoie son bon de commande, clique <b>BC obtenu</b> : la ligne du projet dans l’onglet Bons de commande est mise à jour.';
    el.appendChild(h);
    UI.grid(P.section(el), cfg);
  };
  const bc0 = P.bc;
  P.bc = function (el, C) {
    if (UI.highlight && UI.highlight.table === 'devis') P.bcTab = 'devis';
    else if (UI.highlight && UI.highlight.table === 'bons_commande') P.bcTab = 'bc';
    bc0.apply(this, arguments);
    const head = el.querySelector('.page-head');
    const bar = document.createElement('div'); bar.className = 'section tabs';
    const nAtt = S.all('devis').filter(enAttente).length;
    bar.innerHTML = `<button class="tab ${P.bcTab === 'bc' ? 'on' : ''}" data-bt="bc">${UI.lu('file-check')} Bons de commande</button><button class="tab ${P.bcTab === 'devis' ? 'on' : ''}" data-bt="devis">${UI.lu('send')} Devis (${nAtt} en attente)</button>`;
    if (head) head.after(bar); else el.prepend(bar);
    bar.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => { P.bcTab = b.dataset.bt; App.render(); });
    if (P.bcTab === 'devis') {
      [...el.children].forEach(x => { if (x !== head && x !== bar) x.remove(); });
      const st = head && head.querySelector('.sub'); if (st) st.innerHTML = 'Devis envoyés aux clients : relances périodiques jusqu’au bon de commande.';
      P.devisPage(el, C);
    }
  };
  // Urgences : devis à relancer
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0(C, ev, T, X);
    for (const r of S.all('devis')) {
      const o = P.devisInfo(r, T);
      if (o.du) ev({ date: o.prochain, quoi: 'Relancer le devis' + (r.projet ? ' · ' + r.projet : '') + (r.prestation ? ' (' + r.prestation + ')' : '') + (o.jours !== null ? ' · envoyé il y a ' + o.jours + ' j' : ''), statut: 'à relancer', sujet: 'Projets et BC', page: 'bc', table: 'devis', rowId: r.id, ord: 212, bloc: 3 });
    }
  };
})(window);

// Stock fournitures & matériel : onglets Articles, Entrées, Sorties, Par direction. Chaque sortie est liée à une unité.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const UNITES = ['PDG : Président directeur général', 'AD : Assistant de Direction', 'DGA : Directeur général adjoint', 'DG : Direction générale', 'DRHJ : Direction des ressources humaines et du juridique', 'CDARH : Chef de département administration des ressources humaines', 'DAJC : Division des affaires juridiques et du contentieux', 'DFC : Direction finances et comptabilité', 'CDFC : Chef de département finance et comptabilité', 'QHSE & Études : Division QHSE & Études', 'CD QHSE & Études : Chef de division QHSE & Études', 'DRE : Département réseau', 'CDRE : Chef de département réseau', 'AUDIT : Département audit et contrôle de gestion', 'CDACG : Chef de département audit et contrôle de gestion'];
  const PARENT = { PDG: 'PDG', AD: 'AD', DGA: 'DGA', DG: 'DG', DRHJ: 'DRHJ', CDARH: 'DRHJ', DAJC: 'DRHJ', DFC: 'DFC', CDFC: 'DFC', 'QHSE & ÉTUDES': 'QHSE & Études', 'CD QHSE & ÉTUDES': 'QHSE & Études', DRE: 'DRE', CDRE: 'DRE', AUDIT: 'AUDIT', CDACG: 'AUDIT' };
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.unites) L.DEFAULT_LISTES.unites = UNITES.map(x => [x]);
  if (L.LISTES) L.LISTES.unites = 'Unités, directions, départements (sorties de stock)';
  const unites = () => { try { const v = S.listValues('unites'); return v && v.length ? v : UNITES; } catch (e) { return UNITES; } };
  const code = u => String(u || '').split(':')[0].trim();
  P.directionDe = u => { const c = code(u).toUpperCase(); return PARENT[c] || code(u) || 'Sans unité'; };
  // Nom de la page
  for (const g of App.MENU || []) for (const it of g.items || []) if (it[0] === 'stock' && it[1] === 'Stock fournitures') it[1] = 'Stock fournitures & matériel';
  const prixArt = a => { const x = S.all('stock_articles').find(r => r.designation === a); return x ? U.num(x.prix) : null; };
  P.mvtMontant = r => { const p = U.num(r.prix) ?? prixArt(r.article); return p === null || U.num(r.quantite) === null ? null : (G.L.formuleOu || ((i, v, r) => r))('stock_mvt_montant', { prix: p, quantite: U.n0(r.quantite) }, p * U.n0(r.quantite)); };
  const todayIso = () => U.iso(U.todayReal());
  P.mouvement = async function (article, sens) {
    sens = sens || 'Sortie';
    const sortie = /sortie/i.test(sens);
    const champs = [
      { key: 'date', label: 'Date', type: 'date', value: todayIso() },
      { key: 'article', label: 'Article (fourniture ou matériel) : écris-le ou choisis-le', type: 'text', list: S.all('stock_articles').map(a => a.designation).filter(Boolean), value: article || '', help: 'Un article nouveau est ajouté tout seul à la liste des articles.' },
      { key: 'sens', label: 'Entrée ou sortie', type: 'select', options: S.listValues('sens_stock'), value: sens },
      { key: 'quantite', label: 'Quantité', type: 'number' }
    ].concat(sortie ? [
      { key: 'unite', label: 'Unité, direction ou département', type: 'select', options: [''].concat(unites()), value: '' },
      { key: 'pour_qui', label: 'Remis à (nom de la personne)', type: 'text', suggest: ['stock_mouvements', 'pour_qui'] },
      { key: 'reference', label: 'Réf. du bon de sortie', type: 'text', suggest: ['stock_mouvements', 'reference'] }
    ] : [
      { key: 'pour_qui', label: 'Fournisseur', type: 'text', suggest: ['stock_mouvements', 'pour_qui'] },
      { key: 'prix', label: 'Prix unitaire (FCFA, vide = prix de l’article)', type: 'number' },
      { key: 'reference', label: 'Réf. (BC, bon de livraison)', type: 'text', suggest: ['stock_mouvements', 'reference'] }
    ]);
    const r = await UI.modal(sortie ? 'Noter une sortie de stock' : 'Noter une entrée de stock', UI.formHtml(champs), [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.article) return UI.fieldError(ov, 'article', 'Choisis l’article.');
      if (!f.quantite || f.quantite <= 0) return UI.fieldError(ov, 'quantite', 'La quantité doit être plus grande que 0.');
      if (/sortie/i.test(f.sens) && !f.unite && ov.querySelector('[name="unite"]')) return UI.fieldError(ov, 'unite', 'Choisis l’unité ou la direction qui reçoit.');
      const art = App.C.stock.articles.find(a => a.row.designation === f.article);
      if (art && /sortie/i.test(f.sens) && art.actuel !== null && f.quantite > art.actuel && !UI.fieldWarn(ov, 'quantite', 'Il ne reste que ' + U.fmtNum(art.actuel) + ' en stock.')) return false;
      return true;
    } }]);
    if (!r) return;
    await S.insert('stock_mouvements', r);
    UI.toast(sortie ? 'Sortie enregistrée' : 'Entrée enregistrée', 'ok');
  };
  const colsCommunes = () => [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'article', label: 'Article', combo: true, options: () => S.all('stock_articles').map(a => a.designation).filter(Boolean), width: 200, cellCls: 'strong' },
    { key: 'quantite', label: 'Quantité', type: 'number' }
  ];
  CFG.stockSorties = C => ({
    id: 'stock-sorties', table: 'stock_mouvements', title: 'Sorties de stock', addForm: () => P.mouvement(null, 'Sortie'),
    rows: () => C.stock.mouvements.filter(o => /sortie/i.test(o.row.sens || '')).filter(o => !P.stockUnite || P.directionDe(o.row.unite) === P.stockUnite).slice().reverse(),
    newRow: () => ({ date: todayIso(), sens: 'Sortie' }),
    columns: colsCommunes().concat([
      { key: 'unite', label: 'Unité / direction', options: () => unites(), width: 220 },
      { key: 'direction', label: 'Direction', calc: true, get: o => (o.row.unite ? P.directionDe(o.row.unite) : '') },
      { key: 'pour_qui', label: 'Remis à' },
      { key: 'reference', label: 'Réf. bon de sortie' },
      { key: 'montant', label: 'Montant (FCFA)', calc: true, type: 'money', get: o => P.mvtMontant(o.row) },
      { key: 'apres', label: 'Stock après', calc: true, type: 'number', get: o => o.apres },
      { key: 'note', label: 'Note', width: 140 }
    ]),
    rowClass: o => (!o.row.unite ? 'row-red' : '')
  });
  CFG.stockEntrees = C => ({
    id: 'stock-entrees', table: 'stock_mouvements', title: 'Entrées en stock', addForm: () => P.mouvement(null, 'Entrée'),
    rows: () => C.stock.mouvements.filter(o => /entr/i.test(o.row.sens || '')).slice().reverse(),
    newRow: () => ({ date: todayIso(), sens: 'Entrée' }),
    columns: colsCommunes().concat([
      { key: 'pour_qui', label: 'Fournisseur' },
      { key: 'prix', label: 'Prix unitaire', type: 'money' },
      { key: 'montant', label: 'Montant (FCFA)', calc: true, type: 'money', get: o => P.mvtMontant(o.row) },
      { key: 'reference', label: 'Réf. (BC, livraison)' },
      { key: 'apres', label: 'Stock après', calc: true, type: 'number', get: o => o.apres },
      { key: 'note', label: 'Note', width: 140 }
    ])
  });
  P.stockTab = 'articles';
  P.stockPeriode = 'annee';
  P.stockUnite = null;
  const dansPeriode = r => {
    const d = String(r.date || ''), t = todayIso();
    if (P.stockPeriode === 'mois') return d.slice(0, 7) === t.slice(0, 7);
    if (P.stockPeriode === 'trimestre') { const m = Number(t.slice(5, 7)), q = Math.ceil(m / 3); return d.slice(0, 4) === t.slice(0, 4) && Math.ceil(Number(d.slice(5, 7)) / 3) === q; }
    if (P.stockPeriode === 'annee') return d.slice(0, 4) === t.slice(0, 4);
    return true;
  };
  P.stockParDirection = function (el, C) {
    const so = S.all('stock_mouvements').filter(r => /sortie/i.test(r.sens || '') && dansPeriode(r));
    const bar = P.section(el, 'etudes');
    bar.innerHTML = '<span class="et-l">Période :</span>' + [['mois', 'Ce mois'], ['trimestre', 'Ce trimestre'], ['annee', 'Cette année'], ['tout', 'Tout']].map(([id, l]) => `<button class="et et-f ${P.stockPeriode === id ? 'on' : ''}" data-sp="${id}">${l}</button>`).join('');
    bar.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { P.stockPeriode = b.dataset.sp; App.render(); });
    const G2 = new Map();
    for (const r of so) { const d = r.unite ? P.directionDe(r.unite) : 'Sans unité'; if (!G2.has(d)) G2.set(d, { n: 0, q: 0, m: 0, unites: new Map(), arts: new Map() }); const g = G2.get(d); g.n++; g.q += U.n0(r.quantite); const mt = P.mvtMontant(r) || 0; g.m += mt; const u = r.unite || '—'; g.unites.set(u, (g.unites.get(u) || 0) + mt); g.arts.set(r.article, (g.arts.get(r.article) || 0) + U.n0(r.quantite)); }
    const tot = U.sum([...G2.values()].map(g => g.m));
    P.section(el, 'kpis small').innerHTML = [UI.kpi({ label: 'Sorties de la période', value: so.length }), UI.kpi({ label: 'Montant sorti', value: U.fmtNum(tot), sub: 'FCFA' }), UI.kpi({ label: 'Directions servies', value: [...G2.keys()].filter(k => k !== 'Sans unité').length }), UI.kpi({ label: 'Sorties sans unité', value: (G2.get('Sans unité') || { n: 0 }).n, tone: G2.get('Sans unité') ? 'red' : 'green' })].join('');
    const c = P.card(el, 'Qui a fait sortir quoi');
    const lignes = [...G2.entries()].sort((a, b) => b[1].m - a[1].m);
    c.innerHTML += `<div class="grid-scroll"><table class="evlist"><thead><tr><th>Direction</th><th>Unités</th><th class="num">Sorties</th><th class="num">Quantité</th><th class="num">Montant (FCFA)</th><th class="num">Part</th><th>Articles les plus sortis</th><th></th></tr></thead><tbody>${lignes.map(([d, g]) => `<tr><td><b>${esc(d)}</b></td><td><small>${[...g.unites.entries()].map(([u, m]) => esc(code(u)) + ' ' + U.fmtNum(m)).join(' · ')}</small></td><td class="num">${g.n}</td><td class="num">${U.fmtNum(g.q)}</td><td class="num"><b>${U.fmtNum(g.m)}</b></td><td class="num">${tot ? Math.round(g.m / tot * 100) + ' %' : ''}</td><td><small>${[...g.arts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a, q]) => esc(a) + ' (' + U.fmtNum(q) + ')').join(', ')}</small></td><td><button class="mini" data-vd="${esc(d)}">Voir les sorties ›</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Aucune sortie sur la période.</td></tr>'}</tbody>${lignes.length ? `<tfoot><tr class="tot"><td>Total</td><td></td><td class="num">${so.length}</td><td class="num">${U.fmtNum(U.sum(so.map(r => r.quantite)))}</td><td class="num">${U.fmtNum(tot)}</td><td></td><td></td><td></td></tr></tfoot>` : ''}</table></div>`;
    c.querySelectorAll('[data-vd]').forEach(b => b.onclick = () => { P.stockUnite = b.dataset.vd; P.stockTab = 'sorties'; App.render(); });
    if (lignes.length && UI.chart) {
      const cc = P.card(el, 'Montant sorti par direction');
      cc.innerHTML += '<div class="chart-box"><canvas></canvas></div>';
      UI.chart(cc.querySelector('canvas'), { type: 'bar', data: { labels: lignes.map(x => x[0]), datasets: [{ label: 'FCFA', data: lignes.map(x => x[1].m), backgroundColor: '#dc1d24' }] }, options: { plugins: { legend: { display: false } } } });
    }
  };
  const st0 = P.stock;
  P.stock = function (el, C) {
    if (UI.highlight && UI.highlight.table === 'stock_mouvements') { const r = S.get('stock_mouvements', UI.highlight.id); if (r) P.stockTab = /entr/i.test(r.sens || '') ? 'entrees' : 'sorties'; }
    else if (UI.highlight && UI.highlight.table === 'stock_articles') P.stockTab = 'articles';
    st0.apply(this, arguments);
    const h1 = el.querySelector('.page-head h1'); if (h1 && h1.lastChild) h1.lastChild.textContent = 'Stock fournitures & matériel';
    const head = el.querySelector('.page-head');
    const hb = head && head.querySelector('.head-btns');
    if (hb) { const b1 = hb.querySelector('.btn.primary'); if (b1) { b1.innerHTML = UI.lu('file-output') + ' Noter une sortie'; b1.onclick = () => P.mouvement(null, 'Sortie'); const b2 = document.createElement('button'); b2.className = 'btn'; b2.innerHTML = UI.lu('file-input') + ' Noter une entrée'; b2.onclick = () => P.mouvement(null, 'Entrée'); b1.after(b2); } }
    const so = S.all('stock_mouvements').filter(r => /sortie/i.test(r.sens || '')), en = S.all('stock_mouvements').filter(r => /entr/i.test(r.sens || ''));
    const bar = document.createElement('div'); bar.className = 'section tabs';
    bar.innerHTML = [['articles', 'Articles', 'package'], ['entrees', 'Entrées (' + en.length + ')', 'file-input'], ['sorties', 'Sorties (' + so.length + ')', 'file-output'], ['directions', 'Par direction', 'users']].map(([id, l, ic]) => `<button class="tab ${P.stockTab === id ? 'on' : ''}" data-stt="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    const k = el.querySelector('.section.kpis');
    (k || head).after(bar);
    bar.querySelectorAll('[data-stt]').forEach(b => b.onclick = () => { P.stockTab = b.dataset.stt; if (b.dataset.stt !== 'sorties') P.stockUnite = null; App.render(); });
    // retirer les tableaux d’origine sous les onglets
    let x = bar.nextSibling; const garder = [];
    while (x) { const n = x.nextSibling; garder.push(x); x = n; }
    if (P.stockTab === 'articles') { garder.slice(1).forEach(n => n.remove()); return; }
    garder.forEach(n => n.remove());
    if (P.stockTab === 'directions') { P.stockParDirection(el, C); return; }
    if (P.stockTab === 'sorties' && P.stockUnite) { const f = P.section(el, 'etudes'); f.innerHTML = `<span class="et-l">Direction :</span><button class="et et-f on">${esc(P.stockUnite)}</button><button class="et" data-tous>Toutes les directions</button>`; f.querySelector('[data-tous]').onclick = () => { P.stockUnite = null; App.render(); }; }
    UI.grid(P.section(el), P.stockTab === 'entrees' ? CFG.stockEntrees(C) : CFG.stockSorties(C));
  };
})(window);

// Parc automobile : onglet « Chauffeurs » (équipe des chauffeurs et primes de panier, mêmes données que la page du personnel)
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  for (const g of App.MENU || []) for (const it of g.items || []) if (it[0] === 'personnel' && it[1] === 'Chauffeurs et personnel') it[1] = 'Chauffeurs et personnel PDG';
  const pe0 = P.personnel;
  P.personnel = function (el) {
    pe0.apply(this, arguments);
    const h1 = el.querySelector('.page-head h1'); if (h1 && h1.lastChild && /Chauffeurs et personnel/.test(h1.lastChild.textContent)) h1.lastChild.textContent = App.title('personnel');
  };
  const parc0 = P.parc;
  P.parc = function (el, C) {
    const voulu = P.parcTab;
    if (voulu === 'chauffeurs') P.parcTab = 'vehicules';
    parc0.apply(this, arguments);
    P.parcTab = voulu;
    const bar = el.querySelector('.parc-tabs');
    if (!bar) return;
    const nb = P.chauffeurs ? P.chauffeurs().length : 0;
    const b = document.createElement('button'); b.className = 'tab' + (voulu === 'chauffeurs' ? ' on' : ''); b.dataset.ptab = 'chauffeurs';
    b.innerHTML = UI.lu('id-card') + ' Chauffeurs (' + nb + ')';
    b.onclick = () => { P.parcTab = 'chauffeurs'; App.render(); };
    bar.appendChild(b);
    if (voulu !== 'chauffeurs') return;
    bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    let x = bar.nextSibling; while (x) { const n = x.nextSibling; x.remove(); x = n; }
    el.classList.remove('pk-fit');
    const st = el.querySelector('.page-head .sub'); if (st) st.innerHTML = 'Les chauffeurs et leurs primes de panier. Tout ce qui est noté ici se retrouve dans la page « ' + esc(App.title('personnel')) + ' ».';
    // primes de panier du mois : on reprend le panneau de la page du personnel
    const tmp = document.createElement('div');
    const tab0 = P.persTab; P.persTab = 'panier';
    try { pe0(tmp, C); } finally { P.persTab = tab0; }
    const k = tmp.querySelector('.section.kpis');
    if (k) { k.querySelectorAll('.kpi').forEach(x2 => { if (/en congé|personnel en poste/i.test(x2.textContent)) x2.remove(); }); el.appendChild(k); }
    const cfg = CFG.personnel(C);
    const rows = cfg.rows;
    cfg.rows = () => rows().filter(o => /chauffeur/i.test(o.row.poste || ''));
    cfg.title = 'Chauffeurs';
    cfg.newRow = () => ({ poste: 'Chauffeur', statut: 'En poste', ordre: S.all('personnel').length + 1 });
    UI.grid(P.section(el), cfg);
    const corps = tmp.querySelector('.tab-body');
    if (corps) { const c = P.card(el, 'Primes de panier du mois'); [...corps.childNodes].forEach(n => c.appendChild(n)); }
  };
  const go0 = App.go;
  App.go = function (page, hl) {
    if (page === 'parc' && hl && hl.table === 'personnel') P.parcTab = 'chauffeurs';
    return go0.call(App, page, hl);
  };
})(window);

// Agenda du PDG : onglets « Missions » et « Voyages ». Une mission est liée à son ordre de mission dans le Compte PDG.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const LISTES = { statuts_mission: ['Prévue', 'En cours', 'Terminée', 'Annulée'], moyens_voyage: ['Route', 'Avion', 'Train', 'Bateau'] };
  if (L.DEFAULT_LISTES) for (const [k, v] of Object.entries(LISTES)) if (!L.DEFAULT_LISTES[k]) L.DEFAULT_LISTES[k] = v.map(x => [x]);
  if (L.LISTES) Object.assign(L.LISTES, { statuts_mission: 'Statut des missions et voyages du PDG', moyens_voyage: 'Moyens de transport (missions et voyages)' });
  const today = () => U.dn(U.iso(U.todayReal()));
  const typeOM = () => { try { const v = S.listValues('types_pdg'); return v.find(x => /ordre de mission/i.test(x)) || 'Ordre de mission'; } catch (e) { return 'Ordre de mission'; } };
  const frais = id => (id ? S.get('frais_pdg', Number(id)) : null);
  const etat = r => {
    if (/annul/i.test(r.statut || '')) return 'Annulée';
    const T = today(), d = U.dn(r.depart), f = U.dn(r.retour) ?? d;
    if (/termin/i.test(r.statut || '') || (f !== null && f < T)) return 'Terminée';
    if (d !== null && d <= T && f >= T) return 'En cours';
    if (d !== null && d - T <= 1) return 'Départ ' + (d === T ? 'aujourd’hui' : 'demain');
    return r.statut || 'Prévue';
  };
  P.missionVersCompte = async function (r) {
    if (r.frais_id && frais(r.frais_id)) { App.go('pdg', { table: 'frais_pdg', id: Number(r.frais_id) }); return; }
    const dd = U.dn(r.depart), df = U.dn(r.retour);
    const lib = 'Ordre de mission ' + (dd !== null ? (df !== null && df !== dd ? 'du ' + U.fmtDate(r.depart).slice(0, 5) + ' au ' + U.fmtDate(r.retour) : 'du ' + U.fmtDate(r.depart)) : '') + (r.objet ? ' · ' + r.objet : '');
    let id;
    await S.undoable('Mission dans le Compte PDG', async () => {
      const n = await S.insert('frais_pdg', { date: r.depart || U.iso(U.todayReal()), type: typeOM(), destination: r.destination || null, libelle: lib.trim(), montant: U.num(r.montant), periode: (App.C && App.C.pdg && App.C.pdg.cur) || null, observation: 'Créé depuis l’agenda (mission)' });
      id = n.id;
      await S.update('missions_pdg', r.id, { frais_id: id });
    });
    UI.toast('Ordre de mission ajouté au Compte PDG', 'ok');
  };
  P.reprendreMissionsCompte = async function () {
    const liees = new Set(S.all('missions_pdg').map(m => Number(m.frais_id)).filter(Boolean));
    const om = S.all('frais_pdg').filter(f => /ordre de mission/i.test(f.type || '') && !liees.has(f.id));
    if (!om.length) { UI.toast('Toutes les missions du Compte PDG sont déjà dans l’agenda', 'ok'); return; }
    const rows = om.map((f, i) => {
      const m = /du (\d{1,2})(?:\/(\d{2}))? au (\d{1,2})\/(\d{2})\/(\d{4})/.exec(f.libelle || '');
      let dep = f.date, ret = null;
      if (m) {
        let y1 = Number(m[5]), mo1 = m[2] ? Number(m[2]) : Number(m[4]);
        if (!m[2] && Number(m[1]) > Number(m[3])) { mo1 -= 1; if (mo1 < 1) { mo1 = 12; y1 -= 1; } }
        dep = y1 + '-' + String(mo1).padStart(2, '0') + '-' + m[1].padStart(2, '0'); ret = m[5] + '-' + m[4] + '-' + m[3].padStart(2, '0');
        if (U.dn(ret) !== null && U.dn(dep) !== null && U.dn(ret) < U.dn(dep)) ret = null;
      }
      return { type: 'Mission', depart: dep, retour: ret, destination: f.destination || null, objet: f.libelle || null, montant: U.num(f.montant), statut: U.dn(ret || dep) !== null && U.dn(ret || dep) < today() ? 'Terminée' : 'Prévue', frais_id: f.id, ordre: S.all('missions_pdg').length + i + 1 };
    });
    await S.undoable('Missions reprises du Compte PDG', () => S.batchInsert('missions_pdg', rows));
    UI.toast(rows.length + ' mission(s) reprise(s) du Compte PDG', 'ok');
  };
  const cfgMV = (C, type) => ({
    id: 'missions-' + type, table: 'missions_pdg', title: type === 'Mission' ? 'Missions du PDG' : 'Voyages du PDG',
    rows: () => S.all('missions_pdg').filter(r => (r.type || 'Mission') === type).map(r => ({ row: r, id: r.id, etat: etat(r) })).sort((a, b) => String(b.row.depart || '').localeCompare(String(a.row.depart || ''))),
    statusKey: o => o.etat,
    newRow: () => ({ type, depart: U.iso(U.todayReal()), statut: 'Prévue', moyen: 'Route', ordre: S.all('missions_pdg').length + 1 }),
    columns: [
      { key: 'depart', label: 'Départ', type: 'date' },
      { key: 'retour', label: 'Retour', type: 'date' },
      { key: 'duree', label: 'Jours', calc: true, type: 'int', get: o => { const a = U.dn(o.row.depart), b = U.dn(o.row.retour); return a !== null && b !== null && b >= a ? b - a + 1 : null; } },
      { key: 'destination', label: 'Destination', width: 150, cellCls: 'strong' },
      { key: 'objet', label: 'Objet', type: 'longtext', width: 200 },
      { key: 'moyen', label: 'Moyen', list: 'moyens_voyage' },
      { key: 'chauffeur', label: 'Chauffeur', options: () => [''].concat(P.chauffeurs ? P.chauffeurs().map(r => r.nom) : []) },
      { key: 'vehicule', label: 'Véhicule', options: () => [''].concat(S.all('vehicules').map(v => v.nom).filter(Boolean)) },
      { key: 'hebergement', label: 'Hébergement', width: 140 },
      { key: 'statut', label: 'Statut', list: 'statuts_mission' },
      { key: 'etat', label: 'Aujourd’hui', calc: true, status: true, get: o => o.etat }
    ].concat(type === 'Mission' ? [
      { key: 'montant', label: 'Ordre de mission (FCFA)', type: 'money' },
      { key: 'compte', label: 'Compte PDG', calc: true, get: o => { const f = frais(o.row.frais_id); return f ? '✓ lié' + (f.montant ? ' · ' + U.fmtNum(f.montant) : '') : 'pas encore'; }, tone: (o, v) => (/lié/.test(v) ? 'green' : 'orange') }
    ] : []).concat([{ key: 'note', label: 'Note', type: 'longtext', width: 160 }]),
    actions: type === 'Mission' ? [{ label: 'Compte PDG ›', title: 'Voir (ou créer) l’ordre de mission dans le Compte PDG', run: o => P.missionVersCompte(o.row) }] : [],
    rowClass: o => (/départ|en cours/i.test(o.etat) ? 'row-red' : o.etat === 'Terminée' ? 'row-fini' : '')
  });
  CFG.missionsPdg = C => cfgMV(C, 'Mission');
  CFG.voyagesPdg = C => cfgMV(C, 'Voyage');
  // Une mission liée garde son ordre de mission à jour (date, destination, montant)
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const r = await up0.apply(this, arguments);
    if (t === 'missions_pdg' && patch && ['depart', 'destination', 'montant'].some(k => k in patch)) {
      const m = S.get('missions_pdg', id), f = m && frais(m.frais_id);
      if (f) { const p2 = {}; if ('depart' in patch) p2.date = patch.depart; if ('destination' in patch) p2.destination = patch.destination; if ('montant' in patch) p2.montant = U.num(patch.montant); try { await up0.call(S, 'frais_pdg', f.id, p2); } catch (e) { console.warn(e); } }
    }
    return r;
  };
  P.agTab = 'agenda';
  const ag0 = P.agenda;
  P.agenda = function (el, C) {
    if (UI.highlight && UI.highlight.table === 'missions_pdg') { const r = S.get('missions_pdg', UI.highlight.id); if (r) P.agTab = (r.type || 'Mission') === 'Voyage' ? 'voyages' : 'missions'; }
    else if (UI.highlight && UI.highlight.table === 'agenda') P.agTab = 'agenda';
    ag0.apply(this, arguments);
    const head = el.querySelector('.page-head');
    const M = S.all('missions_pdg');
    const nM = M.filter(r => (r.type || 'Mission') === 'Mission').length, nV = M.filter(r => r.type === 'Voyage').length;
    const bar = document.createElement('div'); bar.className = 'section tabs';
    bar.innerHTML = [['agenda', 'Agenda', 'calendar-days'], ['missions', 'Missions (' + nM + ')', 'briefcase'], ['voyages', 'Voyages (' + nV + ')', 'plane']].map(([id, l, ic]) => `<button class="tab ${P.agTab === id ? 'on' : ''}" data-agt="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    head.after(bar);
    bar.querySelectorAll('[data-agt]').forEach(b => b.onclick = () => { P.agTab = b.dataset.agt; App.render(); });
    if (P.agTab === 'agenda') return;
    let x = bar.nextSibling; while (x) { const n = x.nextSibling; x.remove(); x = n; }
    const type = P.agTab === 'missions' ? 'Mission' : 'Voyage';
    const L2 = M.filter(r => (r.type || 'Mission') === type).map(r => ({ r, e: etat(r) }));
    const an = U.iso(U.todayReal()).slice(0, 4);
    const k = P.section(el, 'kpis');
    k.innerHTML = [
      UI.kpi({ label: (type === 'Mission' ? 'Missions' : 'Voyages') + ' à venir', value: L2.filter(o => /prévue|départ/i.test(o.e)).length }),
      UI.kpi({ label: 'En cours', value: L2.filter(o => o.e === 'En cours').length, tone: L2.some(o => o.e === 'En cours') ? 'orange' : '' }),
      UI.kpi({ label: (type === 'Mission' ? 'Missions ' : 'Voyages ') + an, value: L2.filter(o => String(o.r.depart || '').startsWith(an)).length, sub: U.sum(L2.filter(o => String(o.r.depart || '').startsWith(an)).map(o => { const a = U.dn(o.r.depart), b = U.dn(o.r.retour); return a !== null && b !== null && b >= a ? b - a + 1 : 1; })) + ' jour(s)' })
    ].concat(type === 'Mission' ? [UI.kpi({ label: 'Ordres de mission ' + an, value: U.fmtNum(U.sum(L2.filter(o => String(o.r.depart || '').startsWith(an)).map(o => o.r.montant))), sub: 'FCFA' }), UI.kpi({ label: 'Pas encore dans le Compte PDG', value: L2.filter(o => !frais(o.r.frais_id) && o.e !== 'Annulée').length, tone: L2.some(o => !frais(o.r.frais_id) && o.e !== 'Annulée') ? 'orange' : 'green' })] : []).join('');
    if (type === 'Mission') {
      const liees = new Set(M.map(m => Number(m.frais_id)).filter(Boolean));
      const nOM = S.all('frais_pdg').filter(f => /ordre de mission/i.test(f.type || '') && !liees.has(f.id)).length;
      const h = document.createElement('div'); h.className = 'help-row';
      h.innerHTML = `<p class="help">Chaque mission est liée à son ordre de mission dans le <b>Compte PDG</b> : le bouton « Compte PDG › » l’ouvre ou le crée. Changer la date, la destination ou le montant ici met aussi à jour le Compte PDG.</p>${nOM ? `<button class="btn" data-rep>${UI.lu('download')} Reprendre les ${nOM} ordre(s) de mission du Compte PDG</button>` : ''}`;
      el.appendChild(h);
      const rp = h.querySelector('[data-rep]'); if (rp) rp.onclick = () => P.reprendreMissionsCompte();
    }
    UI.grid(P.section(el), type === 'Mission' ? CFG.missionsPdg(C) : CFG.voyagesPdg(C));
  };
  // Urgences : départ en mission ou en voyage demain ou aujourd’hui
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0(C, ev, T, X);
    for (const r of S.all('missions_pdg')) {
      if (/annul|termin/i.test(r.statut || '')) continue;
      const d = U.dn(r.depart);
      if (d !== null && d >= T && d - T <= 1) ev({ date: d, quoi: (r.type === 'Voyage' ? 'Voyage' : 'Mission') + ' du PDG · ' + (r.destination || r.objet || '') + (d === T ? ' (départ aujourd’hui)' : ' (départ demain)'), statut: 'à préparer', sujet: 'Agenda PDG', page: 'agenda', table: 'missions_pdg', rowId: r.id, ord: 140, bloc: 2 });
    }
  };
})(window);

// Accueil : bouton « Voir les urgences » un peu en retrait, et bouton « Ajouter une priorité » (Priorité absolue)
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U;
  P.ajouterPriorite = async function () {
    const cfg = CFG.priorite(App.C);
    const r = await S.undoable('Priorité ajoutée', () => UI.addForm(cfg, cfg.columns.filter(c => !c.calc)));
    if (r) { UI.toast('Priorité absolue ajoutée : elle passe en tête des urgences', 'ok'); App.render(); }
  };
  const acc0 = P.accueil;
  P.accueil = function (el) {
    acc0.apply(this, arguments);
    const ban = el.querySelector('.banner');
    if (!ban || ban.querySelector('[data-prio]')) return;
    const b = document.createElement('button'); b.className = 'btn prio-btn'; b.dataset.prio = '1';
    b.innerHTML = UI.lu('flag') + ' Ajouter une priorité';
    b.title = 'Ajouter une tâche dans Priorité absolue';
    b.onclick = e => { e.stopPropagation(); P.ajouterPriorite(); };
    const voir = ban.querySelector('[data-go="urgences"]');
    const grp = document.createElement('div'); grp.className = 'ban-btns';
    if (voir) { voir.replaceWith(grp); grp.append(b, voir); } else { grp.append(b); ban.appendChild(grp); }
  };
})(window);

// Factures Siège & PDG : montant réel de chaque mois, cartes (mois, cumul de l’année, cumul par type) et impression avec cartes
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(Math.round(v)));
  P.factTab = 'paiements';
  const annee = C => UI.gridState.get('factures-year') || C.year;
  P.factMontant = function (C, o, y, m) {
    const p = C.payKey.get(o.id + ':' + y + ':' + m);
    if (p && U.num(p.montant) !== null) return { v: U.num(p.montant), reel: true };
    if (p && !U.isBlank(p.valeur)) return { v: U.num(o.row.montant), reel: false };
    return { v: null, reel: false };
  };
  P.factStats = function (C, y) {
    const lignes = C.factures.filter(o => !U.isBlank(o.row.ligne));
    const types = new Map();
    const mois = Array(12).fill(0);
    for (const o of lignes) {
      const t = o.row.fournisseur || 'Autre';
      if (!types.has(t)) types.set(t, { type: t, mois: Array(12).fill(0), total: 0, n: 0 });
      const T = types.get(t); T.n++;
      for (let m = 1; m <= 12; m++) { const x = P.factMontant(C, o, y, m).v || 0; T.mois[m - 1] += x; T.total += x; mois[m - 1] += x; }
    }
    const cumul = U.sum(mois);
    const moisCourant = y === C.year ? C.month : 12;
    const faits = mois.slice(0, moisCourant).filter(v => v > 0).length;
    return { lignes, types: [...types.values()].sort((a, b) => b.total - a.total), mois, cumul, moisCourant, ceMois: mois[moisCourant - 1], moyenne: (G.L.formuleOu || ((i, v, r) => r))('factures_moyenne', { cumul, mois_payes: faits }, faits ? cumul / faits : 0) };
  };
  const ecrireMontant = async (id, y, m, v) => {
    const p = S.all('factures_paiements').find(x => x.facture_id === id && x.annee === y && x.mois === m);
    const n = U.num(String(v).replace(/\s/g, ''));
    if (p) await S.update('factures_paiements', p.id, { montant: n });
    else if (n !== null) await S.insert('factures_paiements', { facture_id: id, annee: y, mois: m, valeur: null, montant: n });
  };
  P.factMatrice = function (el, C) {
    const y = annee(C), st = P.factStats(C, y);
    const c = P.card(el, 'Montants payés par mois · ' + y);
    let html = `<p class="help">Écris le montant réel de chaque facture dans le mois. Case vide = montant habituel de la ligne si la facture est marquée payée (en gris), rien sinon. Les cartes et l’impression reprennent ces montants.</p><div class="grid-scroll"><table class="grid fm-t"><thead><tr><th>Type</th><th>Ligne</th>${U.MOIS_COURT.map((x, i) => `<th class="num ${y === C.year && i + 1 === C.month ? 'curm' : ''}">${x}</th>`).join('')}<th class="num">Total ${y}</th></tr></thead><tbody>`;
    for (const T of st.types) {
      const L2 = st.lignes.filter(o => (o.row.fournisseur || 'Autre') === T.type);
      L2.forEach((o, i) => {
        let tot = 0;
        html += `<tr>${i === 0 ? `<td rowspan="${L2.length}" class="fm-type"><b>${esc(T.type)}</b></td>` : ''}<td>${esc(o.row.ligne || '')}</td>${U.MOIS_COURT.map((x, k) => { const r = P.factMontant(C, o, y, k + 1); tot += r.v || 0; const p = C.payKey.get(o.id + ':' + y + ':' + (k + 1)); const reel = p && U.num(p.montant) !== null; return `<td class="fm-c"><input class="fm-i ${reel ? '' : 'est'}" data-fid="${o.id}" data-m="${k + 1}" value="${reel ? f(p.montant) : ''}" placeholder="${!reel && r.v ? f(r.v) : ''}" inputmode="numeric"></td>`; }).join('')}<td class="num"><b>${f(tot)}</b></td></tr>`;
      });
      html += `<tr class="fm-st"><td colspan="2">Total ${esc(T.type)}</td>${T.mois.map(v => `<td class="num">${v ? f(v) : ''}</td>`).join('')}<td class="num"><b>${f(T.total)}</b></td></tr>`;
    }
    html += `</tbody><tfoot><tr class="tot"><td colspan="2">Total du mois</td>${st.mois.map(v => `<td class="num">${v ? f(v) : ''}</td>`).join('')}<td class="num">${f(st.cumul)}</td></tr></tfoot></table></div>`;
    c.innerHTML += html;
    c.querySelectorAll('.fm-i').forEach(i => {
      i.onchange = async () => { await ecrireMontant(Number(i.dataset.fid), y, Number(i.dataset.m), i.value); };
      i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const all = [...c.querySelectorAll('.fm-i')]; const n = all[all.indexOf(i) + 1]; i.blur(); if (n) setTimeout(() => n.focus(), 50); } };
    });
  };
  const cartesHtml = (C, st, y) => {
    const ml = U.MOIS_LONG[st.moisCourant - 1];
    return [
      UI.kpi({ label: 'Payé en ' + ml, value: f(st.ceMois), sub: st.moisCourant > 1 ? (U.MOIS_LONG[st.moisCourant - 2] + ' : ' + f(st.mois[st.moisCourant - 2]) + (st.mois[st.moisCourant - 2] ? ' (' + (st.ceMois >= st.mois[st.moisCourant - 2] ? '+' : '') + Math.round((st.ceMois / st.mois[st.moisCourant - 2] - 1) * 100) + ' %)' : '')) : 'FCFA' }),
      UI.kpi({ label: 'Cumul des factures ' + y, value: f(st.cumul), sub: 'FCFA, janvier à ' + ml }),
      UI.kpi({ label: 'Moyenne par mois', value: f(st.moyenne), sub: 'FCFA' })
    ].join('');
  };
  const f0 = P.factures;
  P.factures = function (el, C) {
    f0.apply(this, arguments);
    const y = annee(C), st = P.factStats(C, y);
    const k = el.querySelector('.section.kpis');
    if (k) {
      k.querySelectorAll('.kpi').forEach(x => { if (/total mensuel estimé/i.test(x.textContent)) x.remove(); });
      k.insertAdjacentHTML('beforeend', cartesHtml(C, st, y));
      const kt = document.createElement('div'); kt.className = 'section kpis small fact-types';
      kt.innerHTML = st.types.map(T => UI.kpi({ label: T.type, value: f(T.total), sub: (st.cumul ? Math.round(T.total / st.cumul * 100) : 0) + ' % · ' + T.n + ' ligne(s)' })).join('');
      k.after(kt); kt.insertAdjacentHTML('beforebegin', `<div class="ft-l">Cumul ${y} par type de facture</div>`);
    }
    const hb = el.querySelector('.page-head .head-btns');
    if (hb) { const b = document.createElement('button'); b.className = 'btn'; b.innerHTML = UI.lu('chart-column') + ' Synthèse avec cartes (A4)'; b.onclick = () => P.factSynthese(C, y); hb.insertBefore(b, hb.children[1] || null); }
    const kt = el.querySelector('.fact-types') || k;
    const bar = document.createElement('div'); bar.className = 'section tabs';
    bar.innerHTML = [['paiements', 'Paiements', 'circle-check-big'], ['montants', 'Montants par mois', 'coins']].map(([id, l, ic]) => `<button class="tab ${P.factTab === id ? 'on' : ''}" data-ft="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    if (kt) kt.after(bar);
    bar.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { P.factTab = b.dataset.ft; App.render(); });
    if (P.factTab === 'montants') {
      const gw = el.querySelector('.grid-wrap'); const sec = gw && (gw.closest('.section') || gw.parentElement); if (sec) sec.remove();
      P.factMatrice(el, C);
    }
  };
  // Impression de synthèse : cartes, graphique et tableau par type
  P.factSyntheseHtml = function (C, y) {
    const O = P.syOutils, st = P.factStats(C, y);
    const pal = [O.ROUGE, O.GRIS, O.BLEU, '#f4a259', O.GRIS_C, '#7fb069', '#9c6ade', '#e07a5f'];
    const g = O.imageGraphique({ type: 'bar', data: { labels: U.MOIS_COURT, datasets: st.types.map((T, i) => ({ label: T.type, data: T.mois, backgroundColor: pal[i % pal.length], stack: 's' })) }, options: { scales: { x: { stacked: true, ticks: { font: { size: 9 } } }, y: { stacked: true, ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } } } } }, 640, 230);
    const d = O.imageGraphique({ type: 'doughnut', data: { labels: st.types.map(T => T.type), datasets: [{ data: st.types.map(T => T.total), backgroundColor: pal }] }, options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 9, font: { size: 9 } } } } } }, 320, 170);
    const ml = U.MOIS_LONG[st.moisCourant - 1];
    return `<div class="sy">
      ${O.entete('FACTURES SIÈGE & PDG · ' + y, 'Eau, électricité, internet, télévision, téléphone · montants payés en FCFA (montant réel du mois, sinon montant habituel de la ligne)')}
      <div class="sy-ks sy-ks3">${O.carte('Payé en ' + ml, f(st.ceMois), 'FCFA', 'main')}${O.carte('Cumul ' + y, f(st.cumul), 'janvier à ' + ml)}${O.carte('Moyenne par mois', f(st.moyenne), 'sur les mois payés')}</div>
      <h2>Cumul par type</h2>
      <div class="sy-ks sy-auto">${st.types.map(T => O.carte(T.type, f(T.total), (st.cumul ? Math.round(T.total / st.cumul * 100) : 0) + ' % · ' + T.n + ' ligne(s)')).join('')}</div>
      <h2>Montants mois par mois</h2><div class="sy-g1">${g}</div>
      <table class="sy-tb sy-tb12"><thead><tr><th>Type</th>${U.MOIS_COURT.map(m => `<th>${m}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        ${st.types.map(T => `<tr><td>${esc(T.type)}</td>${T.mois.map(v => `<td class="r">${v ? f(v / 1000) + 'k' : ''}</td>`).join('')}<td class="r"><b>${f(T.total)}</b></td></tr>`).join('')}
        <tr class="tot"><td>Total</td>${st.mois.map(v => `<td class="r">${v ? f(v / 1000) + 'k' : ''}</td>`).join('')}<td class="r">${f(st.cumul)}</td></tr></tbody></table>
      <p class="sy-note">k = milliers de FCFA.</p>
      <div class="sy-g2"><div><h3>Répartition ${y}</h3>${d}</div><div><h3>Lignes suivies</h3><table class="sy-tb"><tbody>${st.types.map(T => `<tr><td>${esc(T.type)}</td><td class="r">${T.n}</td></tr>`).join('')}</tbody></table></div></div>
      ${O.signatures(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('fa_sig2', 'Visa de la Direction'))}
    </div>`;
  };
  P.factSynthese = function (C, y) { UI.printDoc('Factures Siège & PDG · synthèse ' + y, P.factSyntheseHtml(C, y), true); if (P.fitA4) P.fitA4(); };
  // Impression A4 du tableau : cartes en tête
  const fi0 = P.factImprimer;
  P.factImprimer = function (C, year) {
    const r = fi0.apply(this, arguments);
    try {
      const z = document.getElementById('printzone'), top = z && z.querySelector('.fa-top');
      if (top) { const st = P.factStats(C, year), O = P.syOutils; const d = document.createElement('div'); d.className = 'sy fa-cartes'; d.innerHTML = `<div class="sy-ks sy-auto">${O.carte('Payé en ' + U.MOIS_LONG[st.moisCourant - 1], f(st.ceMois), 'FCFA', 'main')}${O.carte('Cumul ' + year, f(st.cumul), 'FCFA')}${st.types.map(T => O.carte(T.type, f(T.total), 'cumul ' + year)).join('')}</div>`; top.after(d); }
    } catch (e) { console.warn(e); }
    return r;
  };
})(window);
