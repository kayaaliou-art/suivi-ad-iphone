// Outils communs : dates, nombres, texte. Les dates sont stockées en texte « AAAA-MM-JJ ».
(function (G) {
  const U = {};
  const MS = 86400000;
  U.MOIS_COURT = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  U.MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  U.JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  // Numéro de jour (entier) depuis 1970, sans fuseau horaire.
  U.dn = function (s) {
    if (s === null || s === undefined || s === '') return null;
    if (typeof s === 'number') return s;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS);
  };
  U.iso = function (n) {
    if (n === null || n === undefined) return '';
    const d = new Date(n * MS);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  };
  U.ymd = function (n) { const d = new Date(n * MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  U.make = function (y, m, d) { // gère les débordements comme DATE() d'Excel
    return Math.round(Date.UTC(y, m - 1, d) / MS);
  };
  U.weekday = function (n) { return new Date(n * MS).getUTCDay(); }; // 0 = dimanche
  U.weekdayMon = function (n) { const w = U.weekday(n); return w === 0 ? 7 : w; }; // 1 = lundi
  U.edate = function (n, months) {
    const t = U.ymd(n);
    const target = new Date(Date.UTC(t.y, t.m - 1 + months, 1));
    const y = target.getUTCFullYear(), m = target.getUTCMonth() + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return U.make(y, m, Math.min(t.d, last));
  };
  U.lastDay = function (y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  U.monthsDiff = function (a, b) { // DATEDIF(a,b,"m")
    const A = U.ymd(a), B = U.ymd(b);
    let m = (B.y - A.y) * 12 + (B.m - A.m);
    if (B.d < A.d) m -= 1;
    return m;
  };
  U.todayReal = function () {
    const d = new Date();
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS);
  };
  U.fmtDate = function (v) {
    const n = U.dn(v);
    if (n === null) return v ? String(v) : '';
    const t = U.ymd(n);
    return String(t.d).padStart(2, '0') + '/' + String(t.m).padStart(2, '0') + '/' + t.y;
  };
  U.fmtDateLong = function (n) {
    const t = U.ymd(n);
    return U.JOURS[U.weekday(n)] + ' ' + t.d + ' ' + U.MOIS_LONG[t.m - 1] + ' ' + t.y;
  };
  U.fmtMonth = function (n) { const t = U.ymd(n); return U.MOIS_COURT[t.m - 1] + ' ' + t.y; };
  // Lecture d'une date saisie : 26/10/2026, 26-10-26, 2026-10-26, « auj »
  U.parseDate = function (s) {
    if (s === null || s === undefined) return null;
    s = String(s).trim();
    if (!s) return null;
    if (/^(auj|aujourd)/i.test(s)) return U.iso(U.todayReal());
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) { if (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > new Date(+m[1], +m[2], 0).getDate()) return null; return U.iso(U.make(+m[1], +m[2], +m[3])); }
    m = /^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/.exec(s);
    if (m) {
      let y = m[3] ? +m[3] : U.ymd(U.todayReal()).y;
      if (y < 100) y += 2000;
      const d = +m[1], mo = +m[2];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      if (d > new Date(y, mo, 0).getDate()) return null; // 31/02, 31/04… : date qui n’existe pas
      return U.iso(U.make(y, mo, d));
    }
    return null;
  };
  U.num = function (v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const s = String(v).replace(/\s| | /g, '').replace(/fcfa/i, '').replace(',', '.');
    if (s === '') return null;
    const n = Number(s);
    return isFinite(n) ? n : null;
  };
  U.n0 = function (v) { const n = U.num(v); return n === null ? 0 : n; };
  U.fmtNum = function (v, dec) {
    const n = U.num(v);
    if (n === null) return '';
    return n.toLocaleString('fr-FR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }).replace(/ /g, ' ');
  };
  U.fmtMoney = function (v) { const s = U.fmtNum(v); return s === '' ? '' : s + ' FCFA'; };
  U.fmtPct = function (v) { const n = U.num(v); return n === null ? '' : Math.round(n * 100) + ' %'; };
  U.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  };
  U.norm = function (s) { // sans accents ni majuscules
    return String(s === null || s === undefined ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  };
  U.isBlank = function (v) { return v === null || v === undefined || String(v).trim() === ''; };
  U.sum = function (arr, f) { let s = 0; for (const x of arr) s += U.n0(f ? f(x) : x); return s; };
  U.avg = function (arr) { const a = arr.filter(x => x !== null && x !== undefined && x !== ''); return a.length ? a.reduce((s, x) => s + Number(x), 0) / a.length : null; };
  U.by = function (key, desc) {
    return (a, b) => {
      const x = typeof key === 'function' ? key(a) : a[key], y = typeof key === 'function' ? key(b) : b[key];
      if (x === y) return 0;
      if (x === null || x === undefined || x === '') return 1;
      if (y === null || y === undefined || y === '') return -1;
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true });
      return desc ? -r : r;
    };
  };
  G.U = U;
})(typeof window !== 'undefined' ? window : globalThis);
