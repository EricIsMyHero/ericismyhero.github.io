// ============================================================
// BADGES.JS — Badge sistemi
// ============================================================
// Firestore: users/{uid}/progress/main → badges: ['first_login', ...]
// Hər trigger nöqtəsindən checkBadges() çağırılır

(function () {
'use strict';

// ── Badge tərifi ──────────────────────────────────────────────
const BADGE_DEFS = [
  {
    id:    'first_login',
    icon:  'military_tech',
    name:  'İlk Addım',
    desc:  'Hesab yaratdı',
    check: (p) => true, // qeydiyyatda avtomatik
  },
  {
    id:    'first_comment',
    icon:  'chat_bubble',
    name:  'İlk Şərh',
    desc:  'İlk şərhini yazdı',
    check: (p) => (p.totalComments || 0) >= 1,
  },
  {
    id:    'first_rating',
    icon:  'star',
    name:  'İlk Reytinq',
    desc:  'İlk dəfə material qiymətləndirdi',
    check: (p) => (p.totalRatings || 0) >= 1,
  },
  {
    id:    'first_pdf',
    icon:  'menu_book',
    name:  'Oxumağa Başladı',
    desc:  'İlk PDF-i açdı',
    check: (p) => (p.totalPdfOpens || 0) >= 1,
  },
  {
    id:    'streak_3',
    icon:  'local_fire_department',
    name:  '3 Günlük Streak',
    desc:  '3 gün ardıcıl daxil oldu',
    check: (p) => (p.streak || 0) >= 3,
  },
  {
    id:    'streak_7',
    icon:  'local_fire_department',
    name:  '7 Günlük Streak',
    desc:  '7 gün ardıcıl daxil oldu',
    check: (p) => (p.streak || 0) >= 7,
  },
  {
    id:    'streak_30',
    icon:  'local_fire_department',
    name:  '30 Günlük Streak',
    desc:  '30 gün ardıcıl daxil oldu',
    check: (p) => (p.streak || 0) >= 30,
  },
  {
    id:    'focus_master',
    icon:  'schedule',
    name:  'Fokus Ustası',
    desc:  'Pomodoro timerini 10 dəfə tamamladı',
    check: (p) => (p.pomodoroSessions || 0) >= 10,
  },
  {
    id:    'test_fan',
    icon:  'target',
    name:  'Test Həvəskarı',
    desc:  '10 test tamamladı',
    check: (p) => (p.solvedTests || 0) >= 10,
  },
  {
    id:    'test_expert',
    icon:  'psychology',
    name:  'Test Eksperti',
    desc:  '50 test tamamladı',
    check: (p) => (p.solvedTests || 0) >= 50,
  },
  {
    id:    'pdf_hunter',
    icon:  'description',
    name:  'Material Ovçusu',
    desc:  '25 material açdı',
    check: (p) => (p.totalPdfOpens || 0) >= 25,
  },
  {
    id:    'helpful',
    icon:  'edit_note',
    name:  'Köməksevər',
    desc:  '10 şərh yazdı',
    check: (p) => (p.totalComments || 0) >= 10,
  },
  {
    id:    'active_student',
    icon:  'auto_awesome',
    name:  'Aktiv Tələbə',
    desc:  '500 XP qazandı',
    check: (p) => (p.xp || 0) >= 500,
  },
  {
    id: 'mission_day', icon: 'flag', name: 'Məqsədli gün', desc: 'Bir gündə dörd dərs missiyasını tamamladı',
    check: () => false, // Awarded atomically with mission XP.
  },
  {
    id: 'mission_week', icon: 'emoji_events', name: 'Həftənin ustası', desc: 'Dörd həftəlik dərs missiyasını tamamladı',
    check: () => false,
  },
  {
    id:    'unec_legend',
    icon:  'emoji_events',
    name:  'UNEC Əfsanəsi',
    desc:  '2000 XP qazandı',
    check: (p) => (p.xp || 0) >= 2000,
  },
];

// ── Mətn / ikon köməkçiləri ───────────────────────────────────
// Badge adı və izahı AZ-dır (BADGE_DEFS admin paneldə də istifadə olunur); EN tərcümə varsa i18n-dən götürülür.
function _badgeText(def, field) {
  const k = 'badge_' + def.id + '_' + field;
  const v = typeof t === 'function' ? t(k) : k;
  return v && v !== k ? v : def[field];
}
function _badgeEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function _badgeIcon(name) {
  if (name === 'flag') return window.UNEC?.ic?.('flag') || '';
  return (window.UNEC && UNEC.mi) ? UNEC.mi(name) : '';
}

// ── Core: badge yoxla və unlock et ───────────────────────────
window.checkBadges = async function (progress) {
  if (!currentUser || !_db) return;
  const uid = currentUser.uid;

  const existing = new Set(progress.badges || []);
  const newBadges = [];

  for (const def of BADGE_DEFS) {
    if (!existing.has(def.id) && def.check(progress)) {
      newBadges.push(def.id);
    }
  }

  if (newBadges.length === 0) return;

  // Firestore-a yaz
  await _db.collection('users').doc(uid)
    .collection('progress').doc('main').update({
      badges: firebase.firestore.FieldValue.arrayUnion(...newBadges),
    });

  // Bildiriş göstər (bir-bir, 2.5 saniyə ara ilə)
  for (let i = 0; i < newBadges.length; i++) {
    const def = BADGE_DEFS.find(d => d.id === newBadges[i]);
    if (def) setTimeout(() => showBadgeToast(def), i * 2600);
  }

  // Dashboard-u yenilə
  if (typeof renderDashboard === 'function') renderDashboard();
};

// ── Toast bildirişi ───────────────────────────────────────────
function showBadgeToast(def) {
  let el = document.getElementById('badge-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'badge-toast';
    el.className = 'badge-toast';
    document.body.appendChild(el);
  }

  el.innerHTML = `
    <div class="badge-toast-icon">${_badgeIcon(def.icon)}</div>
    <div class="badge-toast-body">
      <div class="badge-toast-title">${_badgeEsc(t('badgeNew'))}</div>
      <div class="badge-toast-name">${_badgeEsc(_badgeText(def, 'name'))}</div>
      <div class="badge-toast-desc">${_badgeEsc(_badgeText(def, 'desc'))}</div>
    </div>
  `;

  el.classList.remove('badge-toast-hide');
  el.classList.add('badge-toast-show');

  setTimeout(() => {
    el.classList.remove('badge-toast-show');
    el.classList.add('badge-toast-hide');
  }, 3800);
}

// ── Render: dashboard-da badge bölməsi ───────────────────────
window.renderBadges = function (progress) {
  const container = document.getElementById('dash-badges-grid');
  if (!container) return;

  const earned = new Set(progress.badges || []);

  const dialog = document.getElementById('dash-badge-detail');
  if (dialog.open) dialog.close();
  container.replaceChildren(...BADGE_DEFS.map(def => {
    const has = earned.has(def.id);
    const name = _badgeText(def, 'name');
    const state = t(has ? 'badgeEarned' : 'badgeLocked');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'badge-item ' + (has ? 'badge-earned' : 'badge-locked');
    button.setAttribute('aria-label', name + ' · ' + state);
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = `<span class="badge-item-icon" aria-hidden="true">${_badgeIcon(def.icon)}</span>`;
    button.addEventListener('click', () => {
      dialog.dataset.earned = String(has);
      dialog.querySelector('.badge-item-icon').innerHTML = _badgeIcon(def.icon);
      dialog.querySelector('#dash-badge-name').textContent = name;
      dialog.querySelector('#dash-badge-rule').textContent = _badgeText(def, 'rule');
      dialog.querySelector('#dash-badge-state').textContent = state;
      dialog.showModal();
    });
    return button;
  }));

  // Say
  const countEl = document.getElementById('dash-badges-count');
  if (countEl) countEl.textContent = `${earned.size}/${BADGE_DEFS.length}`;
};

// ── Sayaç artırıcılar ─────────────────────────────────────────
// Chat mesajı göndərildikdə çağırılır
window.badgeOnComment = async function () {
  if (!currentUser || !_db) return;
  const uid = currentUser.uid;
  const ref = _db.collection('users').doc(uid).collection('progress').doc('main');
  await ref.update({ totalComments: firebase.firestore.FieldValue.increment(1) });
  const snap = await ref.get();
  await checkBadges(snap.data() || {});
};

// PDF açıldığında çağırılır
window.badgeOnPdfOpen = async function () {
  if (!currentUser || !_db) return;
  const uid = currentUser.uid;
  const ref = _db.collection('users').doc(uid).collection('progress').doc('main');
  await ref.update({ totalPdfOpens: firebase.firestore.FieldValue.increment(1) });
  const snap = await ref.get();
  await checkBadges(snap.data() || {});
};

// Material reytinqi verildikdə çağırılır
window.badgeOnRating = async function () {
  if (!currentUser || !_db) return;
  const uid = currentUser.uid;
  const ref = _db.collection('users').doc(uid).collection('progress').doc('main');
  await ref.update({ totalRatings: firebase.firestore.FieldValue.increment(1) });
  const snap = await ref.get();
  await checkBadges(snap.data() || {});
};

// Pomodoro sessiyası bitdikdə çağırılır
window.badgeOnPomodoro = async function () {
  if (!currentUser || !_db) return;
  const uid = currentUser.uid;
  const ref = _db.collection('users').doc(uid).collection('progress').doc('main');
  const increment = firebase.firestore.FieldValue.increment(1);
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Baku'}).format(new Date());
  await ref.update({ pomodoroSessions: increment, ['missionActivity.'+day+'.focus']: increment });
  await _updateStreak(uid, "study");
  if (currentUser?.uid === uid) window.dispatchEvent(new CustomEvent("unec:pondreward"));
};

// ── Export: BADGE_DEFS (admin panel üçün) ────────────────────
window.BADGE_DEFS = BADGE_DEFS;

})();
