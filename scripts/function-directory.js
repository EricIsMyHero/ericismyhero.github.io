(function () {
  'use strict';

  const U = window.UNEC;
  const { $, $$, esc, ic, tr, normAz, LS, NAV } = U;
  const root = $('#main-functions');
  const search = $('#functionsSearch', root);
  const filters = $$('.functions-filters button', root);
  const picker = $('#functionCategory', root);
  for (const button of filters) picker.add(new Option(button.textContent, button.dataset.functionFilter));
  picker.onchange = () => filters[picker.selectedIndex].click();
  const quick = $('#functionsQuick', root);
  const quickList = $('#functionsQuickList', root);
  const list = $('#functionsList', root);
  const empty = $('#functionsEmpty', root);
  const usageKey = 'unec_function_usage';
  let category = '';

  const groups = [
    { key: 'functionsAcademicGroup', items: [
      ['tests', ['academic']],
      ['gpa', ['academic', 'tools']],
      ['requests', ['academic']],
      ['academy', ['academic']],
      ['curriculum', ['academic', 'planning']],
    ] },
    { key: 'functionsResourcesGroup', items: [
      ['compass', ['tools', 'career']],
      ['career', ['career']],
      ['student-plus', ['academic', 'tools']],
      ['timer', ['tools', 'planning']],
    ] },
    { key: 'functionsInteractiveGroup', items: [
      ['missions', ['interactive', 'planning']],
      ['forest', ['interactive']],
      ['aquarium', ['interactive']],
      ['atlas', ['interactive']],
    ] },
    { key: 'functionsExtra', items: [
      ['games', ['extra']],
      ['arena-records', ['extra']],
    ] },
    { key: 'functionsOtherGroup', compact: true, items: [
      ['courses', ['academic']],
      ['favorites', ['academic', 'tools']],
      ['support', []],
      ['dashboard', ['tools', 'planning']],
    ] },
  ];
  const entries = new Map(NAV.map(item => [item.id, item]));
  entries.set('arena-records', { id: 'arena-records', key: 'navArenaRecords', icon: 'trophy', route: '/games/records', fc: 'plan' });
  entries.set('favorites', { id: 'favorites', key: 'moreFavorites', icon: 'star', route: '/materials/all?fav=1', fc: 'plan' });
  const desktop = matchMedia('(min-width: 1024px)');
  const available = id => id !== 'support' || !desktop.matches;
  desktop.addEventListener('change', render);
  const allIds = groups.flatMap(group => group.items.map(([id]) => id));

  function card(id) {
    const item = entries.get(id);
    const tone = item.fc ? ` style="--function-tone:var(--fc-${item.fc},var(--accent))"` : '';
    return `<a class="function-card" href="#${esc(item.route)}" data-function-id="${id}"${tone}>
      <span class="function-icon">${ic(item.icon)}</span>
      <span class="function-name">${esc(tr(item.key))}</span>
    </a>`;
  }

  function usage() {
    const counts = LS.getJSON(usageKey, {});
    return Object.fromEntries(allIds.map(id => [id, Number.isSafeInteger(counts[id]) && counts[id] > 0 ? counts[id] : 0]));
  }

  // Keep the academy in the directory only.
  U.shortcutEntries = groups.flatMap(group => group.items.filter(([id]) => id !== 'academy').map(([id]) => entries.get(id)));

  function render() {
    filters.forEach((button,i) => { picker.options[i].text = tr(button.dataset.i18n); });
    picker.value = category;
    const terms = normAz(search.value).split(' ').filter(Boolean);
    const fullView = !category && !terms.length;
    quick.hidden = !fullView;
    if (fullView) {
      const counts = usage();
      const frequent = allIds.filter(id => available(id) && counts[id] >= 2)
        .toSorted((a,b) => counts[b] - counts[a]).slice(0,4);
      quick.hidden = frequent.length === 0;
      quickList.innerHTML = frequent.map(card).join('');
    }

    list.innerHTML = groups.map(group => {
      const cards = group.items.filter(([id, tags]) => {
        if (!available(id)) return false;
        if (category && !tags.includes(category)) return false;
        const { key, desc } = entries.get(id);
        const searchable = normAz([tr(key), desc ? tr(desc) : ''].join(' '));
        return terms.every(term => searchable.includes(term));
      }).map(([id]) => card(id)).join('');
      if (!cards) return '';
      return `<section class="functions-group" aria-labelledby="${group.key}">
        <h3 id="${group.key}">${esc(tr(group.key))}</h3>
        <div class="functions-grid${group.compact ? ' functions-grid--compact' : ''}">${cards}</div>
      </section>`;
    }).join('');
    const desk = $('#studyDesk', root);
    let deskMatches = 0;
    if (desk) {
      for (const tool of desk.querySelectorAll('[data-open]')) {
        const label = normAz(tool.textContent + ' ' + tool.dataset.open);
        tool.hidden = (category && !['academic','tools'].includes(category)) || !terms.every(term => label.includes(term));
        if (!tool.hidden) deskMatches++;
      }
      desk.hidden = !deskMatches;
    }
    empty.textContent = list.childElementCount || deskMatches ? '' : tr('functionsEmpty');
  }

  search.addEventListener('input', render);
  filters.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.functionFilter;
    filters.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
    render();
  }));
  function recordClick(event) {
    const card = event.target.closest('[data-function-id]');
    if (card && event.button === 0 && !event.defaultPrevented) {
      const id = card.dataset.functionId;
      const counts = usage();
      counts[id] = Math.min(counts[id] + 1, Number.MAX_SAFE_INTEGER);
      LS.setJSON(usageKey, counts);
    }
  }
  root.addEventListener('click', recordClick);
  $('#homeShortcuts').addEventListener('click', recordClick);
  window.addEventListener('unec:langchange', () => {
    if (U.route?.tab === 'functions') render();
  });
  U.renderFunctionDirectory = render;
})();
