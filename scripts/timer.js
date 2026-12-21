// ============================================================
// TIMER.JS — Pomodoro + İmtahan Geri Sayımı
// ============================================================

(function () {
  'use strict';

  // ── Pomodoro state ────────────────────────────────────────
  const MODES = {
    focus:      { key: 'timerFocus',      duration: 25 * 60, break: false },
    short:      { key: 'timerShortBreak', duration: 5 * 60,  break: true },
    long:       { key: 'timerLongBreak',  duration: 15 * 60, break: true },
  };
  const ico = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const template = document.getElementById('studySidebarTemplate');
  const sidebars = Array.from(document.querySelectorAll('[data-study-sidebar]'), root => {
    root.append(template.content.cloneNode(true));
    return {
      root,
      timer: root.querySelector('[data-study-timer]'),
      exam: root.querySelector('[data-study-exam]')
    };
  });

  function syncSidebarVisibility() {
    for (const { root, timer, exam } of sidebars) root.hidden = timer.hidden && exam.hidden;
  }

  let pState = {
    mode: 'focus',
    remaining: MODES.focus.duration,
    running: false,
    started: false,
    endAt: 0,
    sessionsToday: 0,
    totalToday: 0,
    intervalId: null,
  };

  const CIRCUMFERENCE = 2 * Math.PI * 90; // r=90

  // ── Init ─────────────────────────────────────────────────
  function initTimer() {
    loadPomodoroStats();
    renderPomodoro();
    renderExams();
    checkNotifPermission();
  }

  // ── Pomodoro render ───────────────────────────────────────
  function renderPomodoro() {
    const time = fmtTime(pState.remaining);
    const mode = t(MODES[pState.mode].key);
    for (const { timer } of sidebars) {
      timer.hidden = !pState.started;
      if (timer.hidden) continue;
      timer.classList.toggle('is-break', MODES[pState.mode].break);
      timer.querySelector('[data-study-time]').textContent = time;
      const detail = pState.running ? mode : mode + ' · ' + t('sidebarTimerPaused');
      const label = timer.querySelector('[data-study-mode]');
      if (label.textContent !== detail) label.textContent = detail;
    }
    syncSidebarVisibility();

    const el = document.getElementById('pomodoro-time');
    if (!el) return;
    el.textContent = time;

    // progress ring
    const total = MODES[pState.mode].duration;
    const pct = pState.remaining / total;
    const offset = CIRCUMFERENCE * (1 - pct);
    const ring = document.getElementById('pomodoro-ring');
    if (ring) {
      ring.style.strokeDashoffset = offset;
      ring.classList.toggle('break-mode', MODES[pState.mode].break);
    }

    // label
    const lbl = document.getElementById('pomodoro-mode-label');
    if (lbl) lbl.textContent = mode;

    // play/pause icon
    const btn = document.getElementById('pomodoro-play-btn');
    if (btn) {
      btn.innerHTML = ico(pState.running ? 'pause' : 'play');
      btn.setAttribute('aria-label', t(pState.running ? 'timerPause' : 'timerStart'));
      btn.classList.toggle('is-running', pState.running);
    }
    const wrap = document.querySelector('.pomodoro-card');
    if (wrap) wrap.classList.toggle('is-break', MODES[pState.mode].break);

    // dots
    for (let i = 0; i < 4; i++) {
      const dot = document.getElementById('pdot-' + i);
      if (dot) dot.classList.toggle('done', i < pState.sessionsToday % 4);
    }

    // stats
    const done = document.getElementById('pstat-done');
    const mins = document.getElementById('pstat-mins');
    if (done) done.textContent = pState.sessionsToday;
    if (mins) mins.textContent = pState.totalToday;

    // mode buttons
    Object.keys(MODES).forEach(m => {
      const b = document.getElementById('pmode-' + m);
      if (b) { b.classList.toggle('active', m === pState.mode); b.setAttribute('aria-pressed', String(m === pState.mode)); }
    });
  }

  function fmtTime(secs) {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return m + ':' + s;
  }

  // ── Pomodoro controls ─────────────────────────────────────
  // Qalan vaxt bitmə anından hesablanır — tab arxa fonda yavaşlasa da taymer düzgün qalır.
  function pomodoroTick() {
    const remaining = Math.max(0, Math.ceil((pState.endAt - Date.now()) / 1000));
    if (!remaining) {
      pomodoroSessionEnd();
    } else if (remaining !== pState.remaining) {
      pState.remaining = remaining;
      renderPomodoro();
    }
  }

  window.pomodoroToggle = function () {
    if (pState.running) {
      pomodoroTick();
      clearInterval(pState.intervalId);
      pState.running = false;
    } else {
      pState.started = true;
      pState.running = true;
      pState.endAt = Date.now() + pState.remaining * 1000;
      pState.intervalId = setInterval(pomodoroTick, 250);
    }
    renderPomodoro();
  };

  window.focusSubject = function (subject) {
    if (pState.started && !confirm(lang === 'en' ? 'Restart the active timer?' : 'Cari taymer yenidən başlasın?')) return;
    window.pomodoroSetMode('focus');
    const label = document.getElementById('focus-subject');
    label.textContent = subject;
    label.hidden = false;
    window.pomodoroToggle();
  };

  function clearSubject() {
    const label = document.getElementById('focus-subject');
    if (label) { label.hidden = true; label.textContent = ''; }
  }

  window.pomodoroReset = function () {
    clearSubject();
    clearInterval(pState.intervalId);
    pState.running = false;
    pState.started = false;
    pState.remaining = MODES[pState.mode].duration;
    renderPomodoro();
  };

  window.pomodoroSkip = function () {
    clearSubject();
    clearInterval(pState.intervalId);
    pState.running = false;
    pState.started = false;
    // Skipping changes mode without recording time, awarding badges or notifying completion.
    pState.mode = MODES[pState.mode].break ? 'focus' : 'short';
    pState.remaining = MODES[pState.mode].duration;
    renderPomodoro();
  };

  window.pomodoroSetMode = function (mode) {
    clearSubject();
    clearInterval(pState.intervalId);
    pState.running = false;
    pState.started = false;
    pState.mode = mode;
    pState.remaining = MODES[mode].duration;
    renderPomodoro();
  };

  function pomodoroSessionEnd() {
    clearSubject();
    clearInterval(pState.intervalId);
    pState.running = false;
    pState.started = false;

    const wasFocus = !MODES[pState.mode].break;
    if (wasFocus) {
      pState.sessionsToday++;
      pState.totalToday += 25;
      savePomodoroStats();
      notifyUser(t('timerNotifFocusDone'), t('timerNotifFocusBody'));
      if (typeof badgeOnPomodoro === 'function') badgeOnPomodoro();
      // switch to short break, long every 4
      pState.mode = pState.sessionsToday % 4 === 0 ? 'long' : 'short';
    } else {
      notifyUser(t('timerNotifBreakDone'), t('timerNotifBreakBody'));
      pState.mode = 'focus';
    }
    pState.remaining = MODES[pState.mode].duration;
    renderPomodoro();
  }

  // ── Persistence ───────────────────────────────────────────
  function getTodayKey() {
    return 'pomo_' + new Date().toISOString().slice(0, 10);
  }

  function savePomodoroStats() {
    const data = { sessions: pState.sessionsToday, mins: pState.totalToday };
    try { localStorage.setItem(getTodayKey(), JSON.stringify(data)); } catch (_) {}
  }

  function loadPomodoroStats() {
    try {
      const raw = localStorage.getItem(getTodayKey());
      if (raw) {
        const d = JSON.parse(raw);
        pState.sessionsToday = d.sessions || 0;
        pState.totalToday    = d.mins     || 0;
      }
    } catch (_) {}
  }

  // ── Notifications ─────────────────────────────────────────
  function notifyUser(title, body) {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/images/icon-192.png' });
      }
    } catch (_) { /* bəzi mobil brauzerlər konstruktoru dəstəkləmir */ }
  }

  function checkNotifPermission() {
    const banner = document.getElementById('timer-notif-banner');
    if (!banner) return;
    if (!('Notification' in window) || Notification.permission === 'granted') {
      banner.classList.add('hidden');
    } else {
      banner.classList.remove('hidden');
    }
  }

  window.requestTimerNotif = function () {
    if (typeof Notification === 'undefined') return;
    Promise.resolve(Notification.requestPermission()).then(() => checkNotifPermission());
  };

  // ── Exam Countdown ────────────────────────────────────────
  const EXAMS_KEY = 'exam_countdowns';
  const DAY_MS = 86400000;
  const bakuDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  let examDay = '';

  function loadExams() {
    try {
      const raw = window.UNECStudy.getItem(EXAMS_KEY);
      const exams = raw ? JSON.parse(raw) : [];
      return Array.isArray(exams) ? exams : [];
    } catch (_) { return []; }
  }

  function saveExams(list) {
    try { window.UNECStudy.setItem(EXAMS_KEY, JSON.stringify(list)); } catch (_) {}
  }

  let editing = null;
  window.showExamForm = function (id) {
    const existing = loadExams().find(e => e.id === id);
    editing = existing?.id ?? null;
    document.getElementById('exam-name-input').value = existing?.name || '';
    document.getElementById('exam-date-input').value = existing?.date || '';
    document.querySelector('.exam-form-submit').textContent = existing
      ? (lang === 'en' ? 'Save' : 'Yadda saxla') : t('examAddConfirm');
    document.getElementById('exam-form').classList.remove('hidden');
    document.getElementById('exam-name-input').focus();
  };

  window.hideExamForm = function () {
    editing = null;
    document.getElementById('exam-form').classList.add('hidden');
    document.getElementById('exam-name-input').value = '';
    document.getElementById('exam-date-input').value = '';
  };

  window.addExam = function () {
    const nameEl = document.getElementById('exam-name-input');
    const dateEl = document.getElementById('exam-date-input');
    const name = nameEl.value.trim();
    const date = dateEl.value;
    if (!name || !date) return;

    const list = loadExams();
    const id = editing ?? Date.now();
    const previousName = list.find(e => e.id === editing)?.name;
    if (editing === null) list.push({ id, name, date });
    else {
      const exam = list.find(e => e.id === editing);
      if (!exam) { hideExamForm(); return; }
      Object.assign(exam, {name, date});
    }
    saveExams(list);
    hideExamForm();
    renderExams();
    window.dispatchEvent(new CustomEvent('unec:examedit', {detail:{id,previousName,name}}));
  };

  window.deleteExam = function (id) {
    if (editing === id) hideExamForm();
    const list = loadExams().filter(e => e.id !== id);
    saveExams(list);
    renderExams();
    window.dispatchEvent(new CustomEvent('unec:examedit', {detail:{id, deleted:true}}));
  };

  function examClass(days) {
    if (days < 0)  return 'exam-past';
    if (days <= 3) return 'exam-urgent';
    if (days <= 7) return 'exam-soon';
    return 'exam-ok';
  }

  function examBadge(days) {
    if (days < 0)   return ['exam-badge-past',   t('examPast').replace('{n}', Math.abs(days))];
    if (days === 0) return ['exam-badge-urgent', t('examToday')];
    const txt = t('examDaysLeft').replace('{n}', days);
    if (days <= 3)  return ['exam-badge-urgent', txt];
    if (days <= 7)  return ['exam-badge-soon',   txt];
    return ['exam-badge-ok', txt];
  }

  function renderSidebarExam(next, dateFormat) {
    for (const { exam } of sidebars) {
      exam.hidden = !next;
      if (!next) {
        exam.querySelector('[data-study-exam-name]').textContent = '';
        exam.querySelector('[data-study-exam-left]').textContent = '';
        const date = exam.querySelector('[data-study-exam-date]');
        date.textContent = '';
        date.removeAttribute('datetime');
        continue;
      }
      exam.classList.toggle('is-urgent', next.days <= 3);
      exam.querySelector('[data-study-exam-name]').textContent = next.name;
      exam.querySelector('[data-study-exam-left]').textContent = examBadge(next.days)[1];
      const date = exam.querySelector('[data-study-exam-date]');
      date.dateTime = next.date;
      date.textContent = dateFormat.format(Date.parse(next.date));
    }
    syncSidebarVisibility();
  }

  function renderExams(today = bakuDate.format(new Date())) {
    examDay = today;
    const todayMs = Date.parse(today);
    const list = loadExams()
      .filter(exam => exam && Number.isSafeInteger(exam.id) && /^\d{4}-\d{2}-\d{2}$/.test(exam.date))
      .map(exam => ({ ...exam, days: (Date.parse(exam.date) - todayMs) / DAY_MS }))
      .filter(exam => Number.isFinite(exam.days))
      .sort((a, b) => a.days - b.days);
    const dateFormat = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'az-AZ', {
      timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric'
    });
    renderSidebarExam(list.find(exam => exam.days >= 0), dateFormat);

    const container = document.getElementById('exam-list');
    if (!container) return;
    if (list.length === 0) {
      container.innerHTML = `<p class="exam-empty">${ico('calendar-days')}<span>${t('examEmptyText')}</span></p>`;
      return;
    }

    container.innerHTML = list.map(exam => {
      const { days } = exam;
      const cls = examClass(days);
      const [bdgCls, bdgTxt] = examBadge(days);
      const daysDisplay = Math.abs(days);
      const dateFormatted = dateFormat.format(Date.parse(exam.date));

      return `
        <div class="exam-card ${cls}">
          <div class="exam-countdown">
            <span class="exam-days">${daysDisplay}</span>
            <span class="exam-days-lbl">${t('examDayUnit')}</span>
          </div>
          <div class="exam-info">
            <div class="exam-name">${escHtml(exam.name)}</div>
            <div class="exam-date-str">${dateFormatted}</div>
            <button type="button" class="exam-link" onclick="showExamForm(${exam.id})">${lang === 'en' ? 'Edit' : 'Düzəlt'}</button>
            <button type="button" class="exam-link" data-plan="${exam.id}">${lang === 'en' ? 'Study plan' : 'Hazırlıq planı'}</button>
          </div>
          <span class="exam-badge ${bdgCls}">${bdgTxt}</span>
          <button class="exam-delete-btn" type="button" onclick="deleteExam(${exam.id})" title="${escHtml(t('examDelete'))}" aria-label="${escHtml(t('examDelete'))}: ${escHtml(exam.name)}">${ico('trash')}</button>
        </div>`;
    }).join('');
  }

  function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function refreshExamDay() {
    const today = bakuDate.format(new Date());
    if (today !== examDay) renderExams(today);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (pState.running) pomodoroTick();
    refreshExamDay();
  });
  document.addEventListener('DOMContentLoaded', refreshExamDay);
  setInterval(() => { if (!document.hidden) refreshExamDay(); }, 60000);

  // Dil dəyişəndə etiketləri yenilə
  window.addEventListener('unec:langchange', () => { renderPomodoro(); renderExams(); });
  window.addEventListener('unec:studychange', event => { if (event.detail.keys.includes(EXAMS_KEY)) renderExams(); });

  // ── Export ────────────────────────────────────────────────
  window.addEventListener('unec:ownerchange', () => { hideExamForm(); window.pomodoroReset(); });
  window.initTimer = initTimer;

})();
