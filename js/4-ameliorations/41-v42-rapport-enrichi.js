// Version 1 (suite) : rapport du mois enrichi. Ajoute au document A4 : l’essentiel en phrases,
// Études & Projets, factures, versements, achats et stock,
// missions et frais du PDG, moyens généraux, les échéances à venir
// et les observations de l’AD (gardées pour chaque mois).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const ym = d => String(d || '').slice(0, 7);
  const prec = m => { const [y, n] = m.split('-').map(Number); const d = new Date(y, n - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const f = v => U.fmtNum(Math.round(U.n0(v)));
  const somme = (rows, k) => U.sum(rows.map(r => U.n0(typeof k === 'function' ? k(r) : r[k])));
  const evol = (a, b) => { if (!b && !a) return '<span class="muted">=</span>'; if (!b) return '<span class="rap-up">nouveau</span>'; const p = Math.round((a - b) / Math.abs(b) * 100); return p === 0 ? '<span class="muted">=</span>' : `<span class="${p > 0 ? 'rap-up' : 'rap-down'}">${p > 0 ? '+' : ''}${p} %</span>`; };

  // Chiffres d’un mois, pour comparer
  function chiffres(m) {
    const inM = v => ym(v) === m;
    const docs = S.all('prestataire_docs').filter(d => inM(d.date_doc));
    const bcs = docs.filter(d => /commande/i.test(d.type || ''));
    const so = S.all('stock_mouvements').filter(x => /sortie/i.test(x.sens || '') && !x.annule && inM(x.date));
    const vers = S.all('versements').filter(x => inM(x.date));
    return {
      carb: somme(S.all('carburant').filter(x => inM(x.date)), 'montant'),
      ent: somme(S.all('entretien').filter(x => inM(x.date)), 'montant'),
      nbBc: bcs.length, bc: somme(bcs, 'montant'),
      cour: S.all('courrier').filter(x => inM(x.date) && (x.sens || 'Arrivée') === 'Arrivée').length,
      vers: somme(vers, 'montant'), nbVers: vers.length, fraisVers: somme(vers, 'frais'),
      // Compte PDG : sommes dues au PDG dans le mois (missions, dépenses), sans les paiements
      frais: (() => { const F = G.App && G.App.C && G.App.C.pdg; const k = F && F.mois && F.mois.find(x => U.iso(x.mois).slice(0, 7) === m); return k ? k.du : somme(((F && F.rows) || []).filter(o => inM(o.row.date)), o => o.du); })(),
      so: somme(so, x => U.n0(x.quantite) * U.n0(x.prix)), nbSo: so.length,
      bes: S.all('achats_besoins').filter(x => inM(x.date)).length,
      missions: S.all('missions_pdg').filter(x => inM(x.depart)).length,
      dev: S.all('devis').filter(x => inM(x.date_envoi)).length, devMt: somme(S.all('devis').filter(x => inM(x.date_envoi)), 'montant')
    };
  }

  P.rapportPlus = function (C, mois) {
    const inM = v => ym(v) === mois;
    // l’utilisateur (10/11) : seulement les données du mois choisi ; ce qui est « à ce jour » ne s’affiche que pour le mois en cours
    const courant = mois === U.iso(U.todayReal()).slice(0, 7);
    const A = chiffres(mois), B = chiffres(prec(mois));
    const lab = P.moisLabel ? P.moisLabel(prec(mois)) : prec(mois);
    // ----- L’essentiel en phrases -----
    const pr = C.projets || [];
    const bloques = pr.filter(o => o.situation === 'BLOQUÉ'), enCours = pr.filter(o => o.situation === 'En cours'), finis = pr.filter(o => o.situation === 'Terminé');
    const aFact = pr.filter(o => o.aFacturer);
    const urgR = (C.events || []).filter(e => e.jours < 0);
    const ess = [];
    if (A.carb || B.carb) ess.push(`Carburant : ${f(A.carb)} FCFA, ${A.carb >= B.carb ? 'en hausse' : 'en baisse'} par rapport à ${esc(lab)} (${f(B.carb)} FCFA).`);
    if (A.dev) ess.push(`${A.dev} devis émis pour ${f(A.devMt)} FCFA.`);
    if (A.nbBc) ess.push(`${A.nbBc} bon(s) de commande émis pour ${f(A.bc)} FCFA.`);
    if (pr.length && courant) ess.push(`${enCours.length} projet(s) en cours, ${bloques.length} bloqué(s), ${finis.length} terminé(s)${aFact.length ? ', ' + aFact.length + ' à facturer' : ''}.`);
    if (A.nbVers) ess.push(`${A.nbVers} versement(s) bancaire(s) ou mobile(s) pour ${f(A.vers)} FCFA${A.fraisVers ? ', dont ' + f(A.fraisVers) + ' FCFA de frais' : ''}.`);
    if (A.nbSo) ess.push(`${A.nbSo} sortie(s) de stock vers les unités, pour une valeur de ${f(A.so)} FCFA.`);
    if (courant) ess.push(urgR.length ? `${urgR.length} échéance(s) encore en retard à ce jour : à régler en priorité.` : 'Aucune échéance en retard à ce jour.');

    // ----- Comparaison -----
    const L = [['Carburant (FCFA)', A.carb, B.carb], ['Entretien des véhicules (FCFA)', A.ent, B.ent], ['Bons de commande (nombre)', A.nbBc, B.nbBc], ['Bons de commande (FCFA)', A.bc, B.bc], ['Courrier arrivé', A.cour, B.cour], ['Versements bancaires/mobiles (FCFA)', A.vers, B.vers], ['Frais du PDG (FCFA)', A.frais, B.frais], ['Sorties de stock (valeur FCFA)', A.so, B.so], ['Besoins des unités exprimés', A.bes, B.bes], ['Missions du PDG', A.missions, B.missions], ['Devis émis', A.dev, B.dev], ['Devis émis (FCFA)', A.devMt, B.devMt]].filter(x => (x[1] || x[2]) && !(/^Bons de commande/.test(x[0]) && !A.nbBc));

    // ----- Blocs -----
    const fp = S.all('factures_paiements').filter(x => Number(x.annee) === Number(mois.slice(0, 4)) && Number(x.mois) === Number(mois.slice(5)) && P.facturePayee(x));
    const factMt = id => { const r = S.get('factures', id); return r ? U.n0(r.montant) : 0; };
    const nbFact = S.all('factures').length;
    const vers = S.all('versements').filter(x => inM(x.date));
    const typeV = v => (P.typeVersement ? P.typeVersement(v.banque) : 'Banque');
    const parType = {}; vers.forEach(v => { const t = typeV(v); parType[t] = (parType[t] || 0) + U.n0(v.montant); });
    const so = S.all('stock_mouvements').filter(x => /sortie/i.test(x.sens || '') && !x.annule && inM(x.date));
    const parDir = {}; so.forEach(x => { const d = x.unite ? (P.directionDe ? P.directionDe(x.unite) : x.unite) : 'Sans unité'; parDir[d] = (parDir[d] || 0) + 1; });
    const topDir = Object.entries(parDir).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d, n]) => esc(d) + ' (' + n + ')').join(', ');
    const rec = S.all('achats_receptions').filter(x => inM(x.date));
    const mis = S.all('missions_pdg').filter(x => inM(x.depart));
    const frais = S.all('frais_pdg').filter(x => inM(x.date));
    const epi = S.all('epi_dotations').filter(x => inM(x.date_remise));
    const enc = S.all('encres_mouvements').filter(x => /sortie/i.test(x.sens || '') && !x.annule && inM(x.date));
    const pannes = S.all('parc_info').filter(x => /panne|mauvais|hors/i.test(x.etat || ''));
    const ns = S.all('notes_service').filter(x => inM(x.date));
    const pts = S.all('historique_projets').filter(x => inM(x.date_point));
    const moy = pr.length ? Math.round(U.sum(pr.map(o => U.n0(o.global))) / pr.length * 100) : 0;
    const blk = (ic, t, lignes) => { const l = lignes.filter(Boolean); return l.length ? `<div class="rap-bx"><h4>${UI.lu(ic)} ${esc(t)}</h4><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''; };
    const blocs = [
      blk('folder-kanban', 'Études & Projets', [courant && pr.length && `<b>${pr.length}</b> projet(s) : ${enCours.length} en cours, ${bloques.length} bloqué(s), ${finis.length} terminé(s)`, courant && pr.length && `Avancement moyen : <b>${moy} %</b>`, courant && aFact.length && `${aFact.length} obtenu(s) à facturer`, pts.length && `${pts.length} point(s) d’avancement notés dans le mois`, courant && bloques.length && `Bloqués : ${bloques.slice(0, 4).map(o => esc(o.row.nom || '')).join(', ')}`]),
      blk('receipt', 'Factures Siège & PDG', [nbFact && `<b>${fp.length}</b> facture(s) payée(s) dans le mois sur ${nbFact} suivies`, fp.length && `Montant payé : ${f(U.sum(fp.map(x => U.n0(x.montant) || factMt(x.facture_id))))} FCFA`, nbFact - fp.length > 0 && `${nbFact - fp.length} restent à payer ou sans paiement noté ce mois`]),
      blk('landmark', 'Versements bancaires/mobiles', [vers.length && `<b>${vers.length}</b> versement(s) pour ${f(A.vers)} FCFA`, ...Object.entries(parType).map(([t, v]) => `${esc(t)} : ${f(v)} FCFA`), A.fraisVers && `Frais et taxes : ${f(A.fraisVers)} FCFA`]),
      blk('package', 'Achats et stock', [A.bes && `<b>${A.bes}</b> besoin(s) exprimé(s) par les unités`, rec.length && `${rec.length} réception(s) de commande`, so.length && `${so.length} sortie(s) de stock, valeur ${f(A.so)} FCFA`, topDir && `Unités servies : ${topDir}`]),
      blk('plane', 'Missions et frais du PDG', [mis.length && `<b>${mis.length}</b> mission(s) ou voyage(s) : ${mis.slice(0, 3).map(x => esc(x.destination || x.objet || '')).join(', ')}`, frais.length && `${frais.length} opération(s) au compte : ${f(A.frais)} FCFA dus au PDG`, (() => { const F = G.App && G.App.C && G.App.C.pdg; const x = F && F.mois && F.mois.find(k => U.iso(k.mois).slice(0, 7) === mois); return x ? `Payé ou avancé : ${f(x.paye)} FCFA · reste dû en fin de mois : <b>${f(x.fin)} FCFA</b>` : ''; })()]),
      blk('hard-hat', 'Moyens généraux', [epi.length && `${epi.length} dotation(s) d’EPI remise(s)`, enc.length && `${U.sum(enc.map(x => U.n0(x.quantite) || 1))} cartouche(s) d’encre sortie(s)`, courant && pannes.length && `${pannes.length} poste(s) informatique(s) en panne ou hors service`, ns.length && `${ns.length} note(s) de service`])
    ].join('');

    // ----- Matrice d’Eisenhower -----
    let mat = '';
    if (P.eisCase && courant) {
      const n = { q1: 0, q2: 0, q3: 0, q4: 0 }; (C.events || []).forEach(e => n[P.eisCase(e, C)]++);
      const Q = [['q1', 'flame', 'Faire maintenant'], ['q2', 'calendar-clock', 'Planifier'], ['q3', 'users', 'Déléguer'], ['q4', 'eye-off', 'Reporter ou abandonner']];
      mat = `<div class="rap-blk"><h3>Priorités à ce jour (matrice d’Eisenhower)</h3><div class="rap-eis">${Q.map(([q, ic, t]) => `<div class="eis-${q}"><span class="eis-ic">${UI.lu(ic)}</span><b>${n[q]}</b><small>${t}</small></div>`).join('')}</div></div>`;
    }
    // ----- Échéances des 30 prochains jours -----
    const av = !courant ? [] : (C.events || []).filter(e => e.jours >= 0 && e.jours <= 30).sort((a, b) => a.jours - b.jours).slice(0, 10);
    const ech = av.length ? `<div class="rap-blk"><h3>À venir dans les 30 jours <small>${av.length}</small></h3><ul class="rap-ul2">${av.map(e => `<li>${U.fmtDate(U.iso(e.date))} · ${esc(e.quoi)} <i>(${esc(e.sujet || '')})</i></li>`).join('')}</ul></div>` : '';
    // ----- Observations -----
    const obs = S.param('rap_obs_' + mois, '');
    return `<div class="rap-blk rap-ess"><h3>L’essentiel du mois</h3><ul>${ess.map(x => `<li>${x}</li>`).join('')}</ul></div>
      ${blocs ? `<div class="rap-blk"><h3>Par domaine</h3><div class="rap-bxs">${blocs}</div></div>` : ''}
      ${ech}
      <div class="rap-blk rap-obs"><h3>Observations et propositions de l’AD</h3><textarea class="rap-obs-t" rows="4" placeholder="Écris ici tes remarques pour le PDG : difficultés, besoins, propositions… (gardé pour ce mois)">${esc(obs)}</textarea></div>`;
  };

  const r0 = P.rapport;
  P.rapport = function (el, C) {
    const out = r0.apply(this, arguments);
    const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
    const a4 = el.querySelector('.rap-a4'), sign = a4 && a4.querySelector('.rap-sign');
    if (!a4) return out;
    const box = document.createElement('div'); box.className = 'rap-plus'; box.innerHTML = P.rapportPlus(C, mois);
    // « L’essentiel » juste sous les chiffres clés, le reste avant les signatures
    const ess = box.querySelector('.rap-ess'), kp = a4.querySelector('.rap-kpis');
    if (ess && kp) kp.after(ess);
    if (sign) sign.before(box); else a4.appendChild(box);
    const t = a4.querySelector('.rap-obs-t');
    if (t) {
      let tm = null;
      t.addEventListener('input', () => { t.textContent = t.value; clearTimeout(tm); tm = setTimeout(() => S.setParamCalme('rap_obs_' + mois, t.value, 'Rapport du mois : observations de l’AD'), 600); });
      t.addEventListener('blur', () => S.setParamCalme('rap_obs_' + mois, t.value, 'Rapport du mois : observations de l’AD'));
    }
    return out;
  };
})(window);
