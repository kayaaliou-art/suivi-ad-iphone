// v95 (25/11) : « import zip complet (données et pièces jointes) impossible ».
// Cause principale : l’export complet écrivait ses données au format « suivi-ad-export », que l’import refusait
// (« Ce fichier n’est pas un export de SUIVI AD »). Les deux noms sont maintenant acceptés, et l’export écrit le bon.
// Autres causes : le PC serveur redemandait le mot de passe administrateur toutes les 10 minutes (l’import échouait sans le demander),
// un poste relié n’avait pas le droit de lancer l’import, et le navigateur n’acceptait que le .json.
// Maintenant, partout (PC serveur, poste relié, navigateur) :
// - le mot de passe administrateur est demandé si besoin, puis l’import reprend tout seul ;
// - les pièces jointes vont toujours sur le PC serveur (là où tous les postes les lisent), jamais sur le poste qui importe ;
// - un zip refait à la main (dossier en plus, « \ » dans les noms) est accepté.
(function (G) {
  const P = G.Pages, App = G.App, UI = G.UI, API = G.API, U = G.U;
  if (!P || !App || !UI || !API) return;
  const esc = U.esc;
  const adminDemande = e => /administrateur demandé/i.test(String((e && e.message) || e));

  // Appel qui redemande le mot de passe administrateur une fois, puis recommence.
  async function appel(op, base) {
    const f = base || API.call;
    try { return await f.call(API, op); }
    catch (e) {
      if (adminDemande(e) && P.askAdmin && (await P.askAdmin())) { App.adminJusqua = Date.now() + 15 * 60000; return f.call(API, op); }
      throw e;
    }
  }

  // Les deux noms de format sont lus ; l’export complet écrit désormais le même que l’export simple.
  const FORMAT = 'SUIVI AD donnees', AUTRES = ['suivi-ad-export'];
  const lire0 = P.lireExport;
  if (lire0) P.lireExport = function (text) {
    let t = text;
    try {
      const d = JSON.parse(text);
      if (d && AUTRES.includes(d.format)) { d.format = FORMAT; t = JSON.stringify(d); }
    } catch (e) { /* lire0 donne le bon message */ }
    return lire0.call(this, t);
  };
  const don0 = P.donneesExport;
  if (don0) P.donneesExport = function () { const r = don0.apply(this, arguments); if (r && r.doc) r.doc.format = FORMAT; return r; };

  let jszip = null;
  const chargerJSZip = () => jszip || (jszip = window.JSZip ? Promise.resolve(window.JSZip) : new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'lib/jszip.min.js';
    s.onload = () => ok(window.JSZip);
    s.onerror = () => { jszip = null; ko(new Error('Lecture des fichiers .zip indisponible sur ce poste.')); };
    document.head.appendChild(s);
  }));

  const choisirFichier = () => new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.zip,.json,application/zip,application/json'; i.hidden = true;
    document.body.appendChild(i);
    let fini = false;
    const fin = f => { if (fini) return; fini = true; i.remove(); res(f || null); };
    i.onchange = () => fin(i.files[0]);
    i.addEventListener('cancel', () => fin(null));
    i.click();
  });

  const norm = n => String(n).replace(/\\/g, '/');
  function cheminPj(nom) {
    const n = norm(nom);
    if (n.endsWith('/')) return null;
    const bas = n.toLowerCase();
    let i;
    if (bas.startsWith('piecesjointes/')) i = 0;
    else { const k = bas.indexOf('/piecesjointes/'); if (k < 0) return null; i = k + 1; }
    const rel = n.slice(i + 'PiecesJointes/'.length);
    return rel || null;
  }

  // Lecture du zip dans la page : navigateur et logiciel de démonstration.
  async function lireZipIci(f) {
    const JSZip = await chargerJSZip();
    let zip;
    try { zip = await JSZip.loadAsync(f); }
    catch (e) { throw new Error('Ce fichier n’est pas un .zip lisible. Refais l’export complet, ou choisis le fichier .json.'); }
    const noms = Object.keys(zip.files).filter(n => !zip.files[n].dir);
    const dn = noms.find(n => /^donnees\.json$/i.test(norm(n))) || noms.find(n => /\/donnees\.json$/i.test(norm(n)));
    if (!dn) throw new Error('Ce fichier .zip ne contient pas de données SUIVI AD (donnees.json manquant).');
    const texte = await zip.files[dn].async('string');
    const pjs = noms.map(n => [n, cheminPj(n)]).filter(x => x[1]);
    let fichiers = 0, gardes = 0, erreurs = 0;
    for (let k = 0; k < pjs.length; k++) {
      const [n, rel] = pjs[k];
      App.busy(true, `Pièces jointes envoyées au PC serveur : ${k + 1} sur ${pjs.length}…`);
      try {
        const base64 = await zip.files[n].async('base64');
        const r = await appel({ op: 'pjImporter', path: rel, base64 });
        if (r && r.copie) fichiers++; else gardes++;
      } catch (e) {
        if (adminDemande(e)) throw e;
        erreurs++; console.warn('Import complet', rel, e);
      }
    }
    return { nom: f.name, texte, fichiers, gardes, erreurs };
  }

  P.importerComplet = async function () {
    if (P.demanderAdmin && !(await P.demanderAdmin('Importer un export complet'))) return null;
    let r;
    try {
      if (API.host === 'windows') {
        App.busy(true, 'Lecture de l’export complet…');
        r = await appel({ op: 'importComplet' });
      } else {
        const f = await choisirFichier();
        if (!f) return null;
        if (/\.json$/i.test(f.name)) return P.importerBase(f);
        App.busy(true, 'Lecture du fichier…');
        r = await lireZipIci(f);
      }
    } catch (e) {
      App.busy(false);
      await UI.modal('Import impossible', `<p>${esc((e && e.message) || e)}</p><p class="help">Rien n’a été changé dans les données.</p>`);
      return null;
    }
    App.busy(false);
    if (!r || r.cancelled) return null;
    if (r.fichiers || r.gardes || r.erreurs) {
      const t = `${r.fichiers} pièce(s) jointe(s) recopiée(s)` + (r.gardes ? `, ${r.gardes} déjà présente(s) gardée(s)` : '') + (r.erreurs ? `, ${r.erreurs} illisible(s)` : '');
      UI.toast(t, r.erreurs ? 'err' : 'ok');
    }
    const texte = r.texte;
    return P.importerBase({ name: r.nom, text: async () => texte });
  };

  // Export complet : même règle pour le mot de passe administrateur.
  const exp0 = P.exporterComplet;
  if (exp0) P.exporterComplet = async function () {
    if (API.host !== 'windows') return exp0.apply(this, arguments);
    if (P.demanderAdmin && !(await P.demanderAdmin('Exporter tout'))) return null;
    const call0 = API.call;
    API.call = op => (op && op.op === 'exportComplet') ? appel(op, call0) : call0.call(API, op);
    try { return await exp0.apply(this, arguments); } finally { API.call = call0; }
  };
})(window);
