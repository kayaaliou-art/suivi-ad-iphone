// Lot du 13/11 09h30 () : la « Synthèse (A4) » de Versements banque et mobile est faite sur le modèle de celle du
// Compte PDG : en-tête DC, cartes chiffrées, graphiques sur 12 mois, tableaux mois par mois, engagements, derniers
// versements, signatures. Réglages : vers_sig1, vers_sig2, vers_synthese_lignes (groupe « Documents et signatures »).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc, f = v => (v === null || v === undefined || v === '' || !v ? '' : U.fmtNum(v));
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Documents et signatures' }); };
  par('vers_sig1', 'Synthèse Versements : signature 1', 'Établi par l’Attaché(e) de Direction');
  par('vers_sig2', 'Synthèse Versements : signature 2', 'Vu par le Président Directeur Général');
  par('vers_synthese_lignes', 'Synthèse Versements : nombre de derniers versements listés', '12');
  const COUL = ['#dc1d24', '#666b70', '#2f5597', '#f4a259', '#7fb069', '#9c6ade', '#b9bcc0', '#e07a5f'];

  P.syntheseHtmlVersements = function () {
    const O = P.syOutils, C = App.C, T = C.today, an = C.year || U.ymd(T).y;
    const rows = S.all('versements').filter(r => r.date && U.n0(r.montant));
    const d = r => U.dn(r.date), ym = j => { const x = U.ymd(j); return x.y * 12 + (x.m - 1); };
    const cur = ym(T);
    const mois = []; for (let i = 11; i >= 0; i--) mois.push(cur - i);
    const nomMois = k => U.fmtMonth ? U.fmtMonth(U.make(Math.floor(k / 12), (k % 12) + 1, 1)) : ((k % 12) + 1) + '/' + Math.floor(k / 12);
    const canaux = [...new Set(rows.map(r => r.banque || 'Autre'))].sort((a, b) => U.sum(rows.filter(r => (r.banque || 'Autre') === b), r => U.n0(r.montant)) - U.sum(rows.filter(r => (r.banque || 'Autre') === a), r => U.n0(r.montant)));
    const tot = (k, c) => U.sum(rows.filter(r => ym(d(r)) === k && (!c || (r.banque || 'Autre') === c)), r => U.n0(r.montant));
    const duMois = rows.filter(r => ym(d(r)) === cur), deLAn = rows.filter(r => U.ymd(d(r)).y === an);
    const totMois = U.sum(duMois, r => U.n0(r.montant)), totAn = U.sum(deLAn, r => U.n0(r.montant)), frais = U.sum(deLAn, r => U.n0(r.frais));
    const mobile = c => /orange|momo|mtn|mobile/i.test(c);
    const totMobileMois = U.sum(duMois.filter(r => mobile(r.banque || '')), r => U.n0(r.montant));
    const V = C.versements || {}, eng = V.engagements || [];
    const faits = eng.filter(e => /fait/i.test(e.statut || '')).length, retard = eng.filter(e => /retard/i.test(e.statut || '')).length;
    const g1 = O.imageGraphique({ type: 'bar', data: { labels: mois.map(nomMois), datasets: canaux.map((c, i) => ({ label: c, data: mois.map(k => tot(k, c)), backgroundColor: COUL[i % COUL.length], borderRadius: 2 })) }, options: { scales: { x: { stacked: true, ticks: { font: { size: 9 } } }, y: { stacked: true, ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } } } } }, 640, 230);
    const parCanalAn = canaux.map(c => [c, U.sum(deLAn.filter(r => (r.banque || 'Autre') === c), r => U.n0(r.montant))]).filter(x => x[1] > 0);
    const g2 = parCanalAn.length ? O.imageGraphique({ type: 'doughnut', data: { labels: parCanalAn.map(x => x[0]), datasets: [{ data: parCanalAn.map(x => x[1]), backgroundColor: COUL }] }, options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 9, font: { size: 9 } } } } } }, 320, 200) : '';
    const benef = [...new Set(deLAn.map(r => r.beneficiaire || '—'))].map(b => [b, U.sum(deLAn.filter(r => (r.beneficiaire || '—') === b), r => U.n0(r.montant)), deLAn.filter(r => (r.beneficiaire || '—') === b).length]).sort((a, b) => b[1] - a[1]);
    const g3 = benef.length ? O.imageGraphique({ type: 'bar', data: { labels: benef.slice(0, 6).map(x => x[0]), datasets: [{ label: 'Versé en ' + an, data: benef.slice(0, 6).map(x => x[1]), backgroundColor: '#666b70', borderRadius: 3 }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { ticks: { callback: v => U.fmtNum(v), font: { size: 9 } } }, y: { ticks: { font: { size: 9 } } } } } }, 320, 200) : '';
    const n = Math.max(1, Math.min(40, U.n0(S.param('vers_synthese_lignes', '12')) || 12));
    const derniers = rows.slice().sort((a, b) => d(b) - d(a)).slice(0, n);
    const moisActifs = mois.filter(k => tot(k) > 0);
    return `<div class="sy sy-vers">
      ${O.entete('VERSEMENTS BANQUE ET MOBILE · SYNTHÈSE', 'Au ' + esc(U.fmtDate(U.iso(T))) + ' · année ' + an + ' · montants en FCFA')}
      <div class="sy-ks">
        ${O.carte('Versé ce mois', f(totMois) || '0', duMois.length + ' versement(s)', 'main')}
        ${O.carte('Versé en ' + an, f(totAn) || '0', deLAn.length + ' versement(s)' + (frais ? ' · frais ' + f(frais) : ''))}
        ${O.carte('Engagements du mois', eng.length ? faits + ' sur ' + eng.length : '—', retard ? retard + ' en retard' : (eng.length ? (faits === eng.length ? 'tout est fait' : 'à faire avant l’échéance') : 'aucun engagement'), retard ? 'red' : (eng.length && faits === eng.length ? 'green' : ''))}
        ${O.carte('Orange Money et MoMo', f(totMobileMois) || '0', 'ce mois · ' + duMois.filter(r => mobile(r.banque || '')).length + ' dépôt(s)')}
      </div>
      <h2>Versements sur 12 mois, par banque ou service</h2>
      <div class="sy-g1">${g1}</div>
      <div class="sy-g2"><div><h3>Répartition ${an} par banque ou service</h3>${g2 || '<p class="sy-vide">Aucun versement cette année.</p>'}</div><div><h3>Bénéficiaires ${an}</h3>${g3 || '<p class="sy-vide">Aucun versement cette année.</p>'}</div></div>
      <div class="sy-2c">
        <div><h2>Mois par mois</h2><table class="sy-tb"><thead><tr><th>Mois</th>${canaux.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
          ${(moisActifs.length ? moisActifs : [cur]).map(k => `<tr><td>${esc(nomMois(k))}</td>${canaux.map(c => `<td class="r">${f(tot(k, c))}</td>`).join('')}<td class="r"><b>${f(tot(k)) || '0'}</b></td></tr>`).join('')}
          <tr class="tot"><td>Total 12 mois</td>${canaux.map(c => `<td class="r">${f(U.sum(mois, k => tot(k, c)))}</td>`).join('')}<td class="r">${f(U.sum(mois, k => tot(k))) || '0'}</td></tr></tbody></table></div>
        <div>${eng.length ? `<h2>Engagements récurrents</h2><table class="sy-tb"><thead><tr><th>Engagement</th><th>Échéance</th><th>Versé ce mois</th><th>État</th></tr></thead><tbody>
          ${eng.map(e => `<tr><td><b>${esc(e.row.objet || '')}</b><br>${esc([e.row.banque, e.row.beneficiaire].filter(Boolean).join(' · '))}</td><td>${e.row.jour_limite ? 'le ' + e.row.jour_limite : 'fin du mois'}</td><td class="r">${f(e.verseMois) || '0'}</td><td class="${/retard/i.test(e.statut || '') ? 'rouge' : ''}">${esc(e.statut || '')}</td></tr>`).join('')}</tbody></table>` : ''}
          <h2>Par bénéficiaire en ${an}</h2><table class="sy-tb"><thead><tr><th>Bénéficiaire</th><th>Versements</th><th>Montant</th></tr></thead><tbody>
          ${benef.map(x => `<tr><td>${esc(x[0])}</td><td class="r">${x[2]}</td><td class="r">${f(x[1])}</td></tr>`).join('') || '<tr><td colspan="3">Aucun versement.</td></tr>'}
          <tr class="tot"><td>Total</td><td class="r">${deLAn.length}</td><td class="r">${f(totAn) || '0'}</td></tr></tbody></table></div>
      </div>
      <h2>Derniers versements</h2>
      <table class="sy-tb"><thead><tr><th>Date</th><th>Banque ou service</th><th>Bénéficiaire</th><th>Objet</th><th>Référence</th><th>Déposant</th><th>Montant</th></tr></thead><tbody>
        ${derniers.map(r => `<tr><td>${esc(U.fmtDate(r.date) || '')}</td><td>${esc(r.banque || '')}</td><td>${esc(r.beneficiaire || '')}</td><td>${esc(r.objet || '')}</td><td>${esc(r.reference || '')}</td><td>${esc(r.deposant || '')}</td><td class="r">${f(r.montant)}</td></tr>`).join('') || '<tr><td colspan="7">Aucun versement noté.</td></tr>'}
      </tbody></table>
      ${O.signatures(S.param('vers_sig1', 'Établi par l’Attaché(e) de Direction'), S.param('vers_sig2', 'Vu par le Président Directeur Général'))}
    </div>`;
  };
  P.imprimerSyntheseVersements = function () {
    UI.printDoc('Versements banque et mobile · synthèse', P.syntheseHtmlVersements(), true);
    if (P.fitA4) P.fitA4();
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try { if (App.page === 'versements' && P.syOutils) { const b = document.querySelector('#main .page-head [data-syn]'); if (b) b.onclick = () => P.imprimerSyntheseVersements(); } } catch (e) { /* */ }
    return out;
  };
})(window);
