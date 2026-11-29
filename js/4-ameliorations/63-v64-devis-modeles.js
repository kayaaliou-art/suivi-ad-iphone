// v64 (03/11, 14:47) : devis au modèle de DC, une mise en forme par prestation (modèles Word de l’utilisateur : R02, R04, R05, Ref. 07).
// Bons de commande > Devis > « Créer un devis au modèle » :
// 1. on choisit la prestation : désignation, prix, numéro et NB se remplissent depuis le modèle ;
// 2. on coche « avec transport » si besoin (ligne « Frais de déplacement ») ;
// 3. HT, TVA, TTC et le montant en lettres se calculent seuls ;
// 4. le devis est enregistré (relances comprises) puis sort en Word au modèle ou à l’impression.
// Tout se règle dans Paramètres : Réglages (groupe « Devis ») et Modèles d’impression > Modèles de devis.
// Modèles Word livrés : web/modeles/devis-standard.docx (R02, R04, R05) et web/modeles/devis-eies.docx (Ref. 07).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, n0 = v => U.num(v) || 0;
  const f = v => U.fmtNum(Math.round(v || 0)).replace(/[  ]/g, ' ');
  const auj = () => U.iso(U.todayReal());

  // ---------- Valeurs par défaut (modifiables dans Paramètres) ----------
  const NB_EIES = 'Ce devis ne prend pas en compte les frais administratifs qui s’élèvent à 4 500 000 (quatre millions cinq cent mille) FCFA qui sont à la charge de TRADEX ; soit 1 500 000 pour l’approbation des TDR et 3 000 000 pour l’approbation du rapport final.';
  P.DEVIS_MODELES_DEF = [
    { prestation: 'Évaluation de site', ref: 'R02', format: 'standard', designation: 'Évaluation d’un site : {site}', prix: 3000000, qte: 1, numero: '……../{mm}-{aa}/R02/PDG/DGA/ad', titre: '', nb: '' },
    { prestation: 'Permis de bâtir', ref: 'R04', format: 'standard', designation: 'Obtention d’une Autorisation de Bâtir et Certificat d’Urbanisme du site : {site}', prix: 1500000, qte: 1, numero: '……../{mm}-{aa}/R04/PDG/DGA/HSEQ', titre: '', nb: '' },
    { prestation: 'Autorisation d’implantation', ref: 'R05', format: 'standard', designation: 'Confection du dossier et suivi de l’obtention d’une Autorisation d’Implantation du site : {site}', prix: 1700000, qte: 1, numero: '……../{mm}-{aa}/R05/PDG/DGA/HSEQ', titre: '', nb: '' },
    { prestation: 'EIES', ref: 'Ref. 07', format: 'eies', designation: 'Frais de réalisation de l’étude', prix: 3050000, qte: 1, numero: '……../{mm}-{aa}/Ref.07/DC/PDG/DGA/HSEQ', titre: 'ETUDE D’IMPACT ENVIRONNEMENTAL ET SOCIAL SOMMAIRE DU PROJET DE CONSTRUCTION DE LA STATION-SERVICE TRADEX {site}', nb: NB_EIES }
  ];
  P.DEVIS_CLIENT_DEF = { nom: 'TRADEX SA', adresse: '', rccm: '', niu: '', activite: 'Client (stations-service) : devis EIES, permis de bâtir, évaluations de site, autorisations d’implantation' };

  const G_DEVIS = 'Devis';
  // (les modèles par prestation sont gardés dans le paramètre « devis_modeles », réglé par la carte Modèles de devis)
  const PRM = [
    { cle: 'devis_lieu', libelle: 'Devis : ville écrite avant la date', def: 'Douala', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_client_defaut', libelle: 'Devis : client proposé (nom de la fiche dans Prestataires)', def: 'TRADEX SA', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_signataire', libelle: 'Devis : signataire', def: 'Patrick SIMO', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_signataire_fonction', libelle: 'Devis : fonction du signataire', def: 'Directeur Général Adjoint', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_tva', libelle: 'Devis : taux de TVA (%)', def: 19.25, type: 'number', groupe: G_DEVIS },
    { cle: 'devis_tva_transport', libelle: 'Devis : TVA aussi sur le transport (oui / non ; non comme dans les modèles R04 et R05)', def: 'non', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_transport_libelle', libelle: 'Devis : libellé de la ligne de transport', def: 'Frais de déplacement', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_transport_montant', libelle: 'Devis : montant du transport proposé (FCFA HT)', def: 300000, type: 'number', groupe: G_DEVIS },
    { cle: 'devis_qte_deux_chiffres', libelle: 'Devis : quantité sur deux chiffres (01) (oui / non)', def: 'oui', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_site_majuscules', libelle: 'Devis : nom du site en majuscules (oui / non)', def: 'oui', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_site_retirer', libelle: 'Devis : mots retirés du nom du projet pour trouver le site (séparés par ;)', def: 'TRADEX;Station-service;Station;SS', type: 'text', groupe: G_DEVIS },
    { cle: 'devis_rappel_defaut', libelle: 'Devis : rappel proposé pour un nouveau devis', def: 'Chaque mois', type: 'text', groupe: G_DEVIS }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  if (L.PARAM_GROUPES_ORDRE && !L.PARAM_GROUPES_ORDRE.includes(G_DEVIS)) {
    const i = L.PARAM_GROUPES_ORDRE.indexOf('Documents et signatures');
    L.PARAM_GROUPES_ORDRE.splice(i < 0 ? L.PARAM_GROUPES_ORDRE.length : i + 1, 0, G_DEVIS);
  }
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };
  const oui = k => /^(oui|o|1|true|vrai|yes)$/i.test(String(prm(k)).trim());

  // ---------- Modèles par prestation ----------
  P.devisModeles = function () {
    try { const j = JSON.parse(S.param('devis_modeles', '') || 'null'); if (Array.isArray(j) && j.length) return j; } catch (e) { /* valeur abîmée : on reprend les modèles livrés */ }
    return P.DEVIS_MODELES_DEF.map(m => Object.assign({}, m));
  };
  P.devisModele = prest => { const M = P.devisModeles(); return M.find(m => U.norm(m.prestation) === U.norm(prest)) || null; };
  const remplace = (t, o) => String(t || '').replace(/\{(\w+)\}/g, (a, k) => (o[k] !== undefined && o[k] !== null ? o[k] : a));

  P.devisSiteDe = function (projet) {
    let s = String(projet || '').trim();
    for (const mot of String(prm('devis_site_retirer')).split(';').map(x => x.trim()).filter(Boolean)) s = s.replace(new RegExp('^' + mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b[\\s:-]*', 'i'), '');
    s = s.trim();
    return oui('devis_site_majuscules') ? s.toUpperCase() : s;
  };
  P.devisNumero = function (modele, iso) {
    const d = U.ymd(U.dn(iso || auj()));
    const mm = String(d.m).padStart(2, '0'), aa = String(d.y).slice(-2);
    return remplace(modele ? modele.numero : '……../{mm}-{aa}', { mm, aa, aaaa: String(d.y) });
  };
  const qteTxt = q => { const n = n0(q) || 1; return oui('devis_qte_deux_chiffres') && n < 10 && Number.isInteger(n) ? String(n).padStart(2, '0') : String(n).replace('.', ','); };
  const tauxTxt = t => String(t).replace('.', ',') + '%';
  const dateLettres = iso => { const d = U.ymd(U.dn(iso || auj())); return String(d.d).padStart(2, '0') + ' ' + U.MOIS_LONG[d.m - 1] + ' ' + d.y; };

  // ---------- Calcul ----------
  // TVA sur la prestation ; sur le transport seulement si le réglage le demande (les modèles R04 et R05 ne la mettent pas).
  P.devisCalcul = function (r) {
    const qte = n0(r.quantite) || 1, pu = n0(r.prix_ht), tr = n0(r.transport);
    const taux = U.num(r.tva_taux) ?? n0(prm('devis_tva'));
    const presta = qte * pu;
    const ht = presta + tr;
    const base = oui('devis_tva_transport') ? ht : presta;
    const tva = Math.round(base * taux / 100);
    return { qte, pu, presta, tr, ht, taux, tva, ttc: ht + tva };
  };

  // ---------- Client (fiche Prestataires) ----------
  P.devisClient = function (nom) {
    nom = nom || prm('devis_client_defaut');
    const p = S.all('prestataires').find(x => U.norm(x.nom) === U.norm(nom) || (P.matchName && P.matchName(x.nom, nom)));
    const d = U.norm(nom) === U.norm(P.DEVIS_CLIENT_DEF.nom) ? P.DEVIS_CLIENT_DEF : { nom };
    const c = p || d;
    const adr = String(c.adresse || '').trim();
    return {
      nom: c.nom || nom || '',
      bp: adr ? (/^b\.?\s*p/i.test(adr) ? adr : adr) : '',
      rc: c.rccm ? (/^r/i.test(c.rccm) ? c.rccm : 'RC :' + c.rccm) : '',
      niu: c.niu ? (/^niu/i.test(c.niu) ? c.niu : 'NIU : ' + c.niu) : ''
    };
  };

  // ---------- Données du modèle Word ----------
  P.devisData = function (r) {
    if (typeof r !== 'object') r = S.get('devis', r);
    r = r || {};
    const m = P.devisModele(r.prestation) || {};
    const k = P.devisCalcul(r);
    const cl = P.devisClient(r.client);
    const site = r.site || P.devisSiteDe(r.projet);
    const L1 = [{ n: '1', designation: r.designation || remplace(m.designation, { site }), qte: qteTxt(k.qte), pu: f(k.pu), total: f(k.presta) }];
    if (k.tr) L1.push({ n: '2', designation: r.transport_libelle || prm('devis_transport_libelle'), qte: qteTxt(1), pu: f(k.tr), total: f(k.tr) });
    const nb = r.nb === null || r.nb === undefined ? (m.nb || '') : r.nb;
    const nl = L1.length;
    return {
      lieu: prm('devis_lieu'), date: dateLettres(r.date_envoi),
      client_nom: cl.nom, client_bp: cl.bp, client_rc: cl.rc, client_niu: cl.niu,
      numero: r.numero || P.devisNumero(m, r.date_envoi),
      ref: m.ref || '', titre: remplace(m.titre, { site }), site,
      // premier élément (modèle standard) et suivants
      n: L1[0].n, designation: L1[0].designation, qte: L1[0].qte, pu: L1[0].pu, total: L1[0].total,
      autres: L1.slice(1), lignes: L1,
      n_ht: String(nl + 1), n_tva: String(nl + 2), n_ttc: String(nl + 3),
      ht: f(k.ht), tva_taux: tauxTxt(k.taux), tva: f(k.tva), ttc: f(k.ttc), ttc_lettres: P.enLettres ? P.enLettres(k.ttc) : '',
      nb: nb || '', nb_std: nb || '',
      signataire: prm('devis_signataire'), signataire_fonction: prm('devis_signataire_fonction')
    };
  };
  const formatDe = r => ((P.devisModele(r.prestation) || {}).format === 'eies' ? 'eies' : 'standard');

  const CHAMPS = [['lieu', 'Ville'], ['date', 'Date en lettres'], ['client_nom', 'Client'], ['client_bp', 'BP du client'], ['client_rc', 'RC du client'], ['client_niu', 'NIU du client'], ['numero', 'N° du devis'], ['ref', 'Réf. de la prestation'], ['site', 'Site'], ['ht', 'Total HT'], ['tva_taux', 'Taux de TVA'], ['tva', 'Montant de la TVA'], ['ttc', 'Total TTC'], ['ttc_lettres', 'Total TTC en lettres'], ['nb', 'NB'], ['signataire', 'Signataire'], ['signataire_fonction', 'Fonction du signataire']];
  const LIGNE = [['n', 'N°'], ['designation', 'Désignation'], ['qte', 'Quantité'], ['pu', 'Prix unitaire HT'], ['total', 'Coût total HT']];
  const exemple = fmt => () => { const r = S.all('devis').filter(x => x.prix_ht && formatDe(x) === fmt).pop(); return r ? P.devisData(r) : null; };
  if (P.MODELES_DOCS) {
    if (!P.MODELES_DOCS.some(d => d.id === 'devis_standard')) P.MODELES_DOCS.push({ id: 'devis_standard', nom: 'Devis (R02, R04, R05)', ou: 'Bons de commande > Devis', champs: CHAMPS.concat([['n', 'N° de la 1re ligne'], ['designation', 'Désignation de la 1re ligne'], ['qte', 'Quantité'], ['pu', 'Prix unitaire HT'], ['total', 'Coût total HT']]), boucles: { autres: LIGNE }, exemple: exemple('standard'), data: r => P.devisData(r) });
    if (!P.MODELES_DOCS.some(d => d.id === 'devis_eies')) P.MODELES_DOCS.push({ id: 'devis_eies', nom: 'Devis EIES (Ref. 07)', ou: 'Bons de commande > Devis', champs: CHAMPS.concat([['titre', 'Titre de l’étude'], ['n_ht', 'N° de la ligne TOTAL HT'], ['n_tva', 'N° de la ligne TVA'], ['n_ttc', 'N° de la ligne TOTAL TTC']]), boucles: { lignes: LIGNE }, exemple: exemple('eies'), data: r => P.devisData(r) });
  }
  if (P.MODELES_LIVRES) { P.MODELES_LIVRES.devis_standard = 'modeles/devis-standard.docx'; P.MODELES_LIVRES.devis_eies = 'modeles/devis-eies.docx'; }

  const titreDoc = r => 'Devis ' + (r.prestation || '') + ' ' + (r.site || P.devisSiteDe(r.projet) || '');
  P.devisWord = r => (P.remplirModele ? P.remplirModele({ id: 'devis_' + formatDe(r), args: [r.id] }, 'docx', titreDoc(r)) : UI.toast('Modèles indisponibles', 'err'));

  // ---------- Version imprimable (même disposition que le modèle) ----------
  P.devisHtml = function (r) {
    const d = P.devisData(r), eies = formatDe(r) === 'eies';
    const ent = `<p class="dvs-d">${esc(d.lieu)}, le ${esc(d.date)}</p>
      <div class="dvs-cl"><p class="dvs-cn">${esc(d.client_nom)}</p>${[d.client_bp, d.client_rc, d.client_niu].filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('')}</div>
      <p class="dvs-n">Devis n° ${esc(d.numero)}</p>`;
    let tb;
    if (eies) {
      const nr = 2 + d.lignes.length + 3;
      tb = `<table class="dvs-tb"><thead><tr><th class="dvs-ref" rowspan="${nr}">${esc(d.ref)}</th><th colspan="2">Désignation</th><th>Qté</th><th>Prix unitaire</th><th>TOTAL</th></tr></thead><tbody>
        <tr><td colspan="5" class="dvs-tit">${esc(d.titre)}</td></tr>
        ${d.lignes.map(l => `<tr><td class="c">${esc(l.n)}</td><td>${esc(l.designation)}</td><td class="c">${esc(l.qte)}</td><td class="r">${esc(l.pu)}</td><td class="r">${esc(l.total)}</td></tr>`).join('')}
        <tr class="b"><td class="c">${esc(d.n_ht)}</td><td>TOTAL HT</td><td></td><td class="r">${esc(d.ht)}</td><td class="r">${esc(d.ht)}</td></tr>
        <tr class="b"><td class="c">${esc(d.n_tva)}</td><td>TVA : ${esc(d.tva_taux)}</td><td></td><td class="r">${esc(d.tva)}</td><td class="r">${esc(d.tva)}</td></tr>
        <tr class="b"><td class="c">${esc(d.n_ttc)}</td><td>TOTAL TTC</td><td></td><td class="r">${esc(d.ttc)}</td><td class="r">${esc(d.ttc)}</td></tr></tbody></table>`;
    } else {
      tb = `<table class="dvs-tb"><thead><tr><th>Réf.</th><th colspan="2">Désignation</th><th>Quantité</th><th>Prix unitaire HT</th><th>Coût Total HT</th></tr></thead><tbody>
        ${d.lignes.map((l, i) => `<tr>${i === 0 ? `<td class="dvs-ref" rowspan="${d.lignes.length}">${esc(d.ref)}</td>` : ''}<td class="c">${esc(l.n)}</td><td>${esc(l.designation)}</td><td class="c">${esc(l.qte)}</td><td class="r">${esc(l.pu)}</td><td class="r">${esc(l.total)}</td></tr>`).join('')}
        <tr class="b"><td colspan="5">TVA : ${esc(d.tva_taux)}</td><td class="r">${esc(d.tva)}</td></tr>
        <tr class="b"><td colspan="5">TOTAL TTC</td><td class="r">${esc(d.ttc)}</td></tr></tbody></table>`;
    }
    return `<div class="dvs">${ent}${tb}
      <p class="dvs-a">Arrêté le présent devis à la somme de : <b>${esc(d.ttc)}</b> (${esc(d.ttc_lettres)}) <b>francs CFA.</b></p>
      ${d.nb ? `<p class="dvs-nb"><b>NB :</b> ${esc(d.nb)}</p>` : ''}
      <div class="dvs-sig"><p>${esc(d.signataire)}</p><p>${esc(d.signataire_fonction)}</p></div></div>`;
  };
  P.devisImprimer = r => { UI.printDoc(titreDoc(r), P.devisHtml(r), true); const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'dvs-print'); };

  // ---------- Création / modification au modèle ----------
  const projetsListe = () => [...new Set(S.all('projets').map(x => x.nom).concat(S.all('bons_commande').map(x => x.projet)).filter(Boolean))].sort();
  const listeVals = (k, def) => { try { const v = S.listValues(k); return v && v.length ? v : def; } catch (e) { return def; } };

  P.devisCreer = async function (base) {
    base = base || {};
    const M = P.devisModeles();
    const edit = !!base.id;
    const prest0 = base.prestation || (M[0] && M[0].prestation) || '';
    const m0 = P.devisModele(prest0) || {};
    const site0 = base.site || P.devisSiteDe(base.projet);
    const date0 = base.date_envoi || auj();
    const v = {
      prestation: prest0, projet: base.projet || '', site: site0, client: base.client || prm('devis_client_defaut'), date_envoi: date0,
      numero: base.numero || P.devisNumero(m0, date0), designation: base.designation || remplace(m0.designation, { site: site0 }),
      quantite: base.quantite || m0.qte || 1, prix_ht: base.prix_ht ?? m0.prix ?? '', transport: n0(base.transport),
      transport_libelle: base.transport_libelle || prm('devis_transport_libelle'), nb: base.nb ?? m0.nb ?? '', rappel: base.rappel || prm('devis_rappel_defaut'),
      tva_taux: base.tva_taux ?? prm('devis_tva')
    };
    const presta = M.map(m => m.prestation);
    const html = UI.formHtml([
      { key: 'prestation', label: 'Prestation (modèle)', type: 'select', options: presta, value: v.prestation, required: true },
      { key: 'projet', label: 'Projet', value: v.projet, list: projetsListe() },
      { key: 'site', label: 'Site (écrit dans la désignation)', value: v.site },
      { key: 'client', label: 'Client', value: v.client, list: S.all('prestataires').map(x => x.nom).filter(Boolean) },
      { key: 'date_envoi', label: 'Date du devis', type: 'date', value: v.date_envoi },
      { key: 'numero', label: 'N° du devis', value: v.numero },
      { key: 'designation', label: 'Désignation', value: v.designation, full: true },
      { key: 'quantite', label: 'Quantité', type: 'number', value: v.quantite },
      { key: 'prix_ht', label: 'Prix unitaire HT (FCFA)', type: 'money', value: v.prix_ht },
      { key: 'tva_taux', label: 'TVA (%)', type: 'number', value: v.tva_taux },
      { key: 'rappel', label: 'Rappel tant que le BC n’est pas reçu', type: 'select', options: listeVals('rappels_devis', ['Chaque mois']), value: v.rappel }
    ]) + `<div class="dvs-tr"><label class="chk"><input type="checkbox" name="avec_transport" ${v.transport ? 'checked' : ''}> Avec transport</label>
        <label class="fld" data-f="transport_libelle"><span>Libellé</span><input type="text" name="transport_libelle" value="${esc(v.transport_libelle)}"></label>
        <label class="fld" data-f="transport"><span>Montant HT (FCFA)</span><input type="text" inputmode="decimal" name="transport" data-num data-money value="${esc(U.fmtNum(v.transport || prm('devis_transport_montant')))}"></label></div>
      <label class="fld full" data-f="nb"><span>NB (laisser vide s’il n’y en a pas)</span><textarea name="nb" rows="3">${esc(v.nb)}</textarea></label>
      <div class="dvs-calc" aria-live="polite"></div>`;
    let res;
    const btns = [{ label: 'Annuler', value: null }, { label: edit ? 'Enregistrer' : 'Enregistrer le devis', value: 'form', primary: true }];
    res = await UI.modal(edit ? 'Modifier le devis au modèle' : 'Créer un devis au modèle', html, btns, {
      wide: true,
      onOpen: ov => {
        const q = n => ov.querySelector(`[name="${n}"]`);
        let siteAuto = v.site, desAuto = v.designation, numAuto = v.numero;
        const calc = () => {
          const r = UI.readForm(ov);
          const k = P.devisCalcul({ quantite: r.quantite, prix_ht: r.prix_ht, transport: r.avec_transport ? r.transport : 0, tva_taux: r.tva_taux });
          ['transport_libelle', 'transport'].forEach(n => { q(n).disabled = !r.avec_transport; q(n).closest('.fld').classList.toggle('off', !r.avec_transport); });
          ov.querySelector('.dvs-calc').innerHTML = `<table class="dvs-mini"><tr><td>Prestation HT</td><td>${f(k.presta)}</td></tr>${k.tr ? `<tr><td>Transport HT</td><td>${f(k.tr)}</td></tr>` : ''}<tr><td>Total HT</td><td>${f(k.ht)}</td></tr><tr><td>TVA ${esc(tauxTxt(k.taux))}${k.tr && !oui('devis_tva_transport') ? ' (hors transport)' : ''}</td><td>${f(k.tva)}</td></tr><tr class="b"><td>TOTAL TTC</td><td>${f(k.ttc)} FCFA</td></tr></table><p class="help">${esc(P.enLettres ? P.enLettres(k.ttc) : '')} francs CFA</p>`;
        };
        const majModele = () => {
          const m = P.devisModele(q('prestation').value) || {};
          const site = q('site').value;
          if (q('designation').value === desAuto || !q('designation').value) { desAuto = remplace(m.designation, { site }); q('designation').value = desAuto; }
          if (q('numero').value === numAuto || !q('numero').value) { numAuto = P.devisNumero(m, q('date_envoi').value); q('numero').value = numAuto; }
          if (m.prix !== undefined && !edit) q('prix_ht').value = U.fmtNum(m.prix);
          if (!edit) q('nb').value = m.nb || '';
          calc();
        };
        q('prestation').addEventListener('change', majModele);
        q('projet').addEventListener('change', () => { if (q('site').value === siteAuto || !q('site').value) { siteAuto = P.devisSiteDe(q('projet').value); q('site').value = siteAuto; q('site').dispatchEvent(new Event('change')); } });
        q('site').addEventListener('change', () => { const m = P.devisModele(q('prestation').value) || {}; if (q('designation').value === desAuto) { desAuto = remplace(m.designation, { site: q('site').value }); q('designation').value = desAuto; } });
        q('date_envoi').addEventListener('change', () => { if (q('numero').value === numAuto) { numAuto = P.devisNumero(P.devisModele(q('prestation').value), q('date_envoi').value); q('numero').value = numAuto; } });
        ov.addEventListener('input', calc); ov.addEventListener('change', calc);
        calc();
      }
    });
    if (!res) return null;
    const k = P.devisCalcul({ quantite: res.quantite, prix_ht: res.prix_ht, transport: res.avec_transport ? res.transport : 0, tva_taux: res.tva_taux });
    const m = P.devisModele(res.prestation) || {};
    const row = {
      prestation: res.prestation, projet: res.projet, site: res.site, client: res.client, date_envoi: res.date_envoi || auj(), numero: res.numero,
      designation: res.designation, quantite: k.qte, prix_ht: k.pu, transport: res.avec_transport ? k.tr : 0, transport_libelle: res.avec_transport ? res.transport_libelle : null,
      tva_taux: k.taux, montant_ht: k.ht, tva: k.tva, montant: k.ttc, nb: res.nb || '', rappel: res.rappel || prm('devis_rappel_defaut'),
      objet: remplace(m.titre, { site: res.site }) || res.designation
    };
    let id = base.id;
    if (edit) await UI.act('Devis modifié', () => S.update('devis', id, row));
    else {
      Object.assign(row, { statut: 'Devis envoyé, en attente', ordre: S.all('devis').length + 1 });
      const ins = await UI.act('Devis créé', () => S.insert('devis', row));
      id = ins && (ins.id || ins);
    }
    const r = S.get('devis', id) || Object.assign({ id }, row);
    const go = await UI.modal('Devis ' + (edit ? 'modifié' : 'enregistré'), `<p>${esc(r.prestation)} · ${esc(r.site || r.projet || '')} · <b>${f(r.montant)} FCFA TTC</b></p><p class="help">Le devis est dans la liste avec ses relances. Sors-le au modèle de DC :</p>`, [{ label: 'Plus tard', value: null }, { label: 'Imprimer', value: 'print' }, { label: 'Word au modèle', value: 'word', primary: true }]);
    if (go === 'word') await P.devisWord(r);
    else if (go === 'print') P.devisImprimer(r);
    App.render();
    return r;
  };

  // ---------- Tableau des devis : colonnes et actions en plus ----------
  const cfg0 = CFG.devis;
  CFG.devis = function (C) {
    const cfg = cfg0.apply(this, arguments);
    const i = cfg.columns.findIndex(c => c.key === 'objet');
    cfg.columns.splice(i < 0 ? 3 : i, 0, { key: 'site', label: 'Site', width: 110 });
    const j = cfg.columns.findIndex(c => c.key === 'montant');
    if (j >= 0) {
      cfg.columns[j] = Object.assign({}, cfg.columns[j], { label: 'Montant TTC (FCFA)' });
      cfg.columns.splice(j, 0, { key: 'montant_ht', label: 'Montant HT (FCFA)', type: 'money' }, { key: 'transport', label: 'Transport HT', type: 'money' });
    }
    cfg.actions = (cfg.actions || []).concat([
      { label: 'Word', title: 'Devis au modèle Word de DC', run: o => P.devisWord(o.row) },
      { label: 'Imprimer', title: 'Imprimer le devis au modèle', run: o => P.devisImprimer(o.row) },
      { label: 'Modifier', title: 'Changer prestation, transport, prix… (les montants se recalculent)', run: o => P.devisCreer(o.row) }
    ]);
    return cfg;
  };
  const dp0 = P.devisPage;
  P.devisPage = function (el, C) {
    const out = dp0.apply(this, arguments);
    const k = el.querySelector('.section.kpis');
    const bar = document.createElement('div'); bar.className = 'section dvs-bar';
    bar.innerHTML = `<button class="btn primary" data-dvs-new>${UI.lu('file-plus')} Créer un devis au modèle</button><span class="help">Prestation, transport, TVA et total se remplissent seuls. Word et impression gardent la mise en forme des modèles de DC.</span>`;
    bar.querySelector('[data-dvs-new]').onclick = () => P.devisCreer();
    if (k && k.nextSibling) el.insertBefore(bar, k.nextSibling); else el.appendChild(bar);
    return out;
  };

  // Le bouton « Nouveau devis » du haut de la page ouvre aussi le devis au modèle
  const bc1 = P.bc;
  P.bc = function (el) {
    const out = bc1.apply(this, arguments);
    const b = el.querySelector('[data-newdevis]');
    if (b) { b.onclick = () => P.devisCreer(); b.title = 'Créer un devis au modèle de DC (prestation, transport, TVA et total automatiques)'; }
    return out;
  };

  // ---------- Paramètres > Modèles d’impression > Modèles de devis ----------
  const COLS = [['prestation', 'Prestation', 'text'], ['ref', 'Réf.', 'text'], ['format', 'Mise en forme', 'sel'], ['designation', 'Désignation ({site} = nom du site)', 'area'], ['qte', 'Qté', 'num'], ['prix', 'Prix HT', 'num'], ['numero', 'N° ({mm}, {aa}, {aaaa})', 'text'], ['titre', 'Titre (EIES)', 'area'], ['nb', 'NB', 'area']];
  P.cardModelesDevis = function (el) {
    const c = P.card(el, 'Modèles de devis');
    const M = P.devisModeles();
    const cell = (m, i, [k, , t]) => t === 'sel' ? `<select data-dm="${i}" data-k="${k}"><option value="standard" ${m[k] !== 'eies' ? 'selected' : ''}>Standard (R02, R04, R05)</option><option value="eies" ${m[k] === 'eies' ? 'selected' : ''}>Étude (Ref. 07)</option></select>`
      : t === 'area' ? `<textarea rows="2" data-dm="${i}" data-k="${k}">${esc(m[k] || '')}</textarea>`
      : `<input type="text" data-dm="${i}" data-k="${k}" value="${esc(t === 'num' ? U.fmtNum(m[k]) : (m[k] || ''))}" ${t === 'num' ? 'inputmode="decimal" style="width:90px"' : ''}>`;
    c.insertAdjacentHTML('beforeend', `<p class="help">Un modèle par prestation. Le devis prend la désignation, le prix, le numéro, le titre et le NB d’ici ; tout reste modifiable au moment de créer le devis. Les autres réglages (signataire, TVA, transport, client proposé) sont dans Réglages, groupe « Devis ».</p>
      <div class="tw"><table class="grid dvs-pm"><thead><tr>${COLS.map(x => `<th>${esc(x[1])}</th>`).join('')}<th></th></tr></thead><tbody>
      ${M.map((m, i) => `<tr>${COLS.map(x => `<td>${cell(m, i, x)}</td>`).join('')}<td><button class="btn" data-dm-x="${i}" title="Retirer ce modèle">✕</button></td></tr>`).join('')}</tbody></table></div>
      <div class="row-btns"><button class="btn" data-dm-add>+ Ajouter un modèle</button><button class="btn primary" data-dm-save>Enregistrer les modèles</button><button class="btn" data-dm-def>Revenir aux modèles livrés</button></div>`);
    const lire = () => {
      const out = M.map(m => Object.assign({}, m));
      c.querySelectorAll('[data-dm]').forEach(x => { const m = out[+x.dataset.dm]; const k = x.dataset.k; m[k] = (k === 'prix' || k === 'qte') ? U.num(x.value) : x.value; });
      return out.filter(m => String(m.prestation || '').trim());
    };
    const save = async (L2, msg) => { await S.setParam('devis_modeles', JSON.stringify(L2), 'Modèles de devis par prestation'); UI.toast(msg || 'Modèles de devis enregistrés', 'ok'); App.render(); };
    c.querySelector('[data-dm-save]').onclick = async () => {
      const L2 = lire();
      const manque = L2.filter(m => !listeVals('prestations_devis', []).some(p => U.norm(p) === U.norm(m.prestation))).map(m => m.prestation);
      await save(L2, manque.length ? 'Enregistré. Pense à ajouter « ' + manque.join(' », « ') + ' » dans la liste « Prestation d’un devis »' : null);
    };
    c.querySelector('[data-dm-add]').onclick = () => save(lire().concat([{ prestation: 'Nouvelle prestation', ref: '', format: 'standard', designation: '… du site : {site}', qte: 1, prix: 0, numero: '……../{mm}-{aa}/…/PDG/DGA/HSEQ', titre: '', nb: '' }]), 'Modèle ajouté : complète la ligne puis enregistre');
    c.querySelector('[data-dm-def]').onclick = async () => { if (await UI.confirm('Modèles livrés', 'Remettre les 4 modèles livrés (R02, R04, R05, Ref. 07) à la place des modèles actuels ?')) save(P.DEVIS_MODELES_DEF, 'Modèles livrés remis'); };
    c.querySelectorAll('[data-dm-x]').forEach(b => b.onclick = async () => { if (await UI.confirm('Retirer le modèle', 'Retirer le modèle « ' + (M[+b.dataset.dmX].prestation || '') + ' » ?')) save(lire().filter((m, i) => i !== +b.dataset.dmX)); });
    return c;
  };
  const cm0 = P.cardModeles;
  if (cm0) P.cardModeles = function (el) { const out = cm0.apply(this, arguments); P.cardModelesDevis(el); return out; };

  // ---------- Client TRADEX enregistré dans Prestataires (une fois) ----------
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    if (S.param('init_v64_tradex', '') === 'oui') return;
    if (App.edition !== 'vide') {
      const d = P.DEVIS_CLIENT_DEF;
      const ex = S.all('prestataires').find(x => U.norm(x.nom) === U.norm(d.nom) || /^tradex\b/i.test(String(x.nom || '').trim()));
      try {
        if (!ex) await S.insert('prestataires', Object.assign({ ordre: S.all('prestataires').length + 1 }, d));
        else {
          const patch = {};
          for (const k of ['adresse', 'rccm', 'niu', 'activite']) if (U.isBlank(ex[k])) patch[k] = d[k];
          if (Object.keys(patch).length) await S.update('prestataires', ex.id, patch);
        }
      } catch (e) { console.warn('Fiche TRADEX non enregistrée', e); }
    }
    await S.setParam('init_v64_tradex', 'oui', 'Fiche TRADEX SA (client des devis) enregistrée');
  };
})(window);

// v64 (03/11) : Priorité absolue plus contrastée : chaque ligne prend la couleur de son délai (en retard, aujourd’hui, bientôt)
(function (G) {
  const P = G.Pages;
  const pr0 = P.priorite;
  if (!pr0) return;
  P.priorite = function (el, C) {
    const out = pr0.apply(this, arguments);
    el.querySelectorAll('.prio-auto table.evlist tbody tr').forEach(tr => {
      const b = tr.querySelector('[data-ev]'); if (!b) return;
      const e = (C.events || [])[Number(b.dataset.ev)]; if (!e) return;
      const j = e.jours;
      tr.classList.add(j < 0 ? 'pa-retard' : j === 0 ? 'pa-auj' : 'pa-bientot');
      const td = tr.children[1]; if (td && !td.querySelector('.pa-d')) td.innerHTML = `<span class="pa-d">${td.innerHTML}</span>`;
    });
    return out;
  };
})(window);

// v64 (03/11, 15:08) : l’apparence choisie (thème, menu, tableaux) est gardée dans la base, paramètre « apparence » :
// elle revient à l’ouverture suivante, même après une mise à jour du logiciel (le cache du navigateur intégré est refait à chaque installation).
(function (G) {
  const App = G.App, S = G.S;
  const CLE = 'tdb_apparence';
  const local = () => { try { return JSON.parse(localStorage.getItem(CLE) || '{}'); } catch (e) { return {}; } };
  let dernier = '';
  const garder = async () => {
    try {
      const v = JSON.stringify(local());
      if (v === dernier || v === '{}') return;
      dernier = v;
      if (S.param('apparence', '') !== v) await S.setParam('apparence', v, 'Apparence choisie (thème, menu, tableaux)');
    } catch (e) { /* base pas encore chargée */ }
  };
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    try {
      const v = S.param('apparence', '');
      if (v) { dernier = v; if (App.appliquerApparence) App.appliquerApparence(JSON.parse(v)); }
      else await garder();
    } catch (e) { /* valeur abîmée : on garde l’apparence du poste */ }
  };
  // Après chaque choix dans Apparence ou sur le bouton Confort / Compact
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#appar [data-k], [data-dens], #sidetog')) setTimeout(garder, 50); }, true);
})(window);
