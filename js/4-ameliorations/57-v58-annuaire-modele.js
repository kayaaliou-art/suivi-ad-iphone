// v58 (02/11, 23:17) : export au modèle « Annuaire téléphonique de Downstream Consulting S.A » (Word et Excel).
// Modèle donné par l’utilisateur : A4 paysage, logo en haut à gauche, titre centré en gras (Helvetica 14),
// un tableau par direction : ligne de titre « 1. DIRECTION GENERALE » sur fond saumon, ligne d’en-tête grise,
// lignes en Helvetica 10, bordure extérieure épaisse.
// Sert pour : annuaire du siège et des filiales, stations-service, contacts utiles, flotte DC.
// Le titre se change à chaque export (il est proposé selon l’extraction choisie) ; les titres par défaut
// et la taille des textes sont dans Paramètres > Réglages (clés annuaire_*).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  const esc = U.esc;

  // ---------- Réglages (valeurs de départ dans le code, modifiables dans Paramètres) ----------
  const PRM = [
    { cle: 'annuaire_titre_siege', libelle: 'Export annuaire : titre (siège et filiales)', def: 'ANNUAIRE TELEPHONIQUE DE DOWNSTREAM CONSULTING S.A', type: 'text' },
    { cle: 'annuaire_titre_stations', libelle: 'Export annuaire : titre (stations-service)', def: 'ANNUAIRE TELEPHONIQUE DES STATIONS-SERVICE DE DOWNSTREAM CONSULTING S.A', type: 'text' },
    { cle: 'annuaire_titre_utiles', libelle: 'Export annuaire : titre (contacts utiles)', def: 'CONTACTS UTILES DE DOWNSTREAM CONSULTING S.A', type: 'text' },
    { cle: 'annuaire_titre_flotte', libelle: 'Export annuaire : titre (flotte DC)', def: 'FLOTTE TELEPHONIQUE DE DOWNSTREAM CONSULTING S.A', type: 'text' },
    { cle: 'annuaire_police', libelle: 'Export annuaire : police', def: 'Helvetica', type: 'text' },
    { cle: 'annuaire_taille', libelle: 'Export annuaire : taille du texte des lignes (points)', def: 10, type: 'number' },
    { cle: 'annuaire_couleur_titre', libelle: 'Export annuaire : couleur des lignes de direction (hexadécimal)', def: 'FBE4D5', type: 'text' },
    { cle: 'annuaire_couleur_entete', libelle: 'Export annuaire : couleur de la ligne d’en-tête (hexadécimal)', def: 'F2F2F2', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };
  const hex = (k) => (String(prm(k)).replace(/[^0-9a-f]/gi, '').toUpperCase() + '000000').slice(0, 6);

  // ---------- Les extractions possibles ----------
  // Largeurs en twips (le modèle : 16 000 au total, 1 cm = 567).
  const sansStation = r => r.categorie !== 'Station-service';
  const ordre = (a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0) || (a.id - b.id);
  const EXTRACTIONS = {
    siege: {
      nom: 'Annuaire du siège et des filiales', titre: 'annuaire_titre_siege',
      lignes: () => S.all('annuaire').filter(sansStation).sort(ordre), groupe: r => r.direction || r.categorie || 'Autres',
      cols: [['N°', 455, null], ['Ville de fonction', 1630, 'ville'], ['Noms et Prénoms', 3864, 'nom'], ['N° Flotte', 1559, 'flotte'], ['N° Personnel', 1532, 'perso'], ['Email', 3378, 'email'], ['Fonction', 3582, 'fonction']]
    },
    stations: {
      nom: 'Stations-service', titre: 'annuaire_titre_stations',
      lignes: () => S.all('annuaire').filter(r => !sansStation(r)).sort(ordre), groupe: r => r.direction || 'Autres',
      cols: [['N°', 455, null], ['Ville', 1630, 'ville'], ['Station-service', 3864, 'nom'], ['N° Flotte', 1559, 'flotte'], ['Autre numéro', 1532, 'perso'], ['Email', 3378, 'email'], ['Gérant, note', 3582, 'note']]
    },
    utiles: {
      nom: 'Contacts utiles', titre: 'annuaire_titre_utiles',
      lignes: () => S.all('contacts').slice().sort(ordre), groupe: r => r.rubrique || 'Autres',
      cols: [['N°', 455, null], ['Nom', 3864, 'nom'], ['Rôle', 3300, 'role'], ['Téléphone', 2300, 'telephone'], ['Email', 3378, 'email'], ['Note', 2703, 'note']]
    },
    flotte: {
      nom: 'Flotte DC', titre: 'annuaire_titre_flotte',
      lignes: () => S.all('flotte').slice().sort(ordre), groupe: r => r.service || r.categorie || 'Autres',
      cols: [['N°', 455, null], ['Ville', 1400, 'ville'], ['Titulaire', 3300, 'titulaire'], ['N° Flotte', 1559, 'numero'], ['Fonction', 3300, 'fonction'], ['Opérateur', 1300, 'operateur'], ['Forfait', 1800, 'forfait'], ['Coût mensuel (FCFA)', 1386, r => U.num(r.montant) === null ? '' : U.fmtNum(r.montant)], ['Statut', 1500, 'statut']]
    }
  };
  P.ANNUAIRE_EXTRACTIONS = EXTRACTIONS;
  const val = (c, r) => { const k = c[2]; const v = typeof k === 'function' ? k(r) : (k ? r[k] : ''); return v === null || v === undefined ? '' : String(v).trim(); };

  // Groupes dans l’ordre de la première ligne de chacun
  function grouper(ex, choisis) {
    const map = new Map();
    for (const r of ex.lignes()) { const g = String(ex.groupe(r)).trim(); if (choisis && !choisis.has(g)) continue; if (!map.has(g)) map.set(g, []); map.get(g).push(r); }
    return [...map.entries()];
  }

  // ---------- Word ----------
  const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function docxXml(ex, groupes, titre, logo) {
    const fam = xe(prm('annuaire_police')), sz = Math.round(Number(prm('annuaire_taille')) * 2) || 20;
    const font = `<w:rFonts w:ascii="${fam}" w:eastAsia="Times New Roman" w:hAnsi="${fam}" w:cs="${fam}"/>`;
    const run = (t, gras, taille) => `<w:r><w:rPr>${font}${gras ? '<w:b/><w:bCs/>' : ''}<w:color w:val="000000"/><w:sz w:val="${taille || sz}"/><w:szCs w:val="${taille || sz}"/></w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>`;
    const par = (t, gras, jc) => `<w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc || 'center'}"/></w:pPr>${t ? run(t, gras) : ''}</w:p>`;
    const total = ex.cols.reduce((s, c) => s + c[1], 0), k = 16000 / total;
    const w = ex.cols.map(c => Math.round(c[1] * k));
    const B = (b, s) => `<w:${b} w:val="single" w:sz="${s}" w:space="0" w:color="auto"/>`;
    const cell = (wd, contenu, fill, span, bas) => `<w:tc><w:tcPr><w:tcW w:w="${wd}" w:type="dxa"/>${span ? `<w:gridSpan w:val="${span}"/>` : ''}${bas ? `<w:tcBorders>${B('bottom', 12)}</w:tcBorders>` : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${contenu}</w:tc>`;
    const tr = (cells, h, entete) => `<w:tr><w:trPr><w:cantSplit/>${entete ? '<w:tblHeader/>' : ''}<w:trHeight w:val="${h}"/><w:jc w:val="center"/></w:trPr>${cells}</w:tr>`;
    let corps = '';
    // Titre avec le logo à gauche (image flottante, comme dans le modèle)
    const img = logo ? `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="251668480" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="margin"><wp:posOffset>-135591</wp:posOffset></wp:positionV><wp:extent cx="${logo.cx}" cy="${logo.cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="1" name="Logo"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${logo.cx}" cy="${logo.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>` : '';
    corps += `<w:p><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr>${img}${run(titre, true, 28)}</w:p>`;
    const fT = hex('annuaire_couleur_titre'), fE = hex('annuaire_couleur_entete');
    groupes.forEach(([g, rows], gi) => {
      corps += `<w:tbl><w:tblPr><w:tblW w:w="16000" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${B('top', 12)}${B('left', 12)}${B('bottom', 12)}${B('right', 12)}${B('insideH', 4)}${B('insideV', 4)}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>`;
      corps += tr(cell(16000, par((gi + 1) + '. ' + g.toUpperCase(), true), fT, ex.cols.length), 540, true);
      corps += tr(ex.cols.map((c, i) => cell(w[i], par(c[0], true), fE, 0, true)).join(''), 540, true);
      rows.forEach((r, i) => { corps += tr(ex.cols.map((c, j) => cell(w[j], par(j === 0 ? String(i + 1) : val(c, r), false, j === 0 ? 'center' : 'center'))).join(''), 454, false); });
      corps += '</w:tbl>' + `<w:p><w:pPr><w:spacing w:after="0"/><w:rPr><w:sz w:val="12"/></w:rPr></w:pPr></w:p>`;
    });
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    // A4 paysage ; marges du modèle en haut et en bas, côtés réduits pour que le tableau de 16 000 tienne sur la page
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${corps}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="426" w:right="419" w:bottom="709" w:left="419" w:header="0" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  }

  async function logoB64() {
    try {
      const r = await fetch('img/logo-dc.png'); const b = new Uint8Array(await r.arrayBuffer());
      let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
      const W = (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, H = (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0;
      return { b64: btoa(s), w: W || 1000, h: H || 309 };
    } catch (e) { return null; }
  }
  async function enregistrer(nom, b64, mime) {
    if (API.host === 'windows') { const r = await API.call({ op: 'saveFile', name: nom, base64: b64, open: true }); if (r && r.path) UI.toast('Fichier enregistré et ouvert : ' + r.path, 'ok'); return; }
    const a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + b64; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    UI.toast('Export prêt : ' + nom, 'ok');
  }
  const nomFichier = t => String(t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Annuaire';

  P.annuaireWord = async function (cle, titre, choisis) {
    const ex = EXTRACTIONS[cle]; const groupes = grouper(ex, choisis);
    const Z = (G.XLSX || {}).CFB; if (!Z) throw new Error('module zip absent');
    const lg = await logoB64();
    const logo = lg ? { cy: 480000, cx: Math.round(406708 * lg.w / lg.h) } : null;
    const doc = docxXml(ex, groupes, titre, logo);
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Helvetica" w:hAnsi="Helvetica" w:cs="Helvetica"/><w:sz w:val="20"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    const drels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${lg ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ''}</Relationships>`;
    const enc = s => new TextEncoder().encode(s);
    const bin = b => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
    const zip = Z.utils.cfb_new({ root: 'R' });
    Z.utils.cfb_add(zip, '[Content_Types].xml', enc(ct));
    Z.utils.cfb_add(zip, '_rels/.rels', enc(rels));
    Z.utils.cfb_add(zip, 'word/document.xml', enc(doc));
    Z.utils.cfb_add(zip, 'word/styles.xml', enc(styles));
    Z.utils.cfb_add(zip, 'word/_rels/document.xml.rels', enc(drels));
    if (lg) Z.utils.cfb_add(zip, 'word/media/logo.png', bin(lg.b64));
    const b64 = Z.write(zip, { fileType: 'zip', type: 'base64', compression: true });
    await enregistrer(nomFichier(titre) + '.docx', b64, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    return { groupes: groupes.length, lignes: groupes.reduce((s, g) => s + g[1].length, 0), b64 };
  };

  // ---------- Excel (même mise en forme) ----------
  const charges = {};
  const script = src => charges[src] || (charges[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque introuvable : ' + src)); document.head.appendChild(s); }));
  P.annuaireExcel = async function (cle, titre, choisis) {
    const ex = EXTRACTIONS[cle]; const groupes = grouper(ex, choisis);
    if (!G.ExcelJS) await script('lib/exceljs.min.js');
    const wb = new G.ExcelJS.Workbook();
    const ws = wb.addWorksheet((ex.nom || 'Annuaire').slice(0, 31), { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.5, header: 0, footer: 0.3 } } });
    const n = ex.cols.length, fam = prm('annuaire_police'), sz = Number(prm('annuaire_taille')) || 10;
    ws.columns = ex.cols.map(c => ({ width: Math.max(5, Math.round(c[1] / 120)) }));
    const fT = 'FF' + hex('annuaire_couleur_titre'), fE = 'FF' + hex('annuaire_couleur_entete');
    const fin = { style: 'thin' }, epais = { style: 'medium' };
    const lg = await logoB64();
    if (lg) { const id = wb.addImage({ base64: lg.b64, extension: 'png' }); ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: Math.round(40 * lg.w / lg.h), height: 40 } }); }
    ws.mergeCells(1, 1, 1, n); const t = ws.getCell(1, 1); t.value = titre; t.font = { name: fam, size: 14, bold: true }; t.alignment = { horizontal: 'center', vertical: 'middle' }; ws.getRow(1).height = 36;
    let r = 3;
    groupes.forEach(([g, rows], gi) => {
      const debut = r;
      ws.mergeCells(r, 1, r, n); const c = ws.getCell(r, 1); c.value = (gi + 1) + '. ' + g.toUpperCase();
      c.font = { name: fam, size: sz, bold: true }; c.alignment = { horizontal: 'center', vertical: 'middle' }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fT } }; ws.getRow(r).height = 27; r++;
      ex.cols.forEach((col, j) => { const h = ws.getCell(r, j + 1); h.value = col[0]; h.font = { name: fam, size: sz, bold: true }; h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fE } }; });
      ws.getRow(r).height = 27; r++;
      rows.forEach((row, i) => { ex.cols.forEach((col, j) => { const x = ws.getCell(r, j + 1); x.value = j === 0 ? i + 1 : val(col, row); x.font = { name: fam, size: sz }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
        // Hauteur selon le texte le plus long (pas de texte coupé)
        const nl = Math.max(1, ...ex.cols.map((col, j) => Math.ceil(String(j === 0 ? '' : val(col, row)).length * (sz / 10) / Math.max(4, (ws.getColumn(j + 1).width || 10) - 1))));
        ws.getRow(r).height = Math.max(22, nl * sz * 1.45 + 6); r++; });
      for (let y = debut; y < r; y++) for (let j = 1; j <= n; j++) {
        const x = ws.getCell(y, j);
        x.border = { top: y === debut ? epais : fin, bottom: (y === r - 1 || y === debut + 1) ? epais : fin, left: j === 1 ? epais : fin, right: j === n ? epais : fin };
      }
      r++;
    });
    const buf = await wb.xlsx.writeBuffer(); const u = new Uint8Array(buf);
    let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
    await enregistrer(nomFichier(titre) + '.xlsx', btoa(s), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return { groupes: groupes.length };
  };

  // ---------- Fenêtre d’export : titre modifiable, directions au choix, Word ou Excel ----------
  P.annuaireExporter = async function (cle) {
    const ex = EXTRACTIONS[cle]; if (!ex) return;
    const tous = grouper(ex, null);
    if (!tous.length) { UI.toast('Rien à exporter : la liste est vide', 'warn'); return; }
    const base = prm(ex.titre);
    const html = `<p class="help">Mise en forme du modèle « Annuaire téléphonique » : A4 paysage, logo, un tableau par groupe. Le titre se change selon l’extraction.</p>
      <label class="fld"><span>Titre du document</span><input type="text" id="ann_titre" value="${esc(base)}" style="width:100%"></label>
      <div class="fld"><span>Groupes à exporter</span><div class="ann-grp">${tous.map(([g, rows], i) => `<label><input type="checkbox" data-g="${i}" checked> ${esc(g)} <small>(${rows.length})</small></label>`).join('')}</div>
      <small><a href="#" data-tout>Tout cocher</a> · <a href="#" data-rien>Tout décocher</a></small></div>`;
    let lu = null;
    const choix = await UI.modal('Exporter au modèle : ' + ex.nom, html, [{ label: 'Annuler', value: null }, { label: 'Excel', value: 'xlsx' }, { label: 'Word', value: 'docx', primary: true }], {
      wide: true,
      onOpen: ov => {
        const ti = ov.querySelector('#ann_titre'); let touche = false; ti.oninput = () => { touche = true; };
        const lire = () => { const gs = [...ov.querySelectorAll('[data-g]')].filter(c => c.checked).map(c => tous[Number(c.dataset.g)][0]); lu = { titre: ti.value.trim() || base, gs }; };
        // Une seule direction cochée : le titre la reprend (tant qu’il n’a pas été changé à la main)
        const majTitre = () => { lire(); if (touche) return; ti.value = lu.gs.length === 1 && tous.length > 1 ? base + ' · ' + lu.gs[0].toUpperCase() : base; lire(); };
        ov.querySelectorAll('[data-g]').forEach(c => c.onchange = majTitre);
        ov.querySelector('[data-tout]').onclick = e => { e.preventDefault(); ov.querySelectorAll('[data-g]').forEach(c => c.checked = true); majTitre(); };
        ov.querySelector('[data-rien]').onclick = e => { e.preventDefault(); ov.querySelectorAll('[data-g]').forEach(c => c.checked = false); majTitre(); };
        ov.addEventListener('input', lire, true); ov.addEventListener('change', lire, true); lire();
      }
    });
    if (!choix || !lu) return;
    if (!lu.gs.length) { UI.toast('Coche au moins un groupe', 'warn'); return; }
    try {
      const set = new Set(lu.gs);
      if (choix === 'docx') await P.annuaireWord(cle, lu.titre, set); else await P.annuaireExcel(cle, lu.titre, set);
    } catch (e) { UI.toast('Export impossible : ' + e.message, 'err'); }
  };

  // ---------- Boutons sur les pages Contacts et Flotte DC ----------
  const head0 = P.head;
  P.head = function (el, title, sub, buttons) {
    if (Array.isArray(buttons) && (title === 'Contacts' || title === 'Flotte DC') && !buttons.some(b => b.annuaire)) {
      const cle = title === 'Flotte DC' ? 'flotte' : (P.contTab || 'siege');
      buttons = [{ label: '📄 Exporter au modèle (Word, Excel)', title: 'Annuaire au modèle DC : titre modifiable, directions au choix', annuaire: true, run: () => P.annuaireExporter(cle) }].concat(buttons);
    }
    const a = Array.prototype.slice.call(arguments); a[3] = buttons;
    return head0.apply(this, a);
  };
})(window);
