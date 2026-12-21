// Account records and device-only reading positions. Guest progress is never claimed by the next signed-in account.
(function (root) {
  'use strict';
  const owner = () => root.getCurrentUser?.()?.uid || null;
  const key = (type, uid) => 'unec_' + type + '_v1:' + JSON.stringify(uid);
  const synced = (type, uid) => ['lessons','mistakes','bookmarks','cards'].includes(type) && root.UNECStudy?.owns(uid);
  function read(type, uid) {
    try {
      const rows = JSON.parse(synced(type, uid) ? root.UNECStudy.getItem(type) : localStorage.getItem(key(type, uid)));
      if (Array.isArray(rows)) return rows.filter(row => row && typeof row === 'object');
    } catch {}
    return [];
  }
  function write(type, uid, rows) {
    if (uid !== owner()) return false;
    try {
      if (synced(type, uid)) return root.UNECStudy.setItem(type, JSON.stringify(rows)) !== false;
      if (rows.length) localStorage.setItem(key(type, uid), JSON.stringify(rows));
      else localStorage.removeItem(key(type, uid));
      return true;
    } catch { return false; }
  }
  const version = m => JSON.stringify([m.url, m.addedAt || '']);
  // A single material list can contain hundreds of cards.
  let cachedKey, cachedRaw, positions;
  function progress(m, fingerprint) {
    const uid = owner(), slot = key('reading', uid);
    let raw;
    try { raw = localStorage.getItem(slot); } catch { return 1; }
    if (!raw) return 1;
    if (slot !== cachedKey || raw !== cachedRaw) {
      positions = new Map(read('reading', uid).map(r => [r.version, r]));
      cachedKey = slot;
      cachedRaw = raw;
    }
    const row = positions.get(version(m));
    return row && Number.isInteger(row.page) && row.page > 1 &&
      (!fingerprint || fingerprint === row.fingerprint) ? row.page : 1;
  }
  function remember(uid, m, page, fingerprint) {
    const rows = read('reading', uid).filter(r => r.url !== m.url);
    if (page > 1) rows.push({ url:m.url, version:version(m), page, fingerprint });
    return write('reading', uid, rows);
  }
  function related(m, own, catalog, major, semesters) {
    const seen = new Set([m.file]);
    const unique = x => !seen.has(x.file) && seen.add(x.file);
    const subject = own.filter(unique);
    const specific = major && major !== 'all';
    const terms = x => semesters(x.subject, x.subjObj, major);
    const selected = specific ? new Set(terms(m)) : null;
    const semester = catalog.filter(x => x.kind === 'pdf' && x.subject !== m.subject &&
      (!specific || terms(x).some(term => selected.has(term))) && unique(x));
    return { subject, semester, specific };
  }
  const api = { owner, key, read, write, version, progress, remember, related };
  if (typeof module !== 'undefined') module.exports = api;
  else root.UNECLearning = api;
})(typeof window === 'undefined' ? globalThis : window);
