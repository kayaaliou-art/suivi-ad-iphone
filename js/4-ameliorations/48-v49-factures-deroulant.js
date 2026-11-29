// Version 1 (suite) : Factures Siège & PDG. « Cumul de l’année par type de facture » se déroule
// (fermé par défaut, l’état reste tant que le logiciel est ouvert).
(function (G) {
  const P = G.Pages;
  P.factTypesOuvert = false;
  const f0 = P.factures;
  P.factures = function (el) {
    const out = f0.apply(this, arguments);
    const kt = el.querySelector('.fact-types'), lab = el.querySelector('.ft-l');
    if (!kt || !lab) return out;
    const det = document.createElement('details'); det.className = 'bcp-det2 ft-det';
    if (P.factTypesOuvert) det.open = true;
    const n = kt.querySelectorAll('.kpi').length;
    det.innerHTML = `<summary><span class="bcp-t">${U.esc(lab.textContent)}</span> <span class="bcp-nb">${n} type(s)</span><span class="bcp-ind">${P.factTypesOuvert ? 'Replier' : 'Dérouler'}</span></summary>`;
    lab.replaceWith(det);
    det.appendChild(kt);
    det.addEventListener('toggle', () => { P.factTypesOuvert = det.open; const i = det.querySelector('.bcp-ind'); if (i) i.textContent = det.open ? 'Replier' : 'Dérouler'; });
    return out;
  };
})(window);
