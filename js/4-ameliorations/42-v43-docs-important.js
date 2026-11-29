// Version 1 (suite) : « Documents du PDG » devient « Docs Important », avec un onglet par titulaire :
// Documents PDG, DGA, DRHJ, DFC, Documents importants DC (statuts, RCCM, NIU, ACF, RIB…).
// Le bouton « Nouvel onglet » (admin) crée un onglet pour d’autres types de documents.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const NOM = 'Docs Important';
  const DC = 'Documents importants DC';
  const ONGLETS0 = ['Documents PDG', 'DGA', 'DRHJ', 'DFC', DC];
  if (L.LISTES && !L.LISTES.docs_onglets) L.LISTES.docs_onglets = 'Onglets de la page Docs Important';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.docs_onglets) L.DEFAULT_LISTES.docs_onglets = ONGLETS0.map(x => [x]);
  P.docsOnglets = () => { const l = S.listValues('docs_onglets'); return [...new Set((l.length ? l : ONGLETS0).filter(Boolean))]; };
  const catDe = r => (U.isBlank(r.categorie) ? 'Documents PDG' : r.categorie);
  // Pièces d’une personne (PDG, DGA, directeurs)
  const PERSO = ['Carte nationale d’identité (CNI)', 'Passeport', 'Passeport diplomatique ou de service', 'Permis de conduire', 'Visa', 'Carte de séjour', 'Carte d’assurance maladie', 'Carte de vaccination (fièvre jaune)', 'Acte de naissance', 'Certificat de nationalité', 'Contrat de travail', 'Acte de nomination', 'Délégation de signature', 'Diplôme', 'Casier judiciaire'];
  // Dossier administratif de la société (voir la procédure CFCE / DGI au Cameroun)
  const SOCIETE = ['Statuts de la société (notariés)', 'Registre du commerce (RCCM)', 'Numéro d’identifiant unique (NIU) / attestation', 'Attestation de conformité fiscale (ACF)', 'Patente (contribution des patentes)', 'Attestation d’immatriculation CNPS', 'Attestation de non-redevance CNPS', 'RIB BICEC', 'RIB ECOBANK', 'Attestation de domiciliation bancaire', 'Plan de localisation', 'PV d’assemblée générale', 'PV du conseil d’administration', 'Acte de nomination du PDG', 'Pouvoirs et délégations de signature', 'Agréments et autorisations ministérielles', 'Attestation de non-faillite', 'Attestation de non-exclusion des marchés publics (ARMP)', 'Police d’assurance responsabilité civile', 'Police d’assurance multirisque bureaux', 'Certificat de domicile / bail du siège', 'Certification (ISO ou autre)', 'Organigramme', 'Règlement intérieur'];
  // Types de documents proposés : listes modifiables dans Paramètres > Listes de choix
  if (L.LISTES) { if (!L.LISTES.docs_types_personne) L.LISTES.docs_types_personne = 'Docs Important : documents d’une personne (PDG, DGA, directeurs)'; if (!L.LISTES.docs_types_societe) L.LISTES.docs_types_societe = 'Docs Important : documents de la société DC'; }
  if (L.DEFAULT_LISTES) { if (!L.DEFAULT_LISTES.docs_types_personne) L.DEFAULT_LISTES.docs_types_personne = PERSO.map(x => [x]); if (!L.DEFAULT_LISTES.docs_types_societe) L.DEFAULT_LISTES.docs_types_societe = SOCIETE.map(x => [x]); }
  const lst = (k, def) => { const v = S.listValues(k); return v.length ? v : def; };
  const SANS_EXP = /statut|registre|rccm|niu|identifiant|rib|domiciliation|plan de localisation|pv |procès|nomination|organigramme|règlement|naissance|nationalit|diplôme|contrat de travail/i;
  const optionsDe = t => {
    const deja = S.all('docs_pdg').filter(r => catDe(r) === t).map(r => r.document);
    return [...new Set((t === DC ? lst('docs_types_societe', SOCIETE) : /^documents pdg$|^dga$|^drhj$|^dfc$/i.test(t) ? lst('docs_types_personne', PERSO) : []).concat(deja).filter(Boolean))];
  };
  P.docsTab = null;
  const ongletCourant = () => { const l = P.docsOnglets(); return l.includes(P.docsTab) ? P.docsTab : l[0]; };

  // Statut : les pièces sans date de fin (statuts, RCCM, RIB…) sont « sans expiration », pas « à saisir »
  const comp0 = L.compute;
  L.compute = function () {
    const C = comp0.apply(this, arguments);
    for (const o of C.docsPdg || []) { o.cat = catDe(o.row); if (o.statut === 'à saisir' && SANS_EXP.test(o.row.document || '')) o.statut = 'sans expiration'; }
    for (const e of C.events || []) if (e.table === 'docs_pdg') {
      const r = S.get('docs_pdg', e.rowId); if (!r) continue;
      const c = catDe(r); e.sujet = NOM;
      if (c !== 'Documents PDG') e.quoi = String(e.quoi).replace(' du PDG', ' · ' + (c === DC ? 'DC' : c));
    }
    return C;
  };

  const cfg0 = CFG.docsPdg;
  CFG.docsPdg = function (C) {
    const c = cfg0.apply(this, arguments), t = ongletCourant();
    const r0 = c.rows; c.rows = () => r0().filter(o => catDe(o.row) === t);
    c.title = t === DC ? 'Documents importants de Downstream Consulting' : t === 'Documents PDG' ? 'Pièces et documents du PDG' : 'Documents · ' + t;
    const n0 = c.newRow;
    c.newRow = () => { const n = n0 ? n0() : {}; n.categorie = t; const l = S.all('docs_pdg').filter(r => catDe(r) === t); n.titulaire = (l[0] && l[0].titulaire) || (t === DC ? 'Downstream Consulting SA' : t === 'Documents PDG' ? n.titulaire : t); return n; };
    c.columns = c.columns.map(k => k.key === 'document' ? Object.assign({}, k, { combo: true, options: () => optionsDe(t) }) : k.key === 'original' ? Object.assign({}, k, { label: 'Original rangé où ?' }) : k);
    return c;
  };

  P.docsNouvelOnglet = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Créer un onglet'))) return;
    const v = await UI.modal('Nouvel onglet de documents', UI.formHtml([{ key: 'nom', label: 'Nom de l’onglet', required: true, help: 'Exemples : Documents DGA adjoint, Véhicules de service, Assurances, Marchés publics' }]), [{ label: 'Annuler', value: null }, { label: 'Créer l’onglet', value: 'form', primary: true }]);
    if (!v || U.isBlank(v.nom)) return;
    const nom = String(v.nom).trim();
    if (P.docsOnglets().some(x => U.norm(x) === U.norm(nom))) { P.docsTab = P.docsOnglets().find(x => U.norm(x) === U.norm(nom)); App.render(); return; }
    if (!S.list('docs_onglets').length) await S.batchInsert('listes', ONGLETS0.map((x, i) => ({ liste: 'docs_onglets', valeur: x, nombre: null, ordre: i + 1 })));
    await S.insert('listes', { liste: 'docs_onglets', valeur: nom, nombre: null, ordre: S.list('docs_onglets').length + 1 });
    P.docsTab = nom; UI.toast('Onglet « ' + nom + ' » créé', 'ok'); App.render();
  };
  P.docsGererOnglets = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Renommer ou retirer des onglets'))) return;
    const l = P.docsOnglets();
    const n = t => S.all('docs_pdg').filter(r => catDe(r) === t).length;
    const html = `<p class="help">Renomme un onglet (ses documents suivent) ou retire un onglet vide.</p><table class="evlist"><thead><tr><th>Onglet</th><th class="num">Documents</th><th>Retirer</th></tr></thead><tbody>${l.map((t, i) => `<tr><td><input type="text" data-i="${i}" value="${esc(t)}" style="width:100%"></td><td class="num">${n(t)}</td><td>${n(t) ? '<span class="muted">non vide</span>' : `<label><input type="checkbox" data-del="${i}"> retirer</label>`}</td></tr>`).join('')}</tbody></table>`;
    let lu = null;
    const v = await UI.modal('Onglets de Docs Important', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { onOpen: ov => { const f = () => { lu = l.map((t, i) => ({ ancien: t, nv: String(ov.querySelector(`[data-i="${i}"]`).value || '').trim() || t, del: !!(ov.querySelector(`[data-del="${i}"]`) || {}).checked })); }; f(); ov.addEventListener('input', f); ov.addEventListener('change', f); } });
    if (!v || !lu) return;
    for (const x of lu) if (x.nv !== x.ancien && !x.del) for (const r of S.all('docs_pdg').filter(r => catDe(r) === x.ancien)) await S.update('docs_pdg', r.id, { categorie: x.nv });
    for (const r of S.list('docs_onglets')) await S.remove('listes', r.id);
    await S.batchInsert('listes', lu.filter(x => !x.del).map((x, i) => ({ liste: 'docs_onglets', valeur: x.nv, nombre: null, ordre: i + 1 })));
    UI.toast('Onglets enregistrés', 'ok'); App.render();
  };

  // Supprimer un onglet (10/11 17h11 : « là où on ajoute les onglets, permettre de supprimer également »).
  // S’il contient des documents : les déplacer vers un autre onglet, ou les supprimer aussi. Mot de passe administrateur.
  P.docsSupprimerOnglet = async function (t) {
    const l = P.docsOnglets();
    if (l.length <= 1) { UI.toast('Il faut garder au moins un onglet.', 'err'); return; }
    if (P.demanderAdmin && !(await P.demanderAdmin('Supprimer un onglet'))) return;
    const docs = S.all('docs_pdg').filter(r => catDe(r) === t);
    const autres = l.filter(x => x !== t);
    let vers = null, toutSuppr = false;
    if (docs.length) {
      let choixVers = autres[0];
      const v = await UI.modal('Supprimer l’onglet « ' + t + ' »', `<p>Cet onglet contient ${docs.length} document(s).</p><label class="fld"><span>Les déplacer vers l’onglet</span><select data-vers>${autres.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>`,
        [{ label: 'Annuler', value: null }, { label: 'Supprimer aussi les documents', value: 'tout' }, { label: 'Déplacer puis supprimer l’onglet', value: 'deplacer', primary: true }],
        { onOpen: ov => { const sel = ov.querySelector('[data-vers]'); sel.onchange = () => { choixVers = sel.value; }; } });
      if (!v) return;
      if (v === 'tout') { if (!(await UI.confirm('Supprimer les documents', 'Supprimer définitivement les ' + docs.length + ' document(s) de l’onglet « ' + t + ' » ?'))) return; toutSuppr = true; } else vers = choixVers;
    } else if (!(await UI.confirm('Supprimer l’onglet', 'Supprimer l’onglet « ' + t + ' » ?'))) return;
    for (const r of docs) { if (toutSuppr) await S.remove('docs_pdg', r.id); else await S.update('docs_pdg', r.id, { categorie: vers }); }
    if (!S.list('docs_onglets').length) await S.batchInsert('listes', ONGLETS0.map((x, i) => ({ liste: 'docs_onglets', valeur: x, nombre: null, ordre: i + 1 })));
    for (const r of S.list('docs_onglets').filter(r => r.valeur === t)) await S.remove('listes', r.id);
    if (P.docsTab === t) P.docsTab = vers || autres[0];
    UI.toast('Onglet « ' + t + ' » supprimé', 'ok'); App.render();
  };

  const ICONES = [[/pdg/i, 'crown'], [/dga/i, 'user-cog'], [/drhj/i, 'users-round'], [/dfc/i, 'landmark'], [/dc$|importants/i, 'building-2']];
  const icone = t => { for (const [re, n] of ICONES) if (re.test(t)) return n; return 'folder-open'; };
  P.docs_pdg = function (el, C) {
    const t = ongletCourant(); P.docsTab = t;
    const cfg = CFG.docsPdg(C), D = (C.docsPdg || []).filter(o => o.row.document && catDe(o.row) === t);
    const j = S.paramNum('jours_docs_pdg', 90);
    P.head(el, NOM, `Les pièces du PDG, de la DGA, des directions et le dossier administratif de DC. Un document passe « RENOUVELER » ${j} jours avant son expiration et apparaît dans les urgences. Le trombone garde le scan, l’œil l’ouvre.`, [
      { label: 'Nouvel onglet', icon: 'circle-plus', run: () => P.docsNouvelOnglet() },
      { label: 'Gérer les onglets', icon: 'pencil', run: () => P.docsGererOnglets() },
      { label: 'Exporter (Excel)', run: () => G.Exporter.grid(cfg, NOM + ' · ' + t) }
    ]);
    const bar = P.section(el, 'tabs');
    bar.innerHTML = P.docsOnglets().map(x => { const nb = (C.docsPdg || []).filter(o => o.row.document && catDe(o.row) === x), al = nb.filter(o => o.statut === 'EXPIRÉ' || o.statut === 'RENOUVELER').length; return `<button class="tab ${x === t ? 'on' : ''}" data-tab="${esc(x)}">${UI.lu(icone(x))} ${esc(x)} (${nb.length})${al ? ` <span class="badge red">${al}</span>` : ''}</button>`; }).join('') + `<button class="tab tab-add" data-add-tab title="Créer un onglet pour d’autres documents">${UI.lu('plus')}</button>`;
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.docsTab = b.dataset.tab; App.render(); });
    bar.querySelector('[data-add-tab]').onclick = () => P.docsNouvelOnglet();
    bar.querySelectorAll('[data-tab]').forEach(b => { const x = document.createElement('span'); x.className = 'tab-x'; x.title = 'Supprimer l’onglet « ' + b.dataset.tab + ' »'; x.textContent = '×'; x.onclick = ev => { ev.stopPropagation(); P.docsSupprimerOnglet(b.dataset.tab); }; b.appendChild(x); });
    const body = P.section(el, 'tab-body');
    P.section(body, 'kpis').innerHTML = [
      UI.kpi({ label: 'Documents suivis', value: D.length }),
      UI.kpi({ label: 'À jour', value: D.filter(o => o.statut === 'OK' || o.statut === 'sans expiration').length, tone: 'green' }),
      UI.kpi({ label: 'À préparer', value: D.filter(o => o.statut === 'préparer').length, sub: 'dans moins de ' + (j * 2) + ' jours', tone: D.some(o => o.statut === 'préparer') ? 'orange' : '' }),
      UI.kpi({ label: 'À renouveler', value: D.filter(o => o.statut === 'RENOUVELER').length, sub: 'dans moins de ' + j + ' jours', tone: D.some(o => o.statut === 'RENOUVELER') ? 'red' : '' }),
      UI.kpi({ label: 'Expirés', value: D.filter(o => o.statut === 'EXPIRÉ').length, tone: D.some(o => o.statut === 'EXPIRÉ') ? 'red' : 'green' }),
      UI.kpi({ label: 'Date manquante', value: D.filter(o => o.statut === 'à saisir').length, sub: 'expiration à saisir' })
    ].join('');
    if (t === DC && !D.length) {
      const c = P.card(body, 'Dossier administratif conseillé');
      c.innerHTML += `<p class="help">Clique pour créer les lignes de base, puis complète numéros, dates et scans : ${lst('docs_types_societe', SOCIETE).slice(0, 9).map(esc).join(', ')}…</p><button class="btn primary" data-base>${UI.lu('circle-plus')} Créer les lignes de base</button>`;
      c.querySelector('[data-base]').onclick = async () => { await S.batchInsert('docs_pdg', lst('docs_types_societe', SOCIETE).slice(0, 11).map((d, i) => ({ document: d, titulaire: 'Downstream Consulting SA', categorie: DC, ordre: S.all('docs_pdg').length + i + 1 }))); App.render(); };
    }
    UI.grid(P.section(body), cfg);
  };

  // Nom du menu et des recherches
  for (const g of App.MENU || []) for (const it of g.items || []) if (it[0] === 'docs_pdg') { it[1] = NOM; it[2] = 'folder-open'; }
})(window);
