// Version 30 (02/11/2026) : formules étendues (encres, EPI, parc, BC, primes de panier),
// constantes et variables ajoutées par l’utilisateur, Bons de commande avec la synthèse en premier et une carte par projet.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const nb = v => { const r = Math.round(v * 100) / 100; if (!(r % 1)) return U.fmtNum(r); const [e, d] = Math.abs(r).toFixed(2).split('.'); return (r < 0 ? '-' : '') + U.fmtNum(Number(e)) + ',' + d.replace(/0$/, ''); };

  // ================= 1. Nouveaux calculs dans le catalogue =================
  const NOUVEAUX = [
    { id: 'bc_montant_ligne', groupe: 'Bons de commande et devis', nom: 'Montant d’une ligne de bon de commande', def: 'arrondi(qte * pu)', vars: { qte: 'quantité', pu: 'prix unitaire' }, exemple: { qte: 3, pu: 12500 } },
    { id: 'panier_journee', groupe: 'Personnel (primes de panier)', nom: 'Journée comptée quand seules les heures sont saisies', def: 'si(heures > 0; si(heures < 5; 0,5; 1); 1)', vars: { heures: 'heures travaillées (0 si vide)' }, exemple: { heures: 4 }, aide: '1 = journée, 0,5 = demi-journée.' },
    { id: 'encres_stock', groupe: 'Encres et imprimantes', nom: 'Stock d’une cartouche', def: 'initial + entrees - sorties', vars: { initial: 'stock de départ', entrees: 'total des entrées', sorties: 'total des sorties' }, exemple: { initial: 4, entrees: 6, sorties: 5 } },
    { id: 'encres_conso_mois', groupe: 'Encres et imprimantes', nom: 'Consommation moyenne par mois', def: 'sorties_3mois / 3', vars: { sorties_3mois: 'cartouches sorties les 3 derniers mois' }, exemple: { sorties_3mois: 7 } },
    { id: 'encres_a_commander', groupe: 'Encres et imprimantes', nom: 'Cartouches à commander (stock bas ou rupture)', def: 'max(0; si(moy3 > 0; plafond(moy3 * couverture) + seuil; 2 * seuil) - stock)', vars: { moy3: 'consommation moyenne par mois', couverture: 'mois de stock voulus (réglage)', seuil: 'seuil d’alerte', stock: 'stock actuel' }, exemple: { moy3: 2.3, couverture: 2, seuil: 2, stock: 1 } },
    { id: 'encres_valeur', groupe: 'Encres et imprimantes', nom: 'Valeur du stock d’une cartouche', def: 'stock * prix', vars: { stock: 'stock actuel', prix: 'prix unitaire' }, exemple: { stock: 3, prix: 45000 } },
    { id: 'imprimante_maint_jours', groupe: 'Encres et imprimantes', nom: 'Jours entre deux maintenances', def: 'periodicite', vars: { periodicite: 'périodicité de l’imprimante, sinon le réglage (90)' }, exemple: { periodicite: 90 } },
    { id: 'imprimante_maint_alerte', groupe: 'Encres et imprimantes', nom: 'Prévenir avant la maintenance (jours)', def: '15', vars: {}, exemple: {} },
    { id: 'parc_renouveler', groupe: 'Parc informatique', nom: 'Ordinateur à renouveler (1 = oui, 0 = non)', def: 'si(age >= age_max; 1; 0)', vars: { age: 'âge en années depuis la mise en service', age_max: 'âge de renouvellement (réglage)' }, exemple: { age: 6.2, age_max: 5 } },
    { id: 'epi_stock', groupe: 'EPI', nom: 'Stock d’un article EPI', def: 'initial + entrees - dotations - sorties', vars: { initial: 'stock de l’inventaire', entrees: 'entrées', dotations: 'pièces remises par les fiches de dotation', sorties: 'autres sorties' }, exemple: { initial: 10, entrees: 5, dotations: 6, sorties: 1 } },
    { id: 'epi_a_commander', groupe: 'EPI', nom: 'EPI à commander (stock bas ou rupture)', def: 'max(0; 2 * seuil - stock)', vars: { seuil: 'seuil d’alerte', stock: 'stock actuel' }, exemple: { seuil: 3, stock: 1 } }
  ];
  for (const d of NOUVEAUX) if (!L.FORMULES.some(x => x.id === d.id)) L.FORMULES.push(d);

  // ================= 2. Constantes et variables de l’utilisateur =================
  // Constante = un nombre fixe (ex. taux_tva = 19,25). Variable = une formule calculée à partir des autres noms.
  const FCT = ['min', 'max', 'abs', 'arrondi', 'round', 'plancher', 'floor', 'plafond', 'ceil', 'si', 'if'];
  const lireNoms = () => { try { const a = JSON.parse(S.param('formules_noms', '[]') || '[]'); return Array.isArray(a) ? a.filter(x => x && x.nom) : []; } catch (e) { return []; } };
  const ecrireNoms = a => S.setParams([['formules_noms', JSON.stringify(a), 'Constantes et variables ajoutées']]);
  L.formuleNomsPerso = lireNoms;
  const cst0 = L.formuleConstantes;
  let dedans = false, cache = null, cacheT = 0, cacheK = '';
  // Calcule les noms ajoutés, dans l’ordre de la liste (une variable peut utiliser celles du dessus)
  function calculerNoms(base) {
    const a = lireNoms(), res = {}, erreurs = {};
    if (!a.length) return { res, erreurs };
    const valeurs = {}; for (const k in base) valeurs[k] = base[k].v;
    if (a.some(x => x.type === 'Variable') && L.formuleVariables) { const v = L.formuleVariables(); for (const k in v) if (!(k in valeurs)) valeurs[k] = v[k].v; }
    for (const x of a) {
      const k = String(x.nom).toLowerCase();
      let v = 0;
      if (x.type === 'Variable') {
        try { v = L.formuleCalc(x.expr, valeurs, { vars: Object.fromEntries(Object.keys(valeurs).map(n => [n, n])) }); if (!isFinite(v)) v = 0; }
        catch (e) { erreurs[k] = e.message; v = 0; }
      } else v = U.num(String(x.valeur ?? '').replace(',', '.')) ?? 0;
      valeurs[k] = v;
      res[k] = { v, lib: (x.lib || x.nom) + (x.type === 'Variable' ? ' (ma variable)' : ' (ma constante)'), perso: true };
    }
    return { res, erreurs };
  }
  L.formuleConstantes = function () {
    const o = cst0.apply(this, arguments);
    if (dedans) return o;
    const k = S.param('formules_noms', '') || '';
    if (!k || k === '[]') return o;
    if (cache && cacheK === k && Date.now() - cacheT < 400) return Object.assign({}, o, cache);
    dedans = true;
    try { cache = calculerNoms(o).res; cacheK = k; cacheT = Date.now(); } finally { dedans = false; }
    return Object.assign({}, o, cache);
  };
  const nomsPris = (sauf) => {
    dedans = true;
    let o = {};
    try { o = Object.assign({}, cst0(), L.formuleVariables ? L.formuleVariables() : {}); } finally { dedans = false; }
    for (const d of L.FORMULES) for (const v of Object.keys(d.vars || {})) if (!(v in o)) o[v] = { lib: 'variable de « ' + d.nom + ' »', propre: true };
    lireNoms().forEach(x => { if (String(x.nom).toLowerCase() !== sauf) o[String(x.nom).toLowerCase()] = { lib: x.lib || x.nom, perso: true }; });
    return o;
  };
  P.formuleNomEditer = async function (i) {
    const a = lireNoms(), x = i === undefined ? { nom: '', type: 'Constante', valeur: '', expr: '', lib: '' } : a[i];
    const avant = i === undefined ? null : String(x.nom).toLowerCase();
    const v = await UI.modal(i === undefined ? 'Ajouter une constante ou une variable' : 'Modifier ' + x.nom, UI.formHtml([
      { key: 'type', label: 'Type', type: 'select', options: ['Constante', 'Variable'], value: x.type || 'Constante', help: 'Constante = un nombre fixe. Variable = une formule calculée par le logiciel.' },
      { key: 'nom', label: 'Nom à écrire dans les formules', value: x.nom, required: true, help: 'Minuscules, chiffres et _ seulement, sans espace. Exemple : taux_tva' },
      { key: 'valeur', label: 'Valeur (constante)', value: x.valeur ?? '', help: 'Exemple : 19,25' },
      { key: 'expr', label: 'Formule (variable)', value: x.expr || '', help: 'Exemple : dotations_mois - coupons_mois. Tous les noms de la page sont permis.' },
      { key: 'lib', label: 'Description', value: x.lib || '', help: 'Ce que représente ce nombre' }
    ]) + '<p class="fx-o" data-res></p>', [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => verifier(ov) }], {
      onOpen: ov => {
        const t = ov.querySelector('[name="type"]'), ex = ov.querySelector('[name="expr"]');
        ex.style.fontFamily = 'Consolas, monospace';
        const vis = () => { const c = t.value === 'Constante'; ov.querySelector('[name="valeur"]').closest('.fld').style.display = c ? '' : 'none'; ex.closest('.fld').style.display = c ? 'none' : ''; verifier(ov); };
        t.onchange = vis; ov.querySelectorAll('input').forEach(n => n.addEventListener('input', () => verifier(ov)));
        vis();
      }
    });
    function verifier(ov) {
      const out = ov.querySelector('[data-res]'), get = n => ov.querySelector('[name="' + n + '"]').value.trim();
      const nom = get('nom').toLowerCase(), type = get('type');
      const ko = m => { out.className = 'fx-o err'; out.textContent = m; return false; };
      if (!nom) return ko('Donne un nom.');
      if (!/^[a-z_][a-z0-9_]*$/.test(nom)) return ko('Le nom ne doit contenir que des minuscules sans accent, des chiffres et _ (pas d’espace).');
      if (FCT.includes(nom)) return ko('« ' + nom + ' » est le nom d’une fonction.');
      const pris = nomsPris(avant);
      if (pris[nom]) return ko('« ' + nom + ' » existe déjà : ' + pris[nom].lib + '.');
      if (type === 'Constante') {
        const n = U.num(get('valeur').replace(',', '.'));
        if (n === null) return ko('Écris un nombre, par exemple 19,25.');
        out.className = 'fx-o ok'; out.textContent = 'Valeur : ' + nb(n); return true;
      }
      const e = get('expr'); if (!e) return ko('Écris la formule de la variable.');
      // Une variable peut utiliser les noms au-dessus d’elle dans la liste
      const vals = {}; for (const [k, o] of Object.entries(pris)) if (!o.propre) vals[k] = 0;
      try {
        const tout = L.formuleConstantes(); dedans = true;
        let vv = {}; try { vv = L.formuleVariables ? L.formuleVariables() : {}; } finally { dedans = false; }
        for (const k in tout) vals[k] = tout[k].v; for (const k in vv) vals[k] = vv[k].v;
        const r = L.formuleCalc(e, vals, { vars: Object.fromEntries(Object.keys(vals).map(n => [n, n])) });
        out.className = 'fx-o ok'; out.textContent = 'Résultat actuel : ' + nb(r); return true;
      } catch (err) { return ko(err.message); }
    }
    if (!v) return;
    const n = { type: v.type, nom: v.nom.trim().toLowerCase(), valeur: v.type === 'Constante' ? String(v.valeur).trim() : '', expr: v.type === 'Variable' ? v.expr.trim() : '', lib: (v.lib || '').trim() };
    if (i === undefined) a.push(n); else a[i] = n;
    await ecrireNoms(a); cache = null;
    UI.toast((n.type === 'Constante' ? 'Constante' : 'Variable') + ' « ' + n.nom + ' » enregistrée. Elle sert dans toutes les formules.', 'ok');
    App.render();
  };
  P.cardMesNoms = function (el) {
    const a = lireNoms();
    let calc = {}; try { dedans = true; calc = calculerNoms(cst0()); } catch (e) { calc = { res: {}, erreurs: {} }; } finally { dedans = false; }
    const box = P.card(el, 'Mes constantes et variables');
    box.innerHTML = `<p class="help">Ajoute tes propres noms pour les calculs. Une <b>constante</b> est un nombre fixe (ex. <code>taux_tva</code> = 19,25). Une <b>variable</b> est calculée par une formule (ex. <code>reste_dotation</code> = <code>dotations_mois - coupons_mois</code>). Ces noms servent ensuite dans <b>toutes les formules</b> de cette page et dans « Mes formules ». Une variable peut utiliser celles placées au-dessus d’elle.</p>
      ${a.length ? `<table class="evlist"><thead><tr><th>Nom</th><th>Type</th><th>Valeur ou formule</th><th class="num">Résultat</th><th>Description</th><th></th></tr></thead><tbody>${a.map((x, i) => { const k = String(x.nom).toLowerCase(), r = calc.res[k], er = calc.erreurs[k]; return `<tr><td><code>${esc(x.nom)}</code></td><td>${esc(x.type)}</td><td>${x.type === 'Variable' ? `<code>${esc(x.expr)}</code>` : esc(x.valeur)}</td><td class="num">${er ? `<span class="redtext" title="${esc(er)}">erreur</span>` : (r ? nb(r.v) : '')}</td><td>${esc(x.lib || '')}</td><td class="nowrap"><button class="btn sm" data-up="${i}" ${i ? '' : 'disabled'} title="Monter">↑</button> <button class="btn sm" data-ed="${i}">Modifier</button> <button class="btn sm" data-rm="${i}">Supprimer</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">Aucune constante ni variable ajoutée pour l’instant.</p>'}
      <div class="toolbar"><button class="btn primary" data-add>${UI.lu('plus')} Ajouter une constante ou une variable</button></div>`;
    box.querySelector('[data-add]').onclick = () => P.formuleNomEditer();
    box.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => P.formuleNomEditer(Number(b.dataset.ed)));
    box.querySelectorAll('[data-up]').forEach(b => b.onclick = async () => { const i = Number(b.dataset.up); if (!i) return; [a[i - 1], a[i]] = [a[i], a[i - 1]]; await ecrireNoms(a); cache = null; App.render(); });
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      const i = Number(b.dataset.rm), nom = String(a[i].nom).toLowerCase();
      const utilise = L.FORMULES.filter(d => new RegExp('\\b' + nom + '\\b').test(L.formuleTexte(d.id))).map(d => d.nom).concat(a.filter((x, j) => j !== i && x.type === 'Variable' && new RegExp('\\b' + nom + '\\b').test(x.expr)).map(x => x.nom));
      if (!(await UI.confirm('Supprimer « ' + a[i].nom + ' »', utilise.length ? 'Ce nom sert dans : ' + utilise.join(', ') + '. Ces calculs reviendront à leur calcul d’origine tant qu’ils ne sont pas corrigés. Supprimer quand même ?' : 'Supprimer ce nom ?'))) return;
      a.splice(i, 1); await ecrireNoms(a); cache = null; App.render();
    });
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    if (P.paramTab !== 'fx' || !el.querySelector('.param-tabs')) return;
    const tmp = document.createElement('div'); P.cardMesNoms(tmp);
    const c = tmp.firstElementChild;
    const fx = [...el.querySelectorAll('.card')].find(x => /Formules et calculs/.test((x.querySelector('h2') || {}).textContent || ''));
    if (fx) fx.before(c); else el.appendChild(c);
  };

  // ================= 3. Bons de commande : synthèse en premier, une carte par projet =================
  const ETATS = [['eies', 'EIES', 'fEies'], ['pb', 'Permis', 'fPb'], ['eval', 'Éval. site', 'fEval'], ['ai', 'Autor. impl.', 'fAi']];
  const ieq = (a, b) => String(a || '').trim().toLowerCase() === String(b).toLowerCase();
  const etatVolet = (o, k, fk) => {
    const r = o.row;
    if (o[fk] === 'Facturé') return ['Facturé', 'ok'];
    if (/vérifier/i.test(String(r[k + '_num'] || ''))) return ['N° à vérifier', 'warn'];
    if (ieq(r[k + '_bc'], 'Oui')) return ['BC reçu, à facturer', 'info'];
    if (/tradex/i.test(String(r[k + '_bc'] || ''))) return ['Par TRADEX', 'grey'];
    if (ieq(r[k + '_bc'], 'Non')) return ['Pas de BC', 'bad'];
    return ['—', 'none'];
  };
  const RANG = { 'À VÉRIFIER': 0, 'à facturer': 1, 'à jour': 2, OK: 3 };
  P.bcFiltre = P.bcFiltre || 'tous';
  function cartesProjets(C) {
    const L1 = C.bc.filter(o => !U.isBlank(o.row.projet)).sort((a, b) => (RANG[a.situation] ?? 9) - (RANG[b.situation] ?? 9) || String(a.row.projet).localeCompare(String(b.row.projet), 'fr'));
    const filtres = [['tous', 'Tous', L1.length], ['À VÉRIFIER', 'À vérifier', L1.filter(o => o.situation === 'À VÉRIFIER').length], ['à facturer', 'À facturer', L1.filter(o => o.situation === 'à facturer').length], ['à jour', 'À jour', L1.filter(o => o.situation === 'à jour' || o.situation === 'OK').length]];
    const vis = L1.filter(o => P.bcFiltre === 'tous' || o.situation === P.bcFiltre || (P.bcFiltre === 'à jour' && o.situation === 'OK'));
    return `<details class="bcp-det2" ${P.bcCartesOuvert ? 'open' : ''}><summary><span class="bcp-t">Carte de chaque projet</span> <span class="bcp-nb">${L1.length} projet(s)</span><span class="bcp-ind">${P.bcCartesOuvert ? 'Replier' : 'Dérouler'}</span></summary><div class="bcp-h"><div class="bcp-f">${filtres.map(([k, l, n]) => `<button class="chip ${P.bcFiltre === k ? 'on' : ''}" data-bcf="${esc(k)}">${esc(l)} <b>${n}</b></button>`).join('')}</div></div>
      <div class="bcp-g">${vis.map(o => `<button class="bcp-c s-${o.situation === 'À VÉRIFIER' ? 'warn' : o.situation === 'à facturer' ? 'info' : 'ok'}" data-bcp="${o.id}" title="${o.projetId ? 'Ouvrir la fiche du projet' : 'Aller à la ligne du tableau'}">
        <span class="bcp-n">${esc(o.row.projet)}</span>
        <span class="bcp-s">${esc(o.situation || '')}</span>
        <span class="bcp-v">${ETATS.map(([k, l, fk]) => { const [t, c] = etatVolet(o, k, fk); return `<span class="bcp-e e-${c}"><i>${esc(l)}</i>${esc(t)}</span>`; }).join('')}</span>
        <span class="bcp-k"><span><b>${o.recus || 0}</b>/4 BC</span><span><b>${o.factures || 0}</b> facturé(s)</span><span><b>${o.reste ? f(o.reste) : '0'}</b> FCFA à facturer</span></span>
        ${o.dansProjets ? '' : '<span class="bcp-w">Pas dans Études & Projets</span>'}
      </button>`).join('') || '<p class="muted">Aucun projet pour ce filtre.</p>'}</div></details>`;
  }
  function cartesPrestations(C) {
    const t = C.bcSummary || [];
    return `<div class="bcp-ks">${t.map((r, i) => `<button class="bcp-kc" data-bck="${i}"><span class="l">${esc(r.nom)}</span><b>${r.recus}</b><span class="s">BC reçus</span><span class="d"><em class="${r.aVerifier ? 't-o' : ''}">${r.aVerifier} à vérifier</em> · <em>${r.aFacturer} à facturer</em> · <em class="${r.sansBc ? 't-r' : ''}">${r.sansBc} sans BC</em></span><span class="m">${f(r.montant) || 0} FCFA à facturer</span></button>`).join('')}</div>`;
  }
  // Bouton « Nouveau projet » en haut de Bons de commande : crée la ligne BC et la ligne dans Études & Projets.
  P.bcNouveauProjet = async function () {
    if (P.estUtilisateur && P.estUtilisateur() && !(await P.demanderAdmin('Créer un projet'))) return;
    const v = await UI.modal('Nouveau projet', UI.formHtml([
      { key: 'nom', label: 'Nom du projet', type: 'text', required: true, help: 'Le projet est ajouté dans Bons de commande et dans Études & Projets.' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Créer le projet', value: 'form', primary: true }]);
    const nom = String((v && v.nom) || '').trim();
    if (!nom) return;
    const deja = S.all('bons_commande').find(r => U.norm(r.projet || '') === U.norm(nom));
    if (deja) { UI.toast('Ce projet existe déjà dans les bons de commande', 'info'); UI.highlight = { table: 'bons_commande', id: deja.id, scroll: true }; App.render(); return; }
    const r = await S.insert('bons_commande', { projet: nom, ordre: S.all('bons_commande').length + 1 });
    if (!S.all('projets').some(x => U.norm(x.nom) === U.norm(nom))) await S.insert('projets', { nom, ordre: S.all('projets').length + 1 });
    UI.toast('Projet « ' + nom + ' » créé', 'ok');
    P.bcCartesOuvert = true; P.bcFiltre = 'tous';
    UI.highlight = { table: 'bons_commande', id: r && r.id, scroll: true };
    if (App.page === 'bc') App.render(); else App.go('bc');
  };
  // « Nouveau projet » fait la même chose que le bouton « Ajouter » du tableau « Devis et bons de commande »
  P.bcAjouterCommeTableau = function () {
    const add = document.querySelector('.grid-wrap[data-grid="bc"] [data-add]');
    if (add) { add.scrollIntoView({ block: 'center', behavior: 'smooth' }); add.click(); return; }
    P.bcNouveauProjet();
  };
  const bc0 = P.bc;
  P.bc = function (el, C) {
    bc0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('.bc-np')) {
      const b = document.createElement('button'); b.className = 'btn primary bc-np';
      b.innerHTML = UI.lu('plus') + ' Nouveau projet'; b.onclick = () => P.bcAjouterCommeTableau();
      hb.prepend(b);
    }
    if (P.bcTab === 'devis') return;
    const card = el.querySelector('#bc-synthese') || [...el.querySelectorAll('.card')].find(c => /Synthèse par prestation/.test((c.querySelector('h2') || {}).textContent || ''));
    if (!card) return;
    const bar = el.querySelector('.section.tabs'), head = el.querySelector('.page-head');
    (bar || head) ? (bar || head).after(card) : el.prepend(card);
    card.classList.add('bc-syn');
    const corps = card.querySelector('.card-b') || card;
    const tableau = corps.querySelector('.grid-scroll');
    const k = document.createElement('div'); k.innerHTML = cartesPrestations(C);
    if (tableau) tableau.before(k.firstElementChild); else corps.prepend(k.firstElementChild);
    const det = document.createElement('details'); det.className = 'bcp-det2 bcp-syn';
    if (P.bcSynOuvert) det.open = true;
    det.innerHTML = `<summary><span class="bcp-t">Tableau de la synthèse</span> <span class="bcp-nb">${(C.bcSummary || []).length} prestation(s)</span><span class="bcp-ind">${P.bcSynOuvert ? 'Replier' : 'Dérouler'}</span></summary>`;
    det.addEventListener('toggle', () => { P.bcSynOuvert = det.open; const i = det.querySelector('.bcp-ind'); if (i) i.textContent = det.open ? 'Replier' : 'Dérouler'; });
    if (tableau) { tableau.before(det); det.appendChild(tableau); }
    const p = document.createElement('div'); p.className = 'bcp-wrap'; p.innerHTML = cartesProjets(C);
    corps.appendChild(p);
    const d2 = p.querySelector('.bcp-det2');
    if (d2) d2.addEventListener('toggle', () => { P.bcCartesOuvert = d2.open; const i = d2.querySelector('.bcp-ind'); if (i) i.textContent = d2.open ? 'Replier' : 'Dérouler'; });
    corps.querySelectorAll('[data-bcf]').forEach(b => b.onclick = () => { P.bcFiltre = b.dataset.bcf; P.bcCartesOuvert = true; App.render(); });
    corps.querySelectorAll('[data-bcp]').forEach(b => b.onclick = () => {
      const o = C.bc.find(x => x.id === Number(b.dataset.bcp)); if (!o) return;
      if (o.projetId && P.ficheProjet) P.ficheProjet(o.projetId);
      else { UI.highlight = { table: 'bons_commande', id: o.id, scroll: true }; App.render(); }
    });
    corps.querySelectorAll('[data-bck]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.bck), r = C.bcSummary[i], kk = ETATS[i];
      const L1 = C.bc.filter(o => !U.isBlank(o.row.projet));
      UI.modal(r.nom + ' : situation par projet', `<table class="evlist"><thead><tr><th>Projet</th><th>État</th><th>N° de commande</th><th>Observation</th></tr></thead><tbody>${L1.map(o => { const [t, c] = etatVolet(o, kk[0], kk[2]); return `<tr><td><b>${esc(o.row.projet)}</b></td><td><span class="bcp-e e-${c}">${esc(t)}</span></td><td>${esc(o.row[kk[0] + '_num'] || '')}</td><td>${esc(o.row[kk[0] + '_obs'] || '')}</td></tr>`; }).join('')}</tbody></table>`, null, { wide: true });
    });
  };
})(window);
