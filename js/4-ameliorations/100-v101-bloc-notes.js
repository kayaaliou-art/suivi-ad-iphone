// v101 (28/11) : Bloc-notes sur le PC et le téléphone.
// Une note est un numéro important, une information, un rappel ou un travail à faire.
// Elle peut avoir une échéance, une cloche de rappel (date et heure) et passer dans les urgences si on le veut.
// Tout est relié : recherche (Ctrl + K), urgences, accueil (remplace le pense-bête), bouton « Créer ».
// Les anciens pense-bêtes sont repris une fois dans le bloc-notes.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L, API = G.API;
  if (!P || !App || !UI || !S || !U || !L) return;
  const esc = U.esc, lu = (n) => UI.lu(n) || '';
  const T_ = 'bloc_notes';
  // Les numéros lus sur la page sont du texte : on retrouve la note que son id soit un nombre ou du texte.
  const noteDe = (id) => S.get(T_, id) || S.all(T_).find((r) => String(r.id) === String(id)) || null;
  const TYPES = {
    travail: { lib: 'Travail à faire', court: 'À faire', ic: 'list-todo' },
    rappel: { lib: 'Rappel', court: 'Rappel', ic: 'bell-ring' },
    numero: { lib: 'Numéro important', court: 'Numéro', ic: 'phone' },
    info: { lib: 'Information', court: 'Info', ic: 'info' },
  };
  const par = (cle, libelle, def, aide) => { if (L.PARAMS && !L.PARAMS.some((x) => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Bloc-notes', aide }); };
  par('notes_bientot_jours', 'Bloc-notes : une note devient « bientôt » ce nombre de jours avant son échéance', '2');
  par('notes_rappel_report_min', 'Bloc-notes : « Rappeler plus tard » repousse la cloche de (minutes)', '60');
  par('notes_visible_defaut', 'Bloc-notes : une nouvelle note est visible par (moi / tous)', 'moi', 'moi : seulement la personne qui l’écrit. tous : tous les comptes qui voient le bloc-notes.');
  par('notes_urgences_defaut', 'Bloc-notes : une nouvelle note avec une date passe dans les urgences (oui / non)', 'non');
  par('notes_accueil_nombre', 'Bloc-notes : nombre de notes montrées sur l’accueil', '5');
  const nb = (cle, def) => { const v = U.num(S.param(cle, String(def))); return v === null || v < 0 ? def : v; };

  // Page dans le menu, juste après les tâches récurrentes
  if (!App.MENU.some((g) => g.items.some((it) => it[0] === T_))) {
    const g0 = App.MENU[0]; const k = g0.items.findIndex((it) => it[0] === 'taches');
    g0.items.splice(k >= 0 ? k + 1 : g0.items.length, 0, [T_, 'Bloc-notes', 'notebook-pen']);
  }
  if (P.nomTable) { const n0 = P.nomTable; P.nomTable = (t) => (t === T_ ? 'Bloc-notes' : n0(t)); }

  const moi = () => (App.session && App.session.user) || S.param('utilisateur', '') || '';
  const visibles = () => S.all(T_).filter((n) => n.visible === 'tous' || !n.auteur || n.auteur === moi());
  const today = () => U.todayReal();
  const dateDe = (n) => n.echeance || n.rappel_date || '';
  const estFait = (n) => !U.isBlank(n.fait_le);
  const etat = (n, T) => {
    if (estFait(n)) return { ton: 'vert', lib: 'Fait' };
    const d = U.dn(dateDe(n));
    if (d === null) return { ton: n.type === 'numero' ? 'bleu' : 'gris', lib: '' };
    const j = d - T;
    if (j < 0) return { ton: 'rouge', lib: (-j) + ' j de retard', j };
    if (j === 0) return { ton: 'ambre', lib: 'Aujourd’hui', j };
    if (j <= nb('notes_bientot_jours', 2)) return { ton: 'ambre', lib: 'Dans ' + j + ' j', j };
    return { ton: 'bleu', lib: 'Dans ' + j + ' j', j };
  };
  const titreDe = (n) => String(n.titre || '').trim() || String(n.texte || n.numero || '').split('\n')[0].slice(0, 80) || 'Note';
  const heureTxt = (h) => (h ? ' à ' + String(h).replace(':', ' h ') : '');
  const telHref = (s) => 'tel:' + String(s || '').replace(/[^\d+]/g, '');

  // ---------- Reprise des anciens pense-bêtes (une fois) ----------
  let repris = false;
  const reprendre = async () => {
    if (repris || S.param('bloc_notes_repris', '') === 'oui') return; repris = true;
    let l = []; try { l = JSON.parse(S.param('pense_bete', '[]')) || []; } catch (e) { l = []; }
    const rows = l.filter((x) => x && String(x.t || '').trim()).map((x, i) => ({ type: x.d ? 'travail' : 'info', titre: String(x.t).split('\n')[0].slice(0, 80), texte: String(x.t), echeance: x.d || '', fait_le: x.done ? U.iso(today()) : '', urgences: 'non', visible: 'tous', auteur: moi(), cree_le: U.iso(today()), ordre: i + 1 }));
    try { if (rows.length) await S.batchInsert(T_, rows); await S.setParamCalme('bloc_notes_repris', 'oui', 'Bloc-notes : pense-bêtes repris'); } catch (e) { console.warn('Bloc-notes : reprise', e); }
  };

  // ---------- Formulaire ----------
  P.noteBloc = async function (id, modele) {
    const n = id ? noteDe(id) : null;
    const v = Object.assign({ type: 'travail', titre: '', texte: '', numero: '', contact: '', echeance: '', rappel_date: '', rappel_heure: '', urgences: S.param('notes_urgences_defaut', 'non') === 'oui' ? 'oui' : 'non', visible: S.param('notes_visible_defaut', 'moi') === 'tous' ? 'tous' : 'moi', epingle: '' }, modele || {}, n || {});
    const cloche = !!(v.rappel_date || v.rappel_heure);
    const html = `<div class="bn-f">
      <div class="bn-types" role="radiogroup" aria-label="Type de note">${Object.entries(TYPES).map(([k, t]) => `<label class="bn-type"><input type="radio" name="bn-type" value="${k}" ${v.type === k ? 'checked' : ''}><span>${lu(t.ic)}${esc(t.lib)}</span></label>`).join('')}</div>
      <label class="bn-l">Titre<input name="bn-titre" value="${esc(v.titre)}" placeholder="En quelques mots" maxlength="120"></label>
      <div class="bn-num"><label class="bn-l">Numéro<input name="bn-numero" value="${esc(v.numero)}" inputmode="tel" placeholder="ex. 6 99 00 00 00"></label><label class="bn-l">De qui<input name="bn-contact" value="${esc(v.contact)}" placeholder="Nom, service"></label></div>
      <label class="bn-l">Détail<textarea name="bn-texte" rows="4" placeholder="Ce qu’il faut retenir">${esc(v.texte)}</textarea></label>
      <div class="bn-2"><label class="bn-l">Échéance<input type="date" name="bn-echeance" value="${esc(v.echeance)}"></label>
        <label class="bn-l bn-ck"><input type="checkbox" name="bn-cloche" ${cloche ? 'checked' : ''}><span>${lu('bell')} Cloche de rappel</span></label></div>
      <div class="bn-2 bn-rap" ${cloche ? '' : 'hidden'}><label class="bn-l">Me rappeler le<input type="date" name="bn-rdate" value="${esc(v.rappel_date)}"></label><label class="bn-l">à<input type="time" name="bn-rheure" value="${esc(v.rappel_heure || '08:00')}"></label></div>
      <div class="bn-choix"><span>Avec la date</span>
        <label class="bn-pill"><input type="radio" name="bn-urg" value="oui" ${v.urgences === 'oui' ? 'checked' : ''}><span>${lu('triangle-alert')} Passer dans les urgences</span></label>
        <label class="bn-pill"><input type="radio" name="bn-urg" value="non" ${v.urgences !== 'oui' ? 'checked' : ''}><span>${lu('notebook-pen')} Garder dans le bloc-notes</span></label></div>
      <div class="bn-choix"><span>Visible par</span>
        <label class="bn-pill"><input type="radio" name="bn-vis" value="moi" ${v.visible !== 'tous' ? 'checked' : ''}><span>Moi seul</span></label>
        <label class="bn-pill"><input type="radio" name="bn-vis" value="tous" ${v.visible === 'tous' ? 'checked' : ''}><span>Tout le monde</span></label>
        <label class="bn-pill"><input type="checkbox" name="bn-epingle" ${v.epingle === 'oui' ? 'checked' : ''}><span>${lu('pin')} Épingler en haut</span></label></div>
    </div>`;
    let lu_ = null;
    const lire = (ov) => {
      const q = (s) => ov.querySelector(s);
      const type = (q('[name=bn-type]:checked') || {}).value || 'travail';
      const o = { type, titre: q('[name=bn-titre]').value.trim(), texte: q('[name=bn-texte]').value.trim(), numero: type === 'numero' ? q('[name=bn-numero]').value.trim() : (v.numero || ''), contact: type === 'numero' ? q('[name=bn-contact]').value.trim() : (v.contact || ''),
        echeance: q('[name=bn-echeance]').value || '', urgences: (q('[name=bn-urg]:checked') || {}).value || 'non', visible: (q('[name=bn-vis]:checked') || {}).value || 'moi', epingle: q('[name=bn-epingle]').checked ? 'oui' : '' };
      if (q('[name=bn-cloche]').checked) { o.rappel_date = q('[name=bn-rdate]').value || o.echeance || U.iso(today()); o.rappel_heure = q('[name=bn-rheure]').value || '08:00'; } else { o.rappel_date = ''; o.rappel_heure = ''; }
      if (!o.titre && !o.texte && !o.numero) { UI.toast('Écris au moins un titre, un détail ou un numéro.', 'err'); return null; }
      if (n && (n.rappel_date !== o.rappel_date || n.rappel_heure !== o.rappel_heure)) o.rappel_vu = '';
      return o;
    };
    const boutons = [];
    if (n) boutons.push({ label: 'Supprimer', value: 'suppr', danger: true });
    boutons.push({ label: 'Annuler', value: null }, { label: n ? 'Enregistrer' : 'Ajouter la note', value: 'ok', primary: true, validate: (ov) => !!(lu_ = lire(ov)) });
    const r = await UI.modal(n ? 'Modifier la note' : 'Nouvelle note', html, boutons, { onOpen: (ov) => {
      const maj = () => { const t = (ov.querySelector('[name=bn-type]:checked') || {}).value; ov.querySelector('.bn-num').hidden = t !== 'numero'; ov.querySelector('.bn-rap').hidden = !ov.querySelector('[name=bn-cloche]').checked;
        if (t === 'rappel' && !ov.querySelector('[name=bn-cloche]').dataset.touche && !ov.querySelector('[name=bn-cloche]').checked) { ov.querySelector('[name=bn-cloche]').checked = true; ov.querySelector('.bn-rap').hidden = false; } };
      ov.querySelectorAll('[name=bn-type]').forEach((x) => x.addEventListener('change', maj));
      ov.querySelector('[name=bn-cloche]').addEventListener('change', (e) => { e.target.dataset.touche = '1'; maj(); if (e.target.checked) demanderPermission(); });
      maj(); (ov.querySelector('[name=bn-titre]') || {}).focus && ov.querySelector('[name=bn-titre]').focus();
    } });
    if (r === 'suppr' && n) { await S.undoable('Note supprimée', () => S.remove(T_, n.id)); UI.toastUndo && UI.toastUndo('Note supprimée'); App.render(); return; }
    if (r !== 'ok' || !lu_) return;
    if (n) await S.undoable('Note modifiée', () => S.update(T_, n.id, lu_));
    else { lu_.auteur = moi(); lu_.cree_le = U.iso(today()); lu_.ordre = S.all(T_).length + 1; await S.undoable('Note ajoutée', () => S.insert(T_, lu_)); }
    UI.toastUndo && UI.toastUndo(n ? 'Note modifiée' : 'Note ajoutée');
    if (lu_.rappel_date) demanderPermission();
    App.render();
  };
  const basculerFait = async (n) => { await S.undoable(estFait(n) ? 'Note remise à faire' : 'Note faite', () => S.update(T_, n.id, { fait_le: estFait(n) ? '' : U.iso(today()) })); App.render(); };
  const supprimerNote = async (n) => {
    const ok = await UI.modal('Supprimer la note', `<p>Supprimer « ${esc(titreDe(n))} » ?</p><p class="help">Tu pourras l’annuler juste après avec « Annuler » (Ctrl + Z sur PC).</p>`, [{ label: 'Garder', value: false }, { label: 'Supprimer', value: true, danger: true, primary: true }]);
    if (!ok) return;
    try { await S.undoable('Note supprimée', () => S.remove(T_, n.id)); UI.toastUndo && UI.toastUndo('Note supprimée'); }
    catch (e) { UI.toast(e.message || String(e), 'err'); }
    App.render();
  };
  P.supprimerNote = supprimerNote;
  const basculerEpingle = async (n) => { await S.update(T_, n.id, { epingle: n.epingle === 'oui' ? '' : 'oui' }); App.render(); };

  // ---------- Carte d’une note ----------
  const carte = (n, T, compacte) => {
    const t = TYPES[n.type] || TYPES.info, e = etat(n, T);
    const d = n.echeance ? `<span title="Échéance">${lu('calendar-days')} ${esc(U.fmtDate(n.echeance))}</span>` : '';
    const c = n.rappel_date ? `<span class="bn-cl" title="Cloche de rappel">${lu('bell')} ${esc(U.fmtDate(n.rappel_date))}${esc(heureTxt(n.rappel_heure))}</span>` : '';
    const u = n.urgences === 'oui' && dateDe(n) && !estFait(n) ? `<span class="bn-urg">${lu('triangle-alert')} Urgences</span>` : '';
    const num = n.type === 'numero' && n.numero ? `<div class="bn-tel"><a href="${esc(telHref(n.numero))}" data-bn-stop>${lu('phone')}<b>${esc(n.numero)}</b></a>${n.contact ? `<small>${esc(n.contact)}</small>` : ''}<button class="bn-ic" data-bn-copie="${n.id}" title="Copier le numéro" aria-label="Copier le numéro">${lu('copy')}</button></div>` : '';
    return `<article class="bn-carte ${e.ton} ${estFait(n) ? 'fait' : ''} ${compacte ? 'compacte' : ''}" data-bn="${n.id}" tabindex="0">
      <header><span class="bn-badge">${lu(t.ic)}${esc(t.court)}</span>${n.epingle === 'oui' ? `<span class="bn-pin" title="Épinglée">${lu('pin')}</span>` : ''}${e.lib ? `<span class="bn-etat">${esc(e.lib)}</span>` : ''}</header>
      <h3>${esc(titreDe(n))}</h3>
      ${num}
      ${n.texte && n.texte !== titreDe(n) ? `<p>${esc(n.texte).replace(/\n/g, '<br>')}</p>` : ''}
      ${d || c || u ? `<div class="bn-meta">${d}${c}${u}</div>` : ''}
      ${compacte ? '' : `<footer><button class="bn-b" data-bn-fait="${n.id}">${lu(estFait(n) ? 'rotate-ccw' : 'check')}${estFait(n) ? 'Remettre à faire' : 'Fait'}</button><button class="bn-b" data-bn-pin="${n.id}">${lu('pin')}${n.epingle === 'oui' ? 'Désépingler' : 'Épingler'}</button><button class="bn-b bn-suppr" data-bn-suppr="${n.id}" title="Supprimer cette note">${lu('trash-2')}Supprimer</button>${n.visible === 'tous' ? '<span class="bn-vis">Partagée</span>' : ''}</footer>`}
    </article>`;
  };
  const relier = (box) => {
    box.querySelectorAll('[data-bn]').forEach((c) => {
      const ouvrir = (e) => { if (e.target.closest('[data-bn-stop],button')) return; P.noteBloc(c.dataset.bn); };
      c.addEventListener('click', ouvrir); c.addEventListener('keydown', (e) => { if (e.key === 'Enter') ouvrir(e); });
    });
    box.querySelectorAll('[data-bn-fait]').forEach((b) => { b.onclick = () => { const n = noteDe(b.dataset.bnFait); if (n) basculerFait(n); }; });
    box.querySelectorAll('[data-bn-suppr]').forEach((b) => { b.onclick = () => { const n = noteDe(b.dataset.bnSuppr); if (n) supprimerNote(n); }; });
    box.querySelectorAll('[data-bn-pin]').forEach((b) => { b.onclick = () => { const n = noteDe(b.dataset.bnPin); if (n) basculerEpingle(n); }; });
    box.querySelectorAll('[data-bn-copie]').forEach((b) => { b.onclick = () => { const n = noteDe(b.dataset.bnCopie); try { navigator.clipboard.writeText(n.numero); UI.toast('Numéro copié', 'ok'); } catch (e) { UI.toast(n.numero); } }; });
  };
  const trier = (l, T) => l.slice().sort((a, b) => (estFait(a) ? 1 : 0) - (estFait(b) ? 1 : 0) || (b.epingle === 'oui' ? 1 : 0) - (a.epingle === 'oui' ? 1 : 0)
    || (U.dn(dateDe(a)) ?? 1e9) - (U.dn(dateDe(b)) ?? 1e9) || String(b.cree_le || '').localeCompare(String(a.cree_le || '')));

  // ---------- Page ----------
  let filtre = 'tout', q = '', voirFaites = false;
  P[T_] = function (el, C) {
    reprendre();
    const T = C.today, L0 = visibles();
    const ouvertes = L0.filter((n) => !estFait(n));
    const cpt = { tout: ouvertes.length, retard: ouvertes.filter((n) => etat(n, T).ton === 'rouge').length, cloche: ouvertes.filter((n) => n.rappel_date).length, urg: ouvertes.filter((n) => n.urgences === 'oui' && dateDe(n)).length, numero: L0.filter((n) => n.type === 'numero').length };
    P.head(el, 'Bloc-notes', 'Note un numéro, une information, un rappel ou un travail à faire. Mets une cloche pour être prévenu, et envoie la note dans les urgences si tu veux.', [{ label: '＋ Nouvelle note', primary: true, run: () => P.noteBloc() }]);
    const k = P.section(el, 'kpis small bn-kpis');
    const kp = (cle, label, val, tone) => `<button class="kpi ${tone} link ${filtre === cle ? 'on' : ''}" data-bn-k="${cle}"><div class="kpi-l">${esc(label)}</div><div class="kpi-v">${val}</div></button>`;
    k.innerHTML = kp('tout', 'À suivre', cpt.tout, 'neutre') + kp('retard', 'En retard', cpt.retard, cpt.retard ? 'red' : 'green') + kp('cloche', 'Avec cloche', cpt.cloche, 'orange') + kp('urg', 'Dans les urgences', cpt.urg, cpt.urg ? 'red' : 'grey') + kp('numero', 'Numéros', cpt.numero, 'blue');
    const f = P.section(el, 'bn-filtres');
    f.innerHTML = `<label class="bn-q">${lu('search')}<input type="search" placeholder="Chercher dans les notes" value="${esc(q)}" aria-label="Chercher dans les notes"></label>
      <div class="bn-puces">${[['tout', 'Toutes', ouvertes.length]].concat(Object.entries(TYPES).map(([k2, t]) => [k2, t.lib, ouvertes.filter((n) => n.type === k2).length])).map(([k2, l, c]) => `<button class="bn-puce ${filtre === k2 ? 'on' : ''}" data-bn-f="${k2}">${k2 !== 'tout' ? lu(TYPES[k2].ic) : ''}${esc(l)}<b>${c}</b></button>`).join('')}
      <button class="bn-puce ${voirFaites ? 'on' : ''}" data-bn-faites>${lu('circle-check-big')}Faites<b>${L0.length - ouvertes.length}</b></button></div>`;
    const liste = P.section(el, 'bn-grille');
    const dessiner = () => {
      const nq = U.norm(q).split(/\s+/).filter(Boolean);
      let l = L0.filter((n) => voirFaites ? estFait(n) : !estFait(n) || filtre === 'numero');
      if (filtre === 'retard') l = l.filter((n) => etat(n, T).ton === 'rouge');
      else if (filtre === 'cloche') l = l.filter((n) => n.rappel_date);
      else if (filtre === 'urg') l = l.filter((n) => n.urgences === 'oui' && dateDe(n));
      else if (TYPES[filtre]) l = l.filter((n) => n.type === filtre);
      if (nq.length) l = l.filter((n) => { const s = U.norm([n.titre, n.texte, n.numero, n.contact, (TYPES[n.type] || {}).lib].join(' ')); return nq.every((w) => s.includes(w)); });
      l = trier(l, T);
      liste.innerHTML = l.length ? l.map((n) => carte(n, T)).join('') : `<div class="bn-vide">${lu('notebook-pen')}<b>${q ? 'Aucune note ne correspond.' : voirFaites ? 'Aucune note faite pour le moment.' : 'Rien à noter pour le moment.'}</b><span>${q ? 'Essaie un autre mot.' : 'Touche « Nouvelle note » pour écrire un numéro, une information, un rappel ou un travail.'}</span></div>`;
      relier(liste);
      const h = UI.highlight; if (h && h.table === T_) { UI.highlight = null; const c = liste.querySelector(`[data-bn="${h.id}"]`); if (c) { c.classList.add('bn-flash'); c.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
    };
    const hl = UI.highlight && UI.highlight.table === T_ ? noteDe(UI.highlight.id) : null;
    if (hl) { filtre = 'tout'; q = ''; voirFaites = estFait(hl); }
    dessiner();
    f.querySelector('input').addEventListener('input', (e) => { q = e.target.value; dessiner(); });
    el.querySelectorAll('[data-bn-k]').forEach((b) => { b.onclick = () => { filtre = b.dataset.bnK; voirFaites = false; App.render(); }; });
    f.querySelectorAll('[data-bn-f]').forEach((b) => { b.onclick = () => { filtre = b.dataset.bnF; voirFaites = false; App.render(); }; });
    f.querySelector('[data-bn-faites]').onclick = () => { voirFaites = !voirFaites; filtre = 'tout'; App.render(); };
  };

  // ---------- Accueil : le pense-bête devient un aperçu du bloc-notes ----------
  P.noteForm = function (idx) { if (idx === undefined) return P.noteBloc(); App.go(T_); };
  P.notesCard = function (parent) {
    reprendre();
    const T = today(), tous = visibles().filter((n) => !estFait(n));
    const l = trier(tous, T).slice(0, Math.max(1, nb('notes_accueil_nombre', 5)));
    // La note la plus récente (29/11) : toujours visible sur PC, les autres se déplient.
    const recent = (n) => String(n.cree_le || '') + '|' + String(1e9 + (+n.id || 0));
    const neuve = tous.slice().sort((x, y) => recent(y).localeCompare(recent(x)))[0];
    if (neuve && !l.includes(neuve)) { l.pop(); l.unshift(neuve); }
    const box = document.createElement('div'); box.className = 'notes bn-accueil';
    box.innerHTML = `<div class="notes-h"><h3>${lu('notebook-pen')} Bloc-notes</h3><button class="mini" data-bn-add>${lu('plus')} Noter</button><button class="mini" data-bn-tout>Tout voir</button><button class="mini bn-plier" data-bn-plier aria-expanded="false"></button></div>` +
      (l.length ? `<div class="bn-mini">${l.map((n) => carte(n, T, true)).join('')}</div>` : '<p class="help">Note ici un numéro, une information, un rappel ou un travail à faire.</p>');
    parent.appendChild(box);
    const cartes = [...box.querySelectorAll('.bn-mini > *')];
    if (neuve && cartes[l.indexOf(neuve)]) cartes[l.indexOf(neuve)].classList.add('bn-recente');
    box.querySelector('[data-bn-add]').onclick = () => P.noteBloc();
    box.querySelector('[data-bn-tout]').onclick = () => App.go(T_);
    // Sur PC : la note la plus récente seule, ou toutes ; le choix est gardé sur ce poste.
    const plier = box.querySelector('[data-bn-plier]'), autres = Math.max(0, cartes.length - 1);
    plier.hidden = !autres;
    const montrer = (plie) => {
      box.classList.toggle('bn-plie', plie); plier.setAttribute('aria-expanded', String(!plie));
      plier.innerHTML = (plie ? 'Voir les ' + autres + ' autres ' : 'Réduire ') + '<span class="bn-chev" aria-hidden="true"></span>';
      plier.title = plie ? 'Afficher toutes les notes' : 'Garder seulement la note la plus récente';
      document.dispatchEvent(new Event('bn-accueil'));
    };
    let plie0 = true; try { plie0 = localStorage.getItem('bn_accueil_plie') !== '0'; } catch (e) { /* rien */ }
    montrer(plie0);
    plier.onclick = () => { const p2 = !box.classList.contains('bn-plie'); montrer(p2); try { localStorage.setItem('bn_accueil_plie', p2 ? '1' : '0'); } catch (e) { /* rien */ } };
    relier(box);
  };
  if (App.CREER) for (const [, items] of App.CREER) for (const it of items) if (/pense-bête/i.test(it[0])) { it[0] = 'Note (bloc-notes)'; it[1] = 'notebook-pen'; it[2] = () => P.noteBloc(); }

  // ---------- Urgences : seulement les notes qu’on y envoie ----------
  const ex0 = L.extraCompute;
  L.extraCompute = function (C, ev, T) {
    const r = ex0 ? ex0.apply(this, arguments) : undefined;
    try {
      for (const n of visibles()) {
        if (n.urgences !== 'oui' || estFait(n)) continue;
        const d = U.dn(dateDe(n)); if (d === null) continue;
        ev({ date: d, quoi: (TYPES[n.type] || TYPES.info).court + ' · ' + titreDe(n), statut: d < T ? 'EN RETARD' : (d === T ? 'AUJOURD’HUI' : 'À FAIRE'), sujet: 'Bloc-notes', page: T_, table: T_, rowId: n.id, ord: 71, bloc: 3 });
      }
    } catch (e) { console.warn('Bloc-notes : urgences', e); }
    return r;
  };

  // ---------- Recherche (Ctrl + K) ----------
  const si0 = App.searchIndex;
  App.searchIndex = function () {
    // L’index général des tables montre déjà les notes, mais sans leur type ni leur date : on garde notre ligne.
    const idx = si0.apply(this, arguments).filter((x) => x.table !== T_ && !(x.page === 'recherche' && String(x.detail || '').startsWith(T_ + ' ')));
    try {
      const T = today();
      for (const n of visibles()) {
        const t = TYPES[n.type] || TYPES.info, e = etat(n, T);
        const label = titreDe(n);
        idx.push({ label, detail: 'Bloc-notes · ' + t.lib + (n.numero ? ' · ' + n.numero : '') + (dateDe(n) ? ' · ' + U.fmtDate(dateDe(n)) : '') + (e.lib ? ' · ' + e.lib : ''), page: T_, table: T_, id: n.id,
          txt: U.norm([label, 'bloc-notes note', t.lib, n.texte, n.numero, String(n.numero || '').replace(/\D/g, ''), n.contact, e.lib].join(' ')) });
      }
    } catch (e) { console.warn('Bloc-notes : recherche', e); }
    return idx;
  };

  // ---------- Cloche : rappel à l’heure choisie (PC : notification Windows ; téléphone : notification du téléphone) ----------
  const VUS = 'bn_rappels_vus';
  const vus = () => { try { return JSON.parse(localStorage.getItem(VUS) || '{}') || {}; } catch (e) { return {}; } };
  const marquerVu = (k) => { try { const v = vus(); v[k] = Date.now(); const cles = Object.keys(v); if (cles.length > 300) cles.sort((a, b) => v[a] - v[b]).slice(0, 100).forEach((x) => delete v[x]); localStorage.setItem(VUS, JSON.stringify(v)); } catch (e) { /* mémoire locale indisponible */ } };
  const quand = (n) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(n.rappel_date || ''); if (!m) return null; const h = /^(\d{1,2}):(\d{2})/.exec(n.rappel_heure || '08:00') || [0, 8, 0]; return new Date(+m[1], +m[2] - 1, +m[3], +h[1], +h[2]).getTime(); };
  const windows = () => API && API.host === 'windows';
  function demanderPermission() { try { if (!windows() && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { /* pas de notifications */ } }
  const prevenir = async (n) => {
    const t = TYPES[n.type] || TYPES.info, titre = 'Bloc-notes · ' + t.court, corps = titreDe(n) + (n.numero ? ' · ' + n.numero : '') + (n.texte && n.texte !== titreDe(n) ? '\n' + String(n.texte).slice(0, 140) : '');
    if (windows()) { try { await API.call({ op: 'notify', title: titre, text: corps }); } catch (e) { /* rien */ } }
    else if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        const opts = { body: corps, tag: 'bn-' + n.id, data: { id: n.id, url: '/#/' + T_ }, icon: 'img/appli/icone-192.png', badge: 'img/appli/favicon-32.png', requireInteraction: true, actions: [{ action: 'fait', title: 'Marquer fait' }, { action: 'plus-tard', title: 'Rappeler plus tard' }] };
        if (reg) await reg.showNotification(titre, opts); else new Notification(titre, opts);
      } catch (e) { /* rien */ }
    }
    // Dans le logiciel ouvert : un bandeau avec les mêmes choix
    try {
      const box = document.getElementById('toasts') || document.body, d = document.createElement('div');
      d.className = 'bn-alerte'; d.setAttribute('role', 'alert');
      d.innerHTML = `<span class="bn-alerte-ic">${lu('bell-ring')}</span><div><b>${esc(titreDe(n))}</b><small>${esc(t.lib)}${n.numero ? ' · ' + esc(n.numero) : ''}</small></div><button data-a="fait">Fait</button><button data-a="plus-tard">Plus tard</button><button data-a="voir">Voir</button><button data-a="x" aria-label="Fermer">✕</button>`;
      box.appendChild(d);
      d.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { d.remove(); agir(b.dataset.a, n.id); }; });
      const corps = d.querySelector('div'); corps.style.cursor = 'pointer'; corps.title = 'Voir la note';
      corps.onclick = () => { d.remove(); agir('voir', n.id); };
      setTimeout(() => d.remove(), 120000);
    } catch (e) { /* rien */ }
  };
  const agir = async (a, id) => {
    const n = noteDe(id); if (!n) return;
    if (a === 'fait') { await S.update(T_, id, { fait_le: U.iso(today()) }); UI.toast('Note marquée faite', 'ok'); App.render(); }
    else if (a === 'plus-tard') {
      const t = new Date(Date.now() + nb('notes_rappel_report_min', 60) * 60000);
      await S.update(T_, id, { rappel_date: U.iso(Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000)), rappel_heure: String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') });
      UI.toast('Je te le rappelle à ' + String(t.getHours()).padStart(2, '0') + ' h ' + String(t.getMinutes()).padStart(2, '0'), 'ok');
    } else if (a === 'voir' || a === '') App.go(T_, { table: T_, id });
  };
  P.noteAgir = agir;
  try { if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { const m = e.data || {}; if (m.type === 'notification' && m.data && m.data.id) agir(m.action || 'voir', m.data.id); }); } catch (e) { /* rien */ }
  const verifier = () => {
    if (App.locked || !S.tables || !S.tables[T_]) return;
    const now = Date.now(), v = vus();
    for (const n of visibles()) {
      if (estFait(n) || !n.rappel_date) continue;
      const w = quand(n); if (w === null || w > now || now - w > 3 * 86400000) continue;
      const k = n.id + '@' + n.rappel_date + ' ' + (n.rappel_heure || '');
      if (v[k]) continue;
      marquerVu(k); prevenir(n);
    }
  };
  const sr0 = App.startRappels;
  App.startRappels = function () { const r = sr0 ? sr0.apply(this, arguments) : undefined; setTimeout(() => { reprendre(); verifier(); }, 4000); setInterval(verifier, 30000); return r; };
  // Lien direct #/bloc_notes?note=<id> (notification touchée sur le téléphone)
  window.addEventListener('hashchange', () => { const m = /[?&]note=([^&]+)/.exec(location.hash); if (m) setTimeout(() => App.go(T_, { table: T_, id: decodeURIComponent(m[1]) }), 50); });
})(window);
