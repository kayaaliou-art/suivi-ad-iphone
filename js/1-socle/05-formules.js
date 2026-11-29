// Formules de calcul modifiables (Paramètres > Formules et calculs, administrateur).
// Syntaxe proche d’Excel : + - * / ( ), nombres (virgule ou point), noms de variables, fonctions
// min(a;b), max(a;b), abs(x), arrondi(x), plancher(x), plafond(x), si(condition;oui;non), comparaisons < <= > >= = <>.
(function (G) {
  const L = G.L, S = G.S;

  // ---------- Catalogue des calculs ----------
  L.FORMULES = [
    { id: 'coupons_ecart', groupe: 'Coupons carburant mois', nom: 'Écart d’une ligne et du mois', def: 'coupons + especes - dotation', vars: { dotation: 'dotation autorisée', coupons: 'coupons donnés', especes: 'espèces données' }, exemple: { dotation: 60000, coupons: 50000, especes: 15000 }, aide: 'Positif = plus donné que la dotation, négatif = moins donné.' },
    { id: 'coupons_montant_entree', groupe: 'Coupons carburant mois', nom: 'Montant d’une entrée au coffre', def: 'valeur * (carnets * par_carnet + coupons)', vars: { valeur: 'valeur faciale', carnets: 'nombre de carnets', par_carnet: 'coupons par carnet', coupons: 'coupons isolés' }, exemple: { valeur: 5000, carnets: 4, par_carnet: 10, coupons: 2 } },
    { id: 'coupons_coffre_fin', groupe: 'Coupons carburant mois', nom: 'Coffre en fin de mois', def: 'debut + entrees - distribues - sorties', vars: { debut: 'coffre au début du mois', entrees: 'entrées du mois', distribues: 'coupons distribués', sorties: 'sorties hors distribution' }, exemple: { debut: 1975000, entrees: 0, distribues: 970000, sorties: 0 } },
    { id: 'decharge_total', groupe: 'Coupons carburant mois', nom: 'Total d’une ligne de la fiche de décharge', def: 'quantite * valeur', vars: { quantite: 'quantité de coupons', valeur: 'valeur faciale' }, exemple: { quantite: 10, valeur: 5000 } },
    { id: 'stock_actuel', groupe: 'Stock fournitures & matériel', nom: 'Stock actuel d’un article', def: 'initial + entrees - sorties', vars: { initial: 'stock de l’inventaire', entrees: 'total des entrées', sorties: 'total des sorties' }, exemple: { initial: 10, entrees: 5, sorties: 7 } },
    { id: 'stock_qte_bas', groupe: 'Stock fournitures & matériel', nom: 'Quantité à commander (stock bas)', def: 'max(1; 2 * seuil - actuel)', vars: { seuil: 'seuil d’alerte', actuel: 'stock actuel' }, exemple: { seuil: 10, actuel: 7 } },
    { id: 'stock_qte_critique', groupe: 'Stock fournitures & matériel', nom: 'Quantité à commander (critique ou rupture)', def: '3 * seuil - actuel', vars: { seuil: 'seuil d’alerte', actuel: 'stock actuel' }, exemple: { seuil: 10, actuel: 2 } },
    { id: 'stock_montant_achat', groupe: 'Stock fournitures & matériel', nom: 'Montant d’achat estimé', def: 'qte * prix', vars: { qte: 'quantité à commander', prix: 'prix unitaire' }, exemple: { qte: 12, prix: 2500 } },
    { id: 'stock_mvt_montant', groupe: 'Stock fournitures & matériel', nom: 'Montant d’une entrée ou d’une sortie', def: 'prix * quantite', vars: { prix: 'prix unitaire', quantite: 'quantité' }, exemple: { prix: 2500, quantite: 4 } },
    { id: 'pdg_solde', groupe: 'Compte PDG (Missions)', nom: 'Solde du compte PDG', def: 'du - paye', vars: { du: 'total dû au PDG', paye: 'total payé ou avancé' }, exemple: { du: 2500000, paye: 1209050 }, aide: 'Positif = la société doit encore au PDG.' },
    { id: 'factures_moyenne', groupe: 'Factures Siège & PDG', nom: 'Moyenne par mois', def: 'si(mois_payes > 0; cumul / mois_payes; 0)', vars: { cumul: 'cumul de l’année', mois_payes: 'nombre de mois avec un paiement' }, exemple: { cumul: 24755710, mois_payes: 10 } },
    { id: 'devis_taux', groupe: 'Bons de commande et devis', nom: 'Taux de BC obtenus (%)', def: 'si(total > 0; arrondi(obtenus / total * 100); 0)', vars: { obtenus: 'devis avec BC obtenu', total: 'devis envoyés' }, exemple: { obtenus: 3, total: 8 } },
    { id: 'projet_avancement', groupe: 'Études & Projets', nom: 'Avancement global d’un projet (%)', def: 'moyenne', vars: { moyenne: 'moyenne des études suivies', pb: 'permis de bâtir', ai: 'autorisation d’implantation', eies: 'EIES', eval: 'évaluation de site' }, exemple: { moyenne: 0.55, pb: 0.6, ai: 0.5, eies: 0, eval: 0 }, aide: 'Valeurs entre 0 et 1. Exemple pondéré : (2 * ai + pb) / 3' },
    { id: 'priorite_jours', groupe: 'Urgences et priorités', nom: 'Passe en priorité absolue si l’échéance arrive dans moins de… (jours)', def: '5', vars: {}, exemple: {}, aide: '0 = jamais automatiquement.' }
  ];

  // ---------- Lecture et calcul ----------
  const FCT = { min: Math.min, max: Math.max, abs: Math.abs, arrondi: x => Math.round(x), round: x => Math.round(x), plancher: Math.floor, floor: Math.floor, plafond: Math.ceil, ceil: Math.ceil, si: (c, a, b) => (c ? a : b), if: (c, a, b) => (c ? a : b) };
  function jetons(src) {
    const t = []; let i = 0; const s = String(src || '');
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) { let j = i; while (j < s.length && /[0-9.,]/.test(s[j]) && !(s[j] === ',' && !/[0-9]/.test(s[j + 1] || ''))) j++; const n = Number(s.slice(i, j).replace(',', '.')); if (!isFinite(n)) throw new Error('Nombre illisible : ' + s.slice(i, j)); t.push({ k: 'n', v: n }); i = j; continue; }
      if (/[A-Za-zÀ-ÿ_]/.test(c)) { let j = i; while (j < s.length && /[A-Za-zÀ-ÿ_0-9]/.test(s[j])) j++; t.push({ k: 'id', v: s.slice(i, j).toLowerCase() }); i = j; continue; }
      const deux = s.slice(i, i + 2);
      if (['<=', '>=', '<>', '!=', '=='].includes(deux)) { t.push({ k: 'op', v: deux === '!=' ? '<>' : deux === '==' ? '=' : deux }); i += 2; continue; }
      if ('+-*/()<>=;,'.includes(c)) { t.push({ k: 'op', v: c === ',' ? ';' : c }); i++; continue; }
      throw new Error('Signe inconnu : « ' + c + ' »');
    }
    return t;
  }
  // Analyse en arbre (priorités : comparaisons < + - < * / < signe < parenthèses et fonctions)
  function analyser(src) {
    const t = jetons(src); let p = 0;
    const vu = () => t[p], pris = v => { if (t[p] && t[p].v === v) { p++; return true; } return false; };
    const expr = () => comparaison();
    function comparaison() { let a = somme(); while (vu() && ['<', '<=', '>', '>=', '=', '<>'].includes(vu().v)) { const o = t[p++].v; const b = somme(); a = { o, a, b }; } return a; }
    function somme() { let a = produit(); while (vu() && (vu().v === '+' || vu().v === '-')) { const o = t[p++].v; const b = produit(); a = { o, a, b }; } return a; }
    function produit() { let a = signe(); while (vu() && (vu().v === '*' || vu().v === '/')) { const o = t[p++].v; const b = signe(); a = { o, a, b }; } return a; }
    function signe() { if (pris('-')) return { o: 'neg', a: signe() }; if (pris('+')) return signe(); return base(); }
    function base() {
      const x = t[p++];
      if (!x) throw new Error('Formule incomplète');
      if (x.k === 'n') return { n: x.v };
      if (x.v === '(') { const e = expr(); if (!pris(')')) throw new Error('Parenthèse fermante manquante'); return e; }
      if (x.k === 'id') {
        if (pris('(')) {
          if (!FCT[x.v]) throw new Error('Fonction inconnue : ' + x.v);
          const args = []; if (!pris(')')) { do { args.push(expr()); } while (pris(';')); if (!pris(')')) throw new Error('Parenthèse fermante manquante après ' + x.v); }
          return { f: x.v, args };
        }
        return { v: x.v };
      }
      throw new Error('Signe inattendu : « ' + x.v + ' »');
    }
    const arbre = expr();
    if (p < t.length) throw new Error('Signe en trop : « ' + t[p].v + ' »');
    return arbre;
  }
  function evaluer(n, vars) {
    if ('n' in n) return n.n;
    if ('v' in n) { if (!(n.v in vars)) throw new Error('Variable inconnue : ' + n.v); const x = Number(vars[n.v]); return isFinite(x) ? x : 0; }
    if (n.f) return FCT[n.f].apply(null, n.args.map(a => evaluer(a, vars)));
    if (n.o === 'neg') return -evaluer(n.a, vars);
    const a = evaluer(n.a, vars), b = evaluer(n.b, vars);
    switch (n.o) {
      case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return b === 0 ? 0 : a / b;
      case '<': return a < b ? 1 : 0; case '<=': return a <= b ? 1 : 0; case '>': return a > b ? 1 : 0; case '>=': return a >= b ? 1 : 0;
      case '=': return a === b ? 1 : 0; case '<>': return a !== b ? 1 : 0;
    }
    return 0;
  }
  const cache = new Map();
  L.formuleDef = id => L.FORMULES.find(f => f.id === id);
  L.formuleTexte = id => { const d = L.formuleDef(id); const v = S && S.param ? S.param('formule:' + id, '') : ''; return String(v || (d ? d.def : '')).trim(); };
  L.formuleVerifier = (texte, def) => {
    const arbre = analyser(texte);
    const noms = new Set(Object.keys((def && def.vars) || {}));
    const verif = n => { if ('v' in n && !noms.has(n.v)) throw new Error('Variable inconnue : « ' + n.v + ' ». Variables possibles : ' + ([...noms].join(', ') || 'aucune')); (n.args || []).forEach(verif); if (n.a) verif(n.a); if (n.b) verif(n.b); };
    verif(arbre);
    return arbre;
  };
  L.formuleCalc = (texte, vars, def) => evaluer(L.formuleVerifier(texte, def), vars);
  // Calcule la formule ; en cas de souci, garde le calcul d’origine (repli)
  L.formuleOu = function (id, vars, repli) {
    const d = L.formuleDef(id), texte = L.formuleTexte(id);
    if (!d || !texte || texte === d.def) return repli;
    try {
      let a = cache.get(texte); if (!a) { a = L.formuleVerifier(texte, d); cache.set(texte, a); }
      const r = evaluer(a, vars);
      return isFinite(r) ? r : repli;
    } catch (e) { if (!L._formErr) { L._formErr = 1; console.warn('Formule « ' + id + ' » : ' + e.message); } return repli; }
  };
  L.formuleNombre = (id, repli) => { const d = L.formuleDef(id); try { const r = L.formuleCalc(L.formuleTexte(id), {}, d); return isFinite(r) ? r : repli; } catch (e) { return repli; } };
})(window);
