// Version 1.9 : export et import de toute la base (fusionner ou remplacer), édition vide, icônes des échéances.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;
  const esc = U.esc || (s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  App.VERSION = '1';
  const FORMAT = 'SUIVI AD donnees';

  // ---------- Icônes des cartes de la page Échéances ----------
  const IC19 = [[/^en retard/i, 'clock-alert'], [/^aujourd/i, 'calendar-check'], [/^sous \d+ jours/i, 'calendar-clock'], [/^plus tard/i, 'calendar-range'], [/^priorité absolue/i, 'flame']];
  const icFor1 = UI.icFor;
  UI.icFor = l => { for (const [re, n] of IC19) if (re.test(l)) return n; return icFor1(l); };
  const urg0 = P.urgences;
  P.urgences = function (el, C) {
    urg0(el, C);
    el.querySelectorAll('.card > h2').forEach(h => {
      const n = UI.icFor(h.textContent);
      if (n && !h.querySelector('.ico')) h.insertAdjacentHTML('afterbegin', UI.lu(n, 'h2-ic'));
    });
  };

  // ---------- Export ----------
  function b64utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  P.exporterBase = async function () {
    const tables = {};
    let n = 0;
    for (const t of Object.keys(S.schema.tables)) { tables[t] = S.all(t).map(r => Object.assign({}, r)); n += tables[t].length; }
    const doc = { format: FORMAT, version: App.VERSION, exporte_le: new Date().toISOString(), lignes: n, tables };
    const name = 'SUIVI-AD-donnees-' + U.iso(U.todayReal()) + '.json';
    const b64 = b64utf8(JSON.stringify(doc));
    if (API.host === 'windows') {
      const r = await API.call({ op: 'saveFile', name, base64: b64 });
      if (r && r.path) UI.toast('Base exportée : ' + r.path, 'ok');
      return r;
    }
    const a = document.createElement('a');
    a.href = 'data:application/json;base64,' + b64; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    try { await API.call({ op: 'saveFile', name, base64: b64 }); } catch (e) { /* serveur de test */ }
    UI.toast('Base exportée : ' + name, 'ok');
    return { name, lignes: n };
  };

  // ---------- Import ----------
  P.lireExport = function (text) {
    let doc;
    try { doc = JSON.parse(text); } catch (e) { throw new Error('Ce fichier n’est pas un export de SUIVI AD (JSON illisible).'); }
    if (!doc || doc.format !== FORMAT || !doc.tables || typeof doc.tables !== 'object') throw new Error('Ce fichier n’est pas un export de SUIVI AD.');
    const tables = {};
    for (const [t, rows] of Object.entries(doc.tables)) if (S.schema.tables[t] && Array.isArray(rows)) tables[t] = rows.filter(r => r && typeof r === 'object');
    return { doc, tables };
  };
  // Ne garde que les colonnes connues (l'identifiant est gardé à part)
  function propre(t, row) {
    const o = {};
    for (const c of Object.keys(S.schema.tables[t])) if (row[c] !== undefined) o[c] = row[c];
    return o;
  }
  const norm = v => v === null || v === undefined ? '' : String(v).trim();
  function cle(t, row) {
    return Object.keys(S.schema.tables[t]).filter(c => c !== 'ordre').map(c => norm(row[c])).join('\u0001');
  }
  // Les tables qui pointent vers d'autres lignes passent en dernier
  const LIEES = ['factures_paiements', 'pieces_jointes'];

  P.fusionnerBase = async function (tables) {
    const rapport = [];
    const maps = {}; // table -> Map(ancien id -> nouvel id)
    async function lot(liste) {
      const ops = [], suivi = [];
      for (const t of liste) {
        const rows = tables[t]; if (!rows) continue;
        maps[t] = maps[t] || new Map();
        let ajout = 0, deja = 0;
        if (t === 'parametres') {
          const have = new Set(S.all('parametres').map(p => p.cle));
          for (const r of rows) {
            const ex = S.all('parametres').find(p => p.cle === r.cle);
            if (have.has(r.cle)) { deja++; if (ex) maps[t].set(r.id, ex.id); continue; }
            have.add(r.cle);
            ops.push({ op: 'insert', table: t, row: propre(t, r) }); suivi.push([t, r, propre(t, r)]); ajout++;
          }
        } else {
          const index = new Map();
          for (const x of S.all(t)) index.set(cle(t, x), x.id);
          for (const r0 of rows) {
            const r = propre(t, r0);
            if (t === 'factures_paiements' && r.facture_id !== null && r.facture_id !== undefined) {
              const m = maps.factures && maps.factures.get(r.facture_id);
              if (m === undefined) continue; // facture absente : paiement ignoré
              r.facture_id = m;
            }
            if (t === 'pieces_jointes') {
              const m = maps[r.table_name] && maps[r.table_name].get(r.row_id);
              if (m === undefined) continue;
              r.row_id = m;
            }
            const k = cle(t, r);
            if (index.has(k)) { deja++; maps[t].set(r0.id, index.get(k)); continue; }
            index.set(k, -1);
            ops.push({ op: 'insert', table: t, row: r }); suivi.push([t, r0, r]); ajout++;
          }
        }
        rapport.push({ table: t, ajout, deja });
      }
      if (!ops.length) return;
      const res = await API.call({ op: 'batch', ops });
      suivi.forEach(([t, r0, r], i) => {
        const id = res.results[i].id;
        if (r0.id !== undefined) maps[t].set(r0.id, id);
        const o = {}; for (const c of Object.keys(S.schema.tables[t])) o[c] = null;
        S.tables[t].push(Object.assign(o, r, { id }));
      });
    }
    await lot(Object.keys(tables).filter(t => !LIEES.includes(t)));
    await lot(LIEES.filter(t => tables[t]));
    S.changed('*');
    return rapport;
  };

  P.remplacerBase = async function (tables) {
    const data = {};
    for (const [t, rows] of Object.entries(tables)) data[t] = rows.map(r => Object.assign(propre(t, r), typeof r.id === 'number' ? { id: r.id } : {}));
    await S.replaceTables(data);
    return Object.entries(data).map(([t, rows]) => ({ table: t, ajout: rows.length, deja: 0 }));
  };

  const NOMS = { parametres: 'Paramètres', listes: 'Listes de choix', priorites: 'Priorité absolue', projets: 'Projets', historique_projets: 'Historique des projets', bons_commande: 'Bons de commande', factures: 'Factures Siège & PDG', factures_paiements: 'Paiements des factures', vehicules: 'Parc automobile', acf_demandes: 'ACF', frais_pdg: 'Compte PDG (Missions)', periodes_pdg: 'Périodes PDG', engagements_bancaires: 'Engagements bancaires', versements: 'Versements', taches: 'Tâches récurrentes', dossiers: 'Dossiers', contrats: 'Contrats', stock_articles: 'Stock (articles)', stock_mouvements: 'Stock (mouvements)', contacts: 'Contacts', indicateurs_suivi: 'Indicateurs', historique_indicateurs: 'Historique des indicateurs', pieces_jointes: 'Pièces jointes (liens)', annuaire: 'Annuaire', flotte: 'Flotte', prestataires: 'Prestataires', prestataire_docs: 'Documents prestataires', docs_pdg: 'Docs Important', personnel: 'Personnel', personnel_suivi: 'Suivi du personnel', courrier: 'Courrier', agenda: 'Agenda PDG', carburant: 'Carburant', entretien: 'Entretien', flotte_factures: 'Factures Orange', dotations: 'Coupons (bénéficiaires)', dotations_mois: 'Coupons (mois)', coupons_mois: 'Coupons (carnets)', coupons_sorties: 'Coupons (sorties)', acf_docs: 'ACF reçues' };
  P.nomTable = t => NOMS[t] || t;

  P.importerBase = async function (file) {
    let lu;
    try { lu = P.lireExport(await file.text()); }
    catch (e) { UI.modal('Import impossible', `<p>${esc(e.message || e)}</p>`); return null; }
    const { doc, tables } = lu;
    const total = Object.values(tables).reduce((a, r) => a + r.length, 0);
    const date = doc.exporte_le ? U.fmtDate(String(doc.exporte_le).slice(0, 10)) : '?';
    const mode = await UI.modal('Importer des données', `<p>Fichier : <b>${esc(file.name)}</b><br>Exporté le ${esc(date)} depuis la version ${esc(doc.version || "?")} · ${total} ligne(s).</p>
      <div class="imp-choix">
        <div class="imp-c">${UI.lu('merge')}<div><b>Fusionner</b><p>Compare avec les données déjà présentes. Les lignes identiques sont ignorées, les nouvelles ajoutées. Une fenêtre montre celles qui existent déjà avec des différences : tu choisis de les remplacer ou de garder les deux.</p></div></div>
        <div class="imp-c warn">${UI.lu('replace')}<div><b>Utiliser la base importée</b><p>Le logiciel reprend exactement les données du fichier. Les données actuelles sont effacées.</p></div></div>
      </div>
      <p class="help">Une sauvegarde de la base actuelle est faite juste avant, dans tous les cas. Les fichiers joints eux-mêmes ne sont pas dans l’export, seulement leurs liens.</p>`,
      [{ label: 'Annuler', value: null }, { label: 'Utiliser la base importée', value: 'remplacer' }, { label: 'Fusionner', value: 'fusionner', primary: true }], { wide: true });
    if (!mode) return null;
    if (mode === 'remplacer' && !(await UI.confirm('Utiliser la base importée ?', 'Les données actuelles du logiciel seront effacées puis remplacées par celles du fichier. Une sauvegarde est faite juste avant.'))) return null;
    try {
      App.busy(true, 'Sauvegarde de la base actuelle…');
      await API.call({ op: 'backup' });
      App.busy(true, mode === 'remplacer' ? 'Remplacement des données…' : 'Fusion des données…');
      const rapport = mode === 'remplacer' ? await P.remplacerBase(tables) : await P.fusionnerBase(tables);
      await App.ensureDefaults();
      App.busy(false);
      App.render();
      const lignes = rapport.filter(x => x.ajout || x.deja || x.maj).map(x => `<tr><td>${esc(P.nomTable(x.table))}</td><td class="num">${x.ajout}</td>${mode === 'fusionner' ? `<td class="num">${x.maj || 0}</td><td class="num">${x.deja}</td>` : ''}</tr>`).join('');
      const nb = rapport.reduce((a, x) => a + x.ajout, 0);
      await UI.modal(mode === 'remplacer' ? 'Données remplacées' : 'Fusion terminée', `<p>${mode === 'remplacer' ? nb + ' ligne(s) chargées depuis le fichier.' : nb + ' ligne(s) ajoutée(s), ' + rapport.reduce((a, x) => a + (x.maj || 0), 0) + ' remplacée(s).'}</p><table class="mini-t"><thead><tr><th>Module</th><th>${mode === 'remplacer' ? 'Lignes' : 'Ajoutées'}</th>${mode === 'fusionner' ? '<th>Remplacées</th><th>Déjà là, gardées</th>' : ''}</tr></thead><tbody>${lignes || '<tr><td colspan="4">Rien de nouveau.</td></tr>'}</tbody></table>`);
      return { mode, rapport };
    } catch (e) {
      App.busy(false);
      if (e && e.annule) { UI.toast('Fusion annulée : rien n’a été changé', 'info'); return null; }
      UI.modal('Import impossible', `<p>${esc(e.message || e)}</p><p class="help">La sauvegarde faite juste avant peut être restaurée depuis « Données et sauvegardes ».</p>`);
      return null;
    }
  };

  // ---------- Supprimer toutes les données (réglages et listes gardés) ----------
  const GARDEES = ['parametres', 'listes'];
  P.viderBase = async function () {
    const tables = Object.keys(S.schema.tables).filter(t => !GARDEES.includes(t));
    const total = tables.reduce((a, t) => a + S.all(t).length, 0);
    const ok = await UI.modal('Supprimer toutes les données ?', `<p>Les <b>${total}</b> ligne(s) enregistrées seront effacées : projets, bons de commande, factures, frais du PDG, stock, contacts, courrier, véhicules…</p>
      <p>Sont gardés : les réglages, les listes de choix et les comptes. Une sauvegarde de la base est faite juste avant : tu pourras la restaurer depuis « Données et sauvegardes ».</p>
      <div class="form"><label class="fld"><span>Pour confirmer, tape <b>SUPPRIMER</b></span><input type="text" name="conf" autocomplete="off"></label></div>`,
      [{ label: 'Annuler', value: null }, { label: 'Tout supprimer', value: 'form', danger: true, primary: true, validate: ov => { if (String(UI.readForm(ov).conf || '').trim().toUpperCase() !== 'SUPPRIMER') return UI.fieldError(ov, 'conf', 'Tape SUPPRIMER pour confirmer.'); return true; } }]);
    if (!ok) return false;
    try {
      App.busy(true, 'Sauvegarde de la base actuelle…');
      await API.call({ op: 'backup' });
      App.busy(true, 'Suppression des données…');
      await API.call({ op: 'batch', ops: tables.map(t => ({ op: 'clear', table: t })) });
      for (const t of tables) S.tables[t] = [];
      S.history.length = 0;
      S.changed('*');
      App.busy(false);
      App.render();
      UI.toast('Toutes les données ont été supprimées. Sauvegarde faite juste avant.', 'ok');
      return true;
    } catch (e) {
      App.busy(false);
      UI.modal('Suppression impossible', `<p>${esc(e.message || e)}</p>`);
      return false;
    }
  };

  // ---------- Carte dans Paramètres (et Données) ----------
  P.cardBase = function (el) {
    const c = P.card(el, 'Exporter, importer ou vider la base de données', 'base-card');
    const sec = App.session && App.session.secured;
    c.innerHTML = `<div class="base-io">
        <div class="base-b">${UI.lu('download')}<div><b>Exporter</b><p>Crée un fichier .json avec toutes les données du logiciel, pour les garder ou les reprendre sur un autre poste.</p><button class="btn primary" id="bexp">Exporter la base</button></div></div>
        <div class="base-b">${UI.lu('upload')}<div><b>Importer</b><p>Charge un fichier exporté. Tu choisis ensuite : fusionner avec les données actuelles ou utiliser la base importée.</p><label class="btn file">Choisir un fichier .json…<input type="file" id="bimp" accept=".json,application/json" hidden></label></div></div>
        <div class="base-b danger">${UI.lu('trash-2')}<div><b>Supprimer toutes les données</b><p>Vide le logiciel : projets, factures, frais, stock, contacts… Les réglages et les listes de choix sont gardés. Une sauvegarde est faite juste avant.</p><button class="btn danger" id="bdel">Supprimer toutes les données</button></div></div>
      </div>
      ${sec ? '<p class="help redtext">Le logiciel est protégé par mot de passe, mais le fichier exporté n’est pas chiffré : garde-le en lieu sûr.</p>' : ''}
      <p class="help">Les fichiers joints (scans, PDF) ne sont pas dans l’export : seuls leurs liens y sont.</p>`;
    c.querySelector('#bexp').onclick = () => P.exporterBase().catch(e => UI.toast('Export impossible : ' + (e.message || e), 'err'));
    c.querySelector('#bdel').onclick = () => P.viderBase();
    c.querySelector('#bimp').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) P.importerBase(f); };
  };
  // ---------- Paramètres et Données : mot de passe administrateur si la protection est en place ----------
  App.adminJusqua = 0;
  const ADMIN_MIN = 15;
  function verrouAdmin(el, titre, fn) {
    if (!(App.session && App.session.secured) || Date.now() < App.adminJusqua || !P.askAdmin) return fn();
    P.head(el, titre, 'Page réservée à l’administrateur.');
    const c = P.card(el, '', 'lock-card');
    c.innerHTML = `${UI.lu('lock-keyhole')}<h3>Mot de passe administrateur demandé</h3><p>Cette page touche aux réglages et à toute la base. Tape le mot de passe d’un administrateur pour l’ouvrir.</p><button class="btn primary" id="adm">Ouvrir avec le mot de passe</button>`;
    const go = async () => {
      try { if (await P.askAdmin()) { App.adminJusqua = Date.now() + ADMIN_MIN * 60000; App.render(); } }
      catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    c.querySelector('#adm').onclick = go;
    if (!document.querySelector('.modal-ov')) setTimeout(go, 50);
  }
  const lock0 = App.lock;
  if (lock0) App.lock = function () { App.adminJusqua = 0; return lock0.apply(this, arguments); };
  const par0 = P.parametres;
  P.parametres = function (el, C) { verrouAdmin(el, 'Paramètres', () => par1(el, C)); };
  const par1 = function (el, C) {
    par0(el, C);
    const first = el.querySelector('.card');
    P.cardBase(el);
    const nc = el.lastElementChild;
    if (first && nc) el.insertBefore(nc, first);
  };
  const don0 = P.donnees;
  P.donnees = function (el, C) { verrouAdmin(el, 'Données et sauvegardes', () => { don0(el, C); P.cardBase(el); }); };

  // ---------- Logiciel vide : proposer d'importer une base à la première ouverture ----------
  P.choisirFichierBase = function () {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json'; i.hidden = true;
    i.onchange = () => { const f = i.files[0]; i.remove(); if (f) P.importerBase(f); };
    document.body.appendChild(i); i.click();
  };

  // ---------- Édition vide : la première ouverture ne charge aucune donnée de départ ----------
  App.edition = 'complete';
  App.lireEdition = async function () {
    try { const e = await fetch('edition.json').then(r => r.ok ? r.json() : null); if (e && e.edition) App.edition = e.edition; } catch (e) { /* édition complète */ }
    return App.edition;
  };
  const edP = App.lireEdition();
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await edP;
    if (App.edition === 'vide' && S.param('edition', '') === '' && !S.all('projets').length && !S.all('frais_pdg').length) {
      await S.setParams([['edition', 'vide', 'Édition installée'], ['init_v17', 'oui'], ['init_v18', 'oui'], ['init_v18_orange', 'oui'], ['init_v18_dot', 'oui'], ['init_v182_flotte', 'oui']]);
    }
    return ens0.apply(this, arguments);
  };
  const pop0 = App.openingPopup;
  App.openingPopup = function () { if (!App.inviteImport) return pop0.apply(this, arguments); };
  const ens1 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens1.apply(this, arguments);
    const vide = !S.all('projets').length && !S.all('frais_pdg').length && !S.all('factures').length;
    if (App.edition === 'vide' && vide && S.param('invite_import', '') !== 'vu') {
      await S.setParam('invite_import', 'vu', 'Proposition d’importer une base montrée');
      App.inviteImport = true;
      setTimeout(async () => {
        while (document.getElementById('login')) await new Promise(r => setTimeout(r, 1000));
        const r = await UI.modal('Remplir le logiciel', `<div class="imp-c">${UI.lu('database')}<div><b>Le logiciel est vide.</b><p>Tu peux le remplir tout de suite avec un fichier exporté d’un autre poste (Paramètres, « Exporter la base »). Tu choisiras ensuite : fusionner, ou utiliser la base importée telle quelle.</p></div></div>`,
          [{ label: 'Commencer vide', value: null }, { label: 'Importer une base…', value: 'go', primary: true }]);
        App.inviteImport = false;
        if (r === 'go') P.choisirFichierBase();
      }, 1200);
    }
  };
})(window);

// Écran de connexion aux couleurs du flyer Downstream Consulting : photos du flyer en filigrane qui défilent,
// accroche, chiffres clés et les quatre métiers.
(function (G) {
  const P = G.Pages, UI = G.UI;
  const METIERS = [
    { ic: 'fuel', t: 'Conseil dans le secteur pétrolier aval', s: 'Le bon site, le bon plan, la bonne station.' },
    { ic: 'leaf', t: 'Protection de l’environnement', s: 'Construire sans abîmer.' },
    { ic: 'graduation-cap', t: 'Formation professionnelle', s: 'Des compétences prêtes pour le terrain.' },
    { ic: 'users-round', t: 'Placement du personnel temporaire', s: 'Le bon profil, au bon poste.' }
  ];
  const CHIFFRES = [['22 ans', 'd’expérience'], ['100+', 'stations-service gérées'], ['2 000+', 'emplois créés'], ['5 pays', 'Afrique centrale et RDC']];
  const NB = 5;
  let cur = 0, last = Date.now();
  P.lgDecor = function () {
    cur = 0; last = Date.now();
    const slides = Array.from({ length: NB }, (_, i) => `<div class="lgs-s ${i === 0 ? 'on' : ''}" style="background-image:url(img/connexion/lg-${i + 1}.jpg)"></div>`).join('');
    const cap = i => i === 0
      ? `<div class="lgs-cap-row">${METIERS.map(m => `<span class="lgs-ic">${UI.lu(m.ic)}</span>`).join('')}</div><b>Conseil, environnement, formation et placement de personnel</b>`
      : `<div class="lgs-cap-row"><span class="lgs-ic">${UI.lu(METIERS[i - 1].ic)}</span></div><b>${METIERS[i - 1].t}</b><i>${METIERS[i - 1].s}</i>`;
    return `<div class="lg-bg lg-dc"><div class="lgs">${slides}</div><div class="lgs-veil"></div><svg class="lgs-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0,80 C360,10 720,130 1440,40 L1440,120 L0,120 Z"/></svg></div>
      <aside class="lg-side">
        <h2 class="lg-hero">Des solutions<br>d’intelligence.</h2>
        <p class="lg-tag">Conseil, environnement, formation et placement de personnel.</p>
        <div class="lg-kpis">${CHIFFRES.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
        <div class="lgs-cap">${Array.from({ length: NB }, (_, i) => `<div class="lgs-c ${i === 0 ? 'on' : ''}">${cap(i)}</div>`).join('')}</div>
        <div class="lgs-dots">${Array.from({ length: NB }, (_, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-lgs="${i}" aria-label="Image ${i + 1}"></button>`).join('')}</div>
      </aside>
      <div class="lg-done"><span>So consider it’s done !</span><small>www.downstream-consulting.com</small></div>`;
  };
  function show(i) {
    const l = document.getElementById('login'); if (!l) return;
    cur = (i + NB) % NB; last = Date.now();
    l.querySelectorAll('.lgs-s').forEach((x, k) => x.classList.toggle('on', k === cur));
    l.querySelectorAll('.lgs-c').forEach((x, k) => x.classList.toggle('on', k === cur));
    l.querySelectorAll('[data-lgs]').forEach((x, k) => x.classList.toggle('on', k === cur));
  }
  setInterval(() => { if (document.getElementById('login') && Date.now() - last >= 6900) show(cur + 1); }, 1000);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lgs]'); if (b) show(Number(b.dataset.lgs)); });
})(window);

// v1.9.3 : bouton « Déconnexion » en haut à droite, et zoom adapté à chaque écran.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API;

  // ---------- Déconnexion ----------
  App.deconnexion = async function () {
    if (App.session && App.session.secured) { App.lock(); return; }
    const r = await UI.modal('Déconnexion', `<div class="imp-c">${UI.lu('lock-keyhole')}<div><b>Aucun mot de passe n’est configuré.</b><p>Sans mot de passe, le logiciel s’ouvre directement et n’a pas d’écran de connexion. Configure un mot de passe administrateur pour pouvoir te déconnecter et protéger les données.</p></div></div>`,
      [{ label: 'Plus tard', value: null }, { label: 'Configurer le mot de passe', value: 'go', primary: true }]);
    if (r === 'go') App.go('securite');
  };
  const render0 = App.render;
  App.render = function () {
    const r = render0.apply(this, arguments);
    const ub = document.getElementById('urgbtn');
    if (ub && !App.locked) {
      ub.className = 'urgbtn logout';
      ub.innerHTML = `${UI.lu('log-out')} Déconnexion`;
      ub.title = App.session && App.session.secured ? 'Se déconnecter et revenir à l’écran de connexion (Ctrl + L)' : 'Configurer un mot de passe pour pouvoir se déconnecter';
      ub.onclick = App.deconnexion;
      const lb = document.getElementById('lockbtn'); if (lb) lb.remove();
    }
    return r;
  };

  // ---------- Zoom automatique : même rendu sur chaque écran ----------
  // Référence : l'affichage de l’utilisateur, soit 85 % sur un portable 15,4 pouces en 1920 x 1080 avec Windows à 125 %
  // (fenêtre d'environ 1536 x 820 points). Sur un écran plus petit (14 pouces, 1366 x 768…), tout est réduit
  // dans la même proportion, pour que rien ne soit coupé.
  const REF_L = 1536 / 0.85, REF_H = 820 / 0.85;
  App.zoomAuto = function () {
    const f = API.host === 'windows' ? App.zoom : 1; // la fenêtre Windows zoome toute la page : on revient à 100 %
    const w = window.innerWidth * f, h = window.innerHeight * f;
    const z = Math.min(w / REF_L, h / REF_H);
    return Math.round(Math.max(0.6, Math.min(1.3, z)) * 100) / 100;
  };
  App.zoomEstAuto = () => String(S.param('zoom_ouverture', 'auto')).toLowerCase() === 'auto';
  App.initialZoom = function () {
    App.applyZoom(App.zoomEstAuto() ? App.zoomAuto() : (U.num(S.param('zoom_ouverture', '0.85')) || 0.85), false);
  };
  // Changement de taille de fenêtre ou d'écran : on réajuste si le zoom est automatique
  let tRes = null;
  window.addEventListener('resize', () => {
    clearTimeout(tRes);
    tRes = setTimeout(() => {
      if (!S.schema || App.locked || !App.zoomEstAuto() || App._zoomManuel) return;
      const z = App.zoomAuto();
      if (Math.abs(z - App.zoom) >= 0.03) App.applyZoom(z, false);
    }, 400);
  });
  // Ctrl + 0 : revenir au zoom d'ouverture (automatique ou fixe)
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === '0' && App.zoomEstAuto && S.schema) { e.preventDefault(); e.stopImmediatePropagation(); App._zoomManuel = false; App.initialZoom(); }
    else if (e.ctrlKey && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_')) App._zoomManuel = true;
  }, true);
  ['zminus', 'zplus', 'zfit'].forEach(id => document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#' + id)) App._zoomManuel = true; }, true));

  App.zoomDialog = async function () {
    const auto = App.zoomEstAuto();
    const fixe = U.num(S.param('zoom_ouverture', '')) || 0.85;
    const r = await UI.modal('Personnaliser le zoom', UI.formHtml([
      { key: 'now', label: 'Zoom maintenant (en %)', type: 'number', value: Math.round(App.zoom * 100), required: true, help: 'De 50 à 175. Les boutons − et + changent de 10 en 10.' },
      { key: 'mode', label: 'À chaque ouverture du logiciel', type: 'select', options: ['Automatique (adapté à l’écran)', 'Fixe'], value: auto ? 'Automatique (adapté à l’écran)' : 'Fixe', help: 'Automatique : ' + Math.round(App.zoomAuto() * 100) + ' % sur cet écran. Le même affichage sur un 14 ou un 15,4 pouces.' },
      { key: 'open', label: 'Zoom fixe à l’ouverture (en %)', type: 'number', value: Math.round(fixe * 100), help: 'Seulement si « Fixe » est choisi.' }
    ]) + '<div class="btn-row">' + [75, 85, 90, 100, 110].map(v => `<button type="button" class="chipbtn" data-zp="${v}">${v} %</button>`).join('') + '<button type="button" class="chipbtn" data-zauto>Automatique</button><button type="button" class="chipbtn" data-zfit>⤢ Ajuster au tableau de la page</button></div>',
      [{ label: 'Annuler', value: null }, { label: 'Appliquer', value: 'form', primary: true, validate: ov => {
        const f = UI.readForm(ov);
        if (f.now < 50 || f.now > 175) return UI.fieldError(ov, 'now', 'Choisis entre 50 et 175 %.');
        if (/^Fixe/.test(f.mode || '') && (!(f.open >= 50) || f.open > 175)) return UI.fieldError(ov, 'open', 'Choisis entre 50 et 175 %.');
        return true;
      } }], { onOpen: ov => {
        ov.querySelectorAll('[data-zp]').forEach(b => b.onclick = () => { ov.querySelector('[name=now]').value = b.dataset.zp; });
        ov.querySelector('[data-zauto]').onclick = () => { ov.querySelector('[name=now]').value = Math.round(App.zoomAuto() * 100); };
        ov.querySelector('[data-zfit]').onclick = () => { const z = App.fitZoomFor(document.querySelector('#main .page')); if (z) ov.querySelector('[name=now]').value = Math.floor(z * 20) * 5; else UI.toast('Pas de tableau à ajuster sur cette page'); };
      } });
    if (!r) return;
    App._zoomManuel = Math.round(r.now) !== Math.round(App.zoomAuto() * 100);
    App.applyZoom(r.now / 100, false);
    const v = /^Fixe/.test(r.mode || '') ? String(r.open / 100) : 'auto';
    if (v !== String(S.param('zoom_ouverture', 'auto'))) await S.setParam('zoom_ouverture', v, 'Zoom à l’ouverture');
    UI.toast('Zoom ' + Math.round(r.now) + ' % · à l’ouverture ' + (v === 'auto' ? 'automatique' : Math.round(r.open) + ' %'), 'ok');
  };

  // Une seule fois : passer le zoom d'ouverture en automatique
  const ens = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens.apply(this, arguments);
    if (S.param('init_v193_zoom', '') !== 'oui') await S.setParams([['zoom_ouverture', 'auto', 'Zoom à l’ouverture'], ['init_v193_zoom', 'oui', 'Zoom automatique (v1.9.3)']]);
  };
})(window);

// v1.9.3 : tâches récurrentes toujours classées par priorité d'exécution
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U, L = G.L || G.Logic;
  const RANG = { 'EN RETARD': 1, 'À FAIRE': 2, 'bientôt': 3 };
  // Ordre : en retard, puis à faire, puis bientôt, puis fait ; à égalité, l'échéance la plus proche,
  // puis la fréquence la plus courte (semaine avant mois avant année), puis l'ordre saisi.
  P.prioTaches = function (C) {
    const cle = o => [
      RANG[o.statut] || (o.statut === 'fait' ? 5 : 4),
      o.echeance ? Number(o.echeance) : Infinity,
      L && L.freqMonths ? L.freqMonths(o.row.frequence) : 1,
      U.num(o.row.ordre) === null ? 9999 : U.num(o.row.ordre)
    ];
    const tri = C.taches.filter(o => !U.isBlank(o.row.tache)).sort((a, b) => {
      const x = cle(a), y = cle(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
      return 0;
    });
    const m = new Map(); tri.forEach((o, i) => m.set(o.id, i + 1));
    return m;
  };
  const cfg0 = CFG.taches;
  CFG.taches = C => {
    const cfg = cfg0(C);
    const rang = P.prioTaches(C);
    cfg.columns = [{ key: 'prio', label: 'Priorité', calc: true, type: 'int', width: 70, get: o => rang.get(o.id) || null }].concat(cfg.columns);
    cfg.defaultSort = 'prio'; cfg.defaultDesc = false;
    return cfg;
  };
  const pg0 = P.taches;
  P.taches = function (el, C) {
    // En arrivant sur la page, le classement revient toujours à la priorité
    if (App.lastPage !== 'taches') { const st = UI.gridState.get('taches'); if (st) { st.sort = 'prio'; st.desc = false; } }
    pg0(el, C);
    const sub = el.querySelector('.page-head .sub');
    if (sub) sub.insertAdjacentHTML('beforeend', ' Les tâches sont classées par priorité : en retard, à faire, bientôt, puis faites.');
  };
})(window);

// v1.9.4 : synthèse des bons de commande sur un bouton (et en bas de page) ; ACF en cours de validité
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, API = G.API, L = G.L;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());

  // ---------- Bons de commande : la synthèse passe en bas, avec un bouton pour l'ouvrir ----------
  const bc0 = P.bc;
  P.bc = function (el, C) {
    bc0(el, C);
    const card = [...el.querySelectorAll('.card')].find(c => /Synthèse par prestation/.test((c.querySelector('h2') || {}).textContent || ''));
    if (!card) return;
    el.appendChild(card); // tout en bas, sous le tableau
    card.id = 'bc-synthese';
    const btns = el.querySelector('.page-head .head-btns');
    if (btns) {
      const b = document.createElement('button');
      b.className = 'btn primary'; b.innerHTML = `${UI.lu('chart-column')} Synthèse`;
      b.title = 'Voir la synthèse par prestation';
      b.onclick = () => P.bcSynthese(card);
      btns.insertBefore(b, btns.firstChild);
    }
  };
  P.bcSynthese = function (card) {
    const html = card.querySelector('.card-b') ? card.querySelector('.card-b').innerHTML : card.innerHTML;
    UI.modal('Synthèse des bons de commande par prestation', `<div class="bcs-pop">${html}</div>`,
      [{ label: 'Aller en bas de la page', value: 'bas' }, { label: 'Imprimer', value: 'print' }, { label: 'Fermer', value: null, primary: true }], { wide: true })
      .then(v => {
        if (v === 'print') UI.printDoc('Synthèse des bons de commande', html, true);
        if (v === 'bas') card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
  };

  // ---------- ACF en cours de validité ----------
  const addMonths = (iso, n) => { const d = U.dn(iso); return d === null ? null : U.iso(U.edate(d, n) - 1); };
  P.etatAcfDoc = function (r, T) {
    const fin = U.dn(r.valable_jusquau);
    if (fin === null) return { statut: 'à saisir', jours: null };
    const j = fin - T;
    const rappel = S.paramNum('acf_rappel', 10);
    return { statut: j < 0 ? 'EXPIRÉE' : (j <= rappel ? 'bientôt' : 'valide'), jours: j };
  };
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0(C, ev, T, X);
    C.acfDocs = S.all('acf_docs').map(r => Object.assign({ row: r, id: r.id }, P.etatAcfDoc(r, T)));
    const cur = C.acfDocs.filter(o => o.jours !== null).sort((a, b) => b.jours - a.jours)[0];
    C.acfEnCours = cur || null;
    if (cur && cur.statut !== 'valide') ev({ date: U.dn(cur.row.valable_jusquau), quoi: cur.statut === 'EXPIRÉE' ? 'ACF expirée : importer la nouvelle ACF' : 'ACF bientôt expirée : demander et importer la nouvelle', statut: cur.statut === 'EXPIRÉE' ? 'EN RETARD' : 'bientôt', sujet: 'Factures', page: 'acf', table: 'acf_docs', rowId: cur.id, ord: 137, bloc: 1 });
  };
  CFG.acfDocs = C => ({
    id: 'acf_docs', table: 'acf_docs', title: 'ACF reçues', rows: () => C.acfDocs || [], statusKey: o => o.statut,
    defaultSort: 'valable_jusquau', defaultDesc: true, emptyText: 'Aucune ACF importée',
    newRow: () => ({ delivree_le: todayIso(), valable_jusquau: addMonths(todayIso(), 3), ordre: S.all('acf_docs').length + 1 }),
    columns: [
      { key: 'reference', label: 'Référence de l’ACF', width: 200, cellCls: 'strong' },
      { key: 'delivree_le', label: 'Délivrée le', type: 'date' },
      { key: 'valable_jusquau', label: 'Valable jusqu’au', type: 'date' },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'Statut', calc: true, status: true, get: o => o.statut },
      { key: 'note', label: 'Note', type: 'longtext', width: 220 }
    ]
  });
  P.importerACF = async function () {
    const d0 = todayIso();
    const r = await UI.modal('Importer l’ACF en cours de validité', `<p class="help">Choisis le scan ou le PDF de l’ACF reçue de la comptabilité. La date de fin est proposée 3 mois après la délivrance : corrige-la si elle est écrite autrement sur l’ACF.</p>` +
      UI.formHtml([
        { key: 'reference', label: 'Référence (n° de l’ACF)', type: 'text' },
        { key: 'delivree_le', label: 'Délivrée le', type: 'date', value: d0, required: true },
        { key: 'valable_jusquau', label: 'Valable jusqu’au', type: 'date', value: addMonths(d0, 3), required: true },
        { key: 'note', label: 'Note', type: 'text' }
      ]) + `<label class="btn file acf-file">${UI.lu('file-up')} Choisir le fichier de l’ACF (PDF, scan)…<input type="file" name="__f" accept=".pdf,image/*" hidden></label><span class="help acf-fn">Aucun fichier choisi</span>`,
      [{ label: 'Annuler', value: null }, { label: 'Importer', value: 'form', primary: true }], {
        wide: true, onOpen: ov => {
          const deb = ov.querySelector('[name=delivree_le]'), fin = ov.querySelector('[name=valable_jusquau]');
          let touche = false;
          fin.addEventListener('input', () => { touche = true; });
          deb.addEventListener('change', () => { if (!touche && deb.value) fin.value = addMonths(deb.value, 3) || ''; });
          const f = ov.querySelector('[name=__f]');
          f.onchange = () => { ov.querySelector('.acf-fn').textContent = f.files[0] ? f.files[0].name : 'Aucun fichier choisi'; P._acfFile = f.files[0] || null; };
          P._acfFile = null;
        }
      });
    if (!r) return null;
    const file = P._acfFile; P._acfFile = null;
    const row = { reference: r.reference || null, delivree_le: r.delivree_le, valable_jusquau: r.valable_jusquau, note: r.note || null, ordre: S.all('acf_docs').length + 1 };
    const ins = await S.insert('acf_docs', row);
    if (file) {
      try {
        const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(file); });
        const sv = await API.call({ op: 'saveAttachment', table: 'acf_docs', rowId: ins.id, name: file.name, base64: b64 });
        await S.insert('pieces_jointes', { table_name: 'acf_docs', row_id: ins.id, nom: file.name, chemin: sv.path, taille: file.size, ajoute_le: todayIso() });
      } catch (e) { UI.toast('ACF enregistrée, mais le fichier n’a pas pu être joint : ' + (e.message || e), 'err'); }
    }
    UI.toast('ACF importée, valable jusqu’au ' + U.fmtDate(r.valable_jusquau), 'ok');
    return ins;
  };
  const acf0 = P.acf;
  P.acf = function (el, C) {
    acf0(el, C);
    const cur = C.acfEnCours;
    const ok = cur && cur.statut !== 'EXPIRÉE';
    const card = P.card(el, 'ACF en cours de validité', 'acf-cur');
    card.innerHTML = `<div class="acf-box ${ok ? (cur.statut === 'bientôt' ? 'warn' : 'ok') : 'ko'}">${UI.lu(ok ? 'badge-check' : 'file-badge')}
      <div class="acf-t">${ok ? `<b>ACF valable jusqu’au ${U.fmtDate(cur.row.valable_jusquau)}</b><span>${cur.row.reference ? 'Réf. ' + esc(cur.row.reference) + ' · ' : ''}encore ${cur.jours} jour(s) ${UI.chip(cur.statut)}</span>` : `<b>${cur ? 'L’ACF enregistrée a expiré le ' + U.fmtDate(cur.row.valable_jusquau) : 'Aucune ACF en cours de validité'}</b><span>Importe la nouvelle ACF reçue de la comptabilité pour l’avoir sous la main.</span>`}</div>
      <button class="btn ${ok ? '' : 'primary'}" id="acfimp">${UI.lu('file-up')} Importer l’ACF en cours de validité</button></div>`;
    card.querySelector('#acfimp').onclick = () => P.importerACF();
    // La carte passe juste sous les chiffres clés, puis le tableau des ACF reçues avec trombone, œil et corbeille
    const kp = el.querySelector('.kpis');
    const cardEl = card.closest('.card');
    if (kp && cardEl) kp.after(cardEl);
    const g = document.createElement('div'); g.className = 'section';
    cardEl.after(g);
    UI.grid(g, CFG.acfDocs(C));
  };
  const gF = (App.CREER || []).find(g => g[0] === 'Finances');
  if (gF) gF[1].push(['ACF reçue (importer)', 'file-badge', () => { App.go('acf'); setTimeout(() => P.importerACF(), 300); }]);
})(window);


// v1.9.8 : rapport du mois présenté comme un document A4 (en-tête, chiffres clés, graphiques, signatures)
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const money = v => U.fmtNum(U.num(v) || 0) + ' FCFA';
  const COUR_FINI = ['Répondu', 'Classé'];
  const ymOf = d => String(d || '').slice(0, 7);
  const moisPrec = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const court = ym => { const [y, m] = ym.split('-').map(Number); return U.MOIS_COURT[m - 1] + ' ' + String(y).slice(2); };
  P.rapport = function (el, C) {
    const mois = P.rapMois || U.iso(U.todayReal()).slice(0, 7);
    const inM = v => String(v || '').startsWith(mois);
    const lab = P.moisLabel ? P.moisLabel(mois) : mois;
    P.head(el, 'Rapport du mois', 'Le rapport d’activité du mois, présenté comme un document A4 prêt à imprimer pour le PDG.', [
      { label: 'Imprimer le rapport (A4)', icon: 'printer', primary: true, run: () => {
        UI.printNode('Rapport d’activité · ' + lab, el.querySelector('.rap-wrap'));
        const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'rap-print');
        const st = document.getElementById('printpage'); if (st) st.textContent = '@page { size: A4 portrait; margin: 10mm 10mm 12mm; } #printzone { width: auto; } #printzone .pbody { zoom: 1; }';
      } }
    ]);
    const tb = P.section(el, '');
    tb.innerHTML = `<div class="toolbar rap-tool"><label>Mois du rapport : <input type="month" id="rapm" value="${mois}"></label><span class="muted">Les graphiques montrent les 6 derniers mois jusqu’à ${esc(lab)}.</span></div>`;
    tb.querySelector('#rapm').onchange = e => { P.rapMois = e.target.value || null; App.render(); };

    // ----- Données du mois -----
    const docs = S.all('prestataire_docs').filter(d => inM(d.date_doc));
    const bcs = docs.filter(d => /commande/i.test(d.type || ''));
    const fac = docs.filter(d => /facture/i.test(d.type || ''));
    const cour = S.all('courrier').filter(x => inM(x.date));
    const arr = cour.filter(x => (x.sens || 'Arrivée') === 'Arrivée'), dep = cour.filter(x => x.sens === 'Départ');
    const sansRep = arr.filter(x => !COUR_FINI.includes(x.statut));
    const ag = S.all('agenda').filter(x => inM(x.date) && x.statut !== 'Annulé');
    const carb = S.all('carburant').filter(x => inM(x.date));
    const ent = S.all('entretien').filter(x => inM(x.date));
    const pan = P.hsSynthese ? P.hsSynthese(mois) : [];
    const pers = S.all('personnel_suivi').filter(x => inM(x.date) && !/panier|heures sup/i.test(x.type || ''));
    const prio = S.all('priorites').filter(x => inM(x.fait_le));
    // l’utilisateur (10/11) : seulement les données du mois choisi ; les retards « à ce jour » seulement pour le mois en cours
    const moisCourant = mois === U.iso(U.todayReal()).slice(0, 7);
    // Devis émis dans le mois et BC clients obtenus dans le mois (10/11)
    const devM = S.all('devis').filter(x => ymOf(x.date_envoi) === mois);
    // Factures du siège et du PDG payées dans le mois (case de paiement remplie : date, « payé », montant)
    const fpM = S.all('factures_paiements').filter(x => Number(x.annee) === Number(mois.slice(0, 4)) && Number(x.mois) === Number(mois.slice(5)) && P.facturePayee(x)).map(x => { const fr = S.get('factures', x.facture_id) || {}; return { p: x, f: fr, mt: U.n0(x.montant) || U.n0(fr.montant) }; });
    const totFp = U.sum(fpM.map(x => x.mt));
    const bcObt = S.all('devis').filter(x => ymOf(x.bc_date) === mois);
    const totDev = U.sum(devM.map(x => U.n0(x.montant)));
    const urg = moisCourant ? (C.events || []).filter(e => e.statut === 'EN RETARD') : [];
    const dot = P.etatDotations ? P.etatDotations(mois) : null;
    const flotteM = S.all('flotte').filter(r => r.credit_mois === mois);
    const pdgM = (C.pdg.rows || []).filter(o => ymOf(o.row.date) === mois);
    const pdgDu = U.sum(pdgM.map(o => o.du)), pdgPaye = U.sum(pdgM.map(o => o.paye));
    // Total dû au PDG (10/11, demande de l’utilisateur) : reste dû à la fin du mois du rapport (calcul mensuel du compte), sinon solde actuel
    const pdgK = (C.pdg.mois || []).find(x => U.iso(x.mois).slice(0, 7) === mois);
    const pdgTotal = pdgK ? pdgK.fin : (moisCourant ? (C.pdg.soldeSigne || 0) : 0);
    // Carburant (10/11 19h43) : pleins + dotations du mois + sorties de coupons (véhicules, groupe électrogène, personnel)
    const CM = P.carbMois ? P.carbMois(mois) : null;
    const totCarb = CM ? CM.carb : U.sum(carb.map(x => x.montant)), totDepl = CM ? CM.depl : 0, totEnt = U.sum(ent.map(x => x.montant)), totBc = U.sum(bcs.map(d => d.montant)), totFac = U.sum(fac.map(d => d.montant)), totFlotte = U.sum(flotteM.map(r => r.credit));
    const st = C.stock || {};
    const user = S.param('utilisateur', '');

    // ----- 6 derniers mois -----
    const six = [5, 4, 3, 2, 1, 0].map(n => moisPrec(mois, n));
    const parMois = (rows, kd, kv) => six.map(m => U.sum(rows.filter(r => ymOf(r[kd]) === m).map(r => U.num(r[kv]) || 0)));
    const pdgSix = six.map(m => { const rs = (C.pdg.rows || []).filter(o => ymOf(o.row.date) === m); return { du: U.sum(rs.map(o => o.du)), paye: U.sum(rs.map(o => o.paye)) }; });

    const kpi = (ic, l, v, s, tone) => `<div class="rk ${tone || ''}">${UI.lu(ic)}<div><div class="rk-l">${esc(l)}</div><div class="rk-v">${v}</div><div class="rk-s">${s || ''}</div></div></div>`;
    const row = (k, v, s) => `<tr><td>${esc(k)}</td><td class="num"><b>${v}</b></td><td>${s || ''}</td></tr>`;
    const list = (title, items) => items.length ? `<div class="rap-blk"><h3>${esc(title)} <small>${items.length}</small></h3><ul class="rap-l">${items.map(x => `<li>${x}</li>`).join('')}</ul></div>` : '';
    const r = P.section(el, 'rap-wrap');
    r.innerHTML = `<div class="rap-a4">
      <div class="rap-hd">
        <img src="img/logo-dc.png" alt="">
        <div class="rap-hd-t"><div class="rap-k">Rapport d’activité</div><h2>${esc(lab.charAt(0).toUpperCase() + lab.slice(1))}</h2><div class="rap-sub">Attaché(e) de direction · Moyens généraux et relations publiques</div></div>
        <div class="rap-hd-r"><div>Édité le ${U.fmtDate(U.iso(U.todayReal()))}</div>${user ? `<div>Par ${esc(user)}</div>` : ''}</div>
      </div>
      <div class="rap-kpis">
        ${kpi('wallet', 'Compte PDG : total dû', U.fmtNum(pdgTotal), 'FCFA en fin de mois · dû ce mois ' + U.fmtNum(pdgDu) + ' · payé ' + U.fmtNum(pdgPaye), pdgTotal > 0 ? 'orange' : 'green')}
        ${bcs.length ? kpi('file-text', 'Bons de commande', bcs.length, money(totBc), '') : kpi('file-text', 'Devis émis', devM.length, money(totDev) + (bcObt.length ? ' · ' + bcObt.length + ' BC obtenu(s)' : ''), '')}
        ${kpi('mail', 'Courrier arrivé', arr.length, sansRep.length + ' sans réponse · ' + dep.length + ' départ(s)', sansRep.length ? 'orange' : 'green')}
        ${kpi('fuel', 'Carburant des véhicules', U.fmtNum(totCarb), 'FCFA · ' + (CM ? CM.nbConso + ' véhicule(s) ou groupe(s)' + (totDepl ? ' · déplacements ' + U.fmtNum(totDepl) : '') : U.fmtNum(U.sum(carb.map(x => x.litres)), 0) + ' litres'), '')}
        ${moisCourant ? kpi('package', 'Stock à racheter', (st.bas || 0) + (st.critique || 0) + (st.rupture || 0), 'bas, critique ou en rupture', (st.critique || st.rupture) ? 'red' : '') : kpi('package', 'Sorties de stock du mois', S.all('stock_mouvements').filter(x => /sortie/i.test(x.sens || '') && !x.annule && ymOf(x.date) === mois).length, 'sorties vers les unités', '')}
        ${moisCourant ? kpi('triangle-alert', 'Urgences en retard', urg.length, 'au ' + U.fmtDate(U.iso(U.todayReal())), urg.length ? 'red' : 'green') : kpi('receipt', 'Factures reçues', fac.length, esc(money(totFac)), '')}
      </div>
      <div class="rap-charts">
        <div class="rap-ch"><h3>Dépenses du mois par poste (FCFA)</h3><div class="rap-cv"><canvas id="rc2"></canvas></div></div>
        <div class="rap-ch"><h3>Compte PDG : dû, payé et total dû sur 6 mois</h3><div class="rap-cv"><canvas id="rc1"></canvas></div></div>
        <div class="rap-ch"><h3>Carburant et entretien des véhicules sur 6 mois</h3><div class="rap-cv"><canvas id="rc3"></canvas></div></div>
        <div class="rap-ch"><h3>Maintenance et travaux du mois par domaine (FCFA)</h3><div class="rap-cv"><canvas id="rc5"></canvas></div></div>
        <div class="rap-ch"><h3>Devis émis sur 6 mois</h3><div class="rap-cv"><canvas id="rc6"></canvas></div></div>
        <div class="rap-ch"><h3>Courrier sur 6 mois</h3><div class="rap-cv"><canvas id="rc4"></canvas></div></div>
      </div>
      <div class="rap-blk"><h3>Synthèse du mois</h3>
      <table class="rap-s"><thead><tr><th>Sujet</th><th class="num">Nombre ou montant</th><th>Détail</th></tr></thead><tbody>
        ${bcs.length ? row('Bons de commande émis', bcs.length, esc(money(totBc))) : ''}
        ${devM.length ? row('Devis émis', devM.length, esc(money(totDev))) : ''}
        ${bcObt.length ? row('BC clients obtenus', bcObt.length, bcObt.map(x => esc(x.client || x.projet || '')).slice(0, 4).join(', ')) : ''}
        ${row('Factures du siège et du PDG payées', fpM.length, esc(money(totFp)))}
        ${row('Factures reçues des prestataires', fac.length, esc(money(totFac)))}
        ${row('Compte PDG (Missions) : total dû', U.fmtNum(pdgTotal) + ' FCFA', (pdgK ? 'reste du mois précédent ' + U.fmtNum(pdgK.report) + ' · ' : '') + 'dû ce mois ' + U.fmtNum(pdgDu) + ' · payé ou avancé ' + U.fmtNum(pdgPaye))}
        ${row('Courrier arrivé', arr.length, sansRep.length + ' sans réponse')}
        ${row('Courrier départ', dep.length, '')}
        ${row('Rendez-vous du PDG', ag.length, ag.filter(x => x.statut === 'Fait').length + ' faits')}
        ${row('Carburant des véhicules', U.fmtNum(totCarb) + ' FCFA', CM ? CM.nbConso + ' véhicule(s) ou groupe(s)' + (CM.pleins ? ' · ' + CM.pleins + ' plein(s)' : '') : '')}
        ${totDepl ? row('Frais de déplacement', U.fmtNum(totDepl) + ' FCFA', 'dotations du personnel') : ''}
        ${dot && dot.L && dot.L.length ? row('Dotations carburant (coupons + espèces)', U.fmtNum(dot.distribue) + ' FCFA', 'coupons ' + U.fmtNum(dot.cou) + ' · espèces ' + U.fmtNum(dot.esp) + ' · écart ' + U.fmtNum(dot.ecart)) : ''}
        ${flotteM.length ? row('Recharges de la flotte Orange', U.fmtNum(totFlotte) + ' FCFA', flotteM.length + ' numéros') : ''}
        ${row('Entretien des véhicules', ent.length, esc(money(totEnt)))}
        ${row('Primes de panier des chauffeurs', (P.fmtTotal ? P.fmtTotal(U.sum(pan.map(s => s.total))) : U.sum(pan.map(s => s.total))) + ' j', pan.filter(s => s.total).map(s => esc(s.nom) + ' ' + (P.fmtTotal ? P.fmtTotal(s.total) : s.total)).join(', '))}
        ${row('Congés, absences, avances', pers.length, '')}
        ${row('Priorités réglées', prio.length, '')}
        ${row('Stock', (st.nb || 0) + ' articles', (st.ok || 0) + ' OK · ' + (st.bas || 0) + ' bas · ' + (st.critique || 0) + ' critiques · ' + (st.rupture || 0) + ' en rupture')}
        ${row('Urgences en retard ce jour', urg.length, '')}
      </tbody></table></div>
      ${P.rapDevisBcHtml ? P.rapDevisBcHtml(devM, bcObt, bcs, fpM) : ''}
      ${P.rapCarbHtml ? P.rapCarbHtml(CM) : ''}
      ${P.rapEntHtml ? P.rapEntHtml(ent) : ''}
      ${P.rapPrestHtml ? P.rapPrestHtml(mois) : ''}
      <div class="rap-cols">
        ${list('Courrier arrivé', arr.map(x => `${esc(x.numero || '')} · ${esc(x.correspondant || '')} · ${esc(x.objet || '')} · <i>${esc(x.statut || '')}</i>`))}
        ${list('Agenda du PDG', ag.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => `${U.fmtDate(x.date)} ${esc(x.heure || '')} · ${esc(x.titre || '')}${x.lieu ? ' · ' + esc(x.lieu) : ''}`))}
        ${P.rapEntHtml ? '' : list('Entretiens', ent.map(x => `${U.fmtDate(x.date)} · ${esc(x.vehicule || '')} · ${esc(x.type || '')} · ${esc(money(x.montant))}`))}
        ${list('Priorités réglées', prio.map(x => `${esc(x.tache || '')} (${U.fmtDate(x.fait_le)})`))}
        ${list('Toujours en retard', urg.slice(0, 20).map(e => esc(e.quoi)))}
      </div>
      <div class="rap-sign"><div><span>L’Attaché(e) de direction</span>${user ? `<b>${esc(user)}</b>` : ''}</div><div><span>Visa du PDG</span></div></div>
    </div>`;

    // ----- Graphiques -----
    const lbl = six.map(court);
    const fmt = v => U.fmtNum(v);
    // Compte PDG : barres dû / payé et courbe du total dû en fin de mois (calcul mensuel du compte)
    const finSix = six.map(m => { const k = (C.pdg.mois || []).find(x => U.iso(x.mois).slice(0, 7) === m); return k ? k.fin : null; });
    UI.chart(r.querySelector('#rc1'), { type: 'bar', data: { labels: lbl, datasets: [{ label: 'Dû dans le mois', data: pdgSix.map(x => x.du), backgroundColor: '#b9bcc0', borderRadius: 4, order: 2 }, { label: 'Payé ou avancé', data: pdgSix.map(x => x.paye), backgroundColor: '#666b70', borderRadius: 4, order: 2 }, { type: 'line', label: 'Total dû en fin de mois', data: finSix, borderColor: '#dc1d24', backgroundColor: '#dc1d24', pointRadius: 3, tension: .25, spanGaps: true, order: 1 }] }, options: { scales: { y: { beginAtZero: true, ticks: { callback: fmt } } } } });
    let coutMaint = 0, parDom = [];
    try { if (P.maintCalc) { const LM = P.maintCalc().duMois(mois); coutMaint = U.sum(LM.map(o => U.n0(o.row.montant))); const g = {}; LM.forEach(o => { const k = o.row.domaine || 'Autre'; g[k] = (g[k] || 0) + U.n0(o.row.montant); }); parDom = Object.entries(g).filter(x => x[1] > 0).sort((a2, b2) => b2[1] - a2[1]); } } catch (e) { /* module absent */ }
    const postes = [['Carburant des véhicules', totCarb], ['Frais de déplacement', totDepl], ['Entretien des véhicules', totEnt], ['Bons de commande', totBc], ['Factures prestataires', totFac], ['Factures siège et PDG payées', totFp], ['Flotte Orange', totFlotte], ['Compte PDG (dû du mois)', pdgDu], ['Maintenance et travaux', coutMaint]].filter(p => p[1] > 0).sort((a2, b2) => b2[1] - a2[1]);
    // Barres horizontales triées (plus lisibles qu’un camembert) : le plus gros poste en rouge DC, les autres en gris
    const barresH = (cv, rows, vide) => {
      if (!rows.length) { cv.parentNode.innerHTML = '<p class="rap-vide">' + vide + '</p>'; return; }
      // Libellés entiers (13/11) : le nom du poste passe sur plusieurs lignes courtes, le montant dessous ;
      // la hauteur suit le nombre de postes pour que rien ne soit coupé.
      const couper = t => { const mots = String(t).split(' '), l = ['']; mots.forEach(m => { if ((l[l.length - 1] + ' ' + m).trim().length > 20) l.push(m); else l[l.length - 1] = (l[l.length - 1] + ' ' + m).trim(); }); return l; };
      const etiq = rows.map(p => couper(p[0]).concat(fmt(p[1])));
      const haut = Math.max(190, rows.reduce((t, p, i) => t + Math.max(30, etiq[i].length * 13 + 8), 0) + 44);
      if (cv.parentNode && cv.parentNode.style) cv.parentNode.style.height = haut + 'px';
      UI.chart(cv, { type: 'bar', data: { labels: etiq, datasets: [{ data: rows.map(p => p[1]), backgroundColor: rows.map((p, i) => (i === 0 ? '#dc1d24' : '#666b70')), borderRadius: 4, barThickness: 16 }] }, options: { indexAxis: 'y', maintainAspectRatio: false, layout: { padding: { right: 8 } }, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { callback: fmt, maxTicksLimit: 4, maxRotation: 0, font: { size: 10 } } }, y: { afterFit: sc => { sc.width = Math.max(sc.width, 128); }, ticks: { autoSkip: false, font: { size: 10 } } } } } });
    };
    barresH(r.querySelector('#rc2'), postes, 'Aucune dépense saisie ce mois.');
    barresH(r.querySelector('#rc5'), parDom, 'Aucune intervention chiffrée ce mois.');
    const allD = S.all('devis');
    UI.chart(r.querySelector('#rc6'), { type: 'bar', data: { labels: lbl, datasets: [{ label: 'Montant des devis (FCFA)', data: six.map(m => U.sum(allD.filter(x => ymOf(x.date_envoi) === m).map(x => U.n0(x.montant)))), backgroundColor: six.map(m => (m === mois ? '#dc1d24' : '#b9bcc0')), borderRadius: 4, yAxisID: 'y' }, { type: 'line', label: 'Nombre de devis', data: six.map(m => allD.filter(x => ymOf(x.date_envoi) === m).length), borderColor: '#666b70', backgroundColor: '#666b70', pointRadius: 3, yAxisID: 'y1' }] }, options: { scales: { y: { beginAtZero: true, ticks: { callback: fmt } }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { precision: 0 } } } } });
    UI.chart(r.querySelector('#rc3'), { type: 'bar', data: { labels: lbl, datasets: [{ label: 'Carburant', data: P.carbMois ? six.map(m => P.carbMois(m).carb) : parMois(S.all('carburant'), 'date', 'montant'), backgroundColor: '#dc1d24', borderRadius: 4 }, { label: 'Entretien', data: parMois(S.all('entretien'), 'date', 'montant'), backgroundColor: '#666b70', borderRadius: 4 }] }, options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: fmt } } } } });
    const allC = S.all('courrier');
    UI.chart(r.querySelector('#rc4'), { type: 'line', data: { labels: lbl, datasets: [{ label: 'Arrivé', data: six.map(m => allC.filter(x => ymOf(x.date) === m && (x.sens || 'Arrivée') === 'Arrivée').length), borderColor: '#2F5597', backgroundColor: '#2F559733', fill: true, tension: .3 }, { label: 'Départ', data: six.map(m => allC.filter(x => ymOf(x.date) === m && x.sens === 'Départ').length), borderColor: '#70AD47', backgroundColor: '#70AD4733', fill: true, tension: .3 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  };
})(window);

// v1.9.9 : Notes de service (menu Communication, juste sous Courrier)
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());
  const STATUTS = ['Brouillon', 'En signature', 'Signée', 'Diffusée', 'Classée'];
  const DIFFUSION = ['Affichage', 'Email', 'Remise en main propre', 'Affichage + email', 'Autre'];
  P.nsNumero = function (date) {
    const y = String(date || todayIso()).slice(0, 4);
    const n = S.all('notes_service').filter(r => String(r.numero || '').startsWith('NS-' + y + '-')).map(r => parseInt(String(r.numero).split('-')[2], 10) || 0);
    return 'NS-' + y + '-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
  };
  CFG.notesService = () => ({
    id: 'notes_service', table: 'notes_service', title: 'Notes de service',
    rows: () => S.all('notes_service').map(r => ({ row: r, id: r.id })).sort((a, b) => String(b.row.date || '').localeCompare(String(a.row.date || '')) || String(b.row.numero || '').localeCompare(String(a.row.numero || ''))),
    statusKey: o => o.row.statut, statusLabel: 'Tous les statuts', emptyText: 'Aucune note de service',
    newRow: () => ({ date: todayIso(), numero: P.nsNumero(), statut: 'Brouillon', ordre: S.all('notes_service').length + 1 }),
    onEdit: (o, k, v) => (k === 'date' && !o.id ? { numero: P.nsNumero(v) } : null),
    help: 'Numérotées toutes seules (NS-2026-001). Le trombone garde la note signée (PDF ou scan).',
    columns: [
      { key: 'numero', label: 'N°', cellCls: 'nowrap strong' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'objet', label: 'Objet', type: 'longtext', width: 260, cellCls: 'strong' },
      { key: 'destinataires', label: 'Destinataires', width: 170 },
      { key: 'signataire', label: 'Signée par', width: 130 },
      { key: 'date_effet', label: 'Prend effet le', type: 'date' },
      { key: 'statut', label: 'Statut', options: STATUTS, status: true },
      { key: 'diffusion', label: 'Diffusée par', options: DIFFUSION },
      { key: 'note', label: 'Note', type: 'longtext', width: 200 }
    ]
  });
  P.notes_service = function (el) {
    const cfg = CFG.notesService();
    const R = S.all('notes_service'), an = todayIso().slice(0, 4), mois = todayIso().slice(0, 7);
    P.head(el, 'Notes de service', 'Les notes de service de la direction : numéro, objet, destinataires, signature et diffusion.', [
      { label: '＋ Note de service', primary: true, run: () => { const b = document.querySelector('.grid-wrap[data-grid="notes_service"] [data-add]'); if (b) b.click(); } },
      { label: 'Exporter (Excel)', run: () => G.Exporter && G.Exporter.grid(cfg, 'Notes de service') }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Notes ' + an, value: R.filter(r => String(r.date || '').startsWith(an)).length, sub: 'numérotées dans l’année' }),
      UI.kpi({ label: 'Ce mois-ci', value: R.filter(r => String(r.date || '').startsWith(mois)).length, sub: P.moisLabel ? P.moisLabel(mois) : mois }),
      UI.kpi({ label: 'En signature', value: R.filter(r => r.statut === 'En signature' || r.statut === 'Brouillon').length, sub: 'brouillons et notes à signer', tone: R.some(r => r.statut === 'En signature' || r.statut === 'Brouillon') ? 'orange' : 'green' }),
      UI.kpi({ label: 'Diffusées', value: R.filter(r => r.statut === 'Diffusée' || r.statut === 'Classée').length, sub: 'diffusées ou classées', tone: 'green' })
    ].join('');
    UI.grid(P.section(el, ''), cfg);
  };
  // Menu : juste sous « Courrier »
  for (const g of App.MENU) {
    const k = g.items.findIndex(i => i[0] === 'courrier');
    if (k >= 0 && !g.items.some(i => i[0] === 'notes_service')) g.items.splice(k + 1, 0, ['notes_service', 'Notes de service', 'file-text']);
  }
  const gC = (App.CREER || []).find(g => g[1] && g[1].some(x => /courrier/i.test(x[0])));
  if (gC) gC[1].push(['Note de service', 'file-text', () => { App.go('notes_service'); setTimeout(() => { const b = document.querySelector('.grid-wrap[data-grid="notes_service"] [data-add]'); if (b) b.click(); }, 300); }]);
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => t === 'notes_service' ? 'Notes de service' : n0(t); }
})(window);

// v1.10 : Achat EPI (Finances et achats) sur le modèle de la fiche de dotation EPI de DC
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());
  const NATURES = ['Première dotation', 'Renouvellement (usure)', 'Remplacement (perte)', 'Dotation temporaire'];
  const STATUTS = ['À acheter', 'Acheté', 'Remis', 'Fiche signée'];
  const EQUIP = ['Casque de sécurité', 'Chaussures de sécurité', 'Gants de travail', 'Gilet haute visibilité', 'Lunettes de protection', 'Bouchons d’oreilles', 'Masque respiratoire', 'Combinaison de travail', 'Blouse de travail', 'Imperméable', 'Harnais antichute'];
  const PERIODES = [['Semaine', 0, 7], ['Mois', 1], ['Trimestre', 3], ['Semestre', 6], ['Année', 12]];
  const perDefaut = () => S.param('epi_periodicite', 'Année');
  P.epiProchaine = function (dn, per) {
    if (dn === null || dn === undefined) return null;
    const p = PERIODES.find(x => x[0] === per) || PERIODES[4];
    return p[2] ? dn + p[2] : U.edate(dn, p[1]);
  };
  const lignesDe = r => { try { const a = JSON.parse(r.lignes || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const totalDe = L => L.reduce((a, l) => a + (U.num(l.qte) || 0) * (U.num(l.pu) || 0), 0);
  const qteDe = L => L.reduce((a, l) => a + (U.num(l.qte) || 0), 0);
  const resume = L => L.filter(l => l.equipement).map(l => l.equipement + (l.taille ? ' ' + l.taille : '') + ' × ' + (U.num(l.qte) || 0)).join(', ');
  P.epiLignes = r => lignesDe(r); P.epiResume = L => resume(L); P.epiQte = L => qteDe(L); P.EPI_PERIODES = PERIODES; P.epiPerDefaut = perDefaut;
  P.epiNumero = function (date) {
    const y = String(date || todayIso()).slice(0, 4);
    const n = S.all('epi_dotations').filter(r => String(r.numero || '').startsWith('EPI-' + y + '-')).map(r => parseInt(String(r.numero).split('-')[2], 10) || 0);
    return 'EPI-' + y + '-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
  };
  const pers = () => S.all('personnel').filter(p => p.nom);

  // ---------- Saisie d'une dotation (bénéficiaire + équipements) ----------
  P.epiEditer = async function (id, preset) {
    const r0 = id ? S.get('epi_dotations', id) : null;
    const r = Object.assign({ numero: P.epiNumero(), date_achat: todayIso(), date_remise: todayIso(), nature: 'Première dotation', statut: 'Acheté', site: '', periodicite: perDefaut() }, preset || {}, r0 || {});
    if (!r.periodicite) r.periodicite = perDefaut();
    let L = r0 ? lignesDe(r0) : preset && preset.lignes ? lignesDe(preset) : [{ equipement: 'Casque de sécurité', taille: 'M', qte: 1, etat: 'N', pu: null }, { equipement: 'Chaussures de sécurité', taille: '', qte: 1, etat: 'N', pu: null }, { equipement: 'Gants de travail', taille: 'M', qte: 1, etat: 'N', pu: null }];
    const v = k => esc(r[k] === null || r[k] === undefined ? '' : r[k]);
    const ligneHtml = (l, i) => `<tr data-i="${i}"><td class="n">${i + 1}</td><td><input type="text" list="epi-eq" data-k="equipement" value="${esc(l.equipement || '')}"></td><td><input type="text" data-k="taille" value="${esc(l.taille || '')}" class="s"></td><td><input type="number" min="0" data-k="qte" value="${esc(l.qte ?? '')}" class="s"></td><td><select data-k="etat"><option value="N" ${l.etat !== 'U' ? 'selected' : ''}>N (neuf)</option><option value="U" ${l.etat === 'U' ? 'selected' : ''}>U (usagé)</option></select></td><td><input type="number" min="0" data-k="pu" value="${esc(l.pu ?? '')}" class="m"></td><td class="r" data-tot></td><td><button type="button" class="icon-btn" data-del title="Retirer">${UI.lu('trash-2')}</button></td></tr>`;
    const body = `<div class="form">
        <label class="fld"><span>N° de la fiche</span><input type="text" name="numero" value="${v('numero')}"></label>
        <label class="fld"><span>Nature de la dotation</span><select name="nature">${NATURES.map(n => `<option ${n === r.nature ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label class="fld"><span>Statut</span><select name="statut">${STATUTS.map(n => `<option ${n === r.statut ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      </div>
      <h4 class="epi-h">1. Bénéficiaire</h4>
      <div class="form">
        <label class="fld"><span>Noms et prénoms *</span><input type="text" name="beneficiaire" list="epi-pers" value="${v('beneficiaire')}"></label>
        <label class="fld"><span>Matricule</span><input type="text" name="matricule" value="${v('matricule')}"></label>
        <label class="fld"><span>Fonction</span><input type="text" name="fonction" value="${v('fonction')}"></label>
        <label class="fld"><span>Site d’affectation</span><input type="text" name="site" value="${v('site')}"></label>
      </div>
      <h4 class="epi-h">2. Achat</h4>
      <div class="form">
        <label class="fld"><span>Acheté le</span><input type="date" name="date_achat" value="${v('date_achat')}"></label>
        <label class="fld"><span>Fournisseur</span><input type="text" name="fournisseur" list="epi-four" value="${v('fournisseur')}"></label>
        <label class="fld"><span>Remis le</span><input type="date" name="date_remise" value="${v('date_remise')}"></label>
        <label class="fld"><span>Renouveler tous les</span><select name="periodicite">${PERIODES.map(([n]) => `<option ${n === r.periodicite ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><small>Prochaine dotation calculée depuis la date de remise.</small></label>
      </div>
      <h4 class="epi-h">3. Équipements remis</h4>
      <table class="epi-ed"><thead><tr><th>N°</th><th>Équipement de protection</th><th>Taille / Pointure</th><th>Qté</th><th>État</th><th>Prix unitaire</th><th>Montant</th><th></th></tr></thead><tbody></tbody>
        <tfoot><tr><td colspan="6"><button type="button" class="btn" data-addl>${UI.lu('plus')} Ajouter un équipement</button></td><td class="r"><b data-total></b></td><td></td></tr></tfoot></table>
      <label class="fld full"><span>Note</span><input type="text" name="note" value="${v('note')}"></label>
      <datalist id="epi-eq">${[...new Set(EQUIP.concat(S.all('epi_dotations').flatMap(x => lignesDe(x).map(l => l.equipement)).filter(Boolean)))].map(e => `<option value="${esc(e)}">`).join('')}</datalist>
      <datalist id="epi-pers">${pers().map(p => `<option value="${esc(p.nom)}">`).join('')}</datalist>
      <datalist id="epi-four">${[...new Set(S.all('epi_dotations').map(x => x.fournisseur).concat((S.all('prestataires') || []).map(x => x.nom)).filter(Boolean))].map(e => `<option value="${esc(e)}">`).join('')}</datalist>`;
    const res = await UI.modal(r0 ? 'Dotation EPI ' + (r0.numero || '') : 'Nouvel achat / dotation EPI', body, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!String(f.beneficiaire || '').trim()) return UI.fieldError(ov, 'beneficiaire', 'Indique le bénéficiaire.');
      if (!L.some(l => l.equipement)) { UI.toast('Ajoute au moins un équipement.', 'err'); return false; }
      return true;
    } }], { wide: true, onOpen: ov => {
      const tb = ov.querySelector('.epi-ed tbody');
      const maj = () => { tb.querySelectorAll('tr').forEach(tr => { const l = L[+tr.dataset.i]; tr.querySelector('[data-tot]').textContent = l.pu ? U.fmtNum((U.num(l.qte) || 0) * (U.num(l.pu) || 0)) : ''; }); ov.querySelector('[data-total]').textContent = totalDe(L) ? U.fmtNum(totalDe(L)) + ' FCFA' : ''; };
      const dessine = () => { tb.innerHTML = L.map(ligneHtml).join(''); maj(); };
      tb.addEventListener('input', e => { const tr = e.target.closest('tr'), k = e.target.dataset.k; if (!tr || !k) return; const l = L[+tr.dataset.i]; l[k] = ['qte', 'pu'].includes(k) ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value; maj(); });
      tb.addEventListener('change', e => { const tr = e.target.closest('tr'), k = e.target.dataset.k; if (tr && k === 'etat') L[+tr.dataset.i].etat = e.target.value; });
      tb.addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; L.splice(+b.closest('tr').dataset.i, 1); dessine(); });
      ov.querySelector('[data-addl]').onclick = () => { L.push({ equipement: '', taille: '', qte: 1, etat: 'N', pu: null }); dessine(); const ins = tb.querySelectorAll('[data-k="equipement"]'); ins[ins.length - 1].focus(); };
      // Bénéficiaire connu dans « Chauffeurs et personnel » : fonction et site remplis
      const b = ov.querySelector('[name=beneficiaire]');
      b.addEventListener('change', () => { const p = pers().find(x => x.nom === b.value); if (!p) return; const fo = ov.querySelector('[name=fonction]'), si = ov.querySelector('[name=site]'); if (!fo.value) fo.value = p.poste || ''; if (!si.value) si.value = p.lieu || ''; });
      dessine();
    } });
    if (!res) return null;
    L = L.filter(l => l.equipement);
    const row = { numero: res.numero, nature: res.nature, statut: res.statut, beneficiaire: res.beneficiaire, matricule: res.matricule, fonction: res.fonction, site: res.site, date_achat: res.date_achat || null, fournisseur: res.fournisseur, date_remise: res.date_remise || null, note: res.note, periodicite: res.periodicite || perDefaut(), lignes: JSON.stringify(L), montant: totalDe(L) || null };
    if (row.statut === 'À acheter') { /* pas encore remis */ } else if (!row.date_remise && (row.statut === 'Remis' || row.statut === 'Fiche signée')) row.date_remise = todayIso();
    if (r0) await S.update('epi_dotations', r0.id, row);
    else { const n = await S.insert('epi_dotations', Object.assign(row, { ordre: S.all('epi_dotations').length + 1 })); UI.highlight = { table: 'epi_dotations', id: n.id, scroll: true }; }
    UI.toast('Dotation EPI enregistrée', 'ok');
    App.render();
    return row;
  };

  // ---------- Fiche A4, comme le modèle de DC ----------
  const dt = d => d ? U.fmtDate(d) : '……… / ……… / …………';
  P.epiFicheHtml = function (r) {
    const L0 = lignesDe(r).filter(l => l && (l.equipement || l.qte));
    const L = L0.concat(Array.from({ length: Math.max(0, 5 - L0.length) }, () => ({ vide: true })));
    const nL = Math.max(1, L0.length);
    const coche = n => (r.nature === n ? '☒' : '☐') + ' ' + esc(n);
    return `<div class="epi-f">
      <div class="epi-logo"><img src="img/logo-dc.png" alt=""></div>
      <div class="epi-t">FICHE DE DOTATION DES ÉQUIPEMENTS DE PROTECTION INDIVIDUELLE (EPI)</div>
      ${r.numero ? `<div class="epi-num">N° ${esc(r.numero)}</div>` : ''}
      <h4>1. IDENTIFICATION DU BÉNÉFICIAIRE</h4>
      <table class="epi-id"><tr><th>Noms et prénoms</th><td colspan="3">${esc(r.beneficiaire || '')}</td></tr>
        <tr><th>Matricule</th><td>${esc(r.matricule || '')}</td><th>Fonction</th><td>${esc(r.fonction || '')}</td></tr>
        <tr><th>Site d’affectation</th><td>${esc(r.site || '')}</td><th></th><td></td></tr></table>
      <h4>2. NATURE DE LA DOTATION</h4>
      <div class="epi-nat">${NATURES.map(n => `<span>${coche(n)}</span>`).join('')}</div>
      <h4>3. ÉQUIPEMENTS REMIS</h4>
      <table class="epi-eq"><thead><tr><th>N°</th><th>Équipement de protection</th><th>Taille / Pointure</th><th>Qté</th><th>État<br>(N / U)</th><th>Date de remise</th></tr></thead>
        <tbody>${L.map((l, i) => `<tr><td class="c">${i + 1}</td><td>${esc(l.equipement || '')}</td><td class="c">${esc(l.taille || '')}</td><td class="c">${l.vide ? '' : String(U.num(l.qte) || 0).padStart(2, '0')}</td><td class="c">${l.vide ? '' : esc(l.etat || 'N')}</td>${i === 0 ? `<td class="c" rowspan="${nL}">${r.date_remise ? U.fmtDate(r.date_remise) : ''}</td>` : (i >= nL ? '<td></td>' : '')}</tr>`).join('')}</tbody></table>
      <p class="epi-pn">État : N = neuf, U = usagé en bon état.</p>
      <h4>4. ENGAGEMENT DU BÉNÉFICIAIRE</h4>
      <p>Je soussigné(e), bénéficiaire désigné(e) ci-dessus, reconnais avoir reçu les équipements listés en bon état et avoir été informé(e) de leur bon usage. Je m’engage à :</p>
      <ul class="epi-ul"><li>porter ces équipements pendant toute la durée de mon travail sur site ;</li><li>les entretenir et les garder en bon état ;</li></ul>
      <p class="epi-nb"><b><u>NB :</u></b> Tout manquement expose le bénéficiaire aux sanctions prévues par le règlement intérieur.</p>
      <p class="epi-fait">Fait à Douala le ${dt(r.date_remise)}</p>
      <h4>5. VISAS</h4>
      <table class="epi-vis"><tr><th>Le bénéficiaire</th><th>Le Superviseur</th><th>${esc(S.param('epi_visa3', 'L’Attaché de Direction'))}</th></tr><tr class="sp"><td></td><td></td><td></td></tr></table>
      <div class="epi-pied">Downstream Consulting S.A | Douala, Cameroun</div>
    </div>`;
  };
  P.epiImprimer = function (id) {
    const r = S.get('epi_dotations', id); if (!r) return;
    UI.printDoc('Fiche de dotation EPI · ' + (r.beneficiaire || ''), P.epiFicheHtml(r), true);
    const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print');
    const st = document.getElementById('printpage'); if (st) st.textContent = '@page { size: A4 portrait; margin: 12mm 14mm; } #printzone { width: auto; } #printzone .pbody { zoom: 1; }';
  };

  // ---------- Tableau et page ----------
  CFG.epi = () => ({
    id: 'epi_dotations', table: 'epi_dotations', title: 'Achats et dotations EPI',
    rows: () => S.all('epi_dotations').map(r => { const L = lignesDe(r); return { row: r, id: r.id, resume: resume(L), qte: qteDe(L) }; }).sort((a, b) => String(b.row.date_remise || b.row.date_achat || '').localeCompare(String(a.row.date_remise || a.row.date_achat || ''))),
    statusKey: o => o.row.statut, statusLabel: 'Tous les statuts', emptyText: 'Aucun achat d’EPI',
    canAdd: false,
    help: 'Un clic sur « Fiche » imprime la fiche de dotation A4 à faire signer. « Word » remplit la fiche Word vierge de DC avec les données du bénéficiaire (à imprimer depuis Word). « Modifier » ouvre la saisie des équipements. Le trombone garde la fiche signée.',
    columns: [
      { key: 'numero', label: 'N°', cellCls: 'nowrap strong' },
      { key: 'beneficiaire', label: 'Bénéficiaire', width: 170, cellCls: 'strong' },
      { key: 'fonction', label: 'Fonction', width: 120 },
      { key: 'site', label: 'Site', width: 100 },
      { key: 'nature', label: 'Nature', options: NATURES, width: 150 },
      { key: 'resume', label: 'Équipements', calc: true, width: 260, get: o => o.resume },
      { key: 'qte', label: 'Qté', calc: true, type: 'int', get: o => o.qte },
      { key: 'montant', label: 'Coût', type: 'money' },
      { key: 'fournisseur', label: 'Fournisseur', width: 130 },
      { key: 'date_achat', label: 'Acheté le', type: 'date' },
      { key: 'date_remise', label: 'Remis le', type: 'date' },
      { key: 'periodicite', label: 'Renouveler tous les', options: PERIODES.map(x => x[0]) },
      { key: 'statut', label: 'Statut', options: STATUTS, status: true },
      { key: 'note', label: 'Note', type: 'longtext', width: 160 }
    ],
    actions: [
      { label: 'Fiche', icon: 'printer', text: 'Fiche', title: 'Imprimer la fiche de dotation A4', run: o => P.epiImprimer(o.id) },
      { label: 'Fiche Word', icon: 'file-text', text: 'Word', title: 'Remplir la fiche Word de DC (modèle vierge) avec les données du bénéficiaire', run: o => P.epiWord && P.epiWord(o.id) },
      { label: 'Modifier', icon: 'pencil', text: 'Modifier', title: 'Modifier le bénéficiaire et les équipements', run: o => P.epiEditer(o.id) }
    ]
  });
  P.epi = function (el) {
    const cfg = CFG.epi();
    const R = S.all('epi_dotations'), an = todayIso().slice(0, 4);
    const RA = R.filter(r => String(r.date_remise || r.date_achat || '').startsWith(an));
    P.head(el, 'Achat EPI', 'Achats d’équipements de protection individuelle et fiches de dotation, sur le modèle DC (casque, chaussures, gants…).', [
      { label: '＋ Achat / dotation EPI', primary: true, run: () => P.epiEditer() },
      { label: 'Fiche vierge (A4)', run: () => { UI.printDoc('Fiche de dotation EPI', P.epiFicheHtml({ nature: '', lignes: JSON.stringify([{}, {}, {}, {}, {}]) }), true); const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print'); } },
      { label: 'Exporter (Excel)', run: () => G.Exporter && G.Exporter.grid(cfg, 'Achats EPI') }
    ]);
    P.section(el, 'kpis').innerHTML = [
      UI.kpi({ label: 'Dotations ' + an, value: RA.length, sub: new Set(RA.map(r => r.beneficiaire).filter(Boolean)).size + ' bénéficiaire(s)' }),
      UI.kpi({ label: 'EPI remis ' + an, value: RA.reduce((a, r) => a + qteDe(lignesDe(r)), 0), sub: 'pièces' }),
      UI.kpi({ label: 'Coût des EPI ' + an, value: U.fmtNum(U.sum(RA.map(r => r.montant))), sub: 'FCFA' }),
      UI.kpi({ label: 'Fiches à faire signer', value: R.filter(r => r.statut !== 'Fiche signée' && r.statut !== 'À acheter').length, sub: R.filter(r => r.statut === 'À acheter').length + ' achat(s) à faire', tone: R.some(r => r.statut === 'Remis' || r.statut === 'Acheté') ? 'orange' : 'green' })
    ].join('');
    UI.grid(P.section(el, ''), cfg);
  };
  // Menu : Finances et achats, après ACF
  for (const g of App.MENU) {
    const k = g.items.findIndex(i => i[0] === 'acf');
    if (k >= 0 && !g.items.some(i => i[0] === 'epi')) g.items.splice(k + 1, 0, ['epi', 'Achat EPI', 'hard-hat']);
  }
  const gF = (App.CREER || []).find(g => g[0] === 'Finances');
  if (gF) gF[1].push(['Achat / dotation EPI', 'hard-hat', () => { App.go('epi'); setTimeout(() => P.epiEditer(), 300); }]);
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = t => t === 'epi_dotations' ? 'Achats EPI' : n0(t); }
})(window);

// v1.10.1 : EPI automatisés : fiche par employé, historique, prochaine dotation, rappels dans les urgences, renouvellements préparés d'un clic
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U, S = G.S, L = G.L || G.Logic;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());
  const cle = n => String(n || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const fd = d => d === null || d === undefined ? '' : U.fmtDate(U.iso(d));
  const CHAQUE = { Semaine: 'chaque semaine', Mois: 'chaque mois', Trimestre: 'chaque trimestre', Semestre: 'chaque semestre', 'Année': 'chaque année' };
  const chaque = p => CHAQUE[p] || p;
  if (L.PARAMS) {
    const add = p => { if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
    add({ cle: 'epi_periodicite', libelle: 'EPI : renouveler par défaut tous les (Semaine, Mois, Trimestre, Semestre, Année)', def: 'Année', type: 'text', aide: 'Chaque dotation peut avoir sa propre périodicité' });
    add({ cle: 'epi_rappel', libelle: 'EPI : rappel dans les urgences à moins de (jours)', def: 30, type: 'number' });
  }
  // Une fiche par employé, avec toutes ses dotations
  P.epiEmployes = function (T) {
    T = T === undefined ? U.dn(todayIso()) : T;
    const rappel = S.paramNum('epi_rappel', 30);
    const M = new Map();
    for (const r of S.all('epi_dotations')) {
      if (!String(r.beneficiaire || '').trim()) continue;
      const k = cle(r.beneficiaire);
      if (!M.has(k)) M.set(k, { id: M.size + 1, key: k, nom: String(r.beneficiaire).trim(), dots: [] });
      M.get(k).dots.push(r);
    }
    return [...M.values()].map(e => {
      const date = r => U.dn(r.date_remise) ?? U.dn(r.date_achat);
      e.dots.sort((a, b) => (date(b) || 0) - (date(a) || 0) || b.id - a.id);
      const remises = e.dots.filter(r => r.statut !== 'À acheter' && date(r) !== null);
      e.prevues = e.dots.filter(r => r.statut === 'À acheter');
      const last = remises[0] || null, info = e.dots[0];
      e.last = last;
      e.matricule = (e.dots.find(r => r.matricule) || {}).matricule || '';
      e.fonction = info.fonction || ''; e.site = info.site || '';
      e.nb = remises.length;
      e.cout = U.sum(e.dots.map(r => r.montant));
      e.qte = U.sum(remises.map(r => P.epiQte(P.epiLignes(r))));
      e.derniere = last ? date(last) : null;
      e.periodicite = (last && last.periodicite) || P.epiPerDefaut();
      e.prochaine = last ? P.epiProchaine(e.derniere, e.periodicite) : null;
      e.jours = e.prochaine === null ? null : e.prochaine - T;
      e.statut = !last ? (e.prevues.length ? 'achat prévu' : 'à faire')
        : e.prevues.length ? 'achat prévu'
        : e.jours < 0 ? 'EN RETARD' : e.jours <= rappel ? 'bientôt' : 'à jour';
      return e;
    }).sort((a, b) => (a.prochaine ?? 9e9) - (b.prochaine ?? 9e9) || a.nom.localeCompare(b.nom));
  };
  // Rappels dans les urgences : prochaine dotation proche ou dépassée
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T, X) {
    if (ex0) ex0(C, ev, T, X);
    const E = P.epiEmployes(T);
    C.epiEmployes = E;
    for (const e of E) {
      if (e.statut === 'EN RETARD' || e.statut === 'bientôt') ev({ date: e.prochaine, quoi: 'EPI de ' + e.nom + ' à renouveler (dernière remise le ' + fd(e.derniere) + ', ' + chaque(e.periodicite) + ')', statut: e.statut, sujet: 'Achat EPI', page: 'epi', table: 'epi_dotations', rowId: e.last.id, ord: 138, bloc: 1 });
      else if (e.statut === 'achat prévu' && e.prochaine !== null && e.jours <= S.paramNum('epi_rappel', 30)) ev({ date: e.prochaine, quoi: 'Acheter et remettre les EPI de ' + e.nom + ' (renouvellement préparé)', statut: e.jours < 0 ? 'EN RETARD' : 'à faire', sujet: 'Achat EPI', page: 'epi', table: 'epi_dotations', rowId: e.prevues[0].id, ord: 138, bloc: 1 });
    }
  };
  // Renouveler : nouvelle dotation pré-remplie avec les mêmes équipements
  const preset = (e, statut) => {
    const L0 = e.last ? P.epiLignes(e.last) : [];
    return { beneficiaire: e.nom, matricule: e.matricule, fonction: e.fonction, site: e.site, nature: 'Renouvellement (usure)', statut, periodicite: e.periodicite,
      lignes: JSON.stringify(L0.map(l => Object.assign({}, l, { etat: 'N' }))), montant: L0.reduce((a, l) => a + (U.num(l.qte) || 0) * (U.num(l.pu) || 0), 0) || null };
  };
  P.epiRenouveler = e => P.epiEditer(null, preset(e, 'Acheté'));
  P.epiPreparer = async function () {
    const E = P.epiEmployes().filter(e => e.last && (e.statut === 'EN RETARD' || e.statut === 'bientôt'));
    if (!E.length) { UI.toast('Aucun renouvellement à préparer : tout le monde est à jour.', 'ok'); return; }
    const ok = await UI.modal('Préparer les renouvellements EPI', `<p>${E.length} employé(s) arrivent à la date de renouvellement. Une ligne « À acheter » va être créée pour chacun, avec les mêmes équipements que la dernière fois :</p><ul class="rap-l">${E.map(e => `<li><b>${esc(e.nom)}</b> · prochaine dotation le ${fd(e.prochaine)} · ${esc(P.epiResume(P.epiLignes(e.last)))}</li>`).join('')}</ul><p class="help">Après l’achat, ouvre la ligne avec « Modifier » et passe-la à « Remis » : la date de remise relance le compteur.</p>`, [{ label: 'Annuler', value: null }, { label: 'Préparer ' + E.length + ' achat(s)', value: 'go', primary: true }]);
    if (!ok) return;
    let n0 = S.all('epi_dotations').length;
    const y = todayIso().slice(0, 4);
    let k = Math.max(0, ...S.all('epi_dotations').filter(r => String(r.numero || '').startsWith('EPI-' + y + '-')).map(r => parseInt(String(r.numero).split('-')[2], 10) || 0));
    const rows = E.map(e => Object.assign(preset(e, 'À acheter'), { numero: 'EPI-' + y + '-' + String(++k).padStart(3, '0'), date_achat: null, date_remise: null, ordre: ++n0 }));
    await S.batchInsert('epi_dotations', rows);
    UI.toast(rows.length + ' achat(s) EPI préparé(s)', 'ok');
    App.render();
  };
  // Fiche d'un employé : identité, résumé et historique complet
  P.epiFicheEmploye = function (k) {
    const e = P.epiEmployes().find(x => x.key === k); if (!e) return;
    const html = P.epiHistHtml(e);
    UI.modal('Fiche EPI · ' + e.nom, html, [{ label: 'Fermer', value: null }, { label: 'Imprimer (A4)', value: 'print' }, { label: 'Renouveler', value: 'ren', primary: true }], { wide: true }).then(v => {
      if (v === 'print') { UI.printDoc('Fiche EPI · ' + e.nom, html, true); const z = document.getElementById('printzone'); if (z) z.classList.add('memo-print', 'epi-print'); }
      if (v === 'ren') P.epiRenouveler(e);
    });
  };
  P.epiHistHtml = e => `<div class="epi-emp">
      <div class="epi-emp-h"><div><div class="rap-k">Fiche EPI de l’employé</div><h2>${esc(e.nom)}</h2><div class="muted">${[e.matricule && 'Matricule ' + e.matricule, e.fonction, e.site].filter(Boolean).map(esc).join(' · ')}</div></div>${UI.chip(e.statut)}</div>
      <div class="epi-emp-k">
        <div><span>Dernière remise</span><b>${fd(e.derniere) || '-'}</b></div>
        <div><span>Renouvellement</span><b>${esc(chaque(e.periodicite))}</b></div>
        <div><span>Prochaine dotation</span><b>${fd(e.prochaine) || '-'}</b>${e.jours !== null ? `<small>${e.jours < 0 ? 'en retard de ' + (-e.jours) + ' j' : 'dans ' + e.jours + ' j'}</small>` : ''}</div>
        <div><span>Dotations</span><b>${e.nb}</b><small>${e.qte} pièce(s) · ${U.fmtNum(e.cout)} FCFA</small></div>
      </div>
      <h3>Historique</h3>
      <table class="rap-s"><thead><tr><th>Remis le</th><th>N°</th><th>Nature</th><th>Équipements</th><th class="num">Coût</th><th>Statut</th></tr></thead><tbody>
      ${e.dots.map(r => `<tr><td>${r.date_remise ? U.fmtDate(r.date_remise) : (r.date_achat ? 'acheté le ' + U.fmtDate(r.date_achat) : '-')}</td><td class="nowrap">${esc(r.numero || '')}</td><td>${esc(r.nature || '')}</td><td>${esc(P.epiResume(P.epiLignes(r)))}</td><td class="num">${r.montant ? U.fmtNum(r.montant) : ''}</td><td>${UI.chip(r.statut || '')}</td></tr>`).join('')}
      </tbody></table></div>`;

  CFG.epiEmployes = C => ({
    id: 'epi_employes', title: 'Fiches EPI par employé', rows: () => C.epiEmployes || P.epiEmployes(), statusKey: o => o.statut, statusLabel: 'Tous les états',
    canAdd: false, canDelete: false, emptyText: 'Aucun employé n’a encore reçu d’EPI',
    help: 'Un employé apparaît dès sa première dotation. La prochaine date vient de la dernière remise et de la périodicité. Clique sur « Fiche » pour voir tout son historique.',
    rowClass: o => (o.statut === 'EN RETARD' ? 'row-red' : ''),
    columns: [
      { key: 'nom', label: 'Employé', calc: true, width: 180, cellCls: 'strong', get: o => o.nom },
      { key: 'matricule', label: 'Matricule', calc: true, get: o => o.matricule },
      { key: 'fonction', label: 'Fonction', calc: true, width: 120, get: o => o.fonction },
      { key: 'site', label: 'Site', calc: true, get: o => o.site },
      { key: 'nb', label: 'Dotations', calc: true, type: 'int', get: o => o.nb },
      { key: 'derniere', label: 'Dernière remise', calc: true, get: o => fd(o.derniere) },
      { key: 'periodicite', label: 'Renouvellement', calc: true, get: o => chaque(o.periodicite) },
      { key: 'prochaine', label: 'Prochaine dotation', calc: true, get: o => fd(o.prochaine) },
      { key: 'jours', label: 'Jours restants', calc: true, type: 'int', get: o => o.jours },
      { key: 'statut', label: 'État', calc: true, status: true, get: o => o.statut },
      { key: 'cout', label: 'Coût total', calc: true, type: 'money', get: o => o.cout }
    ],
    actions: [
      { label: 'Fiche', icon: 'contact-round', text: 'Fiche', title: 'Fiche EPI et historique de l’employé', run: o => P.epiFicheEmploye(o.key) },
      { label: 'Renouveler', icon: 'refresh-cw', text: 'Renouveler', title: 'Nouvelle dotation avec les mêmes équipements', run: o => P.epiRenouveler(o) }
    ]
  });

  const epi0 = P.epi;
  P.epiTab = 'employes';
  P.epi = function (el, C) {
    epi0(el, C);
    const E = C.epiEmployes || P.epiEmployes();
    // Boutons en plus dans l'en-tête
    const hb = el.querySelector('.head-btns');
    if (hb) {
      const b = document.createElement('button'); b.className = 'btn'; b.innerHTML = UI.lu('refresh-cw') + ' Préparer les renouvellements'; b.onclick = () => P.epiPreparer(); hb.insertBefore(b, hb.children[1] || null);
    }
    // Carte « à renouveler » en tête des chiffres
    const k = el.querySelector('.kpis');
    if (k) k.insertAdjacentHTML('afterbegin', UI.kpi({ label: 'À renouveler', value: E.filter(e => e.statut === 'EN RETARD' || e.statut === 'bientôt').length, sub: E.filter(e => e.statut === 'EN RETARD').length + ' en retard · ' + E.length + ' employé(s) suivis', tone: E.some(e => e.statut === 'EN RETARD') ? 'red' : (E.some(e => e.statut === 'bientôt') ? 'orange' : 'green') }));
    // Deux onglets : par employé et achats
    const grid = el.querySelector('.grid-wrap[data-grid="epi_dotations"]');
    const host = grid ? grid.closest('.section') : null;
    const bar = document.createElement('div'); bar.className = 'tabs';
    bar.innerHTML = [['employes', 'Par employé (' + E.length + ')'], ['achats', 'Achats et dotations (' + S.all('epi_dotations').length + ')']].map(([id, l]) => `<button class="tab ${P.epiTab === id ? 'on' : ''}" data-tab="${id}">${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.epiTab = b.dataset.tab; App.render(); });
    if (host && host.parentNode) {
      host.parentNode.insertBefore(bar, host);
      if (P.epiTab === 'employes') { const d = document.createElement('div'); host.replaceWith(d); UI.grid(d, CFG.epiEmployes(C)); }
    }
  };
})(window);

// v1.10.4 : premier lancement : créer d'abord le compte administrateur (style écran de connexion), puis la clé de secours, puis les utilisateurs
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, API = G.API, S = G.S;
  const esc = U.esc;
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  const COURANTS = ['123456', '1234567', '12345678', '123456789', '1234567890', 'azerty', 'azertyuiop', 'qwerty', 'password', 'motdepasse', 'mot de passe', '000000', '00000000', '111111', '11111111', 'abc123', 'admin', 'administrateur', 'bonjour', 'soleil', 'douala', 'cameroun', 'downstream', 'iloveyou', '654321', '987654321'];
  // Force du mot de passe : la longueur compte le plus (recommandation NIST SP 800-63B)
  const force = (pw, nom) => {
    const p = String(pw || ''), low = p.toLowerCase();
    if (!p) return { n: 0, t: '' };
    if (/^\d{4,7}$/.test(p)) {
      if (/^(\d)\1+$/.test(p) || '0123456789012'.includes(p) || '9876543210987'.includes(p)) return { n: 2, t: 'Code simple accepté : à garder secret' };
      return { n: 2, t: 'Code à ' + p.length + ' chiffres : à garder secret' };
    }
    if (p.length < 8) return { n: 1, t: 'Trop court : 8 caractères, ou un code de 4 chiffres' };
    if (COURANTS.includes(low) || (nom && low.includes(String(nom).trim().toLowerCase()) && String(nom).trim().length > 2)) return { n: 1, t: 'Trop facile à deviner' };
    let n = 2 + (p.length >= 12 ? 1 : 0) + ([/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter(r => r.test(p)).length >= 3 ? 1 : 0);
    return { n, t: ['', '', 'Correct', 'Bon', 'Très bon'][n] };
  };
  const pwF = (name, label, ac) => `<label class="lg-f"><span>${label}</span><div class="lg-in">${UI.lu('lock-keyhole')}<input type="password" name="${name}" autocomplete="${ac}" required><button type="button" class="lg-eye" tabindex="-1" title="Afficher ou masquer">${UI.lu('eye')}</button></div></label>`;
  const ETAPES = [['Compte administrateur', 'Le seul qui gère les comptes'], ['Clé de secours', 'Si le mot de passe est oublié'], ['Utilisateurs', 'Facultatif, ajoutés par l’admin'], ['Terminé', 'Résumé et ouverture']];
  const steps = n => `<div class="su-pc">Étape ${Math.min(n, 4)} sur 4</div>`;
  const sideSteps = n => `<ol class="su-vsteps">${ETAPES.map((l, i) => `<li class="${i + 1 < n ? 'ok' : i + 1 === n ? 'on' : ''}"><b>${i + 1 < n ? UI.lu('check') : i + 1}</b><div><span>${l[0]}</span><small>${l[1]}</small></div></li>`).join('')}</ol>`;

  function setupScreen() {
    return new Promise(resolve => {
      const ov = document.createElement('div');
      ov.id = 'login';
      ov.className = 'setup';
      ov.innerHTML = `${P.lgDecor ? P.lgDecor() : '<div class="lg-bg"></div>'}
        <div class="lg-center"><div class="lg-card su-card su-shell">
          <aside class="su-side">
            <div class="su-brand"><img src="img/logo-dc.png" alt="Downstream Consulting S.A."></div>
            <div class="su-app"><b>SUIVI</b><span>ATTACHÉ(E) DE DIRECTION</span></div>
            <p class="su-lead">Première ouverture : on prépare le logiciel en quelques minutes.</p>
            <div class="su-side-steps"></div>
            <div class="su-sec">${UI.lu('shield-check')}<span>Données chiffrées sur ce poste. Les mots de passe ne sont jamais enregistrés en clair.</span></div>
          </aside>
          <section class="su-main"><div class="su-body"></div></section>
        </div><div class="lg-foot su-foot">Kaya Aliou, 2026 · SUIVI ATTACHÉ(E) DE DIRECTION · v${esc(App.VERSION || '')}</div></div>`;
      document.body.appendChild(ov);
      document.body.classList.add('locked');
      const body = ov.querySelector('.su-body');
      const side = ov.querySelector('.su-side-steps');
      const etat = n => { side.innerHTML = sideSteps(n); body.parentElement.scrollTop = 0; };
      const card = ov.querySelector('.lg-card');
      let admin = null, code = null, mdpAdmin = null;
      const users = [];
      const eyes = () => ov.querySelectorAll('.lg-eye').forEach(b => b.onclick = () => { const i = b.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; b.innerHTML = UI.lu(i.type === 'password' ? 'eye' : 'eye-off'); });
      const fail = (f, msg) => { const e = f.querySelector('.lg-err'); e.textContent = msg; e.hidden = false; card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); };
      const busy = (f, on) => { const s = f.querySelector('.lg-spin'); if (s) s.hidden = !on; f.querySelectorAll('button').forEach(b => { b.disabled = on; }); };

      // Étape 1 : compte administrateur
      const etape1 = () => {
        etat(1);
        body.innerHTML = `${steps(1)}<form class="lg-form su-form" autocomplete="off" novalidate>
          <h1>Bienvenue</h1><p class="muted">Avant d’ouvrir le logiciel, crée le compte administrateur. Il protège la base par un mot de passe et chiffre les données.</p>
          <label class="lg-f"><span>Nom de l’administrateur</span><div class="lg-in">${UI.lu('user')}<input type="text" name="name" placeholder="ex. Ton nom" autocomplete="username" required></div></label>
          ${pwF('p1', 'Mot de passe', 'new-password')}
          <div class="su-meter" data-n="0"><i></i><i></i><i></i><i></i><span></span></div>
          ${pwF('p2', 'Répète le mot de passe', 'new-password')}
          <p class="su-hint">${UI.lu('info')} 8 caractères au moins, ou un code de 4 chiffres. Une phrase facile à retenir est plus sûre qu’un code.</p>
          <div class="lg-caps" hidden>${UI.lu('triangle-alert')} Majuscules activées</div>
          <div class="lg-err" hidden></div>
          <button class="lg-btn" type="submit"><span class="lg-spin" hidden></span><span class="lg-bt">${UI.lu('shield-check')} Créer le compte administrateur</span></button>
          <button type="button" class="lg-link" data-skip>Utiliser sans compte pour l’instant (créer plus tard)</button>
        </form>`;
        eyes();
        body.querySelector('[data-skip]').onclick = () => {
          ov.classList.add('out'); document.body.classList.remove('locked'); setTimeout(() => ov.remove(), 250);
          App.session = { secured: false };
          resolve({ ok: true, skipped: true });
          setTimeout(() => UI.toast('Sans compte : la base n’est pas protégée. Crée le compte quand tu veux dans « Utilisateurs et sécurité ».'), 1500);
        };
        const f = body.querySelector('form'), m = f.querySelector('.su-meter');
        const maj = () => { const r = force(f.p1.value, f.name.value); m.dataset.n = r.n; m.querySelector('span').textContent = r.t; };
        f.p1.oninput = maj; f.name.oninput = maj;
        f.addEventListener('keyup', e => { if (e.getModifierState) f.querySelector('.lg-caps').hidden = !e.getModifierState('CapsLock'); });
        setTimeout(() => f.name.focus(), 50);
        f.onsubmit = async e => {
          e.preventDefault(); f.querySelector('.lg-err').hidden = true;
          const name = f.name.value.trim(), p1 = f.p1.value;
          if (!name) return fail(f, 'Tape le nom de l’administrateur.');
          const r = force(p1, name);
          if (r.n < 2) return fail(f, r.t + '.');
          if (p1 !== f.p2.value) return fail(f, 'Les deux mots de passe ne sont pas pareils.');
          busy(f, true);
          try {
            const res = await API.call({ op: 'secure', name, password: p1 });
            admin = res.user || name; code = res.code; mdpAdmin = p1;
            lsSet('tdb_dernier_utilisateur', admin);
            etape2();
          } catch (err) { busy(f, false); fail(f, err.message || String(err)); }
        };
      };

      // Étape 2 : clé de secours, à noter avant de continuer
      const etape2 = () => {
        etat(2);
        body.innerHTML = `${steps(2)}<form class="lg-form su-form">
          <h1>Ta clé de secours</h1><p class="muted">Si le mot de passe de l’administrateur est oublié, cette clé est le seul moyen d’ouvrir le logiciel. Note-la ou imprime-la, et garde-la sous clé.</p>
          <div class="su-code">${esc(code)}</div>
          <div class="su-btns"><button type="button" class="btn" data-copy>${UI.lu('copy')} Copier</button><button type="button" class="btn" data-print>${UI.lu('printer')} Imprimer</button></div>
          <label class="su-check"><input type="checkbox" name="noted"> J’ai noté ou imprimé ma clé de secours</label>
          <div class="lg-err" hidden></div>
          <button class="lg-btn" type="submit"><span class="lg-bt">Continuer ${UI.lu('arrow-right')}</span></button>
        </form>`;
        const f = body.querySelector('form');
        f.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(code); UI.toast('Clé copiée', 'ok'); } catch (e) { UI.toast('Copie impossible : note la clé à la main', 'err'); } };
        f.querySelector('[data-print]').onclick = () => UI.printDoc('Clé de secours · SUIVI ATTACHÉ(E) DE DIRECTION', `<p>Clé de secours du logiciel SUIVI ATTACHÉ(E) DE DIRECTION, créée le ${U.fmtDate(U.iso(U.todayReal()))} pour l’administrateur ${esc(admin)}.</p><p style="font:600 22px Consolas,monospace;letter-spacing:2px;border:2px solid #000;padding:14px;text-align:center">${esc(code)}</p><p>Elle remplace le mot de passe de l’administrateur s’il est oublié (écran de connexion, « Mot de passe oublié »). À garder sous clé.</p>`, true);
        f.onsubmit = e => { e.preventDefault(); if (!f.noted.checked) return fail(f, 'Coche la case quand la clé est notée.'); etape3(); };
      };

      // Étape 3 : utilisateurs (facultatif)
      const etape3 = () => {
        etat(3);
        body.innerHTML = `${steps(3)}<form class="lg-form su-form" autocomplete="off" novalidate>
          <h1>Les utilisateurs</h1><p class="muted">Ajoute les personnes qui utiliseront le logiciel sur ce poste. Ensuite, seul un administrateur pourra en ajouter, dans « Utilisateurs et sécurité ».</p>
          <ul class="su-users"><li class="me">${UI.lu('user-cog')}<b>${esc(admin)}</b><span>administrateur</span></li>${users.map(u => `<li>${UI.lu(u.role === 'admin' ? 'user-cog' : 'user')}<b>${esc(u.name)}</b><span>${u.role === 'admin' ? 'administrateur' : 'utilisateur'}</span></li>`).join('')}</ul>
          <div class="su-add">
            <div class="su-row"><label class="lg-f"><span>Nom de l’utilisateur</span><div class="lg-in">${UI.lu('user')}<input type="text" name="uname" placeholder="ex. Assistante" autocomplete="off"></div></label>
            <label class="lg-f"><span>Rôle</span><div class="lg-in">${UI.lu('badge-check')}<select name="urole"><option value="utilisateur">Utilisateur</option><option value="admin">Administrateur</option></select></div></label></div>
            ${pwF('up1', 'Mot de passe de cet utilisateur', 'new-password')}
            <button type="button" class="btn su-addbtn" data-add>${UI.lu('user-plus')} Ajouter cet utilisateur</button>
          </div>
          <div class="lg-err" hidden></div>
          <button class="lg-btn" type="submit"><span class="lg-spin" hidden></span><span class="lg-bt">${users.length ? 'Continuer' : 'Passer cette étape'} ${UI.lu('arrow-right')}</span></button>
        </form>`;
        eyes();
        const f = body.querySelector('form');
        setTimeout(() => f.uname.focus(), 50);
        const ajouter = async () => {
          f.querySelector('.lg-err').hidden = true;
          const name = f.uname.value.trim(), pw = f.up1.value, role = f.urole.value;
          if (!name) return fail(f, 'Tape le nom de l’utilisateur.');
          if (name.toLowerCase() === admin.toLowerCase() || users.some(u => u.name.toLowerCase() === name.toLowerCase())) return fail(f, 'Ce nom existe déjà.');
          const r = force(pw, name); if (r.n < 2) return fail(f, 'Mot de passe : ' + r.t.toLowerCase() + '.');
          busy(f, true);
          const save = () => API.call({ op: 'userSave', name, role, actif: true, password: pw, oldName: '' });
          try {
            try { await save(); }
            catch (err) { if (!/administrateur/i.test(err.message || '')) throw err; await API.call({ op: 'adminCheck', name: admin, password: mdpAdmin }); await save(); }
            users.push({ name, role });
            UI.toast('Utilisateur « ' + name + ' » créé', 'ok');
            etape3();
          } catch (err) { busy(f, false); fail(f, err.message || String(err)); }
        };
        f.querySelector('[data-add]').onclick = ajouter;
        f.onsubmit = e => {
          e.preventDefault();
          // Entrée dans le bloc « ajouter » : on ajoute ; sinon on ouvre le logiciel
          if (f.uname.value.trim() && document.activeElement && document.activeElement.closest('.su-add')) return ajouter();
          if (f.uname.value.trim() && f.up1.value) return fail(f, 'Clique sur « Ajouter cet utilisateur », ou vide le nom pour ouvrir le logiciel.');
          mdpAdmin = null;
          etape4();
        };
      };

      // Étape 4 : résumé, puis ouverture
      const etape4 = () => {
        etat(4);
        body.innerHTML = `${steps(4)}<form class="lg-form su-form">
          <div class="su-ok">${UI.lu('circle-check')}</div>
          <h1>Tout est prêt</h1><p class="muted">Le logiciel est protégé. Voici ce qui a été mis en place.</p>
          <ul class="su-recap">
            <li>${UI.lu('user-cog')}<span>Administrateur</span><b>${esc(admin)}</b></li>
            <li>${UI.lu('key-round')}<span>Clé de secours</span><b>notée</b></li>
            <li>${UI.lu('users')}<span>Utilisateurs ajoutés</span><b>${users.length ? users.map(u => esc(u.name)).join(', ') : 'aucun pour l’instant'}</b></li>
            <li>${UI.lu('lock')}<span>Verrouillage auto</span><b>après ${S.paramNum('verrou_minutes', 10) || 10} min sans activité</b></li>
          </ul>
          <div class="su-theme"><b>${UI.lu('palette')} Choisis l’apparence <button type="button" class="btn su-skip" data-sthskip title="Garder Ardoise et turquoise et ouvrir le logiciel">Passer ›</button></b><span class="muted">Tu pourras la changer à tout moment avec le bouton palette en haut.</span>
            <div class="su-th">${(App.THEMES ? App.THEMES() : []).map(([v, l, d]) => `<button type="button" class="su-thb ${v === ((App.apparence && App.apparence().theme) || 'net') ? 'on' : ''}" data-sth="${v}" title="${esc(d || '')}"><i class="sw sw-${v}"><em></em><em></em><em></em></i><span>${esc(l)}</span></button>`).join('')}</div></div>
          <p class="su-hint">${UI.lu('info')} Seul un administrateur peut ajouter ou modifier des utilisateurs, dans « Système › Utilisateurs et sécurité ».</p>
          <button class="lg-btn" type="submit"><span class="lg-bt">${UI.lu('log-in')} Ouvrir le logiciel</span></button>
        </form>`;
        const f = body.querySelector('form');
        setTimeout(() => f.querySelector('.lg-btn').focus(), 50);
        // Choix de l’apparence dès la première ouverture (10/11 21h16), appliqué tout de suite
        const sk = f.querySelector('[data-sthskip]'); if (sk) sk.onclick = () => { if (App.appliquerApparence) App.appliquerApparence(Object.assign(App.apparence ? App.apparence() : {}, { theme: 'net' })); f.requestSubmit ? f.requestSubmit() : f.querySelector('.lg-btn').click(); };
        f.querySelectorAll('[data-sth]').forEach(b => b.onclick = () => { f.querySelectorAll('[data-sth]').forEach(x => x.classList.toggle('on', x === b)); if (App.appliquerApparence) App.appliquerApparence(Object.assign(App.apparence ? App.apparence() : {}, { theme: b.dataset.sth })); });
        f.onsubmit = e => {
          e.preventDefault();
          ov.classList.add('out'); document.body.classList.remove('locked'); setTimeout(() => ov.remove(), 250);
          App.session = { secured: true, user: admin, role: 'admin' };
          resolve({ ok: true, user: admin, role: 'admin' });
        };
      };
      etape1();
    });
  }
  App.setupScreen = setupScreen;
  const gate0 = App.authGate;
  App.authGate = async function () {
    let st = null;
    try { st = await API.call({ op: 'authState' }); } catch (e) { st = null; }
    if (st && !st.secured) { await setupScreen(); return; }
    return gate0.apply(this, arguments);
  };
})(window);

// v1.10.4 : apparence (thème, menu réduit, densité des tableaux) et fil d’Ariane dans l’en-tête des pages
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U;
  const esc = U.esc;
  const CLE = 'tdb_apparence';
  const DEF = { theme: 'fable', menu: 'large', densite: 'confortable' }; // « Downstream moderne » par défaut depuis le 13/11 ; // Ardoise et turquoise par défaut à l’installation (10/11 21h15)
  const lire = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(CLE) || '{}')); } catch (e) { return Object.assign({}, DEF); } };
  const ecrire = a => { try { localStorage.setItem(CLE, JSON.stringify(a)); } catch (e) { } };
  const appliquer = a => {
    const h = document.documentElement;
    h.classList.toggle('theme-dc', a.theme === 'dc' || a.theme === 'dcc' || a.theme === 'max');
    h.classList.toggle('theme-contraste', a.theme === 'dcc' || a.theme === 'max');
    h.classList.toggle('theme-max', a.theme === 'max');
    h.classList.toggle('theme-marine', a.theme === 'marine');
    h.classList.toggle('theme-dcl', a.theme === 'dcl');
    h.classList.toggle('theme-net', a.theme === 'net' || a.theme === 'fable'); // « Downstream moderne » part du thème net et le redessine
    h.classList.toggle('theme-fable', a.theme === 'fable');
    h.classList.toggle('side-mini', a.menu === 'reduit');
    h.classList.toggle('dens-compact', a.densite === 'compact');
  };
  App.apparence = lire;
  App.THEMES = () => CHOIX[0][2];
  App.appliquerApparence = a => { const n = Object.assign({}, DEF, a || {}); ecrire(n); appliquer(n); };
  appliquer(lire());

  const CHOIX = [
    ['theme', 'Couleurs', [['fable', 'Downstream moderne', 'Gris graphite et rouge DC, cartes nettes, lignes fines et bien visibles, boutons clairs'], ['net', 'Ardoise et turquoise', 'Nouveau design très lisible : tous les traits marqués, texte plus grand, en-têtes foncés'], ['dcc', 'Downstream contrasté', 'Gris foncé et rouge DC, textes plus nets'], ['max', 'Très contrasté', 'Noir sur blanc, cadres épais : en cas de besoin (écran peu lisible, forte lumière)'], ['dcl', 'Downstream lignes marquées', 'Gris foncé et rouge DC, lignes des tableaux, cadres et séparations très visibles'], ['marine', 'Bleu marine contrasté', 'Bleu marine foncé, cadres et séparations bien marqués'], ['dc', 'Downstream', 'Gris et rouge officiels DC'], ['bleu', 'Bleu marine', 'Les couleurs d’avant']]],
    ['menu', 'Menu de gauche', [['large', 'Large', 'Icônes et noms'], ['reduit', 'Réduit', 'Icônes seules, plus de place pour les tableaux']]],
    ['densite', 'Tableaux', [['confortable', 'Confortable', 'Lignes aérées, plus faciles à lire'], ['compact', 'Compact', 'Plus de lignes à l’écran']]]
  ];
  function panneau(btn) {
    const old = document.getElementById('appar'); if (old) { old.remove(); return; }
    const a = lire();
    const d = document.createElement('div');
    d.id = 'appar'; d.className = 'appar';
    d.innerHTML = `<div class="appar-h">${UI.lu('palette')}<b>Apparence</b><button class="icon-btn" data-x title="Fermer">✕</button></div>` + CHOIX.map(([k, t, opts]) => `<div class="appar-g"><span>${t}</span><div class="appar-o">${opts.filter(o => k !== 'theme' || o[0] === a[k] || !(App.themesMasques ? App.themesMasques() : []).includes(o[0])).map(([v, l, s]) => `<button class="${a[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}" title="${esc(s)}"><i class="sw sw-${k}-${v}"></i><b>${l}</b><small>${s}</small></button>`).join('')}</div></div>`).join('');
    document.body.appendChild(d);
    const r = btn.getBoundingClientRect();
    d.style.top = (r.bottom + 8) + 'px'; d.style.right = Math.max(8, innerWidth - r.right) + 'px';
    d.querySelector('[data-x]').onclick = () => d.remove();
    d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const n = lire(); n[b.dataset.k] = b.dataset.v; ecrire(n); appliquer(n);
      d.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('on', x === b));
    });
    setTimeout(() => document.addEventListener('mousedown', function f(e) { if (!d.contains(e.target) && e.target !== btn && !btn.contains(e.target)) { d.remove(); document.removeEventListener('mousedown', f); } }), 0);
  }
  function boutons() {
    const top = document.getElementById('top'), kb = document.getElementById('kbbtn');
    if (top && kb && !document.getElementById('apparbtn')) {
      const b = document.createElement('button');
      b.id = 'apparbtn'; b.className = 'zbtn'; b.title = 'Apparence : couleurs, menu, tableaux';
      b.innerHTML = UI.lu('palette');
      b.onclick = () => panneau(b);
      top.insertBefore(b, kb);
    }
    const side = document.getElementById('side');
    if (side && !document.getElementById('sidetog')) {
      const t = document.createElement('button');
      t.id = 'sidetog'; t.className = 'side-tog';
      const maj = () => { const m = lire().menu === 'reduit'; t.innerHTML = UI.lu(m ? 'panel-left-open' : 'panel-left-close') + `<span>${m ? 'Agrandir le menu' : 'Réduire le menu'}</span>`; t.title = m ? 'Agrandir le menu' : 'Réduire le menu'; };
      t.onclick = () => { const n = lire(); n.menu = n.menu === 'reduit' ? 'large' : 'reduit'; ecrire(n); appliquer(n); maj(); };
      maj();
      side.insertBefore(t, side.querySelector('.side-foot'));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boutons); else boutons();

  // Fil d’Ariane : « Groupe › Page » au-dessus du titre
  const head0 = P.head;
  P.head = function (el, title) {
    const h = head0.apply(this, arguments);
    try {
      const g = App.MENU.find(x => x.group && x.items.some(i => i[0] === App.page));
      const h1 = h.querySelector('h1');
      if (g && h1 && !h.querySelector('.crumb')) {
        const c = document.createElement('div');
        c.className = 'crumb';
        c.innerHTML = `<a href="#/accueil">Accueil</a><span>›</span>${esc(g.group)}${g.group !== title ? `<span>›</span><b>${esc(App.title(App.page))}</b>` : ''}`;
        h1.parentElement.insertBefore(c, h1);
      }
    } catch (e) { }
    return h;
  };
})(window);

// v1.10.5 : couleurs des nouveaux statuts (budget, réunions, sinistres)
(function (G) {
  const UI = G.UI, t0 = UI.tone;
  const M = { 'DÉPASSÉ': 'red', 'à surveiller': 'orange', 'trop rapide': 'orange', 'OK': 'green', 'Prévue': 'blue', 'Tenue': 'orange', 'CR rédigé': 'green', 'CR diffusé': 'green', 'Annulée': 'grey', 'Abandonnée': 'grey', 'En cours': 'orange', 'Fait': 'green', 'À déclarer': 'red', 'Déclaré': 'orange', 'Réglé': 'green', 'Clos': 'grey' };
  UI.tone = s => (s in M ? M[s] : t0(s));
})(window);

// v1.10.6 : dépenses de garage et d'entretien (par garage, par véhicule et type de travaux, par mois)
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const MOIS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const fm = v => v ? U.fmtNum(v) : '';
  const barre = (v, max) => `<div class="gar-bar"><i style="width:${max ? Math.round(v / max * 100) : 0}%"></i></div>`;
  P.garAn = null;
  P.garageHtml = function (an) {
    const R = S.all('entretien').filter(r => String(r.date || '').startsWith(String(an)));
    const total = U.sum(R.map(r => r.montant));
    const nom = x => String(x || '').trim() || 'Garage non indiqué';
    // Par garage
    const G1 = new Map();
    for (const r of R) { const k = nom(r.garage); const g = G1.get(k) || { n: 0, m: 0, last: '' }; g.n++; g.m += U.n0(r.montant); if (String(r.date) > g.last) g.last = r.date; G1.set(k, g); }
    const gar = [...G1.entries()].sort((a, b) => b[1].m - a[1].m);
    // Par véhicule et type
    const types = [...new Set(R.map(r => r.type || 'Autre'))].sort();
    const V = new Map();
    for (const r of R) { const k = r.vehicule || 'Véhicule non indiqué'; const v = V.get(k) || { t: {}, m: 0, n: 0 }; const t = r.type || 'Autre'; v.t[t] = (v.t[t] || 0) + U.n0(r.montant); v.m += U.n0(r.montant); v.n++; V.set(k, v); }
    const veh = [...V.entries()].sort((a, b) => b[1].m - a[1].m);
    // Par mois
    const M = MOIS.map((l, i) => { const mm = an + '-' + String(i + 1).padStart(2, '0'); const L = R.filter(r => String(r.date).startsWith(mm)); return { l, m: U.sum(L.map(r => r.montant)), n: L.length }; });
    const maxG = Math.max(0, ...gar.map(g => g[1].m)), maxV = Math.max(0, ...veh.map(v => v[1].m)), maxM = Math.max(0, ...M.map(m => m.m));
    const top = gar[0];
    return `<div class="gar">
      <div class="gar-sum"><div><span>Dépensé en ${an}</span><b>${U.fmtNum(total)} FCFA</b></div><div><span>Interventions</span><b>${R.length}</b></div><div><span>Coût moyen</span><b>${R.length ? U.fmtNum(Math.round(total / R.length)) + ' FCFA' : '—'}</b></div><div><span>Garage le plus utilisé</span><b>${top ? esc(top[0]) : '—'}</b></div></div>
      <div class="gar-cols">
        <div class="card"><h2>Par garage</h2><table class="evlist"><thead><tr><th>Garage</th><th class="num">Interv.</th><th class="num">Total (FCFA)</th><th class="num">Part</th><th style="width:30%"></th><th>Dernière visite</th></tr></thead><tbody>${gar.length ? gar.map(([k, g]) => `<tr><td><b>${esc(k)}</b></td><td class="num">${g.n}</td><td class="num">${fm(g.m)}</td><td class="num">${total ? Math.round(g.m / total * 100) + ' %' : ''}</td><td>${barre(g.m, maxG)}</td><td>${g.last ? U.fmtDate(g.last) : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">Aucun entretien noté cette année.</td></tr>'}</tbody></table></div>
        <div class="card"><h2>Par mois</h2><table class="evlist"><thead><tr><th>Mois</th><th class="num">Interv.</th><th class="num">Total (FCFA)</th><th style="width:45%"></th></tr></thead><tbody>${M.map(m => `<tr><td>${m.l}</td><td class="num">${m.n || ''}</td><td class="num">${fm(m.m)}</td><td>${barre(m.m, maxM)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="num">${R.length}</td><td class="num">${U.fmtNum(total)}</td><td></td></tr></tbody></table></div>
      </div>
      <div class="card"><h2>Par véhicule et type de travaux</h2><table class="evlist"><thead><tr><th>Véhicule</th>${types.map(t => `<th class="num">${esc(t)}</th>`).join('')}<th class="num">Total (FCFA)</th><th style="width:22%"></th></tr></thead><tbody>${veh.length ? veh.map(([k, v]) => `<tr><td><b>${esc(k)}</b></td>${types.map(t => `<td class="num">${fm(v.t[t])}</td>`).join('')}<td class="num"><b>${fm(v.m)}</b></td><td>${barre(v.m, maxV)}</td></tr>`).join('') : `<tr><td colspan="${types.length + 3}" class="muted">Aucun entretien noté cette année.</td></tr>`}
        ${veh.length ? `<tr class="tot"><td>Total</td>${types.map(t => `<td class="num">${fm(U.sum(R.filter(r => (r.type || 'Autre') === t).map(r => r.montant)))}</td>`).join('')}<td class="num">${U.fmtNum(total)}</td><td></td></tr>` : ''}</tbody></table>
      <p class="help">Chaque ligne de l’onglet « Entretien » compte : date, véhicule, type, garage et montant. Les travaux et pièces se notent dans la colonne « Travaux, pièces ».</p></div>
    </div>`;
  };
  const carb0 = P.carburant;
  if (carb0) P.carburant = function (el, C) {
    const garage = P.carbTab === 'garage';
    if (garage) P.carbTab = 'synthese';
    carb0.apply(this, arguments);
    if (garage) P.carbTab = 'garage';
    const bar = el.querySelector('.section.tabs');
    if (!bar) return;
    const nb = S.all('entretien').filter(r => String(r.date || '').startsWith(String(U.ymd(U.todayReal()).y))).length;
    const b = document.createElement('button');
    b.className = 'tab' + (garage ? ' on' : ''); b.dataset.tab = 'garage'; b.textContent = 'Dépenses garage (' + nb + ')';
    b.onclick = () => { P.carbTab = 'garage'; App.render(); };
    bar.appendChild(b);
    if (!garage) return;
    bar.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === 'garage'));
    const box = el.querySelector('.section.tab-body');
    const anC = U.ymd(U.todayReal()).y, an = P.garAn || anC;
    const ans = [...new Set(S.all('entretien').map(r => Number(String(r.date || '').slice(0, 4))).filter(Boolean).concat([anC]))].sort((a, b) => b - a);
    box.innerHTML = `<div class="toolbar"><label>Année : <select data-an>${ans.map(a => `<option ${a === an ? 'selected' : ''}>${a}</option>`).join('')}</select></label><span class="grow"></span><button class="btn" data-ent>${UI.lu('plus')} Noter un entretien</button><button class="btn" data-pr>${UI.lu('printer')} Imprimer</button></div><div data-gar>${P.garageHtml(an)}</div>`;
    box.querySelector('[data-an]').onchange = e => { P.garAn = Number(e.target.value); App.render(); };
    box.querySelector('[data-ent]').onclick = () => { P.carbTab = 'entretien'; App.render(); setTimeout(() => { const a = document.querySelector('.grid-wrap[data-grid="entretien"] [data-add]'); if (a) a.click(); }, 200); };
    box.querySelector('[data-pr]').onclick = () => UI.printNode ? UI.printNode('Dépenses garage et entretien ' + an, box.querySelector('[data-gar]')) : window.print();
  };
})(window);

// v1.10.8 : dépenses de garage visibles depuis le Parc automobile, et liées à chaque véhicule
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  const anC = () => U.ymd(U.todayReal()).y;
  const fm = v => v ? U.fmtNum(v) : '';
  const meme = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const depAn = (nom, an) => U.sum(S.all('entretien').filter(r => meme(r.vehicule, nom) && String(r.date || '').startsWith(String(an))).map(r => r.montant));
  // Fenêtre « Dépenses garage » (tous les véhicules)
  P.garageFenetre = function () {
    const ans = [...new Set(S.all('entretien').map(r => Number(String(r.date || '').slice(0, 4))).filter(Boolean).concat([anC()]))].sort((a, b) => b - a);
    UI.modal('Dépenses garage et entretien', `<div class="toolbar"><label>Année : <select data-an>${ans.map(a => `<option>${a}</option>`).join('')}</select></label><span class="grow"></span><button class="btn" data-pr>${UI.lu('printer')} Imprimer</button></div><div data-gar>${P.garageHtml(ans[0])}</div>`, [{ label: 'Fermer', value: null }], {
      wide: true, onOpen: ov => {
        const z = ov.querySelector('[data-gar]');
        ov.querySelector('[data-an]').onchange = e => { z.innerHTML = P.garageHtml(Number(e.target.value)); };
        ov.querySelector('[data-pr]').onclick = () => UI.printNode('Dépenses garage et entretien ' + ov.querySelector('[data-an]').value, z);
      }
    });
  };
  // Fiche des dépenses d'un véhicule
  P.vehDepenses = function (nom) {
    const E = S.all('entretien').filter(r => meme(r.vehicule, nom)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const Cb = S.all('carburant').filter(r => meme(r.vehicule, nom));
    const ans = [...new Set(E.map(r => String(r.date || '').slice(0, 4)).concat(Cb.map(r => String(r.date || '').slice(0, 4))).filter(Boolean).concat([String(anC())]))].sort().reverse();
    const parAn = ans.map(a => { const e = E.filter(r => String(r.date || '').startsWith(a)), c = Cb.filter(r => String(r.date || '').startsWith(a)); return { a, ent: U.sum(e.map(r => r.montant)), n: e.length, carb: U.sum(c.map(r => r.montant)) }; });
    const ch = S.all('personnel').filter(p => String(p.vehicule || '').split(/\s*;\s*/).some(x => meme(x, nom))).map(p => p.nom).join(', ');
    const html = `<div class="vd">
      <div class="gar-sum"><div><span>Garage et entretien ${anC()}</span><b>${U.fmtNum(depAn(nom, anC()))} FCFA</b></div><div><span>Carburant ${anC()}</span><b>${U.fmtNum(U.sum(Cb.filter(r => String(r.date || '').startsWith(String(anC()))).map(r => r.montant)))} FCFA</b></div><div><span>Interventions (total)</span><b>${E.length}</b></div><div><span>Chauffeur</span><b>${ch ? esc(ch) : '—'}</b></div></div>
      <div class="card"><h2>Par année</h2><table class="evlist"><thead><tr><th>Année</th><th class="num">Interventions</th><th class="num">Garage et entretien</th><th class="num">Carburant</th><th class="num">Total (FCFA)</th></tr></thead><tbody>${parAn.map(x => `<tr><td><b>${x.a}</b></td><td class="num">${x.n || ''}</td><td class="num">${fm(x.ent)}</td><td class="num">${fm(x.carb)}</td><td class="num"><b>${fm(x.ent + x.carb)}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h2>Toutes les interventions</h2><table class="evlist"><thead><tr><th>Date</th><th>Type</th><th>Garage</th><th class="num">Km</th><th class="num">Montant (FCFA)</th><th>Travaux, pièces</th></tr></thead><tbody>${E.length ? E.map(r => `<tr><td>${r.date ? U.fmtDate(r.date) : ''}</td><td>${esc(r.type || '')}</td><td>${esc(r.garage || '')}</td><td class="num">${fm(U.num(r.km))}</td><td class="num">${fm(r.montant)}</td><td>${esc(r.note || '')}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">Aucune intervention notée pour ce véhicule.</td></tr>'}</tbody></table></div></div>`;
    UI.modal('Dépenses · ' + nom, html, [{ label: 'Fermer', value: null }, { label: 'Imprimer', value: 'print' }, { label: '＋ Noter une dépense garage', value: 'add', primary: true }], { wide: true }).then(async v => {
      if (v === 'print') { const d = document.createElement('div'); d.innerHTML = html; UI.printNode('Dépenses du véhicule ' + nom, d); }
      if (v === 'add') {
        const n = await S.insert('entretien', { date: U.iso(U.todayReal()), vehicule: nom, type: 'Réparation', ordre: S.all('entretien').length + 1 });
        UI.highlight = { table: 'entretien', id: n.id, scroll: true };
        P.carbTab = 'entretien'; App.go('carburant');
        UI.toast('Ligne créée pour ' + nom + ' : complète le garage et le montant.', 'ok');
      }
    });
  };
  const cfg0 = CFG.parc;
  CFG.parc = function (C) {
    const c = cfg0.apply(this, arguments);
    const an = anC();
    const k = c.columns.findIndex(x => x.key === 'note');
    const col = { key: 'dep_garage', label: 'Garage ' + an, calc: true, type: 'money', get: o => depAn(o.row.nom, an) || null, onClick: o => P.vehDepenses(o.row.nom) };
    if (k >= 0) c.columns.splice(k, 0, col); else c.columns.push(col);
    c.actions = (c.actions || []).concat([{ label: 'Dépenses', icon: 'wrench', text: 'Dépenses', title: 'Dépenses de garage et carburant de ce véhicule', show: o => !!o.row.nom, run: o => P.vehDepenses(o.row.nom) }]);
    // Renommer un véhicule : ses entretiens, pleins et chauffeur suivent
    const ed0 = c.onEdit;
    c.onEdit = (o, key, v) => {
      if (key === 'nom' && o.row.nom && v && o.row.nom !== v) {
        const old = o.row.nom;
        setTimeout(async () => { for (const t of ['entretien', 'carburant']) for (const r of S.all(t).filter(r => meme(r.vehicule, old))) await S.update(t, r.id, { vehicule: v }); for (const r of S.all('personnel')) { const l = String(r.vehicule || '').split(/\s*;\s*/).filter(Boolean); if (l.some(x => meme(x, old))) await S.update('personnel', r.id, { vehicule: l.map(x => (meme(x, old) ? v : x)).join(' ; ') }); } }, 0);
      }
      return ed0 ? ed0(o, key, v) : null;
    };
    return c;
  };
  const parc0 = P.parc;
  P.parc = function (el, C) {
    parc0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (hb) {
      const b = document.createElement('button');
      b.className = 'btn primary'; b.innerHTML = UI.lu('wrench') + ' Dépenses garage';
      b.title = 'Dépenses de garage et d’entretien par garage, par mois et par véhicule';
      b.onclick = () => P.garageFenetre();
      hb.insertBefore(b, hb.firstChild);
    }
  };
})(window);

// v1.10.9 : impression A4 (paysage) des Factures Siège & PDG : un tableau qui tient sur la page
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, S = G.S;
  const esc = U.esc;
  P.factImprimer = function (C, year) {
    const pay = (id, m) => { const p = C.payKey.get(id + ':' + year + ':' + m); return p && !U.isBlank(p.valeur) ? String(p.valeur) : ''; };
    const lignes = C.factures.slice().sort((a, b) => String(a.row.fournisseur || '').localeCompare(String(b.row.fournisseur || '')) || (a.row.ordre || 0) - (b.row.ordre || 0));
    const auj = U.ymd(U.todayReal()), moisCour = auj.y === year ? auj.m : (year < auj.y ? 13 : 0);
    const cell = (o, m) => {
      const v = pay(o.id, m);
      if (v) { const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); return `<td class="fa-ok">${/^pay/i.test(v) ? '✓' : d ? d[3] + '/' + d[2] : esc(v)}</td>`; }
      if (m < moisCour) return '<td class="fa-no">✗</td>';
      if (m === moisCour) return `<td class="fa-cur">${o.statut === 'EN RETARD' ? 'RETARD' : o.statut === 'bientôt' ? 'bientôt' : ''}</td>`;
      return '<td></td>';
    };
    let groupe = null, n = 0;
    const corps = lignes.map(o => {
      const r = o.row, nbp = U.MOIS_COURT.reduce((a, _, i) => a + (pay(o.id, i + 1) ? 1 : 0), 0);
      let h = '';
      if (r.fournisseur !== groupe) { groupe = r.fournisseur; h += `<tr class="fa-g"><td colspan="${6 + 12 + 1}">${esc(groupe || 'Sans fournisseur')}</td></tr>`; }
      n++;
      return h + `<tr><td class="c">${n}</td><td>${esc(r.ligne || '')}</td><td class="r">${r.montant ? U.fmtNum(r.montant) : ''}</td><td class="c">${r.jour_limite ? 'le ' + r.jour_limite : ''}</td><td class="c">${esc(o.statut || '')}</td><td class="c">${nbp}/12</td>${U.MOIS_COURT.map((_, i) => cell(o, i + 1)).join('')}<td class="r"><b>${r.montant && nbp ? U.fmtNum(r.montant * nbp) : ''}</b></td></tr>`;
    }).join('');
    const totMois = U.MOIS_COURT.map((_, i) => U.sum(lignes.filter(o => pay(o.id, i + 1)).map(o => U.n0(o.row.montant))));
    const totAn = U.sum(totMois);
    const f = lignes.filter(o => o.statut);
    const html = `<div class="fa-a4">
      <div class="fa-top"><img src="img/logo-dc.png" alt=""><div><div class="fa-t">FACTURES SIÈGE &amp; PDG · ${year}</div><div class="fa-st">Eau, électricité, internet, télévision : suivi des paiements mois par mois · situation au ${U.fmtDate(U.iso(U.todayReal()))}</div></div></div>
      <div class="fa-k"><div><span>Lignes suivies</span><b>${lignes.length}</b></div><div><span>Payées ce mois</span><b>${f.filter(o => o.statut === 'payé').length} / ${f.length}</b></div><div><span>En retard</span><b class="${f.some(o => o.statut === 'EN RETARD') ? 'red' : ''}">${f.filter(o => o.statut === 'EN RETARD').length}</b></div><div><span>Total mensuel estimé</span><b>${U.fmtNum(U.sum(lignes.map(o => o.row.montant)))} FCFA</b></div><div><span>Payé en ${year} (estimé)</span><b>${U.fmtNum(totAn)} FCFA</b></div></div>
      <table class="fa-tab"><colgroup><col style="width:2.5%"><col style="width:20%"><col style="width:7%"><col style="width:5.5%"><col style="width:6.5%"><col style="width:4%">${U.MOIS_COURT.map(() => '<col style="width:3.9%">').join('')}<col style="width:7.7%"></colgroup>
        <thead><tr><th>N°</th><th>Compteur / contrat</th><th>Montant (FCFA)</th><th>Payer avant</th><th>Statut du mois</th><th>Payés</th>${U.MOIS_COURT.map((m, i) => `<th class="${i + 1 === moisCour ? 'fa-cur' : ''}">${esc(m)}</th>`).join('')}<th>Total payé</th></tr></thead>
        <tbody>${corps || '<tr><td colspan="19">Aucune facture suivie.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="6" class="r">Total payé par mois (estimé)</td>${totMois.map(v => `<td class="r">${v ? U.fmtNum(Math.round(v / 1000)) + 'k' : ''}</td>`).join('')}<td class="r"><b>${U.fmtNum(totAn)}</b></td></tr></tfoot></table>
      <div class="fa-leg">✓ payé · date = payé ce jour-là · ✗ mois passé non payé · colonne encadrée = mois en cours · montants estimés à partir du montant habituel de chaque ligne (k = milliers de FCFA)</div>
      <div class="fa-sig"><div>${esc(S.param('fa_sig1', 'Établi par l’Attaché(e) de Direction'))}<br><br>………………………………</div><div>${esc(S.param('fa_sig2', 'Visa de la Direction'))}<br><br>………………………………</div></div>
    </div>`;
    UI.printDoc('Factures Siège & PDG ' + year, html, true);
    const z = document.getElementById('printzone'); if (z) { z.classList.add('memo-print'); z.style.width = '1050px'; }
    const st = document.getElementById('printpage'); if (st) st.textContent = '@page { size: A4 landscape; margin: 9mm 9mm; } @media print { html { zoom: 1 !important; } } #printzone { width: 1050px !important; } #printzone .pbody { zoom: 1; }';
  };
  const f0 = P.factures;
  P.factures = function (el, C) {
    f0.apply(this, arguments);
    const hb = el.querySelector('.page-head .head-btns');
    if (!hb) return;
    const b = document.createElement('button');
    b.className = 'btn primary'; b.innerHTML = UI.lu('printer') + ' Imprimer (A4)';
    b.title = 'Tableau des paiements de l’année sur une page A4 paysage';
    b.onclick = () => P.factImprimer(C, UI.gridState.get('factures-year') || C.year);
    hb.insertBefore(b, hb.firstChild);
  };
})(window);

// v1.10.10 : coupons carburant. Un carnet = 10 coupons. Sorties de coupons en cours de mois, commande proposée pour le mois suivant et bon de commande à imprimer
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, esc = U.esc;
  const PAR = () => (P.couponsParCarnet ? P.couponsParCarnet() : 10);
  const moisIso = d => U.iso(d).slice(0, 7);
  const moisSuiv = m => { const [y, mo] = m.split('-').map(Number); return moisIso(U.make(y, mo + 1, 1)); };
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const MOTIFS = ['Mission', 'Déplacement urgent', 'Véhicule de service', 'Groupe électrogène', 'Remplacement', 'Autre besoin'];
  CFG.dotSorties = (C, m) => ({
    id: 'coupons_sorties', table: 'coupons_sorties', title: 'Sorties de coupons · ' + mLong(m),
    rows: () => P.sortiesCoupons(m).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || U.n0(a.ordre) - U.n0(b.ordre)).map(r => ({ row: r, id: r.id, montant: U.n0(r.valeur) * U.n0(r.nombre) })),
    newRow: () => { const t = U.iso(U.todayReal()); return { date: t.slice(0, 7) === m ? t : m + '-01', mois: m, valeur: 5000, nombre: 1, ordre: P.sortiesCoupons(m).length + 1 }; },
    onEdit: (o, k, v) => (k === 'date' && v ? { mois: String(v).slice(0, 7) } : null),
    help: 'Coupons pris dans le coffre pendant le mois, en dehors de la distribution des dotations (mission, besoin urgent…). Ils sont retirés du coffre avant le calcul de la commande.',
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'beneficiaire', label: 'Remis à', width: 200, cellCls: 'strong' },
      { key: 'motif', label: 'Motif', options: MOTIFS, width: 170 },
      { key: 'valeur', label: 'Coupon de', type: 'money' },
      { key: 'nombre', label: 'Nombre de coupons', type: 'int' },
      { key: 'montant', label: 'Montant', calc: true, type: 'money', get: o => o.montant || '' },
      { key: 'note', label: 'Note', width: 220 }
    ]
  });
  P.dotSorties = function (box, C, m) {
    const e = P.etatDotations(m);
    const tb = P.card(box, '');
    tb.innerHTML = `<div class="toolbar"><b>${esc(mLong(m).charAt(0).toUpperCase() + mLong(m).slice(1))}</b><span class="grow"></span><span>Total des sorties : <b>${U.fmtNum(e.sorties)} FCFA</b> · coffre avant commande : <b>${e.restant === null ? '—' : U.fmtNum(e.restant)} FCFA</b></span></div>`;
    UI.grid(P.section(box, ''), CFG.dotSorties(C, m));
  };
  // Proposition de carnets pour couvrir le manque
  P.proposerCarnets = function (manque, mode) {
    const c3 = 3000 * PAR(), c5 = 5000 * PAR(), c10 = 10000 * PAR();
    const vide = { c10000: 0, c5000: 0, c3000: 0 };
    if (!(manque > 0)) return vide;
    if (mode === '10000') return Object.assign(vide, { c10000: Math.ceil(manque / c10) });
    if (mode === '3000') return Object.assign(vide, { c3000: Math.ceil(manque / c3) });
    if (mode === 'mix') {
      // le moins de dépassement possible, puis le moins de carnets
      let best = null;
      const m10 = Math.ceil(manque / c10), m5 = Math.min(40, Math.ceil(manque / c5)), m3 = Math.min(40, Math.ceil(manque / c3));
      for (let a = 0; a <= m10; a++) for (let b = 0; b <= m5; b++) {
        const reste = manque - a * c10 - b * c5;
        const c = reste > 0 ? Math.ceil(reste / c3) : 0;
        if (c > m3) continue;
        const tot = a * c10 + b * c5 + c * c3, n = a + b + c;
        if (!best || tot < best.tot || (tot === best.tot && n < best.n)) best = { tot, n, c10000: a, c5000: b, c3000: c };
      }
      return best ? { c10000: best.c10000, c5000: best.c5000, c3000: best.c3000 } : Object.assign(vide, { c10000: m10 });
    }
    return Object.assign(vide, { c5000: Math.ceil(manque / c5) });
  };
  P.dotCommande = function (side, m, e, need) {
    const card = P.card(side, 'Commande des coupons · ' + mLong(m));
    const mode = S.param('coupons_type_carnet', '5000');
    const manque = e.restant === null ? null : Math.max(0, need - e.restant);
    const prop = P.proposerCarnets(manque || 0, mode);
    const val = prop.c10000 * 10000 * PAR() + prop.c5000 * 5000 * PAR() + (prop.c3000 || 0) * 3000 * PAR();
    card.innerHTML = `<table class="evlist"><tr><td>Coupons à prévoir pour la prochaine distribution</td><td class="num">${U.fmtNum(need)}</td></tr>
      <tr><td>Dans le coffre après distribution et sorties</td><td class="num">${e.restant === null ? '—' : U.fmtNum(e.restant)}</td></tr>
      <tr class="tot"><td>Manque à commander</td><td class="num"><b>${manque === null ? '—' : U.fmtNum(manque)}</b></td></tr></table>
      <label class="fld"><span>Type de carnets</span><select id="cpmode"><option value="5000"${mode === '5000' ? ' selected' : ''}>Carnets de 5 000 (50 000 FCFA)</option><option value="10000"${mode === '10000' ? ' selected' : ''}>Carnets de 10 000 (100 000 FCFA)</option><option value="3000"${mode === '3000' ? ' selected' : ''}>Carnets de 3 000 (30 000 FCFA)</option><option value="mix"${mode === 'mix' ? ' selected' : ''}>Mélange 10 000, 5 000 et 3 000 (au plus juste)</option></select></label>
      <p class="cp-prop">${manque ? `Proposition : ${[prop.c10000 ? '<b>' + prop.c10000 + '</b> carnet(s) de 10 000' : '', prop.c5000 ? '<b>' + prop.c5000 + '</b> carnet(s) de 5 000' : '', prop.c3000 ? '<b>' + prop.c3000 + '</b> carnet(s) de 3 000' : ''].filter(Boolean).join(' et ')}, soit <b>${U.fmtNum(val)} FCFA</b> (${(prop.c10000 + prop.c5000 + (prop.c3000 || 0)) * PAR()} coupons).` : (manque === 0 ? 'Le coffre couvre déjà la prochaine distribution : pas de commande nécessaire.' : 'Renseigne d’abord le solde du coffre.')}</p>
      <div class="btn-row"><button class="btn" id="cpapp"${manque ? '' : ' disabled'}>${UI.lu('check')} Reporter dans la commande</button><button class="btn primary" id="cpbc">${UI.lu('printer')} Bon de commande (A4)</button></div>`;
    card.querySelector('#cpmode').onchange = async ev => { await S.setParam('coupons_type_carnet', ev.target.value, 'Coupons : type de carnets proposé'); App.render(); };
    const appliquer = async () => {
      const row = { c10000: prop.c10000, c5000: prop.c5000, c3000: prop.c3000 || 0 };
      if (e.c.id) await S.undoable('Commande de coupons', () => S.update('coupons_mois', e.c.id, row)); else await S.insert('coupons_mois', Object.assign({ mois: m }, row));
    };
    card.querySelector('#cpapp').onclick = async () => { await appliquer(); UI.toast('Commande reportée dans l’état du mois', 'ok'); App.render(); };
    card.querySelector('#cpbc').onclick = async () => {
      let c = e.c;
      if (manque && !U.n0(c.c10000) && !U.n0(c.c5000) && !U.n0(c.c3000)) { await appliquer(); c = P.etatDotations(m).c; }
      const lignes = [['c10000', 10000], ['c5000', 5000], ['c3000', 3000]].filter(([k]) => U.n0(c[k])).map(([k, v]) => ({ lib: 'Coupons carburant de ' + U.fmtNum(v) + ' FCFA', cond: 'Carnet de ' + PAR() + ' coupons', qte: U.n0(c[k]), pu: v * PAR(), montant: U.n0(c[k]) * v * PAR() }));
      if (!lignes.length) { UI.toast('Aucun carnet à commander', 'err'); return; }
      const doc = { prestataire: S.param('coupons_fournisseur', ''), date_doc: U.iso(U.todayReal()), lignes: JSON.stringify(lignes), bc: JSON.stringify({ titre: 'Coupons carburant · ' + mLong(m) }) };
      const id = await P.creerBC(doc, true);
      const d = id && S.get('prestataire_docs', id);
      if (d && d.prestataire) await S.setParam('coupons_fournisseur', d.prestataire, 'Coupons : fournisseur habituel');
    };
  };
})(window);

// v1.10.10 : liste d’émargement des dotations et comptage du coffre
(function (G) {
  const P = G.Pages, esc = U.esc;
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const deMois = m => { const [y, mo] = m.split('-').map(Number); const n = U.MOIS_LONG[mo - 1]; return (/^[aeiouéh]/i.test(n) ? 'D’' : 'DE ') + n.toUpperCase() + ' ' + y; };
  P.emargementHtml = function (m) {
    const e = P.etatDotations(m), f = v => (v ? U.fmtNum(v) : '');
    const L1 = e.L.filter(r => U.n0(r.coupons) || U.n0(r.especes));
    const auj = U.ymd(U.todayReal());
    return `<div class="dot dot2 emg">
      <div class="dot-top"><img class="doc-logo" src="img/logo-dc.png" alt=""><div class="dot-ref"><div>Douala, le ${auj.d === 1 ? '1er' : auj.d} ${U.MOIS_LONG[auj.m - 1]} ${auj.y}</div></div></div>
      <h1>LISTE D’ÉMARGEMENT<br>REMISE DES COUPONS DE CARBURANT ET DES ESPÈCES</h1>
      <div class="dot-mois">MOIS ${esc(deMois(m))}</div>
      <table class="dot-t"><thead><tr><th class="n">N°</th><th class="l">BÉNÉFICIAIRE</th><th>COUPONS</th><th>ESPÈCES</th><th>TOTAL REÇU</th><th>DATE</th><th class="emg-s">SIGNATURE</th></tr></thead>
      <tbody>${L1.map((r, i) => `<tr><td class="n">${i + 1}</td><td class="l"><b>${esc(r.utilisateur || '')}</b></td><td class="r">${f(U.n0(r.coupons))}</td><td class="r">${f(U.n0(r.especes))}</td><td class="r"><b>${f(U.n0(r.coupons) + U.n0(r.especes))}</b></td><td></td><td></td></tr>`).join('')}
      <tr class="tot"><td></td><td class="l">TOTAL</td><td class="r">${U.fmtNum(e.cou)}</td><td class="r">${U.fmtNum(e.esp)}</td><td class="r">${U.fmtNum(e.cou + e.esp)}</td><td></td><td></td></tr></tbody></table>
      <p class="dot-nb">Chaque bénéficiaire date et signe à la remise. Les lignes à zéro (coupons gardés au coffre) ne figurent pas sur cette liste.</p>
      <table class="dot-t dot-sig"><tr><td>Remis par l’AD</td><td>Vu : DRHJ</td></tr><tr class="sp"><td></td><td></td></tr></table>
    </div>`;
  };
  P.printEmargement = m => { UI.printDoc('Émargement coupons · ' + mLong(m), P.emargementHtml(m), true); P.fitA4(); };
  // Comptage du coffre : carte sous « Coupons dans le coffre »
  const cmd0 = P.dotCommande;
  P.dotCommande = function (side, m, e, need) {
    const card = P.card(side, 'Comptage du coffre');
    const c = e.c, v = k => (U.num(c[k]) === null ? '' : U.n0(c[k]));
    const ecR = e.compte === null || e.restant === null ? null : e.compte - e.restant;
    const ecA = e.compte === null || e.apres === null ? null : e.compte - e.apres;
    const tone = x => (x === null ? '' : x === 0 ? 'ok' : 'ko');
    card.innerHTML = `<p class="muted">Compte les coupons dans le coffre (en nombre de coupons, carnets ouverts compris) et note-les ici.</p>
      <div class="form"><label class="fld"><span>Date du comptage</span><input type="date" name="date_comptage" value="${esc(c.date_comptage || '')}"></label>
      ${[['compte_10000', 10000], ['compte_5000', 5000], ['compte_3000', 3000]].map(([k, val]) => `<label class="fld"><span>Coupons de ${U.fmtNum(val)} comptés</span><input type="text" data-num name="${k}" value="${v(k)}"></label>`).join('')}</div>
      <table class="evlist"><tr><td>Montant compté</td><td class="num"><b>${e.compte === null ? '—' : U.fmtNum(e.compte)}</b></td></tr>
      <tr><td>Écart avec le restant avant commande</td><td class="num cmp-${tone(ecR)}">${ecR === null ? '—' : U.fmtNum(ecR)}</td></tr>
      <tr><td>Écart avec le solde après commande</td><td class="num cmp-${tone(ecA)}">${ecA === null ? '—' : U.fmtNum(ecA)}</td></tr></table>
      <p class="help">Avant réception de la commande, le bon chiffre est le restant avant commande ; après réception, le solde après commande.</p>`;
    card.querySelectorAll('input[name]').forEach(inp => inp.onchange = async () => {
      const val = inp.hasAttribute('data-num') ? U.num(inp.value) : (inp.value || null);
      const row = { [inp.name]: val };
      if (inp.name !== 'date_comptage' && !c.date_comptage) row.date_comptage = U.iso(U.todayReal());
      if (c.id) await S.update('coupons_mois', c.id, row); else await S.insert('coupons_mois', Object.assign({ mois: m }, row));
      App.render();
    });
    cmd0(side, m, e, need);
  };
})(window);

// v1.10.11 : toutes les listes déroulantes des tableaux deviennent modifiables dans Paramètres
(function (G) {
  const CFG = G.GridCfg;
  L.LISTES_COL = L.LISTES_COL || {};
  const ouiNon = a => a.every(x => /^(oui|non|)$/i.test(String(x)));
  const nomTable = cfg => (cfg.listeNom || String(cfg.title || cfg.table || cfg.id).replace(/\s+·.*$/, '').replace(/ de (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}$/i, '').replace(/ d’(avril|août|octobre) \d{4}$/i, ''));
  UI.listesAuto = function (cfg) {
    if (!cfg || !Array.isArray(cfg.columns)) return cfg;
    for (const c of cfg.columns) {
      if (!Array.isArray(c.options) || c.list || c.noList || !c.options.length || ouiNon(c.options)) continue;
      const k = 'col_' + (cfg.table || cfg.id) + '_' + c.key;
      if (!L.LISTES_COL[k]) L.LISTES_COL[k] = { label: nomTable(cfg) + ' · ' + c.label, defaults: c.options.slice() };
      c.list = k; delete c.options;
    }
    return cfg;
  };
  const grid0 = UI.grid;
  UI.grid = function (container, cfg) { UI.listesAuto(cfg); return grid0.call(this, container, cfg); };
  const of0 = UI.optionsFor;
  UI.optionsFor = function (c, o) {
    if (c.list && L.LISTES_COL[c.list]) { const v = S.listValues(c.list); return v.length ? v : L.LISTES_COL[c.list].defaults; }
    return of0(c, o);
  };
  // Parcourt toutes les pages pour trouver leurs listes déroulantes
  UI.collectListes = function () {
    const C = G.App && G.App.C;
    for (const [nom, fn] of Object.entries(CFG)) {
      if (typeof fn !== 'function') continue;
      for (const args of [[C, '', U.iso(U.todayReal()).slice(0, 7)], [C, 'Arrivée'], [C, 'Départ'], [C, U.iso(U.todayReal()).slice(0, 7)]]) { try { UI.listesAuto(fn(...args)); } catch (e) { /* page qui demande d’autres arguments */ } }
    }
  };
})(window);

// v1.10.11 : versements bancaires en trois rubriques, et modification d’un versement
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  P.modifierVersement = async function (v) {
    if (!v) return;
    const engs = S.all('engagements_bancaires');
    const objets = [...new Set([...S.listValues('objets_versement'), ...engs.map(e => e.objet).filter(Boolean), v.objet].filter(Boolean))];
    const banques = [...new Set([...S.listValues('banques'), v.banque].filter(Boolean))];
    const r = await UI.modal('Modifier le versement', UI.formHtml([
      { key: 'date', label: 'Date du versement', type: 'date', value: v.date || '', required: true },
      { key: 'banque', label: 'Banque', type: 'select', options: banques, value: v.banque || '', required: true },
      { key: 'objet', label: 'Objet', type: 'select', options: objets, value: v.objet || '' },
      { key: 'mois_concerne', label: 'Mois concerné (facultatif, sinon le mois de la date)', type: 'date', value: v.mois_concerne || '' },
      { key: 'montant', label: 'Montant (FCFA)', type: 'money', value: v.montant ?? '' },
      { key: 'reference', label: 'Réf. bordereau', type: 'text', value: v.reference || '' },
      { key: 'deposant', label: 'Déposant', type: 'text', value: v.deposant || '' },
      { key: 'observations', label: 'Observations', type: 'text', value: v.observations || '' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Enregistrer les modifications', value: 'form', primary: true, validate: ov => {
      const f = UI.readForm(ov);
      if (!f.banque) return UI.fieldError(ov, 'banque', 'Choisis la banque.');
      if (f.montant === null || f.montant <= 0) return UI.fieldError(ov, 'montant', 'Écris le montant versé (plus grand que 0).');
      return true;
    } }]);
    if (!r) return;
    await S.undoable('Versement modifié', () => S.update('versements', v.id, r));
    UI.highlight = { table: 'versements', id: v.id, scroll: true };
    UI.toastUndo ? UI.toastUndo('Versement modifié') : UI.toast('Versement modifié', 'ok');
    App.render();
  };
  const v0 = CFG.versements;
  CFG.versements = C => {
    const c = v0(C);
    c.actions = [{ label: 'Modifier', icon: 'pencil', title: 'Modifier ce versement', run: o => P.modifierVersement(o.row) }].concat(c.actions || []);
    c.help = 'Clique sur le crayon pour modifier un versement (date, banque, objet, montant, bordereau…). Tu peux aussi corriger une case directement dans le tableau.';
    return c;
  };
  const go0 = App.go;
  App.go = function (page, hl) {
    if (page === 'versements' && hl && hl.table) UI.gridState.set('vers-tab', hl.table === 'versements' ? 'journal' : 'eng');
    return go0.call(App, page, hl);
  };
})(window);

// v1.10.11 : « Créer un projet » passe par l’ajout d’un bon de commande (liste maîtresse des projets),
// et le projet est créé tout seul dans le Suivi Projets & Études
(function (G) {
  const P = G.Pages, CFG = G.GridCfg;
  P.nouveauProjet = async function () {
    App.go('bc');
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 50));
      const b = document.querySelector('.grid-wrap[data-grid="bc"] [data-add]');
      if (b) { UI.toast('Un nouveau projet commence par son bon de commande : écris le nom du projet, il sera ajouté au Suivi Projets & Études.', 'ok'); b.click(); return; }
    }
  };
  const pj0 = CFG.projets;
  CFG.projets = C => { const c = pj0(C); c.addForm = () => P.nouveauProjet(); return c; };
  const ajouteProjet = async nom => {
    nom = String(nom || '').trim();
    if (!nom || S.all('projets').some(p => U.norm(p.nom) === U.norm(nom))) return;
    await S.insert('projets', { nom, ordre: S.all('projets').length + 1 });
  };
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const r = await ins0.apply(this, arguments);
    if (t === 'bons_commande' && row && row.projet) await ajouteProjet(row.projet);
    return r;
  };
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const avant = t === 'bons_commande' && patch && patch.projet ? (S.get('bons_commande', id) || {}).projet : null;
    const r = await up0.apply(this, arguments);
    if (t === 'bons_commande' && patch && patch.projet) {
      const ancien = avant && S.all('projets').find(p => U.norm(p.nom) === U.norm(avant));
      const autreBc = avant && S.all('bons_commande').some(b => b.id !== id && U.norm(b.projet) === U.norm(avant));
      if (ancien && !autreBc && !S.all('projets').some(p => U.norm(p.nom) === U.norm(patch.projet))) await up0.call(S, 'projets', ancien.id, { nom: String(patch.projet).trim() });
      else await ajouteProjet(patch.projet);
    }
    return r;
  };
})(window);

// v1.10.12 : paramètres rangés par domaine, plus de réglages, et noms des menus modifiables
(function (G) {
  const P = G.Pages, esc = U.esc;
  const add = p => { if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p); };
  [
    { cle: 'bc_lieu', libelle: 'Ville écrite sur les documents (« Douala, le … »)', def: 'Douala', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'bc_signataire', libelle: 'Bon de commande : signataire', def: 'Nom du signataire', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'bc_fonction', libelle: 'Bon de commande : fonction du signataire', def: 'Président Directeur Général', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'bc_avance', libelle: 'Bon de commande : condition de paiement 1', def: 'Avance : 70%', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'bc_reste', libelle: 'Bon de commande : condition de paiement 2', def: 'Reste : 30% à la Livraison', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'dot_sig1', libelle: 'État des dotations : case de signature 1', def: 'Préparé par l’AD', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'dot_sig2', libelle: 'État des dotations : case de signature 2', def: 'Vérifié par : DRE et DFC', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'dot_sig3', libelle: 'État des dotations : case de signature 3', def: 'Certifié par : DRHJ', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'dot_sig4', libelle: 'État des dotations : case de signature 4', def: 'Approuvé par : DGA', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'fa_sig1', libelle: 'Factures Siège & PDG (A4) : signature de gauche', def: 'Établi par l’Attaché(e) de Direction', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'fa_sig2', libelle: 'Factures Siège & PDG (A4) : signature de droite', def: 'Visa de la Direction', type: 'text', groupe: 'Documents et signatures' },
    { cle: 'coupons_par_carnet', libelle: 'Coupons : nombre de coupons dans un carnet', def: 10, type: 'number', groupe: 'Véhicules et carburant', aide: 'Carnet de 5 000 = 10 × 5 000 = 50 000 FCFA' },
    { cle: 'coupons_fournisseur', libelle: 'Coupons : fournisseur habituel (pour le bon de commande)', def: '', type: 'text', groupe: 'Véhicules et carburant' },
    { cle: 'coupons_type_carnet', libelle: 'Coupons : carnets proposés pour la commande (5000, 10000 ou mix)', def: '5000', type: 'select', options: ['5000', '10000', 'mix'], groupe: 'Véhicules et carburant' }
  ].forEach(add);
  L.PARAM_GROUPES_ORDRE = ['Général', 'Alertes et urgences', 'Études et projets', 'PDG', 'Finances', 'Véhicules et carburant', 'Moyens généraux', 'Documents et signatures', 'Sécurité et affichage'];
  L.PARAM_GROUPE = {
    utilisateur: 'Général', date_forcee: 'Général', jour_point: 'Études et projets',
    jours_renouv: 'Alertes et urgences', jours_prep: 'Alertes et urgences', jours_urgence: 'Alertes et urgences', horizon: 'Alertes et urgences', jours_contrat: 'Alertes et urgences', jours_facture: 'Finances',
    tarif_eies: 'Études et projets', tarif_pb: 'Études et projets', tarif_eval: 'Études et projets', tarif_ai: 'Études et projets',
    acf_premiere: 'Finances', acf_rappel: 'Finances', relance_pdg: 'PDG', jours_docs_pdg: 'PDG',
    cible_perf: 'Général', date_inventaire: 'Moyens généraux', epi_periodicite: 'Moyens généraux', epi_rappel: 'Moyens généraux',
    vidange_km: 'Véhicules et carburant', vidange_mois: 'Véhicules et carburant', jour_dotations: 'Véhicules et carburant',
    verrou_minutes: 'Sécurité et affichage'
  };

  // ---------- Noms des menus et des pages ----------
  const ORIG = {};
  App.appliquerNoms = function () {
    for (const g of App.MENU) for (const it of g.items) {
      if (!(it[0] in ORIG)) ORIG[it[0]] = it[1];
      const v = S.param('nom_page_' + it[0], '');
      it[1] = U.isBlank(v) ? ORIG[it[0]] : String(v).trim();
    }
  };
  App.nomOrigine = id => ORIG[id];
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () { await ens0.apply(this, arguments); App.appliquerNoms(); };
  const head0 = P.head;
  P.head = function (el, title) {
    const id = App.page;
    if (id && ORIG[id] !== undefined && !U.isBlank(S.param('nom_page_' + id, ''))) { const a = [...arguments]; a[1] = String(S.param('nom_page_' + id, '')).trim(); return head0.apply(this, a); }
    return head0.apply(this, arguments);
  };
  P.cardNomsPages = function (el) {
    App.appliquerNoms();
    const c = P.card(el, 'Noms des menus et des pages');
    const rows = [];
    for (const g of App.MENU) for (const it of g.items) rows.push({ id: it[0], groupe: g.group || '', orig: ORIG[it[0]], cur: S.param('nom_page_' + it[0], '') || '' });
    c.innerHTML = `<p class="help">Change le nom d’un menu : il est remplacé dans le menu de gauche et en titre de la page. Laisse vide pour garder le nom d’origine.</p>
      <div class="grid-scroll"><table class="evlist np-t"><thead><tr><th>Domaine</th><th>Nom d’origine</th><th>Nom affiché</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td class="muted">${esc(r.groupe)}</td><td>${esc(r.orig)}</td><td><input type="text" data-np="${esc(r.id)}" value="${esc(r.cur)}" placeholder="${esc(r.orig)}"></td><td>${r.cur ? `<button class="mini" data-npx="${esc(r.id)}" title="Revenir au nom d’origine">${UI.lu('rotate-ccw')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    const save = async (id, v) => { await S.setParam('nom_page_' + id, U.isBlank(v) ? '' : String(v).trim(), 'Nom du menu ' + ORIG[id]); App.appliquerNoms(); App.render(); };
    c.querySelectorAll('[data-np]').forEach(i => i.onchange = () => save(i.dataset.np, i.value));
    c.querySelectorAll('[data-npx]').forEach(b => b.onclick = () => save(b.dataset.npx, ''));
  };
  const par0 = P.parametres;
  P.parametres = function (el, C) {
    par0.apply(this, arguments);
    P.cardNomsPages(el);
  };
})(window);

// v1.10.13 : Entretien Véhicules devient un onglet de Parc automobile ; menus, groupes et onglets renommables dans Paramètres
(function (G) {
  const P = G.Pages, esc = U.esc;
  P.parcTab = 'vehicules';
  const ONGLETS_PARC = () => [['vehicules', 'Pièces véhicules'], ['acf', 'ACF'], ['entretien', 'Entretien Véhicules']];
  const tabsParc = el => {
    const head = el.querySelector('.page-head');
    const bar = document.createElement('div');
    bar.className = 'section tabs parc-tabs';
    bar.innerHTML = ONGLETS_PARC().map(([id, l]) => `<button class="tab ${P.parcTab === id ? 'on' : ''}" data-ptab="${id}">${UI.lu(id === 'entretien' ? 'wrench' : id === 'acf' ? 'stamp' : 'car')} ${esc(l)}</button>`).join('');
    bar.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => { P.parcTab = b.dataset.ptab; App.render(); });
    if (head && head.nextSibling) el.insertBefore(bar, head.nextSibling); else el.appendChild(bar);
  };
  const parc1 = P.parc;
  P.parc = function (el, C) {
    if (P.parcTab !== 'entretien' && P.parcTab !== 'acf') { parc1.apply(this, arguments); tabsParc(el); return; }
    if (P.parcTab === 'acf') P.acf(el, C); else P.carburant(el, C);
    const h1 = el.querySelector('.page-head h1');
    if (h1) { const ic = h1.querySelector('.h-ic'); h1.textContent = App.title('parc'); if (ic) h1.prepend(ic); }
    tabsParc(el);
  };
  const go1 = App.go;
  App.go = function (page, hl) {
    if (page === 'carburant') { P.parcTab = 'entretien'; page = 'parc'; }
    else if (page === 'acf') { P.parcTab = 'acf'; page = 'parc'; }
    else if (page === 'parc' && hl && /^acf/.test(hl.table || '')) P.parcTab = 'acf';
    else if (page === 'parc' && hl && hl.table && hl.table !== 'vehicules') P.parcTab = 'entretien';
    else if (page === 'parc' && hl && hl.table === 'vehicules') P.parcTab = 'vehicules';
    return go1.call(App, page, hl);
  };
  const render1 = App.render;
  App.render = function () {
    if (/^#\/carburant\b/.test(location.hash)) { P.parcTab = 'entretien'; history.replaceState(null, '', '#/parc'); }
    if (/^#\/acf\b/.test(location.hash)) { P.parcTab = 'acf'; history.replaceState(null, '', '#/parc'); }
    return render1.apply(this, arguments);
  };

  // ---------- Noms des groupes du menu et des onglets ----------
  const ORIG_G = new Map();
  const ap0 = App.appliquerNoms;
  App.appliquerNoms = function () {
    ap0();
    for (const g of App.MENU) {
      if (!g.group && !ORIG_G.has(g)) continue;
      if (!ORIG_G.has(g)) ORIG_G.set(g, g.group);
      const v = S.param('nom_groupe_' + ORIG_G.get(g), '');
      g.group = U.isBlank(v) ? ORIG_G.get(g) : String(v).trim();
    }
  };
  // Onglets : on note ceux qu’on rencontre, et on applique les noms choisis
  let connus = null;
  const lireConnus = () => { if (!connus) { try { connus = JSON.parse(S.param('onglets_connus', '{}') || '{}'); } catch (e) { connus = {}; } } return connus; };
  let aSauver = false;
  const cleTab = b => (b.dataset.tab ? b.dataset.tab : b.dataset.ptab ? 'p:' + b.dataset.ptab : b.dataset.g ? 'g:' + b.dataset.g : null);
  let minuteur = null;
  const sansCompte = t => t.replace(/\s*\(\d+\)\s*$/, '').replace(/\s+\d+$/, '').trim();
  App.appliquerOnglets = function () {
    const main = document.getElementById('main'); if (!main) return;
    const page = App.page, k = lireConnus();
    main.querySelectorAll('.tabs .tab').forEach(b => {
      const id = cleTab(b); if (!id || page === 'parametres') return;
      const tx = b.querySelector('.tab-x');
      if (!b.dataset.orig) b.dataset.orig = (tx ? b.textContent.slice(0, b.textContent.lastIndexOf(tx.textContent)) : b.textContent).trim();
      const orig = sansCompte(b.dataset.orig);
      const key = page + '|' + id;
      if (!k[key]) { k[key] = orig; aSauver = true; } // on garde le premier nom vu : jamais de réécriture en boucle
      const v = S.param('nom_onglet_' + key, '');
      if (!U.isBlank(v)) {
        const m = /(\s*\(\d+\))\s*$/.exec(b.dataset.orig);
        const ic = b.querySelector('svg, .lu');
        b.textContent = String(v).trim() + (m ? m[1] : '');
        if (ic) b.prepend(ic, ' ');
        if (tx) b.appendChild(tx);
      }
    });
    if (aSauver && !minuteur) { minuteur = setTimeout(() => { minuteur = null; aSauver = false; S.setParamCalme('onglets_connus', JSON.stringify(lireConnus()), 'Onglets rencontrés (pour les renommer)').catch(() => {}); }, 1500); }
  };
  const render2 = App.render;
  App.render = function () { const r = render2.apply(this, arguments); try { App.appliquerOnglets(); } catch (e) { console.warn(e); } return r; };

  // ---------- Paramètres en onglets ----------
  P.paramTab = 'reglages';
  P.cardNomsPages = function (el) {
    App.appliquerNoms();
    const c = P.card(el, 'Menus et onglets');
    const pages = [], groupes = [];
    for (const g of App.MENU) {
      if (g.group || ORIG_G.has(g)) groupes.push({ orig: ORIG_G.get(g) || g.group, cur: S.param('nom_groupe_' + (ORIG_G.get(g) || g.group), '') || '' });
      for (const it of g.items) pages.push({ id: it[0], groupe: g.group || '', orig: App.nomOrigine(it[0]) || it[1], cur: S.param('nom_page_' + it[0], '') || '' });
    }
    const k = lireConnus();
    const onglets = Object.entries(k).map(([key, orig]) => { const [pg] = key.split('|'); return { key, page: App.title(pg), orig, cur: S.param('nom_onglet_' + key, '') || '' }; }).sort((a, b) => a.page.localeCompare(b.page, 'fr'));
    const ligne = (type, id, ctx, orig, cur) => `<tr><td class="muted">${esc(ctx)}</td><td>${esc(orig)}</td><td><input type="text" data-nt="${type}" data-nid="${esc(id)}" value="${esc(cur)}" placeholder="${esc(orig)}"></td><td>${cur ? `<button class="mini" data-nx="${type}" data-nid="${esc(id)}" title="Revenir au nom d’origine">${UI.lu('rotate-ccw')}</button>` : ''}</td></tr>`;
    c.innerHTML = `<p class="help">Écris un autre nom en face d’un élément : il change partout (menu de gauche, titre de la page, onglets). Laisse vide ou clique ↺ pour garder le nom d’origine.</p>
      <h3 class="nt-h">Groupes du menu</h3><div class="grid-scroll"><table class="evlist np-t"><thead><tr><th></th><th>Nom d’origine</th><th>Nom affiché</th><th></th></tr></thead><tbody>${groupes.map(g => ligne('groupe', g.orig, '', g.orig, g.cur)).join('')}</tbody></table></div>
      <h3 class="nt-h">Menus (pages)</h3><div class="grid-scroll"><table class="evlist np-t"><thead><tr><th>Groupe</th><th>Nom d’origine</th><th>Nom affiché</th><th></th></tr></thead><tbody>${pages.map(r => ligne('page', r.id, r.groupe, r.orig, r.cur)).join('')}</tbody></table></div>
      <h3 class="nt-h">Onglets des pages</h3><div class="grid-scroll"><table class="evlist np-t"><thead><tr><th>Page</th><th>Nom d’origine</th><th>Nom affiché</th><th></th></tr></thead><tbody>${onglets.map(o => ligne('onglet', o.key, o.page, o.orig, o.cur)).join('') || '<tr><td colspan="4" class="muted">Ouvre une page avec des onglets : ils apparaîtront ici.</td></tr>'}</tbody></table></div>
      <p class="help">Les onglets apparaissent ici dès que la page qui les contient a été ouverte une fois.</p>`;
    const pref = { groupe: 'nom_groupe_', page: 'nom_page_', onglet: 'nom_onglet_' };
    const save = async (type, id, v) => { await S.setParam(pref[type] + id, U.isBlank(v) ? '' : String(v).trim(), 'Nom affiché'); App.appliquerNoms(); App.render(); };
    c.querySelectorAll('[data-nt]').forEach(i => i.onchange = () => save(i.dataset.nt, i.dataset.nid, i.value));
    c.querySelectorAll('[data-nx]').forEach(b => b.onclick = () => save(b.dataset.nx, b.dataset.nid, ''));
  };
  const par1 = P.parametres;
  P.parametres = function (el, C) {
    par1.apply(this, arguments);
    const TABS = [['reglages', 'Réglages', 'settings', /^Réglages|^Rappels/], ['listes', 'Listes déroulantes', 'list', /^Listes de choix/], ['menus', 'Menus et onglets', 'menu', /^Menus et onglets/], ['base', 'Base de données', 'database', /^Exporter, importer/]];
    const cards = [...el.querySelectorAll(':scope > .card, :scope > .section > .card, :scope .card')].filter(c => c.parentElement && !c.parentElement.closest('.card'));
    const head = el.querySelector('.page-head');
    const bar = document.createElement('div');
    bar.className = 'section tabs param-tabs';
    bar.innerHTML = TABS.map(([id, l, ic]) => `<button class="tab ${P.paramTab === id ? 'on' : ''}" data-pt="${id}">${UI.lu(ic)} ${esc(l)}</button>`).join('');
    if (head && head.nextSibling) el.insertBefore(bar, head.nextSibling); else el.prepend(bar);
    bar.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { P.paramTab = b.dataset.pt; App.render(); });
    const cur = TABS.find(t => t[0] === P.paramTab) || TABS[0];
    for (const c of cards) {
      const t = (c.querySelector(':scope > h2') || {}).textContent || '';
      const tab = TABS.find(x => x[3].test(t));
      c.style.display = (tab ? tab[0] : 'reglages') === cur[0] ? '' : 'none';
    }
  };
})(window);

// v1.10.14 : plusieurs véhicules par chauffeur ; coupons : réf. coupon et entrées au coffre
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, esc = U.esc;
  const liste = t => String(t || '').split(/\s*;\s*/).map(x => x.trim()).filter(Boolean);
  P.vehiculesDe = r => liste(r && r.vehicule);
  P.choisirVehicules = async function (row) {
    const tous = [...new Set(S.all('vehicules').map(v => v.nom).filter(Boolean))];
    const cur = liste(row.vehicule);
    const extra = cur.filter(x => !tous.includes(x));
    const noms = tous.concat(extra);
    const html = `<p class="help">Coche tous les véhicules confiés à ${esc(row.nom || 'ce chauffeur')}.</p><div class="veh-ch">${noms.map((n, i) => `<label class="veh-c"><input type="checkbox" data-v="${i}" ${cur.includes(n) ? 'checked' : ''}> ${esc(n)}</label>`).join('') || '<p class="muted">Aucun véhicule dans le Parc automobile.</p>'}</div>`;
    let choix = null;
    const r = await UI.modal('Véhicules confiés', html, [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'ok', primary: true, validate: ov => { choix = [...ov.querySelectorAll('[data-v]')].filter(x => x.checked).map(x => noms[Number(x.dataset.v)]); return true; } }]);
    if (r !== 'ok' || !choix) return;
    await S.undoable('Véhicules confiés', () => S.update('personnel', row.id, { vehicule: choix.join(' ; ') || null }));
    App.render();
  };
  const pe0 = CFG.personnel;
  CFG.personnel = C => {
    const c = pe0(C);
    const i = c.columns.findIndex(x => x.key === 'vehicule');
    if (i >= 0) c.columns[i] = { key: 'vehicule', label: 'Véhicules confiés', calc: true, width: 190, get: o => liste(o.row.vehicule).join(', '), render: o => liste(o.row.vehicule).map(v => `<span class="chip">${esc(v)}</span>`).join(' ') || '<span class="muted">choisir…</span>', onClick: o => P.choisirVehicules(o.row) };
    return c;
  };

  // ----- Coupons : réf. coupon dans les sorties -----
  const so0 = CFG.dotSorties;
  CFG.dotSorties = (C, m) => {
    const c = so0(C, m);
    c.columns.splice(1, 0, { key: 'ref_coupon', label: 'Réf. coupon', width: 140 });
    return c;
  };
  // ----- Entrées au coffre -----
  const PAR = () => (P.couponsParCarnet ? P.couponsParCarnet() : 10);
  const mLong = m => { const [y, mo] = m.split('-').map(Number); return U.MOIS_LONG[mo - 1] + ' ' + y; };
  const entreesMois = m => S.all('coupons_entrees').filter(r => (r.mois || String(r.date || '').slice(0, 7)) === m);
  const montantE = r => U.n0(r.valeur) * (U.n0(r.carnets) * PAR() + U.n0(r.coupons));
  CFG.dotEntrees = (C, m) => ({
    id: 'coupons_entrees', table: 'coupons_entrees', title: 'Entrées au coffre · ' + mLong(m),
    rows: () => entreesMois(m).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map(r => ({ row: r, id: r.id, montant: montantE(r) })),
    newRow: () => { const t = U.iso(U.todayReal()); return { date: t.slice(0, 7) === m ? t : m + '-01', mois: m, valeur: 5000, provenance: S.param('coupons_fournisseur', '') || null, ordre: entreesMois(m).length + 1 }; },
    onEdit: (o, k, v) => (k === 'date' && v ? { mois: String(v).slice(0, 7) } : null),
    help: 'Coupons reçus et rangés dans le coffre (livraison d’une commande, retour de coupons…). Dès qu’une entrée est notée, le solde du coffre se calcule avec les entrées au lieu de la commande.',
    columns: [
      { key: 'date', label: 'Date d’entrée', type: 'date' },
      { key: 'provenance', label: 'Provenance (fournisseur)', width: 180, cellCls: 'strong' },
      { key: 'bc', label: 'N° bon de commande', width: 140 },
      { key: 'valeur', label: 'Coupon de', type: 'money' },
      { key: 'carnets', label: 'Carnets', type: 'int' },
      { key: 'coupons', label: 'Coupons hors carnet', type: 'int' },
      { key: 'montant', label: 'Montant', calc: true, type: 'money', get: o => o.montant || '' },
      { key: 'ref_coupons', label: 'Réf. des coupons (du n° … au n° …)', width: 200 },
      { key: 'note', label: 'Note', width: 180 }
    ]
  });
  P.dotEntrees = function (box, C, m) {
    const e = P.etatDotations(m);
    const tb = P.card(box, '');
    tb.innerHTML = `<div class="toolbar"><b>${esc(mLong(m).charAt(0).toUpperCase() + mLong(m).slice(1))}</b><span class="grow"></span><span>Entrées : <b>${U.fmtNum(e.entrees)} FCFA</b> · commande prévue : <b>${U.fmtNum(e.commande)} FCFA</b> · coffre après entrées : <b>${e.apres === null ? '—' : U.fmtNum(e.apres)} FCFA</b></span></div>`;
    UI.grid(P.section(box, ''), CFG.dotEntrees(C, m));
  };
  const dot0 = P.dotations;
  P.dotations = function (el, C) {
    if (P.dotTab === 'entrees') {
      const keep = P.dotTab; P.dotTab = 'histo';
      // on dessine la page normalement, puis on remplace le contenu de l’onglet
      dot0.apply(this, arguments); P.dotTab = keep;
      const body = el.querySelector('.tab-body'); if (body) { body.innerHTML = ''; P.dotEntrees(body, C, P.dotMois || U.iso(U.todayReal()).slice(0, 7)); }
    } else dot0.apply(this, arguments);
    const bar = el.querySelector('.section.tabs');
    if (bar && !bar.querySelector('[data-tab="entrees"]')) {
      const m = P.dotMois || U.iso(U.todayReal()).slice(0, 7);
      const b = document.createElement('button');
      b.className = 'tab' + (P.dotTab === 'entrees' ? ' on' : ''); b.dataset.tab = 'entrees';
      b.textContent = 'Entrées au coffre (' + entreesMois(m).length + ')';
      b.onclick = () => { P.dotTab = 'entrees'; App.render(); };
      const after = bar.querySelector('[data-tab="sorties"]');
      if (after && after.nextSibling) bar.insertBefore(b, after.nextSibling); else bar.appendChild(b);
      bar.querySelectorAll('.tab').forEach(x => { if (x !== b && P.dotTab === 'entrees') x.classList.remove('on'); });
    }
  };
})(window);

// v1.10.14 : partout, les lignes à faire passent en tête (priorité) et sont teintées en rouge très clair
(function (G) {
  const SANS_TRI = ['factures', 'dotations_mois', 'dotations', 'projets', 'taches', 'historique'];
  const rang = t => (t === 'red' ? 0 : t === 'orange' ? 1 : t === 'green' ? 3 : 2);
  const grid1 = UI.grid;
  UI.grid = function (container, cfg) {
    if (cfg && cfg.statusKey && !cfg.noPriorite && !/^liste-/.test(cfg.id || '')) {
      const sk = cfg.statusKey;
      const AFAIRE = /à faire|a faire|retard|expir|renouvel|rupture|critique|urgent|manquant|à régler|non réglé|à commander|vidange/i;
      const ton = o => { try { const s = sk(o); if (s && AFAIRE.test(String(s))) return 'red'; return UI.tone(s); } catch (e) { return ''; } };
      const rc0 = cfg.rowClass;
      cfg.rowClass = o => { const t = ton(o); return ((rc0 ? rc0(o) : '') + (t === 'red' ? ' row-todo' : t === 'orange' ? ' row-soon' : '')).trim(); };
      const st = UI.gridState.get(cfg.id);
      if (!SANS_TRI.includes(cfg.id) && !cfg.defaultSort && !(st && st.sort)) {
        const rows0 = cfg.rows;
        cfg.rows = () => rows0().map((o, i) => [o, i]).sort((a, b) => rang(ton(a[0])) - rang(ton(b[0])) || a[1] - b[1]).map(x => x[0]);
      }
    }
    return grid1.call(this, container, cfg);
  };
})(window);

/* Garde-fou : si l'affichage se redemande en boucle, on regroupe les demandes
   pour que le logiciel ne fige jamais. */
(function () {
  const brut = App.render;
  let t0 = 0, n = 0, attente = null;
  App.render = function () {
    const now = Date.now();
    if (now - t0 > 1000) { t0 = now; n = 0; }
    n++;
    if (n > 12) {
      if (!attente) attente = setTimeout(() => { attente = null; t0 = Date.now(); n = 0; brut.apply(App, arguments); }, 250);
      return;
    }
    return brut.apply(this, arguments);
  };
})();
