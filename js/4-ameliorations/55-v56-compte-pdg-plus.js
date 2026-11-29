// v56 : Compte PDG (Missions), améliorations tirées des bonnes pratiques de suivi des avances et frais de mission :
// 1. Ancienneté des sommes dues (0-30, 31-60, 61-90, plus de 90 jours), comme une balance âgée.
// 2. Demande de confirmation des paiements (mémo DC, un mois ou plusieurs) : situation du compte, sommes dues,
//    cases « payé : oui / non », date et référence du paiement à remplir par la comptabilité.
// 3. Justificatif de chaque opération (liste « justificatifs_pdg » : Reçu, À recevoir, Sans objet) et carte des justificatifs à recevoir.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, f = v => U.fmtNum(Math.round(v || 0));
  const TRANCHES = [[0, 30, '0 à 30 jours'], [31, 60, '31 à 60 jours'], [61, 90, '61 à 90 jours'], [91, Infinity, 'Plus de 90 jours']];
  if (L.LISTES && !L.LISTES.justificatifs_pdg) L.LISTES.justificatifs_pdg = 'Compte PDG : état du justificatif d’une opération';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.justificatifs_pdg) L.DEFAULT_LISTES.justificatifs_pdg = [['Reçu'], ['À recevoir'], ['Sans objet']];
  const aRecevoir = v => /recevoir/i.test(String(v || ''));

  // Reste à régler de chaque ligne due et ancienneté (file d’attente : les paiements couvrent d’abord les plus anciennes)
  P.pdgAnciennete = function (C) {
    const F = C.pdg; if (!F || !F.mensuel) return null;
    const T = C.today;
    const dus = F.rows.filter(o => o.du !== null && o.du > 0 && U.dn(o.row.date) !== null && U.dn(o.row.date) >= F.depuis).sort((a, b) => (U.dn(a.row.date) - U.dn(b.row.date)) || (a.id - b.id));
    let cum = 0;
    const lignes = [];
    for (const o of dus) {
      cum += o.du;
      const reste = Math.min(o.du, Math.max(0, cum - F.paye));
      if (reste > 0) lignes.push({ o, reste, age: T - U.dn(o.row.date) });
    }
    return TRANCHES.map(([a, b, lib]) => { const l = lignes.filter(x => x.age >= a && x.age <= b); return { lib, n: l.length, montant: U.sum(l, x => x.reste), lignes: l }; });
  };

  // Journal : colonne « Justificatif »
  const cp0 = CFG.pdg;
  CFG.pdg = function (C) {
    const c = cp0.apply(this, arguments);
    if (!c.columns.some(x => x.key === 'justificatif')) {
      const i = c.columns.findIndex(x => x.key === 'reference');
      c.columns.splice(i >= 0 ? i + 1 : c.columns.length, 0, { key: 'justificatif', label: 'Justificatif', list: 'justificatifs_pdg', width: 110, tone: (o, v) => aRecevoir(v) ? 'orange' : (/reçu/i.test(v || '') ? 'green' : '') });
    }
    return c;
  };

  // Relevé et demande de confirmation des paiements (mémo DC, A4) : un mois ou plusieurs mois au choix.
  // Réglages (Paramètres > Réglages) : destinataire, copies, interpellation, signataire et fonction.
  const PRM = [
    { cle: 'pdg_conf_dest', libelle: 'Compte PDG, demande de confirmation : destinataire', def: 'Chef Département Finance et Comptabilité (CDFC)', type: 'text' },
    { cle: 'pdg_conf_copies', libelle: 'Compte PDG, demande de confirmation : copies', def: 'PDG, AA', type: 'text' },
    { cle: 'pdg_conf_interp', libelle: 'Compte PDG, demande de confirmation : interpellation', def: 'Bonjour,', type: 'text' },
    { cle: 'pdg_conf_signataire', libelle: 'Compte PDG, demande de confirmation : signataire', def: 'Ton nom', type: 'text' },
    { cle: 'pdg_conf_delai', libelle: 'Compte PDG, demande de confirmation : réponse attendue sous (jours)', def: 7, type: 'number' },
    { cle: 'pdg_conf_fonction', libelle: 'Compte PDG, demande de confirmation : fonction du signataire', def: 'Attaché de Direction', type: 'text' }
  ];
  PRM.forEach(x => { if (L.PARAMS && !L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });
  const prm = k => { const d = PRM.find(x => x.cle === k); return S.param(k, d ? d.def : '') || (d ? d.def : ''); };
  const moisCle = m => U.iso(m).slice(0, 7);

  P.pdgReleve = async function (du, au, seulNonRegles) {
    const C = App.C, F = C.pdg;
    if (!F || !F.mensuel || !F.mois || !F.mois.length) { UI.toast('Aucun mois à imprimer', 'err'); return; }
    if (!du) {
      const liste = F.mois.slice().reverse();
      const opts = sel => liste.map(k => `<option value="${moisCle(k.mois)}" ${moisCle(k.mois) === sel ? 'selected' : ''}>${esc(U.fmtMonth ? U.fmtMonth(k.mois) : k.nom)}</option>`).join('');
      const cur = moisCle(liste[0].mois);
      const v = await UI.modal('Demande de confirmation des paiements', `<p class="help">Choisis un mois, ou plusieurs mois de suite. Le document reprend les montants et laisse à la comptabilité une case « payé : oui / non », la date et la référence du paiement.</p>
        <div class="form"><label class="fld"><span>Du mois</span><select name="du">${opts(cur)}</select></label><label class="fld"><span>Au mois</span><select name="au">${opts(cur)}</select></label>
        <label class="fld"><span>Lignes</span><select name="quoi"><option value="nr">Seulement les sommes non réglées ou en partie</option><option value="tout">Toutes les opérations</option></select></label></div>`,
        [{ label: 'Annuler', value: null }, { label: 'Aperçu', value: 'form', primary: true }]);
      if (!v) return;
      du = v.du; au = v.au; seulNonRegles = v.quoi !== 'tout';
    }
    if (du > au) { const t = du; du = au; au = t; }
    const M = F.mois.filter(k => moisCle(k.mois) >= du && moisCle(k.mois) <= au);
    if (!M.length) { UI.toast('Aucun mois dans ce choix', 'err'); return; }
    const d1 = M[0].mois, d2 = U.edate(M[M.length - 1].mois, 1);
    const debutP = Math.max(d1, F.depuis), finP = d2 - 1;
    // Reste à régler de chaque ligne due (file d’attente) : sert à la colonne « Reste à payer »
    const A = P.pdgAnciennete(C) || [];
    const reste = new Map(); A.forEach(t => t.lignes.forEach(x => reste.set(x.o.id, x.reste)));
    let ops = F.rows.filter(o => { const d = U.dn(o.row.date); return d !== null && d >= d1 && d < d2 && d >= F.depuis && o.du !== null && o.du > 0; })
      .sort((a, b) => (U.dn(a.row.date) - U.dn(b.row.date)) || (a.id - b.id));
    if (seulNonRegles) ops = ops.filter(o => reste.get(o.id) > 0);
    const paiements = F.rows.filter(o => { const d = U.dn(o.row.date); return d !== null && d >= d1 && d < d2 && d >= F.depuis && o.paye; });
    const tous = seulNonRegles ? ops : F.rows.filter(o => { const d = U.dn(o.row.date); return d !== null && d >= d1 && d < d2 && d >= F.depuis && (o.du || o.paye) && !(F.ouverture && o.row.type === 'Solde reporté' && d === F.depuis); })
      .sort((a, b) => (U.dn(a.row.date) - U.dn(b.row.date)) || (a.id - b.id));
    const ch = '☐ Oui &nbsp;☐ Non';
    const td = (v, cls) => `<td class="${cls || ''}">${v === null || v === undefined ? '' : v}</td>`;
    // Libellé tel que saisi (« Ordre de mission du 02 au 04/11/2026 ») ; le type seulement si le libellé est vide ou ne le reprend pas
    const lib = o => { const l = String(o.row.libelle || '').trim(), t = String(o.row.type || '').trim(), dest = String(o.row.destination || '').trim();
      let x = !l ? t : (U.norm(l).startsWith(U.norm(t)) ? l : t + ' : ' + l);
      // Une mission se lit toujours « Ordre de mission du … au … » (dates de la mission reliée dans l’agenda, sinon date de l’opération)
      if (/ordre de mission/i.test(t) && !/\bdu\s+\d/i.test(x)) {
        const m = S.all('missions_pdg').find(r => Number(r.frais_id) === o.id);
        const dd = m ? m.depart : o.row.date, df = m ? m.retour : null;
        const dates = df && df !== dd ? 'du ' + U.fmtDate(dd).slice(0, 5) + ' au ' + U.fmtDate(df) : 'du ' + U.fmtDate(dd);
        const reste = x.replace(/^ordre de mission\s*:?\s*/i, '').trim();
        x = 'Ordre de mission ' + dates + (reste ? ' · ' + reste : '');
      }
      if (dest && !U.norm(x).includes(U.norm(dest))) x += ' à ' + dest;
      return esc(x); };
    const per = M.length === 1 ? 'du mois de ' + (U.fmtMonth ? U.fmtMonth(M[0].mois) : M[0].nom) : 'du ' + U.fmtDate(U.iso(d1)) + ' au ' + U.fmtDate(U.iso(finP));
    const auj = U.todayReal();
    const finVue = Math.min(finP, auj);
    const numero = 'CP-' + du.replace('-', '') + (au !== du ? '-' + au.replace('-', '') : '');
    const retour = U.fmtDate(U.iso(auj + S.paramNum('pdg_conf_delai', 7)));
    const totDu = U.sum(ops, o => o.du), totReste = U.sum(ops, o => reste.get(o.id) || 0);
    // Ancienneté de ce qui reste à payer (à la date du jour), placée près du total
    const age = A.map(t => `<td><span>${esc(t.lib)}</span><b>${f(t.montant)}</b></td>`).join('');
    // Tableau : relevé (toutes les opérations, avec reste dû ligne par ligne) ou sommes non réglées
    let corps;
    if (seulNonRegles) {
      corps = `<thead><tr><th>N°</th><th>Date</th><th>Opération</th><th>Réf.</th><th class="num">Montant dû</th><th class="num">Reste à payer</th><th>Payé ?</th><th>Date du paiement</th><th>Réf. du paiement (OV, PC)</th></tr></thead><tbody>
        ${ops.map((o, i) => '<tr>' + td(i + 1) + td(U.fmtDate(o.row.date)) + td(lib(o)) + td(esc(o.row.reference || '')) + td(f(o.du), 'num') + td(f(reste.get(o.id) || 0), 'num') + td(ch, 'nw') + td('', 'blanc') + td('', 'blanc') + '</tr>').join('') || '<tr><td colspan="9">Aucune somme à confirmer sur cette période.</td></tr>'}
        ${ops.length ? `<tr class="tot"><td colspan="4">Total à confirmer</td><td class="num">${f(totDu)}</td><td class="num">${f(totReste)}</td><td colspan="3"></td></tr>` : ''}</tbody>`;
    } else {
      corps = `<thead><tr><th>N°</th><th>Date</th><th>Opération</th><th>Réf.</th><th class="num">Dû au PDG</th><th class="num">Payé ou avancé</th><th class="num">Reste dû</th><th>Payé ?</th><th>Date du paiement</th><th>Réf. du paiement (OV, PC)</th></tr></thead><tbody>
        <tr class="ouv"><td></td><td>${U.fmtDate(U.iso(debutP))}</td><td colspan="4">${debutP === F.depuis && F.ouverture ? 'Solde reporté (montant dû arrêté au ' + U.fmtDate(U.iso(F.depuis)) + ')' : 'Reste dû reporté du mois précédent'}</td><td class="num">${f(M[0].report)}</td><td colspan="3"></td></tr>
        ${tous.map((o, i) => '<tr>' + td(i + 1) + td(U.fmtDate(o.row.date)) + td(lib(o)) + td(esc(o.row.reference || '')) + td(o.du ? f(o.du) : '', 'num') + td(o.paye ? f(o.paye) : '', 'num') + td(f(o.solde), 'num') + (o.du ? td(ch, 'nw') + td('', 'blanc') + td('', 'blanc') : td('—', 'c') + td('') + td('')) + '</tr>').join('')}
        <tr class="tot"><td colspan="4">Totaux de la période</td><td class="num">${f(U.sum(M, k => k.du))}</td><td class="num">${f(U.sum(M, k => k.paye))}</td><td class="num">${f(M[M.length - 1].fin)}</td><td colspan="3"></td></tr></tbody>`;
    }
    const html = `<div class="cf-memo">
      <div class="cf-top"><div><h1>MEMO</h1><div class="cf-num">Relevé n° ${esc(numero)}</div></div>
        <div class="cf-due"><span>Reste dû au PDG au ${U.fmtDate(U.iso(finVue))}</span><b>${f(M[M.length - 1].fin)} FCFA</b><small>selon notre suivi · réponse souhaitée avant le ${retour}</small></div></div>
      <table class="cf-id"><tbody>
        <tr><td>Date : le ${U.fmtDate(U.iso(auj))}</td></tr>
        <tr class="sh"><td>De (initiateur) : ${esc(prm('pdg_conf_fonction'))}</td></tr>
        <tr class="sh"><td>A (destinataire principal) : ${esc(prm('pdg_conf_dest'))}</td></tr>
        <tr class="sh"><td>Copies : (divers concernés) : ${esc(prm('pdg_conf_copies'))}</td></tr>
        <tr class="sh"><td>Objet : Compte du PDG (missions) : confirmation des paiements ${esc(per)}</td></tr>
      </tbody></table>
      <p>${esc(prm('pdg_conf_interp'))}</p>
      <p>Veuillez trouver ci-dessous l’état du compte du PDG ${esc(per)}${seulNonRegles ? ', limité aux sommes que notre suivi ne montre pas comme réglées' : ''}. Pour chaque somme due, merci de cocher « Oui » ou « Non », et d’indiquer la date et la référence du paiement, puis de nous retourner ce document avant le <b>${retour}</b>.</p>
      <div class="cf-sit"><table class="ptab cf-rec"><tbody>
        <tr><td>Reste dû au PDG au ${U.fmtDate(U.iso(debutP))}</td><td class="num">${f(M[0].report)}</td></tr>
        <tr><td>+ Sommes dues sur la période (missions ${f(U.sum(M, k => k.missions))}, autres ${f(U.sum(M, k => k.autres))})</td><td class="num">${f(U.sum(M, k => k.du))}</td></tr>
        <tr><td>− Paiements et avances enregistrés (${paiements.length})</td><td class="num">${f(U.sum(M, k => k.paye))}</td></tr>
        <tr class="tot"><td>= Reste dû au PDG au ${U.fmtDate(U.iso(finVue))}</td><td class="num">${f(M[M.length - 1].fin)}</td></tr>
      </tbody></table>
      ${A.some(t => t.montant) ? `<table class="cf-age"><caption>Ancienneté de ce qui reste à payer (au ${U.fmtDate(U.iso(auj))})</caption><tbody><tr>${age}</tr></tbody></table>` : ''}</div>
      <h3 class="cf-h">${seulNonRegles ? 'Sommes dues au PDG : paiement à confirmer (' + ops.length + ')' : 'Relevé des opérations de la période (' + tous.length + ')'}</h3>
      <table class="ptab cf-t">${corps}</table>
      <div class="cf-obs"><b>Observations de la comptabilité :</b><br><br><br></div>
      <div class="cf-sig">
        <div>Visa et date de la comptabilité<br><br><br>………………………………</div>
        <div class="r"><b>${esc(prm('pdg_conf_signataire'))}</b><br>${esc(prm('pdg_conf_fonction'))}</div>
      </div>
      <div class="cf-pied">Relevé n° ${esc(numero)} · Compte du PDG ${esc(per)} · établi le ${U.fmtDate(U.iso(auj))}</div></div>`;
    UI.printDoc('Compte du PDG : confirmation des paiements', html, true);
  };

  // Page : bouton du relevé, carte des justificatifs, ancienneté dans la vue d’ensemble
  const head0 = P.head;
  P.head = function (el, title, sub, buttons) {
    const a = Array.prototype.slice.call(arguments);
    if (Array.isArray(buttons) && /compte pdg/i.test(String(title || '')) && !buttons.some(b => b.run === P.pdgReleve) && App.C && App.C.pdg && App.C.pdg.mensuel) {
      a[3] = buttons.slice(); a[3].splice(1, 0, { label: '🖨 Demande de confirmation des paiements', run: () => P.pdgReleve() });
    }
    return head0.apply(this, a);
  };
  const pdg0 = P.pdg;
  P.pdg = function (el, C) {
    const out = pdg0.apply(this, arguments);
    C = C || App.C; const F = C.pdg;
    if (!F || !F.mensuel) return out;
    const k = el.querySelector('.section.kpis');
    const nb = F.rows.filter(o => aRecevoir(o.row.justificatif)).length;
    if (k) {
      k.insertAdjacentHTML('beforeend', UI.kpi({ label: 'Justificatifs à recevoir', value: nb, sub: nb ? 'opération(s) sans pièce reçue' : 'toutes les pièces sont là', tone: nb ? 'orange' : 'green' }));
      const c = k.lastElementChild; c.classList.add('link'); c.title = 'Voir les opérations dont le justificatif est à recevoir';
      c.onclick = () => { P.pdgTab = 'journal'; if (P.gridFiltre) P.gridFiltre.pdg = { titre: 'Justificatifs à recevoir', pred: o => aRecevoir(o.row.justificatif) }; App.render(); };
    }
    return out;
  };
  const vue0 = P.pdgVue;
  P.pdgVue = function (box, C) {
    const A = P.pdgAnciennete(C);
    if (A && A.some(t => t.n)) {
      const c = P.card(box, 'Ancienneté des sommes dues au PDG', 'pdg-age');
      const tot = U.sum(A, t => t.montant);
      c.innerHTML = `<p class="help">Ce qui reste à payer, rangé selon l’âge de chaque somme due (les paiements règlent d’abord les plus anciennes). Au-delà de ${S.paramNum('relance_pdg', 30)} jours, relancer la comptabilité.</p>
        <div class="kpis small">${A.map((t, i) => UI.kpi({ label: t.lib, value: f(t.montant), sub: t.n + ' ligne(s)' + (tot ? ' · ' + Math.round(t.montant / tot * 100) + ' %' : ''), tone: t.n ? (i === 0 ? 'green' : (i === 1 ? 'orange' : 'red')) : '' })).join('')}</div>`;
    }
    return vue0.apply(this, arguments);
  };
})(window);
