// Accès à la base : par l'hôte Windows (WebView2) ou par le serveur de développement.
(function (G) {
  const API = {};
  let seq = 0, lastSlow = 0;
  const pending = new Map();
  const wv = G.chrome && G.chrome.webview;
  if (wv) {
    wv.addEventListener('message', e => {
      const m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      if (m.event === 'zoom') { if (G.App && G.App.onHostZoom) G.App.onHostZoom(m.value); return; }
      if (m.event === 'lockNow') { if (G.App && G.App.lock) G.App.lock(m.reason); return; } // Windows verrouillé ou en veille
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      m.ok ? p.resolve(m.result) : p.reject(new Error(m.error));
    });
  }
  API.host = wv ? 'windows' : 'web';
  // Identifiant de cette fenêtre : les changements qu’elle fait ne lui reviennent pas par la mise à jour réseau
  API.src = 'w' + Math.random().toString(36).slice(2, 10);
  const NOMS_OP = { update: 'modification', insert: 'ajout', delete: 'suppression', batch: 'enregistrement groupé', loadAll: 'lecture de la base', saveAttachment: 'pièce jointe', backup: 'sauvegarde', copyNow: 'copie de sauvegarde', login: 'connexion', adminCheck: 'mot de passe', secure: 'protection', unsecure: 'protection' };
  const nomOp = n => NOMS_OP[n] || n || '?';
  // Opérations qu'on peut renvoyer sans risque de doublon si la réponse s'est perdue
  const sansRisque = op => ['update', 'delete', 'loadAll', 'authState', 'info'].includes(op.op) || (op.op === 'batch' && (op.ops || []).every(o => o.op === 'update' || o.op === 'delete'));
  function poste(op, ms) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(Object.assign(new Error('délai'), { delai: true })); } }, ms);
      pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
      wv.postMessage(Object.assign({}, op, { _mid: id }));
    });
  }
  API.ping = () => poste({ op: 'ping' }, 4000);
  API.call = function (op) {
    if (op && !op._src) op = Object.assign({}, op, { _src: API.src });
    if (wv) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        let fini = false, renvoye = false;
        const fin = () => { fini = true; clearTimeout(timer); clearInterval(veille); };
        // Jamais d'attente sans fin : après 8 secondes, on demande au logiciel ce qui l'occupe.
        const veille = setInterval(async () => {
          if (fini) return;
          let st;
          try { st = await API.ping(); }
          catch (e) {
            if (fini) return;
            fin(); pending.delete(id);
            reject(new Error('Le logiciel ne répond plus (' + nomOp(op.op) + '). Ferme-le et rouvre-le : ce qui était déjà enregistré est gardé.'));
            return;
          }
          if (fini) return;
          if (st && st.busy) {
            if (G.UI && G.UI.toast && Date.now() - lastSlow > 15000) { lastSlow = Date.now(); G.UI.toast('Le logiciel termine : ' + nomOp(st.busy) + ' (' + st.seconds + ' s). Ton enregistrement suit, patiente…'); }
          } else if (st && !st.queue && !renvoye && sansRisque(op)) {
            // La base est libre mais la réponse n'est pas arrivée : on renvoie une fois.
            renvoye = true;
            try { const v = await poste(op, 60000); if (!fini) { fin(); pending.delete(id); resolve(v); } }
            catch (e) { if (!fini) { fin(); pending.delete(id); reject(e.delai ? new Error('Pas de réponse du logiciel (' + nomOp(op.op) + '). Ferme-le et rouvre-le.') : e); } }
          }
        }, 8000);
        const timer = setTimeout(() => { if (!fini && pending.has(id)) { fin(); pending.delete(id); reject(new Error('Pas de réponse du logiciel après 5 minutes (' + nomOp(op.op) + '). Ferme-le et rouvre-le, puis envoie le fichier Donnees\\journal.log.')); } }, 300000);
        pending.set(id, { resolve: v => { if (fini) return; fin(); resolve(v); }, reject: e => { if (fini) return; fin(); reject(e); } });
        wv.postMessage(Object.assign({}, op, { _mid: id }));
      });
    }
    return fetch('/api', { method: 'POST', headers: { 'X-DC': '1' }, credentials: 'same-origin', body: JSON.stringify(op) })
      .then(r => r.json())
      .then(m => { if (!m.ok) throw new Error(m.error); return m.result; });
  };

  // Magasin en mémoire, recopie fidèle de la base.
  const S = { tables: {}, schema: null, info: {}, listeners: [] };
  S.load = async function () {
    S.schema = await fetch('schema.json').then(r => r.json());
    const res = await API.call({ op: 'loadAll' });
    S.tables = res.tables;
    S.rev = typeof res.rev === 'number' ? res.rev : 0;
    for (const t of Object.keys(S.schema.tables)) if (!S.tables[t]) S.tables[t] = [];
    S.info = { dbPath: res.dbPath, backupDir: res.backupDir, host: res.host, lastBackup: res.lastBackup };
  };
  S.all = t => S.tables[t] || [];
  S.get = (t, id) => S.all(t).find(r => r.id === id);
  S.changed = function (what) { for (const f of S.listeners) f(what); };
  S.onChange = f => S.listeners.push(f);
  S.insert = async function (t, row) {
    const res = await API.call({ op: 'insert', table: t, row });
    const full = Object.assign(blank(t), row, { id: res.id });
    S.tables[t].push(full);
    if (S.rec) S.rec.push({ k: 'ins', t, id: res.id });
    S.changed(t);
    return full;
  };
  // Modification : l'écran est mis à jour tout de suite, la base suit en arrière-plan.
  S.update = async function (t, id, row) {
    const r = S.get(t, id);
    const before = {};
    if (r) { for (const k of Object.keys(row)) before[k] = r[k]; Object.assign(r, row); }
    if (S.rec && r) S.rec.push({ k: 'upd', t, id, before });
    S.changed(t);
    try { await API.call({ op: 'update', table: t, id, row }); }
    catch (e) { if (r) Object.assign(r, before); S.changed(t); S.fail(e); throw e; }
  };
  S.remove = async function (t, id) {
    const old = S.tables[t];
    const gone = old.find(r => r.id === id);
    if (S.rec && gone) S.rec.push({ k: 'del', t, row: Object.assign({}, gone) });
    S.tables[t] = old.filter(r => r.id !== id);
    S.changed(t);
    try { await API.call({ op: 'delete', table: t, id }); }
    catch (e) { S.tables[t] = old; S.changed(t); S.fail(e); throw e; }
  };
  // ---------- Annuler : chaque action enregistre de quoi revenir en arrière ----------
  S.rec = null;
  S.history = [];
  S.undoable = async function (label, fn) {
    if (S.rec) return fn(); // déjà dans une action enregistrée
    S.rec = [];
    let res;
    try { res = await fn(); }
    finally {
      const ops = S.rec; S.rec = null;
      if (ops.length) { S.history.push({ label, ops }); if (S.history.length > 40) S.history.shift(); }
    }
    return res;
  };
  S.undoLast = async function () {
    const g = S.history.pop();
    if (!g) return null;
    for (const op of g.ops.slice().reverse()) {
      if (op.k === 'ins') { if (S.get(op.t, op.id)) await S.remove(op.t, op.id); }
      else if (op.k === 'upd') { if (S.get(op.t, op.id)) await S.update(op.t, op.id, op.before); }
      else if (op.k === 'del') {
        const res = await API.call({ op: 'insert', table: op.t, row: op.row });
        S.tables[op.t].push(Object.assign({}, op.row, { id: res.id }));
        S.changed(op.t);
      }
      else if (op.k === 'file') await API.call({ op: 'restoreAttachment', trash: op.trash, path: op.path });
    }
    return g.label;
  };
  S.fail = function (e) { if (G.UI) G.UI.toast('Enregistrement impossible : ' + (e.message || e), 'err'); };
  // Remplace le contenu de plusieurs tables en une seule transaction (import).
  S.replaceTables = async function (data) {
    const ops = [];
    for (const t of Object.keys(data)) {
      if (!S.schema.tables[t]) continue;
      ops.push({ op: 'clear', table: t });
      for (const row of data[t]) ops.push({ op: 'insert', table: t, row });
    }
    // Les identifiants viennent de la réponse du lot : pas besoin de relire toute la base
    const res = await API.call({ op: 'batch', ops });
    const fresh = {};
    ops.forEach((o, i) => {
      if (o.op === 'clear') fresh[o.table] = [];
      else fresh[o.table].push(Object.assign(blank(o.table), o.row, { id: res.results[i].id }));
    });
    Object.assign(S.tables, fresh);
    S.changed('*');
  };
  // Plusieurs modifications d'une même table en un seul aller-retour
  S.batchUpdate = async function (t, pairs) {
    if (!pairs.length) return;
    const befores = [];
    for (const [id, row] of pairs) {
      const r = S.get(t, id); const before = {};
      if (r) { for (const k of Object.keys(row)) before[k] = r[k]; Object.assign(r, row); }
      befores.push([r, before]);
      if (S.rec && r) S.rec.push({ k: 'upd', t, id, before });
    }
    S.changed(t);
    try { await API.call({ op: 'batch', ops: pairs.map(([id, row]) => ({ op: 'update', table: t, id, row })) }); }
    catch (e) { for (const [r, b] of befores) if (r) Object.assign(r, b); S.changed(t); S.fail(e); throw e; }
  };
  // Plusieurs paramètres d'un coup : [[cle, valeur, libelle], ...]
  S.setParams = async function (list) {
    const ops = [], news = [];
    for (const [cle, valeur, libelle] of list) {
      const v = valeur === null || valeur === undefined ? null : String(valeur);
      const r = S.all('parametres').find(x => x.cle === cle);
      if (r) { r.valeur = v; ops.push({ op: 'update', table: 'parametres', id: r.id, row: { valeur: v } }); news.push(null); }
      else { const row = { cle, valeur: v, libelle: libelle || cle }; ops.push({ op: 'insert', table: 'parametres', row }); news.push(row); }
    }
    if (!ops.length) return;
    const res = await API.call({ op: 'batch', ops });
    news.forEach((row, i) => { if (row) S.tables.parametres.push(Object.assign(blank('parametres'), row, { id: res.results[i].id })); });
    S.changed('parametres');
  };
  S.batchInsert = async function (t, rows) {
    const res = await API.call({ op: 'batch', ops: rows.map(row => ({ op: 'insert', table: t, row })) });
    rows.forEach((row, i) => S.tables[t].push(Object.assign({ id: res.results[i].id }, blank(t), row)));
    S.changed(t);
  };
  function blank(t) {
    const o = {};
    for (const c of Object.keys(S.schema.tables[t])) o[c] = null;
    return o;
  }
  // Paramètres clé / valeur
  S.param = function (cle, def) {
    const r = S.all('parametres').find(x => x.cle === cle);
    return r && r.valeur !== null && r.valeur !== '' ? r.valeur : def;
  };
  S.paramNum = function (cle, def) { const v = U.num(S.param(cle, null)); return v === null ? def : v; };
  S.setParam = async function (cle, valeur, libelle) {
    const r = S.all('parametres').find(x => x.cle === cle);
    if (r) await S.update('parametres', r.id, { valeur: valeur === null ? null : String(valeur) });
    else await S.insert('parametres', { cle, valeur: valeur === null ? null : String(valeur), libelle: libelle || cle });
  };
  // Réglage enregistré sans redessiner l’écran (mémoire interne du logiciel)
  S.setParamCalme = async function (cle, valeur, libelle) {
    const v = valeur === null || valeur === undefined ? null : String(valeur);
    const r = S.all('parametres').find(x => x.cle === cle);
    if (r) { if (r.valeur === v) return; r.valeur = v; await API.call({ op: 'update', table: 'parametres', id: r.id, row: { valeur: v } }); }
    else { const res = await API.call({ op: 'insert', table: 'parametres', row: { cle, valeur: v, libelle: libelle || cle } }); S.tables.parametres.push(Object.assign(blank('parametres'), { cle, valeur: v, libelle: libelle || cle, id: res.id })); }
  };
  S.list = function (name) {
    return S.all('listes').filter(x => x.liste === name).sort(U.by(x => x.ordre === null ? 9999 : x.ordre));
  };
  S.listValues = name => S.list(name).map(x => x.valeur);
  G.API = API;
  G.S = S;
})(window);
