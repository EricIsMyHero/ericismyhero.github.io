(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const en = (new URLSearchParams(location.search).get('lang') || localStorage.getItem('lang')) === 'en';
  const t = (az, english) => en ? english : az;
  if (en) {
    document.documentElement.lang = 'en';
    document.title = 'Contribute PDFs · UNEC Students Hub';
    document.querySelectorAll('[data-en]').forEach(el => { el.textContent = el.dataset.en; });
    $('language').textContent = 'AZ';
  }
  const states = {
    pending: t('Yoxlanılır','Pending'), approved: t('Ödəniləcək','Due'),
    rejected: t('Rədd edilib','Rejected'), paid: t('Ödənilib','Paid')
  };
  const errors = {
    disabled: t('PDF qəbulu hələ açılmayıb.','Submissions are not open yet.'),
    login: t('İstifadəçi adı və ya kod yanlışdır.','Incorrect username or code.'),
    catalog: t('Saytdakı PDF-lər yoxlanılır. Qəbul müvəqqəti bağlıdır.','Catalog checks in progress. Submissions are paused.'),
    duplicate: t('Bu PDF saytda var və ya artıq göndərilib. Hesaba əlavə edilmədi.','This file is published or already submitted. No credit added.'),
    invalid: t('Məlumatları və fayl ölçüsünü yoxla.','Check the fields and file size.'),
    pdf: t('PDF oxunmadı. Şifrəsiz, etibarlı PDF seç.','Choose a readable, unencrypted PDF.'),
    changed: t('Status dəyişib. Siyahını yenilə.','Status changed. Refresh the list.'),
    unavailable: t('Bağlantını yoxla və səhifəni yenilə.','Check your connection and refresh the page.')
  };
  let credentials, busy = false;
  const price = cents => (cents / 100).toFixed(2) + ' AZN';
  function notify(message) {
    $('notice').textContent = message;
    if (message) $('notice').scrollIntoView({ block: 'nearest' });
  }
  async function request(op, fields = {}) {
    const response = await fetch('https://ericismyhero-github-io.vercel.app/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ action: 'pdf-contributions', op, ...credentials, ...fields }),
      signal: AbortSignal.timeout(60000)
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    notify('');
    const controls = [...document.querySelectorAll('input,button:not(#logout)')].filter(el => !el.disabled);
    controls.forEach(el => { el.disabled = true; });
    try { await fn(); }
    catch (error) {
      if ($('board').hidden) credentials = null;
      notify(errors[error.message] || errors.unavailable);
    } finally {
      controls.forEach(el => { el.disabled = false; });
      busy = false;
    }
  }
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function review(parent, row) {
    const actions = add(parent, 'div', '');
    actions.className = 'actions';
    add(actions, 'button', t('PDF-i aç','Open PDF')).onclick = () => run(async () => {
      const tab = window.open('about:blank', '_blank');
      if (!tab) throw Error('unavailable');
      tab.opener = null;
      try {
        const { url } = await request('open', { id: row.id });
        const link = new URL(url);
        if (link.protocol !== 'https:' || !link.hostname.endsWith('.r2.cloudflarestorage.com')) throw Error('unavailable');
        tab.location.replace(url);
      } catch (error) { tab.close(); throw error; }
    });
    const choices = row.state === 'pending' ? ['approved','rejected'] : row.state === 'approved' ? ['paid'] : [];
    const labels = { approved:t('Təsdiqlə','Approve'), rejected:t('Rədd et','Reject'), paid:t('Ödənildi kimi qeyd et','Mark as paid') };
    for (const state of choices) {
      add(actions, 'button', labels[state]).onclick = () => run(async () => {
        if (!confirm([row.owner, row.title, price(row.cents), labels[state] + '?'].join('\n'))) return;
        await request('review', { id: row.id, state });
        await dashboard($('month').value);
      });
    }
  }
  async function dashboard(month) {
    const data = await request('dashboard', { month });
    $('welcome').hidden = true;
    $('logout').hidden = $('board').hidden = false;
    $('owner').textContent = data.admin ? t('Ay sonu yoxlaması','Monthly review') : data.name;
    $('month').max = data.month;
    $('month').value = data.selected;
    $('upload').hidden = data.admin || !data.ready || data.month !== data.selected;
    if (!data.ready) notify(errors.catalog);
    const rows = data.rows;
    $('stats').replaceChildren();
    function metric(label, value) { add(add($('stats'), 'div', label), 'b', value); }
    metric(t('Göndərilib','Submitted'), rows.length);
    for (const state of ['pending','approved','paid']) {
      const items = rows.filter(r => r.state === state);
      metric(states[state] + ' · ' + items.length, price(items.reduce((sum,r) => sum + r.cents, 0)));
    }
    const list = $('rows');
    list.replaceChildren();
    if (!rows.length) add(list, 'p', t('Bu ay göndəriş yoxdur.','No submissions this month.'));
    if (data.admin) {
      const owners = new Set(rows.map(r => r.owner));
      for (const owner of owners) {
        const due = rows.filter(r => r.owner === owner && r.state === 'approved');
        add(list, 'p', owner + ' · ' + states.approved + ' ' + price(due.reduce((sum,r) => sum + r.cents, 0)));
      }
    }
    for (const row of rows) {
      const article = add(list, 'article', '');
      add(article, 'h3', (data.admin ? row.owner + ' · ' : '') + row.subject + ' — ' + row.title);
      const type = row.type === 'test' ? t('Elektron-Test','Multiple choice') : t('Elektron-Yazılı','Written');
      const date = new Date(row.date).toLocaleDateString(en ? 'en-GB' : 'az-AZ', { timeZone: 'Asia/Baku' });
      add(article, 'p', [date, type, row.pages + t(' səh.',' pp.')].join(' · '));
      add(article, 'strong', states[row.state] + ' · ' + price(row.state === 'rejected' ? 0 : row.cents));
      if (data.admin) review(article, row);
    }
  }
  $('login').onsubmit = event => {
    event.preventDefault();
    run(async () => {
      credentials = { name: $('name').value, code: $('code').value.trim() };
      $('code').value = '';
      await dashboard();
    });
  };
  $('refresh').onclick = $('month').onchange = () => run(() => dashboard($('month').value));
  $('upload').onsubmit = event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.target));
    const file = $('file').files[0];
    run(async () => {
      if (!file || file.size > 3 * 1024 * 1024 || !file.size) throw Error('invalid');
      notify(t('PDF yoxlanılır…','Checking PDF…'));
      const pdf = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(Error('pdf'));
        reader.readAsDataURL(file);
      });
      await request('upload', { type: fields.type, title: $('title').value, subject: $('subject').value, pdf });
      $('upload').reset();
      await dashboard();
      notify(t('PDF qəbul edildi. Ay sonunda yoxlanılacaq.','Submitted for month-end review.'));
    });
  };
  $('logout').onclick = () => location.reload();
  $('language').onclick = () => { location.search = '?lang=' + (en ? 'az' : 'en'); };
  window.addEventListener('pagehide', () => {
    credentials = null;
    $('login').reset();
    $('upload').reset();
    $('board').hidden = true;
    $('rows').replaceChildren();
    $('stats').replaceChildren();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  $('login').hidden = true;
  request('availability').then(data => {
    if (data.active) $('login').hidden = false;
    else notify(errors.disabled);
  }).catch(error => notify(errors[error.message] || errors.unavailable));
})();
