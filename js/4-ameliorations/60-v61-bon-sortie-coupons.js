// v61 (02/11, 23:52) : bon de sortie de coupons, au modèle Word de l’utilisateur (« BON DE SORTIE DE COUPONS », mise en forme gardée telle quelle).
// Coupons carburant mois → onglet « Bon de sortie » :
// 1. l’état du mois est validé (écarts expliqués) ;
// 2. le bon de sortie est produit : une ligne par utilisateur qui reçoit des coupons, montant = coupons de l’état, total ;
// 3. le bon part au PDG pour signature (Word au modèle ou impression) ; la date d’envoi est notée ;
// 4. la fiche de décharge reste disponible pour la remise des coupons.
// Rappel dans les urgences tant que l’état préparé n’est pas validé et que le bon n’est pas envoyé.
// Modèle livré : web/modeles/bon-sortie-coupons.docx (remplaçable dans Paramètres > Modèles d’impression).
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, n0 = v => U.num(v) || 0, f = v => U.fmtNum(Math.round(v || 0));
  const auj = () => U.iso(U.todayReal());

  const PRM = [
    { cle: 'bsc_emetteur', libelle: 'Bon de sortie de coupons : émis par', def: 'Ton nom', type: 'text' },
    { cle: 'bsc_emetteur_fonction', libelle: 'Bon de sortie de coupons : fonction de l’émetteur', def: 'AD /i', type: 'text' },
    { cle: 'bsc_signataire', libelle: 'Bon de sortie de coupons : signataire', def: 'Nom du signataire', type: 'text' },
    { cle: 'bsc_signataire_fonction', libelle: 'Bon de sortie de coupons : fonction du signataire', def: 'Président Directeur General', type: 'text' },
    { cle: 'bsc_numero', libelle: 'Bon de sortie de coupons : numéro proposé (……/MM-AAAA ; {n} = numéro d’ordre de l’année)', def: '……/{mm}-{aaaa}', type: 'text' },
    { cle: 'bsc_rappel_jours', libelle: 'Bon de sortie de coupons : rappel si l’état préparé n’est pas validé après (jours)', def: 0, type: 'number' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); const v = S.param(k, d ? d.def : ''); return U.isBlank(v) ? (d ? d.def : '') : v; };

  const coupMois = m => S.all('coupons_mois').find(r => r.mois === m) || null;
  const dateLettres = iso => { const d = U.ymd(U.dn(iso)); return (d.d === 1 ? '1er' : d.d) + ' ' + U.MOIS_LONG[d.m - 1] + ' ' + d.y; };
  const nomBon = r => { const b = S.all('dotations').find(x => U.norm(x.utilisateur) === U.norm(r.utilisateur)); return (b && b.nom_bon) || r.utilisateur || ''; };
  const obsDefaut = r => { const x = String(r.explication || '').trim(); return /^ras$/i.test(x) ? '' : x; };
  const obs = r => (r.observation !== null && r.observation !== undefined && r.observation !== '' ? r.observation : obsDefaut(r));
  P.bonSortieLignes = m => (P.etatDotations(m).L || []).filter(r => n0(r.coupons) > 0);
  const numeroPropose = m => { const [y, mo] = m.split('-'); const nb = S.all('coupons_mois').filter(r => r.bon_numero && String(r.mois || '').startsWith(y)).length + 1; return String(prm('bsc_numero')).replace('{mm}', mo).replace('{aaaa}', y).replace('{n}', String(nb).padStart(2, '0')); };

  // Données du modèle Word
  P.bonSortieData = function (m) {
    const c = coupMois(m) || {}, L1 = P.bonSortieLignes(m);
    return {
      lieu: S.param('bc_lieu', 'Douala'), date: dateLettres(c.bon_date || auj()), numero: c.bon_numero || numeroPropose(m),
      lignes: L1.map((r, i) => ({ n: String(i + 1), utilisateur: nomBon(r), montant: f(r.coupons), observation: obs(r) })),
      total: f(U.sum(L1.map(r => n0(r.coupons)))),
      emetteur: prm('bsc_emetteur'), emetteur_fonction: prm('bsc_emetteur_fonction'), signataire: prm('bsc_signataire'), signataire_fonction: prm('bsc_signataire_fonction')
    };
  };
  if (P.MODELES_DOCS && !P.MODELES_DOCS.some(d => d.id === 'bon_sortie_coupons')) {
    P.MODELES_DOCS.push({
      id: 'bon_sortie_coupons', nom: 'Bon de sortie de coupons', ou: 'Véhicules et carburant > Coupons carburant mois > Bon de sortie',
      champs: [['lieu', 'Ville'], ['date', 'Date en lettres'], ['numero', 'N° du bon'], ['total', 'Total des coupons'], ['emetteur', 'Émis par'], ['emetteur_fonction', 'Fonction de l’émetteur'], ['signataire', 'Signataire'], ['signataire_fonction', 'Fonction du signataire']],
      boucles: { lignes: [['n', 'N°'], ['utilisateur', 'Utilisateur'], ['montant', 'Montant coupons'], ['observation', 'Observation']] },
      exemple: () => { const ms = [...new Set(S.all('dotations_mois').map(r => r.mois).filter(Boolean))].sort(); return ms.length ? P.bonSortieData(ms[ms.length - 1]) : null; },
      data: m => P.bonSortieData(m)
    });
  }
  if (P.MODELES_LIVRES) P.MODELES_LIVRES.bon_sortie_coupons = 'modeles/bon-sortie-coupons.docx';

  // Version imprimable (même disposition que le modèle)
  P.bonSortieHtml = function (m) {
    const d = P.bonSortieData(m);
    return `<div class="bsc"><div class="bsc-logo"><img src="img/logo-dc.png" alt=""></div>
      <p class="bsc-date">${esc(d.lieu)}, le ${esc(d.date)}</p>
      <h2 class="bsc-t">BON DE SORTIE DE COUPONS</h2><p class="bsc-n">N° ${esc(d.numero)}</p>
      <table class="bsc-tb"><thead><tr><th>N°</th><th>UTILISATEURS</th><th>MONTANT COUPONS</th><th>OBSERVATION</th></tr></thead><tbody>
      ${d.lignes.map(l => `<tr><td class="c">${esc(l.n)}</td><td><b>${esc(l.utilisateur)}</b></td><td class="c"><b>${esc(l.montant)}</b></td><td class="c">${esc(l.observation).replace(/\n/g, '<br>')}</td></tr>`).join('')}
      <tr class="bsc-tot"><td colspan="2"><b>TOTAL</b></td><td class="c"><b>${esc(d.total)}</b></td><td></td></tr></tbody></table>
      <div class="bsc-sig"><div>Émis par : ${esc(d.emetteur)},<br>${esc(d.emetteur_fonction)}</div><div>${esc(d.signataire)},<br>${esc(d.signataire_fonction)}</div></div></div>`;
  };
  P.bonSortieImprimer = m => { UI.printDoc('Bon de sortie de coupons · ' + m, P.bonSortieHtml(m), true); const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'bsc-print'); };
  P.bonSortieWord = m => (P.remplirModele ? P.remplirModele({ id: 'bon_sortie_coupons', args: [m] }, 'docx', 'Bon de sortie de coupons ' + m) : UI.toast('Modèles indisponibles', 'err'));

  const majCoupMois = async (m, row) => { const c = coupMois(m); if (c) await S.update('coupons_mois', c.id, row); else await S.insert('coupons_mois', Object.assign({ mois: m }, row)); };
  P.validerEtatCoupons = async function (m) {
    const e = P.etatDotations(m);
    if (!e.L.length) { UI.toast('Prépare d’abord l’état du mois', 'err'); return; }
    if (e.aExpliquer.length) { const go = await UI.confirm('Écarts sans explication', e.aExpliquer.length + ' ligne(s) ont un écart sans explication. Valider quand même ?'); if (!go) return; }
    if (!(await UI.confirm('Valider l’état du mois', 'Valider l’état des coupons de ' + m + ' ? Le bon de sortie (' + f(e.cou) + ' FCFA) sera prêt à envoyer au PDG.'))) return;
    const c = coupMois(m) || {};
    await S.undoable('Validation de l’état des coupons ' + m, () => majCoupMois(m, { valide_le: auj(), bon_numero: c.bon_numero || numeroPropose(m), bon_date: c.bon_date || auj() }));
    UI.toast('État validé : le bon de sortie est prêt', 'ok'); P.dotTab = 'bon'; App.render();
  };

  // ---------- Onglet « Bon de sortie » ----------
  P.dotBon = function (box, C, m) {
    const e = P.etatDotations(m), c = coupMois(m) || {}, L1 = P.bonSortieLignes(m);
    const etape = !e.L.length ? 0 : !c.valide_le ? 1 : !c.bon_envoye_le ? 2 : 3;
    const st = P.card(box, 'Bon de sortie de coupons · ' + m);
    const pas = [['État du mois préparé', e.L.length ? e.L.length + ' bénéficiaire(s)' : 'à préparer'], ['État validé', c.valide_le ? 'le ' + U.fmtDate(c.valide_le) : 'à valider'], ['Bon envoyé au PDG', c.bon_envoye_le ? 'le ' + U.fmtDate(c.bon_envoye_le) : 'à envoyer'], ['Coupons remis', 'fiche de décharge']];
    st.innerHTML += `<div class="bsc-steps">${pas.map(([t, s], i) => `<div class="bsc-step ${i < etape ? 'ok' : (i === etape ? 'on' : '')}"><b>${i + 1}. ${esc(t)}</b><small>${esc(s)}</small></div>`).join('')}</div>
      <div class="toolbar bsc-tb">
        ${!c.valide_le ? `<button class="btn primary" data-val ${e.L.length ? '' : 'disabled'}>${UI.lu('check')} Valider l’état du mois</button>` : `<button class="btn" data-dev>${UI.lu('undo-2')} Annuler la validation</button>`}
        <button class="btn ${c.valide_le ? 'primary' : ''}" data-w ${c.valide_le ? '' : 'disabled'}>${UI.lu('file-text')} Bon de sortie (Word au modèle)</button>
        <button class="btn" data-p ${c.valide_le ? '' : 'disabled'}>${UI.lu('printer')} Imprimer le bon</button>
        <button class="btn" data-env ${c.valide_le && !c.bon_envoye_le ? '' : 'disabled'}>${UI.lu('send')} Noter « envoyé au PDG »</button>
        <button class="btn" data-dech>${UI.lu('clipboard-signature')} Fiche de décharge</button>
      </div>
      <div class="form bsc-f"><label class="fld"><span>N° du bon</span><input name="bon_numero" value="${esc(c.bon_numero || numeroPropose(m))}"></label><label class="fld"><span>Date du bon</span><input type="date" name="bon_date" value="${esc(c.bon_date || auj())}"></label></div>
      <p class="help">Le bon reprend les coupons de l’état du mois (une ligne par utilisateur qui reçoit des coupons). Le nom écrit sur le bon et l’observation se changent ci-dessous ; le nom est gardé pour les mois suivants (onglet Bénéficiaires, colonne « Nom sur le bon de sortie »).</p>
      <table class="evlist bsc-l"><thead><tr><th>N°</th><th>Utilisateur sur le bon</th><th class="num">Montant coupons</th><th>Observation</th></tr></thead><tbody>
      ${L1.map((r, i) => `<tr><td>${i + 1}</td><td><input data-nom="${esc(r.utilisateur)}" value="${esc(nomBon(r))}"></td><td class="num"><b>${f(r.coupons)}</b></td><td><textarea data-obs="${r.id}" rows="1">${esc(obs(r))}</textarea></td></tr>`).join('') || '<tr><td colspan="4">Aucun coupon distribué dans l’état de ce mois.</td></tr>'}
      <tr class="tot"><td></td><td><b>TOTAL</b></td><td class="num"><b>${f(U.sum(L1.map(r => n0(r.coupons))))}</b></td><td></td></tr></tbody></table>`;
    const q = s => st.querySelector(s);
    if (q('[data-val]')) q('[data-val]').onclick = () => P.validerEtatCoupons(m);
    if (q('[data-dev]')) q('[data-dev]').onclick = async () => { if (P.demanderAdmin && !(await P.demanderAdmin('Annuler la validation de l’état'))) return; await majCoupMois(m, { valide_le: null, bon_envoye_le: null }); App.render(); };
    q('[data-w]').onclick = () => P.bonSortieWord(m);
    q('[data-p]').onclick = () => P.bonSortieImprimer(m);
    q('[data-env]').onclick = async () => { await majCoupMois(m, { bon_envoye_le: auj() }); UI.toast('Bon noté envoyé au PDG', 'ok'); App.render(); };
    q('[data-dech]').onclick = () => { P.dotTab = 'decharge'; App.render(); };
    st.querySelectorAll('.bsc-f input').forEach(i => i.onchange = () => majCoupMois(m, { [i.name]: i.value || null }));
    st.querySelectorAll('[data-nom]').forEach(i => i.onchange = async () => { const b = S.all('dotations').find(x => U.norm(x.utilisateur) === U.norm(i.dataset.nom)); if (b) await S.update('dotations', b.id, { nom_bon: i.value.trim() || null }); });
    st.querySelectorAll('[data-obs]').forEach(i => i.onchange = () => S.update('dotations_mois', Number(i.dataset.obs), { observation: i.value }));
    const pv = P.card(box, 'Aperçu du bon');
    pv.innerHTML += `<div class="memo-screen bsc-prev">${P.bonSortieHtml(m)}</div>`;
  };

  // Onglet ajouté à la page, juste après « État du mois »
  const dot0 = P.dotations;
  P.dotations = function (el, C) {
    const ici = P.dotTab === 'bon';
    if (ici) P.dotTab = '__bon';
    let out; try { out = dot0.apply(this, arguments); } finally { if (ici) P.dotTab = 'bon'; }
    const bar = el.querySelector('.section.tabs');
    const m = P.dotMois || (U.ymd(U.todayReal()).y + '-' + String(U.ymd(U.todayReal()).m).padStart(2, '0'));
    const mc = (el.querySelector('#dotm') || {}).value || m;
    const c = coupMois(mc) || {};
    if (bar && !bar.querySelector('[data-tab="bon"]')) {
      const b = document.createElement('button'); b.className = 'tab' + (ici ? ' on' : ''); b.dataset.tab = 'bon';
      b.innerHTML = 'Bon de sortie' + (c.valide_le ? (c.bon_envoye_le ? ' ✓' : ' (à envoyer)') : '');
      b.onclick = () => { P.dotTab = 'bon'; App.render(); };
      const ref = bar.querySelector('[data-tab="etat"]'); if (ref) ref.after(b); else bar.appendChild(b);
      if (ici) bar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b));
    }
    if (!ici) {
      // Sur « État du mois » : bouton pour valider et passer au bon
      const tb = el.querySelector('.section.tab-body .toolbar');
      if (tb && P.dotTab === 'etat' && !tb.querySelector('[data-bsc]')) { const b = document.createElement('button'); b.className = 'btn ' + (c.valide_le ? '' : 'primary'); b.dataset.bsc = '1'; b.innerHTML = UI.lu(c.valide_le ? 'file-check' : 'check') + (c.valide_le ? ' Bon de sortie' : ' Valider l’état et faire le bon de sortie'); b.onclick = () => (c.valide_le ? (P.dotTab = 'bon', App.render()) : P.validerEtatCoupons(mc)); tb.appendChild(b); }
      return out;
    }
    const body = el.querySelector('.section.tab-body'); if (!body) return out;
    // le sélecteur de mois de l’état reste utile : on garde la barre, on remplace le reste
    const keep = body.querySelector('.card');
    body.innerHTML = ''; if (keep && keep.querySelector('#dotm')) { body.appendChild(keep); keep.querySelector('#dotm').onchange = ev => { P.dotMois = ev.target.value || null; App.render(); }; keep.querySelectorAll('[data-mm]').forEach(b => { const v = b.dataset.mm; b.onclick = () => { const [y, mo] = mc.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + (v === '1' ? 1 : -1), 1)); P.dotMois = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); App.render(); }; }); const pr = keep.querySelector('#dotprep'); if (pr) pr.remove(); }
    P.dotBon(body, C, mc);
    return out;
  };

  // Bénéficiaires : colonne « Nom sur le bon de sortie »
  const ben0 = CFG.dotBenef;
  if (ben0) CFG.dotBenef = function () { const c = ben0.apply(this, arguments); if (!c.columns.some(x => x.key === 'nom_bon')) { const i = c.columns.findIndex(x => x.key === 'utilisateur'); c.columns.splice(i + 1, 0, { key: 'nom_bon', label: 'Nom sur le bon de sortie', width: 240 }); } return c; };

  // Urgences : état préparé non validé, puis bon validé non envoyé
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T) {
    if (ex0) ex0.apply(this, arguments);
    try {
      const d = U.ymd(T), m = d.y + '-' + String(d.m).padStart(2, '0');
      const e = C.dotations && C.dotations.m === m ? C.dotations : P.etatDotations(m), c = coupMois(m) || {};
      if (!e.L.length || !P.bonSortieLignes(m).length) return;
      if (!c.valide_le && d.d > (Number(prm('bsc_rappel_jours')) || 0)) ev({ date: T, quoi: 'Valider l’état des coupons de ' + U.MOIS_LONG[d.m - 1] + ' et envoyer le bon de sortie au PDG', statut: 'à faire', sujet: 'Carburant', page: 'dotations', ord: 133, bloc: 1 });
      else if (c.valide_le && !c.bon_envoye_le) ev({ date: U.dn(c.valide_le) || T, quoi: 'Envoyer le bon de sortie de coupons au PDG (' + f(e.cou) + ' FCFA)', statut: 'à faire', sujet: 'Carburant', page: 'dotations', ord: 133, bloc: 1 });
    } catch (x) { console.warn('Bon de sortie', x); }
  };
  const go0 = App.go;
  App.go = function (page, hl) { const r = go0.apply(this, arguments); return r; };
})(window);
