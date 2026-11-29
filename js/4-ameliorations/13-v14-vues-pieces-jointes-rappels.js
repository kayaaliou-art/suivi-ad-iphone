// Améliorations v1.4 : vues enregistrées, pièces jointes, rappels Windows, copie externe,
// contrôles à la saisie, rapport du jeudi.
(function (G) {
  const P = G.Pages;
  const esc = U.esc;
  const todayIso = () => U.iso(U.todayReal());

  // =============== VUES ENREGISTRÉES (filtre, statut, tri) ===============
  const viewsKey = id => 'vues:' + id;
  UI.views = function (id) { try { return JSON.parse(S.param(viewsKey(id), '[]')) || []; } catch (e) { return []; } };
  UI.viewsHtml = function (cfg, st) {
    const v = UI.views(cfg.id);
    return `<select class="views" data-views title="Vues enregistrées : un filtre, un statut et un tri gardés sous un nom">
      <option value="">☆ Vues${v.length ? ' (' + v.length + ')' : ''}</option>
      ${v.map((x, i) => `<option value="v${i}" ${st.view === x.nom ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}
      <option value="save">＋ Enregistrer la vue actuelle…</option>
      ${v.length ? '<option value="del">✕ Supprimer une vue…</option>' : ''}
      ${st.view ? '<option value="none">Tout afficher</option>' : ''}
    </select>`;
  };
  UI.bindViews = function (root, cfg, st, redraw) {
    const sel = root.querySelector('[data-views]');
    if (!sel) return;
    sel.onchange = async () => {
      const v = UI.views(cfg.id), val = sel.value;
      if (val.startsWith('v')) {
        const x = v[Number(val.slice(1))];
        Object.assign(st, { q: x.q || '', status: x.status || '', sort: x.sort || cfg.defaultSort || null, desc: !!x.desc, view: x.nom });
        redraw();
      } else if (val === 'none') {
        Object.assign(st, { q: '', status: '', sort: cfg.defaultSort || null, desc: !!cfg.defaultDesc, view: null });
        redraw();
      } else if (val === 'save') {
        const r = await UI.modal('Enregistrer la vue', `<p class="help">La vue garde le filtre « ${esc(st.q || 'aucun')} », le statut « ${esc(st.status || 'tous')} » et le tri actuels.</p>` + UI.formHtml([{ key: 'nom', label: 'Nom de la vue', type: 'text', required: true, value: st.status || st.q || '' }]),
          [{ label: 'Annuler', value: null }, { label: 'Enregistrer', value: 'form', primary: true }]);
        if (r && r.nom) {
          const list = v.filter(x => x.nom !== r.nom).concat([{ nom: r.nom, q: st.q, status: st.status, sort: st.sort, desc: st.desc }]);
          st.view = r.nom;
          await S.setParam(viewsKey(cfg.id), JSON.stringify(list), 'Vues du tableau ' + (cfg.title || cfg.id));
          UI.toast('Vue « ' + r.nom + ' » enregistrée', 'ok');
        } else redraw();
      } else if (val === 'del') {
        const r = await UI.modal('Supprimer une vue', UI.formHtml([{ key: 'nom', label: 'Vue', type: 'select', options: v.map(x => x.nom), required: true }]),
          [{ label: 'Annuler', value: null }, { label: 'Supprimer', value: 'form', primary: true }]);
        if (r && r.nom) {
          if (st.view === r.nom) st.view = null;
          await S.setParam(viewsKey(cfg.id), JSON.stringify(v.filter(x => x.nom !== r.nom)), 'Vues du tableau ' + (cfg.title || cfg.id));
        } else redraw();
      }
    };
  };

  // =============== PIÈCES JOINTES ===============
  const PJ_MAX = 25 * 1024 * 1024;
  UI.attachCount = (table, id) => S.all('pieces_jointes').filter(p => p.table_name === table && p.row_id === id).length;
  UI.attachBtn = function (table, id) {
    const n = UI.attachCount(table, id);
    return `<button class="mini pj ${n ? 'has' : ''}" data-pj title="${n ? n + ' pièce(s) jointe(s)' : 'Joindre un scan ou un fichier'}">${UI.lu('paperclip')}${n ? ' ' + n : ''}</button>${n ? `<button class="mini eye" data-eye title="Voir les pièces jointes (${n})">${UI.lu('eye')}${UI.lu('chevron-down', 'chev')}</button>` : ''}`;
  };
  // Ouvrir une pièce jointe avec le logiciel habituel de Windows
  UI.openAttachment = async function (pid) {
    const p = S.get('pieces_jointes', pid);
    if (!p) return;
    if (API.host !== 'windows') UI.toast('Ouverture du fichier dans le logiciel Windows : ' + p.nom);
    try { await API.call({ op: 'openAttachment', path: p.chemin }); } catch (e) { UI.toast(e.message, 'err'); }
  };
  const pjIcon = nom => /\.(png|jpe?g|gif|bmp|webp|tiff?|heic)$/i.test(nom || '') ? 'file-image' : 'file-text';
  // Liste déroulante sous le bouton œil : un clic ouvre le fichier
  UI.attachMenu = function (btn, table, id) {
    document.querySelectorAll('.pj-pop').forEach(x => x.remove());
    const list = S.all('pieces_jointes').filter(p => p.table_name === table && p.row_id === id);
    const pop = document.createElement('div');
    pop.className = 'pj-pop';
    pop.innerHTML = `<div class="pj-pop-h">${UI.lu('paperclip')} ${list.length} pièce${list.length > 1 ? 's' : ''} jointe${list.length > 1 ? 's' : ''}</div>` +
      list.map(p => `<button class="pj-it" data-id="${p.id}">${UI.lu(pjIcon(p.nom))}<span><b>${esc(p.nom)}</b><small>${size(p.taille || 0)} · ajouté le ${U.fmtDate(p.ajoute_le)}</small></span>${UI.lu('external-link', 'go')}</button>`).join('') +
      `<button class="pj-it pj-manage">${UI.lu('plus')}<span><b>Ajouter ou retirer…</b></span></button>`;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.min(r.right - w, window.innerWidth - w - 8); if (left < 8) left = 8;
    let top = r.bottom + 4; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esck, true); };
    const out = e => { if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
    const esck = e => { if (e.key === 'Escape') close(); };
    setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', esck, true); });
    pop.querySelectorAll('.pj-it[data-id]').forEach(b => b.onclick = () => { close(); UI.openAttachment(Number(b.dataset.id)); });
    pop.querySelector('.pj-manage').onclick = () => { close(); btn.parentElement.querySelector('[data-pj]').click(); };
  };
  const size = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' ko';
  UI.attachments = function (table, id, label) {
    const draw = ov => {
      const list = S.all('pieces_jointes').filter(p => p.table_name === table && p.row_id === id);
      ov.querySelector('.pj-list').innerHTML = list.length
        ? `<table class="mini-t">${list.map(p => `<tr><td>${UI.lu(pjIcon(p.nom), 'pj-fi')} <a class="pj-open" data-id="${p.id}">${esc(p.nom)}</a></td><td class="muted nowrap">${size(p.taille || 0)} · ${U.fmtDate(p.ajoute_le)}</td><td class="nowrap"><button class="mini" data-open="${p.id}">Ouvrir</button><button class="mini del" data-rm="${p.id}" title="Retirer">🗑</button></td></tr>`).join('')}</table>`
        : '<p class="help">Aucune pièce jointe pour cette ligne.</p>';
      ov.querySelectorAll('[data-open], .pj-open').forEach(b => b.onclick = () => open(Number(b.dataset.open || b.dataset.id)));
      ov.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
        const p = S.get('pieces_jointes', Number(b.dataset.rm));
        await UI.act('Pièce jointe retirée', async () => {
          const r = await API.call({ op: 'deleteAttachment', path: p.chemin });
          if (S.rec && r && r.trash) S.rec.push({ k: 'file', trash: r.trash, path: p.chemin });
          await S.remove('pieces_jointes', p.id);
        }, '« ' + p.nom + ' » retiré');
        draw(ov);
      });
    };
    const open = pid => UI.openAttachment(pid);
    UI.modal('Pièces jointes' + (label ? ' : ' + label : ''), `<div class="pj-list"></div>
      <div class="pj-drop"><label class="btn primary file">＋ Ajouter un fichier (scan, PDF, photo…)<input type="file" multiple hidden></label><span class="help">ou glisse les fichiers ici · 25 Mo au plus par fichier</span></div>
      <p class="help">Les fichiers sont copiés dans le dossier du logiciel (Donnees\\PiecesJointes) et sauvegardés avec lui.</p>`,
      [{ label: 'Fermer', value: null, primary: true }], {
        wide: true, onOpen: ov => {
          draw(ov);
          const add = async files => {
            for (const f of files) {
              if (f.size > PJ_MAX) { UI.toast('« ' + f.name + ' » dépasse 25 Mo', 'err'); continue; }
              const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(f); });
              const r = await API.call({ op: 'saveAttachment', table, rowId: id, name: f.name, base64: b64 });
              await S.insert('pieces_jointes', { table_name: table, row_id: id, nom: f.name, chemin: r.path, taille: f.size, ajoute_le: todayIso() });
            }
            draw(ov);
            UI.toast(files.length > 1 ? files.length + ' fichiers joints' : 'Fichier joint', 'ok');
          };
          const inp = ov.querySelector('input[type=file]');
          inp.onchange = () => { add([...inp.files]); inp.value = ''; };
          const drop = ov.querySelector('.modal');
          drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag'); });
          drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
          drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('drag'); if (e.dataTransfer.files.length) add([...e.dataTransfer.files]); });
        }
      });
  };

  // =============== RAPPELS WINDOWS À HEURE FIXE ===============
  const slots = () => String(S.param('rappel_heures', '08:00, 14:00')).split(/[,;\s]+/).map(x => x.trim()).filter(x => /^\d{1,2}[:h]\d{2}$/.test(x)).map(x => x.replace('h', ':').padStart(5, '0'));
  const done = new Set();
  App.rappelTexte = function () {
    const C = App.C;
    const urg = C.events.filter(e => e.urgent);
    return { title: 'SUIVI ATTACHÉ(E) DE DIRECTION : ' + urg.length + ' urgence' + (urg.length > 1 ? 's' : ''), text: urg.slice(0, 4).map(e => '• ' + e.quoi).join('\n') + (urg.length > 4 ? '\n… et ' + (urg.length - 4) + ' autre(s)' : ''), n: urg.length };
  };
  App.rappel = async function (force) {
    if (App.locked) return;
    const r = App.rappelTexte();
    if (!r.n && !force) return;
    try { await API.call({ op: 'notify', title: r.n ? r.title : 'SUIVI ATTACHÉ(E) DE DIRECTION', text: r.n ? r.text : 'Aucune urgence pour le moment.' }); } catch (e) { console.warn(e); }
  };
  App.startRappels = function () {
    const hm = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const day = () => todayIso();
    // Les heures déjà passées à l'ouverture ne déclenchent rien : la fenêtre d'ouverture montre déjà les urgences.
    for (const s of slots()) if (s <= hm()) done.add(day() + ' ' + s);
    setInterval(() => {
      if (S.param('rappel_actif', 'oui') !== 'oui') return;
      const now = hm();
      for (const s of slots()) {
        const k = day() + ' ' + s;
        if (s <= now && !done.has(k)) { done.add(k); App.C = L.compute(); App.rappel(false); }
      }
    }, 30000);
  };

  // =============== CONTRÔLES À LA SAISIE ===============
  // N° de BC déjà utilisé sur une autre ligne
  UI.checkBc = function (o, k, v) {
    if (!/_num$/.test(k) || U.isBlank(v) || /vérifier/i.test(String(v))) return null;
    const keys = ['eies_num', 'pb_num', 'eval_num', 'ai_num'];
    const twin = S.all('bons_commande').find(b => keys.some(kk => !(b.id === o.id && kk === k) && String(b[kk] || '').trim().toLowerCase() === String(v).trim().toLowerCase()));
    return twin ? 'Attention : le N° « ' + v + ' » est déjà noté pour ' + (twin.projet || 'un autre projet') + '.' : null;
  };
  // Facture : même fournisseur et même ligne déjà présents
  UI.checkFacture = function (o, k, v) {
    if (k !== 'ligne' && k !== 'fournisseur') return null;
    const r = Object.assign({}, o.row, { [k]: v });
    if (U.isBlank(r.fournisseur) || U.isBlank(r.ligne)) return null;
    const twin = S.all('factures').find(f => f.id !== o.id && U.norm(f.fournisseur) === U.norm(r.fournisseur) && U.norm(f.ligne) === U.norm(r.ligne));
    return twin ? 'Attention : la ligne « ' + r.ligne + ' » existe déjà chez ' + r.fournisseur + '.' : null;
  };
  // Montant négatif dans un tableau
  UI.checkMoney = function (cfg, c, v) { return c.type === 'money' && typeof v === 'number' && v < 0 && cfg.table === 'frais_pdg' ? 'Le montant des frais du PDG s’écrit toujours positif : le sens se calcule avec le type.' : null; };

  // =============== AVANCEMENT DES PROJETS (rapport du jeudi) ===============
  P.rapportJeudi = function () {
    const C = App.C, T = C.today;
    const pct = v => v === null || v === undefined ? '' : Math.round(v * 100) + ' %';
    const projets = (C.projetsRang || C.projets).filter(o => o.row.nom);
    const bloq = projets.filter(o => !U.isBlank(o.row.point_bloquant));
    const maj = projets.filter(o => o.maj === 'À METTRE À JOUR');
    const bcv = C.bc.filter(o => o.aVerifier > 0);
    const bcf = C.bc.filter(o => o.reste > 0);
    const urg = C.events.filter(e => e.date - T <= 7);
    const td = v => `<td><div class="c w">${esc(v === null || v === undefined ? '' : v)}</div></td>`;
    let h = `<p><b>Point des projets du ${U.fmtDate(U.iso(C.prochainPoint))}</b> · préparé le ${U.fmtDate(U.iso(T))} · ${projets.length} projets suivis, ${bloq.length} bloqué(s), ${maj.length} à mettre à jour, ${C.bcTotals.aVerifier} N° de BC à vérifier.</p>`;
    if (bloq.length) h += `<h3>Points bloquants</h3><table class="ptab"><thead><tr><th>Projet</th><th>Point bloquant</th><th>Prochaine action</th></tr></thead><tbody>${bloq.map(o => '<tr>' + td(o.row.nom) + td(o.row.point_bloquant) + td(o.row.prochaine_action) + '</tr>').join('')}</tbody></table>`;
    // Les études cochées sur la page Projets
    const ET = { pb: ['Permis de bâtir', 'etape_commune', 'point_commune'], ai: ['Autorisation (MINEE)', 'etape_minee', 'point_minee'], eies: ['EIES (MINEPDED)', 'etape_eies', 'point_eies'], eval: ['Évaluation de site', 'etape_eval', 'point_eval'] };
    const sel = P.etudesSel ? P.etudesSel() : ['pb', 'ai', 'eies', 'eval'];
    const pList = sel.length < 4 ? projets.filter(o => sel.some(e => !U.isBlank(o.row[ET[e][1]]))) : projets;
    h += `<h3>Avancement des projets${sel.length < 4 ? ' : ' + sel.map(e => ET[e][0]).join(', ') : ''}</h3><table class="ptab"><thead><tr><th>Projet</th>${sel.map(e => `<th>Étape ${ET[e][0]}</th><th>Point ${ET[e][0]}</th>`).join('')}<th>Prochaine action</th><th>Dernier point</th><th>Avanc.</th><th>Situation</th></tr></thead><tbody>${pList.map(o => '<tr>' + td(o.row.nom) + sel.map(e => td(o.row[ET[e][1]]) + td(o.row[ET[e][2]])).join('') + td(o.row.prochaine_action) + td(U.fmtDate(o.row.date_point)) + `<td class="num">${pct(o.global)}</td>` + td(o.situation) + '</tr>').join('')}</tbody></table>`;
    if (bcv.length) h += `<h3>Bons de commande : N° à vérifier avec le DG</h3><table class="ptab"><thead><tr><th>Projet</th><th>EIES</th><th>Permis de bâtir</th><th>Évaluation site</th><th>Autorisation</th></tr></thead><tbody>${bcv.map(o => '<tr>' + td(o.row.projet) + td(o.row.eies_num) + td(o.row.pb_num) + td(o.row.eval_num) + td(o.row.ai_num) + '</tr>').join('')}</tbody></table>`;
    if (bcf.length) h += `<h3>Prestations obtenues à facturer</h3><table class="ptab"><thead><tr><th>Projet</th><th class="num">Reste à facturer (estimé)</th></tr></thead><tbody>${bcf.map(o => '<tr>' + td(o.row.projet) + `<td class="num">${U.fmtNum(o.reste)}</td></tr>`).join('')}</tbody></table>`;
    h += `<h3>Urgences et échéances des 7 prochains jours</h3>${urg.length ? `<table class="ptab"><thead><tr><th>Date</th><th>Quoi</th><th>Sujet</th><th>Statut</th></tr></thead><tbody>${urg.map(e => '<tr>' + td(U.fmtDate(U.iso(e.date))) + td(e.quoi) + td(e.sujet) + td(e.statut) + '</tr>').join('')}</tbody></table>` : '<p>Rien à signaler.</p>'}`;
    UI.printDoc('Avancement des projets', h, true);
  };

  // =============== RÉGLAGES : rappels et copie externe ===============
  P.cardRappels = function (el) {
    const c = P.card(el, 'Rappels Windows des urgences');
    c.innerHTML = UI.formHtml([
      { key: 'rappel_actif', label: 'Rappels', type: 'select', options: ['oui', 'non'], value: S.param('rappel_actif', 'oui') },
      { key: 'rappel_heures', label: 'Heures des rappels (séparées par une virgule)', type: 'text', value: S.param('rappel_heures', '08:00, 14:00'), help: 'Une bulle Windows s’affiche près de l’horloge, même si le logiciel est réduit. Un clic dessus ouvre les urgences.' }
    ]) + '<div class="btn-row"><button class="btn primary" data-rs>Enregistrer</button><button class="btn" data-rt>Tester le rappel maintenant</button></div>';
    c.querySelector('[data-rs]').onclick = async () => {
      const f = UI.readForm(c);
      const bad = String(f.rappel_heures || '').split(/[,;\s]+/).filter(Boolean).find(x => !/^\d{1,2}[:h]\d{2}$/.test(x));
      if (bad) return UI.fieldError(c, 'rappel_heures', '« ' + bad + ' » n’est pas une heure (ex. 08:00).');
      await S.setParam('rappel_actif', f.rappel_actif || 'oui', 'Rappels Windows');
      await S.setParam('rappel_heures', f.rappel_heures || '08:00, 14:00', 'Heures des rappels');
      UI.toast('Rappels enregistrés', 'ok');
    };
    c.querySelector('[data-rt]').onclick = () => App.rappel(true);
  };
  P.cardCopie = function (el) {
    const c = P.card(el, 'Copie des sauvegardes sur une clé USB ou OneDrive');
    const dir = S.param('dossier_copie', '');
    c.innerHTML = `<p>${dir ? 'Dossier de copie : <code>' + esc(dir) + '</code>' : 'Aucun dossier choisi pour l’instant.'}</p>
      <p class="help">Chaque jour, la sauvegarde du jour est aussi copiée dans ce dossier (sous-dossier « Tableau de bord AD - sauvegardes », durée réglable dans Paramètres › Sauvegardes). Si la clé USB n’est pas branchée, la copie se fait la prochaine fois.</p>
      <div class="btn-row"><button class="btn primary" data-cd>Choisir le dossier…</button>${dir ? '<button class="btn" data-cn>Copier maintenant</button><button class="btn danger" data-cx>Ne plus copier</button>' : ''}</div>`;
    c.querySelector('[data-cd]').onclick = async () => {
      const r = await API.call({ op: 'chooseCopyDir' });
      if (r && r.path) { await S.setParam('dossier_copie', r.path, 'Dossier de copie des sauvegardes'); UI.toast('Dossier de copie choisi', 'ok'); }
    };
    const cn = c.querySelector('[data-cn]');
    if (cn) cn.onclick = async () => {
      try { const r = await API.call({ op: 'copyNow' }); UI.toast(r && r.copied ? 'Copie faite : ' + r.path : (r && r.reason) || 'Copie impossible', r && r.copied ? 'ok' : 'err'); }
      catch (e) { UI.toast(e.message || String(e), 'err'); }
    };
    const cx = c.querySelector('[data-cx]');
    if (cx) cx.onclick = async () => { await S.setParam('dossier_copie', null, 'Dossier de copie des sauvegardes'); UI.toast('Copie arrêtée'); };
  };
})(window);
