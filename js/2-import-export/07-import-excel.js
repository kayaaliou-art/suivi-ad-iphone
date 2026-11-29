// Import du classeur Excel « TABLEAU DE BORD SUIVI AD l’utilisateur » (versions W, X et suivantes).
// Les colonnes sont retrouvées par leur titre (ligne 4), ce qui supporte les petits déplacements.
(function (G) {
  const I = {};
  const XL = () => G.XLSX;

  function cellAddr(r, c) { return XL().utils.encode_cell({ r: r - 1, c: c - 1 }); }
  function raw(ws, r, c) { const x = ws[cellAddr(r, c)]; return x ? x.v : null; }
  function isDateFmt(ws, r, c) { const x = ws[cellAddr(r, c)]; return !!(x && x.t === 'n' && x.z && /[dmy]/i.test(String(x.z)) && !/0\.0|%|#/.test(String(x.z))); }
  function serialToIso(v) { return U.iso(Math.round(v) - 25569); }
  function asDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return serialToIso(v);
    if (v instanceof Date) return U.iso(Math.round(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()) / 86400000));
    return U.parseDate(String(v)) || null;
  }
  function asText(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
    const s = String(v).trim();
    return s === '' ? null : s;
  }
  function asNum(v) { return U.num(v); }
  const conv = { text: asText, date: asDate, num: asNum, int: v => { const n = asNum(v); return n === null ? null : Math.round(n); } };
  const H = s => U.norm(String(s || '').replace(/\s+/g, ' '));
  function maxRow(ws) { return ws['!ref'] ? XL().utils.decode_range(ws['!ref']).e.r + 1 : 0; }

  // Retrouve les colonnes d'après les titres. spec : [titre, champ, type]
  function headerMap(ws, row, spec, c1, c2) {
    const found = {};
    for (let c = c1 || 1; c <= (c2 || 60); c++) {
      const h = H(raw(ws, row, c));
      if (!h) continue;
      for (const [title, field, type] of spec) {
        if (found[field]) continue;
        const t = H(title);
        if (h === t || h.startsWith(t)) { found[field] = { c, type }; break; }
      }
    }
    return found;
  }
  function readTable(ws, spec, opts) {
    const map = headerMap(ws, opts.header || 4, spec, opts.c1, opts.c2);
    const out = [];
    const last = Math.min(maxRow(ws), opts.last || 5000);
    for (let r = opts.first || 5; r <= last; r++) {
      const o = {};
      let any = false;
      for (const [field, m] of Object.entries(map)) {
        const v = conv[m.type](raw(ws, r, m.c));
        o[field] = v;
        if (v !== null && v !== '') any = true;
      }
      if (!any) continue;
      if (opts.key && opts.key.every(k => U.isBlank(o[k]))) continue;
      out.push(o);
    }
    return { rows: out, map };
  }
  function sheet(wb, names) {
    for (const n of names) {
      const k = wb.SheetNames.find(s => U.norm(s) === U.norm(n));
      if (k) return wb.Sheets[k];
    }
    return null;
  }

  I.SPECS = {
    priorites: { sheet: ['Priorité'], key: ['tache'], spec: [['Tâche de priorité absolue', 'tache', 'text'], ['Demandée par', 'demandee_par', 'text'], ['Demandée le', 'demandee_le', 'date'], ['Délai', 'delai', 'date'], ['Fait le', 'fait_le', 'date'], ['Observations', 'observations', 'text']] },
    projets: { sheet: ['Projets'], key: ['nom'], ordre: true, spec: [['Projet', 'nom', 'text'], ['Étape MINEE', 'etape_minee', 'text'], ['Point MINEE', 'point_minee', 'text'], ['Étape commune', 'etape_commune', 'text'], ['Point commune', 'point_commune', 'text'], ['Point bloquant', 'point_bloquant', 'text'], ['Prochaine action', 'prochaine_action', 'text'], ['Date du dernier point', 'date_point', 'date'], ['Étape EIES', 'etape_eies', 'text'], ['Point EIES', 'point_eies', 'text'], ['Étape évaluation', 'etape_eval', 'text'], ['Point évaluation', 'point_eval', 'text']] },
    historique_projets: { sheet: ['Historique projets'], key: ['projet'], spec: [['Date du point', 'date_point', 'date'], ['Projet', 'projet', 'text'], ['Étape MINEE', 'etape_minee', 'text'], ['Point MINEE', 'point_minee', 'text'], ['Étape commune', 'etape_commune', 'text'], ['Point commune', 'point_commune', 'text'], ['Point bloquant', 'point_bloquant', 'text'], ['Prochaine action', 'prochaine_action', 'text']] },
    bons_commande: { sheet: ['Bons de commande'], key: ['projet'], ordre: true, c2: 15, spec: [['Projet', 'projet', 'text'], ['Date décharge du devis', 'date_devis', 'date'], ['EIES BC', 'eies_bc', 'text'], ['EIES N° commande', 'eies_num', 'text'], ['EIES Observation', 'eies_obs', 'text'], ['Permis de bâtir BC', 'pb_bc', 'text'], ['Permis de bâtir N° commande', 'pb_num', 'text'], ['Permis de bâtir Observation', 'pb_obs', 'text'], ['Évaluation site BC', 'eval_bc', 'text'], ['Évaluation site N° commande', 'eval_num', 'text'], ['Évaluation site Observation', 'eval_obs', 'text'], ['Autorisation implantation BC', 'ai_bc', 'text'], ['Autorisation implantation N° commande', 'ai_num', 'text'], ['Autorisation implantation Observation', 'ai_obs', 'text']], last: 48 },
    vehicules: { sheet: ['Parc automobile'], key: ['nom'], ordre: true, spec: [['Véhicule', 'nom', 'text'], ['Immatriculation', 'immatriculation', 'text'], ['Assurance', 'assurance', 'date'], ['Visite technique', 'visite_technique', 'date'], ['Carte grise', 'carte_grise', 'date'], ['Stationnement', 'stationnement', 'date'], ['Carte bleue', 'carte_bleue', 'date'], ['Tracking GSEC', 'tracking', 'date'], ['Note', 'note', 'text']] },
    frais_pdg: { sheet: ['Frais du PDG'], key: ['date', 'libelle', 'type'], c2: 13, spec: [['Date', 'date', 'date'], ['Type', 'type', 'text'], ['Destination', 'destination', 'text'], ['Libellé', 'libelle', 'text'], ['Réf. pièce', 'reference', 'text'], ['Montant', 'montant', 'num'], ['Période', 'periode', 'text']] },
    versements: { sheet: ['Versements PDG', 'Versements bancaires', 'Versements bancaires PDG'], key: ['date', 'montant'], c1: 1, c2: 11, spec: [['Date du versement', 'date', 'date'], ['Banque', 'banque', 'text'], ['Objet', 'objet', 'text'], ['Mois concerné', 'mois_concerne', 'date'], ['Montant', 'montant', 'num'], ['Réf. bordereau', 'reference', 'text'], ['Déposant', 'deposant', 'text'], ['Observations', 'observations', 'text']] },
    engagements_bancaires: { sheet: ['Versements PDG', 'Versements bancaires', 'Versements bancaires PDG'], key: ['banque', 'objet'], ordre: true, c1: 12, c2: 30, last: 14, spec: [['Banque', 'banque', 'text'], ['Objet', 'objet', 'text'], ['Montant prévu', 'montant_prevu', 'num'], ['Avant le (jour)', 'jour_limite', 'int']] },
    taches: { sheet: ['Tâches récurrentes'], key: ['tache'], ordre: true, spec: [['Rubrique', 'rubrique', 'text'], ['Tâche', 'tache', 'text'], ['Fréquence', 'frequence', 'text'], ['Fait le', 'fait_le', 'date'], ['Détail', 'detail', 'text']] },
    dossiers: { sheet: ['Dossiers'], key: ['tache'], ordre: true, spec: [['Tâche', 'tache', 'text'], ['Date limite', 'date_limite', 'date'], ['Fait', 'fait', 'text'], ['Note', 'note', 'text']] },
    contrats: { sheet: ['Contrats'], key: ['objet'], ordre: true, spec: [['Contrat (objet)', 'objet', 'text'], ['Prestataire', 'prestataire', 'text'], ['Type', 'type', 'text'], ['Début', 'debut', 'date'], ['Périodicité', 'periodicite', 'text'], ['Reconduction', 'reconduction', 'text'], ['Préavis (jours)', 'preavis', 'int'], ['Montant', 'montant', 'text'], ['Contact, note', 'note', 'text']] },
    stock_articles: { sheet: ['Stock'], key: ['designation'], ordre: true, c1: 1, c2: 15, spec: [['Désignation', 'designation', 'text'], ['Catégorie', 'categorie', 'text'], ['Stock à l’inventaire', 'stock_initial', 'num'], ['Seuil mini', 'seuil', 'num'], ['État', 'etat', 'text'], ['Prix unit. estimé', 'prix', 'num'], ['Observations', 'observations', 'text']] },
    stock_mouvements: { sheet: ['Stock'], key: ['article'], c1: 16, c2: 30, spec: [['Date', 'date', 'date'], ['Article', 'article', 'text'], ['Entrée ou sortie', 'sens', 'text'], ['Quantité', 'quantite', 'num'], ['Pour qui / fournisseur', 'pour_qui', 'text'], ['Réf. (BC, bon de sortie)', 'reference', 'text']] },
    contacts: { sheet: ['Contacts'], key: ['nom'], ordre: true, spec: [['Rubrique', 'rubrique', 'text'], ['Nom', 'nom', 'text'], ['Rôle', 'role', 'text'], ['Téléphone', 'telephone', 'text'], ['Email', 'email', 'text'], ['Note', 'note', 'text']] }
  };

  // Lit tout le classeur. annee = année des cases mois (Factures, ACF).
  I.read = function (data, annee) {
    const wb = XL().read(data, { type: data instanceof ArrayBuffer ? 'array' : 'buffer', cellDates: false, cellNF: true, cellFormula: false });
    const out = {}, report = [];
    for (const [table, d] of Object.entries(I.SPECS)) {
      const ws = sheet(wb, d.sheet);
      if (!ws) { report.push({ table, msg: 'onglet absent', n: 0 }); continue; }
      const { rows, map } = readTable(ws, d.spec, { key: d.key, c1: d.c1, c2: d.c2, last: d.last });
      if (d.ordre) rows.forEach((r, i) => { r.ordre = i + 1; });
      out[table] = rows;
      const missing = d.spec.filter(s => !map[s[1]]).map(s => s[0]);
      report.push({ table, n: rows.length, missing });
    }
    // Heures supplémentaires des chauffeurs : le 25 de chaque mois
    (out.taches || []).forEach(t => { if (/heures sup/i.test(t.tache || '') && /25/.test(t.detail || '')) t.jour_limite = 25; });

    // Factures : lignes + cases des mois
    const wf = sheet(wb, ['Factures']);
    if (wf) {
      const map = headerMap(wf, 4, [['Fournisseur', 'fournisseur'], ['Ligne', 'ligne'], ['Montant approx.', 'montant'], ['Payer avant le (jour)', 'jour_limite'], ['Janv.', 'm1']], 1, 30);
      const f = [], p = [];
      const m1 = map.m1 ? map.m1.c : 6;
      for (let r = 5; r <= Math.min(maxRow(wf), 31); r++) {
        const fo = asText(raw(wf, r, map.fournisseur ? map.fournisseur.c : 1)), li = asText(raw(wf, r, map.ligne ? map.ligne.c : 2));
        if (!fo && !li) continue;
        const ref = 'f' + r;
        f.push({ _ref: ref, fournisseur: fo, ligne: li, montant: asNum(raw(wf, r, map.montant ? map.montant.c : 3)), jour_limite: conv.int(raw(wf, r, map.jour_limite ? map.jour_limite.c : 4)), ordre: f.length + 1 });
        for (let m = 1; m <= 12; m++) {
          const v = raw(wf, r, m1 + m - 1);
          if (v === null || v === '') continue;
          p.push({ _fref: ref, annee, mois: m, valeur: typeof v === 'number' ? (isDateFmt(wf, r, m1 + m - 1) || v > 20000 ? serialToIso(v) : String(v)) : String(v) });
        }
      }
      out.factures = f; out.factures_paiements = p;
      report.push({ table: 'factures', n: f.length, extra: p.length + ' case(s) de mois' });
    }
    // ACF
    const wa = sheet(wb, ['ACF']);
    const params = [];
    if (wa) {
      const a = [];
      for (let m = 1; m <= 12; m++) {
        const v = raw(wa, 5, 2 + m);
        if (v === null || v === '') continue;
        a.push({ annee, mois: m, valeur: typeof v === 'number' ? serialToIso(v) : String(v) });
      }
      out.acf_demandes = a;
      const first = asDate(raw(wa, 7, 2));
      if (first) params.push(['acf_premiere', first]);
      const rap = asNum(raw(wa, 11, 2));
      if (rap !== null) params.push(['acf_rappel', rap]);
    }
    // Paramètres et listes
    const wp = sheet(wb, ['Paramètres']);
    if (wp) {
      const cells = [['jours_renouv', 6], ['jours_prep', 7], ['jours_facture', 8], ['jour_point', 9], ['jours_urgence', 12], ['jours_contrat', 13], ['tarif_eies', 15], ['tarif_pb', 16], ['tarif_eval', 17], ['tarif_ai', 18]];
      for (const [k, r] of cells) { const v = asNum(raw(wp, r, 2)); if (v !== null) params.push([k, v]); }
      const lists = [];
      const readList = (name, col, r1, r2, numCol) => {
        let n = 0;
        for (let r = r1; r <= r2; r++) {
          const v = asText(raw(wp, r, col));
          if (!v) continue;
          lists.push({ liste: name, valeur: v, nombre: numCol ? asNum(raw(wp, r, numCol)) : null, ordre: ++n });
        }
      };
      readList('etapes_minee', 5, 6, 15, 6);
      readList('etapes_commune', 8, 6, 15, 9);
      readList('etapes_eies', 11, 6, 14, 12);
      readList('etapes_eval', 14, 6, 14, 15);
      readList('types_contrat', 5, 17, 25);
      readList('periodicites', 8, 17, 24, 9);
      readList('types_pdg', 11, 17, 26, 12);
      readList('reconductions', 5, 27, 30);
      readList('statuts_periode', 5, 32, 36);
      readList('categories_stock', 8, 27, 40);
      readList('etats_materiel', 9, 27, 31);
      readList('sens_stock', 5, 38, 40);
      readList('reponses_bc', 1, 22, 25);
      const fr = [];
      for (let r = 22; r <= 30; r++) { const v = asText(raw(wp, r, 2)); if (v) fr.push(v); }
      const FM = { 'semaine': 0, 'mois': 1, '2 mois': 2, 'trimestrielle': 3, '4 mois': 4, '5 mois': 5, 'semestrielle': 6, 'annuelle': 12 };
      fr.forEach((v, i) => lists.push({ liste: 'frequences', valeur: v, nombre: FM[U.norm(v)] !== undefined ? FM[U.norm(v)] : 1, ordre: i + 1 }));
      out.listes = lists;
    }
    // Frais du PDG : tableau des périodes (titre « Période » / « Statut »)
    const wd = sheet(wb, ['Frais du PDG']);
    if (wd) {
      let hr = null, cP = null, cS = null;
      for (let r = 5; r <= 60 && hr === null; r++) for (let c = 13; c <= 22; c++) {
        if (H(raw(wd, r, c)) === 'periode' && H(raw(wd, r, c + 4)) === 'statut') { hr = r; cP = c; cS = c + 4; break; }
      }
      const per = [];
      if (hr !== null) for (let r = hr + 1; r <= hr + 15; r++) {
        const n = asText(raw(wd, r, cP));
        if (!n || U.norm(n) === 'total') break;
        per.push({ nom: n, statut: asText(raw(wd, r, cS)), ordre: per.length + 1 });
      }
      out.periodes_pdg = per;
    }
    // Indicateurs : cible et suivi
    const wi = sheet(wb, ['Indicateurs']);
    if (wi) {
      const s = [];
      for (let r = 5; r <= 16; r++) {
        const nom = H(raw(wi, r, 1));
        const d = L.INDICATEURS.find(x => H(x.nom) === nom);
        if (!d) continue;
        s.push({ code: d.code, cible: asNum(raw(wi, r, 6)), cause: asText(raw(wi, r, 10)), action: asText(raw(wi, r, 11)), responsable: asText(raw(wi, r, 12)), pour_le: asDate(raw(wi, r, 13)) });
      }
      const pc = asNum(raw(wi, 15, 6));
      if (pc !== null) params.push(['cible_perf', pc]);
      out.indicateurs_suivi = s;
    }
    const wh = sheet(wb, ['Historique indicateurs']);
    if (wh) {
      const h = [];
      const codes = L.INDICATEURS.slice(0, 9).map(x => x.code).concat(['performance']);
      for (let i = 0; i < 10; i++) for (let m = 1; m <= 12; m++) {
        const v = asNum(raw(wh, 7 + i, 1 + m));
        if (v !== null) h.push({ annee, mois: m, code: codes[i], valeur: v });
      }
      out.historique_indicateurs = h;
    }
    out._params = params;
    return { data: out, report, sheets: wb.SheetNames };
  };

  // Transforme le résultat en lignes prêtes pour la base (liens factures ↔ paiements).
  I.toDb = async function (data) {
    const params = data._params || [];
    const fact = data.factures, pays = data.factures_paiements;
    const plain = Object.assign({}, data);
    delete plain._params; delete plain.factures; delete plain.factures_paiements;
    if (plain.listes && plain.listes.length === 0) delete plain.listes;
    await S.replaceTables(plain);
    if (fact) {
      await S.replaceTables({ factures: fact.map(f => { const o = Object.assign({}, f); delete o._ref; return o; }), factures_paiements: [] });
      const fs = S.all('factures').slice().sort((a, b) => a.id - b.id);
      const byRef = new Map(fact.map((f, i) => [f._ref, fs[i] ? fs[i].id : null]));
      const rows = pays.map(p => ({ facture_id: byRef.get(p._fref), annee: p.annee, mois: p.mois, valeur: p.valeur })).filter(p => p.facture_id);
      await S.replaceTables({ factures_paiements: rows });
    }
    await S.setParams(params.map(([k, v]) => { const def = L.PARAMS.find(p => p.cle === k); return [k, v, def ? def.libelle : k]; }));
  };
  // Fusion : met à jour les lignes qui ont la même clé et ajoute les autres, sans rien effacer
  I.fusionDb = async function (data) {
    const P = G.Pages;
    const params = data._params || [];
    const fact = data.factures || null, pays = data.factures_paiements || [];
    for (const t of Object.keys(data)) {
      if (t === '_params' || t === 'factures' || t === 'factures_paiements' || !S.schema.tables[t] || !Array.isArray(data[t]) || !data[t].length) continue;
      if (t === 'listes') { const have = new Set(S.all('listes').map(r => r.liste + '|' + U.norm(r.valeur))); const add = data[t].filter(r => !have.has(r.liste + '|' + U.norm(r.valeur))); if (add.length) await S.batchInsert('listes', add); continue; }
      const fz = P.fusionnerLignes ? await P.fusionnerLignes(t, data[t]) : { reste: data[t] };
      if (fz.reste.length) await S.batchInsert(t, fz.reste);
    }
    if (fact && fact.length) {
      const rows = fact.map(f => { const o = Object.assign({}, f); delete o._ref; return o; });
      const fz = P.fusionnerLignes ? await P.fusionnerLignes('factures', rows) : { reste: rows, ids: rows.map(() => null) };
      const nouveaux = fz.reste.length ? await S.batchInsert('factures', fz.reste) : null;
      const recents = S.all('factures').slice(-fz.reste.length);
      let k = 0; const idDe = fact.map((f, i) => fz.ids[i] || (recents[k++] || {}).id || null);
      const byRef = new Map(fact.map((f, i) => [f._ref, idDe[i]]));
      const have = new Set(S.all('factures_paiements').map(p => p.facture_id + '|' + p.annee + '|' + p.mois));
      const add = pays.map(p => ({ facture_id: byRef.get(p._fref), annee: p.annee, mois: p.mois, valeur: p.valeur })).filter(p => p.facture_id && !have.has(p.facture_id + '|' + p.annee + '|' + p.mois));
      if (add.length) await S.batchInsert('factures_paiements', add);
    }
    await S.setParams(params.map(([k, v]) => { const def = L.PARAMS.find(p => p.cle === k); return [k, v, def ? def.libelle : k]; }));
  };
  G.Importer = I;
})(typeof window !== 'undefined' ? window : globalThis);
