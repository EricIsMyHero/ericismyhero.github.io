// Home and the desktop navigation share the existing router, catalogue and timer.
(function () {
  'use strict';
  const U = window.UNEC;
  const { $, $$, LS, tr, esc, ic } = U;
  const toggle = $('#sidebarToggle');
  const shell = $('.app-shell');
  const search = $('#homeSearch');
  const tabs = $$('[data-library]');
  const items = $('#homeItems');
  let section = 'new';

  // Some browsers without Azerbaijani ICU data otherwise display "M12" for December.
  function dateText(date, weekday = false) {
    if (lang === 'en') return date.toLocaleDateString('en-GB', {
      day: 'numeric', month: weekday ? 'long' : 'short', year: 'numeric', weekday: weekday ? 'long' : undefined
    });
    const days = ['Bazar', 'Bazar ertəsi', 'Çərşənbə axşamı', 'Çərşənbə', 'Cümə axşamı', 'Cümə', 'Şənbə'];
    const months = 'yanvar fevral mart aprel may iyun iyul avqust sentyabr oktyabr noyabr dekabr'.split(' ');
    const prefix = weekday ? days[date.getDay()] + ', ' : '';
    return prefix + date.getDate() + ' ' + months[date.getMonth()] + ' ' + date.getFullYear();
  }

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
    today.textContent = dateText(now, true);
  }

  toggle.addEventListener('click', () => {
    folded = !folded;
    LS.set('unec_sidebar', folded ? 'compact' : 'wide');
    renderShell();
  });
  document.addEventListener('DOMContentLoaded', renderShell);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderShell(); });
  window.addEventListener('unec:langchange', renderShell);

  // Account-specific browsing history stays on this device. Only store catalogue keys.
  const recentKey = () => 'unec_recent_v1:' + (getCurrentUser()?.uid || 'guest');
  function historyKeys() {
    const keys = LS.getJSON(recentKey(), []);
    return Array.isArray(keys) ? keys : [];
  }
  U.rememberMaterial = material => {
    const keys = historyKeys().filter(key => key !== material.favKey);
    LS.setJSON(recentKey(), [material.favKey, ...keys].slice(0, 5));
  };

  function row(m) {
    const info = [U.formatLabel(m.format), m.addedAt && dateText(new Date(m.addedAt))].filter(Boolean);
    return `<div class="library-item">
      <a href="${esc(U.matHref(m))}">
        <span class="library-file" aria-hidden="true">${ic('file-text')}</span>
        <span><b>${esc(m.name)}</b><small>${esc(['PDF', ...info].join(' · '))}</small></span>
      </a>
      ${U.favBtnHTML(m)}
    </div>`;
  }

  function renderLibrary() {
    const catalog = U.getIndex();
    let entries;
    if (section === 'recent') {
      entries = historyKeys().map(key => catalog.find(m => m.favKey === key)).filter(Boolean);
    } else if (section === 'favorites') {
      entries = U.favoriteEntries();
    } else {
      // One entry per title in the short preview. The full catalogue keeps every file.
      const names = new Set();
      entries = [];
      for (const item of catalog) {
        if (names.has(item.name)) continue;
        names.add(item.name);
        entries.push(item);
        if (entries.length === 5) break;
      }
    }
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.library === section));
    const all = $('#homeAll');
    all.hidden = section === 'recent';
    all.href = section === 'favorites' ? '#/materials/all?fav=1' : '#/materials/all';
    const empty = t(section === 'recent' ? 'homeRecentEmpty' : 'homeSavedEmpty');
    items.innerHTML = entries.length ? entries.slice(0, 5).map(row).join('') :
      `<p class="library-empty" role="status">${esc(empty)}</p>`;
  }

  tabs.forEach(tab => tab.addEventListener('click', () => {
    section = tab.dataset.library;
    renderLibrary();
  }));
  window.addEventListener('unec:favchange', () => {
    if (U.route?.tab !== 'home') return;
    const index = $$('[data-fav]', items).indexOf(document.activeElement);
    renderLibrary();
    if (index >= 0) {
      const stars = $$('[data-fav]', items);
      (stars[Math.min(index, stars.length - 1)] || $('[data-library][aria-pressed=true]')).focus({ preventScroll: true });
    }
  });

  $('#homeSearchForm').addEventListener('submit', event => {
    event.preventDefault();
    const term = search.value.trim();
    U.go('/materials/all' + (term ? '?q=' + encodeURIComponent(term) : ''));
  });
  document.addEventListener('keydown', event => {
    if (U.route?.tab !== 'home' || event.defaultPrevented || event.isComposing
      || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k'
      || document.querySelector('dialog[open], .is-open[role=dialog], body.has-layer')) return;
    event.preventDefault();
    search.focus();
    search.select();
  });

  U.renderStudyHome = () => {
    const user = getCurrentUser();
    const name = user && accountDisplayName(user, getProfile()).split(/\s+/)[0];
    $('#hero-title').textContent = name ? tr('homePersonal', { name }) : t('homeWelcome');
    $('#homeSummary').textContent = tr('homeSummary', {
      subjects: Object.keys(U.getSubjectCatalog()).length, materials: U.getIndex().length
    });
    $('#homeShortcuts').innerHTML = U.quickCards(['tests', 'gpa', 'curriculum', 'compass']);
    renderLibrary();
  };
})();
