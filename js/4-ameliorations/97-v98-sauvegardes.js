// Sauvegardes automatiques réglables (28/11) : « sur 30 jours, les plus anciennes remplacées, tout se règle dans Paramètres ».
// Les réglages sont dans Paramètres › onglet Sauvegardes ; le PC serveur les applique (Database.Sauvegardes.cs).
// La carte « Sauvegardes automatiques » (page Données) montre la prochaine sauvegarde et la liste des copies.
(function (G) {
  const P = G.Pages, S = G.S, U = G.U, L = G.L, UI = G.UI, API = G.API;
  if (!P || !S || !L || !L.PARAMS) return;
  const esc = U.esc;
  const PRM = [
    { cle: 'sauvegarde_auto', libelle: 'Sauvegardes automatiques', def: 'oui', type: 'select', options: ['oui', 'non'], aide: 'non = plus aucune copie automatique (déconseillé).' },
    { cle: 'sauvegarde_frequence', libelle: 'Fréquence', def: 'chaque jour', type: 'select', options: ['chaque jour', 'tous les N jours', 'une fois par semaine'] },
    { cle: 'sauvegarde_tous_les', libelle: 'Tous les N jours : nombre de jours', def: 2, type: 'number', aide: 'Utilisé avec « tous les N jours ».' },
    { cle: 'sauvegarde_jour_semaine', libelle: 'Une fois par semaine : jour (1 = lundi … 7 = dimanche)', def: 1, type: 'number' },
    { cle: 'sauvegarde_heure', libelle: 'Heure de la sauvegarde (HH:MM)', def: '00:00', type: 'text', aide: '00:00 = dès la première ouverture du jour. Si le PC est éteint à cette heure, la sauvegarde se fait au démarrage suivant.' },
    { cle: 'sauvegarde_jours', libelle: 'Garder les sauvegardes pendant (jours)', def: 30, type: 'number', aide: 'Au-delà, les plus anciennes sont remplacées par les nouvelles.' },
    { cle: 'sauvegarde_minimum', libelle: 'Toujours garder au moins (sauvegardes)', def: 3, type: 'number', aide: 'Même très anciennes : utile si le logiciel n’a pas été ouvert depuis longtemps.' },
    { cle: 'sauvegarde_fermeture', libelle: 'Sauvegarder aussi à la fermeture du logiciel', def: 'non', type: 'select', options: ['non', 'oui'], aide: 'Une par jour au plus : celle du jour est remplacée.' },
    { cle: 'copie_jours', libelle: 'Dossier de copie (clé USB, OneDrive) : garder pendant (jours)', def: 30, type: 'number' },
  ];
  PRM.forEach(x => { x.groupe = 'Sauvegardes'; if (!L.PARAMS.some(y => y.cle === x.cle)) L.PARAMS.push(x); });

  // Contrôle des valeurs à l’enregistrement des paramètres (une heure invalide est ramenée à 00:00 par le PC serveur).
  P.sauvegardesValeurs = () => PRM.map(p => [p.cle, S.param(p.cle, p.def)]);

  const avant = P.cardCopie;
  P.cardCopie = function (el) {
    const c = P.card(el, 'Sauvegardes automatiques');
    c.innerHTML = '<p class="help">Lecture…</p>';
    (async () => {
      let r = null;
      try { r = await API.call({ op: 'sauvegardes' }); } catch (e) { /* ancien PC serveur */ }
      const val = k => { const p = PRM.find(x => x.cle === k); return S.param(k, p.def); };
      const actif = !/^n/i.test(String(val('sauvegarde_auto')));
      const f = String(val('sauvegarde_frequence'));
      const quand = !actif ? 'arrêtées' : f.includes('tous') ? 'tous les ' + val('sauvegarde_tous_les') + ' jours' : f.includes('semaine') ? 'chaque ' + (['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][+val('sauvegarde_jour_semaine')] || 'lundi') : 'chaque jour';
      const L2 = (r && r.liste) || [];
      c.innerHTML = `<p><b>${actif ? 'Actives' : 'Arrêtées'}</b> : ${esc(quand)}${actif && val('sauvegarde_heure') !== '00:00' ? ' à ' + esc(val('sauvegarde_heure')) : ''}, gardées ${esc(String(val('sauvegarde_jours')))} jours (les plus anciennes sont remplacées).</p>
        <p class="help">Dernière : <b>${esc((r && r.derniere) || 'aucune')}</b>${r && r.prochaine ? ' · prochaine : <b>' + esc(r.prochaine) + '</b>' : ''}. ${L2.length} sauvegarde(s) dans <code>${esc((r && r.dossier) || '')}</code>.</p>
        <div class="btn-row"><button class="btn primary" data-sv-maint>Sauvegarder maintenant</button><button class="btn" data-sv-regl>Régler (Paramètres › Sauvegardes)</button></div>
        ${L2.length ? `<details><summary>Liste des sauvegardes</summary><table class="mini-t"><tr><th>Date</th><th>Type</th><th class="num">Taille</th></tr>${L2.slice(0, 120).map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.type)}</td><td class="num">${(x.ko / 1024).toFixed(1)} Mo</td></tr>`).join('')}</table><p class="help">Pour revenir à l’une d’elles : bouton « Restaurer une sauvegarde » ci-dessus, puis choisis le fichier dans ce dossier.</p></details>` : ''}`;
      c.querySelector('[data-sv-maint]').onclick = async () => { try { const x = await API.call({ op: 'backup', sansDemander: true }); UI.toast('Sauvegarde faite' + (x && x.path ? ' : ' + x.path : ''), 'ok'); } catch (e) { UI.toast(e.message || String(e), 'err'); } };
      c.querySelector('[data-sv-regl]').onclick = () => { try { UI.gridState.set('param-grp', 'Sauvegardes'); } catch (e) { } G.App.go('parametres'); };
    })();
    if (avant) avant(el);
  };
})(window);
