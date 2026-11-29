// Version 1 (29/10) : article nouveau ajouté seul à la liste du stock, bouton « Nouveau devis »,
// voyage et mission reliés dans les deux sens, date + montant pour valider une facture,
// directions PDG, AD et DGA, confirmation avant toute suppression de pièce jointe.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const f = v => (v === null || v === undefined || v === '' ? '' : U.fmtNum(v));
  const auj = () => U.iso(U.todayReal());

  // ---------- Stock : un article écrit à la main entre dans la liste des articles ----------
  const ins0 = S.insert, up0 = S.update;
  let creation = false;
  const articleConnu = a => S.all('stock_articles').some(x => U.norm(x.designation) === U.norm(a));
  async function nouvelArticle(nom) {
    if (creation || U.isBlank(nom) || articleConnu(nom)) return;
    creation = true;
    try {
      await ins0.call(S, 'stock_articles', { designation: String(nom).trim(), stock_initial: 0, ordre: S.all('stock_articles').length + 1 });
      UI.toast('« ' + String(nom).trim() + ' » ajouté à la liste des articles', 'ok');
    } catch (e) { console.warn(e); } finally { creation = false; }
  }
  S.insert = async function (t, row) {
    if (t === 'stock_mouvements' && row && row.article) await nouvelArticle(row.article);
    return ins0.apply(this, arguments);
  };
  S.update = async function (t, id, patch) {
    if (t === 'stock_mouvements' && patch && patch.article) await nouvelArticle(patch.article);
    return up0.apply(this, arguments);
  };

  // ---------- Directions PDG, AD, DGA ajoutées à une liste déjà en place ----------
  const AJOUTS = ['PDG : Président directeur général', 'AD : Assistant de Direction', 'DGA : Directeur général adjoint'];
  const ed0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    const r = await ed0.apply(this, arguments);
    try {
      const L1 = S.list('unites');
      if (L1.length && S.param('unites_pdg_ad_dga', '') !== 'fait') {
        const manque = AJOUTS.filter(a => !L1.some(x => U.norm(x.valeur).split(':')[0].trim() === U.norm(a).split(':')[0].trim()));
        if (manque.length) {
          // en tête de liste : on décale les autres
          await S.batchInsert('listes', manque.map((v, i) => ({ liste: 'unites', valeur: v, ordre: i - manque.length + 1 })));
        }
        await S.setParamCalme('unites_pdg_ad_dga', 'fait', 'Mise à jour : directions PDG, AD, DGA');
      }
    } catch (e) { console.warn(e); }
    return r;
  };

  // ---------- Devis : bouton « Nouveau devis » bien visible ----------
  const bc0 = P.bc;
  P.bc = function (el) {
    bc0.apply(this, arguments);
    if (P.bcTab !== 'devis') return;
    const hb = el.querySelector('.page-head .head-btns');
    if (hb && !hb.querySelector('[data-newdevis]')) {
      const b = document.createElement('button'); b.className = 'btn primary'; b.dataset.newdevis = '1';
      b.innerHTML = UI.lu('plus') + ' Nouveau devis';
      b.title = 'Ajouter un devis : écris le nom du projet ou choisis-le dans la liste';
      b.onclick = () => { const a = el.querySelector('.grid-wrap[data-grid="devis"] [data-add]') || el.querySelector('[data-add]'); if (a) a.click(); };
      hb.prepend(b);
    }
  };

  // ---------- Agenda PDG : voyage et mission reliés ----------
  const COMMUNS = ['depart', 'retour', 'destination', 'objet', 'moyen', 'chauffeur', 'vehicule', 'hebergement', 'statut'];
  let liaison = false;
  const copie = r => { const o = {}; COMMUNS.forEach(k => { if (r[k] !== undefined) o[k] = r[k]; }); return o; };
  P.lierMissionVoyage = async function (id, versType) {
    const r = S.get('missions_pdg', id); if (!r || r.lien_id) return null;
    liaison = true;
    try {
      const nv = Object.assign(copie(r), { type: versType, lien_id: id, ordre: S.all('missions_pdg').length + 1 });
      const nid = await ins0.call(S, 'missions_pdg', nv);
      const newId = typeof nid === 'number' ? nid : (nid && nid.id) || (S.all('missions_pdg').slice(-1)[0] || {}).id;
      await up0.call(S, 'missions_pdg', id, { lien_id: newId });
      return newId;
    } finally { liaison = false; }
  };
  const ins1 = S.insert;
  S.insert = async function (t, row) {
    const res = await ins1.apply(this, arguments);
    if (t === 'missions_pdg' && !liaison && row && !row.lien_id) {
      const id = typeof res === 'number' ? res : (res && res.id) || (S.all('missions_pdg').slice(-1)[0] || {}).id;
      const type = row.type || 'Mission';
      if (type === 'Mission') {
        // une mission est aussi un voyage : ajout automatique dans Voyages
        setTimeout(async () => { if (await P.lierMissionVoyage(id, 'Voyage')) { UI.toast('Mission ajoutée aussi dans Voyages (les deux sont reliées)', 'ok'); App.render(); } }, 50);
      } else {
        setTimeout(async () => {
          const v = await UI.modal('Ce voyage est-il une mission ?', '<p>Si oui, il est ajouté aussi dans l’onglet Missions, relié à ce voyage : les dates, la destination et le reste suivent dans les deux.</p>', [{ label: 'Non, voyage seul', value: null }, { label: 'Oui, c’est une mission', value: 'oui', primary: true }]);
          if (v === 'oui' && await P.lierMissionVoyage(id, 'Mission')) { UI.toast('Ajouté aussi dans Missions', 'ok'); App.render(); }
        }, 80);
      }
    }
    return res;
  };
  const up1 = S.update;
  S.update = async function (t, id, patch) {
    const res = await up1.apply(this, arguments);
    if (t === 'missions_pdg' && !liaison && patch) {
      const r = S.get('missions_pdg', id);
      const p2 = {}; COMMUNS.forEach(k => { if (k in patch) p2[k] = patch[k]; });
      if (r && r.lien_id && Object.keys(p2).length && S.get('missions_pdg', r.lien_id)) {
        liaison = true;
        try { await S.update('missions_pdg', r.lien_id, p2); } finally { liaison = false; }
      }
    }
    return res;
  };
  const rm1 = S.remove;
  S.remove = async function (t, id) {
    const r = t === 'missions_pdg' ? S.get('missions_pdg', id) : null;
    const res = await rm1.apply(this, arguments);
    if (r && r.lien_id) { const o = S.get('missions_pdg', r.lien_id); if (o) { try { await up0.call(S, 'missions_pdg', o.id, { lien_id: null }); } catch (e) { /* rien */ } } }
    return res;
  };
  // Colonne « Relié » et bouton pour rattraper les missions déjà saisies
  const cm = G.GridCfg.missionsPdg, cv = G.GridCfg.voyagesPdg;
  const colLien = autre => ({ key: 'lien', label: autre === 'Voyage' ? 'Voyage relié' : 'Mission reliée', calc: true, get: o => (o.row.lien_id && S.get('missions_pdg', o.row.lien_id) ? '✓ oui' : ''), tone: (o, v) => (v ? 'green' : '') });
  G.GridCfg.missionsPdg = C => { const c = cm(C); c.columns.splice(c.columns.findIndex(x => x.key === 'etat') + 1, 0, colLien('Voyage')); return c; };
  G.GridCfg.voyagesPdg = C => {
    const c = cv(C); c.columns.splice(c.columns.findIndex(x => x.key === 'etat') + 1, 0, colLien('Mission'));
    c.actions = (c.actions || []).concat([{ label: 'C’est une mission', title: 'Ajouter ce voyage dans Missions, relié', show: o => !o.row.lien_id, run: o => P.lierMissionVoyage(o.id, 'Mission') }]);
    return c;
  };
  const ag0 = P.agenda;
  P.agenda = function (el) {
    ag0.apply(this, arguments);
    if (P.agTab !== 'voyages') return;
    const sans = S.all('missions_pdg').filter(r => (r.type || 'Mission') === 'Mission' && !(r.lien_id && S.get('missions_pdg', r.lien_id)));
    const gw = el.querySelector('.grid-wrap');
    if (sans.length && gw && !el.querySelector('[data-rattr]')) {
      const p = document.createElement('div'); p.className = 'help-row';
      p.innerHTML = `<span>${sans.length} mission(s) n’ont pas encore leur voyage.</span> <button class="btn" data-rattr>${UI.lu('plane')} Les ajouter dans Voyages</button>`;
      gw.before(p);
      p.querySelector('[data-rattr]').onclick = async () => {
        await S.undoable('Voyages des missions', async () => { for (const r of sans) await P.lierMissionVoyage(r.id, 'Voyage'); });
        UI.toast(sans.length + ' voyage(s) ajouté(s), reliés à leur mission', 'ok'); App.render();
      };
    }
  };

  // ---------- Factures : valider un mois avec la date ET le montant ----------
  P.validerFacture = async function (factureId, y, m, label) {
    const cur = S.all('factures_paiements').find(p => p.facture_id === factureId && p.annee === y && p.mois === m);
    const fr = S.get('factures', factureId) || {};
    const dCur = cur && U.dn(cur.valeur) !== null ? cur.valeur : '';
    const mCur = cur && U.num(cur.montant) !== null ? cur.montant : (U.num(fr.montant) !== null ? fr.montant : '');
    const r = await UI.modal(label || 'Valider la facture', `<p class="help">Date du paiement et montant payé : les deux valident la facture du mois.</p>` + UI.formHtml([
      { key: 'date', label: 'Payée le', type: 'date', value: dCur || auj() },
      { key: 'montant', label: 'Montant payé (FCFA)', type: 'money', value: mCur }
    ]), (cur ? [{ label: 'Effacer la case', value: 'clear', danger: true }] : []).concat([{ label: 'Annuler', value: null }, { label: 'Valider', value: 'form', primary: true, validate: ov => {
      const x = UI.readForm(ov);
      if (!x.date) return UI.fieldError(ov, 'date', 'Indique la date du paiement.');
      if (x.montant === null || x.montant === undefined || x.montant === '') return UI.fieldError(ov, 'montant', 'Indique le montant payé.');
      return true;
    } }]));
    if (r === 'clear') { await S.remove('factures_paiements', cur.id); UI.toast('Case effacée'); return; }
    if (!r || typeof r !== 'object') return;
    const row = { valeur: r.date, montant: U.num(r.montant) };
    await S.undoable('Facture validée', async () => { if (cur) await S.update('factures_paiements', cur.id, row); else await S.insert('factures_paiements', Object.assign({ facture_id: factureId, annee: y, mois: m }, row)); });
    UI.toast('Facture validée : ' + U.fmtDate(r.date) + ' · ' + f(row.montant) + ' FCFA', 'ok');
  };
  // Les cases de mois du tableau des factures ouvrent cette fenêtre
  const cf0 = G.GridCfg.factures;
  G.GridCfg.factures = C => {
    const c = cf0(C);
    const year = UI.gridState.get('factures-year') || C.year;
    c.columns.forEach(col => {
      const m = /^m(\d+)$/.exec(col.key); if (!m || !col.onClick) return;
      const mo = Number(m[1]);
      col.onClick = o => P.validerFacture(o.id, year, mo, (o.row.fournisseur || '') + ' · ' + U.MOIS_COURT[mo - 1] + ' ' + year);
    });
    return c;
  };
  // Onglet « Montants par mois » : une case date à côté de chaque montant
  const ecrire = async (id, y, m, patch) => {
    const p = S.all('factures_paiements').find(x => x.facture_id === id && x.annee === y && x.mois === m);
    if (p) await S.update('factures_paiements', p.id, patch);
    else if (Object.values(patch).some(v => v !== null && v !== '')) await S.insert('factures_paiements', Object.assign({ facture_id: id, annee: y, mois: m, valeur: null, montant: null }, patch));
  };
  const fm0 = P.factMatrice;
  P.factMatrice = function (el, C) {
    fm0.apply(this, arguments);
    const card = [...el.querySelectorAll('.card')].pop(); if (!card) return;
    const help = card.querySelector('p.help');
    if (help) help.innerHTML = 'Pour chaque mois : le <b>montant</b> payé et, juste en dessous, la <b>date</b> du paiement. Les deux ensemble valident la facture (case verte). Un montant sans date reste en orange : facture pas encore validée.';
    card.querySelectorAll('input.fm-i').forEach(i => {
      const id = Number(i.dataset.fid), m = Number(i.dataset.m), y = UI.gridState.get('factures-year') || C.year;
      const p = S.all('factures_paiements').find(x => x.facture_id === id && x.annee === y && x.mois === m);
      const d = p && U.dn(p.valeur) !== null ? p.valeur : '';
      const td = i.closest('td');
      const di = document.createElement('input'); di.type = 'date'; di.className = 'fm-d'; di.value = d; di.title = 'Date du paiement';
      td.appendChild(di);
      const reel = p && U.num(p.montant) !== null;
      const paye = p && !U.isBlank(p.valeur);
      td.classList.toggle('fm-ok', !!paye);
      td.classList.toggle('fm-wait', !!(reel && !paye));
      if (paye && !d) di.title = 'Marquée « ' + p.valeur + ' » sans date : mets la date du paiement';
      i.onchange = async () => {
        const n = U.num(String(i.value).replace(/\s/g, ''));
        const patch = { montant: n };
        if (n !== null && !di.value) { di.value = auj(); patch.valeur = di.value; UI.toast('Date du jour mise : change-la si besoin', 'info'); }
        await ecrire(id, y, m, patch);
      };
      di.onchange = async () => { await ecrire(id, y, m, { valeur: di.value || null }); };
    });
  };

  // ---------- Pièces jointes : confirmation avant de retirer ----------
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('.pj-list [data-rm]');
    if (!b || b.dataset.ok === '1') return;
    e.stopImmediatePropagation(); e.preventDefault();
    const p = S.get('pieces_jointes', Number(b.dataset.rm));
    if (await UI.confirm('Retirer la pièce jointe', 'Retirer « ' + ((p && p.nom) || 'cette pièce') + ' » ? Tu pourras annuler juste après (Ctrl + Z).')) { b.dataset.ok = '1'; b.click(); }
  }, true);
})(window);

// Texte d’aide de la page Factures : la case du mois demande maintenant la date et le montant
(function (G) {
  const P = G.Pages;
  const fa0 = P.factures;
  P.factures = function (el) {
    fa0.apply(this, arguments);
    el.querySelectorAll('.page-head p, .page-head .sub').forEach(p => { if (/Clique sur la case du mois/.test(p.textContent)) p.textContent = 'Clique sur la case du mois pour valider la facture : date du paiement et montant payé. Le statut passe à « bientôt » 6 jours avant la date limite, puis « EN RETARD ».'; });
  };
})(window);
