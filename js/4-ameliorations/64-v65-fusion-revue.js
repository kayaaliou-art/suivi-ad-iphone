// v65 (05/11) : fusion vérifiée. Avant toute fusion (base complète, fichier Excel ou Word, base d’un poste relié),
// le logiciel compare chaque ligne du fichier avec les données déjà présentes :
// - même information (rien de nouveau) : ignorée, rien n’est recopié ;
// - même élément (même n°, code, nom…) ou ligne très ressemblante, avec des différences : montrée côte à côte,
//   on choisit Remplacer (le fichier met à jour la ligne), Garder les deux, ou Garder l’existante ;
// - nouvelle : ajoutée (on peut décocher).
// La fenêtre « Vérifier la fusion » s’ouvre seulement s’il y a quelque chose à choisir.
// Seuils réglables dans Paramètres › Réglages, groupe « Import et fusion ».
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  const esc = U.esc;

  const GRP = 'Import et fusion';
  const PRM = [
    { cle: 'fusion_ressemblance', libelle: 'Fusion : une ligne est « ressemblante » à partir de (% de cases identiques)', def: 60, type: 'number', groupe: GRP },
    { cle: 'fusion_remplacer_auto', libelle: 'Fusion : « Remplacer » est proposé d’office à partir de (% de cases identiques) ; en dessous « Garder les deux »', def: 80, type: 'number', groupe: GRP },
    { cle: 'fusion_max_lignes', libelle: 'Fusion : nombre de lignes montrées par tableau dans la fenêtre (les autres suivent le choix du tableau)', def: 200, type: 'number', groupe: GRP },
    { cle: 'fusion_tables_auto', libelle: 'Fusion : tableaux fusionnés sans fenêtre (identiques ignorées, autres ajoutées), séparés par ;', def: 'parametres;listes;pieces_jointes;factures_paiements', type: 'text', groupe: GRP }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  if (L.PARAM_GROUPES_ORDRE && !L.PARAM_GROUPES_ORDRE.includes(GRP)) L.PARAM_GROUPES_ORDRE.push(GRP);
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };
  const pct = k => Math.max(1, Math.min(100, U.num(prm(k)) || PRM.find(x => x.cle === k).def)) / 100;
  const tablesAuto = () => String(prm('fusion_tables_auto')).split(/[;,]/).map(x => x.trim()).filter(Boolean);

  // ---------- Comparaison ----------
  const COLS = t => Object.keys((S.schema && S.schema.tables && S.schema.tables[t]) || {}).filter(c => c !== 'ordre' && c !== 'id');
  const vide = v => v === null || v === undefined || String(v).trim() === '';
  const txt = v => String(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/[\s  ]+/g, ' ').trim().replace(/[.;,:]+$/, '');
  const dateIso = v => { const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + m[2] + m[3]; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return m[3] + m[2].padStart(2, '0') + m[1].padStart(2, '0'); return null; };
  const numStr = /^[-+]?[\d\s  .,]+$/;
  const eq = (a, b) => {
    if (vide(a) && vide(b)) return true;
    if (vide(a) || vide(b)) return false;
    if (typeof a === 'boolean' || typeof b === 'boolean') return String(a) === String(b);
    const da = dateIso(a), db = dateIso(b); if (da && db) return da === db;
    if ((typeof a === 'number' || numStr.test(String(a))) && (typeof b === 'number' || numStr.test(String(b)))) { const x = U.num(a), y = U.num(b); if (x !== null && y !== null) return Math.abs(x - y) < 1e-6; }
    return txt(a) === txt(b);
  };
  P.fusionEgal = eq;
  const cleDe = (r, ks) => ks.map(k => (vide(r[k]) ? '' : (dateIso(r[k]) || txt(r[k])))).join('\u0001');

  // Compare les lignes du fichier avec la table : renvoie un état par ligne du fichier.
  P.fusionComparer = function (t, rows) {
    const cols = COLS(t);
    const ex = S.all(t);
    const ks = P.cleFusion ? P.cleFusion(t, rows) : null;
    const parCle = new Map();
    if (ks) for (const r of ex) { const k = cleDe(r, ks); if (!k.replace(/\u0001/g, '')) continue; let l = parCle.get(k); if (!l) parCle.set(k, l = []); l.push(r); }
    // même ligne exacte (toutes les cases)
    const sig = r => cols.map(c => (vide(r[c]) ? '' : (dateIso(r[c]) || (numStr.test(String(r[c])) && U.num(r[c]) !== null ? String(U.num(r[c])) : txt(r[c]))))).join('\u0001');
    const exact = new Map(); for (const r of ex) { const k = sig(r); if (!exact.has(k)) exact.set(k, r); }
    // index des valeurs pour trouver vite les lignes ressemblantes
    const idx = new Map();
    for (const r of ex) for (const c of cols) { const v = r[c]; if (vide(v)) continue; const s = dateIso(v) || txt(v); if (s.length < 2) continue; const k = c + '\u0001' + s; let l = idx.get(k); if (!l) idx.set(k, l = []); if (l.length <= 40) l.push(r); }
    const seuil = pct('fusion_ressemblance');
    const mesure = (r, e) => {
      let union = 0, memes = 0, rien = true; const diffs = [];
      for (const c of cols) {
        const a = r[c], b = e[c];
        if (vide(a) && vide(b)) continue;
        union++;
        if (eq(a, b)) memes++;
        else if (!vide(a)) { rien = false; diffs.push(c); }
      }
      return { score: union ? memes / union : 1, rienDeNeuf: rien, diffs, memes };
    };
    const items = rows.map((r, i) => {
      const ide = exact.get(sig(r)); if (ide) return { i, etat: 'identique', ex: ide };
      if (ks) {
        const k = cleDe(r, ks);
        const l = k.replace(/\u0001/g, '') ? parCle.get(k) : null;
        if (l && l.length) {
          let best = null;
          for (const e of l) { const m = mesure(r, e); if (m.rienDeNeuf) return { i, etat: 'identique', ex: e }; if (!best || m.score > best.m.score) best = { e, m }; }
          // plusieurs lignes ont la même clé (ex. même objet, autre date) : on ne dit « même élément » que si elles se ressemblent
          if (l.length === 1 || best.m.score >= seuil) return { i, etat: 'modifiee', ex: best.e, par: 'cle', score: best.m.score, diffs: best.m.diffs };
        }
      }
      const hits = new Map(); let pleines = 0;
      for (const c of cols) { const v = r[c]; if (vide(v)) continue; pleines++; const l = idx.get(c + '\u0001' + (dateIso(v) || txt(v))); if (!l || l.length > 40) continue; for (const e of l) hits.set(e, (hits.get(e) || 0) + 1); }
      let best = null;
      for (const [e, n] of hits) {
        if (n < Math.min(2, pleines)) continue;
        const m = mesure(r, e);
        if (m.rienDeNeuf && m.memes > 0 && m.memes >= Math.min(2, pleines)) { best = { e, m, ident: true }; break; }
        if (!best || m.score > best.m.score) best = { e, m };
      }
      if (best && best.ident) return { i, etat: 'identique', ex: best.e };
      if (best && best.m.score >= seuil) return { i, etat: 'modifiee', ex: best.e, par: 'ressemblance', score: best.m.score, diffs: best.m.diffs };
      return { i, etat: 'nouvelle' };
    });
    return { t, rows, cols, cle: ks, items };
  };

  // Choix proposé d’office
  const defaut = it => (it.etat === 'identique' ? 'identique' : it.etat === 'nouvelle' ? 'ajouter' : it.par === 'cle' || it.score >= pct('fusion_remplacer_auto') ? 'remplacer' : 'deux');

  // ---------- Fenêtre « Vérifier la fusion » ----------
  const nomT = t => (P.nomTable ? P.nomTable(t) : t);
  const labels = t => { const o = {}; try { (P.colonnesTable ? P.colonnesTable(t) : []).forEach(c => { o[c.key] = c.label; }); } catch (e) { /* tableau inconnu */ } return o; };
  const lab = (L1, c) => L1[c] || c.replace(/_/g, ' ').replace(/^./, x => x.toUpperCase());
  const aff = v => { if (vide(v)) return '—'; const d = dateIso(v); if (d && /^\d{4}-\d{2}-\d{2}/.test(String(v))) return U.fmtDate(String(v).slice(0, 10)); return String(v); };
  const titreLigne = (cmp, r) => {
    const k = (cmp.cle || []).map(c => r[c]).filter(x => !vide(x)).map(aff);
    const autres = cmp.cols.filter(c => !(cmp.cle || []).includes(c) && !vide(r[c]) && typeof r[c] === 'string' && !/^\d{4}-\d{2}/.test(r[c])).slice(0, 2).map(c => r[c]);
    return (k.concat(autres).join(' · ') || 'Ligne').slice(0, 140);
  };

  P.fusionRevue = async function (cmps, titre) {
    cmps = cmps.filter(c => c && c.items.length);
    const choix = new Map(cmps.map(c => [c.t, c.items.map(defaut)]));
    const aVoir = cmps.filter(c => c.items.some(it => it.etat !== 'identique'));
    const auto = tablesAuto();
    const montrer = aVoir.filter(c => !auto.includes(c.t) && c.items.some(it => it.etat === 'modifiee' || it.etat === 'nouvelle'));
    // Tableaux réglés « sans fenêtre » : identiques ignorées, ressemblantes gardées en double, nouvelles ajoutées
    for (const c of cmps) if (auto.includes(c.t)) choix.set(c.t, c.items.map(it => (it.etat === 'identique' ? 'identique' : it.etat === 'nouvelle' ? 'ajouter' : 'deux')));
    if (!montrer.length) return choix;
    const max = Math.max(10, U.num(prm('fusion_max_lignes')) || 200);
    const tot = k => cmps.reduce((a, c) => a + c.items.filter(it => it.etat === k).length, 0);
    const resume = `<div class="fz-res">
      <div class="fz-k fz-same">${UI.lu('copy-check') || UI.lu('check')}<b>${tot('identique')}</b><span>déjà présentes, à l’identique : ignorées</span></div>
      <div class="fz-k fz-diff">${UI.lu('git-compare') || UI.lu('triangle-alert')}<b>${tot('modifiee')}</b><span>déjà présentes avec des différences : à choisir</span></div>
      <div class="fz-k fz-new">${UI.lu('plus')}<b>${tot('nouvelle')}</b><span>nouvelles : ajoutées</span></div></div>`;
    const OPTS = [['remplacer', 'Remplacer', 'Les cases remplies du fichier remplacent celles du logiciel'], ['deux', 'Garder les deux', 'La ligne du fichier est ajoutée à côté'], ['garder', 'Garder l’existante', 'Le fichier est ignoré pour cette ligne']];
    const blocs = montrer.map((c, ti) => {
      const L1 = labels(c.t);
      const mod = c.items.filter(it => it.etat === 'modifiee');
      const nouv = c.items.filter(it => it.etat === 'nouvelle');
      const ident = c.items.filter(it => it.etat === 'identique').length;
      const carte = it => {
        const r = c.rows[it.i], e = it.ex;
        const memes = c.cols.filter(k => !it.diffs.includes(k) && !vide(r[k]) && eq(r[k], e[k])).slice(0, 4);
        return `<div class="fz-it" data-fz-t="${ti}" data-fz-i="${it.i}">
          <div class="fz-ih"><b>${esc(titreLigne(c, e))}</b><span class="fz-pour ${it.par === 'cle' ? 'cle' : ''}">${it.par === 'cle' ? 'même ' + esc((c.cle || []).map(k => lab(L1, k).toLowerCase()).join(' + ')) : 'ressemble à ' + Math.round(it.score * 100) + ' %'}</span></div>
          <table class="fz-d"><thead><tr><th>Case</th><th>Dans le logiciel</th><th>Dans le fichier</th></tr></thead><tbody>
          ${it.diffs.map(k => `<tr><td>${esc(lab(L1, k))}</td><td class="fz-old">${esc(aff(e[k]))}</td><td class="fz-nw">${esc(aff(r[k]))}</td></tr>`).join('')}
          ${memes.length ? `<tr class="fz-sm"><td colspan="3">Identique : ${memes.map(k => esc(lab(L1, k)) + ' « ' + esc(aff(e[k]).slice(0, 40)) + ' »').join(', ')}</td></tr>` : ''}</tbody></table>
          <div class="fz-ch">${OPTS.map(([v, l, h]) => `<label title="${esc(h)}"><input type="radio" name="fz_${ti}_${it.i}" value="${v}" ${choix.get(c.t)[it.i] === v ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>`;
      };
      return `<section class="fz-t" data-fz-tab="${ti}"><h4>${esc(nomT(c.t))}<small>${mod.length} à choisir · ${nouv.length} nouvelle(s) · ${ident} identique(s)</small></h4>
        ${mod.length ? `<div class="fz-bulk"><span>Pour tout ce tableau :</span>${OPTS.map(([v, l]) => `<button class="btn sm" data-fz-all="${ti}" data-v="${v}">${esc(l)}</button>`).join('')}</div>
        <div class="fz-list">${mod.slice(0, max).map(carte).join('')}</div>${mod.length > max ? `<p class="help">${mod.length - max} autre(s) ligne(s) suivent le choix « Pour tout ce tableau ».</p>` : ''}` : ''}
        ${nouv.length ? `<details class="fz-nv"${mod.length ? '' : ' open'}><summary>${nouv.length} nouvelle(s) ligne(s) à ajouter <small>(décoche celles à ne pas ajouter)</small></summary>
          <div class="fz-nl"><label class="fz-nt"><input type="checkbox" data-fz-nall="${ti}" checked> Tout cocher</label>${nouv.slice(0, max).map(it => `<label><input type="checkbox" data-fz-n="${ti}_${it.i}" checked> ${esc(titreLigne(c, c.rows[it.i]))}</label>`).join('')}</div></details>` : ''}</section>`;
    }).join('');
    const occupe = !!document.getElementById('busy');
    if (occupe && App.busy) App.busy(false);
    const html = `<p>Le fichier a été comparé avec les données déjà dans le logiciel. Rien n’est changé avant « Fusionner ».</p>${resume}<div class="fz-wrap">${blocs}</div>`;
    P._fzEnCours = { montrer, choix };
    const ok = await UI.modal(titre || 'Vérifier la fusion', html, [{ label: 'Annuler la fusion', value: null }, { label: 'Fusionner', value: 'go', primary: true }], {
      wide: true,
      onOpen: ov => {
        ov.querySelector('.modal').classList.add('xwide', 'fz-modal');
        ov.querySelectorAll('[data-fz-all]').forEach(b => b.onclick = () => { const s = ov.querySelector(`[data-fz-tab="${b.dataset.fzAll}"]`); s.querySelectorAll(`input[type=radio][value="${b.dataset.v}"]`).forEach(x => { x.checked = true; }); const c = montrer[+b.dataset.fzAll]; const ch = choix.get(c.t); c.items.forEach(it => { if (it.etat === 'modifiee') ch[it.i] = b.dataset.v; }); });
        ov.querySelectorAll('[data-fz-nall]').forEach(x => x.onchange = () => { const s = ov.querySelector(`[data-fz-tab="${x.dataset.fzNall}"]`); s.querySelectorAll('[data-fz-n]').forEach(y => { y.checked = x.checked; }); });
      }
    });
    P._fzEnCours = null;
    if (occupe && App.busy) App.busy(true, 'Fusion des données…');
    if (!ok) return null;
    return choix;
  };
  // Les choix de la fenêtre sont notés au fil des clics (la fenêtre disparaît à la fermeture)
  document.addEventListener('change', e => {
    const x = e.target; if (!x || !x.closest || !x.closest('.fz-modal')) return;
    const st = P._fzEnCours; if (!st) return;
    if (x.type === 'radio' && /^fz_\d+_\d+$/.test(x.name)) { const [, ti, i] = x.name.split('_'); const c = st.montrer[+ti]; if (c) st.choix.get(c.t)[+i] = x.value; }
    if (x.type === 'checkbox' && x.dataset.fzN) { const [ti, i] = x.dataset.fzN.split('_'); const c = st.montrer[+ti]; if (c) st.choix.get(c.t)[+i] = x.checked ? 'ajouter' : 'ignorer'; }
    if (x.type === 'checkbox' && x.dataset.fzNall) { const c = st.montrer[+x.dataset.fzNall]; if (c) { const ch = st.choix.get(c.t); c.items.forEach(it => { if (it.etat === 'nouvelle') ch[it.i] = x.checked ? 'ajouter' : 'ignorer'; }); } }
  }, true);
  // ---------- Appliquer les choix à une table (fichier Excel ou Word, ancien import Excel) ----------
  // Renvoie les lignes à ajouter (reste), le nombre de lignes remplacées (maj) et, pour chaque ligne, l’id gardé (ids).
  P.fusionAppliquer = async function (cmp, ch) {
    const reste = [], ids = []; let maj = 0, deja = 0;
    for (const it of cmp.items) {
      const r = cmp.rows[it.i], c = ch ? ch[it.i] : defaut(it);
      if (it.etat === 'identique' || c === 'identique') { ids.push(it.ex ? it.ex.id : null); deja++; continue; }
      if (it.etat === 'nouvelle') { if (c === 'ignorer') { ids.push(null); continue; } reste.push(r); ids.push(null); continue; }
      if (c === 'garder') { ids.push(it.ex.id); deja++; continue; }
      if (c === 'deux') { reste.push(r); ids.push(null); continue; }
      const p = {}; for (const k of it.diffs) if (!vide(r[k])) p[k] = r[k];
      if (Object.keys(p).length) { await S.update(cmp.t, it.ex.id, p); maj++; }
      ids.push(it.ex.id);
    }
    return { reste, maj, ids, deja };
  };

  // Choix préparés pour plusieurs tableaux d’un coup (une seule fenêtre), lus ensuite par P.fusionnerLignes
  P._fusionChoix = null;
  P.fusionPreparer = async function (lots, titre) {
    const cmps = lots.filter(x => x.rows && x.rows.length && S.schema.tables[x.t]).map(x => P.fusionComparer(x.t, x.rows));
    const ch = await P.fusionRevue(cmps, titre);
    if (!ch) { P._fusionChoix = null; return false; }
    P._fusionChoix = new Map(cmps.map(c => [c.t, { rows: c.rows, cmp: c, ch: ch.get(c.t) }]));
    return true;
  };
  P.fusionnerLignes = async function (t, rows) {
    let prep = P._fusionChoix && P._fusionChoix.get(t);
    if (prep && prep.rows !== rows && prep.rows.length !== rows.length) prep = null;
    if (prep) { P._fusionChoix.delete(t); const cmp = Object.assign({}, prep.cmp, { rows }); return P.fusionAppliquer(cmp, prep.ch); }
    const cmp = P.fusionComparer(t, rows);
    const ch = await P.fusionRevue([cmp], 'Vérifier la fusion · ' + nomT(t));
    if (!ch) return { reste: [], maj: 0, ids: rows.map(() => null), deja: 0, annule: true };
    return P.fusionAppliquer(cmp, ch.get(t));
  };

  // Ancien import Excel (Données et sauvegardes) : une seule fenêtre pour tous les tableaux
  const I = G.Importer;
  if (I && I.fusionDb) {
    const fz0 = I.fusionDb;
    I.fusionDb = async function (data) {
      const lots = Object.keys(data).filter(t => t !== '_params' && t !== 'listes' && t !== 'factures_paiements' && S.schema.tables[t] && Array.isArray(data[t]) && data[t].length)
        .map(t => ({ t, rows: t === 'factures' ? data[t].map(f => { const o = Object.assign({}, f); delete o._ref; return o; }) : data[t] }));
      if (!(await P.fusionPreparer(lots, 'Vérifier la fusion du fichier Excel'))) throw new Error('Fusion annulée : rien n’a été changé.');
      // les lignes de factures sont recopiées par fusionDb : on garde les choix par position
      const f = P._fusionChoix && P._fusionChoix.get('factures'); if (f) f.rows = null;
      try { return await fz0.apply(this, arguments); } finally { P._fusionChoix = null; }
    };
  }

  // ---------- Fusion d’une base complète (export .json, base d’un poste relié) ----------
  const propre = (t, row) => { const o = {}; for (const c of Object.keys(S.schema.tables[t])) if (row[c] !== undefined) o[c] = row[c]; return o; };
  const LIEES = ['factures_paiements', 'pieces_jointes'];
  P.fusionnerBase = async function (tables) {
    const rapport = [];
    const maps = {};
    const ordre = Object.keys(tables).filter(t => S.schema.tables[t] && !LIEES.includes(t));
    // 1. paramètres : on garde ceux du logiciel, on ajoute ceux qui manquent
    // 2. autres tableaux : comparaison et fenêtre de choix
    const cmps = ordre.filter(t => t !== 'parametres').map(t => P.fusionComparer(t, tables[t].map(r => propre(t, r))));
    const ch = await P.fusionRevue(cmps, 'Vérifier la fusion des données');
    if (!ch) { const e = new Error('Fusion annulée : rien n’a été changé.'); e.annule = true; throw e; }
    const ops = [], suivi = [];
    if (tables.parametres) {
      maps.parametres = new Map(); let ajout = 0, deja = 0;
      const have = new Map(S.all('parametres').map(p => [p.cle, p]));
      for (const r of tables.parametres) { const ex = have.get(r.cle); if (ex) { deja++; maps.parametres.set(r.id, ex.id); continue; } have.set(r.cle, r); ops.push({ op: 'insert', table: 'parametres', row: propre('parametres', r) }); suivi.push(['parametres', r]); ajout++; }
      rapport.push({ table: 'parametres', ajout, deja, maj: 0 });
    }
    for (const c of cmps) {
      const t = c.t, c0 = tables[t]; maps[t] = new Map();
      const choix = ch.get(t) || [];
      let ajout = 0, deja = 0, maj = 0;
      for (const it of c.items) {
        const r = c.rows[it.i], r0 = c0[it.i], d = choix[it.i] || defaut(it);
        if (it.etat === 'identique' || d === 'identique' || d === 'garder') { deja++; if (it.ex) maps[t].set(r0.id, it.ex.id); continue; }
        if (it.etat === 'nouvelle' && d === 'ignorer') continue;
        if (it.etat === 'modifiee' && d === 'remplacer') {
          const p = {}; for (const k of it.diffs) if (!vide(r[k])) p[k] = r[k];
          if (Object.keys(p).length) { ops.push({ op: 'update', table: t, id: it.ex.id, row: p }); suivi.push(null); Object.assign(it.ex, p); maj++; }
          maps[t].set(r0.id, it.ex.id); continue;
        }
        ops.push({ op: 'insert', table: t, row: r }); suivi.push([t, r0]); ajout++;
      }
      rapport.push({ table: t, ajout, deja, maj });
    }
    const envoyer = async (ops1, suivi1) => {
      if (!ops1.length) return;
      const res = await API.call({ op: 'batch', ops: ops1 });
      suivi1.forEach((s, i) => {
        if (!s) return;
        const [t, r0] = s; const id = res.results[i].id;
        if (r0.id !== undefined) maps[t].set(r0.id, id);
        const o = {}; for (const c of Object.keys(S.schema.tables[t])) o[c] = null;
        S.tables[t].push(Object.assign(o, propre(t, r0), { id }));
      });
    };
    await envoyer(ops, suivi);
    // 3. tableaux liés (paiements, pièces jointes) : ids recalés, lignes identiques ignorées
    const ops2 = [], suivi2 = [];
    for (const t of LIEES.filter(x => tables[x] && S.schema.tables[x])) {
      maps[t] = new Map(); let ajout = 0, deja = 0;
      const have = new Set(S.all(t).map(x => COLS(t).map(k => (vide(x[k]) ? '' : txt(x[k]))).join('\u0001')));
      for (const r0 of tables[t]) {
        const r = propre(t, r0);
        if (t === 'factures_paiements' && !vide(r.facture_id)) { const m = maps.factures && maps.factures.get(r.facture_id); if (m === undefined) continue; r.facture_id = m; }
        if (t === 'pieces_jointes') { const m = maps[r.table_name] && maps[r.table_name].get(r.row_id); if (m === undefined) continue; r.row_id = m; }
        const k = COLS(t).map(c => (vide(r[c]) ? '' : txt(r[c]))).join('\u0001');
        if (have.has(k)) { deja++; continue; }
        have.add(k); ops2.push({ op: 'insert', table: t, row: r }); suivi2.push([t, Object.assign({}, r0, r)]); ajout++;
      }
      rapport.push({ table: t, ajout, deja, maj: 0 });
    }
    await envoyer(ops2, suivi2);
    S.changed('*');
    return rapport;
  };
})(window);

// v65 (05/11) : page « Partage réseau » modernisée autour de l’utilisateur connecté.
// En haut : l’état du partage en grand ; puis « Ta session » (qui est connecté, sur quelle base, changer d’utilisateur,
// relire les données) ; puis « Qui travaille sur la base » (PC admin et postes reliés, en ligne ou non, actualisé seul).
// Les réglages (activer, se connecter, adresse IP) restent dessous, dans « Réglages du partage ».
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const esc = U.esc;
  const initiales = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase() || '?';
  const heure = s => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/\d{4} (\d{2}):(\d{2})/); if (!m) return s || ''; const auj = U.fmtDate(U.iso(U.todayReal())); return (String(s).startsWith(auj.slice(0, 10)) ? '' : m[1] + '/' + m[2] + ' ') + m[3] + 'h' + m[4]; };
  const roleTxt = r => (r === 'admin' ? 'Administrateur' : r ? 'Utilisateur' : 'Sans compte');
  const rsPage0 = P.reseau;
  P.reseau = function (el) {
    P.head(el, 'Partage réseau', 'Qui est connecté, à quelle base, et le partage de la base entre les PC du bureau.');
    const hero = P.section(el, 'rs-hero rs-h-wait');
    hero.innerHTML = `<div class="rs-h-ic">${UI.lu('network')}</div><div class="rs-h-t"><b>Lecture de l’état du réseau…</b></div>`;
    const grid = P.section(el, 'rs-cols');
    const ses = document.createElement('div'); ses.className = 'card rs-ses'; grid.appendChild(ses);
    const qui = document.createElement('div'); qui.className = 'card rs-qui'; grid.appendChild(qui);
    const sess = App.session || {};
    const moi = sess.user || String((document.getElementById('user') || {}).textContent || S.param('utilisateur', '') || '').split(',')[0].trim();
    ses.innerHTML = `<h2>Ta session</h2><div class="rs-me"><span class="rs-avt big">${esc(initiales(moi || 'Moi'))}</span><div><b>${esc(moi || 'Ce PC')}</b><span class="pill ${sess.role === 'admin' ? 'red' : 'blue'}">${esc(roleTxt(sess.role))}</span><small class="rs-base">…</small></div></div>
      <div class="rs-acts"><button class="btn" data-rs-user>${UI.lu('log-out')} Changer d’utilisateur</button><button class="btn" data-rs-relire>${UI.lu('refresh-cw')} Relire les données</button></div>
      <p class="help">${sess.role === 'admin' ? 'Tu as l’accès complet : partage, réglages et pages réservées.' : 'Les pages et les actions réservées demandent le mot de passe administrateur.'}</p>`;
    ses.querySelector('[data-rs-user]').onclick = () => (App.deconnexion ? App.deconnexion() : App.lock && App.lock());
    ses.querySelector('[data-rs-relire]').onclick = async () => { try { App.busy && App.busy(true, 'Lecture des données…'); await S.load(); App.busy && App.busy(false); App.render(); UI.toast('Données relues', 'ok'); } catch (e) { App.busy && App.busy(false); UI.toast(e.message || String(e), 'err'); } };
    qui.innerHTML = '<h2>Qui travaille sur la base</h2><div class="rs-list"><p class="muted">Lecture…</p></div>';
    // réglages existants (activer, se connecter, adresse IP) puis pages réservées
    const avant = el.children.length;
    P.cardReseau(el);
    const reg = el.children[avant]; if (reg) { const h = reg.querySelector('h2'); if (h) h.textContent = 'Réglages du partage'; reg.classList.add('rs-reg'); }
    P.cardAcces(el);
    const clic = sel => { const b = el.querySelector(sel); if (b) b.click(); else if (reg) reg.scrollIntoView({ behavior: 'smooth' }); };

    const remplirListe = async () => {
      if (!document.body.contains(qui)) return false;
      let r; try { r = await API.call({ op: 'reseauPostes' }); } catch (e) { qui.querySelector('.rs-list').innerHTML = `<p class="muted">${esc(e.message || String(e))}</p>`; return true; }
      const L1 = (r && r.postes) || [];
      const enL = L1.filter(x => x.actif).length;
      qui.querySelector('h2').innerHTML = `Qui travaille sur la base <span class="pill green">${enL} en ligne</span>`;
      qui.querySelector('.rs-list').innerHTML = L1.length ? L1.map(x => `<div class="rs-p ${x.actif ? 'on' : ''} ${x.moi ? 'moi' : ''}"><span class="rs-avt">${esc(initiales(x.user || x.poste))}</span>
        <div class="rs-pi"><b>${esc(x.user || (x.moi && moi) || (x.principal ? 'PC admin' : '(sans compte)'))}${x.moi ? ' <small>(toi)</small>' : ''}</b><small>${esc(x.poste || '')}${x.principal ? ' · PC admin, garde la base' : x.adresse ? ' · ' + esc(x.adresse) : ''}${x.role ? ' · ' + esc(roleTxt(x.role)) : ''}</small></div>
        <div class="rs-ps"><span class="rs-dot"></span>${x.actif ? 'en ligne' : 'vu à ' + esc(heure(x.vu))}${x.depuis ? `<small>depuis ${esc(heure(x.depuis))}</small>` : ''}</div></div>`).join('') : '<p class="muted">Personne d’autre n’est relié pour le moment.</p>';
      return true;
    };

    (async () => {
      let i; try { i = await API.call({ op: 'reseauInfo' }); } catch (e) { i = { mode: 'seul' }; }
      const hors = document.body.classList.contains('hors-ligne');
      const mode = i.mode || 'seul';
      const ip = (i.ipFixe || (i.adresses || [])[0] || '');
      let cls, ic, titre, sous, btns;
      if (mode === 'principal') { cls = 'rs-h-ok'; ic = 'database'; titre = 'Ce PC partage la base'; sous = `Les autres PC du bureau s’y connectent${ip ? ' · adresse ' + esc(ip) : ''}${i.port ? ' · port ' + esc(i.port) : ''}`; btns = `<button class="btn" data-h="guide">${UI.lu('circle-help')} Guide</button><button class="btn" data-h="reg">${UI.lu('settings')} Réglages du partage</button>`; }
      else if (mode === 'relie' && !hors) { cls = 'rs-h-ok rs-h-bleu'; ic = 'network'; titre = 'Connecté au PC admin' + (i.serveur ? ' (' + esc(i.serveur) + ')' : ''); sous = 'Tu travailles sur la base principale : tes changements sont vus par tous en quelques secondes.'; btns = `<button class="btn" data-h="reg">${UI.lu('settings')} Réglages du partage</button>`; }
      else if (mode === 'relie') { cls = 'rs-h-ko'; ic = 'triangle-alert'; titre = 'PC admin injoignable'; sous = 'Vérifie que le PC admin est allumé et que le logiciel y est ouvert, puis réessaie.'; btns = `<button class="btn primary" data-h="retry">${UI.lu('refresh-cw')} Réessayer</button><button class="btn" data-h="reg">${UI.lu('settings')} Réglages</button>`; }
      else { cls = 'rs-h-seul'; ic = 'monitor'; titre = 'Ce PC travaille seul'; sous = 'La base est sur ce PC et n’est pas partagée.'; btns = `<button class="btn primary" data-h="on">${UI.lu('network')} Partager cette base</button><button class="btn" data-h="find">${UI.lu('search')} Se connecter à un PC admin</button>`; }
      hero.className = 'section rs-hero ' + cls;
      hero.innerHTML = `<div class="rs-h-ic">${UI.lu(ic) || UI.lu('network')}</div><div class="rs-h-t"><b>${titre}</b><span>${sous}</span>${i.version ? `<small>Version ${esc(String(i.version).split(' ')[0])}${i.poste ? ' · ce PC : ' + esc(i.poste) : ''}</small>` : ''}</div><div class="rs-h-b">${btns}</div>`;
      hero.querySelectorAll('[data-h]').forEach(b => b.onclick = () => {
        const h = b.dataset.h;
        if (h === 'reg') reg && reg.scrollIntoView({ behavior: 'smooth' });
        else if (h === 'guide') P.reseauGuide && P.reseauGuide();
        else if (h === 'retry') { P.reseauTour && P.reseauTour(); setTimeout(() => App.render(), 2500); }
        else if (h === 'on') clic('[data-rs-on]');
        else if (h === 'find') clic('[data-rs-find]');
      });
      const base = ses.querySelector('.rs-base');
      if (base) base.textContent = mode === 'relie' ? 'Base du PC admin' + (i.serveur ? ' (' + i.serveur + ')' : '') : mode === 'principal' ? 'Base de ce PC, partagée' : 'Base de ce PC';
      if (mode === 'seul') { qui.querySelector('.rs-list').innerHTML = '<p class="muted">Partage non activé : seul ce PC utilise la base.</p>'; return; }
      await remplirListe();
      const tick = async () => { if (await remplirListe()) setTimeout(tick, 15000); };
      setTimeout(tick, 15000);
    })();
  };
  P._reseauPageV63 = rsPage0;
})(window);
