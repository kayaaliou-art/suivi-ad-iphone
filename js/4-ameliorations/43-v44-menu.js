// Version 1 (suite) : menu réorganisé par usage.
// Le quotidien en haut, puis le PDG, les projets, les achats et l’argent, les véhicules,
// les moyens généraux, les documents et la communication, le pilotage et le système.
(function (G) {
  const App = G.App;
  const ALL = {};
  const ico = {};
  for (const g of App.MENU) { ico[g.group] = g.icon; for (const it of g.items) ALL[it[0]] = it; }
  const PLAN = [
    { group: null, items: ['accueil', 'urgences', 'priorite', 'taches'] },
    { group: 'PDG', icon: 'crown', items: ['agenda', 'pdg', 'versements', 'docs_pdg'] },
    { group: 'Études & Projets', icon: 'folder-kanban', items: ['projets', 'bc', 'historique'] },
    { group: 'Achats et finances', icon: 'wallet', items: ['achats', 'stock', 'factures', 'prestataires', 'contrats'] },
    { group: 'Personnel et véhicules', icon: 'car', items: ['personnel', 'parc', 'dotations', 'epi'] },
    { group: 'Moyens généraux', icon: 'package', items: ['informatique', 'encres'] },
    { group: 'Courrier et contacts', icon: 'mail', items: ['courrier', 'notes_service', 'dossiers', 'contacts', 'flotte'] },
    { group: 'Pilotage', icon: 'chart-column', items: ['rapport', 'indicateurs', 'assistant'] },
    { group: 'Système', icon: 'settings', items: ['securite', 'parametres', 'donnees', 'aide'] }
  ];
  const pris = new Set();
  const NEW = PLAN.map(g => ({ group: g.group, icon: g.icon, items: g.items.filter(id => ALL[id] && !pris.has(id) && pris.add(id)).map(id => ALL[id]) }));
  // Une page ajoutée plus tard et absente du plan reste visible, dans « Moyens généraux »
  const reste = Object.keys(ALL).filter(id => !pris.has(id));
  if (reste.length) NEW.find(g => g.group === 'Moyens généraux').items.push(...reste.map(id => ALL[id]));
  App.MENU.splice(0, App.MENU.length, ...NEW.filter(g => g.items.length));
})(window);
