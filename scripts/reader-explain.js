(function (U) {
  'use strict';
  U.attachReaderExplanation = (reader, material, signal, jump) => {
    if (material.kind !== 'pdf' || !window.UNEC_READER_PILOT?.includes(material.file) ||
        !U.getIndex().some(m => m.kind === 'pdf' && m.file === material.file && m.url === material.url)) return;

    const { tr, esc, ic } = U;
    const action = document.createElement('button');
    action.className = 'reader-explain-action';
    action.type = 'button';
    action.disabled = true;
    action.textContent = tr('explainHint');
    reader.querySelector('.reader-footer').prepend(action);
    let selected;
    document.addEventListener('selectionchange', () => {
      const selection = document.getSelection();
      selected = null;
      action.disabled = true;
      action.textContent = tr('explainHint');
      if (!reader.classList.contains('is-text') || !selection?.rangeCount || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      const start = range.startContainer;
      const block = (start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement)?.closest('.reader-text');
      if (!block || !reader.contains(block) || !block.contains(range.endContainer)) return;
      const excerpt = range.toString().trim();
      if (excerpt.replace(/[\s\u00ad]/g, '').length < 5 || excerpt.length > 1200) {
        action.textContent = tr('explainLength');
        return;
      }
      selected = { excerpt, page: Number(block.closest('.reader-page').dataset.page) };
      action.disabled = false;
      action.textContent = tr('explainAction') + ' · ' + tr('readerPage') + ' ' + selected.page;
    }, { signal });
    action.onmousedown = e => e.preventDefault();
    action.onclick = () => {
      if (!selected) return;
      const { excerpt, page } = selected;
      const panel = document.createElement('dialog');
      panel.className = 'reader-explanation';
      panel.setAttribute('aria-labelledby', 'explainTitle');
      panel.innerHTML = `<header><h2 id="explainTitle">${esc(tr('explainAction'))}</h2>
        <button type="button" aria-label="${esc(tr('hubClose'))}">${ic('x')}</button></header>
        <blockquote></blockquote><p role="status"></p>
        <button type="button" class="explain-submit">${esc(tr('explainSend'))}</button>`;
      const submit = panel.querySelector('.explain-submit');
      const message = panel.querySelector('p');
      const preview = panel.querySelector('blockquote');
      preview.textContent = excerpt;
      message.textContent = tr('explainPrivacy');
      panel.querySelector('header button').onclick = () => panel.close();
      const request = new AbortController();
      const close = () => panel.close();
      signal.addEventListener('abort', close, { once: true });
      panel.onclose = () => {
        request.abort();
        signal.removeEventListener('abort', close);
        panel.remove();
      };
      const user = typeof getCurrentUser === 'function' && getCurrentUser();
      if (!user) {
        message.textContent = tr('explainLogin');
        submit.hidden = true;
      }
      submit.onclick = async () => {
        if (!user || submit.disabled || getCurrentUser()?.uid !== user.uid) return;
        submit.disabled = true;
        message.textContent = tr('explainLoading');
        try {
          const idToken = await user.getIdToken();
          if (signal.aborted || !panel.open || getCurrentUser()?.uid !== user.uid) return;
          const response = await fetch(BACKEND_URL + '/api/ask', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            signal: request.signal,
            body: JSON.stringify({ action: 'reader-explain', idToken, file: material.file, page, excerpt,
              lang: typeof lang !== 'undefined' && lang === 'en' ? 'en' : 'az' })
          });
          const data = await response.json();
          if (signal.aborted || !panel.open || getCurrentUser()?.uid !== user.uid) return;
          if (data.error === 'quota_exceeded') {
            message.textContent = tr('aiLimitReached').replaceAll('{n}', data.usage.dailyLimit);
          } else if (data.error === 'too_fast') {
            message.textContent = tr('explainWait');
            submit.disabled = false;
            return;
          } else if (response.status === 401) {
            message.textContent = tr('explainLogin');
          } else if (response.status === 422 || data.unsupported) {
            message.textContent = tr('explainUnsupported');
          } else {
            if (!response.ok || data.source?.file !== material.file || data.source.page !== page ||
                !data.reply || !data.quote || !excerpt.includes(data.quote)) throw new Error('invalid_explanation');
            preview.textContent = data.quote;
            message.textContent = data.reply;
            const source = document.createElement('button');
            source.className = 'explain-source';
            source.textContent = material.name + ' · ' + tr('readerPage') + ' ' + page;
            source.onclick = () => { panel.close(); jump(page); };
            panel.append(source);
          }
          submit.hidden = true;
        } catch {
          message.textContent = tr('aiConnError');
          submit.disabled = false;
        }
      };
      reader.append(panel);
      panel.showModal();
    };
  };
})(window.UNEC);
