// v97 (27/11) : « une ligne verrouillée doit demander le mot de passe avant d’être supprimée ».
// - Celui qui l’a verrouillée : son propre mot de passe.
// - Un autre utilisateur : le mot de passe de celui qui l’a verrouillée.
// - L’administrateur : son mot de passe, pour toutes les lignes.
// La partie Windows refait le contrôle (op « deverrouiller », puis la base n’accepte la suppression que pendant une minute).
// Pour une suppression de plusieurs lignes, le même mot de passe sert une minute, sans redemander à chaque ligne.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, API = G.API, U = G.U;
  if (!P || !S || !UI || !API || !P.droitsLigne) return;
  const esc = U.esc;
  const verrouillee = r => !!r && Number(r.protege) === 1;
  const verrouPar = r => String((r && (r.protege_par || r.cree_par)) || '').trim();
  const comptes = () => !!(App.session && App.session.secured);
  const moi = () => String((App.session && App.session.user) || '').trim();

  // Une ligne verrouillée se supprime avec le bon mot de passe : le bouton reste actif, le mot de passe est demandé au clic.
  const d0 = P.droitsLigne;
  P.droitsLigne = function (t, r) {
    const d = d0.apply(this, arguments);
    if (!verrouillee(r) || !P.aProprietaire(t) || !comptes()) return d;
    const qui = verrouPar(r) || 'son auteur';
    return Object.assign({}, d, { supprimer: true, mdpSuppression: true, pourquoiSuppression: 'Ligne verrouillée par ' + qui + ' : son mot de passe (ou celui d’un administrateur) est demandé pour la supprimer.' });
  };

  const annule = msg => Object.assign(new Error(msg), { lectureSeule: true });
  let memo = null; // { name, password, jusqua } : garde le mot de passe une minute pour une suppression en série

  async function demander(t, r) {
    const qui = verrouPar(r);
    const estLui = qui && qui.toLowerCase() === moi().toLowerCase();
    const intro = estLui
      ? `<p>Tu as verrouillé cette ligne. Tape ton mot de passe pour la supprimer.</p>`
      : `<p>Cette ligne est verrouillée par <b>${esc(qui || 'son auteur')}</b>. Pour la supprimer, tape le mot de passe de ${esc(qui || 'cette personne')}.</p><p class="help">Un administrateur peut aussi la supprimer : il tape alors son propre nom et son mot de passe.</p>`;
    const v = await UI.modal('Supprimer une ligne verrouillée', intro + UI.formHtml([
      { key: 'name', label: 'Nom de l’utilisateur', type: 'text', value: qui || moi() },
      { key: 'password', label: 'Mot de passe', type: 'text' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Supprimer', value: 'form', primary: true }], {
      onOpen: ov => { const p = ov.querySelector('[name="password"]'); if (p) { p.type = 'password'; p.autocomplete = 'off'; p.focus(); } }
    });
    return v && v.password ? { name: String(v.name || '').trim(), password: String(v.password) } : null;
  }

  const essai = async (t, id, c) => {
    const x = await API.call({ op: 'deverrouiller', table: t, id, name: c.name, password: c.password });
    return !!(x && x.ok);
  };

  const rm0 = S.remove;
  S.remove = async function (t, id) {
    const r = S.get(t, id);
    if (!comptes() || !P.aProprietaire(t) || !verrouillee(r)) return rm0.apply(this, arguments);
    let ok = false;
    if (memo && memo.jusqua > Date.now()) ok = await essai(t, id, memo);
    if (!ok) {
      memo = null;
      const c = await demander(t, r);
      if (!c) { UI.toast('Suppression annulée : la ligne reste en place', 'info'); throw annule('Suppression annulée'); }
      ok = await essai(t, id, c);
      if (!ok) { UI.toast('Mot de passe incorrect : il faut celui de ' + (verrouPar(r) || 'la personne qui a verrouillé') + ' ou celui d’un administrateur.', 'err'); throw annule('Mot de passe incorrect'); }
      memo = Object.assign({}, c, { jusqua: Date.now() + 60000 });
    }
    // Le bon mot de passe vient d’être donné : pas de second mot de passe (administrateur) pour cette même suppression.
    const u0 = P.userPeutSupprimer;
    if (u0) P.userPeutSupprimer = () => true;
    try { return await rm0.apply(this, arguments); }
    finally { if (u0) P.userPeutSupprimer = u0; }
  };
  addEventListener('blur', () => { memo = null; });
})(window);
