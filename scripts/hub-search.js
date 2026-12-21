// Public catalogue only. Queries and results stay in this dialog.
(function (U) {
  'use strict';
  const { esc, tr, ic, normAz } = U;
  const trigger = document.querySelector('#hubSearch');
  const dialog = document.createElement('dialog');
  dialog.className = 'hub-search';
  dialog.setAttribute('aria-labelledby', 'hubTitle');
  document.body.append(dialog);
  const normalize = value => normAz(value).replace(/[^a-z0-9]+/g, ' ').trim();

  function catalogue() {
    const rows = [];
    function add(group, title, href, keywords = '', note = '', action) {
      rows.push({ group, title, href, note, action, name: normalize(title),
        words: normalize([title, keywords, note].join(' ')) });
    }
    for (const [name, item] of Object.entries(U.getSubjectCatalog())) {
      const codes = [...new Set(item.entries.flatMap(m => [m.code, ...m.codes]).filter(Boolean))];
      add('hubSubjects', name, U.subjectHref(name), '', codes.join(' · '));
    }
    for (const m of U.getIndex()) {
      add('hubFiles', m.name, U.matHref(m), [m.subject, m.code, m.format, m.file].join(' '), 'PDF');
    }
    for (const name of Object.keys(UNECTestBank.catalog(data, BASE))) {
      add('navTests', name, '#/tests', 'test sınaq quiz', '', () => {
        if (typeof getCurrentUser === 'function' && getCurrentUser()) selectSubject(name);
      });
    }
    const aliases = { tests: 'test', career: 'karyera', curriculum: 'tədris planı', timer: 'pomodoro' };
    for (const item of U.NAV) {
      if (!item.desc) continue;
      add('navFunctions', tr(item.key), '#' + item.route, [item.id, aliases[item.id], tr(item.desc)].join(' '));
      rows.at(-1).alias = normalize(aliases[item.id]);
    }
    for (const [type,title] of Object.entries(U.desk.titles())) {
      add('navFunctions', title, '#/functions', type, '', () => U.desk.open(type));
    }
    for (const article of window.UNEC_COMPASS_DATA || []) {
      const keywords = [article.title.az, article.title.en, article.summary.az, article.summary.en];
      if (article.campusRoutes) keywords.push('korpuslararası marşrut');
      add('navCompass', U.compassLabel(article.title), '#/compass/' + encodeURIComponent(article.id), keywords.join(' '));
    }
    for (const row of U.careerListings()) {
      add('navCareer', row.title || row.company, '#/career', [row.category,row.type,row.location,row.description].join(' '),
        row.company || '', () => U.showCareerListing(row));
    }
    return rows;
  }

  function rank(rows, query) {
    const parts = query.split(' ');
    const matches = [];
    for (const row of rows) {
      if (!parts.every(part => row.words.includes(part))) continue;
      const score = row.name === query || row.alias === query ? 0 : normalize(row.note).split(' ').includes(query) ? 1 :
        row.name.startsWith(query) ? 2 : parts.every(p => row.name.includes(p)) ? 3 : 4;
      matches.push({ row, score });
    }
    return matches.sort((a,b) => a.score - b.score).map(m => m.row);
  }

  function open() {
    if (document.querySelector('dialog[open]') || document.body.classList.contains('in-quiz')) return;
    dialog.innerHTML = `<header><h2 id="hubTitle">${esc(tr('hubSearch'))}</h2>
      <button class="icon-btn" aria-label="${esc(tr('hubClose'))}">${ic('x')}</button></header>
      <input type="search" maxlength="100" autofocus aria-labelledby="hubTitle" placeholder="${esc(tr('hubHint'))}">
      <div class="hub-list"></div>`;
    const input = dialog.querySelector('input'), list = dialog.querySelector('.hub-list');
    let rows = catalogue();
    function render() {
      const query = normalize(input.value);
      const groups = new Map();
      const hits = query ? rank(rows, query) : rows.filter(r => r.group === 'navFunctions');
      for (const hit of hits) {
        if (!groups.has(hit.group)) groups.set(hit.group, []);
        groups.get(hit.group).push(hit);
      }
      list.replaceChildren();
      list.scrollTop = 0;
      if (!hits.length) list.textContent = tr('hubEmpty');
      for (const [key, items] of groups) {
        const section = document.createElement('section');
        section.innerHTML = `<h3>${esc(tr(key))} · ${items.length}</h3>`;
        for (const item of items) {
          const link = document.createElement('a');
          link.href = item.href;
          link.innerHTML = `<span>${esc(item.title)}${item.note ? '<small>' + esc(item.note) + '</small>' : ''}</span>${ic('chevron-right')}`;
          link.onclick = e => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            dialog.close();
            U.go(item.href.slice(1));
            item.action?.();
          };
          section.append(link);
        }
        list.append(section);
      }
    }
    dialog.querySelector('button').onclick = () => dialog.close();
    input.oninput = render;
    dialog.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Enter' && e.target === input) {
        e.preventDefault();
        list.querySelector('a')?.click();
        return;
      }
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const links = [...list.querySelectorAll('a')];
      const next = links.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
      (links[next] || input).focus();
    };
    render();
    dialog.showModal();
    U.prepareCareerSearch().then(() => {
      if (!dialog.open || !input.isConnected) return;
      rows = catalogue();
      if (input.value && input.matches(':focus')) render();
    });
  }
  trigger.onclick = open;
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.altKey) {
      e.preventDefault();
      open();
    }
  });
  window.addEventListener('unec:routechange', () => dialog.close());
})(window.UNEC);
