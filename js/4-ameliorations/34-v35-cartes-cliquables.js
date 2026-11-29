// Version 1 (suite) : cartes chiffrées cliquables sur toutes les pages.
// Un clic sur une carte ouvre l’onglet qui contient ces éléments, filtré, et le tableau reste modifiable.
// Une carte sans règle propre fait défiler jusqu’au premier tableau de la page.
(function (G) {
  const P = G.Pages, esc = U.esc;
  const ym = d => String(d || '').slice(0, 7);
  const moisC = () => U.iso(U.todayReal()).slice(0, 7);

  // Filtre en cours sur un tableau : { gridId: { titre, pred } }
  P.gridFiltre = {};
  const g0 = UI.grid;
  UI.grid = function (container, cfg) {
    const fl = cfg && cfg.id && P.gridFiltre[cfg.id];
    if (fl && typeof cfg.rows === 'function') {
      const r0 = cfg.rows; cfg = Object.assign({}, cfg, { rows: () => r0().filter(o => { try { return fl.pred(o); } catch (e) { return true; } }) });
      const b = document.createElement('div'); b.className = 'pi-filtre';
      b.innerHTML = `<span>${UI.lu('filter')} Éléments affichés : <b>${esc(fl.titre)}</b>. Clique sur une case pour la modifier, ou sur le crayon d’une ligne.</span><button class="btn">${UI.lu('x')} Tout afficher</button>`;
      const id = cfg.id;
      b.querySelector('button').onclick = () => { delete P.gridFiltre[id]; App.render(); };
      const out = g0.call(this, container, cfg);
      container.prepend(b);
      return out;
    }
    return g0.call(this, container, cfg);
  };
  const go0 = App.go;
  App.go = function (page) { if (page !== App.page) P.gridFiltre = {}; return go0.apply(App, arguments); };

  // Règles par page : re = libellé de la carte ; tab() ouvre l’onglet ; grid + pred filtrent le tableau
  const R = {
    encres: [
      { re: /^imprimantes$/i, tab: () => P.encTab = 'imprimantes' },
      { re: /cartouches en stock/i, tab: () => P.encTab = 'cartouches' },
      { re: /à commander/i, tab: () => P.encTab = 'cartouches', grid: 'encres_cartouches', titre: 'À commander (stock bas ou rupture)', pred: o => o.statut === 'BAS' || o.statut === 'RUPTURE' },
      { re: /sorties ce mois/i, tab: () => P.encTab = 'mouvements', grid: 'encres_mouvements', titre: 'Sorties du mois', pred: o => { const r = o.row || o; return r.sens !== 'Entrée' && ym(r.date) === moisC(); } },
      { re: /maintenances à faire/i, tab: () => P.encTab = 'imprimantes', grid: 'imprimantes', titre: 'Maintenance en retard, bientôt ou à planifier', pred: o => ['EN RETARD', 'bientôt', 'à planifier'].includes(o.maintStatut) }
    ],
    epi: [
      { re: /à renouveler/i, tab: () => P.epiTab = 'employes', grid: 'epi_employes', titre: 'À renouveler (en retard ou bientôt)', pred: o => o.statut === 'EN RETARD' || o.statut === 'bientôt' },
      { re: /stock epi/i, tab: () => P.epiTab = 'stock' },
      { re: /dotations|epi remis|coût des epi|fiches à faire signer/i, tab: () => P.epiTab = 'achats' }
    ],
    stock: [
      { re: /achats urgents/i, tab: () => P.stockTab = 'articles', grid: 'stock', titre: 'Achats urgents', pred: o => o.priorite === 'URGENT' },
      { re: /stock bas/i, tab: () => P.stockTab = 'articles', grid: 'stock', titre: 'Stock bas', pred: o => o.statut === 'BAS' },
      { re: /défaillant/i, tab: () => P.stockTab = 'articles', grid: 'stock', titre: 'Défaillant', pred: o => o.statut === 'DÉFAILLANT' },
      { re: /achats estimés/i, tab: () => P.stockTab = 'articles', grid: 'stock', titre: 'Articles à acheter', pred: o => U.n0(o.montant) > 0 },
      { re: /articles ok/i, tab: () => P.stockTab = 'articles', grid: 'stock', titre: 'Articles OK', pred: o => o.statut === 'OK' }
    ],
    personnel: [
      { re: /personnel en poste/i, tab: () => P.persTab = 'equipe', grid: 'personnel', titre: 'Personnel en poste', pred: o => o.row.statut !== 'Parti' },
      { re: /en congé ou absent/i, tab: () => P.persTab = 'equipe', grid: 'personnel', titre: 'En congé ou absent aujourd’hui', pred: o => o.row.statut !== 'Parti' && o.situation && o.situation !== 'En poste' },
      { re: /primes de panier|mémo des primes/i, tab: () => P.persTab = 'panier' },
      { re: /permis à renouveler/i, tab: () => P.persTab = 'equipe', grid: 'personnel', titre: 'Permis à renouveler ou expiré', pred: o => o.permis === 'RENOUVELER' || o.permis === 'EXPIRÉ' }
    ],
    versements: [
      { re: /engagements faits/i, tab: () => UI.gridState.set('vers-tab', 'eng') },
      { re: /·/, tab: () => UI.gridState.set('vers-tab', 'eng') },
      { re: /faits en retard/i, tab: () => UI.gridState.set('vers-tab', 'journal'), grid: 'versements', titre: 'Versements faits en retard', pred: o => o.aTemps === 'en retard' },
      { re: /orange money/i, tab: () => UI.gridState.set('vers-tab', 'journal'), grid: 'versements', titre: 'Dépôts Orange Money', pred: o => P.typeVersement && P.typeVersement(o.row.banque) === 'Dépôt OM' },
      { re: /mtn momo/i, tab: () => UI.gridState.set('vers-tab', 'journal'), grid: 'versements', titre: 'Dépôts MTN MoMo', pred: o => P.typeVersement && P.typeVersement(o.row.banque) === 'Dépôt MoMo' },
      { re: /sans id/i, tab: () => UI.gridState.set('vers-tab', 'journal'), grid: 'versements', titre: 'Dépôts sans ID de transaction', pred: o => P.typeVersement && P.typeVersement(o.row.banque) !== 'Banque' && U.isBlank(o.row.reference) },
      { re: /bicec|ecobank|versé ce mois|frais et taxes/i, tab: () => UI.gridState.set('vers-tab', 'journal') }
    ]
  };
  P.CARTES_REGLES = R;

  const allerAuTableau = () => setTimeout(() => {
    const t = document.querySelector('#main .pi-filtre') || document.querySelector('#main .tabs .tab.on') || document.querySelector('#main .grid-wrap');
    if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, 80);

  P.brancherCartes = function () {
    const main = document.getElementById('main'); if (!main) return;
    const regles = R[App.page] || [];
    main.querySelectorAll('.kpis .kpi').forEach(k => {
      if (k.dataset.go || k.onclick || k.dataset.carte) return;
      const lab = ((k.querySelector('.kpi-l') || {}).textContent || '').trim();
      const r = regles.find(x => x.re.test(lab));
      k.dataset.carte = '1';
      if (r) {
        k.classList.add('link', 'pi-k'); k.title = 'Voir et modifier ces éléments';
        if (r.grid && P.gridFiltre[r.grid] && P.gridFiltre[r.grid].titre === r.titre) k.classList.add('pi-on');
        k.onclick = () => {
          P.gridFiltre = {};
          if (r.tab) r.tab();
          if (r.grid) P.gridFiltre[r.grid] = { titre: r.titre, pred: r.pred };
          App.render(); allerAuTableau();
        };
        return;
      }
      // Pas de règle : aller au premier tableau de la page
      if (main.querySelector('.grid-wrap')) {
        k.classList.add('link', 'pi-k'); k.title = 'Voir les éléments dans le tableau';
        k.onclick = () => { const g = main.querySelector('.grid-wrap'); if (g) { g.scrollIntoView({ block: 'start', behavior: 'smooth' }); g.classList.add('pi-flash'); setTimeout(() => g.classList.remove('pi-flash'), 1200); } };
      }
    });
  };
  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try { P.brancherCartes(); } catch (e) { console.warn(e); }
    return out;
  };
})(window);

// Échéances vers le calendrier (Outlook, Google Agenda, téléphone) : fichier .ics avec rappel la veille à 9 h.
(function (G) {
  const P = G.Pages;
  const ics = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const plie = l => { const out = []; while (l.length > 73) { out.push(l.slice(0, 73)); l = ' ' + l.slice(73); } out.push(l); return out.join('\r\n'); };
  const jour = dn => U.iso(dn).replace(/-/g, '');
  P.echeancesIcs = function (jours) {
    const C = App.C, T = C.today, H = jours || 60;
    const evs = (C.events || []).filter(e => e.date !== null && e.date !== undefined && e.date - T <= H && e.date - T >= -30);
    const st = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Downstream Consulting//Suivi AD//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Échéances Suivi AD'];
    evs.forEach((e, i) => {
      const d = Math.max(e.date, T);
      L.push('BEGIN:VEVENT', 'UID:suivi-ad-' + (e.table || e.page || 'x') + '-' + (e.rowId || i) + '-' + jour(e.date) + '@dc', 'DTSTAMP:' + st,
        'DTSTART;VALUE=DATE:' + jour(d), 'DTEND;VALUE=DATE:' + jour(d + 1),
        plie('SUMMARY:' + ics((e.date < T ? '[EN RETARD] ' : '') + e.quoi)),
        plie('DESCRIPTION:' + ics([e.sujet, e.statut, e.montant ? U.fmtNum(e.montant) + ' FCFA' : ''].filter(Boolean).join(' · '))),
        'CATEGORIES:' + ics(e.sujet || 'Suivi AD'), 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + ics('Rappel : ' + e.quoi).slice(0, 60), 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return { texte: L.join('\r\n') + '\r\n', n: evs.length };
  };
  P.exporterEcheancesIcs = async function () {
    const v = await UI.modal('Envoyer les échéances au calendrier', UI.formHtml([
      { key: 'j', label: 'Échéances des prochains', type: 'select', options: ['15 jours', '30 jours', '60 jours', '90 jours'], value: '60 jours', help: 'Les retards du dernier mois sont ajoutés à la date du jour. Chaque échéance a un rappel la veille à 9 h.' }
    ]), [{ label: 'Annuler', value: null }, { label: 'Créer le fichier calendrier', value: 'form', primary: true }]);
    if (!v) return;
    const { texte, n } = P.echeancesIcs(parseInt(v.j, 10) || 60);
    if (!n) { UI.toast('Aucune échéance sur cette période', 'info'); return; }
    const b = new TextEncoder().encode(texte); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    const b64 = btoa(s), nom = 'Echeances-Suivi-AD-' + U.iso(App.C.today) + '.ics';
    if (API.host === 'windows') { const r = await API.call({ op: 'saveFile', name: nom, base64: b64, open: true }); if (r && r.path) UI.toast(n + ' échéance(s) exportée(s) : ' + r.path + '. Outlook propose de les ajouter.', 'ok'); return; }
    const a = document.createElement('a'); a.href = 'data:text/calendar;base64,' + b64; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
    UI.toast(n + ' échéance(s) exportée(s)', 'ok');
  };
  for (const pg of ['urgences', 'agenda']) {
    const p0 = P[pg]; if (!p0) continue;
    P[pg] = function (el) {
      const out = p0.apply(this, arguments);
      const hb = el.querySelector('.page-head .head-btns');
      if (hb && !hb.querySelector('.bt-ics')) { const b = document.createElement('button'); b.className = 'btn bt-ics'; b.innerHTML = UI.lu('calendar-days') + ' Vers Outlook (.ics)'; b.title = 'Envoyer les échéances dans le calendrier Outlook ou du téléphone, avec un rappel la veille'; b.onclick = () => P.exporterEcheancesIcs(); hb.appendChild(b); }
      return out;
    };
  }
})(window);
