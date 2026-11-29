// Export vers Excel : un tableau affiché, ou toute la base au format d'import.
(function (G) {
  const X = {};
  async function save(wb, name) {
    const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    if (API.host === 'windows') {
      const r = await API.call({ op: 'saveFile', name, base64: b64 });
      if (r && r.path) UI.toast('Fichier enregistré : ' + r.path, 'ok');
      return;
    }
    const a = document.createElement('a');
    a.href = 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + b64;
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    try { await API.call({ op: 'saveFile', name, base64: b64 }); } catch (e) { /* serveur de test */ }
    UI.toast('Export prêt : ' + name, 'ok');
  }
  X.stamp = () => U.iso(U.todayReal());
  function sheetFrom(title, help, headers, rows) {
    const aoa = [[title], [help || ''], [], headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: false });
    ws['!cols'] = headers.map((h, i) => ({ wch: Math.min(60, Math.max(10, String(h).length + 2, ...rows.slice(0, 200).map(r => String(r[i] === null || r[i] === undefined ? '' : r[i]).length * 0.9))) }));
    return ws;
  }
  function cellValue(c, v) {
    if (v === null || v === undefined || v === '') return null;
    if (c.type === 'date') { const n = U.dn(v); return n === null ? v : U.fmtDate(v); }
    if (['money', 'number', 'int', 'pct'].includes(c.type)) return U.num(v);
    return v;
  }
  // Exporte le tableau d'une page (avec colonnes calculées)
  X.grid = function (cfg, name) {
    const cols = cfg.columns.filter(c => !c.hidden && !c.noExport);
    const rows = cfg.rows().map(o => cols.map(c => cellValue(c, c.get ? c.get(o) : (o.row ? o.row[c.key] : o[c.key]))));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheetFrom(cfg.title || name, 'Exporté le ' + U.fmtDate(X.stamp()), cols.map(c => c.label), rows), (cfg.title || name).slice(0, 31).replace(/[\\\/\?\*\[\]:]/g, ' '));
    return save(wb, (name || 'export') + ' ' + X.stamp() + '.xlsx');
  };
  // Exporte plusieurs tableaux dans un seul classeur
  X.many = function (list, name) {
    const wb = XLSX.utils.book_new();
    for (const { cfg, sheet } of list) {
      const cols = cfg.columns.filter(c => !c.hidden && !c.noExport);
      const rows = cfg.rows().map(o => cols.map(c => cellValue(c, c.get ? c.get(o) : (o.row ? o.row[c.key] : o[c.key]))));
      XLSX.utils.book_append_sheet(wb, sheetFrom(sheet, 'Exporté le ' + U.fmtDate(X.stamp()), cols.map(c => c.label), rows), sheet.slice(0, 31));
    }
    return save(wb, name + ' ' + X.stamp() + '.xlsx');
  };
  X.save = save;
  G.Exporter = X;
})(window);
