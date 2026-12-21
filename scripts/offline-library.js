// Explicit downloads of public catalogue PDFs. The app shell cache remains separate.
(function (U, L) {
  'use strict';
  const tr = (az,en) => lang === 'en' ? en : az;
  const label = bytes => bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB';
  const pending = new Map();
  let connection;
  function database() {
    if (!connection) connection = new Promise((resolve,reject) => {
      const request = indexedDB.open('unec-public-pdfs',1);
      request.onupgradeneeded = () => request.result.createObjectStore('files',{keyPath:'url'});
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); connection = null; };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }).catch(e => { connection = null; throw e; });
    return connection;
  }
  async function access(method, value) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const tx = db.transaction('files', ['get','getAll'].includes(method) ? 'readonly' : 'readwrite');
      const request = tx.objectStore('files')[method](value);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  async function download(m) {
    if (!U.getIndex().some(entry => entry.url === m.url && L.version(entry) === L.version(m))) throw Error('catalog');
    const response = await fetch(m.url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000)});
    if (response.status !== 200) throw Error('download');
    const file = await response.blob();
    if ((await file.slice(0,5).text()) !== '%PDF-') throw Error('pdf');
    // Commit only after a successful download, retaining the old copy on failure.
    await access('put',{url:m.url,name:m.name,version:L.version(m),file});
  }
  const actions = new Set();
  function controls(m, node, after) {
    const version = L.version(m);
    async function render() {
      if (!node.isConnected) { actions.delete(render); return; }
      let row;
      try { row = await access('get',m.url); }
      catch { node.textContent = tr('Cihaz yaddaşı əlçatan deyil.','Device storage unavailable.'); return; }
      const busy = pending.has(m.url);
      const stale = row && row.version !== version;
      node.replaceChildren();
      const button = (caption, run) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn--secondary btn--sm';
        b.textContent = caption;
        b.disabled = busy;
        b.onclick = async () => {
          if (pending.has(m.url)) return;
          const work = run();
          pending.set(m.url,work);
          actions.forEach(fn => fn());
          try { await work; after?.(); }
          catch { alert(tr('PDF saxlanılmadı. Bağlantını və boş yeri yoxla.','Could not save PDF. Check connection and storage.')); }
          finally { pending.delete(m.url); actions.forEach(fn => fn()); }
        };
        node.append(b);
      };
      if (row) {
        const info = document.createElement('span');
        info.textContent = (stale ? tr('Köhnə nüsxə','Old copy') : tr('Oflayn','Offline')) + ' · ' + label(row.file.size);
        node.append(info);
      }
      if (!row || stale) button(busy ? '…' : stale ? tr('Yenilə','Update') : tr('Oflayn saxla','Save offline'), () => download(m));
      if (row) button(tr('Nüsxəni sil','Remove copy'), () => access('delete',m.url));
    }
    actions.forEach(fn => { if (!fn.node.isConnected) actions.delete(fn); });
    render.node = node;
    actions.add(render);
    render();
  }
  async function show(dialog) {
    const list = dialog.querySelector('.desk-content');
    try {
      const rows = await access('getAll');
      if (!list.isConnected) return;
      list.replaceChildren();
      const total = rows.reduce((sum,row) => sum + row.file.size,0);
      const info = document.createElement('p');
      info.textContent = rows.length ? label(total) + ' · ' + tr('Bu cihazda hamı üçün açıqdır.','Available to everyone on this device.') :
        tr('Materialı aç və “Oflayn saxla” seç.','Open a material and choose “Save offline”.');
      list.append(info);
      for (const row of rows) {
        const m = U.getIndex().find(entry => entry.url === row.url);
        const item = document.createElement('article');
        const open = document.createElement('button');
        open.type = 'button';
        open.textContent = row.name;
        open.disabled = !m;
        open.onclick = () => {
          dialog.close();
          // An older download keeps its original reading position and notes.
          U.reader.open(m,false,row);
        };
        const tools = document.createElement('div');
        tools.className = 'library-controls';
        item.append(open,tools);
        list.append(item);
        controls(m || {url:row.url,addedAt:JSON.parse(row.version)[1]},tools,()=>show(dialog));
      }
    } catch { list.textContent = tr('Yaddaş əlçatan deyil.','Storage unavailable.'); }
  }
  U.library = { controls, show, async copy(m) {
    const record = await access('get',m.url).catch(()=>null);
    return record?.version === L.version(m) ? record : null;
  }};
})(window.UNEC,window.UNECLearning);
