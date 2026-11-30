// Suivi AD sur iPhone (29/11) : la base est dans le téléphone, sans le PC.
// Le moteur est celui du serveur d’essai (dev/server.js, même protocole que le logiciel Windows), recopié ici
// au moment de la construction et branché sur SQLite (sql.js) ; la base est gardée dans l’iPhone (IndexedDB).
// Les appels « /api » de la page ne partent donc jamais sur internet : ils restent dans le téléphone.
(function (G) {
  'use strict';
  const NOM_IDB = 'suivi-ad-iphone', V_IDB = 1;

  // ---------- IndexedDB : la base (un seul fichier) et les pièces jointes ----------
  const idb = new Promise((ok, ko) => {
    const r = indexedDB.open(NOM_IDB, V_IDB);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('base')) d.createObjectStore('base'); if (!d.objectStoreNames.contains('fichiers')) d.createObjectStore('fichiers'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  const tx = (store, mode, f) => idb.then((d) => new Promise((ok, ko) => { const t = d.transaction(store, mode); const s = t.objectStore(store); const res = f(s); t.oncomplete = () => ok(res && 'result' in res ? res.result : undefined); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); }));
  const idbLire = (store, k) => tx(store, 'readonly', (s) => s.get(k));
  const idbTout = (store) => idb.then((d) => new Promise((ok, ko) => { const out = new Map(); const t = d.transaction(store, 'readonly'); const c = t.objectStore(store).openCursor(); c.onsuccess = () => { const x = c.result; if (x) { out.set(x.key, x.value); x.continue(); } }; t.oncomplete = () => ok(out); t.onerror = () => ko(t.error); }));

  // ---------- Petits outils de Node.js refaits pour le navigateur ----------
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64De = (s) => { const t = atob(String(s || '')); const a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
  const b64Vers = (a) => { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const Buf = {
    from(x, e) {
      const a = e === 'base64' ? b64De(x) : typeof x === 'string' ? enc.encode(x) : new Uint8Array(x);
      a.toString = (f) => (f === 'base64' ? b64Vers(a) : dec.decode(a));
      return a;
    },
  };
  const path = {
    sep: '/',
    normalize(p) { const out = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return (String(p).startsWith('/') ? '/' : '') + out.join('/'); },
    join(...l) { return path.normalize(l.map(String).join('/').replace(/\\/g, '/')); },
    resolve(...l) { let p = ''; for (const x of l) { const s = String(x).replace(/\\/g, '/'); p = s.startsWith('/') ? s : p + '/' + s; } return path.normalize('/' + p); },
    dirname(p) { const s = String(p).replace(/\/+$/, ''); const i = s.lastIndexOf('/'); return i <= 0 ? '/' : s.slice(0, i); },
    basename(p) { const s = String(p).replace(/\\/g, '/').replace(/\/+$/, ''); return s.slice(s.lastIndexOf('/') + 1); },
    extname(p) { const b = path.basename(p); const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; },
  };
  // Fichiers (pièces jointes, sauvegardes) : en mémoire, recopiés dans IndexedDB.
  const FICHIERS = new Map();
  const aEcrire = new Map(); let attFichiers = 0;
  const garderFichier = (p, v) => { aEcrire.set(p, v); clearTimeout(attFichiers); attFichiers = setTimeout(viderFichiers, 50); };
  function viderFichiers() {
    if (!aEcrire.size) return Promise.resolve();
    const l = [...aEcrire]; aEcrire.clear();
    return tx('fichiers', 'readwrite', (s) => { for (const [k, v] of l) { if (v === null) s.delete(k); else s.put(v, k); } }).catch((e) => console.warn('fichiers', e));
  }
  const fs = {
    existsSync(p) { p = path.resolve(p); if (FICHIERS.has(p)) return true; const d = p + '/'; for (const k of FICHIERS.keys()) if (k.startsWith(d)) return true; return false; },
    mkdirSync() { },
    readFileSync(p, e) { p = path.resolve(p); if (p.endsWith('/web/schema.json')) return JSON.stringify(G.__schemaIphone); const v = FICHIERS.get(p); if (!v) throw new Error('Fichier introuvable : ' + path.basename(p)); return e ? dec.decode(v) : Buf.from(v); },
    writeFileSync(p, data) { p = path.resolve(p); const v = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data); FICHIERS.set(p, v); garderFichier(p, v); },
    unlinkSync(p) { p = path.resolve(p); if (!FICHIERS.delete(p)) throw new Error('Fichier introuvable'); garderFichier(p, null); },
    renameSync(a, b) { a = path.resolve(a); b = path.resolve(b); const v = FICHIERS.get(a); if (!v) throw new Error('Fichier introuvable'); FICHIERS.delete(a); garderFichier(a, null); FICHIERS.set(b, v); garderFichier(b, v); },
    statSync(p) { const v = FICHIERS.get(path.resolve(p)); return { size: v ? v.length : 0, isDirectory: () => !v }; },
    readdirSync(p) {
      const d = path.resolve(p) + '/', vus = new Map();
      for (const k of FICHIERS.keys()) if (k.startsWith(d)) { const reste = k.slice(d.length), i = reste.indexOf('/'); const n = i < 0 ? reste : reste.slice(0, i); if (!vus.has(n)) vus.set(n, i >= 0); }
      return [...vus].map(([name, dossier]) => ({ name, isDirectory: () => dossier, isFile: () => !dossier }));
    },
  };
  // SHA-256 (comptes de l’essai) : version courte, synchrone.
  function sha256(txt) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const m = enc.encode(txt), l = m.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n);
    b.set(m); b[l] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) { const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0; hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }
    return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const crypto = { createHash: () => { let s = ''; const o = { update(x) { s += x; return o; }, digest() { return sha256(s); } }; return o; } };

  // ---------- SQLite (sql.js) avec la même forme que node:sqlite ----------
  let SQLDB = null, sale = false, attBase = 0;
  const val = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  class DatabaseSync {
    constructor() { this.db = SQLDB; }
    exec(sql) {
      const m = /^\s*VACUUM\s+INTO\s+'((?:[^']|'')*)'\s*$/i.exec(sql);
      if (m) { fs.writeFileSync(m[1].replace(/''/g, "'"), exporter()); return; }
      SQLDB.exec(sql); marquer();
    }
    prepare(sql) {
      const lecture = /^\s*(SELECT|PRAGMA)/i.test(sql);
      const avec = (p, f) => { const st = SQLDB.prepare(sql); try { st.bind(p.map(val)); return f(st); } finally { st.free(); } };
      return {
        run: (...p) => avec(p, (st) => { st.step(); if (!lecture) marquer(); const id = SQLDB.exec('SELECT last_insert_rowid()')[0]; return { changes: SQLDB.getRowsModified(), lastInsertRowid: id ? id.values[0][0] : 0 }; }),
        get: (...p) => avec(p, (st) => (st.step() ? st.getAsObject() : undefined)),
        all: (...p) => avec(p, (st) => { const out = []; while (st.step()) out.push(st.getAsObject()); return out; }),
      };
    }
  }
  // La base se recopie dans IndexedDB peu après chaque changement (et tout de suite quand l’appli passe en arrière-plan).
  function marquer() { sale = true; clearTimeout(attBase); attBase = setTimeout(sauver, 150); }
  function exporter() { return SQLDB.export(); }
  let enCours = Promise.resolve();
  function sauver() {
    clearTimeout(attBase);
    if (!sale || !SQLDB) return enCours;
    sale = false;
    const donnees = exporter();
    enCours = enCours.then(() => tx('base', 'readwrite', (s) => s.put(donnees, 'principale'))).catch((e) => { sale = true; console.warn('sauvegarde', e); });
    return enCours;
  }
  const toutSauver = () => Promise.all([sauver(), viderFichiers()]);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') toutSauver(); });
  addEventListener('pagehide', toutSauver);

  // ---------- Démarrage : sql.js, base gardée, fichiers, puis le moteur ----------
  let run = null;
  const pret = (async () => {
    const [SQL, schema, gardee, fichiers] = await Promise.all([
      G.initSqlJs({ locateFile: (f) => 'lib/' + f }),
      fetch('schema.json').then((r) => r.json()),
      idbLire('base', 'principale').catch(() => null),
      idbTout('fichiers').catch(() => new Map()),
    ]);
    G.__schemaIphone = schema;
    for (const [k, v] of fichiers) FICHIERS.set(k, v);
    SQLDB = gardee ? new SQL.Database(new Uint8Array(gardee)) : new SQL.Database();
    SQLDB.exec('PRAGMA foreign_keys = OFF');
    const exigences = { fs, path, crypto, 'node:sqlite': { DatabaseSync }, http: { createServer: () => ({ listen() { } }) }, child_process: { execFileSync() { throw new Error('Indisponible sur l’iPhone.'); } } };
    const require = (n) => { if (!(n in exigences)) throw new Error('Module absent : ' + n); return exigences[n]; };
    const process = { env: {}, argv: [] };
    run = coeur(require, process, '/app/dev', Buf);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    if (!gardee) { sale = true; await sauver(); }
  })();
  pret.catch((e) => console.error('Base de l’iPhone :', e));

  // Opérations propres à l’iPhone, en plus du moteur.
  const DATA = '/app/dev';
  const RESEAU_SEUL = { mode: 'seul', enLigne: false, poste: 'iPhone', nomPoste: 'iPhone', machine: 'iPhone', version: 'iPhone', postes: [], navigateur: null, adresses: [] };
  function appel(op) {
    switch (op.op) {
      case 'ping': return { busy: null, queue: 0 };
      case 'readAttachment': { const v = FICHIERS.get(path.resolve(DATA, String(op.path || ''))); if (!v) throw new Error('Fichier joint introuvable sur cet iPhone : ' + path.basename(op.path || '')); return { base64: b64Vers(v) }; }
      case 'backupData': return { base64: b64Vers(exporter()) };
      case 'reseauInfo': return RESEAU_SEUL;
      case 'reseauPostes': return { poste: 'iPhone', postes: [] };
      case 'secLog': return [];
      case 'ipInfo': return { carte: null, ipFixe: '' };
      case 'info': { const r = run(op); return Object.assign({}, r, { dbPath: 'iPhone (dans l’appli)', backupDir: 'Téléchargements' }); }
      case 'loadAll': { const r = run(op); r.dbPath = 'iPhone (dans l’appli)'; r.host = 'iphone'; return r; }
      case 'iphoneEtat': return { lignes: compter(), fichiers: FICHIERS.size, taille: exporter().length };
      case 'iphoneEffacer': { SQLDB.close(); return null; }
      default: return run(op);
    }
  }
  function compter() { let n = 0; for (const t of Object.keys(G.__schemaIphone.tables)) { try { n += SQLDB.exec(`SELECT count(*) FROM "${t}"`)[0].values[0][0]; } catch (e) { /* table absente */ } } return n; }

  // ---------- Synchronisation avec le PC (30/11) ----------
  // Quand l’iPhone est relié au PC, chaque modification faite ici est notée, puis envoyée au PC (voir synchro.js).
  // Les lignes créées ici prennent un numéro très grand : il ne peut pas croiser un numéro du PC.
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const SYNC_PAS = ['parametres', 'journal_modifs', 'corbeille'];
  const relie = () => { try { return !!JSON.parse(ls.get('iphone_sync') || 'null'); } catch (e) { return false; } };
  const attenteLire = () => { try { return JSON.parse(ls.get('iphone_sync_attente') || '[]'); } catch (e) { return []; } };
  const attenteEcrire = (q) => ls.set('iphone_sync_attente', JSON.stringify(q));
  function nouvelId() { const n = Math.max(1e9, Number(ls.get('iphone_id') || 0) + 1, Date.now() % 1e6 + 1e9); ls.set('iphone_id', String(n)); return n; }
  function avecIds(op) {
    if (op.op === 'insert' && op.row && typeof op.row.id !== 'number' && !SYNC_PAS.includes(op.table)) op.row = Object.assign({}, op.row, { id: nouvelId() });
    if (op.op === 'batch' && Array.isArray(op.ops)) op.ops.forEach(avecIds);
    return op;
  }
  function noter(op, res) {
    const q = attenteLire();
    const un = (o, r) => {
      if (!o || SYNC_PAS.includes(o.table)) return;
      if (o.op === 'insert') q.push({ op: 'insert', table: o.table, id: (r && r.id) || (o.row && o.row.id), row: o.row || {} });
      else if (o.op === 'update') q.push({ op: 'update', table: o.table, id: o.id, row: o.row || {} });
      else if (o.op === 'delete') q.push({ op: 'delete', table: o.table, id: o.id });
      else if (o.op === 'clear') q.push({ op: 'clear', table: o.table });
    };
    if (op.op === 'batch') (op.ops || []).forEach((o, i) => un(o, Array.isArray(res) ? res[i] : (res && res.results ? res.results[i] : null)));
    else un(op, res);
    attenteEcrire(q);
  }
  // Remplace les tables de l’iPhone par celles du PC (rien n’est noté : ce n’est pas une modification faite ici).
  function remplacer(tables) {
    const cols = (t) => SQLDB.exec(`PRAGMA table_info("${t}")`)[0]?.values.map((v) => v[1]) || [];
    SQLDB.exec('BEGIN');
    try {
      for (const t of Object.keys(tables)) {
        if (!G.__schemaIphone.tables[t] || t === 'journal_modifs' || t === 'corbeille') continue;
        const c = cols(t); if (!c.length) continue;
        SQLDB.exec(`DELETE FROM "${t}"`);
        for (const row of tables[t] || []) {
          const k = Object.keys(row).filter((x) => c.includes(x)); if (!k.length) continue;
          const st = SQLDB.prepare(`INSERT OR REPLACE INTO "${t}" (${k.map((x) => `"${x}"`).join(',')}) VALUES (${k.map(() => '?').join(',')})`);
          st.run(k.map((x) => { const v = row[x]; return v === undefined ? null : (typeof v === 'boolean' ? (v ? 1 : 0) : (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)); })); st.free();
        }
      }
      SQLDB.exec('COMMIT');
    } catch (e) { try { SQLDB.exec('ROLLBACK'); } catch (x) { /* */ } throw e; }
    sale = true; sauver();
  }
  function changerId(t, ancien, nouveau) { const st = SQLDB.prepare(`UPDATE "${t}" SET id=? WHERE id=?`); st.run([nouveau, ancien]); st.free(); sale = true; marquer(); }

  G.BaseIphone = {
    pret,
    relie, attenteLire, attenteEcrire,
    remplacer: async (tables) => { await pret; remplacer(tables); },
    changerId: async (t, a, n) => { await pret; changerId(t, a, n); },
    appel: async (op) => { await pret; return appel(op); },
    sauver: toutSauver,
    // Copie de la base de l’iPhone gardée dans l’appli avant la première liaison au PC (au cas où).
    garderCopie: async () => { await pret; const d = exporter(); await tx('base', 'readwrite', (s) => s.put(d, 'avant-liaison')); },
    // Tout effacer (bouton des réglages) : base et fichiers, puis rechargement.
    effacer: async () => { await pret; SQLDB.close(); SQLDB = null; FICHIERS.clear(); await tx('base', 'readwrite', (s) => s.clear()); await tx('fichiers', 'readwrite', (s) => s.clear()); location.reload(); },
  };

  // La page parle à « /api » comme au logiciel Windows : la réponse vient d’ici.
  const fetch0 = G.fetch.bind(G);
  G.fetch = function (u, o) {
    const s = typeof u === 'string' ? u : u && u.url;
    let ici = true; try { ici = new URL(s, location.href).origin === location.origin; } catch (e) { /* */ }
    if (ici && o && o.method === 'POST' && s && /(^|\/)api$/.test(s.split('?')[0])) { // l’adresse du PC (synchro) part, elle, sur le Wi-Fi
      return pret.then(() => {
        let out;
        try {
          const op = JSON.parse(o.body), suivi = relie() && ['insert', 'update', 'delete', 'clear', 'batch'].includes(op.op);
          if (suivi) avecIds(op);
          const res = appel(op);
          if (suivi) { noter(op, res); try { G.dispatchEvent(new Event('iphone-modif')); } catch (e) { /* */ } }
          out = { ok: true, result: res };
        } catch (e) { out = { ok: false, error: String((e && e.message) || e) }; }
        return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
      });
    }
    return fetch0(u, o);
  };

  // Moteur recopié de dev/server.js au moment de la construction (ne pas modifier ici).
  function coeur(require, process, __dirname, Buffer) {
    let G_TODAY_AUTO = !process.env.ASK_BACKUP;
// Serveur de développement : même protocole que l'hôte Windows (C#), avec node:sqlite.
// Usage : node server.js [port] [chemin_base]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const WEB = process.env.WEB || path.join(__dirname, '..', 'web');
const PORT = Number(process.argv[2] || 8765);
const DB_PATH = process.argv[3] || path.join(__dirname, 'dev.sqlite');
const schema = JSON.parse(fs.readFileSync(path.join(WEB, 'schema.json'), 'utf8'));
const db = new DatabaseSync(DB_PATH);
const DATA = path.dirname(path.resolve(DB_PATH));
const notes = [], opened = [];

// Droits par élément (comme Database.Proprietaires.cs) : auteur, dernier à modifier, protection ; corbeille 30 jours.
const CORB = 'corbeille_lignes';
const SANS_PROP = new Set(['parametres', 'listes', 'journal_modifs', CORB]);
for (const [t, c] of Object.entries(schema.tables)) if (!SANS_PROP.has(t)) { c.cree_par = c.cree_par || 'TEXT'; c.maj_par = c.maj_par || 'TEXT'; c.protege = c.protege || 'INTEGER'; c.protege_par = c.protege_par || 'TEXT'; }
schema.tables[CORB] = { table_nom: 'TEXT', ligne_id: 'INTEGER', donnees: 'TEXT', supprime_le: 'TEXT', par: 'TEXT', auteur: 'TEXT', libelle: 'TEXT' };
const aProp = t => !!schema.tables[t] && !SANS_PROP.has(t);
function ensureSchema() {
  for (const [t, cols] of Object.entries(schema.tables)) {
    const defs = Object.entries(cols).map(([c, ty]) => `"${c}" ${ty}`).join(', ');
    db.exec(`CREATE TABLE IF NOT EXISTS "${t}" (id INTEGER PRIMARY KEY AUTOINCREMENT, ${defs})`);
    const have = new Set(db.prepare(`PRAGMA table_info("${t}")`).all().map(r => r.name));
    for (const [c, ty] of Object.entries(cols)) if (!have.has(c)) db.exec(`ALTER TABLE "${t}" ADD COLUMN "${c}" ${ty}`);
  }
}
ensureSchema();
try { if (schema.tables.journal_modifs) db.exec('CREATE INDEX IF NOT EXISTS ix_journal_date ON journal_modifs (date)'); else db.exec('DROP TABLE IF EXISTS journal_modifs'); } catch (e) { }

function cols(t) {
  const c = schema.tables[t];
  if (!c) throw new Error('Table inconnue : ' + t);
  return c;
}
function clean(t, row) {
  const c = cols(t), out = {};
  for (const k of Object.keys(row || {})) if (k in c) out[k] = row[k] === undefined ? null : row[k];
  return out;
}
// ---------- Journal des modifications et changements pour les autres postes (comme Database.Journal.cs) ----------
const JT = 'journal_modifs';
const DEFAUT_IGNORER = 'zoom,onglet_ouvert_,onglets_connus,sauv_derniere,init_v,installe_le,invite_,journal_vu,dossier_sauvegarde,eis_choix,rap_obs_';
const PROTEGES = ['acces_', 'journal_', 'reseau_'];
const W = { user: '', poste: 'DEV', src: 'local', admin: () => true };
const CH = []; let REV = 0, OUBLI = 0, LOT = null;
const getParam = k => { try { const r = db.prepare('SELECT valeur FROM parametres WHERE cle=? ORDER BY id DESC LIMIT 1').get(k); return r ? r.valeur : null; } catch (e) { return null; } };
const readRow = (t, id) => db.prepare(`SELECT * FROM "${t}" WHERE id=?`).get(id) || null;
function note(t, k, id, row) {
  if (t === JT) return;
  CH.push({ rev: ++REV, src: W.src, k, t, id, row, u: W.user, p: W.poste });
  if (CH.length > 3000) { const n = CH.length - 3000; OUBLI = CH[n - 1].rev; CH.splice(0, n); }
}
const protege = c => c && PROTEGES.some(p => c.startsWith(p)) && !c.startsWith('journal_vu');
function garde(t, row, id) {
  if (t === JT) throw new Error('Le journal des modifications ne se modifie pas.');
  if (t !== 'parametres' || W.admin()) return;
  if (row && protege(row.cle)) throw new Error('Réglage réservé à l’administrateur.');
  if (id) { const o = readRow(t, id); if (o && protege(o.cle)) throw new Error('Réglage réservé à l’administrateur.'); }
}
const txt = v => v === null || v === undefined ? '' : String(v);
const court = s => s.length > 200 ? s.slice(0, 197) + '…' : s;
const COLS_LIB = ['nom', 'libelle', 'titre', 'objet', 'article', 'designation', 'sujet', 'quoi', 'numero', 'beneficiaire', 'fournisseur', 'prestataire', 'cle', 'valeur', 'vehicule', 'description', 'mois', 'date'];
const libelle = r => { if (!r) return ''; for (const c of COLS_LIB) if (txt(r[c]).trim()) return court(txt(r[c]).trim()); return ''; };
const pareil = (a, b) => txt(a) === txt(b) || (txt(a) !== '' && txt(b) !== '' && !isNaN(Number(a)) && !isNaN(Number(b)) && Math.abs(Number(a) - Number(b)) < 1e-9);
function trace(action, t, id, avant, apres, noteTxt) {
  try {
    if (t === JT || !schema.tables[JT]) return;
    if (getParam('journal_actif') === '0') return;
    if (String(getParam('journal_exclure') || '').split(/[,; ]+/).filter(Boolean).includes(t)) return;
    const ref = apres || avant;
    if (t === 'parametres') {
      const cle = txt((ref && ref.cle) || (avant && avant.cle));
      const ign = String(getParam('journal_ignorer_params') || DEFAUT_IGNORER).split(/[,;]/).map(x => x.trim()).filter(Boolean);
      if (ign.some(p => cle.startsWith(p))) return;
    }
    const det = {};
    if (action === 'Modification' && apres) {
      for (const [k, v] of Object.entries(apres)) { const o = avant ? avant[k] : null; if (!pareil(o, v)) det[k] = [court(txt(o)), court(txt(v))]; }
      if (!Object.keys(det).length) return;
    } else if (ref) for (const [k, v] of Object.entries(ref)) if (k !== 'id' && txt(v)) det[k] = court(txt(v));
    if (noteTxt) det.note = noteTxt;
    const e = { date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' '), user: W.user, poste: W.poste, action, table: t, id, libelle: libelle(action === 'Modification' ? Object.assign({}, avant, apres) : ref), details: JSON.stringify(det).slice(0, 6000) };
    if (LOT) LOT.push(e); else ecrireJournal([e]);
  } catch (e) { }
}
function resume(l) {
  const g = new Map(); for (const e of l) { const k = e.action + '|' + e.table; if (!g.has(k)) g.set(k, []); g.get(k).push(e); }
  const res = [];
  for (const items of g.values()) {
    if (items.length <= 15) { res.push(...items); continue; }
    const f = items[0];
    res.push(Object.assign({}, f, { id: 0, libelle: items.length + ' lignes', details: JSON.stringify({ lignes: items.length, exemples: [...new Set(items.map(x => x.libelle).filter(Boolean))].slice(0, 5).join(' ; ') }) }));
  }
  return res;
}
function ecrireJournal(l) {
  if (!schema.tables[JT]) return;
  const st = db.prepare(`INSERT INTO "${JT}" (date, utilisateur, poste, action, table_nom, ligne_id, libelle, details) VALUES (?,?,?,?,?,?,?,?)`);
  for (const e of l) st.run(e.date, e.user, e.poste, e.action, e.table, e.id, e.libelle, e.details);
}
function journalRead(op) {
  const w = [], p = [];
  const add = (sql, v) => { w.push(sql); p.push(v); };
  if (op.depuis > 0) add('id > ?', op.depuis);
  if (op.sauf) add("coalesce(utilisateur,'') <> ?", op.sauf);
  if (op.utilisateur) add('utilisateur = ?', op.utilisateur);
  if (op.poste) add('poste = ?', op.poste);
  if (op.table) add('table_nom = ?', op.table);
  if (op.action) add('action = ?', op.action);
  if (op.du) add('date >= ?', op.du);
  if (op.au) add('date <= ?', op.au + ' 99');
  const ww = w.length ? ' WHERE ' + w.join(' AND ') : '';
  let pp = p;
  if (op.q) { const q = '%' + op.q + '%'; const s2 = (ww ? ww + ' AND ' : ' WHERE ') + '(libelle LIKE ? OR details LIKE ? OR utilisateur LIKE ?)'; pp = p.concat([q, q, q]); return jr(s2, pp, op); }
  return jr(ww, pp, op);
}
function jr(ww, pp, op) {
  const limit = Math.max(1, Math.min(20000, Number(op.limit) || 500));
  const total = db.prepare(`SELECT count(*) n FROM "${JT}"${ww}`).get(...pp).n;
  const max = db.prepare(`SELECT coalesce(max(id),0) m FROM "${JT}"`).get().m;
  const rows = db.prepare(`SELECT * FROM "${JT}"${ww} ORDER BY id DESC LIMIT ${limit}`).all(...pp);
  return { rows, max, total };
}
function journalPurge(jours) {
  if (!jours || jours <= 0) { const v = parseInt(getParam('journal_jours'), 10); jours = isNaN(v) ? 365 : v; if (jours <= 0) return 0; }
  const lim = new Date(Date.now() - jours * 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
  return Number(db.prepare(`DELETE FROM "${JT}" WHERE date < ?`).run(lim).changes);
}

let RESTAURE = false;
function insert(t, row) {
  if (t === CORB) throw new Error('La corbeille ne se modifie pas directement.');
  const r = clean(t, row);
  if (row && typeof row.id === 'number') r.id = row.id;
  if (aProp(t)) { const remise = RESTAURE || typeof r.id === 'number'; const g = remise ? r.cree_par : null; r.cree_par = g || W.user || null; r.maj_par = W.user || null; const gv = remise ? r.protege_par : null; delete r.protege_par; if (Number(r.protege) === 1) r.protege_par = gv || W.user || null; }
  const keys = Object.keys(r);
  const sql = keys.length
    ? `INSERT INTO "${t}" (${keys.map(k => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`
    : `INSERT INTO "${t}" DEFAULT VALUES`;
  garde(t, row);
  const info = db.prepare(sql).run(...keys.map(k => r[k]));
  const nid = Number(info.lastInsertRowid);
  const full = readRow(t, nid);
  note(t, 'ins', nid, full); trace('Ajout', t, nid, null, full);
  return nid;
}
function update(t, id, row) {
  if (t === CORB) throw new Error('La corbeille ne se modifie pas directement.');
  const r = clean(t, row);
  if (aProp(t)) {
    delete r.cree_par; delete r.maj_par;
    if ('protege' in r && !W.admin()) { const o = readRow(t, id); if (o && o.cree_par && String(o.cree_par).toLowerCase() !== String(W.user).toLowerCase()) delete r.protege; } delete r.protege_par; if ('protege' in r) r.protege_par = Number(r.protege) === 1 ? (W.user || null) : null;
    if (Object.keys(r).length && W.user) r.maj_par = W.user;
  }
  const keys = Object.keys(r);
  if (!keys.length) return;
  garde(t, row, id);
  const avant = readRow(t, id);
  db.prepare(`UPDATE "${t}" SET ${keys.map(k => `"${k}"=?`).join(',')} WHERE id=?`).run(...keys.map(k => r[k]), id);
  note(t, 'upd', id, r); trace('Modification', t, id, avant, r);
}
function libCorb(o) { for (const k of ['nom', 'objet', 'titre', 'intitule', 'libelle', 'designation', 'tache', 'fournisseur', 'article', 'numero', 'immatriculation', 'ligne']) if (typeof o[k] === 'string' && o[k].trim()) return o[k].trim().slice(0, 120); for (const v of Object.values(o)) if (typeof v === 'string' && v.trim().length > 1 && !v.trim().startsWith('{')) return v.trim().slice(0, 120); return ''; }
const maintenant = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
function corbeilleOp(op) {
  if (!W.admin()) throw new Error('Réservé à l’administrateur.');
  const lim = new Date(Date.now() - 30 * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  if (op.op === 'corbeille') { db.prepare(`DELETE FROM "${CORB}" WHERE supprime_le < ?`).run(lim); return db.prepare(`SELECT id n, table_nom "table", ligne_id id, supprime_le date, par, auteur, libelle FROM "${CORB}" ORDER BY supprime_le DESC LIMIT 1000`).all().map(r => ({ n: r.n, table: r.table, id: r.id || 0, date: r.date || '', par: r.par || '', auteur: r.auteur || '', libelle: r.libelle || '' })); }
  if (op.op === 'corbeilleVider') { const n = db.prepare(`SELECT count(*) n FROM "${CORB}"`).get().n; db.prepare(`DELETE FROM "${CORB}"`).run(); return { removed: n }; }
  const e = db.prepare(`SELECT table_nom, donnees FROM "${CORB}" WHERE id=?`).get(op.n);
  if (!e) throw new Error('Élément introuvable dans la corbeille.');
  const row = JSON.parse(e.donnees);
  if (row.id && readRow(e.table_nom, row.id)) delete row.id;
  let nid; RESTAURE = true; try { nid = insert(e.table_nom, row); } finally { RESTAURE = false; }
  db.prepare(`DELETE FROM "${CORB}" WHERE id=?`).run(op.n);
  return { table: e.table_nom, id: nid };
}
const DEVERR = new Map();
const verrouPar = (t, id) => { const o = aProp(t) ? readRow(t, id) : null; return o ? (o.protege_par || o.cree_par || '') : ''; };
function controleVerrou(t, id) {
  if (!AUTH.users || !aProp(t)) return;
  const o = readRow(t, id); if (!o || Number(o.protege) !== 1) return;
  const k = t + ':' + id; if ((DEVERR.get(k) || 0) > Date.now()) { DEVERR.delete(k); return; }
  const q = verrouPar(t, id); throw new Error('Ligne verrouillée' + (q ? ' par ' + q : '') + ' : mot de passe demandé avant de la supprimer.');
}
function del(t, id) { cols(t); if (t === CORB) throw new Error('La corbeille ne se modifie pas directement.'); garde(t, null, id); controleVerrou(t, id); const avant = readRow(t, id); if (avant && aProp(t)) db.prepare(`INSERT INTO "${CORB}" (table_nom, ligne_id, donnees, supprime_le, par, auteur, libelle) VALUES (?,?,?,?,?,?,?)`).run(t, id, JSON.stringify(avant), maintenant(), W.user || null, avant.cree_par || null, libCorb(avant)); db.prepare(`DELETE FROM "${t}" WHERE id=?`).run(id); note(t, 'del', id, null); if (avant) trace('Suppression', t, id, avant, null); }
function clear(t) { cols(t); garde(t, null); const n = db.prepare(`SELECT count(*) n FROM "${t}"`).get().n; db.prepare(`DELETE FROM "${t}"`).run(); note(t, 'clr', 0, null); if (n) trace('Vidage', t, 0, null, null, n + ' ligne(s) retirée(s) avant remplacement'); }

// Comptes (simulation pour les essais : pas de chiffrement réel ici)
const AUTH = { users: null, locked: false, user: null, role: null, adminUntil: 0, code: null };
const crypto = require('crypto');
const ph = pw => crypto.createHash('sha256').update('dev:' + pw).digest('hex');
function authOp(op) {
  const A = AUTH, find = n => (A.users || []).find(u => u.name.toLowerCase() === String(n || '').trim().toLowerCase());
  const pub = () => (A.users || []).map(u => ({ name: u.name, role: u.role, actif: u.actif, created: u.created, lastLogin: u.lastLogin }));
  const needAdmin = () => { if (!A.users) throw new Error('Aucun compte n’est encore créé.'); if (Date.now() > A.adminUntil) throw new Error('Mot de passe administrateur demandé.'); A.adminUntil = Date.now() + 600000; };
  const chk = pw => { if (!pw || (pw.length < 6 && !/^\d{4,}$/.test(pw))) throw new Error('Mot de passe trop court : 6 caractères au moins.'); };
  switch (op.op) {
    case 'authState':
      // Poste relié simulé (RESEAU=relie) : l'écran de connexion s'ouvre toujours
      if (process.env.RESEAU === 'relie') return A.user && !A.locked ? { secured: true, locked: false, user: A.user, role: A.role, reseau: true } : { secured: true, locked: true, reseau: true, poste: 'PC-AD', sansMdp: process.env.RESEAU_MDP !== '1', ouvert: true, sansComptes: !A.users };
      return { secured: !!A.users, locked: A.locked, user: A.user, role: A.role };
    case 'loginUtilisateur': {
      if (process.env.RESEAU !== 'relie') throw new Error('Op inconnue : loginUtilisateur');
      if (process.env.RESEAU_MDP === '1') throw new Error('L’administrateur demande le mot de passe : connecte-toi avec ton mot de passe.');
      const u = find(op.name);
      if (A.users && (!u || !u.actif)) throw new Error('Nom d’utilisateur inconnu : l’administrateur crée les comptes dans la page Sécurité du PC admin.');
      if (u && u.role === 'admin') throw new Error('Ce compte est administrateur : connecte-toi avec son mot de passe.');
      A.locked = false; A.user = u ? u.name : String(op.name || '').trim(); A.role = 'utilisateur'; A.adminUntil = 0;
      return { ok: true, user: A.user, role: A.role };
    }
    case 'login': { if (!A.users) return { ok: true }; const u = find(op.name); if (!u || !u.actif || u.h !== ph(op.password)) return { ok: false }; u.lastLogin = new Date().toISOString().slice(0, 16).replace('T', ' '); A.locked = false; A.user = u.name; A.role = u.role; return { ok: true, user: u.name, role: u.role }; }
    case 'recover': { if (!A.users || String(op.code || '').replace(/\W/g, '').toUpperCase() !== A.code.replace(/\W/g, '')) return { ok: false }; chk(op.password); const u = A.users.find(x => x.role === 'admin'); u.h = ph(op.password); A.locked = false; A.user = u.name; A.role = 'admin'; return { ok: true, user: u.name, role: 'admin' }; }
    case 'lock': if (A.users) { A.locked = true; A.adminUntil = 0; } return { locked: A.locked };
  }
  if (A.locked) throw new Error('Logiciel verrouillé : connecte-toi.');
  switch (op.op) {
    case 'secure': { if (A.users) throw new Error('La protection est déjà en place.'); chk(op.password); A.users = [{ name: op.name.trim(), role: 'admin', actif: true, h: ph(op.password), created: '2026-10-27 17:00' }]; A.code = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ-2345-6789'; A.user = op.name.trim(); A.role = 'admin'; A.adminUntil = Date.now() + 600000; return { code: A.code, backups: 2, user: A.user }; }
    case 'unsecure': needAdmin(); A.users = null; A.user = null; A.role = null; return { ok: true };
    case 'deverrouiller': {
      const v = verrouPar(op.table, op.id);
      if (!A.users) { DEVERR.set(op.table + ':' + op.id, Date.now() + 60000); return { ok: true, verrou: v }; }
      const u = find(op.name);
      const bon = u && u.h === ph(op.password) && (u.role === 'admin' || u.name.toLowerCase() === String(v).trim().toLowerCase());
      if (!bon) return { ok: false, verrou: v };
      DEVERR.set(op.table + ':' + op.id, Date.now() + 60000); return { ok: true, verrou: v };
    }
    case 'adminCheck': { if (!A.users) return { ok: true }; const u = find(op.name); if (!u || u.role !== 'admin' || u.h !== ph(op.password)) return { ok: false }; A.adminUntil = Date.now() + 600000; return { ok: true }; }
    case 'users': needAdmin(); return pub();
    case 'userSave': { needAdmin(); let u = find(op.oldName || op.name); const o = find(op.name); if (o && o !== u) throw new Error('Ce nom d’utilisateur existe déjà.'); if (!u) { chk(op.password); A.users.push({ name: op.name.trim(), role: op.role === 'admin' ? 'admin' : 'utilisateur', actif: op.actif !== false, h: ph(op.password), created: '2026-10-27 17:00' }); } else { if (!A.users.some(x => x !== u && x.role === 'admin' && x.actif) && (op.role !== 'admin' || op.actif === false)) throw new Error('Il faut garder au moins un administrateur actif.'); u.name = op.name.trim(); u.role = op.role === 'admin' ? 'admin' : 'utilisateur'; u.actif = op.actif !== false; if (op.password) { chk(op.password); u.h = ph(op.password); } } return pub(); }
    case 'userDelete': { needAdmin(); const u = find(op.name); if (u.role === 'admin' && !A.users.some(x => x !== u && x.role === 'admin' && x.actif)) throw new Error('Il faut garder au moins un administrateur actif.'); A.users = A.users.filter(x => x !== u); return pub(); }
    case 'newRecovery': needAdmin(); A.code = 'ZZZZ-YYYY-XXXX-WWWW-VVVV-UUUU-TTTT-SSSS'; return { code: A.code };
    case 'changeMyPassword': { const u = find(A.user); if (!u || u.h !== ph(op.old)) throw new Error('L’ancien mot de passe n’est pas bon.'); chk(op.password); u.h = ph(op.password); return { ok: true }; }
  }
  return undefined;
}

// Mode réseau simulé pour les essais : RESEAU=principal node server.js …
const RESEAU = { mode: process.env.RESEAU || 'seul', port: 47800, serveur: process.env.RESEAU === 'relie' ? '192.168.1.10' : '', nomPoste: '', code: '', auto: true, idPrincipal: '' };
function run(op) {
  const a = authOp(op);
  if (a !== undefined) return a;
  if (op._src) { W.src = op._src; W.poste = op._poste || ('DEV-' + String(op._src).slice(1, 5)); }
  W.user = AUTH.user || 'dev';
  W.admin = () => !AUTH.users || AUTH.role === 'admin' || Date.now() < AUTH.adminUntil;
  switch (op.op) {
    case 'loadAll': {
      const tables = {};
      for (const t of Object.keys(schema.tables)) if (t !== JT && t !== CORB) tables[t] = db.prepare(`SELECT * FROM "${t}" ORDER BY id`).all();
      return { rev: REV, tables, dbPath: DB_PATH, host: 'dev' };
    }
    case 'sync': {
      const since = typeof op.since === 'number' ? op.since : -1;
      if (since < 0 || since > REV || since < OUBLI) return { rev: REV, reset: true, changes: [] };
      return { rev: REV, reset: false, changes: CH.filter(c => c.rev > since && c.src !== W.src).map(c => ({ rev: c.rev, k: c.k, t: c.t, id: c.id, row: c.row, u: c.u, p: c.p })) };
    }
    case 'journal': return journalRead(op);
    case 'journalPurge': if (!W.admin()) throw new Error('Réservé à l’administrateur.'); return { removed: journalPurge(op.jours) };
    case 'amIAdmin': return { admin: W.admin() };
    case 'pareFeu': return { ok: true };
    case 'reseauNePlusProposer': RESEAU.proposer = false; return { saved: true };
    case 'reseauFusionGarder': RESEAU.fusion = op.data || null; return { saved: !!op.data };
    case 'reseauFusionLire': return { data: RESEAU.fusion || (process.env.RESEAU_FUSION ? JSON.stringify({ format: 'suiviad-fusion', lignes: 1, tables: { contacts: [{ id: 999, nom: 'Contact du poste relié', fonction: 'Essai fusion' }] } }) : null), date: '03/11/2026 07:50' };
    case 'reseauFusionFin': RESEAU.fusion = null; delete process.env.RESEAU_FUSION; return { done: true };
    case 'reseauInfo': return { reseauSeul: !!process.env.RESEAU_SEUL, fusionEnAttente: !!(RESEAU.fusion || process.env.RESEAU_FUSION), mode: RESEAU.mode, port: RESEAU.port, serveur: RESEAU.serveur, poste: RESEAU.nomPoste || 'PC-DEV', nomPoste: RESEAU.nomPoste, machine: 'PC-DEV', codeDefini: !!RESEAU.code, ipFixe: RESEAU.ipFixe || '', auto: RESEAU.auto, idPrincipal: RESEAU.idPrincipal, version: '1 du 03/11/2026 à 07:30', adresses: ['192.168.1.10'], navigateur: { actif: true, voulu: true, nom: 'suivi-ad', nomDefaut: 'suivi-ad', port: 3220, portDefaut: 3220, produit: 'Suivi AD', adresse: 'https://pc-dev:3220', adresses: ['https://pc-dev:3220', 'https://192.168.1.10:3220', 'https://suivi-ad.local:3220 (selon le réseau)'], ips: ['192.168.1.10'], pc: 'pc-dev', empreinte: '3FA2 9C11 5B7E 0012 AB34 CD56 EF78 9012', empreinteRacine: '7C1D 22AE 90B4 5F3C 0A9E 61D2 8B7F 44C0', erreur: '' }, enLigne: RESEAU.mode !== 'seul', erreur: null, postes: RESEAU.mode === 'principal' ? [{ user: 'Secrétariat', poste: 'PC-SECRETARIAT', adresse: '192.168.1.21', vu: '03/11/2026 09:00:00', actif: true }] : [] };
    case 'reseauPostes': return { poste: RESEAU.mode === 'relie' ? 'PC-AD' : 'PC-DEV', postes: [{ user: RESEAU.mode === 'relie' ? 'Ton nom' : (AUTH.user || ''), role: 'admin', poste: RESEAU.mode === 'relie' ? 'PC-AD' : 'PC-DEV', adresse: 'PC admin', depuis: '', vu: '05/11/2026 09:00:00', actif: true, principal: true, moi: RESEAU.mode !== 'relie' }].concat(RESEAU.mode === 'seul' ? [] : [{ user: RESEAU.mode === 'relie' ? (AUTH.user || 'Secrétariat') : 'Secrétariat', role: 'utilisateur', poste: 'PC-SECRETARIAT', adresse: '192.168.1.21', depuis: '05/11/2026 08:12', vu: '05/11/2026 09:00:00', actif: true, principal: false, moi: RESEAU.mode === 'relie' }, { user: 'Comptabilité', role: 'utilisateur', poste: 'PC-COMPTA', adresse: '192.168.1.34', depuis: '05/11/2026 07:55', vu: '05/11/2026 08:40:00', actif: false, principal: false, moi: false }]) };
    case 'secLog': return [{ date: '2026-11-10 13:58:02', quoi: 'Connexion', qui: 'l’utilisateur', poste: 'PC-DEV' }, { date: '2026-11-10 13:57:40', quoi: 'Échec de connexion', qui: 'kaya', poste: 'PC-DEV' }];
    case 'baseControle': return { erreur: null };
    case 'ipInfo': return { carte: { nom: 'Ethernet', ip: '192.168.1.10', masque: '255.255.255.0', passerelle: '192.168.1.1', dns: ['192.168.1.1'], dhcp: !RESEAU.ipFixe }, ipFixe: RESEAU.ipFixe || '' };
    case 'ipFixer': if (!W.admin()) throw new Error('Mot de passe administrateur demandé.'); RESEAU.ipFixe = op.ip || ''; return { ok: true, ip: op.ip || '', carte: 'Ethernet' };
    case 'reseauChercher': return process.env.RESEAU_TROUVE ? [{ app: 'SuiviAD', id: 'a1b2c3', poste: 'PC-AD', port: 47800, version: 202611030730, versionTexte: '1 du 03/11/2026 à 07:30', code: false, adresse: '192.168.1.10' }] : [];
    case 'reseauTest': if (!op.serveur) throw new Error('Poste principal injoignable ( :47800).'); return { ok: true, poste: 'PC-AD', ms: 4 };
    case 'reseauSave': {
      if ((op.mode === 'principal' || RESEAU.mode === 'principal') && !W.admin()) throw new Error('Mot de passe administrateur demandé.');
      if (!['seul', 'principal', 'relie'].includes(op.mode)) throw new Error('Mode inconnu.');
      if (op.code && op.code.trim().length < 8) throw new Error('Code réseau trop court : 8 caractères au moins.');
      const nv = { mode: op.mode, port: op.port || 47800, serveur: (op.serveur || '').trim(), nomPoste: (op.nomPoste || '').trim(), code: op.sansCode ? '' : (op.code ? 'x' : RESEAU.code), auto: op.auto !== false, idPrincipal: op.idPrincipal || RESEAU.idPrincipal };
      if (nv.mode === 'relie' && !nv.serveur && !nv.auto) throw new Error('Tape l’adresse du poste principal (par exemple 192.168.1.10), ou choisis « Adresse automatique ».');
      const restart = nv.mode !== RESEAU.mode || nv.port !== RESEAU.port || nv.serveur !== RESEAU.serveur || nv.code !== RESEAU.code || nv.auto !== RESEAU.auto;
      Object.assign(RESEAU, nv);
      return { saved: true, restart };
    }
    case 'restartApp': opened.push('restart'); return { restarting: true };
    case 'corbeille': case 'corbeilleRestaurer': case 'corbeilleVider': return corbeilleOp(op);
    case 'insert': return { id: insert(op.table, op.row) };
    case 'update': update(op.table, op.id, op.row); return {};
    case 'delete': del(op.table, op.id); return {};
    case 'clear': clear(op.table); return {};
    case 'batch': {
      db.exec('BEGIN');
      LOT = [];
      const rev0 = REV;
      try {
        const res = op.ops.map(run);
        ecrireJournal(resume(LOT)); LOT = null;
        db.exec('COMMIT');
        if (REV - rev0 > 400) { for (let i = CH.length - 1; i >= 0; i--) if (CH[i].rev > rev0) CH.splice(i, 1); note('*', 'reset', 0, null); }
        return { results: res };
      } catch (e) { LOT = null; db.exec('ROLLBACK'); for (let i = CH.length - 1; i >= 0; i--) if (CH[i].rev > rev0) CH.splice(i, 1); throw e; }
    }
    case 'backup': {
      const dir = path.join(path.dirname(DB_PATH), 'Sauvegardes');
      fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, 'tdb-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.sqlite');
      db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
      return { path: f };
    }
    case 'backupDaily': { G_TODAY_AUTO = true; return { ok: true, todayAuto: true }; }
    case 'info': return { dbPath: DB_PATH, backupDir: path.join(path.dirname(DB_PATH), 'Sauvegardes'), lastBackup: null, todayAuto: !!G_TODAY_AUTO, askFirst: true };
    case 'saveFile': {
      const dir = path.join(__dirname, 'exports');
      fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, op.name);
      fs.writeFileSync(f, Buffer.from(op.base64, 'base64'));
      return { path: f };
    }
    case 'openDataFolder': return {};
    case 'backupCopy': {
      const dir = op.dir || path.join(path.dirname(DB_PATH), 'copie-datee');
      fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, 'Suivi AD - sauvegarde du ' + new Date().toISOString().slice(0, 16).replace('T', ' à ').replace(':', 'h') + '.sqlite');
      try { fs.unlinkSync(f); } catch (e) { }
      db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
      return { path: f, dir };
    }
    case 'backupMail': {
      const dir = path.join(__dirname, 'exports', 'Mails'); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, 'mail-' + Date.now() + '.eml');
      fs.writeFileSync(f, 'X-Unsent: 1\r\nTo: ' + (op.to || '') + '\r\nSubject: ' + (op.subject || '') + '\r\n\r\n' + (op.body || ''));
      opened.push(f); return { path: f, attachment: f.replace(/eml$/, 'sqlite'), size: 1 };
    }
    case 'showFile': opened.push('show:' + op.path); return {};
    case 'notify': notes.push({ title: op.title, text: op.text }); return { shown: true };
    case 'chooseCopyDir': return { path: path.join(path.dirname(DB_PATH), 'copie-test') };
    case 'copyNow': {
      const dirp = db.prepare("SELECT valeur FROM parametres WHERE cle='dossier_copie' ORDER BY id DESC LIMIT 1").get();
      if (!dirp || !dirp.valeur) return { copied: false, reason: 'Aucun dossier de copie choisi.' };
      const target = path.join(dirp.valeur, 'Tableau de bord AD - sauvegardes');
      fs.mkdirSync(target, { recursive: true });
      const f = path.join(target, 'tdb-' + Date.now() + '-copie.sqlite');
      db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
      return { copied: true, path: f };
    }
    case 'saveAttachment': {
      const sous = op.folder ? String(op.folder).split(/[\\/]/).map(x => x.replace(/[<>:"|?*.]/g, '_').trim()).filter(Boolean) : [String(op.table), String(op.rowId)];
      const rel = path.join('PiecesJointes', ...sous, path.basename(op.name));
      const full = path.join(DATA, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      const buf = Buffer.from(op.base64, 'base64'); fs.writeFileSync(full, buf);
      return { path: rel, size: buf.length };
    }
    case 'pjImporter': {
      const racine = path.resolve(DATA, 'PiecesJointes') + path.sep;
      const full = path.resolve(racine, ...String(op.path || '').split(/[\\/]/));
      if (!full.startsWith(racine)) throw new Error('Chemin refusé : ' + op.path);
      if (fs.existsSync(full)) return { copie: false };
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, Buffer.from(op.base64 || '', 'base64'));
      return { copie: true };
    }
    case 'openAttachment': opened.push(op.path); return {};
    case 'attachStats': { let n = 0, t = 0; const walk = d => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== '_Corbeille') walk(f); } else { n++; t += fs.statSync(f).size; } } }; walk(path.join(DATA, 'PiecesJointes')); return { files: n, logical: t, disk: t, started: !!op.compress }; }
    case 'attachCompressMode': return { on: !!op.on };
    case 'openAttachFolder': opened.push('dossier:' + (op.folder || '')); return { path: path.join(DATA, 'PiecesJointes', String(op.folder || '')) };
    case 'showAttachment': opened.push('montrer:' + op.path); return {};
    case 'deleteAttachment': {
      const full = path.join(DATA, op.path), trash = path.join('PiecesJointes', '_Corbeille', Date.now() + '-' + path.basename(op.path));
      if (fs.existsSync(full)) { fs.mkdirSync(path.join(DATA, 'PiecesJointes', '_Corbeille'), { recursive: true }); fs.renameSync(full, path.join(DATA, trash)); }
      return { trash };
    }
    case 'restoreAttachment': {
      const from = path.join(DATA, op.trash), to = path.join(DATA, op.path);
      if (fs.existsSync(from)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); }
      return {};
    }
    // Études DC intégrée : fichiers produits, écrits dans dev/exports/Etudes DC/<site> (sous Windows : Documents\\Etudes DC).
    case 'etudesDcSortie': {
      const propre = x => String(x || 'Etude').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_').trim().slice(0, 80) || 'Etude';
      const dir = path.join(__dirname, 'exports', 'Etudes DC', propre(op.sous)); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, propre(op.nom)); fs.writeFileSync(f, Buffer.from(op.base64 || '', 'base64'));
      return { path: f };
    }
    case 'etudesDcPdf': {
      const { execFileSync } = require('child_process');
      try { execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', path.dirname(op.path), op.path], { timeout: 180000, stdio: 'ignore' }); } catch (e) { throw new Error('PDF non créé (essai sans Office) : ' + e.message); }
      return { path: op.path.replace(/\.(pptx|docx)$/i, '.pdf') };
    }
    case 'etudesDcOuvrir': opened.push('ouvrir:' + op.path); return {};
    case 'etudesDcMontrer': opened.push('montrer:' + op.path); return {};
    case 'devState': return { notes, opened };
    default: throw new Error('Opération inconnue : ' + op.op);
  }
}

return run;
  }
})(window);
