// v50 : bouton « Mettre à jour tous les projets » (page Projets & Études).
// Il note la date du jour comme « date du dernier point » de chaque projet en cours, comme le bouton « ✓ Point fait » d’une ligne.
// Les projets terminés ou arrêtés ne sont pas touchés. L’action s’annule avec le bouton Annuler (Ctrl+Z).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U, S = G.S || G.Store;
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LIBELLE = '✓ Mettre à jour tous les projets';

  P.projetsTousAJour = async function () {
    const C = App.C;
    const enCours = C.projets.filter(o => o.row.nom && !o.fini);
    const aMaj = enCours.filter(o => o.maj === 'À METTRE À JOUR');
    if (!enCours.length) { UI.toast('Aucun projet en cours', 'err'); return; }
    const d = U.iso(U.todayReal());
    const liste = aMaj.length ? '<ul style="max-height:220px;overflow:auto;margin:6px 0 0">' + aMaj.map(o => '<li>' + esc(o.row.nom) + '</li>').join('') + '</ul>' : '';
    const html = `<p>La date du dernier point passe au <b>${U.fmtDate(d)}</b>. Les projets terminés ou arrêtés ne changent pas.</p>`
      + `<p>${aMaj.length} projet(s) sur ${enCours.length} en cours sont « À METTRE À JOUR »${aMaj.length ? ' :' : '.'}</p>${liste}`;
    const btns = [{ label: 'Annuler', value: false }];
    if (aMaj.length && aMaj.length < enCours.length) btns.push({ label: 'Les ' + aMaj.length + ' à mettre à jour', value: 'maj' });
    btns.push({ label: 'Tous les projets en cours (' + enCours.length + ')', value: 'tous', primary: true });
    const v = await UI.modal('Mettre à jour tous les projets', html, btns);
    if (!v) return;
    const cible = v === 'maj' ? aMaj : enCours;
    await S.undoable('Mettre à jour tous les projets', () => S.batchUpdate('projets', cible.map(o => [o.id, { date_point: d }])));
    UI.toast(cible.length + ' projet(s) mis à jour au ' + U.fmtDate(d), 'ok');
  };

  // Le bouton se place juste après « Archiver le point du jeudi », partout où celui-ci apparaît.
  const head0 = P.head;
  P.head = function (el, title, sub, buttons) {
    if (Array.isArray(buttons) && !buttons.some(b => b.run === P.projetsTousAJour)) {
      const i = buttons.findIndex(b => b.run === P.archiverPoint || /^archiver le point/i.test(b.label || ''));
      if (i >= 0) { buttons = buttons.slice(); buttons.splice(i + 1, 0, { label: LIBELLE, title: 'Met la date du jour comme date du dernier point de chaque projet en cours', run: P.projetsTousAJour }); }
    }
    const a = Array.prototype.slice.call(arguments); a[3] = buttons;
    return head0.apply(this, a);
  };
})(window);
