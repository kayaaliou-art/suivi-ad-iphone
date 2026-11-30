// Suivi AD sur iPhone : synchronisation avec le PC du bureau, sur le même Wi-Fi (30/11, demande de l’utilisateur).
// Liaison : l’iPhone scanne le QR code affiché sur le PC (Paramètres › Réseau et accès › Appli iPhone).
// Le QR code donne les adresses du PC et un code de liaison : plus de nom ni de mot de passe à taper.
// Ensuite, tout est automatique dès que l’iPhone est sur le même Wi-Fi :
// 1. les modifications faites sur l’iPhone (notées par base-locale.js) partent vers le PC ;
// 2. puis l’iPhone reprend la base du PC dès qu’elle a changé. Le PC reste la référence.
// Rien ne passe par internet : l’iPhone parle directement au PC (https://adresse-du-pc:3220).
(function (G) {
  const B = G.BaseIphone; if (!B) return;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const cfgLire = () => { try { return JSON.parse(ls.get('iphone_sync') || 'null'); } catch (e) { return null; } };
  const cfgEcrire = (c) => ls.set('iphone_sync', c ? JSON.stringify(c) : null);
  const etatLire = () => { try { return JSON.parse(ls.get('iphone_sync_etat') || '{}'); } catch (e) { return {}; } };
  const etatEcrire = (o) => { ls.set('iphone_sync_etat', JSON.stringify(Object.assign(etatLire(), o))); try { G.dispatchEvent(new Event('iphone-sync')); } catch (e) { /* */ } };
  const PAUSE = 20000;
  const SAUF = ['parametres', 'journal_modifs', 'corbeille', 'corbeille_lignes'];
  const LETTRES = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;
  const INJOIGNABLE = 'PC injoignable. Vérifie : iPhone sur le même Wi-Fi que le PC, Suivi AD ouvert sur le PC, certificat du PC installé et activé sur cet iPhone.';

  // « 172.20.10.3 », « nom-du-pc », « https://nom-du-pc:3220/ » → https://…:3220
  function adresse(txt, port) {
    let a = String(txt || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
    if (!a) return '';
    if (!/^https?:\/\//i.test(a)) a = 'https://' + a;
    if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(a + '/')) a = a.replace(/^http:\/\//i, 'https://'); // http seulement pour les essais sur ce PC
    try { const u = new URL(a); if (!u.port) u.port = String(port || 3220); return u.origin; } catch (e) { return ''; }
  }
  // Toutes les adresses à essayer, la dernière qui a marché en premier.
  function origines(c) {
    const l = [];
    const plus = (a) => { const o = adresse(a, c.port); if (o && !l.includes(o)) l.push(o); };
    if (c.adresse) plus(c.adresse);
    (c.adresses || []).forEach(plus);
    return l;
  }
  // Texte du QR code (lien « …#pc=IP1,IP2&p=3220&c=CODE ») ou saisie à la main (adresse + code).
  function lireLiaison(texte, codeTape) {
    const t = String(texte || '').trim();
    let pc = '', p = '', c = String(codeTape || '');
    const i = t.search(/[#?&]pc=/);
    if (i >= 0) {
      const q = new URLSearchParams(t.slice(i + 1).replace(/#/g, '&'));
      pc = q.get('pc') || ''; p = q.get('p') || ''; c = q.get('c') || c;
    } else pc = t;
    const adresses = pc.split(/[,;\s]+/).map((a) => a.trim()).filter(Boolean);
    const code = c.toUpperCase().replace(LETTRES, '');
    if (!adresses.length || code.length < 8) return null;
    return { adresses, port: Number(p) || 3220, code };
  }

  class ErreurPC extends Error { constructor(m, o) { super(m); this.session = !!(o && o.session); this.injoignable = !!(o && o.injoignable); } }
  async function api(c, op, delai) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), delai || (op.op === 'loadAll' ? 60000 : 10000));
    let r;
    try {
      r = await fetch(c.adresse + '/api', { method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'X-DC': '1', 'X-Suivi-Jeton': ls.get('iphone_sync_jeton') || '' }, body: JSON.stringify(op) });
    } catch (e) { throw new ErreurPC(INJOIGNABLE, { injoignable: true }); } finally { clearTimeout(t); }
    const j = r.headers.get('X-Suivi-Jeton'); if (j) ls.set('iphone_sync_jeton', j);
    let o; try { o = await r.json(); } catch (e) { throw new ErreurPC('Réponse illisible du PC (Suivi AD est-il à jour sur le PC ?).'); }
    if (!o.ok) { const m = String(o.error || 'Refusé par le PC'); throw new ErreurPC(m, { session: /^Session fermée/i.test(m) }); }
    return o.result;
  }
  // Ouvre une session sur le PC avec le code de liaison, en essayant chaque adresse connue.
  async function connexion(c) {
    let derniere = null;
    for (const o of origines(c)) {
      c.adresse = o; ls.set('iphone_sync_jeton', null);
      try {
        const r = c.code ? await api(c, { op: 'appairer', code: c.code }, 6000) : await api(c, { op: 'login', name: c.nom, password: c.mdp || '' }, 8000);
        if (r && r.ok === false) throw new ErreurPC('Nom ou mot de passe refusé par le PC.');
        if (!ls.get('iphone_sync_jeton')) throw new ErreurPC('Le PC n’a pas ouvert de session : mets à jour Suivi AD sur le PC (version du 30/11 ou plus récente).');
        if (r && r.pc) c.pc = r.pc;
        if (cfgLire()) cfgEcrire(c);
        return r;
      } catch (e) {
        if (e.session) throw new ErreurPC('Mets à jour Suivi AD sur le PC (version du 30/11 ou plus récente) pour relier l’iPhone par QR code.');
        derniere = e; if (!e.injoignable) throw e;
      }
    }
    throw derniere || new ErreurPC(INJOIGNABLE, { injoignable: true });
  }
  async function appelPC(c, op) {
    try { return await api(c, op); }
    catch (e) { if (!e.session && !e.injoignable) throw e; await connexion(c); return api(c, op); }
  }

  // Remplace un numéro provisoire de l’iPhone par celui donné par le PC, partout dans ce qui reste à envoyer.
  // Seulement pour les grands numéros de l’iPhone (≥ 1 milliard) : un petit nombre peut être une quantité.
  function remapper(q, ancien, nouveau) {
    if (!(ancien >= 1e9)) return;
    for (const it of q) {
      if (it.id === ancien) it.id = nouveau;
      if (it.row) for (const k of Object.keys(it.row)) if (it.row[k] === ancien || it.row[k] === String(ancien)) it.row[k] = typeof it.row[k] === 'string' ? String(nouveau) : nouveau;
    }
  }

  let enCours = false, afficherApres = false;
  const enSaisie = () => { const a = document.activeElement; return !!(document.querySelector('.modal-ov') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))); };
  async function rafraichir() {
    if (enSaisie()) { afficherApres = true; return; }
    afficherApres = false;
    try { if (G.S && G.S.load) { await G.S.load(); G.App && G.App.render && G.App.render(); } } catch (e) { console.warn('rafraîchir', e); }
  }

  async function tour(manuel) {
    const c = cfgLire(); if (!c || enCours || !origines(c).length) return null;
    if (afficherApres && !enSaisie()) rafraichir();
    if (navigator.onLine === false && !manuel) return null;
    enCours = true;
    let envoyes = 0, refus = 0;
    try {
      if (!ls.get('iphone_sync_jeton')) await connexion(c);
      // 1. Envoi de ce qui a été fait sur l’iPhone, dans l’ordre
      let q = B.attenteLire();
      while (q.length) {
        const it = q[0], op = { op: it.op, table: it.table };
        if (it.id !== undefined) op.id = it.id;
        if (it.row) { op.row = Object.assign({}, it.row); if (it.op === 'insert' && !it.garderId) delete op.row.id; }
        let nouveauId = null;
        try {
          const r = await appelPC(c, op);
          if (it.op === 'insert' && !it.sansRemap && r && typeof r.id === 'number' && r.id !== it.id) { await B.changerId(it.table, it.id, r.id); nouveauId = r.id; }
          envoyes++;
        } catch (e) {
          if (e.injoignable || e.session) throw e;
          refus++; console.warn('Refusé par le PC', it, e.message); // droits, ligne verrouillée… : la base du PC reste la bonne
        }
        // On relit la file : des modifications ont pu s’ajouter pendant l’envoi (elles sont au bout).
        q = B.attenteLire(); q.shift();
        if (nouveauId !== null) remapper(q, it.id, nouveauId);
        B.attenteEcrire(q);
      }
      // 2. Réception : la base du PC, seulement si elle a changé
      const et = etatLire();
      const s = await appelPC(c, { op: 'sync', since: typeof et.rev === 'number' ? et.rev : -1 });
      let recu = false;
      if (envoyes || refus || s.reset || (s.changes && s.changes.length) || !et.premiere) {
        const la = await appelPC(c, { op: 'loadAll' });
        if (!B.attenteLire().length) { await B.remplacer(la.tables || {}); recu = true; etatEcrire({ rev: typeof la.rev === 'number' ? la.rev : s.rev, premiere: true }); }
      } else etatEcrire({ rev: s.rev });
      etatEcrire({ ok: Date.now(), erreur: '', envoyes: (et.envoyes || 0) + envoyes, refus });
      if (recu) await rafraichir();
      if (manuel && G.UI) G.UI.toast(refus ? `Synchronisé avec le PC (${refus} modification(s) refusée(s) par le PC)` : 'Synchronisé avec le PC', refus ? 'info' : 'ok');
      return true;
    } catch (e) {
      etatEcrire({ erreur: e.message, essai: Date.now() });
      if (manuel && G.UI) G.UI.toast(e.message, 'err');
      return false;
    } finally { enCours = false; }
  }

  // ---------- Première liaison : rien de ce qui a été saisi sur l’iPhone ne se perd ----------
  const vide = (v) => v === null || v === undefined || v === '';
  const pareil = (a, b) => (vide(a) && vide(b)) || String(typeof a === 'boolean' ? +a : a) === String(typeof b === 'boolean' ? +b : b) ||
    (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));
  const IGNORE = new Set(['id', 'cree_par', 'maj_par', 'protege_par']);
  // Écart entre deux lignes de même numéro : 0 = pareilles. Plus de la moitié des champs remplis différents = deux fiches distinctes
  // (même numéro donné des deux côtés avant la liaison), pas une simple modification.
  function ecart(ip, pc) {
    let vus = 0, diff = 0;
    for (const k of Object.keys(ip)) {
      if (IGNORE.has(k) || !(k in pc) || (vide(ip[k]) && vide(pc[k]))) continue;
      vus++; if (!pareil(ip[k], pc[k])) diff++;
    }
    return diff === 0 ? 0 : (vus >= 2 && diff / vus > 0.5 ? 2 : 1);
  }
  const signature = (r) => JSON.stringify(Object.keys(r).filter((k) => !IGNORE.has(k) && k !== 'protege' && !vide(r[k])).sort().map((k) => [k, typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(typeof r[k] === 'boolean' ? +r[k] : r[k])]));
  // Compare la base de l’iPhone à celle du PC : lignes absentes du PC, lignes différentes.
  function comparer(tIp, tPc) {
    const nouveaux = [], diff = [];
    for (const t of Object.keys(tIp || {})) {
      if (SAUF.includes(t) || !(t in (tPc || {}))) continue;
      const pc = new Map((tPc[t] || []).map((r) => [Number(r.id), r]));
      const pareilles = new Set((tPc[t] || []).map(signature)); // même contenu sous un autre numéro : déjà sur le PC
      for (const r of tIp[t] || []) {
        if (typeof r.id !== 'number') continue;
        const p = pc.get(r.id);
        const e = p ? ecart(r, p) : -1;
        if (e === -1 || e === 2) { if (!pareilles.has(signature(r))) nouveaux.push({ t, row: r, garderId: e === -1 }); }
        else if (e === 1) diff.push({ t, row: r });
      }
    }
    return { nouveaux, diff };
  }
  const sansAuteur = (r) => { const o = Object.assign({}, r); delete o.cree_par; delete o.maj_par; delete o.protege_par; return o; };

  let minuterie = 0;
  function planifier(ms) { clearTimeout(minuterie); minuterie = setTimeout(async () => { if (document.visibilityState === 'visible') await tour(false); planifier(PAUSE); }, ms); }
  let envoiProche = 0;
  addEventListener('iphone-modif', () => { clearTimeout(envoiProche); envoiProche = setTimeout(() => tour(false), 2500); });
  addEventListener('online', () => planifier(1500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') planifier(1200); });
  B.pret.then(() => { if (cfgLire()) planifier(4000); });

  // Relier, synchroniser, arrêter (carte « Synchroniser avec le PC du bureau »)
  G.SynchroPC = {
    config: cfgLire, etat: etatLire, adresse, lireLiaison, tour: () => tour(true),
    // Étape 1 : trouver le PC, ouvrir la session, comparer les deux bases (rien n’est encore changé).
    async preparer(liaison) {
      if (!liaison) throw new Error('Ce QR code n’est pas celui de Suivi AD sur le PC.');
      const c = { adresses: liaison.adresses, port: liaison.port, code: liaison.code, adresse: '' };
      await connexion(c);
      const [la, loc] = await Promise.all([api(c, { op: 'loadAll' }), B.appel({ op: 'loadAll' })]);
      return { c, comparaison: comparer(loc.tables, la.tables) };
    },
    // Étape 2 : envoyer au PC ce que l’iPhone a en plus, puis reprendre la base du PC.
    // choix pour les lignes différentes : 'pc' (garder le PC), 'iphone' (l’iPhone remplace), 'deux' (copie ajoutée au PC).
    async terminer(prep, choix) {
      if (B.garderCopie) await B.garderCopie();
      const q = prep.comparaison.nouveaux.map(({ t, row, garderId }) => ({ op: 'insert', table: t, id: row.id, row: sansAuteur(row), garderId, sansRemap: true }));
      for (const { t, row } of prep.comparaison.diff) {
        if (choix === 'iphone') { const r = sansAuteur(row); delete r.id; q.push({ op: 'update', table: t, id: row.id, row: r }); }
        else if (choix === 'deux') q.push({ op: 'insert', table: t, id: row.id, row: sansAuteur(row), sansRemap: true });
      }
      B.attenteEcrire(q);
      ls.set('iphone_sync_etat', JSON.stringify({}));
      cfgEcrire(prep.c);
      const ok = await tour(true);
      planifier(PAUSE);
      return ok;
    },
    arreter() { cfgEcrire(null); ls.set('iphone_sync_jeton', null); ls.set('iphone_sync_etat', null); B.attenteEcrire([]); clearTimeout(minuterie); try { G.dispatchEvent(new Event('iphone-sync')); } catch (e) { /* */ } },
  };
})(window);
