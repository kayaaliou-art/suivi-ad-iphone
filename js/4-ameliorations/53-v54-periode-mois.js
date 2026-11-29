// v54 : Compte PDG (Missions). Une période = un mois : on choisit le mois, et la période
// s’appelle simplement « Du 01/11/2026 au 30/11/2026 » (du premier au dernier jour du mois).
// Les périodes déjà créées gardent leur nom.
(function (G) {
  const P = G.Pages, S = G.S, U = G.U;
  const esc = U.esc;
  const p2 = n => String(n).padStart(2, '0');
  // Premier et dernier jour d’un mois « AAAA-MM »
  P.moisPeriode = function (m) {
    const [y, mo] = String(m).split('-').map(Number);
    if (!y || !mo) return null;
    const fin = new Date(y, mo, 0).getDate();
    return { du: y + '-' + p2(mo) + '-01', au: y + '-' + p2(mo) + '-' + p2(fin) };
  };
  const moisDuJour = () => { const t = U.ymd(U.todayReal()); return t.y + '-' + p2(t.m); };

  P.periodePanel = function (always) {
    return `<div class="np ${always ? '' : 'hidden'}"><div class="np-t">Nouvelle période (un mois)</div><div class="form">
      <label class="fld"><span>Mois *</span><input type="month" name="np_mois" value="${moisDuJour()}"></label>
      <input type="hidden" name="np_du"><input type="hidden" name="np_au">
      <label class="fld"><span>Statut</span><select name="np_statut">${S.listValues('statuts_periode').map(v => `<option ${v === 'en cours' ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><small>« en cours » : l’ancienne période en cours passe à « reporté ».</small></label>
      </div><p class="help np-nom"></p></div>`;
  };
  P.periodeWire = function (ov) {
    const sel = ov.querySelector('[name=periode]'), panel = ov.querySelector('.np');
    if (!panel) return;
    const mois = panel.querySelector('[name=np_mois]'), du = panel.querySelector('[name=np_du]'), au = panel.querySelector('[name=np_au]'), nom = panel.querySelector('.np-nom');
    const show = () => { if (sel) panel.classList.toggle('hidden', sel.value !== P.NEWPER); };
    const upd = () => {
      const r = P.moisPeriode(mois.value);
      du.value = r ? r.du : ''; au.value = r ? r.au : '';
      nom.textContent = r ? 'Nom de la période : « ' + P.nomPeriode(r.du, r.au) + ' »' : '';
    };
    if (sel) sel.addEventListener('change', () => { show(); if (sel.value === P.NEWPER) mois.focus(); });
    mois.addEventListener('change', upd); mois.addEventListener('input', upd);
    upd(); show();
  };
  P.nouvellePeriode = async function () {
    const r = await G.UI.modal('Nouvelle période du compte PDG', `<p class="help">Choisis le mois. La période va du premier au dernier jour du mois et son nom se fait seul.</p>` + P.periodePanel(true),
      [{ label: 'Annuler', value: null }, { label: 'Créer la période', value: 'form', primary: true, validate: ov => { if (!G.UI.readForm(ov).np_du) { G.UI.toast('Choisis le mois', 'err'); return false; } return true; } }],
      { onOpen: ov => P.periodeWire(ov) });
    if (!r) return null;
    return P.creerPeriode(r.np_du, r.np_au, r.np_statut);
  };
})(window);
