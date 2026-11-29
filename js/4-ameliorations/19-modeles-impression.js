// Version 1 : modèles d’impression Word et Excel.
// Paramètres > « Modèles d’impression » : pour chaque document, télécharger un modèle de départ,
// le mettre en forme dans Word ou Excel, le recharger. À l’impression, le modèle est rempli
// avec les données du moment et s’ouvre dans Word ou Excel.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const esc = U.esc;

  // ---------- Chargement des bibliothèques (seulement quand on s’en sert) ----------
  const charges = {};
  const script = src => charges[src] || (charges[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque introuvable : ' + src)); document.head.appendChild(s); }));
  const libWord = async () => { await script('lib/pizzip.min.js'); await script('lib/docxtemplater.min.js'); return { PizZip: G.PizZip, Docx: G.docxtemplater || G.Docxtemplater }; };
  const libExcel = async () => { await script('lib/exceljs.min.js'); return G.ExcelJS; };

  // ---------- Outils ----------
  const n0 = v => U.n0(v);
  const fmt = v => (v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? U.fmtNum(v) : String(v));
  const dateLongue = iso => { const d = U.dn(iso); if (d === null) return ''; const t = U.ymd(d); return (t.d === 1 ? '1er' : t.d) + ' ' + U.MOIS_LONG[t.m - 1] + ' ' + t.y; };
  const auj = () => U.iso(U.todayReal());
  const parseJ = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  const b64VersOctets = b => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const octetsVersB64 = u => { u = u instanceof Uint8Array ? u : new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const nomFichier = s => String(s || 'document').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

  async function enregistrer(nom, b64, mime) {
    if (API.host === 'windows') {
      const r = await API.call({ op: 'saveFile', name: nom, base64: b64, open: true });
      if (r && r.path) UI.toast('Fichier enregistré et ouvert : ' + r.path, 'ok');
      return;
    }
    const a = document.createElement('a'); a.href = 'data:' + mime + ';base64,' + b64; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    UI.toast('Fichier prêt : ' + nom, 'ok');
  }

  // ---------- Les documents et leurs données ----------
  const MEMO_DEF = { memo_de: 'Attaché de Direction, Resp. Moyens Généraux et des RP /intérim', memo_a: 'CDFC', memo_copies: 'PDG, DGA, DRHJ, DFC', memo_objet: 'Prime de panier des chauffeurs', memo_bonjour: 'Bonjour,', memo_signataire: 'Ton nom', memo_fonction: 'Attaché de Direction, Responsable des Moyens Généraux et des Relations publiques /intérim' };
  const BC_DEF = { lieu: 'Douala', avance: 'Avance : 70%', reste: 'Reste : 30% à la Livraison', signataire: 'Nom du signataire', fonction: 'Président Directeur Général' };
  const montantLigne = l => { const m = U.num(l.montant); if (m !== null && (U.num(l.pu) === null || U.num(l.qte) === null)) return m; const q = U.num(l.qte), p = U.num(l.pu); return q !== null && p !== null ? (G.L.formuleOu || ((i, v, r) => r))('bc_montant_ligne', { qte: q, pu: p }, Math.round(q * p)) : (m || 0); };
  const VALEURS = [['c10000', 10000], ['c5000', 5000], ['c3000', 3000]];
  const parCarnet = () => (P.couponsParCarnet ? P.couponsParCarnet() : 10);
  const moisLong = m => { const [y, mo] = String(m).split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const deMois = m => { const [y, mo] = String(m).split('-').map(Number); const n = U.MOIS_LONG[mo - 1]; return (/^[aeiouéèh]/i.test(n) ? 'd’' : 'de ') + n + ' ' + y; };

  const DOCS = [
    {
      id: 'bc', nom: 'Bon de commande prestation', ou: 'Prestataires, ou bouton Créer > Bon de commande prestation',
      champs: [['lieu', 'Ville'], ['date', 'Date en lettres (28 octobre 2026)'], ['reference', 'Référence N° …/DC/PDG/ad'], ['numero', 'N° du bon'], ['prestataire', 'Nom du prestataire'], ['adresse', 'Adresse'], ['telephone', 'Téléphone'], ['email', 'Mail'], ['rccm', 'RCCM'], ['niu', 'NIU'], ['titre', 'Titre de la commande'], ['total_ht', 'Total HT'], ['total_lettres', 'Total en lettres'], ['avance', 'Condition 1'], ['reste', 'Condition 2'], ['signataire', 'Signataire'], ['fonction', 'Fonction']],
      boucles: { lignes: [['n', 'N°'], ['libelle', 'Libellé'], ['conditionnement', 'Conditionnement'], ['quantite', 'Quantité'], ['prix_unitaire', 'Prix unitaire'], ['montant', 'Montant HT']] },
      exemple: () => { const d = S.all('prestataire_docs').filter(x => x.lignes).slice(-1)[0]; return d ? DOCS[0].data(d) : null; },
      data: doc => {
        const meta = parseJ(doc.bc) || {}, lignes = parseJ(doc.lignes) || [];
        const pr = S.all('prestataires').find(x => P.matchName ? P.matchName(x.nom, doc.prestataire) : x.nom === doc.prestataire) || {};
        const f = k => meta[k] !== undefined && meta[k] !== null ? meta[k] : (pr[k] || '');
        const bp = k => S.param('bc_' + k, BC_DEF[k]);
        const total = U.sum(lignes.map(montantLigne));
        const t = U.ymd(U.dn(doc.date_doc) ?? U.todayReal());
        return {
          lieu: meta.lieu || bp('lieu'), date: dateLongue(doc.date_doc || auj()), reference: meta.ref || ('N° ….../DC/PDG/ad/' + String(t.m).padStart(2, '0') + '-' + t.y),
          numero: doc.numero || '', prestataire: f('raison') || doc.prestataire || '', adresse: f('adresse'), telephone: f('telephone'), email: f('email'), rccm: f('rccm'), niu: f('niu'),
          titre: meta.titre ? String(meta.titre).toUpperCase() : '',
          lignes: lignes.map((l, i) => ({ n: i + 1, libelle: l.lib || '', conditionnement: l.cond || '', quantite: U.num(l.qte) ?? (l.qte || ''), prix_unitaire: U.num(l.pu) ?? (l.pu || ''), montant: montantLigne(l) })),
          total_ht: total, total_lettres: (P.enLettres ? P.enLettres(total) : String(total)).toUpperCase() + ' FCFA HT',
          avance: meta.avance ?? bp('avance'), reste: meta.reste ?? bp('reste'), signataire: meta.signataire || bp('signataire'), fonction: meta.fonction || bp('fonction')
        };
      }
    },
    {
      id: 'dotations', nom: 'État des dotations carburant (coupons du mois)', ou: 'Véhicules et carburant > Coupons carburant mois > Imprimer',
      champs: [['date', 'Date en lettres'], ['reference', 'Référence'], ['mois', 'Mois (octobre 2026)'], ['de_mois', 'd’octobre 2026'], ['nb_beneficiaires', 'Nombre de bénéficiaires'], ['total_autorise', 'Total autorisé'], ['total_coupons', 'Total coupons'], ['total_especes', 'Total espèces'], ['ecart', 'Écart'], ['total_distribue', 'Total distribué'], ['note', 'Note de l’état'], ['solde_debut', 'Solde du coffre au 1er'], ['sorties', 'Sorties en cours de mois'], ['restant', 'Restant avant commande'], ['commande', 'Commande du mois'], ['entrees', 'Entrées au coffre'], ['solde_apres', 'Solde après commande'], ['comptage', 'Comptage du coffre'], ['total_carnets', 'Carnets commandés'], ['total_coupons_commandes', 'Coupons commandés'], ['sig1', 'Signature 1'], ['sig2', 'Signature 2'], ['sig3', 'Signature 3'], ['sig4', 'Signature 4']],
      boucles: {
        beneficiaires: [['n', 'N°'], ['utilisateur', 'Utilisateur'], ['dotation', 'Dotation autorisée'], ['coupons', 'Coupons'], ['especes', 'Espèces'], ['ecart', 'Écart'], ['explication', 'Explications']],
        commande_lignes: [['carnets', 'Carnets'], ['nombre', 'Nombre'], ['coupons', 'Coupons'], ['valeur_carnet', 'Valeur carnet'], ['montant', 'Montant']],
        sorties_lignes: [['date', 'Date'], ['ref_coupon', 'Réf. coupon'], ['beneficiaire', 'Bénéficiaire'], ['motif', 'Motif'], ['nombre', 'Nombre'], ['valeur', 'Valeur'], ['montant', 'Montant']]
      },
      exemple: () => { const ms = [...new Set(S.all('dotations_mois').map(r => r.mois).filter(Boolean))].sort(); return ms.length ? DOCS[1].data(ms[ms.length - 1]) : null; },
      data: m => {
        const e = P.etatDotations(m);
        const [y, mo] = m.split('-').map(Number);
        const sorties = (P.sortiesCoupons ? P.sortiesCoupons(m) : []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
        const sig = ['', 'Préparé par l’AD', 'Vérifié par : DRE et DFC', 'Certifié par : DRHJ', 'Approuvé par : DGA'];
        const cmd = VALEURS;
        const nbCarnets = VALEURS.reduce((a, [k]) => a + n0(e.c[k]), 0);
        return {
          date: dateLongue(auj()), reference: 'N° ……/DC/PDG/ad/' + String(mo).padStart(2, '0') + '-' + y, mois: moisLong(m), de_mois: deMois(m),
          nb_beneficiaires: e.L.filter(r => n0(r.dotation)).length, total_autorise: e.aut, total_coupons: e.cou, total_especes: e.esp, ecart: e.ecart, total_distribue: e.distribue, note: e.c.note || '',
          beneficiaires: e.L.map((r, i) => { const ec = n0(r.dotation) - n0(r.coupons) - n0(r.especes); return { n: i + 1, utilisateur: r.utilisateur || '', dotation: n0(r.dotation), coupons: n0(r.coupons), especes: n0(r.especes), ecart: ec || '', explication: r.explication || '' }; }),
          solde_debut: e.solde ?? '', sorties: e.sorties, restant: e.restant ?? '', commande: e.commande, entrees: e.entrees, solde_apres: e.apres ?? '', comptage: e.compte ?? '',
          commande_lignes: cmd.map(([k, v]) => ({ carnets: 'Carnets de ' + U.fmtNum(v), nombre: n0(e.c[k]), coupons: n0(e.c[k]) * parCarnet(), valeur_carnet: v * parCarnet(), montant: n0(e.c[k]) * v * parCarnet() })),
          total_carnets: nbCarnets, total_coupons_commandes: nbCarnets * parCarnet(),
          sorties_lignes: sorties.map(r => ({ date: U.fmtDate(r.date) || '', ref_coupon: r.ref_coupon || '', beneficiaire: r.beneficiaire || '', motif: r.motif || '', nombre: n0(r.nombre), valeur: n0(r.valeur), montant: n0(r.valeur) * n0(r.nombre) })),
          sig1: S.param('dot_sig1', sig[1]), sig2: S.param('dot_sig2', sig[2]), sig3: S.param('dot_sig3', sig[3]), sig4: S.param('dot_sig4', sig[4])
        };
      }
    },
    {
      id: 'memo_hs', nom: 'Mémo prime de panier des chauffeurs', ou: 'Chauffeurs et personnel > Prime de panier > Imprimer',
      champs: [['date', 'Date du mémo'], ['de', 'De (initiateur)'], ['a', 'À (destinataire)'], ['copies', 'Copies'], ['objet', 'Objet'], ['bonjour', 'Formule d’appel'], ['mois', 'Mois'], ['signataire', 'Signataire'], ['fonction', 'Fonction']],
      boucles: { jours: [['nom', 'Noms et prénoms (1re ligne du chauffeur)'], ['date', 'Date'], ['journee', 'Journée'], ['total', 'Total journées (1re ligne du chauffeur)']] },
      exemple: () => { const d = U.ymd(U.todayReal()); const m = d.m === 1 ? (d.y - 1) + '-12' : d.y + '-' + String(d.m - 1).padStart(2, '0'); return DOCS[2].data(m); },
      data: (mois, dateMemo) => {
        const syn = P.hsSynthese ? P.hsSynthese(mois) : [];
        const v = k => S.param(k, MEMO_DEF[k]);
        const [y, m] = mois.split('-').map(Number);
        const jours = [];
        syn.forEach(s => {
          const nom = s.nom + (s.mention ? ' (' + s.mention.replace(/^\(|\)$/g, '') + ')' : '');
          if (!s.lignes.length) jours.push({ nom, date: '/', journee: '/', total: '/' });
          s.lignes.forEach((x, i) => jours.push({ nom: i === 0 ? nom : '', date: (P.jourLong ? P.jourLong(x.date) : x.date) + (x.precision ? ' (' + x.precision + ')' : ''), journee: P.fmtJ ? P.fmtJ(x.j) : x.j, total: i === 0 ? (P.fmtTotal ? P.fmtTotal(s.total) : s.total) : '' }));
        });
        return { date: 'le ' + dateLongue(dateMemo || U.iso(U.make(y, m + 1, 1))), de: v('memo_de'), a: v('memo_a'), copies: v('memo_copies'), objet: v('memo_objet'), bonjour: v('memo_bonjour'), mois: U.MOIS_LONG[m - 1] + ' ' + y, signataire: v('memo_signataire'), fonction: v('memo_fonction'), jours };
      }
    },
    {
      id: 'epi', nom: 'Fiche de dotation EPI', ou: 'Moyens généraux > EPI > Imprimer la fiche',
      champs: [['numero', 'N° de la fiche'], ['beneficiaire', 'Noms et prénoms'], ['matricule', 'Matricule'], ['fonction', 'Fonction'], ['site', 'Site d’affectation'], ['nature', 'Nature de la dotation'], ['c1', 'Case ☒/☐ Première dotation'], ['c2', 'Case ☒/☐ Renouvellement'], ['c3', 'Case ☒/☐ Remplacement'], ['c4', 'Case ☒/☐ Dotation temporaire'], ['date_remise', 'Date de remise'], ['fait_le', 'Date de « Fait à … le » (pointillés si vide)'], ['lieu', 'Ville']],
      boucles: { equipements: [['n', 'N°'], ['equipement', 'Équipement'], ['taille', 'Taille / pointure'], ['qte', 'Quantité'], ['etat', 'État (N / U)'], ['date', 'Date de remise']], lignes: [['n', 'N° (toujours 5 lignes au moins)'], ['equipement', 'Équipement'], ['taille', 'Taille / pointure'], ['qte', 'Quantité'], ['etat', 'État (N / U)'], ['date', 'Date de remise']] },
      exemple: () => { const r = S.all('epi_dotations').slice(-1)[0]; return DOCS[3].data(r || { nature: 'Première dotation', lignes: '[{}]' }); },
      data: r => {
        const L = parseJ(r.lignes) || [];
        const dr = r.date_remise ? U.fmtDate(r.date_remise) : '';
        const eq = L.filter(l => l && (l.equipement || l.qte)).map((l, i) => ({ n: i + 1, equipement: l.equipement || '', taille: l.taille || '', qte: U.num(l.qte) === null || U.num(l.qte) === undefined ? '' : String(U.num(l.qte)).padStart(2, '0'), etat: l.etat || 'N', date: dr }));
        const lignes = eq.slice(); while (lignes.length < 5) lignes.push({ n: lignes.length + 1, equipement: '', taille: '', qte: '', etat: '', date: '' });
        const nat = String(r.nature || '').toLowerCase(), coche = t => (nat.includes(t) ? '☒' : '☐');
        return { numero: r.numero || '', beneficiaire: r.beneficiaire || '', matricule: r.matricule || '', fonction: r.fonction || '', site: r.site || '', nature: r.nature || '', c1: coche('première'), c2: coche('renouvel'), c3: coche('rempla'), c4: coche('temporaire'), date_remise: dr, fait_le: dr || '……… / ……… / …………', lieu: S.param('bc_lieu', 'Douala'),
          equipements: eq, lignes };
      }
    },
    {
      id: 'factures', nom: 'Factures Siège & PDG (suivi annuel)', ou: 'Finances > Factures > Imprimer',
      champs: [['annee', 'Année'], ['date', 'Date de la situation'], ['nb_lignes', 'Lignes suivies'], ['total_mensuel', 'Total mensuel estimé'], ['total_annee', 'Payé dans l’année'], ['sig1', 'Signature 1'], ['sig2', 'Signature 2']],
      boucles: { lignes: [['n', 'N°'], ['fournisseur', 'Fournisseur'], ['ligne', 'Compteur / contrat'], ['montant', 'Montant'], ['payer_avant', 'Payer avant'], ['statut', 'Statut du mois'], ['payes', 'Payés']].concat(U.MOIS_COURT.map((m, i) => ['m' + (i + 1), m])).concat([['total', 'Total payé']]) },
      exemple: () => (App.C ? DOCS[4].data(App.C, U.ymd(U.todayReal()).y) : null),
      data: (C, year) => {
        const pay = (id, m) => { const p = C.payKey.get(id + ':' + year + ':' + m); return p && !U.isBlank(p.valeur) ? String(p.valeur) : ''; };
        const lignes = C.factures.slice().sort((a, b) => String(a.row.fournisseur || '').localeCompare(String(b.row.fournisseur || '')) || (a.row.ordre || 0) - (b.row.ordre || 0));
        let tot = 0;
        const L = lignes.map((o, i) => {
          const r = o.row, x = { n: i + 1, fournisseur: r.fournisseur || '', ligne: r.ligne || '', montant: U.num(r.montant) ?? '', payer_avant: r.jour_limite ? 'le ' + r.jour_limite : '', statut: o.statut || '' };
          let nb = 0;
          U.MOIS_COURT.forEach((_, k) => { const v = pay(o.id, k + 1); if (v) nb++; const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); x['m' + (k + 1)] = v ? (/^pay/i.test(v) ? '✓' : d ? d[3] + '/' + d[2] : v) : ''; });
          x.payes = nb + '/12'; x.total = r.montant && nb ? n0(r.montant) * nb : ''; tot += x.total || 0;
          return x;
        });
        return { annee: year, date: U.fmtDate(auj()), nb_lignes: L.length, total_mensuel: U.sum(lignes.map(o => n0(o.row.montant))), total_annee: tot, sig1: S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'), sig2: S.param('fa_sig2', 'Visa de la Direction'), lignes: L };
      }
    }
  ];
  P.MODELES_DOCS = DOCS;
  P._remplir = (f, b64, d) => (f === 'docx' ? remplirWord(b64, d) : remplirExcel(b64, d));

  // ---------- Quel document est en train d’être imprimé ----------
  let prochain = null;
  const marquer = (id, args) => { prochain = { id, args, t: Date.now() }; };
  const wrap = (obj, nom, id) => { const f = obj[nom]; if (typeof f !== 'function') return; obj[nom] = function () { marquer(id, [...arguments]); return f.apply(this, arguments); }; };
  wrap(P, 'bcHtml', 'bc'); wrap(P, 'dotHtml', 'dotations'); wrap(P, 'memoHtml', 'memo_hs'); wrap(P, 'epiFicheHtml', 'epi'); wrap(P, 'factImprimer', 'factures');
  const pd = UI.printDoc;
  UI.printDoc = function () {
    const r = pd.apply(this, arguments);
    const z = document.getElementById('printzone');
    if (z) z._doc = prochain && Date.now() - prochain.t < 3000 ? prochain : null;
    prochain = null;
    return r;
  };

  // ---------- Modèles enregistrés ----------
  const modele = (id, format) => S.all('modeles').filter(m => m.document === id && m.format === format).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || null;
  P.modele = modele;
  // Modèles Word livrés avec le logiciel (utilisés tant qu’aucun modèle n’a été chargé)
  const LIVRES = { epi: 'modeles/epi-fiche.docx' };
  async function modeleLivre(id) {
    if (!LIVRES[id]) return null;
    const buf = await fetch(LIVRES[id]).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    return buf ? { contenu: octetsVersB64(buf), livre: true } : null;
  }
  P.modeleLivre = modeleLivre;
  P.MODELES_LIVRES = LIVRES;

  // ---------- Remplir un modèle ----------
  const formatPourWord = v => Array.isArray(v) ? v.map(formatPourWord) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, formatPourWord(x)])) : fmt(v);
  async function remplirWord(b64, data) {
    const { PizZip, Docx } = await libWord();
    const zip = new PizZip(b64VersOctets(b64));
    const doc = new Docx(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
    doc.render(formatPourWord(data));
    return doc.getZip().generate({ type: 'base64', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
  }
  const texteCellule = v => (v === null || v === undefined ? '' : typeof v === 'object' ? (v.richText ? v.richText.map(r => r.text).join('') : v.text !== undefined ? String(v.text) : v.formula ? null : (v instanceof Date ? null : String(v.result ?? ''))) : String(v));
  const RE = /\{([\w.]+)\}/g;
  function valeurPour(cle, data, item, boucle) {
    const p = cle.split('.');
    if (p.length === 2 && item && p[0] === boucle) return item[p[1]];
    return p.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), data);
  }
  function remplirCellule(cell, data, item, boucle) {
    // Texte avec plusieurs polices dans la case : on remplace morceau par morceau pour garder chaque police
    const v0 = cell.value;
    if (v0 && typeof v0 === 'object' && Array.isArray(v0.richText) && v0.richText.some(r => String(r.text || '').includes('{'))) {
      const entier = v0.richText.every(r => { const x = String(r.text || ''); return (x.match(/\{/g) || []).length === (x.match(/\}/g) || []).length; });
      const rempl = x => String(x || '').replace(RE, (m, k) => { const v = valeurPour(k, data, item, boucle); return v === undefined || v === null ? '' : fmt(v); });
      if (entier) { cell.value = { richText: v0.richText.map(r => Object.assign({}, r, { text: rempl(r.text) })) }; return; }
      const i = v0.richText.findIndex(r => String(r.text || '').includes('{'));
      const font = v0.richText[i].font;
      cell.value = { richText: [Object.assign({}, font ? { font } : {}, { text: rempl(v0.richText.map(r => r.text).join('')) })] };
      return;
    }
    const t = texteCellule(cell.value);
    if (t === null || !t.includes('{')) return;
    const seul = /^\{([\w.]+)\}$/.exec(t.trim());
    if (seul) { const v = valeurPour(seul[1], data, item, boucle); cell.value = typeof v === 'number' ? v : (v === undefined || v === null ? '' : String(v)); return; }
    cell.value = t.replace(RE, (m, k) => { const v = valeurPour(k, data, item, boucle); return v === undefined ? '' : fmt(v); });
  }
  async function remplirExcel(b64, data) {
    const ExcelJS = await libExcel();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(b64VersOctets(b64).buffer);
    wb.eachSheet(ws => {
      // Lignes à répéter, de bas en haut pour garder les numéros de ligne
      const lignes = [];
      ws.eachRow({ includeEmpty: false }, (row, r) => {
        let nom = null;
        row.eachCell({ includeEmpty: false }, c => { const t = texteCellule(c.value) || ''; let m; RE.lastIndex = 0; while ((m = RE.exec(t))) { const p = m[1].split('.'); if (p.length === 2 && Array.isArray(data[p[0]])) { nom = p[0]; break; } } });
        if (nom) lignes.push([r, nom]);
      });
      lignes.sort((a, b) => b[0] - a[0]);
      for (const [r, nom] of lignes) {
        const items = data[nom];
        const extra = Math.max(0, items.length - 1);
        if (extra) {
          // Les fusions de cellules ne suivent pas toutes seules : on les déplace à la main
          const fusions = Object.values(ws._merges || {}).map(m => m.range || (m.model && m.model.range)).filter(Boolean);
          const parse = rg => { const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(rg); return m ? { c1: m[1], r1: +m[2], c2: m[3], r2: +m[4] } : null; };
          const aRefaire = [];
          for (const rg of fusions) { const f = parse(rg); if (!f) continue; if (f.r1 > r || (f.r1 === r && f.r2 === r)) { ws.unMergeCells(rg); aRefaire.push(f); } }
          ws.duplicateRow(r, extra, true);
          for (const f of aRefaire) {
            if (f.r1 === r) for (let i = 0; i <= extra; i++) ws.mergeCells(`${f.c1}${r + i}:${f.c2}${r + i}`);
            else ws.mergeCells(`${f.c1}${f.r1 + extra}:${f.c2}${f.r2 + extra}`);
          }
        }
        if (!items.length) { ws.getRow(r).eachCell({ includeEmpty: false }, c => remplirCellule(c, data, {}, nom)); continue; }
        items.forEach((it, i) => ws.getRow(r + i).eachCell({ includeEmpty: false }, c => remplirCellule(c, data, it, nom)));
      }
      ws.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, c => remplirCellule(c, data, null, null)));
    });
    const buf = await wb.xlsx.writeBuffer();
    return octetsVersB64(buf);
  }

  async function produire(def, format, data, titre) {
    const m = modele(def.id, format) || (format === 'docx' ? await modeleLivre(def.id) : null);
    if (!m) throw new Error('Aucun modèle ' + (format === 'docx' ? 'Word' : 'Excel') + ' chargé pour ce document');
    const b64 = format === 'docx' ? await remplirWord(m.contenu, data) : await remplirExcel(m.contenu, data);
    await enregistrer(nomFichier(titre || def.nom) + (format === 'docx' ? '.docx' : '.xlsx'), b64, format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  P.remplirModele = async function (docInfo, format, titre) {
    const def = DOCS.find(d => d.id === docInfo.id); if (!def) return;
    try { await produire(def, format, def.data.apply(null, docInfo.args || []), titre); }
    catch (e) { UI.toast('Modèle non rempli : ' + messageErreur(e), 'err'); }
  };
  // Fiche EPI au modèle Word de DC, remplie avec les données du bénéficiaire
  P.epiWord = async function (id) {
    const r = S.get('epi_dotations', id); if (!r) return;
    const def = DOCS.find(d => d.id === 'epi');
    try { await produire(def, 'docx', def.data(r), 'Fiche dotation EPI ' + (r.numero || '') + ' ' + (r.beneficiaire || '')); }
    catch (e) { UI.toast('Fiche Word non remplie : ' + messageErreur(e), 'err'); }
  };
  const messageErreur = e => {
    const err = e && e.properties && e.properties.errors ? e.properties.errors.map(x => (x.properties && (x.properties.explanation || x.properties.id)) || x.message).join(' ; ') : (e && e.message) || String(e);
    return err;
  };

  // ---------- Modèles de départ ----------
  const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${o.sz || 20}"/></w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>`;
  const para = (parts, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before || 0}" w:after="${o.after ?? 60}"/><w:jc w:val="${o.jc || 'left'}"/></w:pPr>${(Array.isArray(parts) ? parts : [[parts, o]]).map(p => typeof p === 'string' ? run(p, o) : run(p[0], Object.assign({}, o, p[1]))).join('')}</w:p>`;
  const bord = '<w:tcBorders><w:top w:val="single" w:sz="4" w:color="999999"/><w:left w:val="single" w:sz="4" w:color="999999"/><w:bottom w:val="single" w:sz="4" w:color="999999"/><w:right w:val="single" w:sz="4" w:color="999999"/></w:tcBorders>';
  const cel = (t, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bord}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${para(t, { jc: o.jc || 'left', after: 0, b: o.b, sz: o.sz || 18, color: o.color })}</w:tc>`;
  const tableau = (cols, lignes) => {
    const tot = cols.reduce((a, c) => a + c, 0);
    return `<w:tbl><w:tblPr><w:tblW w:w="${tot}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(c => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${lignes.map(l => `<w:tr>${l.entete ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${l.cells.map((t, i) => cel(t, cols[i], l.o && l.o[i] ? Object.assign({}, l, l.o[i]) : l)).join('')}</w:tr>`).join('')}</w:tbl>${para('', { after: 120 })}`;
  };
  const tableauBoucle = (nom, champs, largeur = 9000) => {
    const w = Math.floor(largeur / champs.length);
    const cols = champs.map(() => w);
    const cells = champs.map(([k], i) => (i === 0 ? '{#' + nom + '}' : '') + '{' + k + '}' + (i === champs.length - 1 ? '{/' + nom + '}' : ''));
    return tableau(cols, [{ entete: true, cells: champs.map(c => c[1]), b: true, fill: 'D9E1F2', jc: 'center' }, { cells }]);
  };
  async function docxDepart(def) {
    const logo = await fetch('img/logo-dc.png').then(r => r.arrayBuffer()).catch(() => null);
    const img = logo ? `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1100000" cy="620000"/><wp:docPr id="1" name="Logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1100000" cy="620000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>` : '';
    let corps = img + para(def.nom.toUpperCase(), { b: true, sz: 28, jc: 'center', after: 200 });
    corps += para('Mets en forme ce document comme tu veux dans Word. Garde seulement les mots entre accolades : le logiciel les remplace par les données. Les lignes de tableau dont la première case commence par un dièse (#) se répètent autant de fois qu’il y a de lignes. Tu peux supprimer ce paragraphe.', { sz: 16, color: '808080', after: 200 });
    const cols = [3400, 5600];
    corps += tableau(cols, def.champs.map(([k, l]) => ({ cells: [l, '{' + k + '}'], o: [{ b: true, fill: 'F2F2F2' }, {}] })));
    for (const [nom, champs] of Object.entries(def.boucles || {})) {
      corps += para(nom.replace(/_/g, ' ').toUpperCase(), { b: true, sz: 20, before: 120 });
      corps += tableauBoucle(nom, champs);
    }
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const paysage = def.id === 'factures';
    const mg = Math.round((parseFloat(String(S.param('impr_marge', 2.5)).replace(',', '.')) || 2.5) * 567);
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${corps}<w:sectPr><w:pgSz w:w="${paysage ? 16838 : 11906}" w:h="${paysage ? 11906 : 16838}"${paysage ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mg}" w:right="${mg}" w:bottom="${mg}" w:left="${mg}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const { PizZip } = await libWord();
    const z = new PizZip();
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${logo ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ''}</Relationships>`);
    z.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
    z.file('word/document.xml', doc);
    if (logo) z.file('word/media/logo.png', new Uint8Array(logo));
    return z.generate({ type: 'base64', compression: 'DEFLATE' });
  }
  async function xlsxDepart(def) {
    const ExcelJS = await libExcel();
    const wb = new ExcelJS.Workbook(); wb.creator = 'SUIVI AD';
    const ws = wb.addWorksheet('Modèle', { pageSetup: { paperSize: 9, orientation: def.id === 'factures' ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.98, right: 0.98, top: 0.98, bottom: 0.98, header: 0, footer: 0 } } });
    const bordure = { top: { style: 'thin', color: { argb: 'FF999999' } }, left: { style: 'thin', color: { argb: 'FF999999' } }, bottom: { style: 'thin', color: { argb: 'FF999999' } }, right: { style: 'thin', color: { argb: 'FF999999' } } };
    const logo = await fetch('img/logo-dc.png').then(r => r.arrayBuffer()).catch(() => null);
    if (logo) { const id = wb.addImage({ buffer: logo, extension: 'png' }); ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: 110, height: 62 } }); }
    let r = 5;
    ws.getCell('A' + r).value = def.nom.toUpperCase(); ws.getCell('A' + r).font = { bold: true, size: 14 }; r += 1;
    ws.getCell('A' + r).value = 'Garde les mots entre accolades : le logiciel les remplace. Une ligne qui contient {liste.champ} se répète pour chaque élément.'; ws.getCell('A' + r).font = { italic: true, size: 9, color: { argb: 'FF808080' } }; r += 2;
    for (const [k, l] of def.champs) {
      const a = ws.getCell('A' + r), b = ws.getCell('B' + r);
      a.value = l; a.font = { bold: true }; a.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }; a.border = bordure;
      b.value = '{' + k + '}'; b.border = bordure; b.numFmt = '#,##0'; b.alignment = { horizontal: 'left' };
      r++;
    }
    for (const [nom, champs] of Object.entries(def.boucles || {})) {
      r++;
      ws.getCell('A' + r).value = nom.replace(/_/g, ' ').toUpperCase(); ws.getCell('A' + r).font = { bold: true }; r++;
      champs.forEach(([k, l], i) => { const c = ws.getRow(r).getCell(i + 1); c.value = l; c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }; c.border = bordure; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
      r++;
      champs.forEach(([k], i) => { const c = ws.getRow(r).getCell(i + 1); c.value = '{' + nom + '.' + k + '}'; c.border = bordure; c.numFmt = '#,##0'; c.alignment = { vertical: 'middle', wrapText: true }; });
      r++;
    }
    ws.getColumn(1).width = 34; ws.getColumn(2).width = 30;
    for (let i = 3; i <= 20; i++) ws.getColumn(i).width = 14;
    const buf = await wb.xlsx.writeBuffer();
    return octetsVersB64(buf);
  }
  P.modeleDepart = async function (id, format) {
    const def = DOCS.find(d => d.id === id); if (!def) return;
    try {
      const livre = format === 'docx' ? await modeleLivre(id) : null;
      const b64 = livre ? livre.contenu : format === 'docx' ? await docxDepart(def) : await xlsxDepart(def);
      await enregistrer('Modèle ' + nomFichier(def.nom) + (format === 'docx' ? '.docx' : '.xlsx'), b64, format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (e) { UI.toast('Modèle de départ impossible : ' + messageErreur(e), 'err'); }
  };
  // Le modèle actuellement chargé (pour le retoucher)
  P.modeleTelecharger = async function (id, format) {
    const m = modele(id, format); if (!m) return;
    await enregistrer(m.nom || ('Modèle ' + id + '.' + format), m.contenu, format === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  };
  P.modeleCharger = function (id, format) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = format === 'docx' ? '.docx' : '.xlsx';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { UI.toast('Fichier trop lourd (8 Mo au plus)', 'err'); return; }
      const b64 = octetsVersB64(new Uint8Array(await f.arrayBuffer()));
      // Essai avec les données d’exemple : on refuse un modèle cassé tout de suite
      const def = DOCS.find(d => d.id === id);
      try { const ex = def.exemple ? def.exemple() : null; if (ex) { if (format === 'docx') await remplirWord(b64, ex); else await remplirExcel(b64, ex); } }
      catch (e) { UI.modal('Modèle refusé', `<p>Le fichier <b>${esc(f.name)}</b> contient une erreur dans les accolades :</p><p class="redtext">${esc(messageErreur(e))}</p><p class="help">Vérifie que chaque {#liste} a bien son {/liste} dans la même ligne du tableau, et qu’aucune accolade n’est restée seule.</p>`); return; }
      const ancien = modele(id, format);
      const row = { document: id, format, nom: f.name, contenu: b64, date: new Date().toISOString().slice(0, 16).replace('T', ' ') };
      if (ancien) await S.update('modeles', ancien.id, row); else await S.insert('modeles', row);
      UI.toast('Modèle ' + (format === 'docx' ? 'Word' : 'Excel') + ' enregistré pour « ' + def.nom + ' »', 'ok');
      App.render();
    };
    inp.click();
  };
  P.modeleEssayer = async function (id, format) {
    const def = DOCS.find(d => d.id === id); if (!def) return;
    const ex = def.exemple ? def.exemple() : null;
    if (!ex) { UI.toast('Pas encore de données pour essayer ce modèle', 'err'); return; }
    try { await produire(def, format, ex, 'Essai ' + def.nom); } catch (e) { UI.toast('Essai impossible : ' + messageErreur(e), 'err'); }
  };
  P.modeleSupprimer = async function (id, format) {
    const m = modele(id, format); if (!m) return;
    if (!(await UI.confirm('Retirer ce modèle ?', 'Le document reviendra à la mise en page du logiciel. Ton fichier sur le disque n’est pas touché.'))) return;
    await S.remove('modeles', m.id); App.render();
  };

  // ---------- Paramètres : onglet « Modèles d’impression » ----------
  P.cardModeles = function (el) {
    const c = P.card(el, 'Modèles d’impression');
    const etat = (id, f) => { const m = modele(id, f); return m ? `<span class="mod-ok">${UI.lu('check')} ${esc(m.nom || '')}<small>${esc(m.date || '')}</small></span>` : (f === 'docx' && LIVRES[id] ? `<span class="mod-ok">${UI.lu('check')} Fiche DC livrée (modèle vierge)</span>` : '<span class="muted">Mise en page du logiciel</span>'); };
    const btns = (id, f) => { const m = modele(id, f); return `<button class="mini" data-md="depart" data-id="${id}" data-f="${f}" title="Télécharger un modèle de départ à mettre en forme">${UI.lu('download')} Modèle de départ</button>
      <button class="mini" data-md="charger" data-id="${id}" data-f="${f}" title="Charger ton modèle mis en forme">${UI.lu('upload')} Charger mon modèle</button>
      ${m ? `<button class="mini" data-md="essayer" data-id="${id}" data-f="${f}" title="Remplir avec les dernières données pour voir le résultat">${UI.lu('eye')} Essayer</button><button class="mini" data-md="telecharger" data-id="${id}" data-f="${f}" title="Récupérer ton modèle pour le retoucher">${UI.lu('pencil')} Retoucher</button><button class="mini" data-md="suppr" data-id="${id}" data-f="${f}" title="Retirer ce modèle">${UI.lu('trash-2')}</button>` : ''}`; };
    c.innerHTML += `<p class="help">Pour chaque document : 1. télécharge le <b>modèle de départ</b> (Word ou Excel) ; 2. mets-le en forme dans Word ou Excel (logo, couleurs, police, cadres…) en gardant les mots entre accolades comme <code>{prestataire}</code> ; 3. clique <b>Charger mon modèle</b>. À l’impression, la fenêtre « Mise en page » propose alors <b>Remplir mon modèle Word / Excel</b> : le fichier est rempli avec les données du moment et s’ouvre. Les lignes de tableau qui contiennent <code>{#lignes}…{/lignes}</code> (Word) ou <code>{lignes.champ}</code> (Excel) se répètent autant de fois qu’il y a de lignes.</p>
      <div class="grid-scroll"><table class="evlist mod-t"><thead><tr><th>Document</th><th>Modèle Word</th><th>Modèle Excel</th></tr></thead><tbody>
      ${DOCS.map(d => `<tr><td><b>${esc(d.nom)}</b><br><small class="muted">${esc(d.ou)}</small><br><button class="linkbtn" data-md="champs" data-id="${d.id}">Voir les mots à utiliser</button></td>
        <td>${etat(d.id, 'docx')}<div class="mod-b">${btns(d.id, 'docx')}</div></td><td>${etat(d.id, 'xlsx')}<div class="mod-b">${btns(d.id, 'xlsx')}</div></td></tr>`).join('')}
      </tbody></table></div>
      <p class="help">Les autres impressions (tableaux des pages) gardent les boutons « Exporter en Word » et « Exporter en Excel » de la fenêtre « Mise en page ».</p>`;
    c.querySelectorAll('[data-md]').forEach(b => b.onclick = () => {
      const id = b.dataset.id, f = b.dataset.f, a = b.dataset.md;
      if (a === 'depart') P.modeleDepart(id, f);
      else if (a === 'charger') P.modeleCharger(id, f);
      else if (a === 'essayer') P.modeleEssayer(id, f);
      else if (a === 'telecharger') P.modeleTelecharger(id, f);
      else if (a === 'suppr') P.modeleSupprimer(id, f);
      else if (a === 'champs') {
        const d = DOCS.find(x => x.id === id);
        UI.modal('Mots à utiliser · ' + d.nom, `<table class="evlist"><thead><tr><th>Écris</th><th>Pour</th></tr></thead><tbody>${d.champs.map(([k, l]) => `<tr><td><code>{${esc(k)}}</code></td><td>${esc(l)}</td></tr>`).join('')}</tbody></table>
          ${Object.entries(d.boucles || {}).map(([n, ch]) => `<h4>Tableau qui se répète : ${esc(n)}</h4><p class="help">Word : dans une ligne du tableau, commence la 1re case par <code>{#${esc(n)}}</code> et termine la dernière par <code>{/${esc(n)}}</code>. Excel : écris <code>{${esc(n)}.champ}</code> dans les cases de la ligne.</p><table class="evlist"><tbody>${ch.map(([k, l]) => `<tr><td><code>{${esc(k)}}</code> · <code>{${esc(n)}.${esc(k)}}</code></td><td>${esc(l)}</td></tr>`).join('')}</tbody></table>`).join('')}`, null, { wide: true });
      }
    });
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    par0.apply(this, arguments);
    const bar = el.querySelector('.param-tabs');
    if (!bar) return;
    const b = document.createElement('button'); b.className = 'tab' + (P.paramTab === 'modeles' ? ' on' : ''); b.dataset.pt = 'modeles';
    b.innerHTML = UI.lu('file-text') + ' Modèles d’impression';
    b.onclick = () => { P.paramTab = 'modeles'; App.render(); };
    bar.appendChild(b);
    if (P.paramTab === 'modeles') {
      bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
      [...el.querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')).forEach(c => { c.style.display = 'none'; });
      P.cardModeles(el);
    }
  };
})(window);
