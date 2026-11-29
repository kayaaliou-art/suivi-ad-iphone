// Version 1 (suite) : plus de réglages dans Paramètres, sans toucher au code.
// - Rangement du menu : domaine et ordre de chaque page, ordre des domaines (paramètre « menu_plan »).
// - Raccourcis vers les réglages des pages : matrice d’Eisenhower, étapes des prestations, onglets de Docs Important.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, S = G.S, U = G.U;
  const esc = U.esc;
  // Identifiant fixe de chaque domaine (son nom d’origine), même s’il est renommé
  for (const g of App.MENU) g._id = g.group || '_haut';
  const ORIGINE = { groupes: App.MENU.map(g => g._id), pages: {}, ordre: {} };
  App.MENU.forEach(g => g.items.forEach((it, i) => { ORIGINE.pages[it[0]] = g._id; ORIGINE.ordre[it[0]] = (i + 1) * 10; }));
  const lirePlan = () => { try { const v = S.param('menu_plan', ''); return v ? JSON.parse(v) : null; } catch (e) { return null; } };

  App.appliquerPlan = function () {
    const plan = lirePlan() || ORIGINE;
    const parId = new Map(App.MENU.map(g => [g._id, g]));
    const tous = []; App.MENU.forEach(g => g.items.forEach((it, i) => tous.push({ it, g: g._id, i })));
    const cible = new Map([...parId.keys()].map(k => [k, []]));
    for (const x of tous) {
      const d = plan.pages && parId.has(plan.pages[x.it[0]]) ? plan.pages[x.it[0]] : (ORIGINE.pages[x.it[0]] && parId.has(ORIGINE.pages[x.it[0]]) ? ORIGINE.pages[x.it[0]] : x.g);
      const o = plan.ordre && isFinite(plan.ordre[x.it[0]]) ? Number(plan.ordre[x.it[0]]) : (ORIGINE.ordre[x.it[0]] || 999 + x.i);
      cible.get(d).push({ it: x.it, o });
    }
    for (const [k, l] of cible) { const g = parId.get(k); l.sort((a, b) => a.o - b.o); g.items.splice(0, g.items.length, ...l.map(y => y.it)); }
    const ordreG = (plan.groupes || ORIGINE.groupes).filter(k => parId.has(k));
    const reste = [...parId.keys()].filter(k => !ordreG.includes(k));
    App.MENU.splice(0, App.MENU.length, ...ordreG.concat(reste).map(k => parId.get(k)));
  };
  const ens0 = App.ensureDefaults;
  App.ensureDefaults = async function () { const r = await ens0.apply(this, arguments); try { App.appliquerPlan(); } catch (e) { console.warn('Menu', e); } return r; };

  P.cardRangementMenu = function (el) {
    const c = P.card(el, 'Rangement du menu');
    const plan = lirePlan() || ORIGINE;
    const groupes = App.MENU.map(g => ({ id: g._id, nom: g.group || 'Haut du menu (sans domaine)' }));
    const lignes = []; App.MENU.forEach(g => g.items.forEach((it, i) => lignes.push({ id: it[0], nom: it[1], g: g._id, o: plan.ordre && isFinite(plan.ordre[it[0]]) ? plan.ordre[it[0]] : (i + 1) * 10 })));
    c.innerHTML += `<p class="help">Choisis le domaine de chaque page et son ordre (10, 20, 30… ; le plus petit en haut). L’ordre des domaines se règle de la même façon. Les noms se changent dans « Noms des menus et des pages ».</p>
      <div class="rm-g"><b>Ordre des domaines :</b> ${groupes.map((g, i) => `<label class="rm-d">${esc(g.nom)} <input type="number" step="1" data-go-ord="${esc(g.id)}" value="${(i + 1) * 10}"></label>`).join('')}</div>
      <div class="grid-scroll"><table class="evlist"><thead><tr><th>Page</th><th>Domaine</th><th class="num">Ordre</th></tr></thead><tbody>${lignes.map(l => `<tr><td>${esc(l.nom)}</td><td><select data-rm-g="${esc(l.id)}">${groupes.map(g => `<option value="${esc(g.id)}" ${g.id === l.g ? 'selected' : ''}>${esc(g.nom)}</option>`).join('')}</select></td><td class="num"><input type="number" step="1" style="width:80px" data-rm-o="${esc(l.id)}" value="${l.o}"></td></tr>`).join('')}</tbody></table></div>
      <p><button class="btn primary" data-rm-save>${UI.lu('save')} Enregistrer le rangement</button> <button class="btn" data-rm-reset>${UI.lu('rotate-ccw')} Rangement d’origine</button></p>`;
    c.querySelector('[data-rm-save]').onclick = async () => {
      if (P.demanderAdmin && !(await P.demanderAdmin('Ranger le menu'))) return;
      const nv = { pages: {}, ordre: {}, groupes: [] };
      c.querySelectorAll('[data-rm-g]').forEach(s => { nv.pages[s.dataset.rmG] = s.value; });
      c.querySelectorAll('[data-rm-o]').forEach(i => { nv.ordre[i.dataset.rmO] = Number(i.value) || 0; });
      nv.groupes = [...c.querySelectorAll('[data-go-ord]')].map(i => [i.dataset.goOrd, Number(i.value) || 0]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
      await S.setParam('menu_plan', JSON.stringify(nv), 'Rangement du menu');
      App.appliquerPlan(); UI.toast('Menu rangé', 'ok'); App.render();
    };
    c.querySelector('[data-rm-reset]').onclick = async () => {
      if (P.demanderAdmin && !(await P.demanderAdmin('Ranger le menu'))) return;
      await S.setParam('menu_plan', '', 'Rangement du menu');
      App.appliquerPlan(); UI.toast('Rangement d’origine remis', 'ok'); App.render();
    };
  };
  P.cardReglagesPages = function (el) {
    const c = P.card(el, 'Réglages des pages');
    const L1 = [
      ['list-checks', 'Matrice d’Eisenhower (Urgences)', 'Sujets importants et montant à partir duquel une tâche est importante.', () => P.eisReglages && P.eisReglages()],
      ['circle-plus', 'Étapes des prestations ajoutées (Bons de commande)', 'Étapes de chaque prestation ajoutée.', () => P.bcEtapes && P.bcEtapes()],
      ['folder-open', 'Onglets de Docs Important', 'Renommer, ajouter ou retirer des onglets.', () => P.docsGererOnglets && P.docsGererOnglets()],
      ['users', 'Postes du personnel', 'Liste des postes (chauffeurs et personnel du PDG).', () => P.gererPostes && P.gererPostes()]
    ].filter(x => x[3]);
    c.innerHTML += `<p class="help">Les autres listes (unités, étapes, types de documents, banques…) sont dans « Listes de choix » ci-dessus.</p><div class="rp-l">${L1.map((x, i) => `<button class="btn rp-b" data-rp="${i}">${UI.lu(x[0])}<span><b>${esc(x[1])}</b><small>${esc(x[2])}</small></span></button>`).join('')}</div>`;
    c.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => L1[Number(b.dataset.rp)][3]());
  };
  const par0 = P.parametres;
  P.parametres = function (el) {
    const out = par0.apply(this, arguments);
    if (!el.querySelector('.param-tabs')) return out;
    const t = P.paramTab || 'reglages';
    if (t === 'listes') P.cardReglagesPages(el);
    if (t === 'menus') P.cardRangementMenu(el);
    return out;
  };

  // ================= Onglet ouvert en premier : choisi par l’épingle de la barre d’onglets =================
  const cleOnglet = b => { if (!b) return null; for (const a of b.attributes) if (/^data-/.test(a.name) && a.value) return a.name + '=' + a.value; return null; };
  let aOuvrir = null;
  const go1 = App.go;
  App.go = function (page, hl) {
    if (page && page !== App.page && !(hl && hl.table) && S.param('onglet_ouvert_' + page, '')) aOuvrir = page;
    return go1.apply(App, arguments);
  };
  const rd1 = App.render;
  App.render = function () {
    const out = rd1.apply(this, arguments);
    try {
      const bar = document.querySelector('#main .section.tabs'); if (!bar) return out;
      const voulu = S.param('onglet_ouvert_' + App.page, '');
      if (aOuvrir === App.page) {
        aOuvrir = null;
        const [an, av] = String(voulu).split('=');
        const b = [...bar.querySelectorAll('.tab')].find(x => x.getAttribute(an) === av);
        if (b && !b.classList.contains('on')) { setTimeout(() => b.click(), 0); return out; }
      }
      if (!bar.querySelector('.tab-pin')) {
        const on = bar.querySelector('.tab.on'), k = cleOnglet(on);
        if (k) {
          const pin = document.createElement('button'); pin.type = 'button';
          const fixe = voulu === k;
          pin.className = 'tab tab-pin' + (fixe ? ' fixe' : '');
          pin.title = fixe ? 'Cette page s’ouvre sur cet onglet (clic pour revenir au choix d’origine)' : 'Ouvrir toujours cette page sur l’onglet affiché';
          pin.innerHTML = UI.lu('pin');
          pin.onclick = async () => {
            if (P.demanderAdmin && !(await P.demanderAdmin('Choisir l’onglet d’ouverture'))) return;
            await S.setParam('onglet_ouvert_' + App.page, fixe ? '' : k, 'Onglet ouvert en premier : ' + App.title(App.page));
            UI.toast(fixe ? 'Onglet d’ouverture d’origine remis' : 'La page s’ouvrira sur « ' + on.textContent.trim() + ' »', 'ok'); App.render();
          };
          bar.appendChild(pin);
        }
      }
    } catch (e) { console.warn('Onglet ouvert', e); }
    return out;
  };
})(window);
