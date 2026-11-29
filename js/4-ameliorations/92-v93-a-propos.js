// v93 (25/11) : page « À propos », comme dans AURELIUS : nom du logiciel, adresse sur le réseau, nouveautés.
// Le nom (DC Pilote ou Suivi AD) vient de produit.json ; l’adresse vient des réglages réseau quand ils sont lisibles.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, U = G.U;
  if (!P || !App || !UI) return;
  const esc = U.esc;
  const sys = App.MENU.find(g => g.group === 'Système') || App.MENU[App.MENU.length - 1];
  if (sys && !sys.items.some(i => i[0] === 'apropos')) sys.items.push(['apropos', 'À propos', 'info']);

  let produit = null;
  const lireProduit = async () => {
    if (produit) return produit;
    try { produit = await fetch('produit.json', { cache: 'no-store' }).then(r => r.json()); } catch (e) { produit = {}; }
    return produit;
  };

  // Nouveautés, de la plus récente à la plus ancienne. « etudes » : seulement quand Études DC est dans le logiciel.
  const NOUVEAUTES = [
    { date: '28/11/2026', titre: 'Partage réseau et mots de passe plus sûrs', points: [
      'Le pare-feu Windows est vérifié en entier : une règle qui bloque le logiciel est trouvée et retirée, pour le dossier exact du programme.',
      'Après 5 mauvais mots de passe venus du réseau, le nom est bloqué 5 minutes.',
      'Un mauvais mot de passe ne fait plus attendre les autres postes.',
      'Sur un poste relié, le mot de passe est demandé par défaut (réglage « reseau_sans_mdp » pour revenir au nom seul).',
    ] },
    { date: '25/11/2026', titre: 'Import, partage réseau et affichage', points: [
      'L’import d’un export complet (.zip avec les pièces jointes) fonctionne de nouveau, depuis le PC serveur, un poste relié ou un navigateur.',
      'L’adresse pour les autres postes est construite avec le nom du PC serveur, et affichée en grand ici et dans Partage réseau.',
      'Plus de clignotement : les pages ne rejouent plus d’animation à chaque enregistrement.'
    ] },
    { date: '25/11/2026', titre: 'Chaque ligne a son auteur', points: [
      'Chaque ligne garde qui l’a ajoutée et qui l’a modifiée en dernier (au survol d’une ligne, et en haut de sa fiche).',
      'Cinq niveaux par rôle et par page : Tout, Modifier tout, Les siens, Voir, Caché.',
      'Cadenas « Protéger » : seuls l’auteur de la ligne et l’administrateur peuvent alors la changer ou la supprimer.',
      'Corbeille : une ligne supprimée y reste 30 jours ; l’administrateur la remet en un clic (Paramètres › Réseau et accès).'
    ] },
    { date: '24/11/2026', titre: 'Sur téléphone et pour tous', points: [
      'Sur un téléphone : barre de pages en bas, menu en tiroir, tableaux affichés en cartes, texte d’au moins 16 px.',
      'Contrastes renforcés, contour visible au clavier, libellés lus par les lecteurs d’écran.',
      'Pages plus légères : ouverture plus rapide depuis un autre poste.'
    ] },
    { date: '24/11/2026', titre: 'Ouvrir le logiciel depuis un navigateur', points: [
      'Un poste sert de serveur ; les autres ouvrent simplement leur navigateur sur le réseau local et se connectent.',
      'Rôles réglables page par page (Direction, Chargé(e) d’études, Visiteur, ou tes propres rôles).',
      'Le nom sur le réseau se change dans Paramètres › Réseau et accès.'
    ] },
    { date: '24/11/2026', titre: 'Études technico-économiques intégrées', etudes: true, points: [
      'Les études DC (TRADEX) s’ouvrent depuis le menu, avec les mêmes comptes et les mêmes droits.'
    ] }
  ];

  P.apropos = function (el) {
    P.head(el, 'À propos', 'Le logiciel, son adresse sur le réseau et ce qui a changé.');
    const c = P.card(el);
    c.innerHTML = `<div class="ap-wrap"><p class="help">Chargement…</p></div>`;
    (async () => {
      const pr = await lireProduit();
      let ri = null; try { ri = G.API && await G.API.call({ op: 'reseauInfo' }); } catch (e) { ri = null; }
      const nom = pr.nom || 'DC Pilote';
      const nomWeb = (ri && ri.nomWeb) || pr.nomReseau || 'dc-pilote';
      const port = (ri && ri.portWeb) || pr.portNavigateur || 3240;
      // Adresse donnée par le serveur (nom du PC, qui répond partout) ; sinon le nom réseau.
      const adresse = (ri && ri.navigateur && ri.navigateur.adresse) || `https://${(ri && ri.navigateur && ri.navigateur.pc) || 'nom-du-pc-serveur'}:${port}`;
      const version = ri && ri.version ? ri.version : '';
      const liste = NOUVEAUTES.filter(n => !n.etudes || pr.etudes !== false);
      const zone = c.querySelector('.ap-wrap'); if (!zone) return;
      zone.innerHTML = `
        <div class="ap-tete">
          <div class="ap-logo">${UI.lu('info')}</div>
          <div><h2>${esc(nom)}</h2><p>Downstream Consulting S.A.${version ? ' · version ' + esc(version) : ''}</p></div>
        </div>
        <div class="ap-adr"><small>Adresse à taper dans le navigateur des autres postes (lue sur ce PC, elle suit son nom)</small><b>${esc(adresse)}</b></div>
        <dl class="ap-dl">
          <div><dt>Premier accès</dt><dd><small style="margin-top:0">Au premier accès, le navigateur prévient que le certificat n’est pas reconnu : c’est normal sur un réseau local, choisis « Continuer ».</small></dd></div>
          <div><dt>Données</dt><dd>Sur le poste serveur uniquement, avec une sauvegarde chaque jour. Rien ne part sur Internet.</dd></div>
          <div><dt>Connecté</dt><dd>${esc((App.session && App.session.user) || '—')}${App.session && App.session.role ? ' · ' + esc(App.session.role === 'admin' ? 'administrateur' : 'utilisateur') : ''}</dd></div>
        </dl>
        <h3 class="ap-t">Nouveautés</h3>
        <ol class="ap-news">${liste.map(n => `<li><div class="ap-d">${esc(n.date)}</div><div><b>${esc(n.titre)}</b><ul>${n.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div></li>`).join('')}</ol>
        <p class="ap-act"><button class="btn" data-ap-copier>${UI.lu('copy')} Copier l’adresse</button> <button class="btn" data-ap-aide>${UI.lu('circle-help')} Mode d’emploi</button></p>`;
      const cp = zone.querySelector('[data-ap-copier]');
      if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(adresse); UI.toast('Adresse copiée', 'ok'); } catch (e) { UI.toast(adresse, 'ok'); } };
      const ai = zone.querySelector('[data-ap-aide]'); if (ai) ai.onclick = () => App.go('aide');
    })();
  };

  if (!document.getElementById('apropos-css')) {
    const s = document.createElement('style'); s.id = 'apropos-css';
    s.textContent = `
.ap-tete { display: flex; gap: 14px; align-items: center; margin: 4px 0 16px; }
.ap-logo { width: 52px; height: 52px; border-radius: 14px; background: #17233d; color: #fff; display: grid; place-items: center; flex: none; }
.ap-logo svg { width: 26px; height: 26px; }
.ap-tete h2 { margin: 0; font-size: 22px; color: #17233d; } .ap-tete p { margin: 2px 0 0; color: #5c6975; }
.ap-adr { margin: 0 0 16px; } .ap-adr small { display: block; color: #5c6975; margin-bottom: 4px; }
.ap-adr b { display: block; padding: 14px 18px; border: 2px solid #17233d; border-radius: 12px; background: #fff; color: #17233d; font: 700 28px/1.2 Consolas, 'Cascadia Mono', monospace; letter-spacing: .02em; word-break: break-all; user-select: all; }
.ap-dl { display: grid; gap: 0; margin: 0 0 18px; border: 1px solid var(--line, #dde1e6); border-radius: 12px; overflow: hidden; }
.ap-dl > div { display: grid; grid-template-columns: 220px 1fr; gap: 12px; padding: 10px 14px; border-top: 1px solid var(--line, #dde1e6); }
.ap-dl > div:first-child { border-top: 0; }
.ap-dl dt { color: #5c6975; font-weight: 600; } .ap-dl dd { margin: 0; } .ap-dl dd small { display: block; color: #5c6975; margin-top: 4px; }
.ap-t { margin: 0 0 10px; border: 0; border-radius: 0; background: none; padding-top: 0; padding-bottom: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: #4a4e52; border-left: 3px solid #dc1d24 !important; padding-left: 8px; }
.ap-news { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ap-news > li { display: grid; grid-template-columns: 110px 1fr; gap: 12px; padding: 12px 14px; border: 1px solid var(--line, #dde1e6); border-left: 4px solid #17233d; border-radius: 12px; background: #fff; }
.ap-news > li:first-child { border-left-color: #dc1d24; }
.ap-d { color: #5c6975; font-weight: 600; font-size: 13px; }
.ap-news ul { margin: 6px 0 0; padding-left: 18px; } .ap-news ul li { margin: 3px 0; }
.ap-act { margin-top: 16px; }
@media (max-width: 760px) { .ap-dl > div, .ap-news > li { grid-template-columns: 1fr; gap: 4px; } }`;
    document.head.appendChild(s);
  }
})(window);
