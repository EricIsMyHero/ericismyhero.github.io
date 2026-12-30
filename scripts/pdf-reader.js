// The reader uses explicit public downloads when available. Reading alone never saves a PDF.
(function (U) {
  'use strict';

  function canvasSize(width, height, pixelRatio) {
    const ratio = Math.min(pixelRatio, 4096 / Math.max(width, height), Math.sqrt(4194304 / (width * height)));
    return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
  }

  // PDF.js may finish a page request after another jump or a dialog close.
  function session(loading) {
    let generation = 0, active, closed = false;
    function cancel() {
      generation++;
      active?.cancel?.();
      active = null;
    }
    return {
      cancel,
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
        cancel();
        await loading.destroy();
      }
    };
  }

  // Keep page slots for scrolling, but only retain bitmaps for visible pages
  // and one neighbor. Use actual offsets for mixed formats and reflowed text.
  function pageAt(count, offset, point) {
    let low = 1, high = count;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (offset(middle) <= point) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  function renderWindow(count, first, last, current, direction = 1) {
    const result = [current];
    for (let n = first; n <= last; n++) if (n !== current) result.push(n);
    const ahead = direction > 0 ? last + 1 : first - 1;
    const behind = direction > 0 ? first - 1 : last + 1;
    const neighbor = ahead >= 1 && ahead <= count ? ahead : behind;
    if (neighbor >= 1 && neighbor <= count && neighbor !== current) result.push(neighbor);
    return result;
  }

  function searchExpression(value) {
    const pattern = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/[iİıI]/g, '[iİıI]').replace(/\s+/g, '\\s+');
    return new RegExp(pattern, 'giu');
  }

  function createDialog(material) {
    const { ic, esc } = U;
    const label = key => esc(t(key));
    const button = (id, icon, key, caption = '') =>
      `<button type="button" data-control="${id}" aria-label="${label(key)}" title="${label(key)}">${icon ? ic(icon) : ''}${caption}</button>`;
    const dialog = document.createElement('dialog');
    dialog.className = 'pdf-reader';
    dialog.setAttribute('aria-labelledby', 'reader-title');
    const bookmarks = typeof lang !== 'undefined' && lang === 'en' ? 'Bookmarks' : 'Əlfəcinlər';
    dialog.innerHTML = `
      <div class="reader-head">
        <div class="reader-document">
          <form method="dialog"><button type="submit" data-control="close" title="${label('readerClose')}" aria-label="${label('readerClose')}">${ic('arrow-left')}</button></form>
          <h2 id="reader-title" class="sr-only">${esc(material.name)}</h2>
        </div>
        <div class="reader-direction" role="group" aria-label="${label('readerDirection')}">
          ${button('vertical','reader-vertical','readerVertical')}
          ${button('horizontal','reader-horizontal','readerHorizontal')}
        </div>
        <div class="reader-tools">
          ${button('search','search','readerFind')}
          ${button('text',null,'readerText','<b aria-hidden="true">Aa</b>')}
          ${button('rotate','rotate','readerRotate')}
          <a href="${esc(material.url)}" target="_blank" rel="noopener noreferrer" title="${label('appOpen')}" aria-label="${label('appOpen')}">${ic('external-link')}</a>
        </div>
      </div>
      <form class="reader-find" hidden>
        <div>
          <input type="search" maxlength="120" placeholder="${label('readerFind')}" aria-label="${label('readerFind')}">
          <button type="submit" aria-label="${label('readerFind')}">${ic('search')}</button>
          ${button('stop',null,'readerStop',label('readerStop'))}
          ${button('dismiss','x','btnClose')}
        </div>
        <output></output>
        <nav aria-label="${label('readerMatches')}"></nav>
      </form>
      <div class="reader-view" tabindex="0" role="region" aria-label="${label('readerPage')}">
        <p class="reader-status" role="status">${label('readerLoading')}</p>
        <div class="reader-sheet"></div>
      </div>
      <div class="reader-footer">
        <input class="reader-seek" type="range" min="1" value="1" step="1" aria-label="${label('readerSeek')}">
        <div class="reader-bar">
          <button class="reader-mark" type="button" data-control="bookmark" aria-label="${bookmarks}" title="${bookmarks}">${ic('bookmark')}<span>${bookmarks}</span></button>
          <div class="reader-navigation">
            ${button('prev','chevron-left','readerPrev')}
            <input type="number" min="1" step="1" inputmode="numeric" enterkeyhint="go" aria-label="${label('readerPage')}">
            <span class="reader-total"></span>
            ${button('next','chevron-right','readerNext')}
          </div>
          <div class="reader-zoom">
            ${button('out','minus','readerZoomOut')}
            ${button('fit',null,'readerFit','100%')}
            ${button('in','plus','readerZoomIn')}
            ${button('size','fit-page','readerFitPage')}
          </div>
        </div>
        <span class="sr-only" aria-live="polite" aria-atomic="true"></span>
      </div>`;
    return dialog;
  }

  async function open(material, restart = false, copy = null, targetPage = null) {
    if (copy) material = {...material,addedAt:JSON.parse(copy.version)[1],name:copy.name};
    if (!window.HTMLDialogElement?.prototype.showModal) {
      openFileUrl(material.url);
      return;
    }
    if (document.querySelector('.pdf-reader[open]')) return;
    const dialog = createDialog(material);
    const find = selector => dialog.querySelector(selector);
    const controls = Object.fromEntries([...dialog.querySelectorAll('[data-control]')].map(el => [el.dataset.control, el]));
    const input = find('input[type=number]'), seek = find('.reader-seek');
    const view = find('.reader-view'), sheet = find('.reader-sheet'), status = find('[role=status]');
    const owner = UNECLearning.owner();
    let fingerprint, lastSaved;
    const slots = [], drawn = new Set(), measured = new Set();
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const nativeScrollEnd = 'onscrollend' in view;
    let doc, count = 0, current = 1, zoom = 1, rotation = 0, textMode = false;
    let horizontal = U.LS.get('unec-reader-direction') === 'horizontal';
    let fitPage = horizontal, aspect = 1 / Math.SQRT2, width, height;
    let drawing = 0, frame, seekFrame, resizeTimer, timeout, counted = false, layout, pinned;
    let moving = false, scrolling = false, settleTimer, travel = 1;
    const slot = n => slots[n - 1];
    const offset = n => horizontal ? slot(n).offsetLeft : slot(n).offsetTop;
    const position = () => horizontal ? view.scrollLeft : view.scrollTop;
    const pageLabel = n => t('readerPage') + ' ' + n + ' / ' + count;
    const clamp = n => Math.max(1, Math.min(count, n));

    function update() {
      if (document.activeElement !== input) input.value = current;
      input.max = seek.max = count || 1;
      seek.value = current;
      seek.style.setProperty('--progress', (count > 1 ? (current - 1) / (count - 1) * 100 : 0) + '%');
      seek.setAttribute('aria-valuetext', pageLabel(current));
      find('.reader-total').textContent = '/ ' + (count || '…');
      seek.disabled = count < 2;
      input.disabled = controls.bookmark.disabled = controls.search.disabled = controls.text.disabled = !count;
      controls.prev.disabled = current <= 1;
      controls.next.disabled = current >= count;
      controls.rotate.disabled = controls.size.disabled = !count || textMode;
      controls.out.disabled = !count || zoom <= .5;
      controls.in.disabled = !count || zoom >= 3;
      controls.fit.disabled = !count;
      controls.fit.textContent = Math.round(zoom * 100) + '%';
      controls.text.setAttribute('aria-pressed', String(textMode));
      controls.vertical.setAttribute('aria-pressed', String(!horizontal));
      controls.horizontal.setAttribute('aria-pressed', String(horizontal));
      const fitKey = fitPage ? 'readerFit' : 'readerFitPage';
      controls.size.title = t(fitKey);
      controls.size.setAttribute('aria-label', t(fitKey));
      controls.size.querySelector('use').setAttribute('href', fitPage ? '#i-fit-width' : '#i-fit-page');
      view.setAttribute('aria-label', pageLabel(current));
      view.setAttribute('aria-busy', String(!drawn.has(current)));
      if (count) find('.sr-only').textContent = pageLabel(current);
    }

    // Keep the visible page fixed as a preceding placeholder acquires its
    // measured height (scans, landscape sheets and text have different sizes).
    function anchor(n, change) {
      const before = !horizontal && n < current ? offset(current) : null;
      change();
      if (before !== null) {
        const delta = offset(current) - before;
        if (delta) {
          view.scrollTop = moving ? offset(current) : view.scrollTop + delta;
          if (pinned != null) pinned = view.scrollTop;
        }
      }
    }

    function release(n) {
      const paper = slot(n).firstElementChild;
      const canvas = paper.querySelector('canvas');
      if (canvas) canvas.width = canvas.height = 0;
      if (paper.querySelector('.reader-text')) {
        paper.style.height = paper.offsetHeight + 'px';
        measured.add(n);
      }
      paper.replaceChildren();
      drawn.delete(n);
    }

    function paint(page, n, content) {
      const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
      const paper = slot(n).firstElementChild;
      if (textMode) {
        content.className = 'reader-text';
        return { promise: page.getTextContent().then(({ items }) => {
          const lines = _rebuildPageLines(items, page.getViewport({scale:1}).width, layout);
          if (lines.length) highlight(content, lines.join('\n'));
          else content.textContent = t('readerNoText');
        }) };
      }
      const ratio = base.width / base.height;
      if (ratio !== (rotation % 180 ? 1 / aspect : aspect)) {
        anchor(n, () => { paper.style.aspectRatio = String(ratio); });
        measured.add(n);
      }
      const viewport = page.getViewport({ scale: paper.clientWidth / base.width, rotation: base.rotation });
      const size = canvasSize(viewport.width, viewport.height, window.devicePixelRatio || 1);
      content.width = size.width;
      content.height = size.height;
      content.setAttribute('aria-label', pageLabel(n));
      return page.render({ canvasContext: content.getContext('2d', { alpha: false }), viewport,
        transform: [size.width / viewport.width, 0, 0, size.height / viewport.height, 0, 0] });
    }

    function remember() {
      if (!drawn.has(current) || slot(current).querySelector('.reader-failure')) return;
      if (lastSaved !== current && UNECLearning.remember(owner, material, current, fingerprint)) lastSaved = current;
      if (!counted) {
        counted = true;
        try { if (typeof onPdfOpened === 'function') onPdfOpened(material.category, material.file); } catch {}
      }
    }

    async function draw(n) {
      drawing = n;
      const paper = slot(n).firstElementChild;
      paper.setAttribute('aria-busy', 'true');
      let content = document.createElement(textMode ? 'div' : 'canvas');
      function discard() {
        if (content instanceof HTMLCanvasElement) content.width = content.height = 0;
      }
      try {
        if (!await doc.show(n, page => paint(page, n, content)) || !dialog.open) {
          discard();
          return;
        }
      } catch {
        discard();
        if (!dialog.open) return;
        content = document.createElement('div');
        content.className = 'reader-failure';
        content.textContent = t('readerError');
        const retry = document.createElement('button');
        retry.textContent = t('readerRetry');
        retry.onclick = () => { release(n); schedule(); };
        content.append(retry);
      }
      paper.removeAttribute('aria-busy');
      anchor(n, () => {
        paper.style.height = '';
        paper.replaceChildren(content);
      });
      drawn.add(n);
      if (n === current && expression) revealMatch(n);
      drawing = 0;
      if (n === current) {
        view.setAttribute('aria-busy', 'false');
        remember();
      }
      schedule();
    }

    function stop() {
      if (drawing) slot(drawing).firstElementChild.removeAttribute('aria-busy');
      doc?.cancel();
      drawing = 0;
    }

    function refresh() {
      frame = 0;
      if (!count || !dialog.open) return;
      const start = position(), extent = horizontal ? view.clientWidth : view.clientHeight;
      const first = pageAt(count, offset, start + 1);
      const last = pageAt(count, offset, start + extent - 1);
      // Intermediate scroll events must not change the destination while the
      // user presses Next several times in quick succession.
      if (moving && Math.abs(start - pinned) <= 1) moving = false;
      if (!moving && pinned != null && Math.abs(start - pinned) > 1) pinned = null;
      if (pinned == null) {
        const atEnd = !horizontal && start > 0 && start + extent >= view.scrollHeight - 1;
        const active = atEnd ? count : pageAt(count, offset, start + extent * (horizontal ? .5 : .35));
        if (current !== active) {
          travel = Math.sign(active - current);
          current = active;
          update();
          remember();
        }
      }
      const wanted = renderWindow(count, first, last, current, travel);
      for (const n of drawn) if (!wanted.includes(n)) release(n);
      // A requested page takes priority over a speculative render, even if
      // the latter is still in view during a smooth transition.
      if (drawing && (!wanted.includes(drawing) || (drawing !== current && !drawn.has(current)))) stop();
      if (drawing) return;
      const missing = wanted.find(n => !drawn.has(n) &&
        (n === current || (!moving && (!scrolling || (n >= first && n <= last)))));
      if (missing) draw(missing);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(refresh);
    }

    function settled() {
      moving = scrolling = false;
      schedule();
    }

    function jump(n, smooth = false) {
      if (!count) return;
      const target = Number.isInteger(n) ? clamp(n) : current;
      const nearby = Math.abs(target - current) === 1;
      if (target !== current) travel = Math.sign(target - current);
      current = target;
      const point = offset(current);
      moving = smooth && nearby && !moving && Math.abs(position() - point) < 2 * (horizontal ? view.clientWidth : view.clientHeight)
        && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (horizontal) slot(current).scrollTop = 0;
      pinned = Math.min(point, horizontal ? view.scrollWidth - view.clientWidth : view.scrollHeight - view.clientHeight);
      view.scrollTo({ [horizontal ? 'left' : 'top']: point, behavior: moving ? 'smooth' : 'instant' });
      update();
      remember();
      // Fetch the target immediately. Batch measurements of the rest of the
      // viewport in the next frame, after the navigation controls update.
      if (drawing !== current && !drawn.has(current)) {
        if (drawing) stop();
        if (!nearby) for (const page of drawn) release(page);
        draw(current);
      }
      schedule();
    }

    // Save the relative reading position before changing the dimensions.
    function arrange({ direction = horizontal, scale = zoom, text = textMode, turn = rotation, fit = fitPage } = {}) {
      if (!count) return;
      const row = slot(current);
      const top = horizontal ? row.scrollTop : view.scrollTop - row.offsetTop;
      moving = false;
      const fraction = Math.max(0, top) / Math.max(1, row.scrollHeight);
      const center = (view.scrollLeft + view.clientWidth / 2 - (horizontal ? row.offsetLeft : 0)) / row.offsetWidth;
      stop();
      for (const n of drawn) release(n);
      horizontal = direction;
      textMode = text;
      zoom = Math.max(.5, Math.min(3, scale));
      fitPage = fit;
      rotation = turn;
      dialog.classList.toggle('is-horizontal', horizontal);
      dialog.classList.toggle('is-text', textMode);
      width = view.clientWidth;
      height = view.clientHeight;
      const gutter = width < 640 ? 10 : 20;
      const ratio = rotation % 180 ? 1 / aspect : aspect;
      const pageWidth = Math.min(980, width - 2 * gutter);
      const style = getComputedStyle(view);
      const visibleHeight = height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const base = fitPage ? Math.min(pageWidth, (visibleHeight - 24) * ratio) : pageWidth;
      sheet.style.setProperty('--paper-width', Math.max(1, Math.floor(base * zoom)) + 'px');
      sheet.style.setProperty('--page-ratio', String(ratio));
      sheet.style.setProperty('--font-size', zoom + 'rem');
      sheet.style.setProperty('--gutter', gutter + 'px');
      // Uniform pages use inherited CSS dimensions. Only mixed-format or
      // previously measured text pages have a per-page size to reset.
      for (const n of measured) slot(n).firstElementChild.removeAttribute('style');
      measured.clear();
      const left = (horizontal ? row.offsetLeft : 0) + Math.max(0, center * row.offsetWidth - view.clientWidth / 2);
      view.scrollTo({ left, top: horizontal ? 0 : row.offsetTop + fraction * row.scrollHeight, behavior: 'instant' });
      if (horizontal) row.scrollTop = fraction * row.scrollHeight;
      pinned = position();
      update();
      schedule();
    }

    function switchDirection(direction) {
      if (direction === horizontal) return;
      U.LS.set('unec-reader-direction', direction ? 'horizontal' : 'vertical');
      if (count) arrange({ direction, fit: direction });
      else { horizontal = fitPage = direction; update(); }
    }
    controls.vertical.onclick = () => switchDirection(false);
    controls.horizontal.onclick = () => switchDirection(true);
    controls.bookmark.onclick = () => U.desk.open('bookmarks',{reader:dialog,material,page:current,jump});
    controls.prev.onclick = () => jump(current - 1, true);
    controls.next.onclick = () => jump(current + 1, true);
    controls.in.onclick = () => arrange({ scale: zoom + .25 });
    controls.out.onclick = () => arrange({ scale: zoom - .25 });
    controls.fit.onclick = () => arrange({ scale: 1, fit: false });
    controls.size.onclick = () => arrange({ scale: 1, fit: !fitPage });
    controls.rotate.onclick = () => arrange({ turn: (rotation + 90) % 360 });
    const bar = find('.reader-find'), term = bar.querySelector('input');
    const message = bar.querySelector('output'), pages = bar.querySelector('nav');
    let generation = 0, expression, restoreCanvas = false;
    function revealMatch(n) {
      const mark = slot(n).querySelector('mark');
      if (!mark) return;
      mark.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      pinned = position();
    }
    function highlight(element, text) {
      element.textContent = text;
      if (!expression) return;
      const fragment = document.createDocumentFragment();
      let start = 0;
      for (const match of text.matchAll(expression)) {
        const mark = document.createElement('mark');
        mark.textContent = match[0];
        fragment.append(text.slice(start, match.index), mark);
        start = match.index + match[0].length;
      }
      fragment.append(text.slice(start));
      element.replaceChildren(fragment);
    }
    function clearResults() {
      generation++;
      expression = null;
      pages.replaceChildren();
      message.textContent = '';
      controls.stop.hidden = true;
      for (const el of sheet.querySelectorAll('.reader-text')) el.textContent = el.textContent;
    }
    function toggleFind(visible) {
      bar.hidden = !visible;
      controls.search.setAttribute('aria-expanded', String(visible));
      if (visible) {
        restoreCanvas = !textMode;
        term.focus();
        term.select();
      } else {
        clearResults();
        if (restoreCanvas && textMode) controls.text.click();
        controls.search.focus();
      }
      resize();
    }
    controls.stop.hidden = true;
    controls.search.setAttribute('aria-expanded', 'false');
    controls.search.onclick = () => toggleFind(bar.hidden);
    controls.dismiss.onclick = () => toggleFind(false);
    controls.stop.onclick = () => {
      generation++;
      controls.stop.hidden = true;
      message.textContent = t('readerStopped');
    };
    term.oninput = clearResults;
    bar.onsubmit = async event => {
      event.preventDefault();
      clearResults();
      if (!term.value.trim()) return;
      const id = generation;
      expression = searchExpression(term.value);
      controls.stop.hidden = false;
      const pdf = await doc.ready;
      let readable = false, failed = false;
      for (let n = 1; n <= count; n++) {
        // Cached pages can resolve synchronously. Yield so Stop remains usable.
        if (n % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        if (id !== generation) return;
        message.textContent = n + ' / ' + count;
        let page;
        try {
          page = await pdf.getPage(n);
          if (id !== generation) return;
          const { items } = await page.getTextContent();
          if (id !== generation) return;
          const text = _rebuildPageLines(items, page.getViewport({ scale: 1 }).width, layout).join('\n');
          if (text.trim()) readable = true;
          if (text.search(expression) < 0) continue;
          const link = document.createElement('button');
          link.type = 'button';
          link.textContent = n;
          link.setAttribute('aria-label', pageLabel(n));
          link.onclick = () => {
            if (!textMode) arrange({ text: true, scale: 1 });
            jump(n);
            revealMatch(n);
          };
          pages.append(link);
          if (pages.childElementCount === 1) {
            for (const el of sheet.querySelectorAll('.reader-text')) highlight(el, el.textContent);
            link.click();
          }
        } catch { failed = true; }
        finally { page?.cleanup(); }
      }
      if (id !== generation) return;
      controls.stop.hidden = true;
      message.textContent = (failed ? t('readerPartial') + ' · ' : '') +
        (pages.childElementCount ? t('readerMatches') + ' · ' + pages.childElementCount :
          t(readable || failed ? 'readerNoMatches' : 'readerScan'));
    };
    controls.text.onclick = () => {
      if (!textMode && !layout) _loadPdfLayout().then(module => { layout = module; });
      arrange({ text: !textMode, scale: 1 });
    };
    input.onfocus = () => input.select();
    input.onchange = () => {
      jump(input.valueAsNumber);
      input.value = current;
    };
    seek.oninput = () => {
      const target = seek.valueAsNumber;
      cancelAnimationFrame(seekFrame);
      seekFrame = requestAnimationFrame(() => jump(target));
    };
    dialog.onkeydown = event => {
      if (event.isComposing || event.keyCode === 229) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && count) {
        event.preventDefault();
        if (bar.hidden) toggleFind(true);
        else term.select();
        return;
      }
      if (bar.contains(event.target)) return;
      if (event.target === input) {
        if (event.key === 'Enter') view.focus();
        return;
      }
      if (!count || event.target === seek || event.ctrlKey || event.altKey || event.metaKey) return;
      switch (event.key) {
        case 'ArrowLeft': case 'PageUp': controls.prev.click(); break;
        case 'ArrowRight': case 'PageDown': controls.next.click(); break;
        case 'Home': jump(1); break;
        case 'End': jump(count); break;
        case '+': case '=': controls.in.click(); break;
        case '-': controls.out.click(); break;
        case '0': controls.fit.click(); break;
        default: return;
      }
      event.preventDefault();
    };
    view.addEventListener('scroll', () => {
      schedule();
    }, { passive: true });
    let wheelTime = -Infinity;
    view.addEventListener('wheel', event => {
      if (!horizontal || !count || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const row = slot(current), step = Math.sign(event.deltaY);
      if (step > 0 ? row.scrollTop + row.clientHeight < row.scrollHeight - 1 : row.scrollTop > 1) return;
      event.preventDefault();
      if (event.timeStamp - wheelTime > 320 && clamp(current + step) !== current) {
        jump(current + step, true);
      }
      wheelTime = event.timeStamp;
    }, { passive: false, signal });
    function resize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (width !== view.clientWidth || height !== view.clientHeight) arrange();
      }, 120);
    }
    function leave() { dialog.close(); }
    dialog.oncancel = event => {
      if (!bar.hidden) { event.preventDefault(); toggleFind(false); }
    };
    dialog.onclose = () => {
      generation++;
      clearTimeout(timeout);
      clearTimeout(resizeTimer);
      clearTimeout(settleTimer);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(seekFrame);
      lifetime.abort();
      doc?.close().catch(() => {});
      for (const n of drawn) release(n);
      dialog.remove();
      window.dispatchEvent(new CustomEvent('unec:readingchange'));
    };
    if (!copy) U.attachReaderExplanation?.(dialog, material, signal, jump);
    document.body.append(dialog);
    update();
    dialog.showModal();
    window.addEventListener('resize', resize, { signal });
    window.addEventListener('hashchange', leave, { signal });
    window.addEventListener('pagehide', leave, { signal });
    for (const event of ['unec:authchange', 'unec:ownerchange']) window.addEventListener(event, () => {
      if (owner !== UNECLearning.owner()) leave();
    }, { signal });
    try {
      const library = await _loadPdfLibrary();
      if (!dialog.open) return;
      const stored = copy || await U.library?.copy(material);
      const source = stored ? {data:await stored.file.arrayBuffer()} : {url:material.url};
      if (!dialog.open) return;
      doc = session(library.getDocument({ ...source, isEvalSupported:false, disableAutoFetch:true,
        disableStream:true, rangeChunkSize:131072 }));
      timeout = setTimeout(() => { doc.close().catch(() => {}); status.textContent = t('readerError'); }, 45000);
      const pdf = await doc.ready;
      if (!dialog.open) return;
      fingerprint = pdf.fingerprints?.join(':') || String(pdf.numPages);
      const saved = targetPage || (restart ? 1 : UNECLearning.progress(material, fingerprint));
      current = Number.isInteger(saved) ? Math.max(1, Math.min(pdf.numPages, saved)) : 1;
      const first = await pdf.getPage(current);
      if (!dialog.open) return;
      const viewport = first.getViewport({ scale: 1 });
      aspect = viewport.width / viewport.height;
      count = pdf.numPages;
      const digits = String(count).length;
      input.style.setProperty('--page-digits', digits);
      find('.reader-bar').classList.toggle('long-count', digits > 2);
      const pages = document.createDocumentFragment();
      for (let n = 1; n <= count; n++) {
        const row = document.createElement('div');
        row.className = 'reader-page';
        row.dataset.page = n;
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', pageLabel(n));
        const paper = document.createElement('div');
        paper.className = 'reader-paper';
        row.append(paper);
        slots.push(row);
        pages.append(row);
      }
      status.hidden = true;
      sheet.append(pages);
      arrange();
    } catch {
      doc?.close().catch(() => {});
      if (dialog.open) status.textContent = t('readerError');
    } finally { clearTimeout(timeout); }
  }
  U.reader = { searchExpression, open, session, canvasSize, pageAt, renderWindow };
})(window.UNEC);
