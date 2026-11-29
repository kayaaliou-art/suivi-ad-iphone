// Lot du 13/11 (choix de l’utilisateur : améliorations 1 et 3).
// 1. Une seule fenêtre par projet : la fiche du projet reste la fenêtre du point (: « pour le point j’aime la fiche
//    du projet ») ; le dossier (chiffres, délais et pièces, journal, facture, interlocuteurs, frise) s’y range en onglets.
//    La fiche et le dossier gardent chacun leur code : ce fichier leur donne le même titre et la même barre d’onglets,
//    et enregistre ce qui est saisi avant de passer d’un onglet à l’autre.
// 3. Point des projets en un clic : « Faire le point » enchaîne les fiches, puis propose d’archiver et d’imprimer.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Études et projets' }); };
  par('projet_fenetre_unique', 'Projet : fiche et dossier réunis dans une seule fenêtre à onglets (oui / non)', 'oui');
  par('point_enchainer', 'Faire le point : proposer à la fin d’archiver le point et d’imprimer le rapport (oui / non)', 'oui');
  par('point_sans_pause', 'Faire le point : passer au projet suivant sans fenêtre intermédiaire (oui / non)', 'oui');
  const oui = (cle, def) => { try { return !/^n/i.test(String(S.param(cle, def || 'oui') || def || 'oui')); } catch (e) { return true; } };
  const unique = () => oui('projet_fenetre_unique');

  // ---------- 1. Fenêtre unique ----------
  // Onglets communs. « point » = la fiche ; les autres sont les onglets du dossier (attribut data-t du dossier).
  // l’utilisateur (13/11 09h30) : l’onglet « Chiffres » est retiré ; la liste des onglets se règle (projet_onglets).
  const TOUS = [['point', 'Point du projet'], ['resume', 'Chiffres'], ['delais', 'Délais'], ['journal', 'Journal'], ['argent', 'Facture, paiement, frais'], ['contacts', 'Interlocuteurs'], ['frise', 'Frise']];
  par('projet_onglets', 'Projet : onglets de la fenêtre, dans l’ordre (point, delais, journal, argent, contacts, frise, resume = chiffres)', 'point, delais, journal, argent, contacts, frise');
  const onglets = () => {
    let l = [];
    try { l = String(S.param('projet_onglets', '') || 'point, delais, journal, argent, contacts, frise').toLowerCase().split(/[,;]+/).map(x => x.trim()).filter(Boolean); } catch (e) { /* */ }
    const r = l.map(k => TOUS.find(t => t[0] === k)).filter(Boolean);
    if (!r.some(t => t[0] === 'point')) r.unshift(TOUS[0]);
    return r;
  };
  const premierDossier = () => (onglets().find(t => t[0] !== 'point') || ['resume'])[0];
  let courant = null;   // id du projet de la fenêtre ouverte
  let suite = null;     // onglet du dossier à ouvrir une fois la fiche enregistrée
  const barre = (actif, id) => {
    let nj = 0, nc = 0;
    try { const o = App.C.projets.find(x => x.id === id); const s = o && P.suiviProjet ? P.suiviProjet(o) : null; if (s) { nj = s.J.length; nc = s.contacts.length; } } catch (e) { /* compteurs facultatifs */ }
    const n = { journal: nj, contacts: nc };
    return `<div class="pf-tabs" role="tablist">${onglets().map(([k, l]) => `<button type="button" role="tab" class="pf-tab ${k === actif ? 'on' : ''}" data-pf="${k}">${esc(l)}${n[k] ? ` <small>${n[k]}</small>` : ''}</button>`).join('')}</div>`;
  };
  const m0 = UI.modal;
  UI.modal = function (titre, html, btns, opts) {
    const t = String(titre || '');
    const fiche = t.startsWith('Fiche projet · '), dossier = t.startsWith('Dossier du projet · ');
    if (!(fiche || dossier) || !unique() || courant === null || !P.dossierProjet) return m0.apply(this, arguments);
    const id = courant, on0 = opts && opts.onOpen;
    const ong0 = dossier ? ((/class="dp-tab on" data-t="(\w+)"/.exec(html) || [])[1] || 'resume') : 'point';
    opts = Object.assign({}, opts || {}, { onOpen: ov => {
      if (on0) on0(ov);
      const corps = ov.querySelector('.modal-b'); if (!corps) return;
      ov.querySelector('.modal').classList.add('pf-modal');
      corps.insertAdjacentHTML('afterbegin', barre(ong0 === 'action' ? 'point' : ong0, id));
      const marquer = k => ov.querySelectorAll('.pf-tab').forEach(b => b.classList.toggle('on', b.dataset.pf === k));
      if (fiche) {
        // le bouton « Dossier du projet » de la fiche est remplacé par les onglets (il est ajouté après coup par 68-v69)
        const guet = setInterval(() => { const b = ov.querySelector('.modal-f [data-dos]'); if (b) { b.remove(); clearInterval(guet); } if (!ov.isConnected) clearInterval(guet); }, 60);
        setTimeout(() => clearInterval(guet), 3500);
        ov.querySelectorAll('.pf-tab').forEach(b => b.onclick = () => {
          const k = b.dataset.pf; if (k === 'point') return;
          // on enregistre la fiche (bouton « Enregistrer »), puis le dossier s’ouvre sur l’onglet demandé
          suite = { id, k };
          const pb = ov.querySelector('.modal-f .btn.primary'); if (pb) pb.click();
          setTimeout(() => { if (ov.isConnected) suite = null; }, 400); // la fiche a refusé l’enregistrement : on reste dessus
        });
      } else {
        const natif = ov.querySelector('.dp-tabs'); if (natif) natif.style.display = 'none';
        const bf = ov.querySelector('[data-fiche]'); if (bf) bf.style.display = 'none';
        ov.querySelectorAll('.pf-tab').forEach(b => b.onclick = () => {
          const k = b.dataset.pf;
          if (k === 'point') { if (bf) bf.click(); return; } // le dossier enregistre, puis rouvre la fiche
          const n = ov.querySelector(`.dp-tab[data-t="${k}"]`); if (n) { n.click(); marquer(k); }
        });
        // si le dossier renvoie vers « Prochaine action » (action obligatoire), la barre ne marque aucun onglet
        const na = ov.querySelector('.dp-tab[data-t="action"]'); if (na) na.addEventListener('click', () => marquer(''));
      }
    } });
    return m0.call(this, 'Projet · ' + t.replace(/^(Fiche projet|Dossier du projet) · /, ''), html, btns, opts);
  };
  const f0 = P.ficheProjet;
  if (f0) P.ficheProjet = async function (id) {
    courant = id; suite = null;
    let r;
    try { r = await f0.apply(this, arguments); } finally { if (courant === id) courant = null; }
    if (suite && suite.id === id) { const s = suite; suite = null; await new Promise(z => setTimeout(z, 80)); return P.dossierProjet(id, s.k); }
    return r;
  };
  const d0 = P.dossierProjet;
  if (d0) P.dossierProjet = async function (id, onglet) {
    // « Prochaine action » se saisit dans la fiche : le dossier s’ouvre sur les chiffres
    courant = id;
    const dispo = onglets().map(t => t[0]);
    try { return await d0.call(this, id, unique() && (!onglet || onglet === 'action' || !dispo.includes(onglet)) ? premierDossier() : onglet); } finally { if (courant === id) courant = null; }
  };

  // ---------- 3. Point des projets en un clic ----------
  P.pointTermine = async function (vus, total) {
    if (!oui('point_enchainer')) { UI.toast(total ? vus + ' projet(s) vu(s)' : 'Tous les projets sont à jour', 'ok'); return; }
    const C = App.C, reste = (C.projets || []).filter(o => !o.fini && !o.veille && o.maj === 'À METTRE À JOUR').length;
    const v = await UI.modal('Point des projets', `<div class="pt-fin">
      <p>${total ? `<b>${vus}</b> projet${vus > 1 ? 's' : ''} vu${vus > 1 ? 's' : ''} sur ${total}.` : 'Tous les projets sont à jour.'} ${reste ? `Il reste <b>${reste}</b> projet${reste > 1 ? 's' : ''} à mettre à jour.` : 'Le point est complet.'}</p>
      <label class="pt-c"><input type="checkbox" name="pt_arch" ${reste ? '' : 'checked'}> <span><b>Archiver le point</b><small>garde l’état de chaque projet à la date du jour dans l’historique</small></span></label>
      <label class="pt-c"><input type="checkbox" name="pt_imp" checked> <span><b>Imprimer le rapport des projets</b><small>l’aperçu s’ouvre, avec le choix des parties à imprimer</small></span></label>
    </div>`, [{ label: 'Fermer', value: null }, { label: 'Terminer le point', value: 'form', primary: true }]);
    if (!v) return;
    const coche = k => v[k] === true || v[k] === 'on' || v[k] === 'oui' || v[k] === 1;
    if (coche('pt_arch') && P.archiverPoint) { await P.archiverPoint(); App.render(); }
    if (coche('pt_imp') && P.rapportJeudi) P.rapportJeudi();
  };
  P.epPoint = async function () {
    const C = App.C;
    let file = (C.projets || []).filter(o => o.row && o.row.nom && !o.fini && !o.veille && o.maj === 'À METTRE À JOUR');
    if (P.trierProjets) file = P.trierProjets(file);
    if (!file.length) return P.pointTermine(0, 0);
    let vus = 0;
    for (let i = 0; i < file.length; i++) {
      P.pointEnCours = { i: i + 1, n: file.length, stop: false };
      await P.ficheProjet(file[i].id);
      const stop = P.pointEnCours && P.pointEnCours.stop;
      // « Enregistrer » pendant le point vaut « projet vu aujourd’hui », même sans changement
      if (P.pointEnCours && P.pointEnCours.vu) { const auj = U.iso(U.todayReal()), pr = S.get('projets', file[i].id); if (pr && pr.date_point !== auj) await S.update('projets', pr.id, { date_point: auj }); }
      await new Promise(r => setTimeout(r, 120));
      // attendre la fin d’un détour par les onglets du dossier
      while (document.querySelector('.modal-ov .pf-tabs')) await new Promise(r => setTimeout(r, 200));
      vus++;
      if (stop || i === file.length - 1) break;
      if (!oui('point_sans_pause')) {
        const s = await UI.modal('Point des projets', `<p><b>${i + 1}</b> projet${i ? 's' : ''} vu${i ? 's' : ''} sur ${file.length}.</p><p>Projet suivant : <b>${esc(file[i + 1].row.nom)}</b>.</p>`, [{ label: 'Arrêter là', value: null }, { label: 'Projet suivant', value: 'ok', primary: true }]);
        if (s !== 'ok') break;
      }
    }
    P.pointEnCours = null;
    App.render();
    await P.pointTermine(vus, file.length);
  };
  // Pendant le point : la fiche dit où on en est, et « Fermer » devient « Arrêter le point »
  const m1 = UI.modal;
  UI.modal = function (titre, html, btns, opts) {
    const pc = P.pointEnCours;
    if (!pc || !/^(Fiche projet|Projet) · /.test(String(titre || '')) || !/class="fpe"/.test(String(html))) return m1.apply(this, arguments);
    const on0 = opts && opts.onOpen;
    opts = Object.assign({}, opts || {}, { onOpen: ov => {
      if (on0) on0(ov);
      const h = ov.querySelector('.modal-h h3'); if (h) h.insertAdjacentHTML('beforeend', ` <span class="pt-pas">Point des projets · ${pc.i} / ${pc.n}</span>`);
      const f = ov.querySelector('.modal-f'); if (!f) return;
      const prim = f.querySelector('.btn.primary'); if (prim) { if (pc.i < pc.n) prim.textContent = 'Enregistrer et projet suivant'; prim.addEventListener('click', () => { pc.vu = true; }); }
      const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = 'Arrêter le point';
      b.onclick = () => { pc.stop = true; ov.querySelector('[data-x]').click(); };
      // l’utilisateur (13/11 09h30) : la croix en haut arrête le point, elle n’ouvre pas le projet suivant (Échap aussi)
      const x = ov.querySelector('.modal-h [data-x]'); if (x) x.addEventListener('click', e => { if (e.isTrusted) pc.stop = true; }, true);
      ov.addEventListener('keydown', e => { if (e.key === 'Escape') pc.stop = true; }, true);
      const echap = e => { if (e.key === 'Escape' && ov.isConnected && [...document.querySelectorAll('.modal-ov')].pop() === ov) pc.stop = true; if (!ov.isConnected) document.removeEventListener('keydown', echap, true); };
      document.addEventListener('keydown', echap, true);
      f.prepend(b);
      [...f.querySelectorAll('.btn')].forEach(x => {
        const t = x.textContent.trim();
        if (t === 'Fermer') x.textContent = pc.i < pc.n ? 'Passer sans enregistrer' : 'Fermer';
        else if (t === 'Enregistrer et archiver le point') x.style.display = 'none'; // l’archivage se propose une fois, à la fin du point
      });
    } });
    return m1.call(this, titre, html, btns, opts);
  };
})(window);
