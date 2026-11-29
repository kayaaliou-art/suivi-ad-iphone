// v83 (17/11) : délais et constantes réunis, date limite des besoins annuels, « Ma journée » à non, recherche.
// 1. Paramètres › onglet « Délais et échéances » : tous les délais du logiciel sur une seule page, rangés par domaine,
//    plus les échéances propres à chaque ligne (factures, engagements bancaires, tâches récurrentes, contrats).
// 2. Page « Constantes » (menu Système) : montants, taux, quantités, noms, signataires et références.
//    Les deux pages se remplissent seules : un réglage ajouté plus tard qui parle de délai ou de montant y apparaît.
// 3. Besoins annuels : date limite d’envoi de l’année suivante (réglage « besoins_an_limite_AAAA »), bouton
//    « Modifier la date » dans Achats.
// 4. « Ma journée » sur « non » par défaut (et une fois sur la base en service).
// Listes des clés : DELAIS et CONSTANTES ci-dessous.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI || !L) return;
  const esc = U.esc;
  const lire = (cle, d) => { try { const v = S.param(cle, d); return v === null || v === undefined ? d : String(v); } catch (e) { return d; } };
  const defDe = cle => { const p = (L.PARAMS || []).find(x => x.cle === cle); return p ? p.def : ''; };

  // ---------- 4. « Ma journée » sur « non » ----------
  { const p = (L.PARAMS || []).find(x => x.cle === 'ma_journee'); if (p) p.def = 'non'; }
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    const r = await ens0.apply(this, arguments);
    try {
      if (lire('ma_journee_non_fait', '') === '') {
        if (S.all('parametres').some(x => x.cle === 'ma_journee')) await S.setParamCalme('ma_journee', 'non', 'Accueil : liste « Ma journée » (oui / non)');
        await S.setParamCalme('ma_journee_non_fait', U.iso(U.todayReal()), 'Ma journée mise sur « non » le');
      }
    } catch (e) { console.warn('ma journée', e); }
    return r;
  };

  // ---------- 3. Besoins annuels : date limite de l’année suivante ----------
  const anCible = () => String(U.ymd(U.todayReal()).y + 1);
  const cleBesoins = an => 'besoins_an_limite_' + an;
  const limiteRegle = an => { const j = Number(lire('besoins_an_limite_jour', '15')) || 15, m = Number(lire('besoins_an_limite_mois', '11')) || 11; return (Number(an) - 1) + '-' + String(m).padStart(2, '0') + '-' + String(j).padStart(2, '0'); };
  try {
    const an = anCible();
    if (!L.PARAMS.some(x => x.cle === cleBesoins(an))) L.PARAMS.push({ cle: cleBesoins(an), libelle: 'Besoins annuels ' + an + ' : date limite d’envoi des états des besoins (vide = le ' + U.fmtDate(limiteRegle(an)) + ', jour et mois ci-dessous)', def: '', type: 'date', groupe: 'Achats' });
    ['besoins_an_limite_jour', 'besoins_an_limite_mois', 'besoins_an_rappel'].forEach(k => { const p = L.PARAMS.find(x => x.cle === k); if (p && (!p.groupe || p.groupe === 'Général')) p.groupe = 'Achats'; });
  } catch (e) { /* */ }
  const be0 = P.besoinsEcheance;
  if (be0) P.besoinsEcheance = function () {
    const E = be0.apply(this, arguments);
    try {
      const v = lire(cleBesoins(E.annee), '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
        const av = Number(lire('besoins_an_rappel', '10')) || 10, t = U.dn(U.iso(U.todayReal())), dl = U.dn(v);
        Object.assign(E, { limite: v, jours: dl - t, actif: t >= dl - av, retard: t > dl, choisie: true });
      }
    } catch (e) { /* */ }
    return E;
  };
  P.besoinsChoisirDate = async function () {
    const E = P.besoinsEcheance(), an = E.annee, v = lire(cleBesoins(an), '');
    const r = await UI.modal('Date limite des besoins annuels ' + an, `<p>Date limite d’envoi des états des besoins annuels <b>${esc(an)}</b> par les directions.</p>
      <div class="form"><label class="fld"><span>Date limite</span><input type="date" name="d" value="${esc(v || E.limite)}"></label></div>
      <p class="help">Le rappel arrive dans les urgences ${esc(lire('besoins_an_rappel', '10'))} jours avant (réglable dans Paramètres › Délais et échéances). Sans date choisie, la règle est le ${esc(U.fmtDate(limiteRegle(an)))}.</p>`,
      [{ label: 'Annuler', value: null }, ...(v ? [{ label: 'Revenir à la règle', value: 'regle' }] : []), { label: 'Enregistrer', value: 'form', primary: true }]);
    if (!r) return;
    const nv = r === 'regle' ? '' : String(r.d || '');
    if (nv && !/^\d{4}-\d{2}-\d{2}$/.test(nv)) { UI.toast('Date non valable', 'err'); return; }
    await S.setParam(cleBesoins(an), nv, 'Besoins annuels ' + an + ' : date limite d’envoi');
    UI.toast(nv ? 'Date limite des besoins ' + an + ' : ' + U.fmtDate(nv) : 'Date limite des besoins ' + an + ' : règle du ' + U.fmtDate(limiteRegle(an)), 'ok');
  };

  // ---------- 1 et 2. Listes des délais et des constantes ----------
  // [titre de la section, icône, page où ça sert, clés]
  const DELAIS = [
    ['Urgences et rappels', 'triangle-alert', 'urgences', ['jours_urgence', 'horizon', 'jours_renouv', 'jours_prep', 'jours_contrat', 'jours_facture', 'taches_avance']],
    ['Compte et documents du PDG', 'crown', 'pdg', ['relance_pdg', 'pdg_conf_delai', 'jours_docs_pdg']],
    ['Finances', 'wallet', 'factures', ['acf_premiere', 'acf_rappel']],
    ['Achats', 'shopping-cart', 'achats', [() => cleBesoins(anCible()), 'besoins_an_limite_jour', 'besoins_an_limite_mois', 'besoins_an_rappel', 'achats_delai_livraison', 'achats_rappel_livraison', 'achats_eval_jours']],
    ['Études et projets', 'folder-kanban', 'projets', ['jour_point', 'delai_pb', 'delai_ai', 'delai_eies', 'delai_eval', 'dossier_dort', 'relance_paiement', 'ep_actions_jours', 'syn_horizon']],
    ['Formations', 'graduation-cap', 'formations', ['formation_alerte_jours', 'formation_relance_paiement', 'formation_horizon']],
    ['Véhicules et carburant', 'car', 'parc', ['vidange_km', 'vidange_mois', 'vt_mois', 'jour_dotations', 'bsc_rappel_jours']],
    ['Personnel', 'users', 'personnel', ['panier_jour_coupure', 'epi_periodicite', 'epi_rappel']],
    ['Moyens généraux', 'wrench', 'maintenance', ['maint_alerte_jours', 'maint_relance_jours', 'maint_garantie_jours', 'maint_duree_vie', 'ext_verif_mois', 'ext_alerte_jours', 'ext_vie_ans', 'imprimantes_periodicite', 'encres_jour_rapport', 'info_age_renouv']],
    ['Devis', 'file-check', 'bc', ['devis_rappel_defaut']],
    ['Sécurité', 'lock', 'securite', ['verrou_minutes']]
  ];
  const CONSTANTES = [
    ['Tarifs et taux', 'wallet', 'bc', ['tarif_pb', 'tarif_ai', 'tarif_eies', 'tarif_eval', 'devis_tva', 'devis_transport_montant', 'devis_transport_libelle']],
    ['Achats et stock', 'shopping-cart', 'achats', ['achats_budget_mois', 'achats_seuil_fractionnement', 'encres_mois_couverture', 'date_inventaire', 'epi_stock_depuis', 'besoins_an_lignes', 'fdf_lignes']],
    ['Carburant', 'car', 'dotations', ['coupons_par_carnet', 'coupons_type_carnet', 'coupons_fournisseur']],
    ['Objectifs et seuils', 'chart-column', 'rapport', ['cible_perf', 'rapport_synthese_seuil', 'maint_seuil_cout', 'maint_pannes_an']],
    ['Noms et lieux', 'building-2', 'accueil', ['utilisateur', 'bc_lieu', 'devis_lieu', 'client_defaut', 'devis_client_defaut', 'formation_client_defaut']],
    ['Signataires et visas', 'pen-line', 'parametres', ['bc_signataire', 'bc_fonction', 'devis_signataire', 'devis_signataire_fonction', 'bsc_emetteur', 'bsc_emetteur_fonction', 'bsc_signataire', 'bsc_signataire_fonction', 'pdg_conf_signataire', 'pdg_conf_fonction', 'pdg_conf_dest', 'pdg_conf_copies', 'epi_visa3', 'dot_sig1', 'dot_sig2', 'dot_sig3', 'dot_sig4', 'fa_sig1', 'fa_sig2', 'pdg_sig1', 'pdg_sig2', 'vers_sig1', 'vers_sig2', 'besoins_an_visas', 'maint_visas']],
    ['Références et conditions', 'file-text', 'parametres', ['fdf_ref_demande', 'fdf_ref_transmission', 'fdf_version', 'bsc_numero', 'maint_prefixe', 'bc_avance', 'bc_reste']]
  ];
  // Un réglage ajouté plus tard est rangé seul : délai s’il parle de jours, mois, dates ; constante si c’est un montant ou un taux
  const EXCLUS = /^(design_|ma_journee|ep_|recherche_|rapport_|reseau_|fusion_|secu_|tableau_|annuaire_|syn_|visite_|aide_|attente_|ouverture_)/;
  const estDelai = p => /(\bjours?\b|délai|delai|rappel|date limite|tous les|\(mois\)|\(ans|années|échéance|avant|après|périodicité)/i.test(p.libelle || '') && /^(number|date|text)$/.test(p.type || 'text') && !/(oui \/ non)/i.test(p.libelle || '');
  const estConstante = p => /^(money|pct)$/.test(p.type || '');
  const cles = liste => liste.map(k => (typeof k === 'function' ? k() : k));
  const sections = genre => {
    const base = genre === 'delais' ? DELAIS : CONSTANTES;
    const pris = new Set([].concat(...DELAIS.map(s => cles(s[3])), ...CONSTANTES.map(s => cles(s[3]))));
    const out = base.map(([t, ic, page, k]) => ({ titre: t, icone: ic, page, cles: cles(k).filter(c => (L.PARAMS || []).some(p => p.cle === c)) }));
    const autres = (L.PARAMS || []).filter(p => !pris.has(p.cle) && !EXCLUS.test(p.cle) && p.libelle && (genre === 'delais' ? estDelai(p) : estConstante(p))).map(p => p.cle);
    if (autres.length) out.push({ titre: genre === 'delais' ? 'Autres délais' : 'Autres constantes', icone: 'sliders-horizontal', page: 'parametres', cles: autres });
    return out.filter(s => s.cles.length);
  };
  P.DELAIS_CLES = () => new Set([].concat(...sections('delais').map(s => s.cles)));
  P.CONSTANTES_CLES = () => new Set([].concat(...sections('constantes').map(s => s.cles)));

  // ---------- Échéances propres à chaque ligne ----------
  const LIGNES = [
    { titre: 'Factures du siège et du PDG', icone: 'receipt', page: 'factures', table: 'factures', nom: r => [r.fournisseur, r.ligne].filter(Boolean).join(' · '), champs: [['jour_limite', 'Payer avant le … de chaque mois', 'jour']] },
    { titre: 'Engagements bancaires', icone: 'landmark', page: 'versements', table: 'engagements_bancaires', nom: r => [r.banque, r.objet, r.beneficiaire].filter(Boolean).join(' · '), champs: [['jour_limite', 'Avant le … de chaque mois', 'jour']] },
    { titre: 'Tâches récurrentes', icone: 'repeat', page: 'taches', table: 'taches', nom: r => r.tache || '', champs: [['frequence', 'Fréquence', 'texte'], ['jour_limite', 'Jour limite', 'jour']] },
    { titre: 'Contrats et abonnements', icone: 'file-signature', page: 'contrats', table: 'contrats', nom: r => [r.objet, r.prestataire].filter(Boolean).join(' · '), champs: [['periodicite', 'Périodicité', 'texte'], ['preavis', 'Préavis (jours)', 'nombre']] }
  ];

  // ---------- Affichage commun ----------
  const ICO = n => (G.LUCIDE && G.LUCIDE[n] ? n : 'sliders-horizontal');
  const unite = p => {
    const l = String(p.libelle || '');
    if (p.type === 'date') return '';
    if (p.type === 'money' || /FCFA/.test(l)) return 'FCFA';
    if (p.type === 'pct') return '0,8 = 80 %';
    const m = l.match(/\((jours?|mois|ans|années|km|minutes|secondes|%|points)[^)]*\)/i); if (m) return m[1];
    if (/jours?\b/i.test(l)) return 'jours'; if (/\bmois\b/i.test(l)) return 'mois';
    return '';
  };
  const champParam = p => {
    const v = lire(p.cle, ''), d = p.def === undefined || p.def === null ? '' : String(p.def);
    const opts = Array.isArray(p.options) ? p.options : null;
    if (opts) return `<select data-k="${esc(p.cle)}">${opts.map(o => `<option ${String(v || d) === String(o) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (p.type === 'date') return `<input type="date" data-k="${esc(p.cle)}" value="${esc(v)}">`;
    const long = String(v || d).length > 26;
    return `<input type="text" data-k="${esc(p.cle)}" value="${esc(v)}" placeholder="${esc(d)}" ${/^(number|money|pct)$/.test(p.type || '') ? 'inputmode="decimal"' : ''} class="${long ? 'dc-long' : ''}">`;
  };
  const ligneParam = cle => {
    const p = (L.PARAMS || []).find(x => x.cle === cle); if (!p) return '';
    const v = lire(cle, ''), d = p.def === undefined || p.def === null ? '' : String(p.def);
    const change = v !== '' && v !== d;
    const dTxt = p.type === 'date' && d ? U.fmtDate(d) : d;
    return `<tr data-ligne="${esc(cle)}" class="${change ? 'dc-mod' : ''}" data-txt="${esc(U.norm(p.libelle + ' ' + cle))}">
      <td class="dc-l">${esc(p.libelle)}</td>
      <td class="dc-v">${champParam(p)}<small>${esc(unite(p))}</small></td>
      <td class="dc-d">${dTxt !== '' ? 'D’origine : <b>' + esc(dTxt) + '</b>' : ''}${change ? ` <button type="button" class="linkbtn" data-raz="${esc(cle)}" title="Remettre la valeur d’origine">${UI.lu('rotate-ccw')}</button>` : ''}</td></tr>`;
  };
  const sectionHtml = s => `<section class="dc-s" data-sec>
      <h3>${UI.lu(ICO(s.icone))}<span>${esc(s.titre)}</span><button type="button" class="btn dc-go" data-go="${esc(s.page)}" title="Ouvrir la page">${UI.lu('external-link')} ${esc(App.title(s.page) || s.page)}</button></h3>
      <table class="dc-t"><tbody>${s.cles.map(ligneParam).join('')}</tbody></table></section>`;
  const sectionLignes = s => {
    const rows = S.all(s.table).filter(r => !U.isBlank(s.nom(r))).sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0) || a.id - b.id);
    if (!rows.length) return '';
    const vals = c => [...new Set(S.all(s.table).map(r => r[c]).filter(x => !U.isBlank(x)).map(String))];
    return `<section class="dc-s" data-sec>
      <h3>${UI.lu(ICO(s.icone))}<span>${esc(s.titre)}</span><small>${rows.length} ligne${rows.length > 1 ? 's' : ''}</small><button type="button" class="btn dc-go" data-go="${esc(s.page)}">${UI.lu('external-link')} ${esc(App.title(s.page) || s.page)}</button></h3>
      ${s.champs.filter(c => c[2] === 'texte').map(c => `<datalist id="dl-${s.table}-${c[0]}">${vals(c[0]).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`).join('')}
      <table class="dc-t dc-rows"><thead><tr><th></th>${s.champs.map(c => `<th>${esc(c[1])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr data-txt="${esc(U.norm(s.nom(r) + ' ' + s.titre))}"><td class="dc-l">${esc(s.nom(r))}</td>${s.champs.map(([c, , t]) => `<td class="dc-v"><input type="${t === 'texte' ? 'text' : 'number'}" ${t === 'jour' ? 'min="1" max="31"' : t === 'nombre' ? 'min="0"' : ''} ${t === 'texte' ? `list="dl-${s.table}-${c}"` : ''} data-t="${s.table}" data-id="${r.id}" data-c="${c}" data-k="${s.table}.${r.id}.${c}" value="${esc(r[c] === null || r[c] === undefined ? '' : String(r[c]))}"></td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
  };

  P.dcFocus = null;
  function brancher(root) {
    const garderFocus = () => setTimeout(() => { const a = document.activeElement; P.dcFocus = a && a.dataset && a.dataset.k ? { k: a.dataset.k, t: Date.now() } : null; }, 0);
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => App.go(b.dataset.go));
    root.querySelectorAll('input[data-k]:not([data-t]), select[data-k]').forEach(i => {
      i.onchange = async () => {
        garderFocus();
        const cle = i.dataset.k, p = (L.PARAMS || []).find(x => x.cle === cle) || {};
        let v = String(i.value || '').trim();
        if (/^(number|money|pct)$/.test(p.type || '') && v !== '') { const n = U.num(v.replace(/\s/g, '')); if (n === null) { UI.toast('Nombre attendu', 'err'); i.focus(); return; } v = String(n); }
        await new Promise(r => setTimeout(r, 10));
        try { await S.setParam(cle, v, p.libelle || cle); UI.toast('Enregistré : ' + (p.libelle || cle).split(' (')[0], 'ok'); } catch (e) { UI.toast('Enregistrement impossible : ' + (e.message || e), 'err'); }
      };
    });
    root.querySelectorAll('input[data-t]').forEach(i => {
      i.onchange = async () => {
        garderFocus();
        const t = i.dataset.t, id = Number(i.dataset.id), c = i.dataset.c;
        let v = String(i.value || '').trim();
        if (i.type === 'number') { if (v === '') v = null; else { const n = Number(v); if (!isFinite(n) || (i.max && (n < 1 || n > 31))) { UI.toast(i.max ? 'Jour entre 1 et 31' : 'Nombre attendu', 'err'); return; } v = n; } }
        await new Promise(r => setTimeout(r, 10));
        try { await UI.act('Échéance modifiée', () => S.update(t, id, { [c]: v })); } catch (e) { /* message déjà affiché */ }
      };
    });
    root.querySelectorAll('[data-raz]').forEach(b => b.onclick = async () => { const p = (L.PARAMS || []).find(x => x.cle === b.dataset.raz) || {}; await S.setParam(b.dataset.raz, p.def === undefined ? '' : String(p.def), p.libelle); UI.toast('Valeur d’origine remise', 'ok'); });
    const q = root.querySelector('[data-dcq]');
    if (q) q.oninput = () => {
      const n = U.norm(q.value.trim());
      root.querySelectorAll('[data-sec]').forEach(sec => { let vis = 0; sec.querySelectorAll('tbody tr').forEach(tr => { const ok = !n || (tr.dataset.txt || '').includes(n); tr.hidden = !ok; if (ok) vis++; }); sec.hidden = !vis; });
    };
    // la case suivante garde le curseur après l’enregistrement (la page est redessinée)
    if (P.dcFocus && Date.now() - P.dcFocus.t < 2500) { const f = root.querySelector(`[data-k="${CSS.escape(P.dcFocus.k)}"]`); if (f && document.activeElement !== f) { f.focus(); if (f.select) try { f.select(); } catch (e) { /* */ } } }
    if (P.dcCible) { const tr = root.querySelector(`[data-ligne="${CSS.escape(P.dcCible)}"]`); P.dcCible = null; if (tr) { tr.classList.add('dc-cible'); setTimeout(() => tr.scrollIntoView({ block: 'center' }), 60); const f = tr.querySelector('input,select'); if (f) setTimeout(() => f.focus(), 120); } }
  }
  P.delaisHtml = () => `<div class="dc">
      <div class="dc-intro">${UI.lu('calendar-clock')}<div><b>Tous les délais et échéances du logiciel</b><span>Change une valeur : elle est enregistrée et s’applique tout de suite aux urgences, aux rappels et aux pages. Case vide = valeur d’origine.</span></div><label class="dc-q">${UI.lu('search')}<input type="search" data-dcq placeholder="Chercher un délai…"></label></div>
      ${sections('delais').map(sectionHtml).join('')}
      <h2 class="dc-h2">Échéances de chaque ligne</h2>
      ${LIGNES.map(sectionLignes).join('')}
    </div>`;
  P.constantesHtml = () => `<div class="dc">
      <div class="dc-intro">${UI.lu('sliders-horizontal')}<div><b>Les valeurs fixes du logiciel</b><span>Tarifs, taux, quantités, noms, signataires et références. Change une valeur : elle sert tout de suite dans les calculs, les devis, les bons et les impressions. Case vide = valeur d’origine.</span></div><label class="dc-q">${UI.lu('search')}<input type="search" data-dcq placeholder="Chercher une constante…"></label></div>
      ${sections('constantes').map(sectionHtml).join('')}
    </div>`;

  // ---------- Onglet « Délais et échéances » dans Paramètres ----------
  const par0 = P.parametres;
  P.parametres = function (el) {
    const out = par0.apply(this, arguments);
    try {
      // page verrouillée (mot de passe administrateur) : rien n’est montré
      if (el.querySelector('.lock-card')) return out;
      const bar = el.querySelector('.param-tabs'); if (!bar) return out;
      if (!bar.querySelector('[data-pt="delais"]')) {
        const b = document.createElement('button'); b.className = 'tab' + (P.paramTab === 'delais' ? ' on' : ''); b.dataset.pt = 'delais';
        b.innerHTML = UI.lu('calendar-clock') + ' Délais et échéances';
        b.onclick = () => { P.paramTab = 'delais'; App.render(); };
        bar.insertBefore(b, bar.children[1] || null);
        const c = document.createElement('button'); c.className = 'tab'; c.dataset.pt = 'constantes-lien';
        c.innerHTML = UI.lu('sliders-horizontal') + ' Constantes'; c.title = 'Ouvrir la page Constantes';
        c.onclick = () => App.go('constantes');
        bar.insertBefore(c, b.nextSibling);
      }
      if (P.paramTab === 'delais') {
        bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.pt === 'delais'));
        [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
        const d = document.createElement('div'); d.className = 'card dc-card'; d.innerHTML = `<div class="card-b">${P.delaisHtml()}</div>`;
        el.appendChild(d); brancher(d);
      }
    } catch (e) { console.warn('délais', e); }
    return out;
  };

  // ---------- Page « Constantes » ----------
  const sys = (App.MENU || []).find(g => g.items.some(i => i[0] === 'parametres'));
  if (sys && !sys.items.some(i => i[0] === 'constantes')) { const i = sys.items.findIndex(x => x[0] === 'parametres'); sys.items.splice(i < 0 ? sys.items.length : i + 1, 0, ['constantes', 'Constantes', 'sliders-horizontal']); }
  P.constantes = function (el) {
    const sec = App.session && App.session.secured;
    if (sec && Date.now() >= (App.adminJusqua || 0) && P.askAdmin) {
      P.head(el, 'Constantes', 'Page réservée à l’administrateur.');
      const c = P.card(el, '', 'lock-card');
      c.innerHTML = `${UI.lu('lock-keyhole')}<h3>Mot de passe administrateur demandé</h3><p>Les constantes servent aux calculs et aux documents. Tape le mot de passe d’un administrateur pour les modifier.</p><button class="btn primary" id="adm">Ouvrir avec le mot de passe</button>`;
      c.querySelector('#adm').onclick = async () => { try { if (await P.askAdmin()) { App.adminJusqua = Date.now() + 15 * 60000; App.render(); } } catch (e) { UI.toast(e.message || String(e), 'err'); } };
      return;
    }
    P.head(el, 'Constantes', 'Tarifs, taux, quantités, noms, signataires et références utilisés partout dans le logiciel.', [{ label: 'Délais et échéances', run: () => { P.paramTab = 'delais'; App.go('parametres'); } }]);
    const d = document.createElement('div'); d.className = 'card dc-card'; d.innerHTML = `<div class="card-b">${P.constantesHtml()}</div>`;
    el.appendChild(d); brancher(d);
  };
  if (G.Pages && !G.Pages.constantes) G.Pages.constantes = P.constantes;

  // Un réglage de délai ou de constante cherché dans la barre de recherche s’ouvre à sa place
  const or0 = P.ouvrirReglage;
  if (or0) P.ouvrirReglage = function (cle) {
    if (P.DELAIS_CLES().has(cle)) { P.paramTab = 'delais'; P.dcCible = cle; App.go('parametres'); if (App.page === 'parametres') App.render(); return; }
    if (P.CONSTANTES_CLES().has(cle)) { P.dcCible = cle; App.go('constantes'); if (App.page === 'constantes') App.render(); return; }
    return or0.apply(this, arguments);
  };

  // Bouton « Modifier la date » dans Achats (bandeau des besoins annuels)
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (App.page === 'achats') {
        const bn = document.querySelector('#main .ba-lim');
        if (bn && !bn.querySelector('[data-bal]')) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ba-lim-b'; b.dataset.bal = '1';
          b.innerHTML = UI.lu('calendar-clock') + ' Modifier la date';
          b.onclick = () => P.besoinsChoisirDate();
          bn.appendChild(b);
        }
      }
    } catch (e) { /* */ }
    return out;
  };
})(window);
