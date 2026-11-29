// v82 (16/11) : « même un débutant va s’en sortir ».
// 1. Aide de la page : bouton « ? » en haut (ou touche F1). Dit à quoi sert la page affichée, liste ses boutons
//    et ses onglets (un clic les lance), et donne les pages liées.
// 2. Visite guidée : 6 étapes qui montrent le menu, la recherche, « Créer », la page, l’apparence et l’aide.
//    Proposée une seule fois à la première ouverture, relançable depuis l’aide et la recherche.
// Textes des pages : tableau PAGES ci-dessous. Réglages : aide_bouton, visite_proposer, visite_proposee.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const par = (cle, libelle, def) => { if (L.PARAMS && !L.PARAMS.some(x => x.cle === cle)) L.PARAMS.push({ cle, libelle, def, type: 'text', groupe: 'Aide et prise en main' }); };
  par('aide_bouton', 'Bouton « ? » en haut : aide de la page affichée (oui / non)', 'oui');
  par('visite_proposer', 'Proposer la visite guidée à la première ouverture (oui / non)', 'oui');
  par('visite_proposee', 'Visite guidée proposée le (vide = la proposer à la prochaine ouverture)', '');
  const lire = (cle, d) => { try { const v = S.param(cle, d); return v === null || v === undefined ? d : String(v); } catch (e) { return d; } };
  const oui = (cle, d) => /^o/i.test(lire(cle, d).trim() || d);

  // ---------- Textes : à quoi sert chaque page, par où commencer, pages liées ----------
  // [à quoi ça sert, par où commencer, pages liées]
  const PAGES = {
    accueil: ['Ta page de départ. « Ma journée » liste ce qui est à faire aujourd’hui et ce qui est en retard.', 'Coche une ligne quand c’est fait. Clique une ligne pour ouvrir la page concernée.', ['urgences', 'priorite', 'taches']],
    urgences: ['Tout ce qui a une date limite, du plus pressé au moins pressé.', 'Reste sur l’onglet « Liste » : coche ce qui est fait, clique une ligne pour l’ouvrir.', ['accueil', 'priorite', 'agenda']],
    priorite: ['Les dossiers que la direction veut voir avancer en premier.', 'Ajoute une priorité avec le bouton en haut, puis mets son état à jour dans le tableau.', ['urgences', 'projets']],
    taches: ['Les tâches qui reviennent chaque semaine, chaque mois ou chaque trimestre.', 'Coche une tâche quand elle est faite : le logiciel calcule seul la prochaine date.', ['urgences', 'agenda']],
    agenda: ['Le calendrier de toutes les échéances du logiciel.', 'Choisis la vue semaine ou mois, puis clique un jour pour voir ce qui tombe ce jour-là.', ['urgences', 'taches']],
    pdg: ['Le compte du PDG : frais de mission avancés et remboursements, mois par mois.', 'Saisis une dépense avec le bouton en haut. La synthèse A4 s’imprime depuis « Imprimer ».', ['versements', 'docs_pdg']],
    versements: ['Les versements en banque et par mobile faits pour le PDG.', 'Note un versement avec le bouton en haut. « Synthèse A4 » imprime le récapitulatif.', ['pdg']],
    docs_pdg: ['Les documents personnels du PDG et leurs dates de validité.', 'Ajoute un document avec sa date de fin : le rappel arrive seul dans les urgences.', ['pdg', 'urgences']],
    projets: ['Le suivi des études et des projets : avancement, blocages, prochaine action.', 'Clique une carte pour ouvrir la fiche du projet. « Faire le point » ouvre les projets l’un après l’autre.', ['bc', 'historique', 'formations']],
    bc: ['Les devis et les bons de commande liés aux projets.', 'Crée un devis ou un bon avec le bouton en haut. La pastille montre le projet lié.', ['projets', 'factures']],
    historique: ['Les points des projets archivés, pour retrouver l’état d’une date passée.', 'Choisis une date dans la liste pour relire le point de ce jour.', ['projets']],
    formations: ['Les formations vendues : bon de commande, jours de théorie et de pratique, étapes.', 'Ajoute une formation, puis coche ses étapes au fur et à mesure.', ['projets', 'bc']],
    achats: ['Les demandes d’achat, de la demande à la livraison.', 'Crée une demande avec le bouton en haut et suis son état dans le tableau.', ['stock', 'prestataires', 'factures']],
    stock: ['Le stock de fournitures : entrées, sorties et articles à racheter.', 'Note un mouvement avec le bouton en haut. Les articles sous le seuil passent en rouge.', ['achats', 'encres']],
    factures: ['Les factures du siège et du PDG (eau, électricité, télévision, internet) avec leurs dates limites.', 'Remplis la case de paiement quand une facture est réglée : elle sort des urgences.', ['urgences', 'contrats']],
    prestataires: ['Les fournisseurs et les artisans, avec leurs contacts.', 'Ajoute un prestataire une fois : il sera proposé partout dans le logiciel.', ['achats', 'maintenance', 'contacts']],
    contrats: ['Les contrats et abonnements, avec leurs dates de fin.', 'Ajoute un contrat avec sa date de fin pour recevoir le rappel à temps.', ['factures', 'prestataires']],
    personnel: ['Le personnel suivi : dotations, primes, heures des chauffeurs.', 'Ouvre une personne pour voir tout ce qui la concerne.', ['epi', 'dotations', 'parc']],
    parc: ['Les véhicules : papiers, entretiens et fiche de vie.', 'Clique un véhicule pour voir sa fiche. Les papiers qui expirent arrivent dans les urgences.', ['dotations', 'flotte', 'maintenance']],
    dotations: ['Le carburant : coupons, dotations du personnel et consommation des véhicules.', 'Saisis la distribution du mois, puis imprime l’état ou le bon de commande.', ['parc', 'personnel']],
    epi: ['Les équipements de protection remis à chaque employé.', 'Note une remise : le rappel de l’année suivante se crée seul.', ['personnel', 'stock']],
    informatique: ['Les ordinateurs et le matériel informatique, avec leur suivi.', 'Ouvre un poste pour noter une panne ou une intervention.', ['encres', 'maintenance']],
    encres: ['Les imprimantes et le stock d’encres.', 'Note une sortie de cartouche : le stock et l’alerte de rachat se mettent à jour.', ['informatique', 'stock']],
    maintenance: ['L’entretien des locaux et des appareils : pannes, travaux, extincteurs.', 'Note une intervention avec le bouton en haut. Les entretiens à refaire arrivent dans les urgences.', ['prestataires', 'parc', 'informatique']],
    courrier: ['Le courrier reçu et envoyé.', 'Enregistre un courrier avec le bouton en haut et joins le scan si tu l’as.', ['notes_service', 'dossiers', 'contacts']],
    notes_service: ['Les notes de service, classées par date et par sujet.', 'Ajoute une note, ou cherche-la par son numéro dans la barre de recherche.', ['courrier', 'dossiers']],
    dossiers: ['Les dossiers en cours qui ne rentrent dans aucune autre page.', 'Crée un dossier, puis note sa prochaine action et sa date.', ['courrier', 'urgences']],
    contacts: ['Le carnet d’adresses commun à tout le logiciel.', 'Ajoute un contact une fois : il est repris dans les projets, le courrier et les prestataires.', ['prestataires', 'courrier']],
    flotte: ['Les lignes téléphoniques de la flotte et leur facture mensuelle.', 'Importe la facture du mois ou saisis les montants par ligne.', ['personnel', 'factures']],
    rapport: ['Le rapport du mois : dépenses, graphiques et comparaison avec le mois précédent.', 'Choisis le mois en haut, coche les parties voulues, puis imprime.', ['indicateurs', 'accueil']],
    indicateurs: ['Les indicateurs de performance et leurs actions.', 'Mets à jour la valeur du mois : la couleur change selon l’objectif.', ['rapport']],
    assistant: ['L’assistant répond aux questions sur tes données et prépare des totaux.', 'Écris ta question en français simple, par exemple « factures en retard ».', ['rapport']],
    securite: ['La protection du logiciel : mots de passe, comptes et journal de sécurité.', 'Crée un compte par personne et choisis ses droits.', ['parametres', 'reseau']],
    parametres: ['Tous les réglages du logiciel, rangés par groupe.', 'Tape un mot dans « Chercher un réglage ». « Atelier du design » règle l’apparence.', ['donnees', 'securite']],
    donnees: ['Les sauvegardes, l’export et l’import de la base.', '« Exporter » crée un fichier à garder. « Importer » le recharge, ici ou sur un autre poste.', ['parametres', 'reseau']],
    aide: ['Le mode d’emploi complet du logiciel.', 'Lis la partie qui t’intéresse, ou lance la visite guidée.', ['accueil']],
    reseau: ['Le partage de la base entre plusieurs postes du bureau.', 'Sur le poste principal, active le partage. Sur les autres, tape son adresse.', ['securite', 'donnees']]
  };
  P.AIDE_PAGES = PAGES;
  const pageId = () => (location.hash || '#/accueil').replace(/^#\/?/, '').split(/[/?]/)[0] || 'accueil';
  const titre = id => { try { return App.title(id) || id; } catch (e) { return id; } };
  const propre = t => String(t || '').replace(/\s+/g, ' ').trim();

  // ---------- 1. Aide de la page ----------
  P.aidePage = async function () {
    const id = pageId(), main = document.getElementById('main');
    const info = PAGES[id] || [propre((main.querySelector('.page-head .sub') || {}).textContent) || 'Page du logiciel.', '', []];
    const boutons = [...main.querySelectorAll('.page-head .head-btns .btn, .page-head .head-btns button')].filter(b => b.offsetParent && propre(b.textContent).length > 1).slice(0, 8);
    const onglets = [...main.querySelectorAll('.tab')].filter(b => b.offsetParent && propre(b.textContent)).slice(0, 10);
    const liees = (info[2] || []).filter(x => PAGES[x]);
    const html = `<div class="ap">
      <p class="ap-quoi">${esc(info[0])}</p>
      ${info[1] ? `<div class="ap-debut">${UI.lu('play')}<div><b>Par où commencer</b><span>${esc(info[1])}</span></div></div>` : ''}
      ${boutons.length ? `<h4>Les boutons de cette page</h4><div class="ap-l">${boutons.map((b, i) => `<button type="button" class="ap-b" data-b="${i}"><b>${esc(propre(b.textContent))}</b>${b.title && propre(b.title) !== propre(b.textContent) ? `<small>${esc(propre(b.title))}</small>` : ''}</button>`).join('')}</div>` : ''}
      ${onglets.length > 1 ? `<h4>Les onglets</h4><div class="ap-o">${onglets.map((b, i) => `<button type="button" class="ap-t" data-o="${i}">${esc(propre(b.textContent))}</button>`).join('')}</div>` : ''}
      ${liees.length ? `<h4>Pages liées</h4><div class="ap-o">${liees.map(x => `<button type="button" class="ap-t" data-p="${x}">${esc(titre(x))}</button>`).join('')}</div>` : ''}
      <div class="ap-pied">${UI.lu('search')}<span>Tu cherches autre chose ? Tape-le dans la barre de recherche en haut (Ctrl + K) : pages, actions, réglages et données s’y trouvent.</span></div>
    </div>`;
    let suite = null;
    const r = await UI.modal('Aide : ' + titre(id), html, [
      { label: 'Raccourcis clavier', value: 'kb' }, { label: 'Mode d’emploi', value: 'aide' }, { label: 'Visite guidée', value: 'visite' }, { label: 'Fermer', value: null, primary: true }
    ], {
      onOpen: ov => {
        const fermer = fn => { suite = fn; const x = ov.querySelector('[data-x]'); if (x) x.click(); };
        ov.querySelectorAll('[data-b]').forEach(e => e.onclick = () => fermer(() => boutons[+e.dataset.b].click()));
        ov.querySelectorAll('[data-o]').forEach(e => e.onclick = () => fermer(() => onglets[+e.dataset.o].click()));
        ov.querySelectorAll('[data-p]').forEach(e => e.onclick = () => fermer(() => App.go(e.dataset.p)));
      }
    });
    if (suite) { setTimeout(() => { try { suite(); } catch (e) { /* le bouton a pu disparaître */ } }, 60); return; }
    if (r === 'kb' && App.raccourcis) App.raccourcis();
    else if (r === 'aide') App.go('aide');
    else if (r === 'visite') P.visite();
  };
  // Bouton « ? » en haut et touche F1
  function bouton() {
    const top = document.getElementById('top'); if (!top) return;
    let b = document.getElementById('aidebtn');
    if (!oui('aide_bouton', 'oui')) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement('button'); b.id = 'aidebtn'; b.className = 'zbtn'; b.title = 'Aide de cette page (F1)';
    b.innerHTML = UI.lu('circle-help');
    b.onclick = () => P.aidePage();
    const ref = document.getElementById('apparbtn') || document.getElementById('kbbtn');
    if (ref && ref.parentNode === top) top.insertBefore(b, ref); else top.appendChild(b);
  }
  G.addEventListener('keydown', e => {
    if (e.key !== 'F1') return;
    if (document.getElementById('login') && document.getElementById('login').offsetParent) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (document.getElementById('visite')) return;
    if (!document.querySelector('.modal-ov')) P.aidePage();
  }, true);

  // ---------- 2. Visite guidée ----------
  const ETAPES = () => [
    ['#side', 'Le menu', 'Les pages sont rangées par domaine. Clique un domaine pour voir ses pages. Les pastilles rouges comptent ce qui presse.', 'droite'],
    ['#top .search', 'La barre de recherche', 'Tape un mot : un projet, un numéro de bon, une page, un réglage. Tout le logiciel se trouve ici. Raccourci : Ctrl + K.', 'bas'],
    ['#creerbtn', 'Le bouton « Créer »', 'Pour ajouter quelque chose sans chercher la bonne page : projet, facture, mouvement de stock, pense-bête…', 'bas'],
    ['#main', 'La page', 'Les cartes en haut résument la page : clique une carte pour voir les lignes qu’elle compte. Dans les tableaux, les cases blanches se modifient d’un clic.', 'centre'],
    ['#apparbtn', 'L’apparence', 'Couleurs, taille du texte, mode sombre, animations : tout se règle ici, dans « Atelier du design ».', 'bas'],
    ['#aidebtn', 'L’aide de la page', 'Perdu ? Ce bouton (ou la touche F1) dit à quoi sert la page affichée et liste ses boutons.', 'bas']
  ].filter(e => { const el = document.querySelector(e[0]); return el && el.offsetParent !== null || e[0] === '#main'; });
  P.visite = function () {
    if (document.getElementById('visite')) return;
    document.querySelectorAll('.visite-carte').forEach(x => x.remove());
    const etapes = ETAPES(); if (!etapes.length) return;
    const v = document.createElement('div'); v.id = 'visite';
    v.innerHTML = '<i class="vi-trou"></i><div class="vi-bulle" role="dialog" aria-live="polite"></div>';
    document.body.appendChild(v);
    const trou = v.querySelector('.vi-trou'), bulle = v.querySelector('.vi-bulle');
    let i = 0;
    const fin = () => { v.remove(); document.removeEventListener('keydown', touche, true); G.removeEventListener('resize', placer); };
    const placer = () => {
      const [sel, , , cote] = etapes[i];
      const el = document.querySelector(sel); if (!el) return;
      // Le zoom du logiciel agrandit aussi la visite : on ramène les mesures de l’écran à l’échelle de la visite
      const k = (v.getBoundingClientRect().width / (v.offsetWidth || 1)) || 1;
      const W = innerWidth / k, H = innerHeight / k;
      const r0 = el.getBoundingClientRect(), r = { left: r0.left / k, top: r0.top / k, width: r0.width / k, height: r0.height / k };
      const m = cote === 'centre' ? -8 : 6;
      const x = Math.max(4, r.left - m), y = Math.max(4, r.top - m), w = Math.min(W - x - 4, r.width + 2 * m), h = Math.min(H - y - 4, r.height + 2 * m);
      Object.assign(trou.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      const bw = bulle.offsetWidth, bh = bulle.offsetHeight;
      let bx, by;
      if (cote === 'droite') { bx = x + w + 14; by = y + 40; }
      else if (cote === 'centre') { bx = x + (w - bw) / 2; by = y + (h - bh) / 2; }
      else { bx = x + w / 2 - bw / 2; by = y + h + 14; }
      bulle.style.left = Math.min(W - bw - 12, Math.max(12, bx)) + 'px';
      bulle.style.top = Math.min(H - bh - 12, Math.max(12, by)) + 'px';
    };
    const montrer = () => {
      const [, t, txt] = etapes[i];
      bulle.innerHTML = `<small>Étape ${i + 1} sur ${etapes.length}</small><b>${esc(t)}</b><p>${esc(txt)}</p><div class="vi-pts">${etapes.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="vi-btns"><button type="button" class="btn" data-v="fin">Passer</button><span></span>${i ? '<button type="button" class="btn" data-v="prec">Précédent</button>' : ''}<button type="button" class="btn primary" data-v="suiv">${i === etapes.length - 1 ? 'Terminer' : 'Suivant'}</button></div>`;
      bulle.querySelector('[data-v=fin]').onclick = fin;
      const p = bulle.querySelector('[data-v=prec]'); if (p) p.onclick = () => { i--; montrer(); };
      bulle.querySelector('[data-v=suiv]').onclick = () => { if (i === etapes.length - 1) { fin(); UI.toast('Visite terminée. La touche F1 ouvre l’aide de la page à tout moment.', 'ok'); } else { i++; montrer(); } };
      placer();
      const s = bulle.querySelector('[data-v=suiv]'); if (s) s.focus();
    };
    function touche(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fin(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); bulle.querySelector('[data-v=suiv]').click(); }
      else if (e.key === 'ArrowLeft' && i) { e.preventDefault(); i--; montrer(); }
    }
    document.addEventListener('keydown', touche, true);
    G.addEventListener('resize', placer);
    montrer();
  };
  // Proposée une seule fois, par une petite carte en bas (jamais une fenêtre qui bloque)
  let propose = false;
  async function proposer() {
    if (propose) return; propose = true;
    try {
      if (!oui('visite_proposer', 'oui') || lire('visite_proposee', '') !== '') return;
      if (document.getElementById('login') && document.getElementById('login').offsetParent) { propose = false; return; }
      await (S.setParamCalme || S.setParam).call(S, 'visite_proposee', U.iso(U.todayReal()), 'Visite guidée proposée le');
      const c = document.createElement('div'); c.className = 'visite-carte';
      c.innerHTML = `${UI.lu('graduation-cap')}<div><b>Première fois ici ?</b><span>Une visite d’une minute montre où tout se trouve.</span></div><button type="button" class="btn primary" data-o>Faire la visite</button><button type="button" class="icon-btn" data-x title="Plus tard">✕</button>`;
      document.body.appendChild(c);
      c.querySelector('[data-o]').onclick = () => { c.remove(); P.visite(); };
      c.querySelector('[data-x]').onclick = () => { c.remove(); UI.toast('La visite reste disponible : bouton « ? » en haut, puis « Visite guidée »', 'info'); };
      setTimeout(() => { if (c.isConnected) c.remove(); }, 60000);
    } catch (e) { /* */ }
  }

  const r0 = App.render;
  App.render = function () {
    const out = r0.apply(this, arguments);
    try { bouton(); if (App.C && !propose) setTimeout(proposer, 2500); } catch (e) { /* */ }
    return out;
  };
})(window);
