// Home and the desktop navigation share the existing router and function directory.
(function () {
  'use strict';
  const U = window.UNEC;
  const { $, $$, LS, tr, esc, ic } = U;
  const toggle = $('#sidebarToggle');
  const shell = $('.app-shell');
  // Some browsers without Azerbaijani ICU data otherwise display "M12" for December.
  function dateText(date, weekday = true) {
    if (lang === 'en') return date.toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', weekday: weekday ? 'long' : undefined
    });
    const days = ['Bazar', 'Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə', 'Şənbə'];
    const months = 'yanvar fevral mart aprel may iyun iyul avqust sentyabr oktyabr noyabr dekabr'.split(' ');
    const prefix = weekday ? days[date.getDay()] + ', ' : '';
    return prefix + date.getDate() + ' ' + months[date.getMonth()] + ' ' + date.getFullYear();
  }

  U.newsDate = ms => dateText(new Date(ms), false);

  let folded = LS.get('unec_sidebar') === 'compact';
  function renderShell() {
    shell.classList.toggle('is-compact', folded);
    toggle.setAttribute('aria-expanded', String(!folded));
    toggle.title = t(folded ? 'sidebarExpand' : 'sidebarFold');
    toggle.setAttribute('aria-label', toggle.title);
    for (const link of $$('#sideNav a')) link.title = folded ? link.textContent.trim() : '';

    const now = new Date();
    const today = $('#today');
    today.dateTime = now.toISOString();
    today.textContent = dateText(now);
  }

  toggle.addEventListener('click', () => {
    folded = !folded;
    LS.set('unec_sidebar', folded ? 'compact' : 'wide');
    renderShell();
  });
  document.addEventListener('DOMContentLoaded', renderShell);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderShell(); });
  window.addEventListener('unec:langchange', renderShell);

  const why = $('#homeWhy');
  why.addEventListener('click', () => U.openSheet('sheet-why', why));

  const shortcuts = $('#homeShortcuts');
  const edit = $('#editShortcuts');
  const slots = $('#shortcutSlots');
  const options = $('#shortcutOptions');
  const defaults = ['tests', 'gpa', 'curriculum', 'compass'];
  const entries = new Map(U.shortcutEntries.map(item => [item.id, item]));
  const storageKey = () => 'unec_shortcuts_v1:' + (getCurrentUser()?.uid || 'guest');
  let draft, target, editingKey;

  function readShortcuts() {
    const saved = LS.getJSON(storageKey(), defaults);
    if (!Array.isArray(saved) || saved.length !== defaults.length) return defaults.slice();
    // Keep empty slots stable across reloads. Never read URLs, labels or icons from storage.
    return saved.map((id, i) => entries.has(id) && saved.indexOf(id) === i ? id : null);
  }

  const tone = item => item.fc ? ` style="--tone:var(--fc-${item.fc},var(--accent))"` : '';
  function renderShortcuts() {
    shortcuts.innerHTML = readShortcuts().map((id, i) => {
      if (!id) {
        const add = esc(tr('homeAdd', { n: i + 1 }));
        return `<button class="shortcut vacant" type="button" data-add="${i}" aria-label="${add}" aria-haspopup="dialog" aria-controls="sheet-shortcuts">${ic('plus')}</button>`;
      }
      const item = entries.get(id);
      return `<a class="shortcut" href="#${esc(item.route)}" aria-label="${esc(t(item.key))}" data-function-id="${id}"${tone(item)}>${ic(item.icon)}<span>${esc(t(item.key))}</span></a>`;
    }).join('');
  }

  function renderEditor() {
    slots.innerHTML = draft.map((id, i) => {
      if (!id) {
        return `<button class="shortcut vacant" type="button" data-slot="${i}" aria-pressed="${target === i}"
          aria-label="${esc(tr('homeAdd', { n: i + 1 }))}">${ic('plus')}</button>`;
      }
      const item = entries.get(id);
      return `<button class="shortcut" type="button" data-remove="${i}"${tone(item)}
        aria-label="${esc(tr('homeRemove', { name: t(item.key) }))}">${ic(item.icon)}
        <span class="remove-mark">${ic('minus')}</span></button>`;
    }).join('');
    $('#shortcutHint').textContent = target < 0 ? t('homeFull') : t('homeSelect');
    for (const button of $$('button', options)) {
      const selected = draft.includes(button.dataset.choice);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = !selected && target < 0;
    }
  }

  function openEditor(opener, index) {
    editingKey = storageKey();
    draft = readShortcuts();
    target = index ?? draft.indexOf(null);
    options.innerHTML = U.shortcutEntries.map(item =>
      `<button type="button" data-choice="${item.id}"${tone(item)}>${ic(item.icon)}<span>${esc(t(item.key))}</span>${ic('check')}</button>`
    ).join('');
    options.scrollTop = 0;
    renderEditor();
    U.openSheet('sheet-shortcuts', opener, () => { draft = null; });
  }

  edit.addEventListener('click', () => openEditor(edit));
  shortcuts.addEventListener('click', event => {
    const add = event.target.closest('[data-add]');
    if (add) openEditor(add, Number(add.dataset.add));
  });

  slots.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    target = Number(button.dataset.remove ?? button.dataset.slot);
    draft[target] = null;
    renderEditor();
    slots.children[target].focus({ preventScroll: true });
  });

  options.addEventListener('click', event => {
    const button = event.target.closest('[data-choice]');
    if (!button || button.disabled) return;
    const id = button.dataset.choice;
    const index = draft.indexOf(id);
    if (index >= 0) {
      draft[index] = null;
      target = index;
    } else if (target >= 0) {
      draft[target] = id;
      target = draft.indexOf(null);
    }
    renderEditor();
  });

  $('#resetShortcuts').addEventListener('click', () => {
    draft = defaults.slice();
    target = -1;
    renderEditor();
  });
  $('#saveShortcuts').addEventListener('click', () => {
    if (editingKey === storageKey()) LS.setJSON(editingKey, draft);
    U.closeSheet();
    renderShortcuts();
    edit.focus({ preventScroll: true });
  });

  U.renderStudyHome = () => {
    const user = getCurrentUser();
    const name = user && accountDisplayName(user, getProfile()).split(/\s+/)[0];
    $('#hero-title').textContent = name ? tr('homePersonal', { name }) : t('homeWelcome');
    if (draft && editingKey !== storageKey()) U.closeSheet();
    renderShortcuts();
  };
})();

// The panorama keeps one visible picture and prepares only its immediate successor.
(function () {
  'use strict';
  const { $, $$, LS, tr } = window.UNEC;
  const stage = $('.panorama');
  const next = $('#nextPanorama');
  const toggle = $('#togglePanorama');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [
    ['baku', 'Bakı', 'Baku'],
    ['shusha', 'Şuşa', 'Shusha'],
    ['gabala', 'Qəbələ', 'Gabala'],
    ['lankaran', 'Lənkəran', 'Lankaran'],
    ['nakhchivan', 'Naxçıvan', 'Nakhchivan'],
    ['gobustan', 'Qobustan', 'Gobustan'],
    ['goygol', 'Göygöl', 'Goygol'],
    ['sheki', 'Şəki', 'Sheki'],
    ['khinalig', 'Xınalıq', 'Khinalig']
  ];
  let mode = LS.get('unec_scene_mode', 'auto');
  let speed = LS.get('unec_speed', 'auto');
  let playing = !motion.matches && LS.get('unec_panorama') !== 'paused';
  let visible = false, lite, pan, loading = false, prepared, warmup, clock;
  let index = 0, shown = '';
  const duration = 14000;
  const bakuHour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Baku' });
  function light() {
    if (mode === 'day' || mode === 'dusk') return mode;
    const hour = Number(bakuHour.format(new Date()));
    return hour >= 7 && hour < 19 ? 'day' : 'dusk';
  }
  function key(i) {
    return scenes[i][0] + '-' + light() + (lite ? '-small' : '');
  }

  function labels() {
    const place = scenes[index][lang === 'en' ? 2 : 1];
    $('#panoramaName').textContent = place;
    next.title = tr('panoramaNext', { place });
    next.setAttribute('aria-label', next.title);
    toggle.hidden = lite;
    toggle.title = t(playing ? 'panoramaPause' : 'panoramaPlay');
    toggle.setAttribute('aria-label', toggle.title);
    $('use', toggle).setAttribute('href', playing ? '#i-pause' : '#i-play');
    for (const b of $$('[data-scene-mode]')) b.setAttribute('aria-pressed', String(b.dataset.sceneMode === mode));
    for (const b of $$('[data-speed-mode]')) b.setAttribute('aria-pressed', String(b.dataset.speedMode === speed));
    $('#speedHint').textContent = t(lite ? 'speedHintLite' : 'speedHintFull');
  }

  function prepare(i, priority) {
    const id = key(i);
    if (prepared?.id === id) return prepared;
    const picture = document.createElement('picture');
    if (!lite) {
      const source = document.createElement('source');
      source.media = '(max-width: 740px)';
      source.srcset = 'images/' + id + '-small.webp';
      picture.append(source);
    }
    const image = new Image();
    image.alt = '';
    image.fetchPriority = priority;
    picture.append(image);
    image.src = 'images/' + id + '.webp';
    // A failed speculative request is handled when the view is actually needed.
    const ready = image.decode().then(() => true, () => false);
    return (prepared = { id, picture, image, ready });
  }

  const active = () => visible && !document.hidden;
  const rotating = () => active() && playing && !lite;
  function sync() {
    clearTimeout(warmup);
    clearTimeout(clock);
    if (active() && mode === 'auto') {
      clock = setTimeout(sync, 60020 - Date.now() % 60000);
    }
    if (active() && shown !== key(index) && !loading) {
      show(index, 'refresh');
      return;
    }
    if (!pan) return;
    if (!rotating()) {
      if (pan.playState !== 'finished') pan.pause();
      return;
    }
    if (pan.playState === 'finished') {
      show((index + 1) % scenes.length, 'auto');
      return;
    }
    pan.play();
    warmup = setTimeout(() => {
      if (rotating() && !loading) prepare((index + 1) % scenes.length, 'low');
    }, Math.max(0, duration - 3500 - pan.currentTime));
  }

  async function show(i, action) {
    if (loading) return;
    loading = true;
    clearTimeout(warmup);
    const requested = key(index);
    try {
      for (let attempt = 0; attempt < scenes.length; attempt++) {
        const candidate = (i + attempt) % scenes.length;
        if (shown === key(candidate)) continue;
        const view = prepare(candidate, shown ? 'auto' : 'high');
        const ready = await view.ready;
        prepared = null;
        if (requested !== key(index) || (action === 'auto' && !rotating())) return;
        if (!ready) {
          if (lite) break;
          continue;
        }
        const old = stage.lastElementChild;
        pan?.pause();
        stage.append(view.picture);
        index = candidate;
        shown = view.id;
        pan = lite ? null : view.image.animate(
          [{ transform: 'translateX(9%)' }, { transform: 'translateX(0)' }],
          { duration, fill: 'both', easing: 'linear' }
        );
        if (pan) pan.onfinish = () => sync();
        labels();
        sync();
        if (old && !lite && !motion.matches) {
          await view.picture.animate([{opacity: 0}, {opacity: 1}],
            {duration: action === 'auto' ? 1700 : 450, easing: 'ease-in-out'}).finished;
        }
        old?.remove();
        return;
      }
      playing = false;
      labels();
      if (action === 'manual') window.UNEC.toast(t('panoramaMissing'), 'error');
    } finally {
      loading = false;
      if (requested !== key(index) && shown !== key(index)) sync();
    }
  }

  function settings() {
    const constrained = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '') ||
      navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2;
    lite = speed === 'lite' || (speed === 'auto' && constrained);
    document.documentElement.classList.toggle('lite-mode', lite);
    prepared = null;
    labels();
    sync();
  }
  for (const button of $$('[data-scene-mode], [data-speed-mode]')) {
    button.addEventListener('click', () => {
      if (button.dataset.sceneMode) {
        mode = button.dataset.sceneMode;
        LS.set('unec_scene_mode', mode);
      } else {
        speed = button.dataset.speedMode;
        LS.set('unec_speed', speed);
      }
      settings();
    });
  }
  next.addEventListener('click', () => show((index + 1) % scenes.length, 'manual'));
  toggle.addEventListener('click', () => {
    playing = !playing;
    LS.set('unec_panorama', playing ? 'playing' : 'paused');
    sync();
    labels();
  });
  motion.addEventListener('change', event => {
    if (event.matches) { playing = false; sync(); labels(); }
  });
  navigator.connection?.addEventListener?.('change', settings);
  window.addEventListener('unec:langchange', labels);
  document.addEventListener('visibilitychange', sync);
  settings();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(stage);
})();
