// v57 (02/11, 23:08) :
// 1. Compte PDG : cartes « Dus depuis le … » et « Justificatifs à recevoir » retirées ; la page s’ouvre sur « Journal des opérations ».
// 2. Bons de commande : la carte d’une prestation liste les projets ; un clic sur un projet ouvre sa fiche (modifiable, la même que dans Études & Projets).
// 3. Priorité absolue : un simple clic sur une ligne ouvre la tâche.
// 4. Urgences : cartes du haut et matrice plus compactes, pour tout voir sur un écran.
// 5. Agenda PDG ↔ Compte PDG ↔ Voyages : un ordre de mission saisi dans le journal crée sa mission dans l’agenda (et son voyage) ;
//    le montant, la destination et la date restent identiques des deux côtés.
(function (G) {
  const P = G.Pages, CFG = G.GridCfg, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc, f = v => U.fmtNum(Math.round(v || 0));

  // ---------- 1. Compte PDG ----------
  P.pdgTab = 'journal'; // onglet à l’ouverture du logiciel
  const CARTES_RETIREES = [/^dus depuis le/i, /^justificatifs à recevoir/i];
  const pdg0 = P.pdg;
  P.pdg = function (el, C) {
    const out = pdg0.apply(this, arguments);
    el.querySelectorAll('.section.kpis .kpi').forEach(k => { const l = (k.querySelector('.kpi-l') || {}).textContent || ''; if (CARTES_RETIREES.some(r => r.test(l.trim()))) k.remove(); });
    return out;
  };

  // ---------- 2. Bons de commande : carte de prestation → fiche du projet ----------
  const VOLETS = [['eies', 'EIES', 'fEies', 'etape_eies'], ['pb', 'Permis de bâtir', 'fPb', 'etape_commune'], ['eval', 'Évaluation de site', 'fEval', 'etape_eval'], ['ai', 'Autorisation d’implantation', 'fAi', 'etape_minee']];
  P.bcPrestationProjets = async function (i) {
    const C = App.C, v = VOLETS[i]; if (!v) return;
    const [k, nom, fk, etape] = v;
    const L1 = (C.bc || []).filter(o => !U.isBlank(o.row.projet));
    const etat = o => o[fk] === 'Facturé' ? ['Facturé', 'ok'] : (/^(oui|obt)/i.test(String(o.row[k + '_bc'] || '')) ? ['BC reçu', 'info'] : (/^non/i.test(String(o.row[k + '_bc'] || '')) ? ['Pas de BC', 'ko'] : ['—', '']));
    const prj = o => (C.projets || []).find(x => x.id === o.projetId);
    const html = `<p class="help">Clique sur un projet pour ouvrir sa fiche : elle se modifie directement et met à jour Études & Projets et les bons de commande.</p>
      <table class="evlist bc-pl"><thead><tr><th>Projet</th><th>Étape</th><th>BC</th><th>N° de commande</th><th>Observation</th></tr></thead><tbody>${L1.map(o => { const [t, c] = etat(o); const p = prj(o);
        return `<tr data-fp="${o.projetId || ''}" data-bcid="${o.id}" class="clic" title="${o.projetId ? 'Ouvrir la fiche du projet' : 'Projet absent d’Études & Projets : aller à sa ligne'}"><td><b>${esc(o.row.projet)}</b></td><td>${esc(p ? p.row[etape] || '' : '')}</td><td><span class="bcp-e e-${c}">${esc(t)}</span></td><td>${esc(o.row[k + '_num'] || '')}</td><td>${esc(o.row[k + '_obs'] || '')}</td></tr>`; }).join('')}</tbody></table>`;
    let choix = null;
    await UI.modal(nom + ' : situation par projet', html, [{ label: 'Fermer', value: null }], { wide: true, onOpen: ov => {
      ov.querySelectorAll('tr[data-bcid]').forEach(tr => tr.onclick = () => { choix = { fp: Number(tr.dataset.fp) || null, bc: Number(tr.dataset.bcid) }; const x = ov.querySelector('[data-x]') || [...ov.querySelectorAll('button')].find(b => /fermer/i.test(b.textContent)); if (x) x.click(); });
    } });
    if (!choix) return;
    if (choix.fp && P.ficheProjet) { await P.ficheProjet(choix.fp); P.bcPrestationProjets(i); }
    else { UI.highlight = { table: 'bons_commande', id: choix.bc, scroll: true }; App.render(); }
  };
  const bc0 = P.bc;
  P.bc = function (el, C) {
    const out = bc0.apply(this, arguments);
    el.querySelectorAll('[data-bck]').forEach(b => { b.onclick = () => P.bcPrestationProjets(Number(b.dataset.bck)); b.title = 'Voir les projets de cette prestation et ouvrir leur fiche'; });
    return out;
  };

  // ---------- 3. Priorité absolue : un clic sur la ligne ouvre la tâche ----------
  const pr0 = P.priorite;
  P.priorite = function (el, C) {
    const out = pr0.apply(this, arguments);
    el.querySelectorAll('.prio-auto table.evlist tbody tr').forEach(tr => {
      const b = tr.querySelector('[data-ev]'); if (!b) return;
      tr.classList.add('clic'); tr.title = 'Ouvrir la tâche';
      tr.onclick = e => { if (e.target.closest('button')) return; b.click(); };
    });
    return out;
  };

  // ---------- 4. Urgences compactes ----------
  const urg0 = P.urgences;
  P.urgences = function (el, C) {
    const out = urg0.apply(this, arguments);
    el.querySelectorAll('.section.kpis').forEach(k => k.classList.add('urg-k'));
    const m = el.querySelector('.section.eis'); if (m) m.classList.add('eis-compact');
    return out;
  };

  // ---------- 5. Missions de l’agenda ↔ journal du compte ↔ voyages ----------
  const auto = () => S.param('pdg_auto_compte', 'Oui') !== 'Non';
  const estOM = r => /ordre de mission/i.test((r && r.type) || '');
  const missionDe = id => S.all('missions_pdg').find(m => Number(m.frais_id) === Number(id) && (m.type || 'Mission') === 'Mission');
  // Dates « du … au … » lues dans le libellé (ex. « Ordre de mission du 02 au 04/11/2026 »)
  const datesLibelle = (lib, def) => {
    const m = /du (\d{1,2})(?:\/(\d{2}))?(?:\/(\d{4}))? au (\d{1,2})\/(\d{2})\/(\d{4})/.exec(lib || '');
    if (!m) return { depart: def, retour: null };
    const y2 = m[6], m2 = m[5], j2 = m[4].padStart(2, '0');
    let y1 = Number(m[3] || y2), mo1 = m[2] ? Number(m[2]) : Number(m2);
    if (!m[2] && Number(m[1]) > Number(m[4])) { mo1 -= 1; if (mo1 < 1) { mo1 = 12; y1 -= 1; } }
    return { depart: y1 + '-' + String(mo1).padStart(2, '0') + '-' + m[1].padStart(2, '0'), retour: y2 + '-' + m2 + '-' + j2 };
  };
  let sync = false;
  const ins0 = S.insert;
  S.insert = async function (t, row) {
    const res = await ins0.apply(this, arguments);
    if (t === 'frais_pdg' && !sync && row && estOM(row) && auto() && !/depuis l.agenda/i.test(row.observation || '')) {
      const id = typeof res === 'object' && res ? res.id : res;
      if (id && !missionDe(id)) {
        sync = true;
        try {
          const d = datesLibelle(row.libelle, row.date);
          await S.insert('missions_pdg', { type: 'Mission', depart: d.depart || row.date, retour: d.retour, destination: row.destination || null, objet: row.libelle || null, montant: U.num(row.montant), statut: 'Prévue', frais_id: id, ordre: S.all('missions_pdg').length + 1 });
          UI.toast('Ordre de mission ajouté aussi dans l’agenda du PDG (mission et voyage reliés)', 'ok');
        } catch (e) { console.warn(e); } finally { sync = false; }
      }
    }
    return res;
  };
  const up0 = S.update;
  S.update = async function (t, id, patch) {
    const res = await up0.apply(this, arguments);
    if (sync || !patch) return res;
    try {
      if (t === 'frais_pdg') {
        const r = S.get('frais_pdg', id), m = r && estOM(r) ? missionDe(id) : null;
        if (m) {
          const p = {};
          if ('montant' in patch && U.num(patch.montant) !== U.num(m.montant)) p.montant = U.num(patch.montant);
          if ('destination' in patch && (patch.destination || null) !== (m.destination || null)) p.destination = patch.destination || null;
          if ('libelle' in patch) { p.objet = patch.libelle || null; const d = datesLibelle(patch.libelle, null); if (d.depart) { p.depart = d.depart; p.retour = d.retour; } }
          if ('date' in patch && !('libelle' in patch) && !datesLibelle(r.libelle, null).depart && patch.date) p.depart = patch.date;
          if (Object.keys(p).length) { sync = true; try { await S.update('missions_pdg', m.id, p); } finally { sync = false; } }
        }
      } else if (t === 'missions_pdg') {
        const m = S.get('missions_pdg', id);
        const fr = m && m.frais_id ? S.get('frais_pdg', Number(m.frais_id)) : null;
        if (fr && (m.type || 'Mission') === 'Mission') {
          const p = {};
          if ('montant' in patch && U.num(patch.montant) !== U.num(fr.montant)) p.montant = U.num(patch.montant) === null ? null : Math.abs(U.num(patch.montant));
          if ('destination' in patch && (patch.destination || null) !== (fr.destination || null)) p.destination = patch.destination || null;
          if (('depart' in patch || 'retour' in patch) && m.depart) {
            const dd = U.dn(m.depart), df = U.dn(m.retour);
            const dates = df !== null && df !== dd ? 'du ' + U.fmtDate(m.depart).slice(0, 5) + ' au ' + U.fmtDate(m.retour) : 'du ' + U.fmtDate(m.depart);
            const reste = String(fr.libelle || '').replace(/^ordre de mission\s*(du\s+[\d/]+(\s+au\s+[\d/]+)?)?\s*/i, '').trim();
            p.libelle = 'Ordre de mission ' + dates + (reste ? ' ' + reste : '');
            p.date = m.depart;
          }
          if (Object.keys(p).length) { sync = true; try { await S.update('frais_pdg', fr.id, p); } finally { sync = false; } }
        }
      }
    } catch (e) { console.warn(e); }
    return res;
  };
  // Journal : colonne « Agenda » (mission et voyage reliés), un clic ouvre la mission
  const cp0 = CFG.pdg;
  CFG.pdg = function (C) {
    const c = cp0.apply(this, arguments);
    if (!c.columns.some(x => x.key === 'agenda_lien')) {
      const i = c.columns.findIndex(x => x.key === 'montant');
      c.columns.splice(i >= 0 ? i : c.columns.length, 0, { key: 'agenda_lien', label: 'Agenda', calc: true, width: 110,
        get: o => { if (!estOM(o.row)) return ''; const m = missionDe(o.id); if (!m) return 'pas dans l’agenda'; const v = m.lien_id ? S.get('missions_pdg', m.lien_id) : null; return '✓ mission' + (v ? ' · ✓ voyage' : ''); },
        tone: (o, v) => /^✓/.test(v || '') ? 'green' : (v ? 'orange' : ''),
        onClick: async o => { if (!estOM(o.row)) return; const m = missionDe(o.id); if (m) { P.agTab = 'missions'; App.go('agenda', { table: 'missions_pdg', id: m.id }); return; }
          sync = true; let mid = null;
          try { const d = datesLibelle(o.row.libelle, o.row.date); const r = await S.insert('missions_pdg', { type: 'Mission', depart: d.depart || o.row.date, retour: d.retour, destination: o.row.destination || null, objet: o.row.libelle || null, montant: U.num(o.row.montant), statut: U.dn(d.retour || d.depart || o.row.date) < U.dn(U.iso(U.todayReal())) ? 'Terminée' : 'Prévue', frais_id: o.id, ordre: S.all('missions_pdg').length + 1 }); mid = typeof r === 'object' && r ? r.id : r; }
          finally { sync = false; }
          UI.toast('Mission ajoutée dans l’agenda (avec son voyage)', 'ok'); App.render(); } });
    }
    return c;
  };
})(window);
