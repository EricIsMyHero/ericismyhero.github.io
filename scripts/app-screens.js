// ============================================================
// APP-SCREENS.JS — Ana səhifə (yeniliklər),
// "Daha çox" səhifəsi, tənzimləmələr, GPA addımlayıcı, başlanğıc.
// app-core.js və app-materials.js-dən sonra yüklənir.
// ============================================================
(function () {
  'use strict';

  const U = window.UNEC;
  const { $, $$, esc, ic, tr, LS } = U;
  const TELEGRAM = 'https://t.me/unecstudentshub';
  const TG_CHANNEL = TELEGRAM.split('/').pop();   // keş və "oxundu" açarları kanala görə ayrılır (kanal dəyişsə köhnə post nömrələri qarışmasın)

  const isLogged = () => typeof isLoggedIn === 'function' && isLoggedIn();

  // ═════════════════════════════════════════════════════════════
  // ANA SƏHİFƏ
  // ═════════════════════════════════════════════════════════════
  // ── Yeniliklər: Teleqram kanalının son 3 postu + real, yerinə yetirilmiş material istəkləri ──
  // Teleqram postları backend funksiyasından gəlir (ai-vercel/api/telegram-news.js); brauzer t.me-ni birbaşa oxuya bilmir.
  const TG_API = ((typeof BACKEND_URL !== 'undefined' && BACKEND_URL) || 'https://ericismyhero-github-io.vercel.app') + '/api/telegram-news?limit=3';
  const TG_TTL = 10 * 60 * 1000;   // 10 dəq.: bundan tez-tez yenidən sorğu göndərmirik
  let news = null;       // null = hələ yüklənməyib
  let newsLoading = false;
  let tgPosts = null;    // null = hələ yüklənməyib; [] = yoxdur / oxunmadı
  let tgLoading = false;
  let tgFetchedAt = 0;

  const tsOf = x => (x && typeof x.toMillis === 'function') ? x.toMillis() : (x && x.seconds ? x.seconds * 1000 : 0);

  async function loadNews(force) {
    const db = typeof getDb === 'function' ? getDb() : null;
    if (!db) return;
    if ((news && !force) || newsLoading) return;
    newsLoading = true;
    try {
      const snap = await db.collection('material_requests').where('status', '==', 'fulfilled').limit(20).get();
      const arr = [];
      snap.forEach(d => arr.push(Object.assign({ id: d.id }, d.data())));
      arr.sort((a, b) => (tsOf(b.fulfilledAt) || tsOf(b.createdAt)) - (tsOf(a.fulfilledAt) || tsOf(a.createdAt)));
      news = arr;
    } catch (e) {
      console.warn('[news] yeniliklər oxunmadı:', e);
      news = [];
    } finally {
      newsLoading = false;
    }
    renderNews();
  }

  function readTgCache() {
    const c = LS.getJSON('tg_news_full_v1:' + TG_CHANNEL, null);
    if (c && Array.isArray(c.posts)) { tgPosts = c.posts.slice(0, 3); tgFetchedAt = Number(c.ts) || 0; }
  }

  async function loadTelegram(force) {
    if (tgLoading) return;
    if (!force && tgPosts && Date.now() - tgFetchedAt < TG_TTL) return;
    tgLoading = true;
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
      const r = await fetch(TG_API, ctrl ? { signal: ctrl.signal } : undefined);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const list = j && Array.isArray(j.posts) ? j.posts : [];
      // yalnız gözlənilən formatda və yalnız t.me linki olan postlar qəbul edilir
      const posts = list.filter(x => x && Number(x.id) && typeof x.text === 'string' && x.text && /^https:\/\/t\.me\//.test(String(x.url || ''))).slice(0, 3);
      tgPosts = posts;
      tgFetchedAt = Date.now();
      LS.setJSON('tg_news_full_v1:' + TG_CHANNEL, { ts: tgFetchedAt, posts });
    } catch (e) {
      console.warn('[news] Teleqram postları oxunmadı:', e);
      if (!tgPosts) tgPosts = [];                     // köhnə keş varsa onu saxlayırıq
      tgFetchedAt = Date.now() - TG_TTL + 60 * 1000;  // uğursuzluqdan sonra 1 dəq. gözləyib yenidən cəhd
    } finally {
      if (timer) clearTimeout(timer);
      tgLoading = false;
    }
    renderNews();
  }

  const seenIds = () => LS.getJSON('news_seen', []);
  const readKey = 'tg_read_v1:' + TG_CHANNEL;
  const savedReads = LS.getJSON(readKey, []);
  const readPosts = new Set(Array.isArray(savedReads) ? savedReads : []);
  const legacyMax = Number(LS.getJSON('tg_seen_max:' + TG_CHANNEL, 0)) || 0;
  const unread = post => post.id > legacyMax && !readPosts.has(post.id);
  const unseenCount = () =>
    (news || []).filter(n => !seenIds().includes(n.id)).length +
    ((tgPosts || []).some(unread) ? 1 : 0);

  function newsRow(n) {
    const ms = tsOf(n.fulfilledAt) || tsOf(n.createdAt);
    const date = ms ? U.newsDate(ms) : '';
    const where = [n.subject, n.course].filter(Boolean).join(' · ');
    return `<a class="news-item" href="#/requests">${ic('circle-check')}
      <span class="news-text"><b>${esc(n.text || '')}</b><small>${esc(t('newsFulfilled'))}${where ? ' · ' + esc(where) : ''}${date ? ' · ' + esc(date) : ''}</small></span>
      ${ic('chevron-right', 'chev')}</a>`;
  }
  const telegramRow = () => `<a class="news-item" href="${TELEGRAM}" target="_blank" rel="noopener noreferrer">${ic('send')}
      <span class="news-text"><b>${esc(t('newsTelegram'))}</b><small>${esc(t('newsTelegramSub'))}</small></span>${ic('external-link', 'chev')}</a>`;

  function tgRow(p) {
    const date = Date.parse(p.date) ? U.newsDate(Date.parse(p.date)) : '';
    const [head, ...rest] = p.text.split(/\n+/);
    const badge = unread(p) ? `<span class="news-new">${esc(t('newsNew'))}</span>` : '';
    return `<button type="button" class="news-item news-item--tg" data-article="${Number(p.id)}" aria-haspopup="dialog">
      <img src="images/news-${U.newsCover(p)}.webp" alt="" width="110" height="82" loading="lazy" decoding="async">
      <span class="news-text"><b class="tg-head">${esc(head)}</b>
        <span class="tg-body">${esc(rest.join(' ').trim())}</span>
        <small>${badge}${esc(date)}</small></span>
      ${ic('chevron-right', 'chev')}</button>`;
  }

  function openArticle(button) {
    const post = tgPosts?.find(p => String(p.id) === button.dataset.article);
    if (!post) return;
    const [title, ...lines] = (post.fullText || post.text).split('\n');
    $('#articleTitle').textContent = title;
    const body = $('#articleBody');
    const paragraphs = lines.join('\n').trim().split(/\n{2,}/);
    body.innerHTML = `<img src="images/news-${U.newsCover(post)}.webp" alt="" width="600" height="298">
      <small>${esc(Date.parse(post.date) ? U.newsDate(Date.parse(post.date)) : '')}</small>
      ${paragraphs.map(text => {
        const tag = text.length < 60 && !text.includes('\n') && !text.startsWith('-') ? 'h3' : 'p';
        return `<${tag}>${esc(text)}</${tag}>`;
      }).join('')}
      <a class="btn btn--secondary" href="${TELEGRAM}/${Number(post.id)}" target="_blank" rel="noopener noreferrer">${esc(t('newsSource'))}${ic('external-link')}</a>`;
    body.scrollTop = 0;
    if (unread(post)) {
      readPosts.add(post.id);
      LS.setJSON(readKey, Array.from(readPosts).slice(-80));
      for (const badge of $$(`[data-article="${Number(post.id)}"] .news-new`)) badge.remove();
      updateDots();
    }
    U.openSheet('sheet-article', button.closest('#sheet-news') ? newsOpener : button);
  }

  for (const list of [$('#homeNews'), $('#newsSheetList')]) {
    list.addEventListener('click', event => {
      const card = event.target.closest('[data-article]');
      if (card) openArticle(card);
    });
  }

  function updateDots() {
    const unseen = unseenCount() > 0;
    for (const dot of $$('#notifDot')) dot.hidden = !unseen;
  }

  let lastNews, lastPosts, lastLang, newsOpener;
  function renderNews() {
    // Reuse the cards across routes. Read badges change independently of the feed.
    if (lastNews === news && lastPosts === tgPosts && lastLang === lang) return;
    lastNews = news;
    lastPosts = tgPosts;
    lastLang = lang;
    const items = news || [];
    const tg = (tgPosts || []).slice(0, 3);
    const home = $('#homeNews');
    // Ana səhifə: Teleqramın son 3 postu; oxunmasa — əvvəlki kimi son 2 yerinə yetirilmiş istək
    if (home) {
      const feed = tg.length ? tg.map(tgRow).join('') : items.slice(0, 2).map(newsRow).join('');
      const channel = $('#homeChannel');
      home.innerHTML = feed || telegramRow();
      channel.hidden = !feed;
      channel.innerHTML = feed ? telegramRow() : '';
    }
    const sheet = $('#newsSheetList');
    if (sheet) {
      let html = '';
      if (tg.length) html += `<div class="news-group">${esc(t('newsGroupTelegram'))}</div>` + tg.map(tgRow).join('');
      if (items.length) html += `<div class="news-group">${esc(t('newsGroupRequests'))}</div>` + items.map(newsRow).join('');
      if (!html) html = `<div class="state-box">${ic('bell')}<h3>${esc(t('notifEmpty'))}</h3></div>`;
      sheet.innerHTML = html + telegramRow();
    }
    updateDots();
  }

  function openNews(opener) {
    newsOpener = opener;
    renderNews();
    U.openSheet('sheet-news', opener);
    loadTelegram();
    if (news && news.length) LS.setJSON('news_seen', Array.from(new Set(seenIds().concat(news.map(n => n.id)))).slice(-60));
    updateDots();
  }

  U.renderHome = function () {
    U.renderStudyHome();
    renderNews();
    loadNews();
    loadTelegram();
  };

  // ═════════════════════════════════════════════════════════════
  // DAHA ÇOX
  // ═════════════════════════════════════════════════════════════
  U.renderMore = function () {
    const acc = $('#moreAccount');
    const logged = isLogged();
    if (acc) {
      if (logged) {
        const user = getCurrentUser();
        const prof = getProfile();
        const name = accountDisplayName(user, prof);
        const xp = (prof && prof.progress && prof.progress.xp) || 0;
        const info = typeof getRankInfo === 'function' ? getRankInfo(xp) : null;
        const sub = info ? `${info.rank.name} · ${xp} XP` : (user && user.email) || '';
        acc.innerHTML = `<a class="account-card" href="#/dashboard"><span class="avatar" aria-hidden="true"></span>
          <span class="grow"><b>${esc(name)}</b><small>${esc(sub)}</small></span>${ic('chevron-right', 'chev')}</a>`;
        renderAccountAvatar($('.avatar', acc), name, user, prof);
      } else {
        acc.innerHTML = `<button class="account-card account-card--guest" type="button" id="moreLogin"><span class="avatar">${ic('user')}</span>
          <span class="grow"><b>${esc(t('moreGuestTitle'))}</b><small>${esc(t('moreGuestSub'))}</small></span>${ic('chevron-right', 'chev')}</button>`;
      }
    }
    const lg = $('#moreLogoutGroup');
    if (lg) lg.hidden = !logged;
    const fc = $('#moreFavCount');
    if (fc) { const n = getFavorites().length; fc.textContent = n ? String(n) : ''; }
    renderNews();
  };

  function confirmSheet(opts) {
    $('#confirmTitle').textContent = opts.title;
    $('#confirmText').textContent = opts.text;
    const ok = $('#confirmOk');
    ok.textContent = opts.ok;
    ok.onclick = () => { U.closeSheet(); opts.onOk(); };
    U.openSheet('sheet-confirm', opts.opener);
  }

  function syncLangChips() {
    $$('#settingsLang [data-set-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
  }

  function bindReferences() {
    const opener = $('#rowReferences');
    const students = [
      ['UniBot','refUniBot','star'],
      ['TalabaPlus','refTalabaPlus','wallet','https://share.google/3jGtbK3eTlQPIb0ER'],
      ['Unitalky','refUnitalky','message']
    ];
    const repos = [
      ['QuestXP','refQuest','target','parthpatidar03/QuestXP'],
      ['Second Brain','refBrain','sparkles','rahilp/second-brain-cloudflare'],
      ['Recensio','refRecensio','layers','ShyamSundhar1411/recensio'],
      ['Datagen','refDatagen','clipboard-check','cristiangirlea/datagen'],
      ['HRN Evals','refEvals','chart','cristiangirlea/hrn-evals'],
      ['CodePiler','refCode','file-text','noobCoderVP/codepiler'],
      ['Sprintdown','refSprint','calendar-days','delefrati/sprintdown']
    ];
    function entry([name,key,icon,path],github) {
      const url = github ? 'https://github.com/'+path : path;
      const content = `${ic(icon)}<span><strong>${esc(name)}</strong>
        <span data-i18n="${key}">${esc(t(key))}</span>
        ${github ? `<small>${esc(path)}</small>` : ''}</span>`;
      return `<li>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${content}${ic('external-link')}</a>` : `<div>${content}</div>`}</li>`;
    }
    opener.onclick = () => {
      $('#studentReferences').innerHTML = students.map(item=>entry(item,false)).join('');
      $('#repoReferences').innerHTML = repos.map(item=>entry(item,true)).join('');
      U.openSheet('sheet-references',opener);
      $('#sheet-references .sheet-body').scrollTop = 0;
    };
  }

  function bindMore() {
    bindReferences();
    document.addEventListener('click', e => {
      if (e.target.closest('#moreLogin')) { if (typeof openAuthModal === 'function') openAuthModal('login'); return; }
      const lb = e.target.closest('#settingsLang [data-set-lang]');
      if (lb) { setLang(lb.dataset.setLang); syncLangChips(); }
    });
    const settings = $('#rowSettings');
    if (settings) settings.addEventListener('click', () => { syncLangChips(); U.openSheet('sheet-settings', settings); });
    const out = $('#rowLogout');
    if (out) out.addEventListener('click', () => confirmSheet({
      title: t('logoutTitle'), text: t('logoutText'), ok: t('logoutConfirm'), opener: out,
      onOk: () => { if (typeof signOut === 'function') signOut(); }
    }));
    const bell = $('#notifBtn');
    if (bell) bell.addEventListener('click', () => openNews(bell));
  }

  // ═════════════════════════════════════════════════════════════
  // GPA — Yenidən hesabla
  // ═════════════════════════════════════════════════════════════
  function bindGpa() {
    const recalc = $('#gpa-recalc');
    if (recalc) recalc.addEventListener('click', () => { gpaRender(); U.toast(t('gpaUpdated')); });
  }

  // ═════════════════════════════════════════════════════════════
  // Hadisələr
  // ═════════════════════════════════════════════════════════════
  window.addEventListener('unec:langchange', () => {
    document.documentElement.lang = lang;
    syncLangChips();
    const r = U.route;
    if (!r) return;
    if (r.tab === 'home') U.renderHome();
    else if (r.tab === 'more') U.renderMore();
    renderNews();
  });

  window.addEventListener('unec:authchange', () => {
    loadNews(true);
    const r = U.route;
    if (r && r.tab === 'more') U.renderMore();
    if (r && r.tab === 'home') U.renderStudyHome();
  });

  window.addEventListener('unec:favchange', () => {
    const fc = $('#moreFavCount');
    if (fc) { const n = getFavorites().length; fc.textContent = n ? String(n) : ''; }
  });

  // ═════════════════════════════════════════════════════════════
  // Başlanğıc
  // ═════════════════════════════════════════════════════════════
  document.addEventListener('DOMContentLoaded', function () {
    document.documentElement.lang = lang;
    U.initMaterials();
    bindMore();
    bindGpa();
    readTgCache();  // son keşdən dərhal göstərmək üçün
    U.initCore();   // marşrutu oxuyub ilk ekranı çəkir
    loadNews();
    loadTelegram();
  });
})();
