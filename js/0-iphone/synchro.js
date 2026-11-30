// Suivi AD sur iPhone : synchronisation avec le PC du bureau, sur le même Wi-Fi (30/11, demande de l’utilisateur).
// 1. Les modifications faites sur l’iPhone (notées par base-locale.js) partent vers le PC.
// 2. Puis l’iPhone reprend la base du PC dès qu’elle a changé. Le PC reste la référence.
// Rien ne passe par internet : l’iPhone parle directement au PC (https://adresse-du-pc:3220).
(function (G) {
  const B = G.BaseIphone; if (!B) return;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const cfgLire = () => { try { return JSON.parse(ls.get('iphone_sync') || 'null'); } catch (e) { return null; } };
  const cfgEcrire = (c) => ls.set('iphone_sync', c ? JSON.stringify(c) : null);
  const etatLire = () => { try { return JSON.parse(ls.get('iphone_sync_etat') || '{}'); } catch (e) { return {}; } };
  const etatEcrire = (o) => { ls.set('iphone_sync_etat', JSON.stringify(Object.assign(etatLire(), o))); try { G.dispatchEvent(new Event('iphone-sync')); } catch (e) { /* */ } };
  const PAUSE = 20000;

  // « 172.20.10.3 », « nom-du-pc », « https://nom-du-pc:3220/ » → https://…:3220
  function adresse(txt) {
    let a = String(txt || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
    if (!a) return '';
    if (!/^https?:\/\//i.test(a)) a = 'https://' + a;
    if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(a + '/')) a = a.replace(/^http:\/\//i, 'https://'); // http seulement pour les essais sur ce PC
    try { const u = new URL(a); if (!u.port) u.port = '3220'; return u.origin; } catch (e) { return ''; }
  }

  class ErreurPC extends Error { constructor(m, session) { super(m); this.session = !!session; } }
  async function api(c, op) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), op.op === 'loadAll' ? 30000 : 8000);
    let r;
    try {
      r = await fetch(c.adresse + '/api', { method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'X-DC': '1', 'X-Suivi-Jeton': ls.get('iphone_sync_jeton') || '' }, body: JSON.stringify(op) });
    } catch (e) { throw new ErreurPC('PC injoignable'); } finally { clearTimeout(t); }
    const j = r.headers.get('X-Suivi-Jeton'); if (j) ls.set('iphone_sync_jeton', j);
    let o; try { o = await r.json(); } catch (e) { throw new ErreurPC('Réponse illisible du PC'); }
    if (!o.ok) { const m = String(o.error || 'Refusé par le PC'); throw new ErreurPC(m, /session|connecte|mot de passe administrateur|verrouill/i.test(m)); }
    return o.result;
  }
  async function connexion(c) {
    ls.set('iphone_sync_jeton', null);
    const r = await api(c, { op: 'login', name: c.nom, password: c.mdp || '' });
    if (!r || r.ok === false) throw new ErreurPC('Nom ou mot de passe refusé par le PC.');
    if (!ls.get('iphone_sync_jeton')) throw new ErreurPC('Le PC n’a pas ouvert de session : mets à jour Suivi AD sur le PC (version du 30/11 ou plus récente).');
    return r;
  }
  async function appelPC(c, op) {
    try { return await api(c, op); }
    catch (e) { if (!e.session) throw e; await connexion(c); return api(c, op); }
  }

  // Remplace un numéro provisoire de l’iPhone par celui donné par le PC, partout dans ce qui reste à envoyer.
  function remapper(q, ancien, nouveau) {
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
    const c = cfgLire(); if (!c || !c.adresse || enCours) return null;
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
        if (it.row) { op.row = Object.assign({}, it.row); if (it.op === 'insert') delete op.row.id; }
        let nouveauId = null;
        try {
          const r = await appelPC(c, op);
          if (it.op === 'insert' && r && typeof r.id === 'number' && r.id !== it.id) { await B.changerId(it.table, it.id, r.id); nouveauId = r.id; }
          envoyes++;
        } catch (e) {
          if (e.message === 'PC injoignable' || e.session) throw e;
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
      const m = e.message === 'PC injoignable' ? 'PC injoignable (pas sur le même Wi-Fi, PC éteint, ou certificat du PC pas encore installé sur l’iPhone)' : e.message;
      etatEcrire({ erreur: m, essai: Date.now() });
      if (manuel && G.UI) G.UI.toast(m, 'err');
      return false;
    } finally { enCours = false; }
  }

  let minuterie = 0;
  function planifier(ms) { clearTimeout(minuterie); minuterie = setTimeout(async () => { if (document.visibilityState === 'visible') await tour(false); planifier(PAUSE); }, ms); }
  let envoiProche = 0;
  addEventListener('iphone-modif', () => { clearTimeout(envoiProche); envoiProche = setTimeout(() => tour(false), 2500); });
  addEventListener('online', () => planifier(1500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') planifier(1200); });
  B.pret.then(() => { if (cfgLire()) planifier(4000); });

  // Relier, synchroniser, arrêter (boutons de la carte « Cet iPhone »)
  G.SynchroPC = {
    config: cfgLire, etat: etatLire, adresse, tour: () => tour(true),
    async relier(adr, nom, mdp) {
      const c = { adresse: adresse(adr), nom: String(nom || '').trim(), mdp: String(mdp || '') };
      if (!c.adresse) throw new Error('Adresse du PC illisible. Exemple : 172.20.10.3 ou nom-du-pc');
      if (!c.nom) throw new Error('Tape ton nom d’utilisateur de Suivi AD sur le PC.');
      await connexion(c); // vérifie tout de suite : adresse, certificat, compte
      B.attenteEcrire([]);
      ls.set('iphone_sync_etat', JSON.stringify({}));
      cfgEcrire(c);
      const ok = await tour(true);
      planifier(PAUSE);
      return ok;
    },
    arreter() { cfgEcrire(null); ls.set('iphone_sync_jeton', null); ls.set('iphone_sync_etat', null); B.attenteEcrire([]); clearTimeout(minuterie); try { G.dispatchEvent(new Event('iphone-sync')); } catch (e) { /* */ } },
  };
})(window);
