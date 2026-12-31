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

  // Calendar dates have no UTC offset. Keep their day in the device's local zone.
  U.formatCivilDate = iso => dateText(new Date(iso + 'T12:00:00'), false);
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
  const store = window.UNECStudy;
  const key = 'home_shortcuts';
  const colors = $('#shortcutColors');
  const palette = ['', '#3187ff', '#00bcb6', '#32c56c', '#ff982a', '#fc518c', '#995bff'];
  const normalize = row => {
    const used = new Set();
    return row.map(slot => {
      const id = typeof slot === 'string' ? slot : slot?.id;
      if (!entries.has(id) || used.has(id)) return null;
      used.add(id);
      return { id, color: typeof slot.color === 'string' && /^#[0-9a-f]{6}$/i.test(slot.color) ? slot.color : '' };
    });
  };
  let draft, target, editingKey;

  function readShortcuts() {
    const saved = JSON.parse(store.getItem(key));
    if (saved.length === defaults.length) return normalize(saved);
    const legacy = LS.getJSON(storageKey(), null);
    if (!Array.isArray(legacy) || legacy.length !== defaults.length) return normalize(defaults);
    const migrated = normalize(legacy);
    if (store.setItem(key, JSON.stringify(migrated))) {
      try { localStorage.removeItem(storageKey()); } catch (_) {}
    }
    return migrated;
  }

  const iconColor = (item, color) => color || (item.fc ? `var(--fc-${item.fc},var(--accent))` : 'var(--accent)');
  const tone = (item, color) => ` style="--tone:${iconColor(item, color)}"`;
  function renderShortcuts() {
    shortcuts.innerHTML = readShortcuts().map((slot, i) => {
      if (!slot) {
        const add = esc(tr('homeAdd', { n: i + 1 }));
        return `<button class="shortcut vacant" type="button" data-add="${i}" aria-label="${add}" aria-haspopup="dialog" aria-controls="sheet-shortcuts">${ic('plus')}</button>`;
      }
      const item = entries.get(slot.id);
      return `<a class="shortcut" href="#${esc(item.route)}" draggable="false" data-slot="${i}" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" title="${esc(t(item.key))}" aria-label="${esc(t(item.key))}" data-function-id="${item.id}"${tone(item, slot.color)}>${ic(item.icon)}<span>${esc(t(item.key))}</span></a>`;
    }).join('');
  }

  function renderEditor() {
    slots.innerHTML = draft.map((slot, i) => {
      const item = entries.get(slot?.id);
      const name = item ? t(item.key) : tr('homeAdd', { n: i + 1 });
      return `<div class="shortcut-slot">
        <button class="shortcut${item ? '' : ' vacant'}" type="button" data-slot="${i}" aria-pressed="${target === i}"
          aria-label="${esc(name)}"${item ? tone(item, slot.color) : ''}>${ic(item?.icon || 'plus')}</button>
        ${item ? `<button type="button" class="remove-mark" data-remove="${i}" aria-label="${esc(tr('homeRemove', { name }))}">${ic('minus')}</button>` : ''}
      </div>`;
    }).join('');
    const current = draft[target];
    $('#shortcutTools').hidden = !current;
    $('#shortcutHint').textContent = t(current ? 'homeFull' : 'homeSelect');
    if (current) {
      $('#shortcutName').textContent = t(entries.get(current.id).key);
      $('#shortcutLeft').disabled = target === 0;
      $('#shortcutRight').disabled = target === draft.length - 1;
      for (const button of $$('[data-color]', colors)) {
        button.setAttribute('aria-pressed', String(button.dataset.color === current.color));
      }
      const custom = $('input', colors);
      custom.value = current.color || palette[1];
      custom.parentElement.classList.toggle('chosen', !palette.includes(current.color));
      custom.parentElement.style.setProperty('--swatch', custom.value);
    }
    for (const button of $$('button', options)) {
      const selected = draft.find(slot => slot?.id === button.dataset.choice);
      button.setAttribute('aria-pressed', String(!!selected));
      button.disabled = !selected && !draft.includes(null);
      button.style.setProperty('--tone', iconColor(entries.get(button.dataset.choice), selected?.color));
    }
  }

  function openEditor(opener, index) {
    editingKey = storageKey();
    draft = readShortcuts();
    target = index ?? Math.max(0, draft.indexOf(null));
    const names = t('homePalette').split(',');
    colors.innerHTML = palette.map((color, i) =>
      `<button type="button" data-color="${color}" style="--swatch:${color || 'var(--accent)'}" title="${esc(names[i])}" aria-label="${esc(names[i])}">${i ? '' : ic('rotate')}</button>`
    ).join('') + `<label title="${esc(names.at(-1))}">${ic('palette')}<input type="color" aria-label="${esc(names.at(-1))}"></label>`;
    options.innerHTML = U.shortcutEntries.map(item =>
      `<button type="button" data-choice="${item.id}">${ic(item.icon)}<span>${esc(t(item.key))}</span>${ic('check')}</button>`
    ).join('');
    options.scrollTop = 0;
    renderEditor();
    U.openSheet('sheet-shortcuts', opener, () => { cancelEditor(); draft = null; });
  }

  edit.addEventListener('click', () => openEditor(edit));
  shortcuts.addEventListener('click', event => {
    const add = event.target.closest('[data-add]');
    if (add) openEditor(add, Number(add.dataset.add));
  });
  slots.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !draft) return;
    target = Number(button.dataset.remove ?? button.dataset.slot);
    if (button.hasAttribute('data-remove')) draft[target] = null;
    renderEditor();
    slots.querySelector(`[data-slot="${target}"]`).focus({ preventScroll: true });
  });
  colors.addEventListener('click', event => {
    const button = event.target.closest('[data-color]');
    if (!button || !draft?.[target]) return;
    draft[target].color = button.dataset.color;
    renderEditor();
  });
  colors.addEventListener('input', event => {
    if (!draft?.[target]) return;
    draft[target].color = event.target.value;
    renderEditor();
  });
  options.addEventListener('click', event => {
    const button = event.target.closest('[data-choice]');
    if (!button || button.disabled) return;
    const id = button.dataset.choice;
    const index = draft.findIndex(slot => slot?.id === id);
    if (index >= 0) {
      draft[index] = null;
      target = index;
    } else {
      if (draft[target]) target = draft.indexOf(null);
      draft[target] = { id, color: '' };
    }
    renderEditor();
  });

  function move(row, from, to) {
    row.splice(to, 0, row.splice(from, 1)[0]);
    if (row === draft) {
      target = to;
      renderEditor();
    } else {
      store.setItem(key, JSON.stringify(row));
      renderShortcuts();
      U.toast(t('homeReordered'));
    }
  }
  $('#shortcutLeft').onclick = () => move(draft, target, target - 1);
  $('#shortcutRight').onclick = () => move(draft, target, target + 1);

  // Keep ordinary taps and vertical page scrolling native. Capture the original
  // button so a held or dragged link cannot activate the item beneath it.
  function bindGestures(container) {
    const home = container === shortcuts;
    let gesture, suppressClick = false;
    function cancel() {
      if (!gesture) return;
      clearTimeout(gesture.timer);
      gesture.el.classList.remove('dragging');
      gesture.el.style.removeProperty('translate');
      container.querySelector('.drop-target')?.classList.remove('drop-target');
      gesture = null;
    }
    container.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      cancel();
      suppressClick = false;
      const el = e.target.closest('[data-slot]:not(.vacant)');
      if (!el) return;
      const from = Number(el.dataset.slot);
      const g = gesture = { el, from, pointer: e.pointerId, x: e.clientX, y: e.clientY, rect: container.getBoundingClientRect() };
      el.setPointerCapture(e.pointerId);
      if (home) g.timer = setTimeout(() => {
        suppressClick = true;
        cancel();
        openEditor(el, from);
      }, 480);
    });
    container.addEventListener('pointermove', e => {
      const g = gesture;
      if (!g || g.pointer !== e.pointerId) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.dragging && Math.hypot(dx, dy) < 8) return;
      clearTimeout(g.timer);
      suppressClick = true;
      if (!g.dragging && Math.abs(dy) > Math.abs(dx)) return cancel();
      g.dragging = true;
      g.el.classList.add('dragging');
      g.el.style.translate = dx + 'px 0';
      const { rect } = g;
      const x = (e.clientX - rect.left) / rect.width;
      g.to = x >= 0 && x < 1 && e.clientY >= rect.top - 20 && e.clientY <= rect.bottom + 20
        ? Math.floor(x * container.children.length) : -1;
      Array.from(container.children).forEach((child, i) => child.classList.toggle('drop-target', i === g.to && i !== g.from));
    });
    container.addEventListener('pointerup', e => {
      const g = gesture;
      if (!g || g.pointer !== e.pointerId) return;
      cancel();
      if (g.dragging && g.to >= 0 && g.from !== g.to && g.el.isConnected && (home || draft)) {
        move(home ? readShortcuts() : draft, g.from, g.to);
      }
    });
    for (const type of ['pointercancel', 'lostpointercapture']) container.addEventListener(type, cancel);
    window.addEventListener('blur', cancel);
    container.addEventListener('contextmenu', e => {
      if (e.target.closest('[data-slot]')) e.preventDefault();
    });
    container.addEventListener('click', e => {
      if (suppressClick && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    return cancel;
  }
  shortcuts.addEventListener('keydown', event => {
    const link = event.target.closest('a[data-slot]');
    if (!link || !event.altKey || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const from = Number(link.dataset.slot);
    const to = from + (event.key === 'ArrowLeft' ? -1 : 1);
    const row = readShortcuts();
    if (to < 0 || to >= row.length) return;
    move(row, from, to);
    shortcuts.children[to].focus();
  });
  const cancelHome = bindGestures(shortcuts);
  const cancelEditor = bindGestures(slots);
  window.addEventListener('unec:studychange', event => {
    if (!event.detail.keys.includes(key)) return;
    cancelHome();
    if (draft && editingKey !== storageKey()) U.closeSheet();
    renderShortcuts();
  });
  $('#resetShortcuts').addEventListener('click', () => {
    draft = normalize(defaults);
    target = 0;
    renderEditor();
  });
  $('#saveShortcuts').addEventListener('click', () => {
    if (editingKey === storageKey()) store.setItem(key, JSON.stringify(draft));
    U.closeSheet();
    renderShortcuts();
    edit.focus({ preventScroll: true });
  });

  window.addEventListener('unec:ownerchange', () => {
    $('#hero-title').textContent = t('homeWelcome');
  });
  U.renderStudyHome = () => {
    const user = getCurrentUser();
    const name = user && accountDisplayName(user, getProfile()).split(/\s+/)[0];
    const hour = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Baku',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    const greeting = hour >= 5 && hour < 12 ? 'homeMorning' : hour >= 18 ? 'homeEvening' : 'homePersonal';
    $('#hero-title').textContent = name ? tr(greeting, { name }) : t('homeWelcome');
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
  const azerbaijan = [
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
  const britain = [
    ['westminster','Vestminster','Westminster'],
    ['edinburgh','Edinburq','Edinburgh'],
    ['brighton','Brayton','Brighton'],
    ['tower','Tauer körpüsü','Tower Bridge'],
    ['eryri','Eriri','Eryri'],
    ['bath','Bat','Bath'],
    ['skye','Skay adası','Isle of Skye'],
    ['oxford','Oksford','Oxford'],
    ['cornwall','Kornuoll','Cornwall']
  ];
  const france = [
    ['paris','Paris','Paris'],
    ['montsaintmichel','Mon-Sen-Mişel','Mont Saint-Michel'],
    ['nice','Nitsa','Nice'],
    ['chambord','Şambor qəsri','Château de Chambord'],
    ['etretat','Etretat','Étretat'],
    ['provence','Provans','Provence'],
    ['strasbourg','Strasburq','Strasbourg'],
    ['chamonix','Şamoni','Chamonix'],
    ['marseille','Marsel','Marseille']
  ];
  const az = $('#azScenes'), gb = $('#gbScenes'), fr = $('#frScenes'), placeSelect = $('#gbPlace');
  const owner = () => window.getCurrentUser?.()?.uid;
  // Keep existing local selections. Place IDs are unique across Premium collections.
  let deniedCollection;
  const preference = uid => 'unec_panorama_gb_v1:'+uid;
  let scenes = azerbaijan, images, request, expiry, deadline = 0, version = 0, status = '';
  function collectionLabels() {
    az.setAttribute('aria-pressed',String(!images));
    gb.setAttribute('aria-pressed',String(scenes === britain));
    fr.setAttribute('aria-pressed',String(scenes === france));
    fr.disabled = gb.disabled = !!request;
    $('#gbPlaceLabel').hidden = !images;
    $('#sceneStatus').textContent = status ? t(status) : '';
    if (images) {
      if (placeSelect.lang !== lang || placeSelect.dataset.collection !== scenes[0][0]) {
        placeSelect.dataset.collection = scenes[0][0];
        placeSelect.lang = lang;
        placeSelect.replaceChildren(new Option(t('sceneAuto'), 'auto'),...scenes.map(([id,az,en])=>new Option(lang==='en'?en:az,id)));
      }
      placeSelect.options[0].disabled = lite;
      placeSelect.value = playing && !lite ? 'auto' : scenes[index][0];
    }
  }
  function switchScene(i) {
    version++;
    prepared = null;
    loading = false;
    if (pan) { pan.onfinish = null; pan.cancel(); pan = null; }
    stage.replaceChildren();
    stage.classList.toggle('britain',scenes === britain);
    stage.classList.toggle('france',scenes === france);
    shown = '';
    index = i;
    labels();
    sync();
  }
  function resetCollection(reason='') {
    request?.abort();
    request = null;
    clearTimeout(expiry);
    status = reason;
    if (!images) return collectionLabels();
    images = null;
    scenes = azerbaijan;
    playing = !motion.matches && LS.get('unec_panorama') !== 'paused';
    switchScene(0);
  }
  function checkExpiry() {
    clearTimeout(expiry);
    if (!images || deadline === Infinity) return;
    const left = deadline-Date.now();
    if (left > 0) {
      expiry = setTimeout(checkExpiry,Math.min(left,2147483647));
    } else {
      LS.set(preference(owner()),'');
      resetCollection('gbExpired');
    }
  }
  async function loadCollection(selected) {
    const user = window.getCurrentUser?.();
    if (!user) {
      if (selected) { window.UNEC.closeSheet(); openAuthModal('login'); }
      return;
    }
    const saved = LS.get(preference(user.uid),'');
    const target = selected || [britain,france].find(list => list.some(([id]) => id === saved));
    if (!target || target === scenes || request) return;
    const task = request = new AbortController();
    status = 'gbLoading';
    collectionLabels();
    try {
      const idToken = await user.getIdToken();
      if (task !== request || owner() !== user.uid) return;
      const start = Date.now();
      const response = await fetch(BACKEND_URL+'/api/ask',{
        method:'POST',headers:{'Content-Type':'application/json'},
        signal:AbortSignal.any([task.signal,AbortSignal.timeout(20000)]),
        body:JSON.stringify({action:target === france ? 'france-panorama' : 'britain-panorama',idToken,small:lite || matchMedia('(max-width:740px)').matches})
      });
      if (task !== request || owner() !== user.uid) return;
      if (response.status === 403) {
        LS.set(preference(user.uid),'');
        deniedCollection = target;
        return resetCollection('gbDenied');
      }
      if (!response.ok) throw Error('unavailable');
      const data = await response.json();
      if (task !== request || owner() !== user.uid) return;
      if (!target.every(([id])=>typeof data.images?.[id] === 'string' && data.images[id].startsWith('UklGR')) ||
          !(data.remainingMs === null || Number.isSafeInteger(data.remainingMs))) throw Error('invalid');
      deadline = data.remainingMs === null ? Infinity : start+data.remainingMs;
      if (deadline <= Date.now()) return resetCollection('gbExpired');
      status = '';
      scenes = target;
      images = data.images;
      const i = Math.max(0,scenes.findIndex(([id])=>id===saved));
      LS.set(preference(user.uid),scenes[i][0]);
      playing = !motion.matches && LS.get(preference(user.uid)+':play') !== 'paused';
      switchScene(i);
      checkExpiry();
    } catch {
      if (task === request) status = 'gbError';
    } finally {
      if (task === request) { request = null; collectionLabels(); }
    }
  }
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
    collectionLabels();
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
    if (!lite && !images) {
      const source = document.createElement('source');
      source.media = '(max-width: 740px)';
      source.srcset = 'images/' + id + '-small.webp';
      picture.append(source);
    }
    const image = new Image();
    image.alt = '';
    image.fetchPriority = priority;
    picture.append(image);
    if (images) {
      image.src = 'data:image/webp;base64,'+images[scenes[i][0]];
      image.classList.toggle('dusk',light()==='dusk');
    } else image.src = 'images/' + id + '.webp';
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
    const requested = key(index), epoch = version;
    try {
      for (let attempt = 0; attempt < scenes.length; attempt++) {
        const candidate = (i + attempt) % scenes.length;
        if (shown === key(candidate)) continue;
        const view = prepare(candidate, shown ? 'auto' : 'high');
        const ready = await view.ready;
        if (epoch !== version) return;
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
        if (images && action === 'manual' && (!playing || lite)) LS.set(preference(owner()),scenes[index][0]);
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
      if (epoch === version) {
        loading = false;
        if (requested !== key(index) && shown !== key(index)) sync();
      }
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
    if (images && !playing) LS.set(preference(owner()),scenes[index][0]);
    LS.set(images ? preference(owner())+':play' : 'unec_panorama', playing ? 'playing' : 'paused');
    sync();
    labels();
  });
  motion.addEventListener('change', event => {
    if (event.matches) { playing = false; sync(); labels(); }
  });
  navigator.connection?.addEventListener?.('change', settings);
  window.addEventListener('unec:langchange', labels);
  gb.onclick = () => loadCollection(britain);
  fr.onclick = () => loadCollection(france);
  az.onclick = () => {
    if (owner()) LS.set(preference(owner()),'');
    resetCollection();
  };
  placeSelect.onchange = () => {
    if (!images || !owner()) return;
    if (placeSelect.value === 'auto') {
      playing = true;
      LS.set(preference(owner())+':play','playing');
      sync();
      labels();
      return;
    }
    const i = scenes.findIndex(([id])=>id===placeSelect.value);
    if (i < 0) return;
    LS.set(preference(owner()),scenes[i][0]);
    LS.set(preference(owner())+':play','paused');
    playing = false;
    switchScene(i);
  };
  window.addEventListener('unec:ownerchange',()=>resetCollection());
  window.addEventListener('unec:authchange',()=>loadCollection());
  window.addEventListener('unec:premiumchange',()=>{
    const retry = status === 'gbDenied';
    resetCollection();
    loadCollection(retry ? deniedCollection : undefined);
  });
  window.addEventListener('online',()=>loadCollection());
  window.addEventListener('pageshow',checkExpiry);
  document.addEventListener('visibilitychange',()=>{checkExpiry();sync();});
  settings();
  loadCollection();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(stage);
})();
