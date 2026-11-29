// v87 (18/11 12h45) : toutes les impressions sans modèle prennent la mise en forme de « Avancement des projets »
// (en-tête au filet rouge, cartes chiffrées, parties numérotées, tableau gris foncé à lignes alternées, pastilles de statut,
// signatures) et demandent d’abord ce qu’on imprime.
// 1. « Synthèse (A4) » de chaque page (Parc auto, Stock et fournitures…) : cartes, graphiques ET tableaux de la page, au choix.
// 2. Factures « Imprimer (A4) » : même style, choix des parties et des fournisseurs.
// 3. Les autres rapports « sy » (encres, maintenance…) reçoivent les pastilles et le tableau à lignes alternées.
// Les impressions à modèle (BC, devis, mémos, fiches EPI, modèles Word/Excel chargés) ne changent pas.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const GR = 'Impressions';
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: GR }); };
  par('impr_avancement_tout', 'Impressions sans modèle (synthèses, factures, rapports) au style de « Avancement des projets » (oui / non)', 'oui');
  par('impr_paysage_auto', 'Impressions : A4 paysage tout seul quand un tableau a plus de 9 colonnes (oui / non)', 'oui');
  par('impr_choix_avant', 'Impressions sans modèle : demander d’abord les parties à imprimer (oui / non)', 'oui');
  const oui = cle => { try { const p = (L.PARAMS || []).find(x => x.cle === cle); const d = p ? p.def : 'oui'; return !/^n/i.test(String(S.param(cle, d) || d)); } catch (e) { return true; } };
  const TONC = { red: '#dc1d24', orange: '#f0a030', green: '#3aa55b', grey: '#9aa0a6', blue: '#2f5597' };
  const tonDe = s => { if (!s) return 'blue'; const t = String(UI.tone ? UI.tone(s) || '' : ''); if (/red|err|bad/.test(t)) return 'red'; if (/orange|warn/.test(t)) return 'orange'; if (/green|ok/.test(t)) return 'green'; if (/grey|gray|muted/.test(t)) return 'grey';
    const x = U.norm ? U.norm(s) : String(s).toLowerCase();
    if (/retard|rupture|critique|panne|defaillant|urgent|expire|hors service|bloque|non paye/.test(x)) return 'red';
    if (/bientot|bas|a reparer|a faire|attente|a preparer|en cours|partiel|a renouveler|moyen/.test(x)) return 'orange';
    if (/^ok$|paye|a jour|bon|termine|fait|valide|recu|normal|actif/.test(x)) return 'green';
    if (/veille|archive|sans objet/.test(x)) return 'grey';
    return 'blue'; };
  const dot = s => `<span class="sp-dot" style="background:${TONC[tonDe(s)]}"></span>`;
  const estSt = l => /^(statut|état|etat|situation|maintenance|statut du mois|priorité|priorite)\b/i.test(String(l || '').trim());

  // ---------- 1. Synthèse (A4) de n’importe quelle page ----------
  const txt = el => (el ? el.textContent || '' : '').replace(/\s+/g, ' ').trim();
  const cartesDe = k => [...k.querySelectorAll('.kpi, .tile')].map(x => {
    const lab = txt(x.querySelector('.kpi-l') || x.querySelector('.t-l, .lbl, .label') || x.querySelector('span:not(.kpi-ic)'));
    const val = txt(x.querySelector('.kpi-v') || x.querySelector('.t-v, .val, .value, b, strong'));
    const s = x.querySelector('.kpi-s, .t-s, .sub, small');
    const ton = /\bred\b/.test(x.className) ? 'red' : /\borange\b/.test(x.className) ? 'orange' : /\bgreen\b/.test(x.className) ? 'green' : '';
    return lab || val ? P.syOutils.carte(lab, esc(val), s ? esc(txt(s)) : '', ton) : '';
  }).filter(Boolean);
  // Tableau d’une grille (même en vue Cartes, le tableau caché reste lisible)
  const tableDeGrille = w => {
    const t = w.querySelector('table'); if (!t || !t.tHead) return null;
    const ths = [...t.tHead.rows[0].cells];
    const garde = ths.map(th => !th.classList.contains('act') && !th.querySelector('input[type=checkbox]') && txt(th) !== '');
    const head = ths.map((th, i) => garde[i] ? { label: txt(th).replace(/[▲▼↑↓]/g, '').trim(), num: th.classList.contains('r') || th.classList.contains('num') } : null);
    const rows = [...t.tBodies].flatMap(b => [...b.rows]).filter(tr => tr.dataset.id && !tr.classList.contains('pvide')).map(tr => [...tr.cells].map((td, i) => {
      if (!garde[i]) return null;
      const c = td.cloneNode(true); c.querySelectorAll('button, .act, svg, .ico').forEach(x => x.remove());
      const sel = td.querySelector('select'); if (sel) return { v: sel.value, r: td.classList.contains('r') || td.classList.contains('num') };
      return { v: txt(c), r: td.classList.contains('r') || td.classList.contains('num') };
    }));
    const H = head.filter(Boolean), R = rows.map(r => r.filter(x => x));
    const vide = H.map((h, i) => R.every(r => !r[i] || !r[i].v));
    return { head: H.filter((h, i) => !vide[i]), rows: R.map(r => r.filter((x, i) => !vide[i])) };
  };
  const tableHtml = (T, cols) => {
    const H = T.head.map((h, i) => ({ h, i })).filter(x => !cols || cols.includes(x.i));
    const iSt = H.findIndex(x => estSt(x.h.label));
    const aN = H.some(x => /^(n°|nº|no|n)$/i.test(x.h.label));
    return `<table class="sy-tb pa-tb ptab"><thead><tr>${aN ? '' : '<th class="pa-n">N°</th>'}${H.map(x => `<th class="${x.h.num ? 'r' : ''}">${esc(x.h.label)}</th>`).join('')}</tr></thead><tbody>${T.rows.map((r, n) => `<tr>${aN ? '' : `<td class="pa-n">${n + 1}</td>`}${H.map((x, k) => { const c = r[x.i] || { v: '' }; return k === iSt && c.v ? `<td class="pa-et">${dot(c.v)}${esc(c.v)}</td>` : `<td class="${c.r || x.h.num ? 'r' : ''}">${esc(c.v)}</td>`; }).join('')}</tr>`).join('') || `<tr class="pvide"><td colspan="${H.length + 1}">Aucune ligne à imprimer.</td></tr>`}</tbody></table>`;
  };
  const sp0 = P.imprimerSynthesePage;
  P.imprimerSynthesePage = async function () {
    if (!oui('impr_avancement_tout') || !P.syOutils) return sp0 && sp0.apply(this, arguments);
    const main = document.getElementById('main'); if (!main) return;
    const O = P.syOutils;
    const titre = App.title ? App.title(App.page) : txt(main.querySelector('.page-head h1')) || 'Synthèse';
    const sub = main.querySelector('.page-head .sub');
    const parts = []; // { t, html (fonction), def }
    const ks = [];
    main.querySelectorAll('.kpis, .tiles').forEach(k => { if (k.closest('[hidden]') || k.offsetParent === null || k.closest('.modal-ov')) return; ks.push(...cartesDe(k)); });
    if (ks.length) parts.push({ t: 'Cartes chiffrées', k: 'cartes', html: () => `<div class="sy-ks sy-auto">${ks.slice(0, 10).join('')}</div>`, def: true, sansTitre: true });
    main.querySelectorAll('.card').forEach(c => {
      if (c.offsetParent === null || c.closest('.card') !== c || c.querySelector('.grid-wrap')) return;
      const h = txt(c.querySelector(':scope > h2'));
      const cvs = [...c.querySelectorAll('canvas')].filter(x => x.offsetParent !== null);
      const tbs = [...c.querySelectorAll('table')].filter(t => t.offsetParent !== null && t.rows.length <= 40 && !t.closest('.grid-wrap'));
      if (!cvs.length && !tbs.length) return;
      const imgs = cvs.map(cv => { try { return `<img class="sy-ch" src="${cv.toDataURL('image/png')}" alt="">`; } catch (e) { return ''; } }).join('');
      const tabs = tbs.map(t => { const cl = t.cloneNode(true); cl.className = 'sy-tb pa-tb'; cl.querySelectorAll('button, input, select, .act').forEach(x => x.remove()); return cl.outerHTML; }).join('');
      parts.push({ t: h || (cvs.length ? 'Graphique' : 'Tableau'), html: () => imgs + tabs, def: true });
    });
    main.querySelectorAll('.grid-wrap').forEach(w => {
      if (w.closest('[hidden]') || w.closest('.modal-ov')) return;
      const card = w.closest('.card');
      if (card && card.offsetParent === null && w.offsetParent === null) return;
      const T = tableDeGrille(w); if (!T || !T.head.length) return;
      const tab = main.querySelector('.tabs .tab.active, .tabs button.on, .seg .on');
      const h = txt(card && card.querySelector(':scope > h2')) || (tab ? txt(tab) : '') || 'Tableau';
      parts.push({ t: h + ' (' + T.rows.length + ' ligne' + (T.rows.length > 1 ? 's' : '') + ')', T, html: cols => tableHtml(T, cols), def: true, grille: true });
    });
    if (!parts.length) { UI.toast('Cette page n’a ni cartes, ni graphiques, ni tableau à imprimer.', 'err'); return; }
    let choisis = parts.map(() => true), sig = true, colsDe = parts.map(() => null);
    if (oui('impr_choix_avant')) {
      let ov0 = null;
      const r = await UI.modal('Synthèse (A4) · ' + titre, `<p class="help">Coche ce qui doit être imprimé. Mise en forme de « Avancement des projets ».</p>
        <div class="ui-ic"><b>Parties</b>${parts.map((p, i) => `<label class="encm-r"><input type="checkbox" data-pt="${i}" checked><span><b>${esc(p.t)}</b>${p.grille ? `<small>colonnes : ${esc(p.T.head.map(h => h.label).join(', ')).slice(0, 160)}</small>` : ''}</span></label>`).join('')}
        <label class="encm-r"><input type="checkbox" data-sig checked><span><b>Signatures</b><small>établi par et visa</small></span></label></div>
        ${parts.map((p, i) => p.grille ? `<details class="ui-ic"><summary><b>Colonnes de « ${esc(p.t)} »</b></summary><div class="ui-ic-l">${p.T.head.map((h, k) => `<label class="ui-ic-c"><input type="checkbox" data-gc="${i}:${k}" checked>${esc(h.label)}</label>`).join('')}</div></details>` : '').join('')}`,
      [{ label: 'Annuler', value: null }, { label: 'Aperçu et impression', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; } });
      if (r !== 'ok' || !ov0) return;
      choisis = parts.map((p, i) => ov0.querySelector(`[data-pt="${i}"]`).checked);
      sig = ov0.querySelector('[data-sig]').checked;
      colsDe = parts.map((p, i) => p.grille ? [...ov0.querySelectorAll(`[data-gc^="${i}:"]`)].filter(c => c.checked).map(c => Number(c.dataset.gc.split(':')[1])) : null);
    }
    let n = 0;
    const corps = parts.map((p, i) => { if (!choisis[i]) return ''; if (p.sansTitre) return p.html(); n++; return `<div class="sy-bloc"><h2>${n}. ${esc(p.t)}</h2>${p.html(colsDe[i])}</div>`; }).join('');
    const html = `<div class="sy pa ui-pt">${O.entete(String(titre).toUpperCase() + ' · SYNTHÈSE', (sub ? esc(txt(sub).slice(0, 200)) + ' · ' : '') + 'situation au ' + esc(U.fmtDate(U.iso(U.todayReal()))))}${corps}${sig ? O.signatures(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('fa_sig2', 'Visa de la Direction')) : ''}</div>`;
    UI.printDoc(titre + ' · synthèse', html, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; }
  };

  // ---------- 2. Factures « Imprimer (A4) » ----------
  const fi0 = P.factImprimer;
  if (fi0) P.factImprimer = async function (C, year) {
    if (!oui('impr_avancement_tout') || !P.syOutils || !C || !C.factures) return fi0.apply(this, arguments);
    // un modèle Word/Excel chargé pour les factures reste proposé dans l’aperçu (Modèle)
    const four = [...new Set(C.factures.map(o => o.row.fournisseur || 'Sans fournisseur'))].sort((a, b) => a.localeCompare(b, 'fr'));
    let opt = { cartes: true, attente: true, tableau: true, legende: true, sig: true, four };
    if (oui('impr_choix_avant')) {
      let ov0 = null;
      const r = await UI.modal('Factures Siège et PDG · ' + year, `<p class="help">Coche ce qui doit être imprimé. Mise en forme de « Avancement des projets », A4 paysage.</p>
        <div class="ui-ic"><b>Parties</b>
        <label class="encm-r"><input type="checkbox" data-p="cartes" checked><span><b>Cartes chiffrées</b><small>lignes suivies, payées ce mois, en retard, totaux</small></span></label>
        <label class="encm-r"><input type="checkbox" data-p="attente" checked><span><b>À payer et en retard</b><small>les lignes du mois pas encore payées, avec leur date limite</small></span></label>
        <label class="encm-r"><input type="checkbox" data-p="tableau" checked><span><b>Suivi des paiements mois par mois</b><small>le tableau de l’année</small></span></label>
        <label class="encm-r"><input type="checkbox" data-p="legende" checked><span><b>Légende</b></span></label>
        <label class="encm-r"><input type="checkbox" data-p="sig" checked><span><b>Signatures</b></span></label></div>
        <div class="ui-ic"><b>Fournisseurs</b><div class="ui-ic-l">${four.map(f => `<label class="ui-ic-c"><input type="checkbox" data-f="${esc(f)}" checked>${esc(f)} <small>${C.factures.filter(o => (o.row.fournisseur || 'Sans fournisseur') === f).length}</small></label>`).join('')}</div></div>`,
      [{ label: 'Annuler', value: null }, { label: 'Aperçu et impression', value: 'ok', primary: true }], { wide: true, onOpen: ov => { ov0 = ov; } });
      if (r !== 'ok' || !ov0) return;
      const p = k => ov0.querySelector(`[data-p="${k}"]`).checked;
      opt = { cartes: p('cartes'), attente: p('attente'), tableau: p('tableau'), legende: p('legende'), sig: p('sig'), four: [...ov0.querySelectorAll('[data-f]')].filter(c => c.checked).map(c => c.dataset.f) };
    }
    const C2 = Object.assign({}, C, { factures: C.factures.filter(o => opt.four.includes(o.row.fournisseur || 'Sans fournisseur')) });
    const pd = UI.printDoc; let capt = null;
    UI.printDoc = function (t, h) { capt = { t, h }; };
    try { fi0.call(this, C2, year); } finally { UI.printDoc = pd; }
    if (!capt) return;
    const O = P.syOutils;
    const d = document.createElement('div'); d.innerHTML = capt.h;
    const st = txt(d.querySelector('.fa-st'));
    const ks = [...d.querySelectorAll('.fa-k > div')].map(x => O.carte(txt(x.querySelector('span')), esc(txt(x.querySelector('b'))), '', x.querySelector('b.red') ? 'red' : ''));
    const tab = d.querySelector('table.fa-tab');
    let n = 0; const parts = [];
    if (opt.attente) {
      const A = C2.factures.filter(o => o.statut && o.statut !== 'payé').sort((a, b) => (a.statut === 'EN RETARD' ? 0 : 1) - (b.statut === 'EN RETARD' ? 0 : 1) || U.n0(a.row.jour_limite) - U.n0(b.row.jour_limite));
      n++; parts.push(`<div class="sy-bloc"><h2>${n}. À payer et en retard (${A.length})</h2>${A.length ? `<table class="sy-tb pa-tb ptab"><thead><tr><th class="pa-n">N°</th><th>Fournisseur</th><th>Compteur / contrat</th><th class="pa-et">Statut du mois</th><th>Payer avant le</th><th class="r">Montant (FCFA)</th></tr></thead><tbody>${A.map((o, i) => `<tr><td class="pa-n">${i + 1}</td><td>${esc(o.row.fournisseur || '')}</td><td>${esc(o.row.ligne || '')}</td><td class="pa-et">${dot(o.statut)}${esc(o.statut)}</td><td>${o.row.jour_limite ? esc(o.row.jour_limite) : ''}</td><td class="r">${o.row.montant ? U.fmtNum(o.row.montant) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="sy-note">Tout est payé ce mois.</p>'}</div>`);
    }
    if (opt.tableau && tab) {
      tab.classList.add('sy-tb', 'pa-tb', 'pa-fac2');
      [...tab.tBodies[0].rows].forEach(tr => { const c = tr.cells[4]; if (c && !tr.classList.contains('fa-g') && txt(c)) { c.innerHTML = dot(txt(c)) + esc(txt(c)); c.classList.add('pa-et'); } });
      n++; parts.push(`<div class="sy-bloc"><h2>${n}. Suivi des paiements mois par mois · ${esc(String(year))}</h2>${tab.outerHTML}${opt.legende ? `<p class="sy-note">${esc(txt(d.querySelector('.fa-leg')))}</p>` : ''}</div>`);
    }
    const html = `<div class="sy pa ui-pt pa-facd">${O.entete('FACTURES SIÈGE ET PDG · ' + year, esc(st))}${opt.cartes && ks.length ? `<div class="sy-ks sy-auto">${ks.join('')}</div>` : ''}${parts.join('')}${opt.sig ? O.signatures(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('fa_sig2', 'Visa de la Direction')) : ''}</div>`;
    UI.printDoc(capt.t, html, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.dataset.multi = '1'; z.style.width = '1050px'; }
    const sp = document.getElementById('printpage'); if (sp) sp.textContent = '@page { size: A4 landscape; margin: 9mm 9mm; } @media print { html { zoom: 1 !important; } } #printzone { width: 1050px !important; } #printzone .pbody { zoom: 1; }';
  };

  // ---------- 3. Rapports « sy » : pastilles de statut et lignes alternées ----------
  const pdx = UI.printDoc;
  UI.printDoc = function (title, html) {
    const r = pdx.apply(this, arguments);
    try {
      if (!oui('impr_avancement_tout')) return r;
      const z = document.getElementById('printzone'); if (!z) return r;
      // tableau large (plus de 9 colonnes) : A4 paysage, sauf si l’orientation est déjà choisie
      const large = [...z.querySelectorAll('table')].some(t => t.tHead && t.tHead.rows[0] && t.tHead.rows[0].cells.length > 9);
      if (large && z.querySelector('.sy') && oui('impr_paysage_auto')) {
        const st = document.getElementById('printpage');
        if (z.dataset.oinit) { if (z.dataset.oinit !== 'landscape') { z.dataset.oinit = 'landscape'; const sel = document.querySelector('.pv-ov [data-o]'); if (sel) sel.dispatchEvent(new Event('change')); } }
        else if (st) st.textContent = /landscape/.test(st.textContent) ? st.textContent + ' /* paysage gardé */' : '@page { size: A4 landscape; margin: 0; }';
        z.classList.add('ui-pt-large');
      }
      const SY = z.querySelectorAll('.sy');
      // parties numérotées comme l’avancement (un seul document, titres pas encore numérotés)
      if (SY.length === 1) { const h2 = [...SY[0].querySelectorAll('h2')]; if (h2.length > 1 && !h2.some(h => /^\s*\d+[.)]/.test(h.textContent))) h2.forEach((h, i) => { h.textContent = (i + 1) + '. ' + h.textContent.trim(); }); }
      SY.forEach(sy => {
        sy.classList.add('pa');
        sy.querySelectorAll('table.sy-tb').forEach(t => {
          t.classList.add('pa-tb');
          if (!t.tHead || !t.tHead.rows[0]) return;
          const ths = [...t.tHead.rows[0].cells];
          const i = ths.findIndex(th => estSt(txt(th)));
          if (i < 0) return;
          [...t.tBodies].flatMap(b => [...b.rows]).forEach(tr => { const c = tr.cells[i]; if (!c || c.colSpan > 1 || c.querySelector('.sp-dot, .sp-rag') || !txt(c) || tr.classList.contains('tot')) return; c.innerHTML = dot(txt(c)) + c.innerHTML; c.classList.add('pa-et'); });
        });
      });
    } catch (e) { console.warn('impressions v87', e); }
    return r;
  };
})(window);

// v87 (18/11 12h47) : couleurs de l’accueil revues aux couleurs DC. Une seule gamme pour les cartes, les domaines
// et les graphiques : rouge DC (urgent), ambre (à surveiller), vert sobre (à jour), gris DC (neutre), bleu ardoise (info).
// Réglage « accueil_couleurs_dc » (oui / non) ; les teintes se changent dans Paramètres.
(function (G) {
  const App = G.App, UI = G.UI, S = G.S, L = G.L;
  if (!App || !UI || !UI.chart) return;
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Apparence et navigation' }); };
  par('accueil_couleurs_dc', 'Accueil : couleurs DC harmonisées pour les cartes et les graphiques (oui / non)', 'oui');
  par('couleur_dc_rouge', 'Couleurs DC : rouge (urgent, en retard)', '#dc1d24');
  par('couleur_dc_ambre', 'Couleurs DC : ambre (à surveiller)', '#e08a1e');
  par('couleur_dc_vert', 'Couleurs DC : vert (à jour, payé)', '#2f8f5b');
  par('couleur_dc_gris', 'Couleurs DC : gris (neutre)', '#666b70');
  par('couleur_dc_bleu', 'Couleurs DC : bleu ardoise (information)', '#3b5b8c');
  // l’utilisateur (18/11 15h18-15h21) : fond adapté, doux, qui fait bien ressortir les cartes, sur toutes les pages.
  // Une couleur foncée choisie dans Paramètres passe aussi les titres en clair.
  par('fond_pages', 'Fond des pages doux qui fait ressortir les cartes (oui / non)', 'oui');
  par('fond_pages_couleur', 'Couleur du fond des pages (doux par défaut ; une couleur foncée passe les titres en clair)', '#dfe4ea');
  const fond = () => { try { return !/^n/i.test(String(S.param('fond_pages', 'oui') || 'oui')); } catch (e) { return true; } };
  const fondC = () => { const v = String(S.param('fond_pages_couleur', '#dfe4ea') || '').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : '#dfe4ea'; };
  const fonce = c => { const n = parseInt(c.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5; };
  const actif = () => { try { return !/^n/i.test(String(S.param('accueil_couleurs_dc', 'oui') || 'oui')); } catch (e) { return true; } };
  const C = k => { const d = { rouge: '#dc1d24', ambre: '#e08a1e', vert: '#2f8f5b', gris: '#666b70', bleu: '#3b5b8c' }[k]; const v = String(S.param('couleur_dc_' + k, d) || d).trim(); return /^#[0-9a-f]{3,8}$/i.test(v) ? v : d; };
  // teinte d’une couleur → couleur DC équivalente
  const rgb = c => { if (typeof c !== 'string') return null; let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c.trim()); if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1]; } m = /^#([0-9a-f]{3})$/i.exec(c.trim()); if (m) return m[1].split('').map(x => parseInt(x + x, 16)).concat([1]); m = /rgba?\(([^)]+)\)/.exec(c); if (m) { const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; } return null; };
  const hexA = (h, a) => { if (a >= 1) return h; const n = h.replace('#', ''); const full = n.length === 3 ? n.split('').map(x => x + x).join('') : n.slice(0, 6); return '#' + full + Math.round(a * 255).toString(16).padStart(2, '0'); };
  const versDC = c => {
    const v = rgb(c); if (!v) return c;
    const [r, g, b, a] = v; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 28) return hexA(mx > 200 ? '#b9bcc0' : C('gris'), a);
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    const k = h < 18 || h >= 330 ? 'rouge' : h < 55 ? 'ambre' : h < 170 ? 'vert' : h < 260 ? 'bleu' : 'rouge';
    return hexA(C(k), a);
  };
  const conv = x => (Array.isArray(x) ? x.map(conv) : typeof x === 'string' ? versDC(x) : x);
  const ch0 = UI.chart;
  UI.chart = function (canvas, cfg) {
    try {
      if (actif() && App.page === 'accueil' && cfg && cfg.data && Array.isArray(cfg.data.datasets)) {
        cfg.data.datasets.forEach(ds => { ['backgroundColor', 'borderColor', 'pointBackgroundColor', 'hoverBackgroundColor'].forEach(k => { if (ds[k] && typeof ds[k] !== 'function') ds[k] = conv(ds[k]); }); });
      }
    } catch (e) { /* couleurs d’origine */ }
    return ch0.apply(this, arguments);
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const de = document.documentElement;
      de.classList.toggle('acc-dc', actif());
      const fc = fondC(); de.classList.toggle('fond-doux', fond()); de.classList.toggle('fond-sombre', fond() && fonce(fc)); de.style.setProperty('--fond-sombre', fc);
      ['rouge', 'ambre', 'vert', 'gris', 'bleu'].forEach(k => de.style.setProperty('--dc-' + k, C(k)));
    } catch (e) { /* */ }
    return out;
  };
})(window);
