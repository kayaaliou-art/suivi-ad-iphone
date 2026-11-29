// Version 1 : mise en page avant impression (aperçu A4 modifiable, marges, orientation, taille),
// impression sans date ni adresse, export Word et Excel avec la mise en forme.
(function (G) {
  const UI = G.UI, P = G.Pages, S = G.S, U = G.U, L = G.L, API = G.API;
  const esc = U.esc;
  const MM = 96 / 25.4;
  const imprimerNatif = window.print.bind(window);

  const add = p => { if (L && L.PARAMS && !L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
  add({ cle: 'impr_marge', libelle: 'Impressions : marges en cm (haut, bas, gauche, droite)', def: 2.5, type: 'number', groupe: 'Documents et signatures' });
  add({ cle: 'impr_apercu', libelle: 'Impressions : montrer la mise en page avant d’imprimer (1 = oui, 0 = non)', def: 1, type: 'number', groupe: 'Documents et signatures' });
  if (L && L.PARAM_GROUPE) { L.PARAM_GROUPE.impr_marge = 'Documents et signatures'; L.PARAM_GROUPE.impr_apercu = 'Documents et signatures'; }

  const margeDefaut = () => { const v = parseFloat(String(S.param('impr_marge', 2.5)).replace(',', '.')); return isFinite(v) && v >= 0 && v <= 6 ? v : 2.5; };

  // Plus de date « imprimé le » dans l'en-tête des impressions
  const brut = UI.printDoc;
  UI.printDoc = function () {
    const r = brut.apply(this, arguments);
    const z = document.getElementById('printzone'), st = document.getElementById('printpage');
    if (z) { const sm = z.querySelector('.phead small'); if (sm) sm.remove(); }
    if (st) st.dataset.auto = st.textContent;
    return r;
  };
  // Les documents (bon de commande, état des coupons…) tiennent sur une page
  P.fitA4 = function () { const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.fit = '1'; } };

  /* Mise en page. La marge de la feuille passe à zéro (le navigateur n'a plus la
     place d'écrire la date et l'adresse) et la marge choisie devient un espace
     intérieur répété sur chaque page. */
  // Marges séparées (haut, bas, gauche, droite) ; à défaut, la marge commune
  function marges(opt) { const v = k => (isFinite(opt[k]) && opt[k] !== null ? opt[k] : opt.m); return { h: v('mh'), b: v('mb'), g: v('mg'), d: v('md') }; }
  function mettreEnPage(z, st, opt) {
    if (!z.dataset.oinit) {
      const auto = st.dataset.auto && st.textContent === st.dataset.auto;
      let o = /landscape/.test(st.textContent) ? 'landscape' : 'portrait';
      if (auto && z.classList.contains('memo-print')) o = 'portrait';
      z.dataset.oinit = o;
    }
    const o = opt.o === 'auto' ? z.dataset.oinit : opt.o;
    const pw = o === 'portrait' ? 210 : 297, ph = o === 'portrait' ? 297 : 210;
    const M4 = marges(opt);
    const W = Math.round((pw - 10 * (M4.g + M4.d)) * MM), H = Math.round((ph - 10 * (M4.h + M4.b)) * MM);
    st.textContent = `@page { size: A4 ${o}; margin: 0; } @media print { html { zoom: 1 !important; } #printzone { padding: ${M4.h}cm ${M4.d}cm ${M4.b}cm ${M4.g}cm !important; -webkit-box-decoration-break: clone; box-decoration-break: clone; } } #printzone { width: ${W}px !important; box-sizing: content-box !important; } #printzone .pbody { zoom: 1; } #printzone table, #printzone .pbody > * { margin-left: auto !important; margin-right: auto !important; }`;
    z.style.setProperty('width', W + 'px', 'important');
    const body = z.querySelector('.pbody');
    let zoom = 1;
    if (body) {
      const doc = z.classList.contains('memo-print');
      if (opt.t === 'auto') {
        let nat;
        if (doc) nat = Math.max(body.scrollWidth, ...[...body.querySelectorAll('table')].map(t => t.scrollWidth));
        else { z.style.setProperty('width', 'max-content', 'important'); nat = Math.max(W, ...[...body.querySelectorAll('table')].map(t => t.scrollWidth)); z.style.setProperty('width', W + 'px', 'important'); }
        zoom = Math.min(1, W / Math.max(1, nat));
      } else zoom = opt.t / 100;
      if (opt.p1) {
        const head = z.querySelector('.phead');
        const dispo = H - (head && getComputedStyle(head).display !== 'none' ? head.getBoundingClientRect().height / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1) + 10 : 0) - 8;
        const hz = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; // zoom de l’écran, absent à l’impression
        for (let k = 0; k < 4; k++) { body.style.zoom = zoom; const h = body.getBoundingClientRect().height / hz; if (h <= dispo) break; zoom = zoom * dispo / h * 0.995; }
        body.style.zoom = '';
      }
      zoom = Math.max(0.3, Math.min(1.5, zoom));
      if (Math.abs(zoom - 1) > 0.001) st.textContent += ` #printzone .pbody { zoom: ${zoom.toFixed(3)}; }`;
    }
    return { o, W, H, zoom, pw, ph };
  }
  const optDefaut = z => ({ o: 'auto', m: margeDefaut(), t: 'auto', p1: (z.classList.contains('memo-print') || !!z.dataset.fit) && !z.dataset.multi });

  let ouvert = false;
  window.print = function () {
    const z = document.getElementById('printzone'), st = document.getElementById('printpage');
    if (!z || !st) return imprimerNatif();
    if (String(S.param('impr_apercu', 1)) === '0') { mettreEnPage(z, st, optDefaut(z)); return imprimerNatif(); }
    if (!ouvert) apercu(z, st);
  };

  function titreDoc(z) {
    const b = z.querySelector('.phead b');
    const t = (b && b.textContent.trim()) || (z.querySelector('h1, h2, h3') || {}).textContent || 'Document';
    return String(t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Document';
  }

  function apercu(z, st) {
    ouvert = true;
    const opt = optDefaut(z);
    const ov = document.createElement('div');
    ov.className = 'pv-ov';
    ov.innerHTML = `<div class="pv-side">
      <div class="pv-h"><h3>Mise en page</h3><button type="button" class="btn pv-fermer" data-xtop title="Fermer la mise en page sans imprimer (Échap)">✕ Fermer</button></div>
      <label>Orientation<select data-o><option value="auto">Automatique</option><option value="portrait">Portrait</option><option value="landscape">Paysage</option></select></label>
      <label>Marges (cm)<input type="number" step="0.5" min="0" max="6" data-m value="${opt.m}"></label>
      <div class="pv-m4"><label>Haut<input type="number" step="0.1" min="0" max="6" data-m4="mh" value="${opt.m}"></label><label>Bas<input type="number" step="0.1" min="0" max="6" data-m4="mb" value="${opt.m}"></label><label>Gauche<input type="number" step="0.1" min="0" max="6" data-m4="mg" value="${opt.m}"></label><label>Droite<input type="number" step="0.1" min="0" max="6" data-m4="md" value="${opt.m}"></label></div>
      <label>Taille du contenu<select data-t><option value="auto">Ajuster à la largeur</option>${[120, 110, 100, 90, 80, 70, 60, 50].map(v => `<option value="${v}">${v} %</option>`).join('')}</select></label>
      <div class="pv-zoom"><span>Zoom de l’aperçu</span><div><button class="btn" data-zm="-" title="Réduire (Ctrl + molette)">−</button><b data-zv>Ajusté</b><button class="btn" data-zm="+" title="Agrandir (Ctrl + molette)">+</button><button class="btn" data-zm="0" title="Ajuster à la fenêtre">Ajuster</button></div></div>
      <label class="pv-ck"><input type="checkbox" data-p1 ${opt.p1 ? 'checked' : ''}> Tenir sur une seule page</label>
      <label class="pv-ck"><input type="checkbox" data-ed checked> Corriger le texte dans l’aperçu</label>
      <p class="pv-aide">Clique dans la page pour changer un mot ou un chiffre. La correction vaut pour cette impression et pour l’export, les données du logiciel ne changent pas.</p>
      <p class="pv-pages"></p>
      <button class="btn primary" data-print>${UI.lu ? UI.lu('printer') : ''}Imprimer</button>
      <button class="btn" data-word>Exporter en Word</button>
      <button class="btn" data-xls>Exporter en Excel</button>
      <div class="pv-mod"></div>
      <button class="btn ghost" data-x>Fermer sans imprimer</button>
    </div>
    <div class="pv-main"><button type="button" class="pv-xmain" data-xtop title="Fermer la mise en page (Échap)">✕</button><div class="pv-wrap"><div class="pv-sheet"></div></div></div>`;
    document.body.appendChild(ov);
    const sheet = ov.querySelector('.pv-sheet'), wrap = ov.querySelector('.pv-wrap'), main = ov.querySelector('.pv-main');
    sheet.appendChild(z);
    z.contentEditable = 'true'; z.spellcheck = true;
    let mp = null, vz = null;
    const PAS = [25, 33, 50, 67, 75, 85, 100, 115, 130, 150, 175, 200, 250, 300];
    const zoomer = d => {
      const cur = vz || Math.round(Math.min(1, (main.clientWidth - 40) / ((mp ? mp.pw : 210) * MM)) * 100);
      if (d === 0) vz = null;
      else vz = d > 0 ? (PAS.find(v => v > cur) || 300) : ([...PAS].reverse().find(v => v < cur) || 25);
      refaire();
    };
    const refaire = () => {
      opt.o = ov.querySelector('[data-o]').value;
      const m = parseFloat(String(ov.querySelector('[data-m]').value).replace(',', '.'));
      opt.m = isFinite(m) ? Math.max(0, Math.min(6, m)) : 2.5;
      ov.querySelectorAll('[data-m4]').forEach(i => { const x = parseFloat(String(i.value).replace(',', '.')); opt[i.dataset.m4] = isFinite(x) ? Math.max(0, Math.min(6, x)) : opt.m; });
      const t = ov.querySelector('[data-t]').value; opt.t = t === 'auto' ? 'auto' : Number(t);
      opt.p1 = ov.querySelector('[data-p1]').checked;
      const M4 = marges(opt);
      z.style.padding = `${M4.h}cm ${M4.d}cm ${M4.b}cm ${M4.g}cm`;
      mp = mettreEnPage(z, st, opt);
      const pwPx = mp.pw * MM, phPx = mp.ph * MM;
      sheet.style.width = pwPx + 'px';
      sheet.style.minHeight = phPx + 'px';
      sheet.style.setProperty('--ph', phPx + 'px');
      const body = z.querySelector('.pbody');
      const hContenu = z.getBoundingClientRect().height - (M4.h + M4.b) * 10 * MM;
      const n = Math.max(1, Math.ceil((hContenu - 2) / mp.H));
      sheet.style.height = Math.max(phPx, n * phPx) + 'px';
      // Zoom de l’aperçu (10/11) : seulement à l’écran, l’impression ne change pas
      const ech = vz ? vz / 100 : Math.min(1, (main.clientWidth - 40) / pwPx);
      const zv = ov.querySelector('[data-zv]'); if (zv) zv.textContent = vz ? vz + ' %' : 'Ajusté (' + Math.round(ech * 100) + ' %)';
      sheet.style.transform = Math.abs(ech - 1) > 0.001 ? `scale(${ech})` : ''; sheet.style.transformOrigin = 'top left';
      wrap.style.width = pwPx * ech + 'px'; wrap.style.height = Math.max(phPx, n * phPx) * ech + 'px';
      ov.querySelector('.pv-pages').textContent = `A4 ${mp.o === 'portrait' ? 'portrait' : 'paysage'} · ${n} page${n > 1 ? 's' : ''} environ · contenu à ${Math.round(mp.zoom * 100)} %`;
      if (body) body.dataset.zoom = mp.zoom;
    };
    const fermer = garder => {
      ouvert = false;
      document.removeEventListener('keydown', clavier, true);
      z.contentEditable = 'false'; z.style.padding = '';
      document.body.appendChild(z);
      ov.remove();
      if (!garder) { z.remove(); document.body.classList.remove('printing'); }
    };
    const clavier = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(false); } };
    document.addEventListener('keydown', clavier, true);
    ov.querySelectorAll('[data-o], [data-m], [data-t], [data-p1]').forEach(x => x.addEventListener('change', refaire));
    ov.querySelector('[data-m]').addEventListener('input', () => { clearTimeout(ov._t); ov._t = setTimeout(() => { const v = ov.querySelector('[data-m]').value; ov.querySelectorAll('[data-m4]').forEach(i => { i.value = v; }); refaire(); }, 300); });
    ov.querySelector('[data-m]').addEventListener('change', () => { const v = ov.querySelector('[data-m]').value; ov.querySelectorAll('[data-m4]').forEach(i => { i.value = v; }); refaire(); });
    ov.querySelectorAll('[data-m4]').forEach(i => { i.addEventListener('change', refaire); i.addEventListener('input', () => { clearTimeout(ov._t); ov._t = setTimeout(refaire, 300); }); });
    ov.querySelector('[data-ed]').addEventListener('change', e => { z.contentEditable = e.target.checked ? 'true' : 'false'; });
    ov.querySelector('[data-x]').onclick = () => fermer(false);
    ov.querySelectorAll('[data-xtop]').forEach(b => { b.onclick = () => fermer(false); });
    ov.querySelectorAll('[data-zm]').forEach(b => b.onclick = () => zoomer(b.dataset.zm === '+' ? 1 : b.dataset.zm === '-' ? -1 : 0));
    main.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoomer(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    ov.querySelector('[data-print]').onclick = () => {
      fermer(true);
      mettreEnPage(z, st, opt);
      document.body.classList.add('printing');
      setTimeout(() => imprimerNatif(), 30);
    };
    // Modèle Word ou Excel chargé dans Paramètres pour ce document
    const md = ov.querySelector('.pv-mod');
    if (z._doc && P.modele) {
      const fmts = [['docx', 'Word'], ['xlsx', 'Excel']].filter(([f]) => P.modele(z._doc.id, f) || (f === 'docx' && z._doc.id === 'epi'));
      md.innerHTML = fmts.length ? `<p class="pv-aide"><b>Ton modèle</b> (Paramètres > Modèles d’impression) :</p>${fmts.map(([f, l]) => `<button class="btn primary ghostish" data-mod="${f}">Remplir mon modèle ${l}</button>`).join('')}` : '';
      md.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => P.remplirModele(z._doc, b.dataset.mod, titreDoc(z)));
    }
    ov.querySelector('[data-word]').onclick = async () => { try { await exporterWord(z, mp, opt); } catch (e) { UI.toast('Export Word impossible : ' + e.message, 'err'); } };
    ov.querySelector('[data-xls]').onclick = async () => { try { await exporterExcel(z, mp, opt); } catch (e) { UI.toast('Export Excel impossible : ' + e.message, 'err'); } };
    window.addEventListener('resize', refaire);
    requestAnimationFrame(refaire);
    const imgs = [...z.querySelectorAll('img')].filter(i => !i.complete);
    imgs.forEach(i => i.addEventListener('load', refaire, { once: true }));
  }

  // ---------- Enregistrement ----------
  const b64DeTexte = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  async function enregistrer(nom, b64, mime) {
    if (API.host === 'windows') {
      const r = await API.call({ op: 'saveFile', name: nom, base64: b64, open: true });
      if (r && r.path) UI.toast('Fichier enregistré et ouvert : ' + r.path, 'ok');
      return;
    }
    const a = document.createElement('a');
    a.href = 'data:' + mime + ';base64,' + b64; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    UI.toast('Export prêt : ' + nom, 'ok');
  }
  async function imageEnBase64(src) {
    if (/^data:/.test(src)) { const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(src); if (!m) return null; return { type: m[1] || 'image/png', b64: m[2] ? m[3] : btoa(decodeURIComponent(m[3])) }; }
    const r = await fetch(src); const bl = await r.blob();
    const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(bl); });
    return { type: bl.type || 'image/png', b64 };
  }

  // ---------- Word : un vrai fichier .docx avec la mise en forme ----------
  const BORDS = ['top', 'right', 'bottom', 'left'];
  const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const TW = 15; // 1 px = 15 twips
  const estBloc = d => /^(block|flex|grid|list-item|table|flow-root)$/.test(d);
  function construireDocx(z, mp, opt, images) {
    const f = mp.zoom || 1;
    const out = [];
    let runs = [], pAlign = 'left', pAvant = 0;
    const rPr = el => {
      const cs = getComputedStyle(el);
      const sz = Math.max(10, Math.round(parseFloat(cs.fontSize) * 0.75 * 2 * f));
      const col = rgb(cs.color);
      const fam = (cs.fontFamily.split(',')[0] || 'Calibri').replace(/["']/g, '');
      return `<w:rPr><w:rFonts w:ascii="${xe(fam)}" w:hAnsi="${xe(fam)}" w:cs="${xe(fam)}"/>${Number(cs.fontWeight) >= 600 || cs.fontWeight === 'bold' ? '<w:b/>' : ''}${cs.fontStyle === 'italic' ? '<w:i/>' : ''}${cs.textTransform === 'uppercase' ? '<w:caps/>' : ''}${col && col !== '000000' ? `<w:color w:val="${col}"/>` : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${/underline/.test(cs.textDecorationLine) ? '<w:u w:val="single"/>' : ''}</w:rPr>`;
    };
    const jc = a => /right|end/.test(a) ? 'right' : a === 'center' ? 'center' : a === 'justify' ? 'both' : 'left';
    const flush = (cible) => {
      while (runs.length && runs[runs.length - 1].t === 'txt' && !runs[runs.length - 1].v.trim()) runs.pop();
      if (!runs.length) return;
      if (runs[0].t === 'txt') runs[0].v = runs[0].v.replace(/^\s+/, '');
      const last = runs[runs.length - 1]; if (last.t === 'txt') last.v = last.v.replace(/\s+$/, '');
      const body = runs.map(r => r.t === 'br' ? '<w:r><w:br/></w:r>' : r.t === 'img' ? r.xml : `<w:r>${r.pr}<w:t xml:space="preserve">${xe(r.v)}</w:t></w:r>`).join('');
      cible.push(`<w:p><w:pPr><w:spacing w:before="${Math.min(240, Math.round(pAvant * TW))}" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc(pAlign)}"/></w:pPr>${body}</w:p>`);
      runs = []; pAvant = 0;
    };
    const imageXml = (img) => {
      const k = images.get(img); if (!k) return '';
      const r = img.getBoundingClientRect();
      const cx = Math.round(r.width * f * 9525), cy = Math.round(r.height * f * 9525);
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${k.n}" name="Image ${k.n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${k.n}" name="image${k.n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${k.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    };
    const bord = (cs, b) => { const w = parseFloat(cs.getPropertyValue('border-' + b + '-width')); const s = cs.getPropertyValue('border-' + b + '-style'); if (!(w > 0) || s === 'none') return `<w:${b} w:val="nil"/>`; return `<w:${b} w:val="${s === 'dashed' ? 'dashed' : s === 'dotted' ? 'dotted' : s === 'double' ? 'double' : 'single'}" w:sz="${Math.max(2, Math.round(w * 6))}" w:space="0" w:color="${rgb(cs.getPropertyValue('border-' + b + '-color')) || '999999'}"/>`; };
    function blocs(el, cible) {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) {
          const ws = getComputedStyle(n.parentElement).whiteSpace;
          let v = /pre/.test(ws) ? n.textContent : n.textContent.replace(/\s+/g, ' ');
          if (!v) continue;
          if (/pre/.test(ws) && v.includes('\n')) { v.split('\n').forEach((part, i) => { if (i) runs.push({ t: 'br' }); if (part) runs.push({ t: 'txt', v: part, pr: rPr(n.parentElement) }); }); }
          else runs.push({ t: 'txt', v, pr: rPr(n.parentElement) });
          continue;
        }
        if (n.nodeType !== 1) continue;
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (n.tagName === 'BR') { runs.push({ t: 'br' }); continue; }
        if (n.tagName === 'IMG') { runs.push({ t: 'img', xml: imageXml(n) }); continue; }
        if (n.tagName === 'TABLE') { flush(cible); cible.push(tableau(n)); continue; }
        if (!estBloc(cs.display)) { blocs(n, cible); continue; }
        flush(cible);
        const avant = parseFloat(cs.marginTop) + parseFloat(cs.paddingTop);
        if (/flex|grid/.test(cs.display) && !/column/.test(cs.flexDirection) && n.children.length > 1 && !n.querySelector('table')) { cible.push(ligneDeBlocs(n)); continue; }
        const ancAlign = pAlign; pAlign = cs.textAlign; pAvant = Math.max(pAvant, avant);
        if (cs.display === 'list-item') runs.push({ t: 'txt', v: '• ', pr: rPr(n) });
        blocs(n, cible); flush(cible);
        pAlign = ancAlign;
        const bas = parseFloat(cs.marginBottom); if (bas > 6) pAvant = Math.max(pAvant, bas);
      }
    }
    function contenuCellule(td) {
      if (td.tagName === 'IMG') return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${imageXml(td)}</w:p>`;
      const cible = []; const a = pAlign, av = pAvant; pAlign = getComputedStyle(td).textAlign; pAvant = 0;
      blocs(td, cible); flush(cible); pAlign = a; pAvant = av;
      return cible.length ? cible.join('') : '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>';
    }
    function tcPr(td, w, span, vm) {
      const cs = getComputedStyle(td);
      let bg = rgb(cs.backgroundColor); if (!bg && td.parentElement && td.parentElement.tagName === 'TR') bg = rgb(getComputedStyle(td.parentElement).backgroundColor);
      const va = cs.verticalAlign === 'middle' ? 'center' : cs.verticalAlign === 'bottom' ? 'bottom' : 'top';
      return `<w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${vm ? `<w:vMerge${vm === 'restart' ? ' w:val="restart"' : ''}/>` : ''}<w:tcBorders>${BORDS.map(b => bord(cs, b)).join('')}</w:tcBorders>${bg && bg !== 'FFFFFF' ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ''}<w:vAlign w:val="${va}"/></w:tcPr>`;
    }
    function tableau(tb) {
      const rows = [...tb.rows];
      const grille = []; // grille[r][c] = { td, debut, span, rs, r0 }
      rows.forEach((tr, i) => {
        grille[i] = grille[i] || [];
        let c = 0;
        [...tr.cells].forEach(td => {
          while (grille[i][c]) c++;
          const span = Number(td.colSpan) || 1, rs = Number(td.rowSpan) || 1;
          for (let a = 0; a < rs && i + a < rows.length; a++) { grille[i + a] = grille[i + a] || []; for (let b = 0; b < span; b++) grille[i + a][c + b] = { td, debut: b === 0, span, r0: i, a }; }
          c += span;
        });
      });
      const nc = Math.max(1, ...grille.map(r => r.length));
      const larg = Array(nc).fill(0);
      grille.forEach(r => r.forEach((x, c) => { if (x && x.debut && x.span === 1 && x.a === 0) larg[c] = Math.max(larg[c], x.td.getBoundingClientRect().width); }));
      const total = tb.getBoundingClientRect().width;
      const reste = larg.filter(v => !v).length; const libre = Math.max(0, total - larg.reduce((s, v) => s + v, 0));
      for (let c = 0; c < nc; c++) if (!larg[c]) larg[c] = reste ? libre / reste || 40 : 40;
      const maxTw = Math.round(mp.W * TW);
      let tw = larg.map(v => Math.max(150, Math.round(v * f * TW)));
      const somme = tw.reduce((s, v) => s + v, 0);
      // Un tableau presque pleine largeur prend toute la largeur de la page : moins de retours à la ligne
      if (somme > maxTw || somme > 0.7 * maxTw) tw = tw.map(v => Math.floor(v * maxTw / somme));
      const tot = tw.reduce((s, v) => s + v, 0);
      let x = `<w:tbl><w:tblPr><w:tblW w:w="${tot}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tw.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>`;
      grille.forEach((r, i) => {
        const tr = rows[i];
        const entete = tr && tr.parentElement && tr.parentElement.tagName === 'THEAD';
        x += `<w:tr><w:trPr><w:cantSplit/>${entete ? '<w:tblHeader/>' : ''}</w:trPr>`;
        for (let c = 0; c < nc;) {
          const k = r[c];
          if (!k) { x += `<w:tc><w:tcPr><w:tcW w:w="${tw[c]}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`; c++; continue; }
          const w = tw.slice(c, c + k.span).reduce((s, v) => s + v, 0);
          const rs = Number(k.td.rowSpan) || 1;
          if (k.a > 0) x += `<w:tc>${tcPr(k.td, w, k.span, 'continue')}<w:p/></w:tc>`;
          else x += `<w:tc>${tcPr(k.td, w, k.span, rs > 1 ? 'restart' : '')}${contenuCellule(k.td)}</w:tc>`;
          c += k.span;
        }
        x += '</w:tr>';
      });
      return x + '</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:rPr><w:sz w:val="8"/></w:rPr></w:pPr></w:p>';
    }
    function ligneDeBlocs(n) {
      const enfants = [...n.children].filter(k => getComputedStyle(k).display !== 'none');
      const total = n.getBoundingClientRect().width || 1;
      const maxTw = Math.round(Math.min(mp.W, total * f) * TW);
      let tw = enfants.map(k => Math.max(300, Math.round(k.getBoundingClientRect().width / total * maxTw)));
      const pleine = Math.round(mp.W * TW), sTw = tw.reduce((a, v) => a + v, 0);
      if (sTw < pleine && total * f > 0.7 * mp.W) { tw[tw.length - 1] += pleine - sTw; }
      let x = `<w:tbl><w:tblPr><w:tblW w:w="${tw.reduce((s, v) => s + v, 0)}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tw.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid><w:tr>`;
      enfants.forEach((k, i) => { x += `<w:tc>${tcPr(k, tw[i], 1, '')}${contenuCellule(k)}</w:tc>`; });
      return x + '</w:tr></w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:rPr><w:sz w:val="8"/></w:rPr></w:pPr></w:p>';
    }
    blocs(z, out); flush(out);
    return out.join('');
  }

  async function exporterWord(z, mp, opt) {
    const C = (G.XLSX || {}).CFB; if (!C) throw new Error('module zip absent');
    const body = z.querySelector('.pbody');
    const zoomAvant = body ? body.style.zoom : ''; if (body) body.style.zoom = '1';
    const ed = z.contentEditable; z.contentEditable = 'false';
    const padAvant = z.style.padding; z.style.padding = '0';
    // Mesure à la largeur réelle du contenu imprimé (avant réduction), puis tout est réduit du même facteur
    const largAvant = z.style.getPropertyValue('width'); z.style.setProperty('width', Math.round(mp.W / (mp.zoom || 1)) + 'px', 'important');
    // Images (logo…)
    const images = new Map(), medias = [];
    let n = 0;
    for (const img of z.querySelectorAll('img')) {
      if (getComputedStyle(img).display === 'none') continue;
      try { const r = await imageEnBase64(img.currentSrc || img.src); if (!r) continue; n++; const ext = /jpe?g/.test(r.type) ? 'jpeg' : 'png'; images.set(img, { n, rid: 'rIdImg' + n }); medias.push({ nom: `media/image${n}.${ext}`, rid: 'rIdImg' + n, b64: r.b64 }); } catch (e) { /* image ignorée */ }
    }
    let corps;
    try { corps = construireDocx(z, mp, opt, images); }
    finally { if (body) body.style.zoom = zoomAvant; z.contentEditable = ed; z.style.padding = padAvant; z.style.setProperty('width', largAvant, 'important'); }
    const paysage = mp.o === 'landscape', M4w = marges(opt), tw = c => Math.round(c * 567);
    const W = paysage ? 16838 : 11906, H = paysage ? 11906 : 16838;
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${corps}<w:sectPr><w:pgSz w:w="${W}" w:h="${H}"${paysage ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(M4w.h)}" w:right="${tw(M4w.d)}" w:bottom="${tw(M4w.b)}" w:left="${tw(M4w.g)}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:sz w:val="18"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    const drels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${medias.map(m => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.nom}"/>`).join('')}</Relationships>`;
    const enc = s => new TextEncoder().encode(s);
    const b64bin = b => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
    const zip = C.utils.cfb_new({ root: 'R' });
    C.utils.cfb_add(zip, '[Content_Types].xml', enc(ct));
    C.utils.cfb_add(zip, '_rels/.rels', enc(rels));
    C.utils.cfb_add(zip, 'word/document.xml', enc(doc));
    C.utils.cfb_add(zip, 'word/styles.xml', enc(styles));
    C.utils.cfb_add(zip, 'word/_rels/document.xml.rels', enc(drels));
    medias.forEach(m => C.utils.cfb_add(zip, 'word/' + m.nom, b64bin(m.b64)));
    const b64 = C.write(zip, { fileType: 'zip', type: 'base64', compression: true });
    await enregistrer(titreDoc(z) + '.docx', b64, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  // ---------- Excel avec la mise en forme ----------
  let XS = null;
  async function libStyle() {
    if (XS) return XS;
    const t = await (await fetch('lib/xlsx-style.js')).text();
    XS = new Function(t + '\nreturn XLSX;')();
    return XS;
  }
  const rgb = c => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c || ''); if (!m || (m[4] !== undefined && Number(m[4]) < 0.1)) return null; return [m[1], m[2], m[3]].map(x => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  function nombre(t) {
    const s = String(t).replace(/[\u00a0\u202f\s]/g, '').replace(/FCFA$/i, '');
    if (!/^-?\d{1,15}([.,]\d+)?$/.test(s) || /^0\d/.test(s)) return null;
    return Number(s.replace(',', '.'));
  }
  function styleCellule(el) {
    const cs = getComputedStyle(el);
    const s = { font: { name: (cs.fontFamily.split(',')[0] || 'Calibri').replace(/["']/g, ''), sz: Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2 || 10, bold: Number(cs.fontWeight) >= 600 || cs.fontWeight === 'bold', italic: cs.fontStyle === 'italic' }, alignment: { vertical: 'center', wrapText: true } };
    const col = rgb(cs.color); if (col && col !== '000000') s.font.color = { rgb: col };
    let bg = rgb(cs.backgroundColor), p = el.parentElement;
    if (!bg && p && p.tagName === 'TR') bg = rgb(getComputedStyle(p).backgroundColor);
    if (bg && bg !== 'FFFFFF') s.fill = { patternType: 'solid', fgColor: { rgb: bg } };
    const ta = cs.textAlign; s.alignment.horizontal = /right|end/.test(ta) ? 'right' : ta === 'center' ? 'center' : 'left';
    const border = {};
    BORDS.forEach(b => { const w = parseFloat(cs.getPropertyValue('border-' + b + '-width')); if (w > 0 && cs.getPropertyValue('border-' + b + '-style') !== 'none') border[b] = { style: w >= 2 ? 'medium' : 'thin', color: { rgb: rgb(cs.getPropertyValue('border-' + b + '-color')) || '999999' } }; });
    if (Object.keys(border).length) s.border = border;
    return s;
  }
  async function exporterExcel(z, mp, opt) {
    const X = await libStyle();
    const body = z.querySelector('.pbody');
    const zoomAvant = body ? body.style.zoom : ''; if (body) body.style.zoom = '1';
    const ws = {}, merges = [], larg = [], hauts = [];
    let r = 0, maxC = 1;
    const occupe = new Set();
    const poser = (rr, cc, v, s) => { const ref = X.utils.encode_cell({ r: rr, c: cc }); const n = typeof v === 'number' ? v : nombre(v); ws[ref] = n !== null && v !== '' ? { t: 'n', v: n, z: Number.isInteger(n) ? '#,##0' : '#,##0.00', s } : { t: 's', v: String(v), s }; };
    const texteLigne = (el, gras, taille) => {
      const t = el.innerText.replace(/\s+\n/g, '\n').trim(); if (!t) return;
      const cs = getComputedStyle(el);
      poser(r, 0, t, { font: { bold: gras || Number(cs.fontWeight) >= 600, sz: taille || Math.round(parseFloat(cs.fontSize) * 0.75) || 10, color: rgb(cs.color) && rgb(cs.color) !== '000000' ? { rgb: rgb(cs.color) } : undefined }, alignment: { vertical: 'center', wrapText: true, horizontal: cs.textAlign === 'center' ? 'center' : 'left' } });
      merges.push({ s: { r, c: 0 }, e: { r, c: Math.max(0, maxC - 1) } }); merges[merges.length - 1].plein = true;
      if (t.length > 90) hauts[r] = { hpt: Math.min(120, 15 * Math.ceil(t.length / 110)) };
      r++;
    };
    const tableau = tb => {
      const lignes = [...tb.rows];
      const debut = r;
      lignes.forEach((tr, i) => {
        let c = 0;
        [...tr.cells].forEach(td => {
          while (occupe.has((debut + i) + ':' + c)) c++;
          const cs = Number(td.colSpan) || 1, rs = Number(td.rowSpan) || 1;
          const st = styleCellule(td);
          for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) { occupe.add((debut + i + a) + ':' + (c + b)); if (a || b) poser(debut + i + a, c + b, '', st); }
          const t = td.innerText.replace(/\s+\n/g, '\n').trim();
          poser(debut + i, c, t, st);
          if (cs > 1 || rs > 1) merges.push({ s: { r: debut + i, c }, e: { r: debut + i + rs - 1, c: c + cs - 1 } });
          if (cs === 1) larg[c] = Math.max(larg[c] || 0, Math.min(60, td.getBoundingClientRect().width / 6.5));
          c += cs;
        });
        maxC = Math.max(maxC, c);
      });
      r = debut + lignes.length + 1;
    };
    const parcourir = el => {
      for (const ch of el.children) {
        const cs = getComputedStyle(ch);
        if (cs.display === 'none') continue;
        if (ch.tagName === 'TABLE') tableau(ch);
        else if (ch.querySelector('table')) parcourir(ch);
        else if (/flex|grid/.test(cs.display) && !/column/.test(cs.flexDirection) && ch.children.length > 1) {
          // Cartes ou blocs côte à côte : une cellule par bloc, sur la même ligne
          let c = 0, h = 1;
          [...ch.children].forEach(k => { if (getComputedStyle(k).display === 'none') return; const t = k.innerText.replace(/\s+\n/g, '\n').trim(); if (!t) return; const st = styleCellule(k); poser(r, c, t, st); h = Math.max(h, t.split('\n').length); c++; });
          if (c) { hauts[r] = { hpt: Math.min(90, 15 * h) }; maxC = Math.max(maxC, c); r++; }
        }
        else if (/^H[1-6]$/.test(ch.tagName)) texteLigne(ch, true, ch.tagName === 'H1' ? 14 : 12);
        else if (ch.tagName === 'IMG') continue;
        else texteLigne(ch);
      }
    };
    const head = z.querySelector('.phead');
    if (head && getComputedStyle(head).display !== 'none') { const b = head.querySelector('b'); if (b) { poser(r, 0, b.textContent.trim(), { font: { bold: true, sz: 14 } }); merges.push({ s: { r, c: 0 }, e: { r, c: 0 }, plein: true }); r += 2; } }
    if (body) parcourir(body);
    if (body) body.style.zoom = zoomAvant;
    merges.forEach(m => { if (m.plein) m.e.c = Math.max(m.s.c, maxC - 1); delete m.plein; });
    ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, r), c: Math.max(0, maxC - 1) } });
    ws['!merges'] = merges.filter(m => m.e.c > m.s.c || m.e.r > m.s.r);
    ws['!cols'] = Array.from({ length: maxC }, (_, i) => ({ wch: Math.max(6, Math.round(larg[i] || 12)) }));
    ws['!rows'] = hauts;
    const M4x = marges(opt), in_ = c => c / 2.54;
    ws['!margins'] = { left: in_(M4x.g), right: in_(M4x.d), top: in_(M4x.h), bottom: in_(M4x.b), header: 0, footer: 0 };
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws, titreDoc(z).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Document');
    const b64 = X.write(wb, { bookType: 'xlsx', type: 'base64' });
    await enregistrer(titreDoc(z) + '.xlsx', b64, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  P.apercuImpression = apercu;
})(window);

// Version 1 : Projets et bons de commande reliés. « Facturé » choisi dans un projet le sort des
// urgences et vaut aussi dans Bons de commande ; « Situation » d’un BC sur « Tout est OK »
// met le projet en vert très clair partout ; bouton « Vérifier les BC ».
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const norm = v => U.norm ? U.norm(v) : String(v || '').trim().toLowerCase();

  // Projets : colonnes « Facturé » (liste) et « Situation BC »
  const pj = CFG.projets;
  CFG.projets = C => {
    const c = pj(C);
    const i = c.columns.findIndex(x => x.key === 'aFacturer');
    c.columns.splice(i + 1, 0,
      { key: 'facture', label: 'Facturé', list: 'facturation_projet', width: 130, tone: (o, v) => L.estFacture(v) ? 'green' : '' },
      { key: 'situationBc', label: 'Situation BC', calc: true, get: o => (o.bc && o.bc.situation_bc) || '', tone: (o, v) => L.estOk(v) ? 'green' : (v ? 'orange' : '') });
    const rc = c.rowClass;
    c.rowClass = o => ((rc ? rc(o) : '') + (o.bcOk && o.situation !== 'BLOQUÉ' ? ' row-ok' : '')).trim();
    const sk = c.statusKey;
    c.statusKey = o => (o.bcOk && o.situation !== 'BLOQUÉ' ? 'OK' : sk(o));
    return c;
  };
  // Bons de commande : « Situation » (liste) en tête, « Facturé » relié au projet
  const bc0 = CFG.bc;
  CFG.bc = C => {
    const c = bc0(C);
    const calc = c.columns.find(x => x.key === 'situation');
    if (calc) calc.label = 'Situation calculée';
    const i = c.columns.findIndex(x => x.key === 'date_devis');
    c.columns.splice(i + 1, 0,
      { key: 'situation_bc', label: 'Situation', list: 'situations_bc', width: 130, tone: (o, v) => L.estOk(v) ? 'green' : (v ? 'orange' : '') },
      { key: 'facture', label: 'Facturé', list: 'facturation_projet', width: 120, tone: (o, v) => L.estFacture(v) ? 'green' : '' });
    const rc = c.rowClass;
    c.rowClass = o => ((rc ? rc(o) : '') + (o.ok ? ' row-ok' : '')).trim();
    return c;
  };

  // Lien entre les deux tables : « Facturé » écrit d’un côté est recopié de l’autre
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const r = await up0.apply(this, arguments);
    try {
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'facture') && (t === 'projets' || t === 'bons_commande')) {
        const src = S.get(t, id) || {};
        const nom = t === 'projets' ? src.nom : src.projet;
        if (!U.isBlank(nom)) {
          const autre = t === 'projets' ? 'bons_commande' : 'projets', cle = t === 'projets' ? 'projet' : 'nom';
          for (const x of S.all(autre).filter(x => norm(x[cle]) === norm(nom) && (x.facture || '') !== (patch.facture || ''))) await up0.call(S, autre, x.id, { facture: patch.facture });
        }
      }
    } catch (e) { /* le lien n’empêche jamais l’enregistrement */ }
    return r;
  };

  // Vérification des bons de commande
  P.verifierBC = async function () {
    const C = App.C;
    const pb = [];
    const ajoute = (projet, probleme, aller, ton) => pb.push({ projet, probleme, aller, ton: ton || 'orange' });
    const projets = C.projets.filter(o => !U.isBlank(o.row.nom));
    const bcs = C.bc.filter(o => !U.isBlank(o.row.projet));
    const VOLETS = [['eies', 'EIES'], ['pb', 'Permis de bâtir'], ['eval', 'Évaluation de site'], ['ai', 'Autorisation d’implantation']];
    for (const o of projets) {
      if (!o.bc) ajoute(o.row.nom, 'Aucune ligne dans Devis et bons de commande', ['bc', null], 'red');
      if (o.bcManquants) ajoute(o.row.nom, 'Volet commencé sans BC : ' + o.bcManquants, ['projets', o.id], 'red');
      if (o.aFacturer) ajoute(o.row.nom, 'Obtenu, pas encore facturé : ' + o.aFacturer + ' (choisis « Facturé » quand c’est fait)', ['projets', o.id]);
    }
    const nums = new Map();
    for (const o of bcs) {
      const b = o.row;
      if (!o.dansProjets) ajoute(b.projet, 'Ce BC n’a pas de ligne dans Projets', ['bc', o.id]);
      if (U.isBlank(b.date_devis)) ajoute(b.projet, 'Date de décharge du devis manquante', ['bc', o.id]);
      for (const [k, l] of VOLETS) {
        const num = String(b[k + '_num'] || '').trim();
        if (/vérifier/i.test(num)) ajoute(b.projet, l + ' : N° de commande à vérifier avec le DG', ['bc', o.id], 'red');
        else if (L.ieq(b[k + '_bc'], 'Oui') && !num) ajoute(b.projet, l + ' : BC « Oui » sans N° de commande', ['bc', o.id]);
        if (num && !/vérifier/i.test(num)) { const key = num.replace(/\s+/g, ''); if (!nums.has(key)) nums.set(key, []); nums.get(key).push([b.projet, l, o.id]); }
      }
    }
    for (const [num, l] of nums) if (new Set(l.map(x => x[0])).size > 1) l.forEach(x => ajoute(x[0], `${x[1]} : N° ${num} utilisé aussi pour ${l.filter(y => y[0] !== x[0]).map(y => y[0]).join(', ')}`, ['bc', x[2]], 'red'));
    const enDefaut = new Set(pb.map(x => norm(x.projet)));
    const okPossibles = bcs.filter(o => !enDefaut.has(norm(o.row.projet)) && !L.estOk(o.row.situation_bc));
    const dejaOk = bcs.filter(o => L.estOk(o.row.situation_bc)).length;
    pb.sort((a, b) => (a.ton === 'red' ? 0 : 1) - (b.ton === 'red' ? 0 : 1) || String(a.projet).localeCompare(String(b.projet)));
    const html = `<p class="vb-res">${bcs.length} bon(s) de commande et ${projets.length} projet(s) vérifiés · <b class="${pb.length ? 'redtext' : 'greentext'}">${pb.length ? pb.length + ' point(s) à revoir' : 'tout est en règle'}</b> · ${dejaOk} déjà « Tout est OK ».</p>
      ${pb.length ? `<div class="grid-scroll vb-scroll"><table class="grid vb"><thead><tr><th>Projet</th><th>À revoir</th><th></th></tr></thead><tbody>${pb.map((x, i) => `<tr class="${x.ton === 'red' ? 'row-todo' : 'row-soon'}"><td class="strong">${esc(x.projet || '')}</td><td>${esc(x.probleme)}</td><td><button class="btn small" data-vb="${i}">Ouvrir</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      ${okPossibles.length ? `<p class="vb-ok">${okPossibles.length} projet(s) sans aucun point à revoir : ${okPossibles.map(o => esc(o.row.projet)).join(', ')}.</p>` : ''}`;
    const ov = UI.modal('Vérifier les bons de commande', html, [
      ...(okPossibles.length ? [{ label: 'Mettre « Tout est OK » sur ces ' + okPossibles.length + ' projet(s)', value: 'ok', primary: true }] : []),
      { label: 'Fermer', value: null }
    ], { wide: true });
    setTimeout(() => document.querySelectorAll('.modal-ov [data-vb]').forEach(b => b.onclick = () => {
      const x = pb[Number(b.dataset.vb)]; const ovl = b.closest('.modal-ov'); const fx = ovl && ovl.querySelector('[data-x]'); if (fx) fx.click(); else if (ovl) ovl.remove();
      App.go(x.aller[0], x.aller[1] ? { table: x.aller[0] === 'bc' ? 'bons_commande' : 'projets', id: x.aller[1] } : undefined);
    }), 50);
    const v = await ov;
    if (v === 'ok') {
      for (const o of okPossibles) await S.update('bons_commande', o.id, { situation_bc: 'Tout est OK' });
      UI.toast(okPossibles.length + ' projet(s) passés en « Tout est OK »', 'ok');
    }
  };

  // Le bouton dans les deux pages
  const ajouterBouton = (el) => {
    const hb = el.querySelector('.page-head .head-btns'); if (!hb || hb.querySelector('[data-vbc]')) return;
    const b = document.createElement('button'); b.className = 'btn'; b.dataset.vbc = '1';
    b.innerHTML = (UI.lu ? UI.lu('check') + ' ' : '') + 'Vérifier les BC';
    b.onclick = () => P.verifierBC();
    hb.insertBefore(b, hb.firstChild);
  };
  const pp = P.projets; P.projets = function (el) { const r = pp.apply(this, arguments); ajouterBouton(el); return r; };
  const pbc = P.bc; P.bc = function (el) { const r = pbc.apply(this, arguments); ajouterBouton(el); return r; };
})(window);

// Menu « Créer » : le bon de commande d’un projet se crée depuis le projet ;
// le bon de commande à imprimer s’appelle « Bon de commande prestation ».
(function (G) {
  const App = G.App;
  if (!App.CREER) return;
  App.CREER.forEach(g => {
    const items = g[1];
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i][0] === 'Bon de commande') items.splice(i, 1);
      else if (items[i][0] === 'Bon de commande (à imprimer)') items[i][0] = 'Bon de commande prestation';
    }
  });
})(window);
