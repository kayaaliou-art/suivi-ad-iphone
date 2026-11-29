// Lot du 13/11 09h30 (), partie Études et projets :
//  1. On ne parle plus de « jeudi » : « point du jeudi » devient « point des projets » partout à l’écran, dans les
//     fenêtres et sur les impressions (réglage point_libelle ; vide = garder « jeudi »).
//  2. Impression « Synthèse des projets » (l’ancien « Avancement », tableau du point) : une fenêtre laisse choisir
//     les prestations qui doivent y figurer (réglage synthese_prestations = dernier choix).
//  3. Dossier du projet : la partie « Pièces requises » est retirée (réglage projet_pieces_requises).
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const par = (cle, libelle, def, groupe) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: groupe || 'Études et projets' }); };
  par('point_libelle', 'Nom du point d’avancement : « point … » (des projets ; laisser vide pour « du jeudi »)', 'des projets');
  par('synthese_prestations', 'Impression « Synthèse des projets » : prestations choisies la dernière fois (pb, ai, eies, eval)', 'pb, ai, eies, eval');
  par('synthese_demander', 'Impression « Synthèse des projets » : demander les prestations à chaque impression (oui / non)', 'oui');
  par('projet_pieces_requises', 'Dossier du projet : montrer la partie « Pièces requises » (oui / non)', 'non');
  const p = (cle, def) => { try { const v = S.param(cle, def); return v === null || v === undefined ? def : String(v); } catch (e) { return def; } };

  // ---------- 1. « jeudi » remplacé ----------
  const mot = () => p('point_libelle', 'des projets').trim();
  P.sansJeudi = function (t) {
    const m = mot(); if (!m || typeof t !== 'string' || !/jeudi/i.test(t)) return t;
    return t
      .replace(/\b([Pp]oints?|POINTS?|[Rr]apport|[Tt]ableau|[Hh]istorique du point) du jeudi(?! \d)/g, (x, a) => a + ' ' + (a === a.toUpperCase() && a.length > 1 ? m.toUpperCase() : m))
      .replace(/\b([Pp]oint) du jeudi (\d)/g, '$1 du $2')
      .replace(/\b(d’avancement|d'avancement) du jeudi\b/g, '$1 ' + m)
      .replace(/\bavant le jeudi\b/g, 'avant le prochain point')
      .replace(/\bdepuis le dernier jeudi\b/g, 'depuis le dernier point')
      .replace(/\b(prochain point le|point le) jeudi\b/g, '$1')
      .replace(/\bchaque jeudi\b/g, 'à chaque point');
  };
  const noeuds = racine => {
    if (!racine || !mot()) return;
    const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    let n; const l = [];
    while ((n = w.nextNode())) if (/jeudi/i.test(n.nodeValue)) l.push(n);
    l.forEach(x => { const v = P.sansJeudi(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; });
    racine.querySelectorAll('[title*="jeudi"], [placeholder*="jeudi"], [aria-label*="jeudi"]').forEach(e => ['title', 'placeholder', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v && /jeudi/.test(v)) e.setAttribute(a, P.sansJeudi(v)); }));
  };
  const r0 = App.render;
  App.render = function () { const out = r0.apply(this, arguments); try { noeuds(document.getElementById('nav')); noeuds(document.getElementById('main')); } catch (e) { /* */ } return out; };
  const m0 = UI.modal;
  UI.modal = function (titre, html, btns, opts) {
    if (mot()) { titre = P.sansJeudi(String(titre || '')); if (typeof html === 'string') html = P.sansJeudi(html); if (Array.isArray(btns)) btns.forEach(b => { if (b && typeof b.label === 'string') b.label = P.sansJeudi(b.label); }); }
    return m0.call(this, titre, html, btns, opts);
  };
  const pd0 = UI.printDoc;
  if (pd0) UI.printDoc = function (titre, html) { const a = [...arguments]; if (mot()) { a[0] = P.sansJeudi(String(titre || '')); if (typeof html === 'string') a[1] = P.sansJeudi(html); } return pd0.apply(this, a); };
  const t0 = UI.toast;
  if (t0) UI.toast = function (msg) { const a = [...arguments]; if (typeof msg === 'string') a[0] = P.sansJeudi(msg); return t0.apply(this, a); };

  // ---------- 2. Synthèse des projets : choix des prestations ----------
  const VOLETS = [['pb', 'Permis de bâtir'], ['ai', 'Autorisation d’implantation'], ['eies', 'EIES'], ['eval', 'Évaluation de site']];
  const rj0 = P.rapportJeudi;
  if (rj0) P.rapportJeudi = async function () {
    let choix = p('synthese_prestations', 'pb, ai, eies, eval').toLowerCase().split(/[,; ]+/).filter(k => VOLETS.some(v => v[0] === k));
    if (!choix.length) choix = VOLETS.map(v => v[0]);
    if (!/^n/i.test(p('synthese_demander', 'oui'))) {
      const C = App.C, pr = (C.projets || []).filter(o => o.row && o.row.nom && !o.veille);
      const champ = { pb: 'etape_commune', ai: 'etape_minee', eies: 'etape_eies', eval: 'etape_eval' };
      const v = await UI.modal('Synthèse des projets', `<div class="sp-choix"><p>Prestations à faire figurer sur l’impression :</p>
        ${VOLETS.map(([k, l]) => { const n = pr.filter(o => !U.isBlank(o.row[champ[k]])).length; return `<label class="pt-c"><input type="checkbox" name="v_${k}" ${choix.includes(k) ? 'checked' : ''}> <span><b>${esc(l)}</b><small>${n} projet${n > 1 ? 's' : ''} concerné${n > 1 ? 's' : ''}</small></span></label>`; }).join('')}
        <label class="pt-c"><input type="checkbox" name="v_detail" ${/^n/i.test(p('avancement_detail', 'oui')) ? '' : 'checked'}> <span><b>Détail par projet</b><small>une fiche par projet avec ses prestations, après le tableau</small></span></label>
        <p class="help">Seuls les projets qui ont au moins une des prestations cochées sont imprimés. Dans l’aperçu, « Parties à imprimer » permet encore de retirer des parties.</p></div>`,
        [{ label: 'Annuler', value: null }, { label: 'Préparer l’impression', value: 'form', primary: true }]);
      if (!v) return;
      const pris = VOLETS.map(x => x[0]).filter(k => v['v_' + k]);
      if (!pris.length) { UI.toast('Coche au moins une prestation', 'warn'); return; }
      choix = pris;
      try { await S.setParamCalme('synthese_prestations', choix.join(', '), 'Synthèse des projets : prestations imprimées'); await S.setParamCalme('avancement_detail', v.v_detail ? 'oui' : 'non', 'Synthèse des projets : détail par projet'); } catch (e) { /* */ }
    }
    const e0 = P.etudesSel;
    P.etudesSel = () => choix.slice();
    try { return rj0.apply(this, arguments); } finally { P.etudesSel = e0; }
  };
  // Le titre imprimé suit le nouveau nom
  const av0 = P.avancementHtml;
  if (av0) P.avancementHtml = function () { const h = av0.apply(this, arguments); return typeof h === 'string' ? h.replace('AVANCEMENT DES PROJETS', 'SYNTHÈSE DES PROJETS') : h; };
  const pd1 = UI.printDoc;
  if (pd1) UI.printDoc = function (titre) { const a = [...arguments]; if (titre === 'Avancement des projets') a[0] = 'Synthèse des projets'; return pd1.apply(this, a); };

  // ---------- 3. Dossier : « Pièces requises » retirées ----------
  const m1 = UI.modal;
  UI.modal = function (titre, html, btns, opts) {
    if (!/class="dp"/.test(String(html)) || !/^n/i.test(p('projet_pieces_requises', 'non'))) return m1.apply(this, arguments);
    const on0 = opts && opts.onOpen;
    opts = Object.assign({}, opts || {}, { onOpen: ov => {
      if (on0) on0(ov);
      const pan = ov.querySelector('.dp-p[data-p="delais"]'); if (!pan) return;
      pan.querySelectorAll('h4').forEach(h => { if (/pièces requises/i.test(h.textContent)) h.style.display = 'none'; });
      pan.querySelectorAll('.dp-pc').forEach(x => { x.style.display = 'none'; });
      pan.querySelectorAll('p.help, p.muted').forEach(x => { if (/pièces|étude en cours/i.test(x.textContent)) x.style.display = 'none'; });
      const tb = ov.querySelector('.dp-tab[data-t="delais"]'); if (tb) tb.textContent = 'Délais';
    } });
    return m1.call(this, titre, html, btns, opts);
  };
})(window);
