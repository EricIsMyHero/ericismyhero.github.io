(() => {
  'use strict';
  const start = document.getElementById('lecture-start');
  start.onclick = () => {
    const user = getCurrentUser();
    if (!user) return;
    const en = typeof lang !== 'undefined' && lang === 'en';
    const t = (az, english) => en ? english : az;
    const panel = document.createElement('dialog');
    panel.className = 'lecture-quiz';
    panel.setAttribute('aria-labelledby', 'lecture-title');
    panel.innerHTML = `<header><h2 id="lecture-title">${t('Mühazirədən sınaq','Lecture quiz')}</h2>
      <button class="icon-btn" aria-label="${t('Bağla','Close')}"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></header>
      <section></section>`;
    document.body.append(panel);
    const box = panel.querySelector('section');
    const session = new AbortController();
    const current = () => panel.open && getCurrentUser()?.uid === user.uid;
    const close = () => panel.close();
    panel.querySelector('button').onclick = close;
    for (const event of ['unec:routechange','unec:ownerchange','unec:authchange']) {
      window.addEventListener(event, () => {
        if (event === 'unec:routechange' || !current()) close();
      }, { signal: session.signal });
    }
    let task;
    panel.onclose = () => {
      session.abort();
      task?.destroy().catch(() => {});
      panel.remove();
    };

    function setup() {
      box.innerHTML = `<fieldset>
        <label>${t('Mühazirə PDF-i · 20 MB-a qədər','Lecture PDF · up to 20 MB')}
          <span class="lecture-file"><span>${t('PDF seç','Choose PDF')}</span><input type="file" accept=".pdf,application/pdf"></span></label>
        <label>${t('Başlanğıc səhifəsi · ən çox 5 səhifə','Starting page · up to 5 pages')}
          <input type="number" min="1" step="1" value="1"></label>
        <button class="btn btn--secondary" disabled>${t('Mətni çıxar','Extract text')}</button>
        <label>${t('Göndəriləcək mətn · 300–6000 simvol','Text to send · 300–6000 characters')}
          <textarea rows="4" maxlength="6000" placeholder="${t('PDF-dən çıxar və ya mətni bura yapışdır','Extract from PDF or paste text here')}"></textarea></label>
        <p>${t('Yalnız bu mətn suallar hazırlananda Groq-a göndərilir. Şəxsi məlumatları sil. 1 AI sorğusu istifadə olunur.','Only this text is sent to Groq when generating questions. Remove personal data. Uses 1 AI request.')}</p>
        <button class="btn btn--primary" disabled>${t('3 sual hazırla','Generate 3 questions')}</button>
        </fieldset><p role="status"></p>`;
      const [file, page] = box.querySelectorAll('input');
      const [read, generate] = box.querySelectorAll('button');
      const editor = box.querySelector('textarea');
      const status = box.querySelector('p[role]');
      const fields = box.querySelector('fieldset');
      editor.oninput = () => {
        const length = editor.value.replace(/\s+/g,' ').trim().length;
        generate.disabled = length < 300 || editor.value.length > 6000;
        status.textContent = length + ' / 6000';
      };
      file.onchange = () => {
        file.previousElementSibling.textContent = file.files[0]?.name || t('PDF seç','Choose PDF');
        page.oninput();
      };
      page.oninput = () => {
        editor.value = '';
        generate.disabled = true;
        status.textContent = "";
        read.disabled = !file.files.length || !page.value || !page.validity.valid;
      };
      read.onclick = async () => {
        const pdf = file.files[0];
        if (pdf.size > 20 * 1024 * 1024) {
          status.textContent = t('Fayl 20 MB-dan böyükdür.','File exceeds 20 MB.');
          return;
        }
        fields.disabled = true;
        status.textContent = t('Mətn çıxarılır…','Extracting text…');
        let timer;
        try {
          const library = await _loadPdfLibrary();
          const data = await pdf.arrayBuffer();
          if (!current()) return;
          task = library.getDocument({ data, isEvalSupported: false });
          timer = setTimeout(() => task.destroy(), 30000);
          const doc = await task.promise;
          const first = page.valueAsNumber;
          if (first > doc.numPages) {
            status.textContent = t('Son səhifə ','Last page ') + doc.numPages;
            return;
          }
          let text = '';
          for (let i = first; i <= Math.min(first + 4, doc.numPages) && text.length < 6000; i++) {
            const sheet = await doc.getPage(i);
            const content = await sheet.getTextContent();
            text += content.items.map(item => item.str).join(' ') + '\n';
            sheet.cleanup();
          }
          editor.value = text.trim().slice(0,6000);
          editor.oninput();
          if (generate.disabled) status.textContent = t('Mətn azdır. Başqa səhifə seç və ya mətni yapışdır.','Too little text. Try another page or paste text.');
        } catch {
          status.textContent = t('PDF oxunmadı. Mətni yapışdıra bilərsən.','Could not read PDF. You can paste text.');
        } finally {
          clearTimeout(timer);
          await task?.destroy().catch(() => {});
          task = null;
          fields.disabled = false;
        }
      };
      generate.onclick = async () => {
        fields.disabled = true;
        status.textContent = t('Suallar hazırlanır…','Generating questions…');
        try {
          const idToken = await user.getIdToken();
          if (!current()) return;
          const response = await fetch(BACKEND_URL + '/api/ask', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: session.signal,
            body: JSON.stringify({ action: 'lecture-quiz', excerpt: editor.value, idToken, lang: en ? 'en' : 'az' })
          });
          const data = await response.json();
          if (!current()) return;
          if (data.error === 'quota_exceeded') status.textContent = t('Gündəlik AI limiti bitib.','Daily AI limit reached.');
          else if (data.error === 'too_fast') status.textContent = t('Bir neçə saniyə gözlə.','Wait a few seconds.');
          else if (response.ok && data.questions?.length === 3) play(data.questions);
          else throw Error();
        } catch {
          status.textContent = t('Suallar hazırlanmadı. Mətni yoxla və yenidən cəhd et.','Could not generate questions. Check the text and try again.');
        } finally { fields.disabled = false; }
      };
    }

    function play(questions, index = 0, score = 0) {
      const row = questions[index];
      box.replaceChildren();
      function add(tag, label, cls = '') {
        const el = document.createElement(tag);
        el.className = cls;
        el.textContent = label;
        box.append(el);
        return el;
      }
      add('p', t('Məşq · AI cavabını mənbə ilə yoxla','Practice · Check the AI answer against the source'));
      const title = add('h3', (index + 1) + ' / 3 · ' + row.question);
      title.tabIndex = -1;
      title.focus();
      panel.scrollTop = 0;
      const choices = row.options.map((option, i) => {
        const button = add('button', 'ABCDE'[i] + '. ' + option, 'choice');
        button.onclick = () => {
          for (const choice of choices) choice.disabled = true;
          choices[row.correct].dataset.right = '';
          if (i === row.correct) score++;
          else button.dataset.wrong = '';
          const result = add('strong', i === row.correct ? t('Düzdür','Correct') :
            t('Düzgün cavab — ','Correct answer — ') + 'ABCDE'[row.correct]);
          result.tabIndex = -1;
          add('blockquote', row.quote);
          if (index < 2) {
            add('button', t('Növbəti sual','Next question'), 'btn btn--primary').onclick = () => play(questions, index + 1, score);
          } else {
            add('h3', t('Nəticə · ','Score · ') + score + ' / 3');
            add('button', t('Təkrar işlə','Try again'), 'btn btn--primary').onclick = () => play(questions);
            add('button', t('Yeni mətn seç','Choose new text'), 'btn btn--secondary').onclick = setup;
          }
          result.focus();
          panel.scrollTop = panel.scrollHeight;
        };
        return button;
      });
    }
    setup();
    panel.showModal();
  };
})();
