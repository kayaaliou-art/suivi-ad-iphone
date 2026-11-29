// Version 1 (suite) : Bons de commande. Le bouton « Nouvelle prestation » ajoute une prestation
// en plus de l’EIES, du permis de bâtir, de l’évaluation du site et de l’autorisation d’implantation.
// Chaque prestation ajoutée a, pour chaque projet : BC reçu, N° de commande, observation, facturé, montant.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  if (L.LISTES && !L.LISTES.prestations_bc) L.LISTES.prestations_bc = 'Prestations ajoutées (Bons de commande)';
  const ETAPES0 = ['1. Non démarré', '2. Devis envoyé', '3. BC reçu', '4. En cours', '5. Dossier ou rapport déposé', '6. Obtenu ou livré'];
  if (L.LISTES && !L.LISTES.etapes_prestation) L.LISTES.etapes_prestation = 'Étapes des prestations ajoutées';
  if (L.DEFAULT_LISTES && !L.DEFAULT_LISTES.etapes_prestation) L.DEFAULT_LISTES.etapes_prestation = ETAPES0.map(x => [x]);
  // Chaque prestation peut avoir ses propres étapes (liste « Étapes · nom »), sinon les étapes communes
  P.cleEtapes = nom => 'etapes_xp_' + U.norm(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  P.etapesPrestation = nom => { const p = nom ? S.listValues(P.cleEtapes(nom)) : []; if (p.length) return p; const l = S.listValues('etapes_prestation'); return l.length ? l : ETAPES0; };
  // Avancement d’une étape : sa place dans la liste (la dernière = 100 %)
  P.pctPrestation = (e, nom) => { const l = P.etapesPrestation(nom); const i = l.indexOf(e); return i < 0 ? 0 : (i + 1) / l.length; };
  // Les listes d’étapes de chaque prestation apparaissent dans Paramètres > Listes de choix
  const inscrire = () => { if (!L.LISTES) return; for (const n of P.bcAutres()) L.LISTES[P.cleEtapes(n)] = 'Étapes de la prestation · ' + n; };
  const rd0 = App.render; App.render = function () { try { inscrire(); } catch (e) { } return rd0.apply(this, arguments); };
  P.bcEtapes = async function (nom) {
    if (P.demanderAdmin && !(await P.demanderAdmin('Personnaliser les étapes'))) return;
    const noms = P.bcAutres(); if (!noms.length) { UI.toast('Crée d’abord une prestation', 'info'); return; }
    nom = nom || P.bcPrestFiltre || noms[0];
    let lu = null;
    const corps = n => `<label>Prestation <select data-pr>${noms.map(x => `<option ${x === n ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <p class="help">Une étape par ligne, dans l’ordre. La dernière vaut 100 % d’avancement. Laisse vide pour reprendre les étapes communes.</p>
      <textarea data-et rows="9" style="width:100%">${esc(S.listValues(P.cleEtapes(n)).join('\n'))}</textarea>
      <p class="muted">Étapes communes : ${esc((S.listValues('etapes_prestation').length ? S.listValues('etapes_prestation') : ETAPES0).join(' · '))}</p>`;
    const v = await UI.modal('Étapes des prestations ajoutées', `<div class="xp-et">${corps(nom)}</div>`, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true }], { onOpen: ov => {
      const box = ov.querySelector('.xp-et');
      const lier = () => { const sel = box.querySelector('[data-pr]'), t = box.querySelector('[data-et]'); const f = () => { lu = { nom: sel.value, etapes: t.value.split('\n').map(x => x.trim()).filter(Boolean) }; }; f(); t.oninput = f; sel.onchange = () => { box.innerHTML = corps(sel.value); lier(); }; };
      lier();
    } });
    if (!v || !lu) return;
    const cle = P.cleEtapes(lu.nom);
    for (const r of S.list(cle)) await S.remove('listes', r.id);
    if (lu.etapes.length) await S.batchInsert('listes', lu.etapes.map((x, i) => ({ liste: cle, valeur: x, nombre: (i + 1) / lu.etapes.length, ordre: i + 1 })));
    UI.toast('Étapes de « ' + lu.nom + ' » enregistrées', 'ok'); App.render();
  };
  P.bcAutres = () => [...new Set(S.listValues('prestations_bc').filter(Boolean))];
  const ieq = (a, b) => String(a || '').trim().toLowerCase() === String(b).toLowerCase();
  const projetsBc = () => [...new Set(S.all('bons_commande').map(r => r.projet).filter(x => !U.isBlank(x)))];
  P.bcPrestFiltre = null;
  const etat = r => {
    if (L.estFacture(r.fact)) return ['Facturé', 'ok'];
    if (/vérifier/i.test(String(r.numero || ''))) return ['N° à vérifier', 'warn'];
    if (ieq(r.bc, 'Oui')) return ['BC reçu, à facturer', 'info'];
    if (/tradex/i.test(String(r.bc || ''))) return ['Par TRADEX', 'grey'];
    if (ieq(r.bc, 'Non')) return ['Pas de BC', 'bad'];
    return ['—', 'none'];
  };

  // Une ligne par projet pour chaque prestation ajoutée
  // l’utilisateur (11/11 16h23) : créer une prestation n’ajoute plus tous les projets. On coche les projets concernés à la création,
  // ou on ajoute une ligne plus tard. Réglage « prestation_tous_projets » (non par défaut) pour revenir à l’ancien fonctionnement.
  if (L.PARAMS && !L.PARAMS.some(x => x.cle === 'prestation_tous_projets')) L.PARAMS.push({ cle: 'prestation_tous_projets', libelle: 'Bons de commande : une prestation ajoutée crée une ligne pour tous les projets (oui / non)', def: 'non', type: 'text', groupe: 'Suivi des projets' });
  const pourTous = () => /^o/i.test(String(S.param('prestation_tous_projets', 'non') || 'non'));
  P.prestationLignesVides = () => S.all('bc_prestations').filter(r => ['etape', 'point', 'bc', 'numero', 'obs', 'fact', 'montant', 'note'].every(k => U.isBlank(r[k])));
  const choisirProjets = async nom => {
    const tous = projetsBc().sort((a, b) => String(a).localeCompare(String(b), 'fr'));
    if (!tous.length) return [];
    let pris = [];
    const v = await UI.modal('Projets concernés par « ' + nom + ' »', `<p class="help">Coche seulement les projets qui ont cette prestation. Les autres ne sont pas touchés. Tu pourras en ajouter plus tard avec « Ajouter » dans le tableau des prestations ajoutées.</p>
      <input type="search" data-cpq placeholder="Chercher un projet…" style="width:100%;margin:4px 0 8px">
      <div class="cp-liste" style="max-height:340px;overflow:auto;columns:2;column-gap:18px">${tous.map((p, i) => `<label style="display:block;break-inside:avoid;padding:2px 0"><input type="checkbox" data-cp="${i}"> ${esc(p)}</label>`).join('')}</div>`,
      [{ label: 'Aucun pour l’instant', value: 'aucun' }, { label: 'Ajouter aux projets cochés', value: 'ok', primary: true }], { onOpen: ov => {
        const maj = () => { pris = [...ov.querySelectorAll('[data-cp]:checked')].map(x => tous[Number(x.dataset.cp)]); };
        ov.querySelectorAll('[data-cp]').forEach(x => { x.onchange = maj; });
        const q = ov.querySelector('[data-cpq]'); if (q) q.oninput = () => { const t = U.norm(q.value); ov.querySelectorAll('.cp-liste label').forEach(l => { l.style.display = !t || U.norm(l.textContent).includes(t) ? 'block' : 'none'; }); };
      } });
    return v === 'ok' ? pris : [];
  };
  const completer = async (noms, projets) => {
    const have = new Set(S.all('bc_prestations').map(r => U.norm(r.projet) + '|' + U.norm(r.prestation)));
    const rows = [];
    for (const n of noms) for (const p of projets) if (!have.has(U.norm(p) + '|' + U.norm(n))) rows.push({ projet: p, prestation: n, ordre: S.all('bc_prestations').length + rows.length + 1 });
    if (rows.length) await S.batchInsert('bc_prestations', rows);
  };
  P.bcNouvellePrestation = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Créer une prestation'))) return;
    const communes = (S.listValues('etapes_prestation').length ? S.listValues('etapes_prestation') : ETAPES0);
    const v = await UI.modal('Nouvelle prestation', UI.formHtml([
      { key: 'nom', label: 'Nom de la prestation', required: true, help: 'En plus de l’EIES, du permis de bâtir, de l’évaluation du site et de l’autorisation d’implantation. Exemples : Étude géotechnique, Notice d’impact, Bornage, Plan topographique.' },
      { key: 'etapes', label: 'Étapes de cette prestation (une par ligne, dans l’ordre)', type: 'textarea', value: communes.join('\n'), help: 'Proposées : les étapes communes. Remplace-les par celles de la prestation (ex. Sondages, Essais en laboratoire, Rapport remis). La dernière vaut 100 %. Tu pourras les changer avec le bouton « Étapes des prestations ».' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Créer la prestation', value: 'form', primary: true }]);
    const nom = String((v && v.nom) || '').trim(); if (!nom) return;
    if (/^(eies|permis|évaluation|evaluation|autorisation)/i.test(nom) && !(await UI.modal('Prestation déjà suivie ?', '<p>« ' + esc(nom) + ' » ressemble à une des 4 prestations déjà suivies. La créer quand même ?</p>', [{ label: 'Annuler', value: null }, { label: 'Créer quand même', value: 'ok', primary: true }]))) return;
    if (!P.bcAutres().some(x => U.norm(x) === U.norm(nom))) await S.insert('listes', { liste: 'prestations_bc', valeur: nom, nombre: null, ordre: S.list('prestations_bc').length + 1 });
    const et = String(v.etapes || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (et.length && et.join('|') !== communes.join('|')) {
      const cle = P.cleEtapes(nom);
      for (const r of S.list(cle)) await S.remove('listes', r.id);
      await S.batchInsert('listes', et.map((x, i) => ({ liste: cle, valeur: x, nombre: (i + 1) / et.length, ordre: i + 1 })));
    }
    const cibles = pourTous() ? projetsBc() : await choisirProjets(nom);
    if (cibles.length) await completer([nom], cibles);
    P.bcPrestFiltre = nom; P.bcTab = 'bc';
    UI.toast('Prestation « ' + nom + ' » créée' + (cibles.length ? ' pour ' + cibles.length + ' projet(s)' : ', sans projet pour l’instant'), 'ok');
    App.render();
    setTimeout(() => { const s = document.querySelector('.bc-autres'); if (s) s.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80);
  };
  // Nouveau projet : ses lignes pour les prestations ajoutées sont créées aussi
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const r = await ins0.apply(this, arguments);
    if (t === 'bons_commande' && row && !U.isBlank(row.projet) && P.bcAutres().length && pourTous()) await completer(P.bcAutres(), [row.projet]);
    return r;
  };
  const upd0 = S.update;
  S.update = async function (t, id, patch) {
    const avant = t === 'bons_commande' && patch && 'projet' in patch ? (S.get('bons_commande', id) || {}).projet : null;
    const r = await upd0.apply(this, arguments);
    if (t === 'bons_commande' && patch && !U.isBlank(patch.projet)) {
      // Projet renommé : ses prestations suivent
      if (!U.isBlank(avant) && avant !== patch.projet) for (const x of S.all('bc_prestations').filter(x => x.projet === avant)) await upd0.call(S, 'bc_prestations', x.id, { projet: patch.projet });
      if (P.bcAutres().length && pourTous()) await completer(P.bcAutres(), [patch.projet]);
    }
    return r;
  };

  CFG.bcPrestations = () => ({
    id: 'bc_prestations', table: 'bc_prestations', title: 'Prestations ajoutées' + (P.bcPrestFiltre ? ' · ' + P.bcPrestFiltre : ''),
    rows: () => S.all('bc_prestations').filter(r => !P.bcPrestFiltre || r.prestation === P.bcPrestFiltre).map(r => ({ row: r, id: r.id, etat: etat(r)[0] })).sort((a, b) => String(a.row.prestation).localeCompare(String(b.row.prestation), 'fr') || String(a.row.projet).localeCompare(String(b.row.projet), 'fr')),
    statusKey: o => o.etat, statusLabel: 'Tous les états',
    newRow: () => ({ prestation: P.bcPrestFiltre || P.bcAutres()[0] || '', ordre: S.all('bc_prestations').length + 1 }),
    help: 'Une ligne par projet et par prestation ajoutée, reliée à Études & Projets (tableau et fiche du projet). Remplis le BC (Oui, Non, TRADEX), le N° de commande, puis « Facturé » quand c’est fait.',
    columns: [
      { key: 'prestation', label: 'Prestation', width: 170, cellCls: 'strong', options: () => P.bcAutres() },
      { key: 'projet', label: 'Projet', width: 170, combo: true, options: () => projetsBc() },
      { key: 'etape', label: 'Étape', options: o => P.etapesPrestation(o && o.row ? o.row.prestation : P.bcPrestFiltre), width: 170 },
      { key: 'point', label: 'Point', type: 'longtext', width: 180 },
      { key: 'bc', label: 'BC', list: 'reponses_bc' },
      { key: 'numero', label: 'N° commande' },
      { key: 'obs', label: 'Observation', list: 'observations_bc' },
      { key: 'fact', label: 'Facturé', options: ['', 'Facturé', 'Non facturé'] },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money' },
      { key: 'etat', label: 'État', calc: true, status: true, get: o => o.etat },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ]
  });

  const bc0 = P.bc;
  P.bc = function (el, C) {
    const out = bc0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('.bc-npr')) {
      const b = document.createElement('button'); b.className = 'btn bc-npr';
      b.innerHTML = UI.lu('circle-plus') + ' Nouvelle prestation'; b.title = 'Ajouter une prestation en plus de l’EIES, du permis de bâtir, de l’évaluation du site et de l’autorisation d’implantation';
      b.onclick = () => P.bcNouvellePrestation();
      const np = hb.querySelector('.bc-np'); if (np) np.after(b); else hb.prepend(b);
    }
    if (P.bcTab === 'devis') return out;
    const noms = P.bcAutres();
    // États des prestations ajoutées sur la carte de chaque projet
    if (noms.length) el.querySelectorAll('[data-bcp]').forEach(btn => {
      const o = (C.bc || []).find(x => x.id === Number(btn.dataset.bcp)); if (!o) return;
      const v = btn.querySelector('.bcp-v'); if (!v) return;
      for (const n of noms) { const r = S.all('bc_prestations').find(x => x.prestation === n && U.norm(x.projet) === U.norm(o.row.projet)); if (!r) continue; const [t, c] = etat(r); v.insertAdjacentHTML('beforeend', `<span class="bcp-e e-${c}"><i>${esc(n.length > 14 ? n.slice(0, 13) + '…' : n)}</i>${esc(t)}</span>`); }
    });
    if (!noms.length) return out;
    // Section des prestations ajoutées
    const sec = document.createElement('div'); sec.className = 'section bc-autres';
    const all = S.all('bc_prestations');
    const k = n => { const l = all.filter(r => r.prestation === n); return { n: l.length, recus: l.filter(r => ieq(r.bc, 'Oui') || /tradex/i.test(r.bc || '')).length, fact: l.filter(r => L.estFacture(r.fact)).length, verif: l.filter(r => /vérifier/i.test(r.numero || '')).length }; };
    sec.innerHTML = `<div class="card"><h2>${UI.lu('circle-plus', 'h2-ic')} Prestations ajoutées</h2>
      <div class="bcp-ks">${noms.map(n => { const x = k(n); return `<button class="bcp-kc ${P.bcPrestFiltre === n ? 'on' : ''}" data-bpf="${esc(n)}"><span class="l">${esc(n)}</span><b>${x.recus}</b><span class="s">BC reçus sur ${x.n}</span><span class="d"><em class="${x.verif ? 't-o' : ''}">${x.verif} à vérifier</em> · ${x.fact} facturé(s)</span></button>`; }).join('')}</div>
      ${P.bcPrestFiltre ? `<div class="pi-filtre"><span>${UI.lu('filter')} Prestation affichée : <b>${esc(P.bcPrestFiltre)}</b></span><button class="btn" data-bpf-x>${UI.lu('x')} Tout afficher</button></div>` : ''}
      <div class="bc-autres-g"></div></div>`;
    const h2 = sec.querySelector('h2'); if (h2) { const be = document.createElement('button'); be.className = 'btn xp-bet'; be.style.marginLeft = 'auto'; be.innerHTML = UI.lu('list-checks') + ' Étapes des prestations'; be.onclick = () => P.bcEtapes(); h2.style.display = 'flex'; h2.style.alignItems = 'center'; h2.style.gap = '8px'; h2.appendChild(be); }
    const vides = P.prestationLignesVides();
    if (vides.length && h2) { const bv = document.createElement('button'); bv.className = 'btn'; bv.innerHTML = UI.lu('trash-2') + ' Retirer les ' + vides.length + ' ligne(s) vide(s)'; bv.title = 'Lignes créées automatiquement pour des projets sans cette prestation (aucune étape, aucun BC, aucun montant)'; bv.onclick = async () => { if (!(await UI.confirm('Retirer les lignes vides', vides.length + ' ligne(s) de prestation sans aucune donnée (créées pour tous les projets) vont être retirées. Les lignes remplies restent. Continuer ?'))) return; for (const r of vides) await S.remove('bc_prestations', r.id); UI.toast(vides.length + ' ligne(s) vide(s) retirée(s)', 'ok'); App.render(); }; h2.appendChild(bv); }
    const syn = el.querySelector('.bc-syn');
    if (syn) syn.after(sec); else el.appendChild(sec);
    sec.querySelectorAll('[data-bpf]').forEach(b => b.onclick = () => { P.bcPrestFiltre = P.bcPrestFiltre === b.dataset.bpf ? null : b.dataset.bpf; App.render(); });
    const x = sec.querySelector('[data-bpf-x]'); if (x) x.onclick = () => { P.bcPrestFiltre = null; App.render(); };
    UI.grid(sec.querySelector('.bc-autres-g'), CFG.bcPrestations());
    return out;
  };

  // ================= Lien avec Études & Projets =================
  const lignesDe = nom => S.all('bc_prestations').filter(r => U.norm(r.projet) === U.norm(nom || '')).sort((a, b) => String(a.prestation).localeCompare(String(b.prestation), 'fr'));
  // Une colonne par prestation ajoutée dans le tableau des projets
  const cp0 = CFG.projets;
  CFG.projets = function (C) {
    const c = cp0.apply(this, arguments);
    const noms = P.bcAutres();
    if (noms.length && c.columns && !c.columns.some(k => String(k.key).startsWith('xp_'))) {
      const i = c.columns.findIndex(k => /etape_eval|point_eval/.test(k.key));
      const cols = noms.map((n, j) => ({ key: 'xp_' + j, label: n, calc: true, width: 150, title: 'Prestation ajoutée : étape et BC (modifiable dans la fiche du projet ou dans Bons de commande)', get: o => { const r = lignesDe(o.row.nom).find(x => x.prestation === n); if (!r) return ''; return [r.etape, etat(r)[0] !== '—' ? etat(r)[0] : ''].filter(Boolean).join(' · '); } }));
      if (i >= 0) c.columns.splice(i + 1, 0, ...cols); else c.columns.push(...cols);
    }
    return c;
  };
  // Fiche du projet : les prestations ajoutées sous les 4 études, modifiables
  const selH = (name, opts, v) => { const o = opts.slice(); if (v && !o.includes(v)) o.push(v); return `<select name="${name}"><option value=""></option>${o.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`; };
  const fp0 = P.ficheProjet;
  P.ficheProjet = async function (id) {
    const o = (App.C.projets || []).find(x => x.id === id);
    const noms = P.bcAutres();
    if (!o || !noms.length) return fp0.apply(this, arguments);
    if (pourTous()) await completer(noms, [o.row.nom]);
    if (!lignesDe(o.row.nom).some(r => noms.includes(r.prestation))) return fp0.apply(this, arguments);
    const m0 = UI.modal;
    UI.modal = function (titre, html, btns, opts) {
      if (String(titre).startsWith('Fiche projet')) {
        UI.modal = m0;
        const on0 = opts && opts.onOpen;
        opts = Object.assign({}, opts || {}, { onOpen: ov => {
          if (on0) on0(ov);
          const tb = ov.querySelector('.fpe-t tbody'); if (!tb) return;
          tb.insertAdjacentHTML('beforeend', lignesDe(o.row.nom).filter(r => noms.includes(r.prestation)).map(r => `<tr class="fpe-xp"><td><b>${esc(r.prestation)}</b><div class="bar sm"><span style="width:${Math.round(P.pctPrestation(r.etape, r.prestation) * 100)}%"></span><b>${Math.round(P.pctPrestation(r.etape, r.prestation) * 100)} %</b></div><small class="muted">prestation ajoutée</small></td>
            <td>${selH('xp:' + r.id + ':etape', P.etapesPrestation(r.prestation), r.etape || '')}</td>
            <td><textarea name="xp:${r.id}:point" rows="3">${esc(r.point || '')}</textarea></td>
            <td>${selH('xp:' + r.id + ':bc', S.listValues('reponses_bc'), r.bc || '')}</td>
            <td><input type="text" name="xp:${r.id}:numero" value="${esc(r.numero || '')}"></td>
            <td>${selH('xp:' + r.id + ':obs', S.listValues('observations_bc'), r.obs || '')}</td>
            <td>${selH('xp:' + r.id + ':fact', ['Facturé', 'Non facturé'], r.fact || '')}</td></tr>`).join(''));
        } });
      }
      return m0.call(this, titre, html, btns, opts);
    };
    try { return await fp0.apply(this, arguments); } finally { UI.modal = m0; }
  };
  const fe0 = P.ficheProjetEnregistrer;
  P.ficheProjetEnregistrer = async function (id, v, archiver) {
    const reste = {}, xp = {};
    for (const [k, val] of Object.entries(v || {})) { const m = /^xp:(\d+):(\w+)$/.exec(k); if (m) { (xp[m[1]] = xp[m[1]] || {})[m[2]] = val || null; } else reste[k] = val; }
    for (const [rid, patch] of Object.entries(xp)) {
      const r = S.get('bc_prestations', Number(rid)); if (!r) continue;
      const diff = {}; for (const [k, val] of Object.entries(patch)) if ((r[k] || null) !== val) diff[k] = val;
      if (Object.keys(diff).length) await S.update('bc_prestations', r.id, diff);
    }
    return fe0.call(this, id, reste, archiver);
  };
})(window);
