// Version 67 (10/11/2026) : protections renforcées.
// Côté Windows (MainWindow.Securite.cs) : blocage après 5 essais ratés pendant 5 minutes, journal de sécurité,
// verrouillage quand Windows se verrouille ou se met en veille, contrôle de la base au démarrage.
// Ici : page « Utilisateurs et sécurité » (carte des protections et journal), alerte si la base est abîmée,
// masquage des données à l’écran quand la fenêtre est réduite (option), réglages dans Paramètres.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U, L = G.L;
  const esc = U.esc;
  const G_S = 'Sécurité et affichage';
  const PRM = [
    { cle: 'secu_masquer_reduit', libelle: 'Sécurité : masquer les données quand la fenêtre est réduite ou cachée (oui / non)', def: 'oui', type: 'text', groupe: G_S },
    { cle: 'secu_controle_base', libelle: 'Sécurité : contrôler la base à chaque ouverture (oui / non)', def: 'oui', type: 'text', groupe: G_S }
  ];
  if (L.PARAMS) for (const p of PRM) if (!L.PARAMS.some(x => x.cle === p.cle)) L.PARAMS.push(p);
  const oui = k => /^o/i.test(String(S.param(k, (PRM.find(x => x.cle === k) || {}).def || 'oui') || ''));
  const windows = () => G.API && G.API.host === 'windows';

  // ---------- Écran masqué quand la fenêtre est cachée ----------
  document.addEventListener('visibilitychange', () => {
    try {
      if (!App.session || !App.session.secured || !S.schema) return;
      document.body.classList.toggle('secu-masque', document.hidden && oui('secu_masquer_reduit'));
    } catch (e) { /* */ }
  });

  // ---------- Contrôle de la base à l’ouverture ----------
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () {
    await ens0.apply(this, arguments);
    if (!windows() || !oui('secu_controle_base')) return;
    try {
      const r = await G.API.call({ op: 'baseControle' });
      if (r && r.erreur) setTimeout(() => UI.modal('Base de données à vérifier', `<p>Le contrôle de la base au démarrage a trouvé un problème :</p><p class="muted">${esc(r.erreur)}</p><p>Les données restent ouvertes. Fais tout de suite une copie (Paramètres › Données › Sauvegarde) puis, si des écrans sont vides ou faux, restaure la dernière sauvegarde de la veille.</p>`, [{ label: 'Compris', value: true, primary: true }]), 1500);
    } catch (e) { /* ancienne version du programme */ }
  };

  // ---------- Page Utilisateurs et sécurité : protections et journal ----------
  const sec0 = P.securite;
  if (sec0) P.securite = function (el, C) {
    const out = sec0.apply(this, arguments);
    if (!App.session || !App.session.secured) return out;
    const c = P.card(P.section(el, ''), 'Protections en place', 'secu-prot');
    const m = S.paramNum('verrou_minutes', 10);
    const L2 = [
      ['lock', 'Base et sauvegardes chiffrées', 'Sans mot de passe, le fichier de la base est illisible (SQLCipher, AES-256).'],
      ['key-round', 'Mots de passe jamais gardés en clair', 'Seule une empreinte renforcée est gardée ; on peut remplacer un mot de passe, jamais le lire.'],
      ['shield-alert', 'Blocage après 5 essais ratés', 'La connexion se bloque 5 minutes, même si on ferme et rouvre le logiciel.'],
      ['clock', 'Verrouillage automatique', m ? 'Après ' + m + ' minute(s) sans activité (Paramètres › Réglages), Ctrl + L à tout moment.' : 'Désactivé : règle « verrou_minutes » dans Paramètres.'],
      ['monitor', 'Verrouillage avec Windows', 'Le logiciel se verrouille quand Windows est verrouillé (Windows + L), change d’utilisateur ou se met en veille.'],
      ['eye-off', 'Écran masqué', 'Les données sont cachées quand la fenêtre est réduite ou cachée' + (oui('secu_masquer_reduit') ? '.' : ' (désactivé dans Paramètres).')],
      ['user-cog', 'Droits', 'Paramètres, Données (export et import), comptes et suppressions demandent le mot de passe admin.'],
      ['database', 'Contrôle de la base', 'La base est contrôlée à chaque ouverture ; une alerte s’affiche si elle est abîmée.'],
      ['scroll-text', 'Journal de sécurité', 'Connexions, échecs, blocages, verrouillages et changements de comptes, visibles par l’admin seulement.']
    ];
    c.innerHTML = `<div class="secu-grid">${L2.map(([ic, t, d]) => `<div class="secu-it"><span class="secu-ic">${UI.lu(ic)}</span><div><b>${esc(t)}</b><small>${esc(d)}</small></div></div>`).join('')}</div>`;
    const j = P.card(P.section(el, ''), 'Journal de sécurité', 'secu-journal');
    j.innerHTML = `<div class="toolbar"><button class="btn" data-j>${UI.lu('scroll-text')} Afficher le journal</button><span class="help">Réservé à l’administrateur. Aucun mot de passe n’y est écrit.</span></div><div data-l></div>`;
    j.querySelector('[data-j]').onclick = async () => {
      let r = null;
      try { r = await G.API.call({ op: 'secLog' }); }
      catch (e) { if (/administrateur demandé/i.test(e.message) && P.askAdmin && (await P.askAdmin())) { try { r = await G.API.call({ op: 'secLog' }); } catch (e2) { UI.toast(e2.message, 'err'); } } else UI.toast(e.message, 'err'); }
      if (!r) return;
      const box = j.querySelector('[data-l]');
      const ton = q => (/échec|refus|bloqu|incorrect/i.test(q) ? 'secu-ko' : (/verrou/i.test(q) ? 'muted' : ''));
      box.innerHTML = r.length ? `<table class="mini-t secu-t"><thead><tr><th>Date</th><th>Événement</th><th>Nom</th><th>Poste</th></tr></thead><tbody>${r.map(x => `<tr><td class="nowrap">${esc(String(x.date || '').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1'))}</td><td class="${ton(x.quoi)}">${esc(x.quoi)}</td><td>${esc(x.qui || '')}</td><td>${esc(x.poste || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Journal vide.</p>';
    };
    return out;
  };
})(window);
