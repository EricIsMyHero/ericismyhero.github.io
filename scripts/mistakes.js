// Only public catalogue references are persisted. Practice never submits a graded attempt.
(function (root) {
  'use strict';
  const L = root.UNECLearning;
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Baku'}).format(new Date());
  function after(days, date = today()) {
    const d = new Date(date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  // Detect a changed question even when its file name and upload date were reused.
  // This is only a content comparison, independent of option order.
  function questionCode(q) {
    const text = JSON.stringify([q.question, [...q.options].sort(), q.options[q.answer]]);
    let code = 0;
    for (let i = 0; i < text.length; i++) code = (Math.imul(31, code) + text.charCodeAt(i)) | 0;
    return code;
  }
  function collect(rows, state, source, parser) {
    if (!source || !source.url.startsWith('https://') || source.url !== state.selectedFile ||
        source.subject !== state.selectedSubject || !state.resultId) return rows;
    const index = new Map(rows.map(row => [row.id, row]));
    state.currentQuiz.forEach((q, i) => {
      const ref = q.sources?.find(s => s.url === source.url);
      if (!ref || !Number.isInteger(ref.number) || !Number.isInteger(ref.page)) return;
      const version = L.version(source);
      const code = questionCode(q);
      const id = JSON.stringify([version, parser, ref.page, ref.number, code]);
      const previous = index.get(id);
      if (previous?.attempt === state.resultId || state.userAnswers[i] === q.answer) return;
      index.set(id, { id, version, parser, code, subject:source.subject, file:source.file,
        number:ref.number, page:ref.page, attempt:state.resultId,
        kind:state.userAnswers[i] === null ? 'skip' : 'wrong',
        stage:0, due:after(1), mastered:false });
    });
    return [...index.values()];
  }
  function review(row, correct) {
    const stage = correct ? Math.min(row.stage + 1, 3) : 0;
    return {...row, stage, mastered:stage === 3, due:after([1,3,7,7][stage])};
  }
  function filter(rows, subject, kind) {
    return rows.filter(r => (!subject || r.subject === subject) &&
      (kind === 'known' ? r.mastered : !r.mastered &&
        (!kind || (kind === 'due' ? r.due <= today() : r.kind === kind))))
      .sort((a,b) => a.due.localeCompare(b.due));
  }
  if (typeof module !== 'undefined') { module.exports = { collect, review, after, filter, questionCode }; return; }

  const box = document.getElementById('mistake-book');
  const notice = document.getElementById('mistake-notice');
  const tr = (az, en) => lang === 'en' ? en : az;
  const esc = value => UNEC.esc(String(value));
  const parser = UNECTestBank.VERSION;
  let uid, rows = [], subject = '', kind = '', generation = 0;
  const sources = name => UNECTests.sources(name).filter(s => s.url.startsWith('https://'));
  const sourceFor = r => sources(r.subject).find(s => L.version(s) === r.version && r.parser === parser);
  const failure = () => tr('Yaddaşda yer yoxdur və ya yaddaş bağlıdır. Dəyişiklik saxlanılmadı.', 'Storage is full or unavailable. Changes were not saved.');
  function save(next) {
    if (!uid || !L.write('mistakes', uid, next)) return false;
    rows = next;
    return true;
  }
  function reset() {
    uid = L.owner();
    rows = uid ? L.read('mistakes', uid).filter(r => typeof r.due === 'string' && Number.isInteger(r.page)) : [];
    subject = kind = '';
    notice.textContent = '';
    box.open = false;
    render();
  }
  function record(state) {
    notice.textContent = '';
    if (!uid || state.ownerUid !== uid || uid !== L.owner()) return;
    const source = sources(state.selectedSubject).find(s => s.url === state.selectedFile);
    if (!source) return;
    const next = collect(L.read('mistakes', uid), state, source, parser);
    const count = next.filter(r => r.attempt === state.resultId).length;
    if (!count) return;
    notice.textContent = save(next)
      ? tr('Səhv dəftərinə əlavə edildi', 'Added to mistake notebook') + ': ' + count
      : failure();
    if (window.UNECFlashcards) {
      const result = window.UNECFlashcards.collect(L.read('cards',uid), state, source, questionCode, today());
      if (result.added) {
        const saved = L.write('cards',uid,result.cards);
        notice.textContent += saved ? ' · '+tr('Yeni kartlar','New cards')+' '+result.added : ' · '+failure();
      }
      if (result.skipped) notice.textContent += ' · '+tr('Kart limiti və ya uzun mətnə görə buraxılıb','Skipped due to size or card limit')+' '+result.skipped;
      if (result.added || result.skipped) {
        const open=document.createElement('button');
        open.type='button';
        open.className='btn btn--secondary btn--sm';
        open.textContent=tr('Kartları aç','Open cards');
        open.onclick=()=>UNEC.desk.open('cards',{subject:source.subject});
        notice.append(' ',open);
      }
    }
    render();
  }
  const button = (action, label) => `<button type="button" class="btn btn--secondary btn--sm" data-action="${action}">${label}</button>`;
  function render() {
    generation++;
    if (!box.open) {
      box.innerHTML = `<summary>${tr('Səhv dəftəri','Mistake notebook')} · ${rows.filter(r => !r.mastered).length}</summary>`;
      return;
    }
    const active = filter(rows, '', '');
    const items = filter(rows, subject, kind);
    const subjects = [...new Set(rows.map(r => r.subject))];
    const modes = [['',tr('Yanlış və boş','Wrong and blank')],['wrong',tr('Yanlış','Wrong')],['skip',tr('Boş','Blank')],
      ['due',tr('Təkrar vaxtıdır','Due')],['known',tr('Öyrəndim','Mastered')]];
    box.innerHTML = `<summary>${tr('Səhv dəftəri','Mistake notebook')} · ${active.length}</summary>
      <p class="wp-muted">${tr('Hesabla sinxronlaşdırılır. Yalnız yeni, açıq Elektron-Test sualları. Təkrar pulsuzdur, XP vermir.','New public MCQ mistakes sync with your account. Review is free and earns no XP.')}</p>
      <div class="wp-actions">
        <select data-subject aria-label="${tr('Fənn','Subject')}"><option value="">${tr('Bütün fənlər','All subjects')}</option>
        ${subjects.map(s => `<option ${subject === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select data-kind aria-label="${tr('Vəziyyət','Status')}">${modes.map(([k,v]) => `<option value="${k}" ${kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${items.some(sourceFor) ? button('practice', tr('Qısa məşq','Quick review')) : ''}
      </div>
      <div data-practice aria-live="polite"></div>
      <div data-list>${items.map((r,i) => {
        const src = sourceFor(r);
        return `<article data-row="${i}">
          <strong>${esc(r.subject)} · №${r.number} · ${r.kind === 'skip' ? modes[2][1] : modes[1][1]}</strong>
          <p>${esc(r.file)} · ${tr('səhifə','page')} ${r.page}</p>
          <div class="wp-actions">${src ? `<a class="btn btn--secondary btn--sm" target="_blank" rel="noopener" href="${esc(src.url)}#page=${r.page}">${tr('Mənbəni aç','Open source')}</a>
            ${button('one',tr('Təkrar et','Retry'))}
            ${button('known',r.mastered ? tr('Geri qaytar','Restore') : tr('Artıq bilirəm','Mark mastered'))}`
            : tr('Mənbə yenilənib və ya silinib','Source changed or removed')}
            ${button('remove',tr('Sil','Delete'))}</div>
          ${!r.mastered && src ? `<label>${tr('Növbəti təkrar','Next review')} <input type="date" value="${esc(r.due)}"></label>` : ''}
        </article>`;
      }).join('') || `<p>${tr('Bu seçimdə sual yoxdur.','No questions in this selection.')}</p>`}</div>`;
    const rowOf = el => items[el.closest('[data-row]')?.dataset.row];
    box.onchange = e => {
      if (e.target.matches('[data-kind]')) kind = e.target.value;
      else if (e.target.matches('[data-subject]')) subject = e.target.value;
      else if (e.target.type === 'date' && e.target.value) {
        const row = rowOf(e.target);
        change(row, {...row, due:e.target.value});
      }
      render();
    };
    box.onclick = e => {
      const action = e.target.dataset.action;
      if (!action) return;
      if (action === 'close') { render(); return; }
      const row = rowOf(e.target);
      if (action === 'practice') return practice(items.filter(sourceFor).slice(0,10));
      if (action === 'one') return practice([row]);
      if (action === 'known') change(row, {...row, mastered:!row.mastered, stage:0, due:today()});
      if (action === 'remove') change(row, null);
      if (!rows.some(r => r.subject === subject)) subject = '';
      render();
    };
  }
  function change(row, replacement) {
    const next = rows.flatMap(r => r.id !== row.id ? [r] : replacement ? [replacement] : []);
    if (save(next)) return true;
    alert(failure());
    return false;
  }
  async function practice(queue, index = 0) {
    const token = ++generation;
    const row = queue[index], source = sourceFor(row);
    if (uid !== L.owner() || !source) { reset(); return; }
    const area = box.querySelector('[data-practice]');
    box.querySelector('[data-list]').hidden = true;
    area.innerHTML = button('close',tr('Bağla','Close')) + '<p>…</p>';
    const q = await UNECTests.reviewQuestion(source, row.number, row.page, q => questionCode(q) === row.code).catch(() => null);
    if (token !== generation || uid !== L.owner()) return;
    if (!q) {
      area.querySelector('p').textContent = tr('Sual dəyişib və ya açılmadı. Mənbəni və bağlantını yoxla.', 'Question changed or unavailable. Check the source and connection.');
      return;
    }
    area.innerHTML = `<p>${index + 1} / ${queue.length} · ${esc(row.subject)} · №${row.number}</p>
      <a href="${esc(source.url)}#page=${row.page}" target="_blank" rel="noopener">${tr('Mənbəni aç', 'Open source')} · ${row.page}</a>
      <p><strong>${esc(q.question)}</strong></p>
      ${sampleQuestions(q.options.map((_, i) => i), q.options.length).map(i =>
        `<button type="button" class="btn btn--secondary" data-answer="${i}">${esc(q.options[i])}</button>`).join('')}
      <p role="status"></p>
      ${button('close',tr('Bağla','Close'))}`;
    area.querySelector('button').focus();
    area.onclick = event => {
      if (event.target.dataset.action === 'card') {
        event.stopPropagation();
        if (token === generation && uid === L.owner()) UNEC.desk.open('cards',{draft:{subject:row.subject,front:q.question, back:q.options[q.answer]}});
        return;
      }
      if (event.target.dataset.answer === undefined || token !== generation) return;
      const correct = Number(event.target.dataset.answer) === q.answer;
      const result = review(row, correct);
      if (!change(row, result)) return;
      area.querySelectorAll('[data-answer]').forEach(b => { b.disabled = true; });
      area.querySelector('[role=status]').textContent =
        (correct ? tr('Düzdür!','Correct!') : tr('Düzgün cavab: ','Correct answer: ') + q.options[q.answer]) +
        ' · ' + (result.mastered ? tr('Öyrəndim','Mastered') : tr('Növbəti təkrar: ','Next review: ') + result.due);
      area.insertAdjacentHTML('beforeend',button('card',tr('Kart yarat','Make card')));
      if (index + 1 < queue.length) {
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn btn--primary';
        next.textContent = tr('Növbəti','Next');
        next.onclick = () => practice(queue, index + 1);
        area.append(next);
      }
    };
  }
  root.UNECMistakes = { questionCode, record, open(name) {
    subject = name;
    kind = '';
    box.open = true;
    render();
    box.scrollIntoView({block:'center'});
  } };
  window.addEventListener('unec:studychange', e => { if (e.detail.keys.includes('mistakes')) reset(); });
  window.addEventListener('unec:ownerchange', reset);
  window.addEventListener('unec:authchange', () => { if (uid !== L.owner()) reset(); });
  window.addEventListener('unec:langchange', render);
  window.addEventListener('storage', event => {
    if (event.key === L.key('mistakes', uid)) reset();
  });
  box.ontoggle = render;
  reset();
})(typeof window === 'undefined' ? globalThis : window);
