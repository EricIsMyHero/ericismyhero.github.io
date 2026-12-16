// On-demand reading of public catalogue PDFs. No PDF bytes are stored.
(function (U) {
  'use strict';

  function canvasSize(width, height, pixelRatio) {
    const ratio = Math.min(pixelRatio, 4096 / Math.max(width, height), Math.sqrt(4194304 / (width * height)));
    return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
  }

  // PDF.js may finish a page request after another jump or a dialog close.
  function session(loading) {
    let generation = 0, active, closed = false;
    return {
      ready: loading.promise,
      async show(number, paint) {
        if (closed) return false;
        const id = ++generation;
        active?.cancel?.();
        active = null;
        let page;
        try {
          const pdf = await loading.promise;
          if (id !== generation) return false;
          page = await pdf.getPage(number);
          if (id !== generation) return false;
          active = paint(page);
          await active.promise;
          return id === generation;
        } catch (error) {
          if (id !== generation) return false;
          throw error;
        } finally {
          if (id === generation) active = null;
          page?.cleanup();
        }
      },
      async close() {
        if (closed) return;
        closed = true;
        generation++;
        active?.cancel?.();
        await loading.destroy();
      }
    };
  }

  async function open(material) {
    if (!window.pdfjsLib || typeof HTMLDialogElement === 'undefined') {
      openFileUrl(material.url);
      return;
    }
    if (document.querySelector('.pdf-reader[open]')) return;
    const { ic, esc } = U;
    const label = key => esc(t(key));
    const button = (id, icon, key) => `<button type="button" data-control="${id}" aria-label="${label(key)}" title="${label(key)}">${ic(icon)}</button>`;
    const dialog = document.createElement('dialog');
    dialog.className = 'pdf-reader';
    dialog.setAttribute('aria-labelledby', 'reader-title');
    dialog.innerHTML = `
      <div class="reader-head">
        ${button('close','x','readerClose')}
        <h2 id="reader-title">${esc(material.name)}</h2>
        <button type="button" data-control="text" aria-pressed="false" disabled>${label('readerText')}</button>
        <a href="${esc(material.url)}" target="_blank" rel="noopener noreferrer" title="${label('appOpen')}" aria-label="${label('appOpen')}">${ic('external-link')}</a>
      </div>
      <div class="reader-view" tabindex="0" role="region" aria-label="${label('readerPage')}">
        <p role="status"></p>
        <div class="reader-sheet"></div>
      </div>
      <div class="reader-bar">
        <div>
          ${button('prev','chevron-left','readerPrev')}
          <input type="number" min="1" step="1" inputmode="numeric" aria-label="${label('readerPage')}">
          <span class="reader-total"></span>
          ${button('next','chevron-right','readerNext')}
        </div>
        <div>
          ${button('out','minus','readerZoomOut')}
          <button type="button" data-control="fit" aria-label="${label('readerFit')}" title="${label('readerFit')}">100%</button>
          ${button('in','plus','readerZoomIn')}
        </div>
      </div>`;
    const find = selector => dialog.querySelector(selector);
    const controls = Object.fromEntries([...dialog.querySelectorAll('[data-control]')].map(el => [el.dataset.control, el]));
    const input = find('input'), view = find('.reader-view'), sheet = find('.reader-sheet'), status = find('[role=status]');
    const key = 'unec-reader:' + material.favKey + ':' + (material.addedAt || '');
    let doc, current = 1, count = 0, zoom = 1, textMode = false, resizeTimer, timeout, counted = false;
    let width = 0, layout;
    // Fetch in parallel with the PDF. The text view can use JS immediately.
    _loadPdfLayout().then(module => { layout = module; });
    function update() {
      input.disabled = controls.text.disabled = !count;
      input.value = current;
      input.max = count;
      find('.reader-total').textContent = '/ ' + (count || '…');
      controls.prev.disabled = !count || current <= 1;
      controls.next.disabled = !count || current >= count;
      controls.out.disabled = !count || zoom <= .75;
      controls.in.disabled = !count || zoom >= 3;
      controls.fit.disabled = !count || zoom === 1;
      controls.fit.textContent = Math.round(zoom * 100) + '%';
      controls.text.setAttribute('aria-pressed', String(textMode));
    }
    function clearSheet() {
      const old = sheet.querySelector('canvas');
      if (old) old.width = old.height = 0;
      sheet.replaceChildren();
    }
    function failed() {
      clearSheet();
      status.textContent = t('readerError');
      view.setAttribute('aria-busy', 'false');
    }
    async function render() {
      if (!count || !dialog.open) return;
      update();
      status.textContent = t('readerLoading');
      view.setAttribute('aria-busy', 'true');
      width = view.clientWidth;
      const number = current;
      const pageLabel = t('readerPage') + ' ' + number + ' / ' + count;
      let content;
      try {
        const done = await doc.show(number, page => {
          clearSheet();
          if (textMode) {
            content = document.createElement('div');
            content.className = 'reader-text';
            content.style.fontSize = zoom + 'rem';
            return { promise: page.getTextContent().then(({ items }) => {
              const lines = _rebuildPageLines(items, page.getViewport({scale:1}).width, layout);
              content.textContent = lines.join('\n') || t('readerNoText');
            }) };
          }
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min(960, Math.max(1, width - 24)) * zoom / base.width;
          const viewport = page.getViewport({ scale });
          const size = canvasSize(viewport.width, viewport.height, window.devicePixelRatio || 1);
          content = document.createElement('canvas');
          content.width = size.width;
          content.height = size.height;
          content.style.width = viewport.width + 'px';
          content.style.height = viewport.height + 'px';
          content.setAttribute('aria-label', pageLabel);
          return page.render({ canvasContext: content.getContext('2d'), viewport,
            transform: [size.width / viewport.width, 0, 0, size.height / viewport.height, 0, 0] });
        });
        if (!done || !dialog.open) return;
        status.textContent = '';
        view.setAttribute('aria-label', pageLabel);
        sheet.replaceChildren(content);
        view.scrollTop = view.scrollLeft = 0;
        view.setAttribute('aria-busy', 'false');
        try { sessionStorage.setItem(key, String(number)); } catch {}
        if (!counted) {
          counted = true;
          try { if (typeof onPdfOpened === 'function') onPdfOpened(material.category, material.file); } catch {}
        }
      } catch { if (dialog.open) failed(); }
    }
    function jump(n) {
      current = Number.isInteger(n) ? Math.max(1, Math.min(count, n)) : current;
      render();
    }
    controls.prev.onclick = () => jump(current - 1);
    controls.next.onclick = () => jump(current + 1);
    controls.in.onclick = () => { zoom += .25; render(); };
    controls.out.onclick = () => { zoom -= .25; render(); };
    controls.fit.onclick = () => { zoom = 1; render(); };
    controls.text.onclick = () => { textMode = !textMode; zoom = 1; render(); };
    controls.close.onclick = () => dialog.close();
    input.onchange = () => jump(input.valueAsNumber);
    input.onfocus = () => input.select();
    dialog.onkeydown = event => {
      if (event.target === input) {
        if (event.key === 'Enter') view.focus();
        return;
      }
      if (!count || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') controls.prev.click();
      else if (event.key === 'ArrowRight') controls.next.click();
      else return;
      event.preventDefault();
    };
    function resize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (width !== view.clientWidth) render(); }, 150);
    }
    function leave() { dialog.close(); }
    dialog.onclose = () => {
      clearTimeout(timeout);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hashchange', leave);
      window.removeEventListener('pagehide', leave);
      doc?.close().catch(() => {});
      clearSheet();
      dialog.remove();
    };
    document.body.append(dialog);
    update();
    dialog.showModal();
    window.addEventListener('resize', resize);
    window.addEventListener('hashchange', leave);
    window.addEventListener('pagehide', leave);
    status.textContent = t('readerLoading');
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      doc = session(pdfjsLib.getDocument({ url:material.url, isEvalSupported:false, disableAutoFetch:true,
        disableStream:true, rangeChunkSize:131072 }));
      timeout = setTimeout(() => { doc.close().catch(() => {}); failed(); }, 45000);
      const pdf = await doc.ready;
      clearTimeout(timeout);
      if (!dialog.open) return;
      count = pdf.numPages;
      let saved;
      try { saved = Number(sessionStorage.getItem(key)); } catch {}
      jump(saved);
    } catch {
      clearTimeout(timeout);
      if (dialog.open) failed();
    }
  }
  U.reader = { open, session, canvasSize };
})(window.UNEC);
