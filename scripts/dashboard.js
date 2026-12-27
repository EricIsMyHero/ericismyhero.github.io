// ============================================================
// DASHBOARD.JS  —  Dashboard + Gamification render
// ============================================================

// Faculty/school names follow the UNEC registration notice cited in Student Compass.
const DASH_FACULTIES = [
  { az: 'Maliyyə və mühasibat fakültəsi', en: 'Faculty of Finance and Accounting' },
  { az: 'Beynəlxalq İqtisadiyyat Məktəbi (ISE)', en: 'International School of Economics (ISE)' },
  { az: 'İqtisadiyyat və idarəetmə fakültəsi', en: 'Faculty of Economics and Management' },
  { az: 'Türk Dünyası İqtisad fakültəsi (TUDİFAK)', en: 'Turkish World Faculty of Economics (TUDIFAK)' },
  { az: 'Rus İqtisad Məktəbi (RİM)', en: 'Russian School of Economics (RSE)' },
  { az: 'Rəqəmsal İqtisadiyyat fakültəsi', en: 'Faculty of Digital Economy' },
  { az: 'Mühəndislik fakültəsi', en: 'Faculty of Engineering' },
  { az: 'UNEC Dizayn Məktəbi', en: 'UNEC Design School' },
  { az: 'Biznes və menecment fakültəsi', en: 'Faculty of Business and Management' },
];

function _profileFacultyOptions() {
  return DASH_FACULTIES.map(item => ({ value: item.az, label: (item[lang] || item.az).replace(/\s+fakültəsi(?=\s|$)/giu, '').replace(/^Faculty of\s+/i, '') }));
}

function _profileMajorOptions() {
  return Object.entries(CURRICULUM_DATA).map(([key, plan]) => ({ value: plan.name, label: _currSpecName(key, plan) }));
}

function _profileChoiceLabel(value, choices) {
  return choices.find(item => item.value === value)?.label || value || '—';
}


function renderProfileChoices(profile) {
  const fill = (id, choices, value, placeholder) => {
    const select = document.getElementById(id);
    if (!select) return;
    const normalize = text => String(text || '').trim().toLocaleLowerCase('az-AZ');
    const known = choices.find(item => normalize(item.value) === normalize(value) || normalize(item.label) === normalize(value));
    const selected = known?.value || value || '';
    // A previous free-text value stays selectable until the user replaces it.
    const options = choices.toSorted((a, b) => a.label.localeCompare(b.label, lang === 'en' ? 'en' : 'az'));
    if (selected && !known) options.unshift({ value: selected, label: selected + ' (' + t('dashPreviouslySaved') + ')' });
    select.innerHTML = `<option value="">${_dashEsc(t(placeholder))}</option>` + options.map(item => `<option value="${_dashEsc(item.value)}">${_dashEsc(item.label)}</option>`).join('');
    select.value = selected;
  };
  fill('dash-faculty-input', _profileFacultyOptions(), profile?.faculty, 'dashEditFacultySelect');
  fill('dash-major-input', _profileMajorOptions(), profile?.major, 'dashEditMajorSelect');
}

for (const event of ['unec:routechange', 'unec:ownerchange', 'unec:authchange']) {
  window.addEventListener(event, () => document.getElementById('dash-badge-detail')?.close());
}

document.getElementById('dash-level').addEventListener('click', event => {
  const hint = document.getElementById('dash-rank-next');
  hint.hidden = !hint.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!hint.hidden));
});

// ── Dashboard tab render ──────────────────────────────────────
function renderDashboard() {
  if (!window.DashboardLock?.allowed()) return;
  const profile  = getProfile();
  const user     = getCurrentUser();
  if(!user)return;
  const progress = profile?.progress || {};

  const xp      = progress.xp          || 0;
  const streak  = progress.streak       || 0;
  const solved  = progress.solvedTests  || 0;
  const rankInfo = getRankInfo(xp);

  // Salamlama
  const firstName = profile?.name?.split(' ')[0] || user?.displayName?.split(' ')[0] || t('dashStudent');
  const hour = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Baku',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const greeting = t(hour < 12 ? 'dashGreetMorning' : hour < 18 ? 'dashGreetDay' : 'dashGreetEvening');

  document.getElementById('dash-greeting').textContent  = `${greeting}, ${firstName}`;
  document.getElementById('dash-date').textContent      = _formatDate();

  // Profil kartı — şəxsiyyət + faktlar
  _renderProfileCard(user, profile);

  // Statistika kartları
  document.getElementById('dash-streak').textContent    = streak;
  document.getElementById('dash-solved').textContent    = solved;
  document.getElementById('dash-xp').textContent        = xp;

  if (lang === 'en') {
    document.querySelector('[data-i18n="dashDayUnit"]').textContent = streak === 1 ? 'day' : 'days';
    document.querySelector('[data-i18n="dashTestUnit"]').textContent = solved === 1 ? 'exam' : 'exams';
  }

  // GPA
  _loadDashGpa(user.uid);

  // Level in the center of the statistics grid
  document.getElementById('dash-rank-icon').innerHTML    = _dashIcon(rankInfo.rank.icon);
  document.getElementById('dash-rank-name').textContent  = rankInfo.rank.name;
  document.getElementById('dash-rank-next').textContent  =
    rankInfo.nextRank
      ? t('dashRankNext').replace('{rank}', rankInfo.nextRank.name).replace('{xp}', rankInfo.nextRank.minXP - xp)
      : t('dashRankMax');
  const level = document.getElementById('dash-level');
  level.style.setProperty('--progress', rankInfo.progress + '%');
  level.setAttribute('aria-expanded', 'false');
  document.getElementById('dash-rank-next').hidden = true;

  // Son quiz nəticələri
  _loadRecentQuizzes(user.uid);

  // Streak vəziyyəti
  _renderStreakStatus(progress);

  // Badges
  if (typeof renderBadges === 'function') renderBadges(progress);
}

// ── Profil kartı — avatar, ad, email, faktlar ────────────────
function _renderProfileCard(user, profile) {
  const avatarEl = document.getElementById('dash-avatar');
  const nameEl   = document.getElementById('dash-pname');
  const emailEl  = document.getElementById('dash-pemail');
  const name = accountDisplayName(user, profile);
  if (avatarEl) renderAccountAvatar(avatarEl, name, user, profile);
  if (nameEl)   nameEl.textContent  = name;
  if (emailEl)  emailEl.textContent = user.email || profile?.email || '—';

  const setFact = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setFact('dash-fact-faculty', _profileChoiceLabel(profile?.faculty, _profileFacultyOptions()));
  setFact('dash-fact-major',   _profileChoiceLabel(profile?.major, _profileMajorOptions()));
  setFact('dash-fact-year',    _yearLabel(profile?.year) || '—');
  window.UNECSemesterDashboard?.render(user, name);
}

// ── Profil redaktə rejimi açıb-bağlamaq ──────────────────────
function toggleProfileEdit(forceShow) {
  const facts = document.getElementById('dash-profile-facts');
  const edit  = document.getElementById('dash-profile-edit');
  if (!facts || !edit) return;

  const opening = forceShow !== undefined ? forceShow : edit.classList.contains('hidden');

  if (opening) {
    const p = getProfile();
    const yEl = document.getElementById('dash-year-input');
    renderProfileChoices(p);
    if (yEl) yEl.value = p?.year    || '';
    document.getElementById('dash-profile-save-status').textContent = '';
    facts.classList.add('hidden');
    edit.classList.remove('hidden');
  } else {
    edit.classList.add('hidden');
    facts.classList.remove('hidden');
  }
}

// ── Profil yeniləməsini saxla ─────────────────────────────────
async function handleProfileUpdate() {
  const faculty = document.getElementById('dash-faculty-input')?.value?.trim() || '';
  const major   = document.getElementById('dash-major-input')?.value?.trim()  || '';
  const year    = document.getElementById('dash-year-input')?.value || '';

  const btn = document.getElementById('dash-profile-save-btn');
  const status = document.getElementById('dash-profile-save-status');
  if (btn) { btn.disabled = true; btn.textContent = t('dashSaving'); }
  status.textContent = '';

  const updates = { faculty, major, year };
  try {
    await updateUserProfile(updates);
    toggleProfileEdit(false);
  } catch {
    status.textContent = t('dashProfileSaveError');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('btnSave'); }
  }
}

async function _loadDashGpa(uid) {
  document.getElementById('dash-gpa').textContent = '—';
  try {
    const snap = await getDb().collection('users').doc(uid)
                              .collection('gpa').doc('main').get();
    if (getCurrentUser()?.uid !== uid) return;
    const gpa  = snap.exists ? (snap.data().current || 0) : 0;
    document.getElementById('dash-gpa').textContent = gpa ? gpa.toFixed(1) : '—';
  } catch (_) { /* Keep the placeholder. */ }
}

async function _loadRecentQuizzes(uid) {
  try {
    const snap = await getDb().collection('users').doc(uid)
                              .collection('quiz_results')
                              .orderBy('timestamp', 'desc')
                              .limit(4).get();

    if(getCurrentUser()?.uid!==uid || !window.DashboardLock?.allowed())return;
    const container = document.getElementById('dash-recent-quizzes');
    if (!container) return;

    if (snap.empty) {
      container.innerHTML = `<div class="dash-empty">${UNEC.ic('clipboard-check')}<span>${t('dashNoTests')}</span></div>`;
      return;
    }

    container.innerHTML = snap.docs.map(doc => {
      const d   = doc.data();
      const pct = d.incomplete?null:(d.percent ?? Math.round((d.score / d.total) * 100));
      const cls = pct >= 75 ? 'dash-quiz-good' : pct >= 50 ? 'dash-quiz-mid' : 'dash-quiz-bad';
      const icon = _subjectIcon(d.subject);
      return `
        <div class="dash-quiz-item ${cls}">
          <div class="dash-quiz-icon">${icon}</div>
          <div class="dash-quiz-subj">${_dashEsc(d.subject || '—')}${d.format==='written'?' · '+(d.mode==='midterm'?'Midterm':(lang==='en'?'Semester':'Semestr')):''}</div>
          <div class="dash-quiz-score">${d.incomplete?(lang==='en'?'Not graded':'Qiymətləndirilmədi'):_dashEsc(d.score)+'/'+_dashEsc(d.total)}</div>
          <div class="dash-quiz-pct">${pct===null?'—':_dashEsc(pct)+'%'}</div>
        </div>`;
    }).join('');
  } catch (e) {
    console.warn('[dashboard] quiz load xətası:', e);
  }
}

function _renderStreakStatus(progress) {
  const el   = document.getElementById('dash-streak-msg');
  const txt  = document.getElementById('dash-streak-msg-text');
  const ico  = document.getElementById('dash-streak-msg-icon');
  if (!el) return;
  const last  = progress.lastActive;
  const today = new Date().toISOString().slice(0, 10);
  const yest  = (() => { const d = new Date(); d.setDate(d.getDate()-1); return d.toISOString().slice(0,10); })();

  if (last === today) {
    if (txt) txt.textContent = t('dashStreakOk');
    if (ico) ico.innerHTML = _dashIcon('check_circle');
    el.className = 'dash-streak-msg dash-streak-ok';
  } else if (last === yest) {
    if (txt) txt.textContent = t('dashStreakWarn');
    if (ico) ico.innerHTML = _dashIcon('bolt');
    el.className = 'dash-streak-msg dash-streak-warn';
  } else {
    if (txt) txt.textContent = t('dashStreakDead');
    if (ico) ico.innerHTML = _dashIcon('cancel');
    el.className = 'dash-streak-msg dash-streak-dead';
  }
}

function toggleStreakInfo() {
  const panel = document.getElementById('streak-info-panel');
  const btn   = document.getElementById('dash-streak-msg');
  if (!panel) return;
  panel.classList.toggle('hidden');
  if (btn) btn.setAttribute('aria-expanded', String(!panel.classList.contains('hidden')));
}

// ── XP toast bildirişi ────────────────────────────────────────
function showXpToast(amount, reason) {
  const toast = document.getElementById('xp-toast');
  if (!toast) return;
  toast.textContent = `+${amount} XP — ${reason}`;
  toast.classList.add('xp-toast-show');
  setTimeout(() => toast.classList.remove('xp-toast-show'), 2800);
}

// ── Quiz bitdikdə avtomatik saxla ────────────────────────────
// features.js-dəki finishTest() sonrası çağırılır
async function onQuizFinished(subject, score, total, mistakes) {
  if (!isLoggedIn()) return;
  const xpGain = await saveQuizResult(subject, score, total, mistakes);
  if (xpGain) showXpToast(xpGain, t('dashXpQuizDone'));
}

// ── GPA yeniləndikdə hook ─────────────────────────────────────
async function onGpaUpdated(current, history) {
  if (!isLoggedIn()) return;
  await saveGpaUpdate(current, history);
  // Dashboard stat-ı dərhal yenilə
  const gpaEl = document.getElementById('dash-gpa');
  if (gpaEl) gpaEl.textContent = current.toFixed(1);
}

// ── PDF açılışı hook ──────────────────────────────────────────
async function onPdfOpened(subject, fileName) {
  await logPdfOpen(subject, fileName);
  if (!isLoggedIn()) return;
  // Streak yeniləndi — profili yenidən yüklə və dashboard-u refresh et
  const uid = getCurrentUser().uid;
  try {
    const snap = await getDb().collection('users').doc(uid)
                              .collection('progress').doc('main').get();
    const data = snap.data() || {};
    // dash-streak-ı dərhal yenilə
    const streakEl = document.getElementById('dash-streak');
    if (streakEl) streakEl.textContent = data.streak || 0;
    _renderStreakStatus(data);
  } catch(e) {}
}

// ── Auth form submit handlers ─────────────────────────────────
function handleLoginSubmit() {
  const email    = document.getElementById('login-email')?.value?.trim();
  const password = document.getElementById('login-password')?.value;
  if (!email || !password) return;
  signInWithEmail(email, password);
}

function handleRegisterSubmit() {
  const name     = document.getElementById('reg-name')?.value?.trim();
  const email    = document.getElementById('reg-email')?.value?.trim();
  const password = document.getElementById('reg-password')?.value;
  if (!name || !email || !password) return;
  signUpWithEmail(email, password, name);
}

function handleResetSubmit() {
  const email = document.getElementById('reset-email')?.value?.trim();
  if (!email) return;
  sendPasswordReset(email);
}

// ── Köməkçi ──────────────────────────────────────────────────
function _formatDate() {
  return UNEC.formatCivilDate(StudyPlanner.today());
}

function _dashEsc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Köhnə Material Symbols adı → yeni ikon (UNEC.mi); UNEC yüklənməyibsə boş qalır
function _dashIcon(materialName) {
  return (window.UNEC && UNEC.mi) ? UNEC.mi(materialName) : '';
}

// Saxlanmış kurs dəyəri ("1-ci kurs") → seçilmiş dildə etiket
function _yearLabel(year) {
  const m = /^(\d)-/.exec(year || '');
  return m ? t('dashYear' + m[1]) : year;
}

// ── Dashboard tab göstər (giriş olmadan) ─────────────────────
function openDashboardTab() {
  if (!isLoggedIn()) {
    openAuthModal('login');
    return;
  }
  switchBottomTab('dashboard');
}

// ── Fənn ikonu ────────────────────────────────────────────────
function _subjectIcon(subject) {
  const name = (typeof subjectIconName === 'function') ? subjectIconName(subject || '') : 'book-open';
  return `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// ── Quiz nəticələri modali ────────────────────────────────────
async function openQuizResultsModal() {
  if (!window.DashboardLock?.allowed()) return;
  const overlay = document.getElementById('quizResultsOverlay');
  const body    = document.getElementById('quiz-results-body');
  if (!overlay || !body) return;
  overlay.classList.remove('hidden');
  body.innerHTML = `<div class="quiz-results-loading">${t('loadingText')}</div>`;

  if (!isLoggedIn()) {
    body.innerHTML = `<div class="quiz-results-empty">${t('dashQrLogin')}</div>`;
    return;
  }

  const resultOwner=getCurrentUser().uid;
  try {
    const snap = await getDb()
      .collection('users').doc(resultOwner)
      .collection('quiz_results')
      .orderBy('timestamp', 'desc')
      .limit(20).get();

    if(getCurrentUser()?.uid!==resultOwner || !window.DashboardLock?.allowed())return;
    if (snap.empty) {
      body.innerHTML = `<div class="quiz-results-empty">${t('dashNoTests')}</div>`;
      return;
    }

    body.innerHTML = snap.docs.map(doc => {
      const d   = doc.data();
      const pct = d.incomplete?null:(d.percent ?? Math.round((d.score / d.total) * 100));
      const cls = pct >= 75 ? 'qr-good' : pct >= 50 ? 'qr-mid' : 'qr-bad';
      const icon = _subjectIcon(d.subject);
      const ts   = d.timestamp?.toDate
        ? d.timestamp.toDate().toLocaleDateString(lang === 'en' ? 'en-GB' : 'az-AZ', { day:'numeric', month:'short' })
        : '';
      return `
        <div class="qr-item">
          <div class="qr-icon">${icon}</div>
          <div class="qr-info">
            <div class="qr-subj">${_dashEsc(d.subject || '—')}${d.format==='written'?' · '+(d.mode==='midterm'?'Midterm':(lang==='en'?'Semester':'Semestr')):''}</div>
            <div class="qr-date">${ts}</div>
          </div>
          <div class="qr-right">
            <div class="qr-score">${d.incomplete?(lang==='en'?'Not graded':'Qiymətləndirilmədi'):_dashEsc(d.score)+'/'+_dashEsc(d.total)}</div>
            <div class="qr-pct ${cls}">${pct===null?'—':_dashEsc(pct)+'%'}</div>
          </div>
        </div>`;
    }).join('');
  } catch (e) {
    body.innerHTML = `<div class="quiz-results-empty">${t('appLoadFailed')}</div>`;
    console.warn('[dashboard] quiz modal xəta:', e);
  }
}

function closeQuizResultsModal() {
  const overlay = document.getElementById('quizResultsOverlay');
  if (overlay) overlay.classList.add('hidden');
}

// Dil dəyişəndə dinamik mətnləri (salam, tarix, streak, rank, badgelər) yenilə
window.addEventListener('unec:langchange', () => {
  if (document.body.getAttribute('data-route') !== 'dashboard') return;
  if (!document.getElementById('dash-profile-edit')?.classList.contains('hidden')) {
    renderProfileChoices({ faculty: document.getElementById('dash-faculty-input')?.value, major: document.getElementById('dash-major-input')?.value });
  }
  if (typeof isLoggedIn === 'function' && isLoggedIn() && typeof renderDashboard === 'function') renderDashboard();
});
