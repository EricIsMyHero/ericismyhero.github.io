(function () {
  'use strict';
  const validId = id => typeof id === 'string' && /^[\w-]{11}$/.test(id);
  function parseLinks(text) {
    const links = text.trim().split(/\s+/);
    const ids = new Set();
    for (const link of links) {
      const url = new URL(link);
      const { hostname, pathname, searchParams } = url;
      const short = hostname === 'youtu.be';
      if (!['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password ||
          !(short || /^(?:(?:www|m|music)\.)?youtube\.com$/.test(hostname))) throw Error('host');
      const list = searchParams.get('list');
      if (links.length === 1 && (pathname === '/playlist' || pathname === '/watch' || short) && list) {
        if (!/^[\w-]{10,100}$/.test(list)) throw Error('playlist');
        return { list };
      }
      const id = short ? pathname.slice(1) : pathname === '/watch' ? searchParams.get('v')
        : pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)\/?$/)?.[1];
      if (!validId(id)) throw Error('video');
      ids.add(id);
    }
    return { ids: [...ids] };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseLinks };
    return;
  }

  const root = document.getElementById('academyRoot');
  const { esc, ic, tr } = UNEC;
  const tx = (az, en) => lang === 'en' ? en : az;
  const find = selector => root.querySelector(selector);
  const notice = message => { find('[role=status]').textContent = message; };
  const external = path => `<a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/${path}">${tx('YouTube-da aç','Open on YouTube')} ${ic('external-link')}</a>`;
  let uid, courses, course, player, timer, generation = 0;

  function save() {
    if (UNECLearning.write('academy', uid, courses)) return true;
    notice(tx('Yaddaşa yazılmadı. Cihazda boş yeri yoxla.', 'Could not save. Check available device storage.'));
    return false;
  }
  function checkpoint() {
    if (!course || !player?.getCurrentTime || uid !== UNECLearning.owner()) return;
    const lesson = course.lessons[course.index];
    if (player.getVideoData?.()?.video_id !== lesson.id) return;
    const seconds = Math.floor(player.getCurrentTime());
    if (seconds > 0 && !lesson.done && seconds !== lesson.seconds) {
      lesson.seconds = seconds;
      save();
    }
  }
  function stop() {
    generation++;
    clearInterval(timer);
    checkpoint();
    player?.destroy?.();
    player = null;
  }

  // Load the official player only after the student initiates an import or playback.
  function openPlayer({ list, draft, lesson }) {
    stop();
    const token = generation;
    const target = find('.va-player');
    target.innerHTML = '<div></div>';
    const host = target.firstChild;
    notice(tx('YouTube yüklənir…','Loading YouTube…'));
    function fail() {
      if (generation !== token) return;
      stop();
      target.replaceChildren();
      notice(tx('Video və ya pleylist açılmadı. Linki və internet bağlantısını yoxla. Videoları ayrı linklərlə də əlavə edə bilərsən.',
        'Could not open the video or playlist. Check the link and connection, or add individual video links.'));
    }
    if (!window.YT?.Player && !document.getElementById('va-api')) {
      const script = document.createElement('script');
      script.id = 'va-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => { script.remove(); fail(); };
      document.head.append(script);
    }
    const deadline = Date.now() + 20000;
    let ready = false;
    timer = setInterval(() => {
      if (generation !== token) return;
      if (Date.now() > deadline) return fail();
      if (!player && window.YT?.Player) {
        try {
          player = new YT.Player(host, {
            host: 'https://www.youtube-nocookie.com',
            ...(lesson && { videoId: lesson.id }),
            playerVars: { origin: location.origin, playsinline: 1, rel: 0,
              ...(list ? { listType: 'playlist', list } : { start: lesson.seconds || 0 }) },
            events: {
              onError: fail,
              onReady() {
                if (generation !== token) return;
                ready = true;
                if (list) return;
                notice('');
                clearInterval(timer);
                timer = setInterval(checkpoint, 5000);
              },
              onStateChange({ data, target }) {
                if (generation !== token || !lesson || target.getVideoData?.()?.video_id !== lesson.id) return;
                const title = target.getVideoData().title;
                if (title && title !== lesson.title) {
                  lesson.title = title;
                  save();
                  refresh();
                }
                if (data === 0) mark(true);
                if (data === 2) checkpoint();
              }
            }
          });
        } catch { fail(); }
      }
      if (list && ready) {
        const ids = player.getPlaylist?.()?.filter(validId);
        if (ids?.length) create(draft, [...new Set(ids)]);
      }
    }, 250);
  }

  function create(draft, ids) {
    stop();
    const next = { ...draft, index: 0, lessons: ids.map(id => ({ id })) };
    courses.unshift(next);
    if (!save()) { courses.shift(); return; }
    course = next;
    render();
  }

  function form() {
    const subjects = Object.keys(UNEC.getSubjectCatalog()).sort((a,b) => a.localeCompare(b,'az'));
    return `<form class="va-panel">
      <h2>${tx('Yeni video kurs','New video course')}</h2>
      <label>${tx('Kursun adı','Course name')}<input required maxlength="90" name="courseName" placeholder="${tx('Məsələn, imtahana hazırlıq','e.g. Exam preparation')}"></label>
      <label>${tx('UNEC fənni','UNEC subject')}<select required name="subject"><option value="">${tx('Fənn seç','Choose a subject')}</option>
        ${subjects.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
      <label>${tx('Açıq YouTube pleylisti və ya hər sətirdə bir video linki','Public YouTube playlist or one video link per line')}
        <textarea name="links" required rows="4" maxlength="60000" placeholder="https://www.youtube.com/playlist?list=…"></textarea></label>
      <small>${tx('Tək linkdə pleylist varsa, bütün siyahı gətirilir. Pleylisti gətirəndə və ya videonu açanda YouTube ilə əlaqə yaradılır.',
        'A single link containing a playlist imports the whole list. Importing a playlist or opening a video connects to YouTube.')}</small>
      <button class="btn btn--primary">${tx('Kurs yarat','Create course')}</button>
      <div class="va-player"></div><div class="va-source"></div>
    </form>`;
  }

  function refresh() {
    const { lessons, index } = course;
    const done = lessons.filter(l => l.done).length;
    const name = i => esc(lessons[i].title || tx('Dərs ','Lesson ') + (i+1));
    find('.va-count').textContent = done + ' / ' + lessons.length;
    find('progress').value = done;
    find('.va-title').innerHTML = name(index);
    find('.va-mark').textContent = lessons[index].done ? tx('Tamamlanıb ✓','Completed ✓') : tx('Tamamla','Mark complete');
    find('.va-list').innerHTML = lessons.map((l,i) => `<button type="button" data-index="${i}" aria-current="${i === index}">
      <span>${l.done ? '✓' : i+1}</span>${name(i)}</button>`).join('');
  }
  function mark(done) {
    const current = course.lessons[course.index];
    current.done = done;
    if (done) current.seconds = 0;
    save();
    refresh();
  }
  function viewer() {
    const lesson = course.lessons[course.index];
    const seconds = lesson.seconds || 0;
    return `<div class="va-panel">
      <a href="${esc(UNEC.subjectHref(course.subject))}">${esc(course.subject)} · ${tx('Materiallar','Materials')} ${ic('chevron-right')}</a>
      <h2>${esc(course.title)}</h2>
      <div class="va-progress"><progress aria-label="${tx('İrəliləyiş','Progress')}" max="${course.lessons.length}"></progress><strong class="va-count"></strong></div>
      <div class="va-list"></div>
      <button class="btn btn--danger va-delete">${tx('Kursu sil','Delete course')}</button>
    </div>
    <div class="va-panel">
      <h2 class="va-title"></h2>
      <div class="va-player"></div>
      <button class="btn btn--primary va-play">${ic('play')} ${seconds ? tx('Davam et','Resume') + ' · ' + Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0') : tx('Videonu aç','Open video')}</button>
      <div class="va-actions">${external('watch?v='+lesson.id)}<button class="btn btn--secondary va-mark"></button></div>
      <label>${tx('Dərs qeydləri','Lesson notes')}<textarea rows="4" maxlength="5000">${esc(lesson.note || '')}</textarea></label>
      <div class="va-actions"><a href="#/timer">${ic('timer')} ${tx('Taymer','Timer')}</a><a href="#/tests">${ic('target')} ${tx('Sınaq','Practice')}</a>
      ${course.index+1 < course.lessons.length ? `<button class="btn btn--secondary" data-index="${course.index+1}">${tx('Növbəti','Next')} →</button>` : ''}</div>
    </div>`;
  }
  function render() {
    stop();
    root.innerHTML = `<h1><a href="#/functions" class="icon-btn" aria-label="${tr('navFunctions')}">${ic('arrow-left')}</a>${ic('video')} ${tr('navAcademy')}</h1>
      <p>${tr('academyDesc')} ${tx('Kurslar və qeydlər yalnız bu cihazda saxlanır.', 'Courses and notes stay on this device.')}</p>
      ${courses.length ? `<div class="va-toolbar"><select class="va-switch" aria-label="${tx('Kurs seç','Choose course')}">
        ${courses.map((c,i) => `<option value="${i}" ${course === c ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
        <option value="-1" ${course ? '' : 'selected'}>＋ ${tx('Yeni kurs','New course')}</option></select>
        <button class="btn btn--secondary va-add" ${course ? '' : 'hidden'}>${tx('+ Yeni kurs','+ New course')}</button></div>` : ''}
      <p role="status"></p><div class="va-grid">${course ? viewer() : form()}</div>`;
    if (courses.length) find('.va-add').onclick = () => {
      stop();
      course = null;
      render();
      find('input').focus();
    };
    if (courses.length) find('.va-switch').onchange = e => {
      stop();
      course = courses[e.target.value];
      if (course) courses = [course, ...courses.filter(c => c !== course)];
      render();
      if (course) save();
    };
    if (!course) {
      find('form').oninput = () => { stop(); find('.va-source').replaceChildren(); notice(''); };
      find('form').onsubmit = e => {
        e.preventDefault();
        const { courseName, subject, links } = e.target.elements;
        const draft = { title: courseName.value.trim(), subject: subject.value };
        if (!draft.title) return notice(tx('Kursa ad ver.', 'Enter a course name.'));
        let source;
        try { source = parseLinks(links.value); }
        catch { return notice(tx('YouTube linklərini yoxla.', 'Check the YouTube links.')); }
        if (source.list) {
          find('.va-source').innerHTML = external('playlist?list='+source.list);
          openPlayer({ list: source.list, draft });
        } else create(draft, source.ids);
      };
      return;
    }
    refresh();
    const lesson = course.lessons[course.index];
    find('.va-play').onclick = () => openPlayer({ lesson });
    find('.va-mark').onclick = () => mark(!lesson.done);
    find('textarea').oninput = e => { lesson.note = e.target.value; save(); };
    find('.va-delete').onclick = () => {
      if (!confirm(tx('Kurs və bütün qeydləri silinsin?', 'Delete this course and all its notes?'))) return;
      stop();
      const old = courses;
      courses = courses.filter(c => c !== course);
      if (!save()) { courses = old; return; }
      course = courses[0];
      render();
    };
  }
  root.onclick = e => {
    const button = e.target.closest('[data-index]');
    if (!button) return;
    stop();
    course.index = Number(button.dataset.index);
    render();
    save();
    find('.va-play').focus();
  };
  function mount() {
    stop();
    root.replaceChildren();
    uid = UNECLearning.owner();
    courses = [];
    course = null;
    if (UNEC.route?.tab !== 'academy') return;
    courses = UNECLearning.read('academy',uid).filter(c => Array.isArray(c.lessons) &&
      Number.isInteger(c.index) && c.lessons[c.index] && c.lessons.every(l => validId(l?.id)));
    course = courses[0];
    render();
  }
  for (const event of ['unec:routechange','unec:ownerchange','unec:langchange']) window.addEventListener(event,mount);
  window.addEventListener('pagehide', checkpoint);
  if (UNEC.route?.tab === 'academy') mount();
})();
