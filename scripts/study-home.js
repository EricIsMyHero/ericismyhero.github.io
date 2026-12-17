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
