// ============================================================
// UI.JS
// İçindəkilər:
// - Naviqasiya (goTo, getCurrentView)
// - Render — Kurslar (renderCourses, openSubjects, switchTab)
// - Render — Fənlər (renderSubjects)
// - İxtisas filtri (setMajor, renderMajorFilter, subjectMatchesMajor, fənn şifri)
// - Render — PDF Səhifəsi (openPDFs)
// - Render — Əlavələr (renderExtras)
// - Render — Seçilmişlər (renderFavorites, removeFavAndRefresh)
// - Sevimlilər (getFavorites, toggleFavorite, removeFavAndRefresh)
// - Axtarış (initSearch, clearSearch, filterSubjects)
// - Qlobal Event Delegation — PDF düymələri
// - Xəta Bildiriş Modal (openReportModal, closeReportModal, sendReport)
// - Məlumat Paneli (toggleInfoPanel, closeInfoPanel)
// - Easter Egg
// - Təşəkkürlər Modali
// - Klaviatura — ESC
// - (Sidebar → app-core.js: drawer)
// - About / Privacy / Terms Modal
// - (Naviqasiya / router → app-core.js)
// - Başlanğıc (computeStats, applyTranslations, renderCourses, initSearch)
// ============================================================
// NOT (v2): marşrutlama, drawer, sheet və toast app-core.js-ə; material siyahısı/detalı
// app-materials.js-ə; ana səhifə/daha çox app-screens.js-ə köçürülüb. Bu fayl köhnə
// kurs → fənn → PDF iyerarxiyasının məntiqini, ixtisas filtrini, xəta bildirişini və
// modalları saxlayır.

let currentCourse   = null;
let currentSubject  = null;

// Kurslar bölməsinin daxili görünüşləri (#view-*)
const COURSE_VIEWS = ['materials', 'material', 'home', 'subjects', 'pdfs'];

// ── getCurrentView ───────────────────────────────────────────
function getCurrentView() {
  const v = COURSE_VIEWS.find(n => {
    const el = document.getElementById('view-' + n);
    return el && !el.classList.contains('hidden');
  });
  return v || 'materials';
}

// ── goTo — Kurslar daxilində görünüşü göstərir (marşrutu router idarə edir) ──
function goTo(view) {
  COURSE_VIEWS.forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.toggle('hidden', v !== view);
  });
  clearSearch();
  if (view === 'home') renderCourses();
  if (view !== 'pdfs') {
    // köhnə fənnin kartlarını (və onlara bağlı reytinq dinləyicilərini) saxlama
    const items = document.getElementById('pdf-items');
    if (items) items.replaceChildren();
    if (typeof unsubscribeSubjectChat === 'function') unsubscribeSubjectChat();
    if (typeof unsubscribePdfRatings  === 'function') unsubscribePdfRatings();
  }
  if (view !== 'material') {
    const md = document.getElementById('view-material');
    if (md) md.replaceChildren();
  }
}

// ── Fayl açma / yükləmə ─────────────────────────────────────
// Açma: istifadəçi jestinin içində, sinxron window.open (gecikmə pop-up blokuna səbəb olurdu).
function openFileUrl(url) {
  let w = null;
  try { w = window.open(url, '_blank'); } catch (e) { w = null; }
  if (w) { try { w.opener = null; } catch (e) {} return true; }
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  document.body.appendChild(a); a.click(); a.remove();
  return false;
}

// Yükləmə: fayl başqa domendədir (R2), ona görə <a download> işləmir. Əvvəl blob kimi çəkirik;
// CORS / şəbəkə səbəbilə alınmasa, fayl yeni pəncərədə açılır (istifadəçi oradan saxlaya bilər).
async function downloadFileUrl(url, file) {
  showPdfLoading(true);
  const name = String(file || url).split('/').pop() || 'material.pdf';
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    const obj  = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = obj; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(obj), 10000);
    hidePdfLoading();
    if (window.UNEC) UNEC.toast(t('downloadStarted'));
  } catch (e) {
    console.warn('[download] birbaşa yükləmə alınmadı, fayl açılır:', e);
    hidePdfLoading();
    openFileUrl(url);
    if (window.UNEC) UNEC.toast(t('downloadFallback'), 'error');
  }
}

// ── Qlobal Event Delegation — PDF düymələri ──────────────────
function handlePdfClick(e) {
  const btn = e.target.closest('[data-action="open"], [data-action="download"]');
  if (!btn || !btn.dataset.url) return;

  const url      = btn.dataset.url;
  const file     = btn.dataset.file;
  const action   = btn.dataset.action;
  const category = btn.dataset.category || 'PDF';

  if (action === 'open') {
    if (typeof gtag === 'function') gtag('event', 'pdf_click', { event_category: category, event_label: file });
    if (typeof onPdfOpened === 'function') { try { onPdfOpened(category, file); } catch (err) {} }
    openFileUrl(url);
  } else {
    if (typeof gtag === 'function') gtag('event', 'pdf_download', { event_category: category, event_label: file });
    downloadFileUrl(url, file);
  }
}
document.addEventListener('click', handlePdfClick);

// ── Axtarış ──────────────────────────────────────────────────
function initSearch() {
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  if (!searchInput) return;
  searchInput.placeholder = translations[lang].searchPlaceholder;
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim().toLowerCase();
    searchClear.classList.toggle('visible', query.length > 0);
    filterSubjects(query);
  });
}

function clearSearch() {
  const searchInput       = document.getElementById('searchInput');
  const searchClear       = document.getElementById('searchClear');
  const searchResultsInfo = document.getElementById('searchResultsInfo');
  if (searchInput) {
    searchInput.value = '';
    if (searchClear)       searchClear.classList.remove('visible');
    if (searchResultsInfo) searchResultsInfo.textContent = '';
    filterSubjects('');
  }
}

function filterSubjects(query) {
  const grid = document.getElementById('subjects-grid');
  if (!grid) return;
  const cards           = grid.querySelectorAll('.subject-card');
  const semesterHeaders = grid.querySelectorAll('.semester-header');
  const searchResultsInfo = document.getElementById('searchResultsInfo');
  let visibleCount = 0;
  const normalizedQuery = UNEC.normAz(query);

  cards.forEach(card => {
    const subjectName = UNEC.normAz(card.querySelector('h4').textContent);
    const subjectCode = (card.dataset.code || '').toLowerCase();
    const matches = !normalizedQuery || subjectName.includes(normalizedQuery) || (subjectCode && subjectCode.includes(normalizedQuery));
    card.style.display = matches ? 'flex' : 'none';
    if (matches) visibleCount++;
  });

  semesterHeaders.forEach(header => {
    let next=header.nextElementSibling,visible=false;
    while(next&&!next.classList.contains('semester-header')){if(next.classList.contains('subject-card')&&next.style.display!=='none')visible=true;next=next.nextElementSibling;}
    header.style.display=visible?'':'none';
  });

  if (searchResultsInfo) {
    searchResultsInfo.textContent = query ? UNEC.tr('subjectSearchCount', { n: visibleCount }) : '';
  }
}

// ── Render — Kurslar (Fənlər üzrə: kurs kartları) ───────────
const IC_SVG = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function renderCourses() { /* Old entry point retained; the catalogue now opens at subjects. */ }

// Köhnə kod adı: kursa keç (router vasitəsilə)
function openSubjects(courseName) {
  if (window.UNEC) UNEC.go('/courses/subjects/' + encodeURIComponent(courseName));
}

// Router çağırır: kursun fənlər siyahısını göstər
function showSubjects(courseName) {
  const year=Number.parseInt(courseName||localStorage.getItem('materials_year')||'1',10);
  currentCourse=([1,2,3,4].includes(year)?year:1)+'-ci kurs';
  if(year===3)currentCourse='3-cü kurs';if(year===4)currentCourse='4-cü kurs';
  localStorage.setItem('materials_year',String(parseInt(currentCourse,10)));
  const bc = document.getElementById('bc-course');
  if (bc) bc.textContent = lang==='en'?'Year '+parseInt(currentCourse,10):currentCourse;
  goTo('subjects');
  switchTab('subjects');
  renderSubjects(currentCourse);
}

function switchTab(tab) {
  ['subjects', 'extras', 'favorites'].forEach(t => {
    const btn = document.getElementById(`tab-${t}-btn`);
    btn.classList.toggle('active', t === tab);
    btn.setAttribute('aria-selected', String(t === tab));
    document.getElementById(`tab-${t}-content`).classList.toggle('hidden', t !== tab);
  });
  clearSearch();
  const bar = document.getElementById('searchBarContainer');
  if (bar) bar.classList.toggle('hidden', tab !== 'subjects');
  if (tab === 'favorites') renderFavorites();
  if (tab === 'extras')    renderExtras();
}

// ── Render — Əlavələr ────────────────────────────────────────
function renderExtras() {
  const tx   = translations[lang];
  const list = document.getElementById('extras-list');
  const items = UNEC.extraEntries(currentCourse);
  if (items.length === 0) {
    list.innerHTML = `<div class="empty-favs">${tx.noExtras}</div>`;
    return;
  }
  list.innerHTML = items.map(UNEC.richCardHTML).join('');
  UNEC.fetchRatings(items);
}

// ── Render — Seçilmişlər (cari kurs üzrə) ────────────────────
function renderFavorites() {
  const tx   = translations[lang];
  const list = document.getElementById('favorites-list');
  const items = UNEC.favoriteEntries();
  if (items.length === 0) {
    list.innerHTML = `<div class="empty-favs">${tx.noFavorites}</div>`;
    return;
  }
  list.innerHTML = items.map(UNEC.richCardHTML).join('');
  if (typeof renderAllPdfRatings === 'function') renderAllPdfRatings();
}

function removeFavAndRefresh(filePath) {
  toggleFavorite(filePath);
  renderFavorites();
}

// ── İxtisas filtri ───────────────────────────────────────────
// Vahid kataloqda ixtisas uyğunluğu həmin planın bütün semestrləri üzrə yoxlanır.
// Mənbə: scripts/curriculum.js — CURRICULUM_DATA (code / codes) və CURRICULUM_CODES.
// 1) pdfs.js-də fənnə  code: "00591"  yazılıbsa → şifr ixtisasın həmin kurs şifrlərindədirsə göstərilir.
// 2) Ad ilə də yoxlanılır (eyni fənnin şifri ixtisaslara görə fərqli ola bilər, məs. Xarici dil;
//    şifr yazılmamış fənlər də beləcə tapılır).
// 3) Əl ilə təyin üçün pdfs.js-də (kursdan asılı olmayaraq):  majors: ["ecology", "statistics"]
// 4) Tudifak çipi həmin fənləri ayrıca süzür; "Hamısı" bütün fənləri göstərir.
const MAJOR_LS_KEY = 'subjects_major_filter';

// ── Tudifak bölməsi ──────────────────────────────────────────
// Bu fənlər ayrıca "Tudifak" çipində görünür; heç bir ixtisasda və "Hamısı"-da çıxmır.
// Siyahı pdfs.js-dəki fənn adlarıdır. Yeni fənn əlavə etmək üçün ya bura yazın,
// ya da pdfs.js-də həmin fənnə  tudifak: true  əlavə edin.
const TUDIFAK_KEY   = 'tudifak';
const TUDIFAK_LABEL = 'Tudifak';
const TUDIFAK_SUBJECTS = [
  'Liner cebir ve matematiksel analiz',
  'Azerbaycanın tarihi',
  'Bilgi işlem teknolojileri',
  'Yönetim ve organizasyon',
  'Olasılık teorisi ve matematiksel istatistik'
];

const MAJOR_I18N_KEYS = {
  computerScience: 'currSpecComputerScience',
  ecologicalEngineering: 'currSpecEcologicalEngineering',
  electricalEngineering: 'currSpecElectricalEngineering',
  informationTechnology: 'currSpecInformationTechnology',
  informationSecurity: 'currSpecInformationSecurity',
  communicationEngineering: 'currSpecCommunicationEngineering',
  computerEngineering: 'currSpecComputerEngineering',
  mechanicalEngineering: 'currSpecMechanicalEngineering',
  materialsEngineering: 'currSpecMaterialsEngineering',
  industrialEngineering: 'currSpecIndustrialEngineering',
  economics: 'currSpecEconomics', finance: 'currSpecFinance', accounting: 'currSpecAccounting',
  management: 'currSpecManagement', marketing: 'currSpecMarketing', design: 'currSpecDesign',
  foodEngineering: 'currSpecFoodEng', internationalRelations: 'currSpecIntlRelations',
  internationalTradeLogistics: 'currSpecIntlTrade', ecology: 'currSpecEcology',
  statistics: 'currSpecStatistics', publicAdministration: 'currSpecPublicAdmin',
  businessManagement: 'currSpecBusinessMgmt', tourism: 'currSpecTourism', socialWork: 'currSpecSocialWork'
};

// Eyni fənnin fərqli yazılışları (pdfs.js adı → curriculum.js adı)
// Qeyd: Türkcə adlı fənlər (Tudifak) buraya bağlanmır — onlar ayrıca bölmədədir.
const SUBJECT_ALIASES = {
  'Azərbaycan tarixi': 'Azərbaycanın tarixi'
};

function normSubjectName(raw) {
  let s = String(raw || '').trim();
  // "Seçmə fənn - 1 (Qiymət siyasəti)" → "Qiymət siyasəti"
  const sel = s.match(/^seçmə fənn\s*(?:-\s*\d+)?\s*\((.+)\)\s*$/i);
  if (sel) s = sel[1];
  s = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
       .replace(/ı/g, 'i').replace(/ə/g, 'e')
       .replace(/kompyuter/g, 'komputer')
       .replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
  // Xarici dil: A1/A2/B1/B1+ (pdfs.js)  ↔  -1/-2/-3/-4 (curriculum.js)
  s = s.replace(/^xarici dilde isguzar ve akademik kommunikasiya\s*-?\s*(a1|a2|b1\+|b1|[1-4])$/,
    (_, l) => 'xarici dil ' + ({ a1: 1, a2: 2, b1: 3, 'b1+': 4 }[l] || l));
  // Boşluqsuz müqayisə ("idarəedilməsi" ≈ "idarə edilməsi")
  return s.replace(/\s+/g, '');
}

let _aliasNorm = null;
function canonSubjectName(raw) {
  if (!_aliasNorm) {
    _aliasNorm = {};
    Object.entries(SUBJECT_ALIASES).forEach(([a, b]) => { _aliasNorm[normSubjectName(a)] = normSubjectName(b); });
  }
  const n = normSubjectName(raw);
  return _aliasNorm[n] || n;
}

const _majorIndexCache = Object.create(null);

// İxtisasın kurs üzrə şifr və fənn adı indeksi: { codes: {1..4: Set}, names: {1..4: Set} }
function getMajorIndex(majorKey) {
  if (_majorIndexCache[majorKey]) return _majorIndexCache[majorKey];
  const mk  = () => ({ 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() });
  const idx = { codes: mk(), names: mk(), semestersByName: new Map(), semestersByCode: new Map() };
  const record = (map, key, sem) => {
    if (!map.has(key)) map.set(key, new Set());
    if (sem >= 1 && sem <= 8) map.get(key).add(sem);
  };
  function addRow(row, sem, fromPlan) {
    const course = Math.min(4, Math.max(1, Math.ceil(sem / 2)));
    const name = canonSubjectName(row.name);
    record(idx.semestersByName, name, sem);
    if (row.name) idx.names[course].add(name);
    for (const code of [row.code, ...(row.codes || [])]) {
      if (!code) continue;
      record(idx.semestersByCode, String(code), sem);
      // Only the study plan uses alternate codes for the course filter.
      if (fromPlan || code === row.code) idx.codes[course].add(String(code).trim());
    }
  }

  const major = typeof CURRICULUM_DATA !== 'undefined' ? CURRICULUM_DATA[majorKey] : null;
  for (let sem = 1; sem <= 8; sem++) {
    for (const row of major?.['semester' + sem] || []) addRow(row, sem, true);
  }
  const src = typeof CURRICULUM_CODES !== 'undefined' ? CURRICULUM_CODES[majorKey] : null;
  for (const key of ['general', 'major', 'practice']) {
    for (const row of src?.[key] || []) addRow(row, row.semester, false);
  }
  for (const key of ['generalElectives', 'majorElectives']) {
    for (const block of src?.[key] || []) {
      for (const row of block.subjects || []) addRow(row, block.semester, false);
    }
  }
  return (_majorIndexCache[majorKey] = idx);
}

// Fənnin şifri: fənn səviyyəsində code, yoxdursa PDF-lərdən birincisi
function getSubjectCode(subj) {
  if (subj && subj.code) return String(subj.code).trim();
  const p = subj && Array.isArray(subj.pdfs) ? subj.pdfs.find(x => x.code) : null;
  return p ? String(p.code).trim() : '';
}

// "1-ci kurs" → 1,  "3-cü kurs" → 3  (tanınmasa null → bütün kurslar)
function courseNumber(courseName) {
  const n = parseInt(courseName, 10);
  return (n >= 1 && n <= 4) ? n : null;
}

let _tudifakSet = null;
function isTudifakSubject(subjectName, subj) {
  if (subj && subj.tudifak === true) return true;
  if (!_tudifakSet) _tudifakSet = new Set(TUDIFAK_SUBJECTS.map(normSubjectName));
  return _tudifakSet.has(normSubjectName(subjectName));
}

function isValidMajorKey(key) {
  return key === 'all' || key === TUDIFAK_KEY ||
    (typeof CURRICULUM_DATA !== 'undefined' && Object.hasOwn(CURRICULUM_DATA, key));
}

// Prepare the comparison once when checking a subject against every major.
function subjectMajorFilter(subjectName, subj) {
  const tudifak = isTudifakSubject(subjectName, subj);
  const codes = [getSubjectCode(subj), ...(subj.codes || []), ...(subj.pdfs || []).map(pdf => pdf.code)].filter(Boolean).map(String);
  const name = canonSubjectName(subjectName);
  return (majorKey, courseNo) => {
    if (majorKey === TUDIFAK_KEY) return tudifak;
    if (!majorKey || majorKey === 'all') return true;
    if (tudifak) return false;
    if (Array.isArray(subj.majors) && subj.majors.includes(majorKey)) return true;
    const idx = getMajorIndex(majorKey);
    const courses = courseNo ? [courseNo] : [1, 2, 3, 4];
    return courses.some(c => idx.names[c].has(name) || codes.some(code => idx.codes[c].has(code)));
  };
}

function subjectMatchesMajor(subjectName, subj, majorKey, courseNo) {
  return subjectMajorFilter(subjectName, subj)(majorKey, courseNo);
}

function codeBadgeHTML(code) {
  return code ? `<span class="code-badge" title="Fənn şifri">${code}</span>` : '';
}

function getSelectedMajor() {
  let key = 'all';
  try { key = localStorage.getItem(MAJOR_LS_KEY) || 'all'; } catch (e) {}
  if (!isValidMajorKey(key)) key = 'all';
  return key;
}

function setMajor(key) {
  if (!isValidMajorKey(key)) key = 'all';
  try { localStorage.setItem(MAJOR_LS_KEY, key); } catch (e) {}
  if (typeof gtag === 'function') gtag('event', 'major_filter', { event_category: 'Filter', event_label: key });
  renderSubjects(currentCourse);
  const si = document.getElementById('searchInput');
  if (si && si.value.trim()) filterSubjects(si.value.trim().toLowerCase());
}

// Yalnız ixtisas sırasını sürüşdür, səhifənin şaquli mövqeyini saxla.
function revealMajor(chips, chip) {
  const left = chip.offsetLeft;
  const right = left + chip.offsetWidth;
  if (left < chips.scrollLeft || right > chips.scrollLeft + chips.clientWidth) {
    chips.scrollLeft = left - (chips.clientWidth - chip.offsetWidth) / 2;
  }
}

function initMajorScroll(chips) {
  const previous = chips.previousElementSibling;
  const next = chips.nextElementSibling;

  function updateArrows() {
    const start = chips.scrollLeft <= 1;
    const end = chips.scrollLeft + chips.clientWidth >= chips.scrollWidth - 1;
    if (start && document.activeElement === previous) next.focus({ preventScroll: true });
    if (end && document.activeElement === next) previous.focus({ preventScroll: true });
    previous.disabled = start;
    next.disabled = end;
  }

  function move(direction) {
    chips.scrollBy({
      left: direction * chips.clientWidth * 0.8,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  chips.addEventListener('scroll', updateArrows, { passive: true });
  chips.addEventListener('click', event => {
    const chip = event.target.closest('.major-chip');
    if (chip) setMajor(chip.dataset.major);
  });
  chips.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const chip = event.target.closest('.major-chip');
    if (!chip) return;
    let target;
    switch (event.key) {
      case 'ArrowLeft': target = chip.previousElementSibling; break;
      case 'ArrowRight': target = chip.nextElementSibling; break;
      case 'Home': target = chips.firstElementChild; break;
      case 'End': target = chips.lastElementChild; break;
      default: return;
    }
    event.preventDefault();
    if (target) {
      target.focus({ preventScroll: true });
      revealMajor(chips, target);
    }
  });
  new ResizeObserver(() => {
    if (!chips.clientWidth) return;
    const active = chips.querySelector(':focus') || chips.querySelector('.active');
    if (active) revealMajor(chips, active);
    updateArrows();
  }).observe(chips);
}

function renderMajorFilter() {
  if (typeof CURRICULUM_DATA === 'undefined') return;
  const chips = document.getElementById('major-chips');
  const picker = document.getElementById('majorSelect');
  document.getElementById('major-filter').hidden = false;

  // Düymələri yenidən yaratmadan dil və seçim vəziyyətini yenilə.
  if (!chips.childElementCount) {
    for (const key of ['all', ...Object.keys(CURRICULUM_DATA), TUDIFAK_KEY]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'major-chip';
      chip.dataset.major = key;
      chips.append(chip);
      picker.add(new Option('', key));
    }
    picker.onchange = () => setMajor(picker.value);
    initMajorScroll(chips);
  }

  const t = translations[lang];
  const selected = getSelectedMajor();
  for (const [i,chip] of Array.from(chips.children).entries()) {
    const key = chip.dataset.major;
    const label = key === 'all' ? t.majorAll : key === TUDIFAK_KEY ? TUDIFAK_LABEL :
      t[MAJOR_I18N_KEYS[key]] || CURRICULUM_DATA[key].name;
    if (chip.textContent !== label) {
      chip.textContent = label;
      picker.options[i].text = label;
    }
    chip.classList.toggle('active', key === selected);
    chip.setAttribute('aria-pressed', String(key === selected));
  }
  picker.value = selected;
  revealMajor(chips, chips.querySelector('.active'));
}

// ── Render — Fənlər (Semester qrupları ilə) ──────────────────
const SUBJECT_ICONS = ['book-open', 'calculator', 'chart', 'layers', 'graduation-cap', 'target', 'file-text',
  'globe', 'sparkles', 'users', 'clipboard-check', 'calendar-days', 'lightbulb', 'zap', 'palette', 'settings'];

// Prefer the plan's subject name over shared codes (e.g. language levels A1/A2).
function materialSubjectSemesters(name,subj,majorKey) {
  const keys=majorKey==='all'?(typeof CURRICULUM_DATA==='undefined'?[]:Object.keys(CURRICULUM_DATA)):[majorKey];
  const result=new Set(),normalized=canonSubjectName(name);
  const codes=new Set([getSubjectCode(subj),...(subj.codes||[]),...(subj.pdfs||[]).map(p=>p.code)].filter(Boolean).map(String));
  for (const key of keys) {
    const {semestersByName, semestersByCode} = getMajorIndex(key);
    const exact = semestersByName.get(normalized);
    if (exact) {
      for (const sem of exact) result.add(sem);
    } else {
      for (const code of codes) {
        for (const sem of semestersByCode.get(code) || []) result.add(sem);
      }
    }
  }
  if(!result.size&&(majorKey==='all'||majorKey===TUDIFAK_KEY)&&typeof MATERIAL_IDENTITIES!=='undefined'){
    for(const pdf of subj.pdfs||[])for(const old of MATERIAL_IDENTITIES['pdf/'+pdf.file]||[]){const year=parseInt(old.course,10);if(year&&old.semester)result.add((year-1)*2+old.semester);}
  }
  return [...result].sort((a,b)=>a-b);
}

function renderSubjects(courseName) {
  const t    = translations[lang];
  const grid = document.getElementById('subjects-grid');
  grid.replaceChildren();
  renderMajorFilter();

  const majorKey   = getSelectedMajor(),year=parseInt(currentCourse||courseName||'1',10);
  const yearFocused=document.activeElement?.closest?.('#materials-year-picker');
  let years=document.getElementById('materials-year-picker');
  if(!years){years=document.createElement('section');years.id='materials-year-picker';years.className='material-year-picker';document.getElementById('major-filter')?.after(years);}
  years.innerHTML=`<div class="major-filter-label" id="materials-year-label">${lang==='en'?'Study year':'Kurs seçimi'}</div><div class="material-year-options" role="group" aria-labelledby="materials-year-label">`+[1,2,3,4].map(n=>{
    const label=lang==='en'?'Year '+n:n+(n<3?'-ci':'-cü')+' kurs';
    return `<button type="button" aria-pressed="${n===year}" onclick="openSubjects('${n}')"><strong>${label}</strong><small>${lang==='en'?'Semesters':'Semestr'} ${(n-1)*2+1}–${n*2}</small></button>`;
  }).join('')+'</div>';

  if(yearFocused)years.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  const semesters = new Map(), counts = new Map();
  const majorKeys = typeof CURRICULUM_DATA === 'undefined' ? [] : Object.keys(CURRICULUM_DATA);
  const allEntries = Object.entries(UNEC.getSubjectCatalog())
    .filter(([name, subj]) => {
      const count = majorKey === 'all' ? subj.entries.length : UNEC.entriesForSubject(currentCourse, name).length;
      counts.set(name, count);
      return count > 0;
    })
    .filter(([name, subj]) => {
      if(majorKey!=='all')return subjectMatchesMajor(name,subj,majorKey,year);
      if(typeof MATERIAL_IDENTITIES==='undefined')return true;
      const matches = subjectMajorFilter(name, subj);
      if (majorKeys.some(key => matches(key, year))) return true;
      if (majorKeys.some(key => matches(key, null))) return false;
      return subj.pdfs.some(p=>!(MATERIAL_IDENTITIES['pdf/'+p.file]||[]).length||(MATERIAL_IDENTITIES['pdf/'+p.file]||[]).some(old=>parseInt(old.course,10)===year));
    })
    .filter(([name, subj]) => {
      const sems = materialSubjectSemesters(name, subj, majorKey);
      semesters.set(name, sems);
      return !sems.length || sems.some(sem => Math.ceil(sem / 2) === year);
    })
    .sort(([a], [b]) => a.localeCompare(b, 'az'));

  if (allEntries.length === 0) {
    grid.innerHTML = `<div class="empty-favs" style="grid-column:1/-1;">${t.noMajorSubjects}</div>`;
    return;
  }


  let iconIndex = 0;

  function renderGroup(entries, labelText) {
    if (entries.length === 0) return;
    const heading=document.createElement('h2');heading.className='semester-header material-semester-header';heading.innerHTML=`<span>${IC_SVG(labelText===t.semesterFall?'sun':'book-open')}${UNEC.esc(labelText)}</span><small>${entries.length} ${lang==='en'?'subjects':'fənn'}</small>`;grid.appendChild(heading);

    entries.forEach(([subjectName, subj]) => {
      const a = document.createElement('a');
      a.className = 'subject-card animate-in';
      a.href = '#/courses/subjects/'+encodeURIComponent(currentCourse)+'/'+encodeURIComponent(subjectName);
      const subjCodes = [...new Set([getSubjectCode(subj), ...(subj.codes || []), ...subj.pdfs.map(p=>p.code)].filter(Boolean))];
      a.dataset.code = subjCodes.join(' ');
      const safeName = String(subjectName).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      a.innerHTML = `
        <div class="subject-icon">${IC_SVG(SUBJECT_ICONS[iconIndex % SUBJECT_ICONS.length])}</div>
        <div class="subject-info">
          <h4>${safeName}</h4>
          <div class="pdf-count">
            ${subjCodes.map(codeBadgeHTML).join('')}
            ${[...new Set(subj.pdfs.map(p=>p.type||subj.type))].map(getTypeBadgeHTML).join('')}
            <span class="pdf-badge">PDF ${counts.get(subjectName)}</span>
          </div>
        </div>
        ${IC_SVG('chevron-right')}
      `;
      grid.appendChild(a);
      iconIndex++;
    });
  }

  renderGroup(allEntries.filter(([name])=>semesters.get(name).includes(year*2-1)),t.semesterFall);
  renderGroup(allEntries.filter(([name])=>semesters.get(name).includes(year*2)),t.semesterSpring);
  renderGroup(allEntries.filter(([name])=>!semesters.get(name).length),lang==='en'?'Semester not specified':'Semestr məlumatı yoxdur');
}

// ── PDF Səhifəsi ─────────────────────────────────────────────
// Köhnə kod adı: fənnə keç (router vasitəsilə)
function openPDFs(subjectName) {
  if (window.UNEC) UNEC.go('/subject/' + encodeURIComponent(subjectName));
}

// Router çağırır
function showPdfs(courseName, subjectName) {
  const subj = UNEC.getSubjectCatalog()[subjectName];
  currentCourse = courseName && data[courseName]?.subjects[subjectName] ? courseName : subj.legacyCourse;
  currentSubject = subjectName;
  const type  = subj.type;
  const notes = EXAM_NOTES[type] || [];

  goTo('pdfs');

  document.getElementById('bc-subject').textContent = subjectName;

  const entries = UNEC.entriesForSubject(courseName, subjectName);
  document.getElementById('subject-hero').innerHTML = UNEC.subjectHeroHTML(courseName, subjectName, subj, entries);

  const existing = document.getElementById('subject-info-panel');
  if (existing) existing.remove();

  const panel = document.createElement('div');
  panel.id        = 'subject-info-panel';
  panel.className = 'info-panel hidden';
  panel.innerHTML = `
    <div class="info-panel-inner info-panel-${type}">
      <div class="info-panel-header">
        <span class="info-panel-title">${type === 'test' ? '<span class="material-symbols-outlined msi">desktop_windows</span> Elektron-test haqqında' : '<span class="material-symbols-outlined msi">edit</span> Elektron-yazılı haqqında'}</span>
        <button class="info-panel-close" onclick="closeInfoPanel()" aria-label="Bağla">✕</button>
      </div>
      <ul class="info-panel-list">
        ${notes.map(n => `<li>${n}</li>`).join('')}
      </ul>
    </div>
  `;
  document.querySelector('.pdf-section-header').appendChild(panel);

  const list = document.getElementById('pdf-items');
  list.innerHTML = entries.map(m => UNEC.richCardHTML(m, { subjectPreview: true })).join('');

  const reportBtn = document.createElement('button');
  reportBtn.type = 'button';
  reportBtn.className = 'report-error-btn';
  reportBtn.innerHTML = `${IC_SVG('flag')}<span>${t('mdReport')}</span>`;
  reportBtn.onclick = () => openReportModal(subjectName, currentCourse);
  list.appendChild(reportBtn);

  UNEC.afterSubjectRender(entries);
  if (typeof renderSubjectChat === 'function') renderSubjectChat(currentCourse, subjectName, entries);
}

// ── Sevimlilər ────────────────────────────────────────────────
// Favorites are scoped to the current account, with an offline device cache.
function getFavorites() {
  try {
    const v = JSON.parse(window.UNECStudy.getItem('favorites'));
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}

function toggleFavorite(filePath) {
  let favs = getFavorites();
  const on = !favs.includes(filePath);
  favs = on ? favs.concat(filePath) : favs.filter(f => f !== filePath);
  try { window.UNECStudy.setItem('favorites', JSON.stringify(favs)); } catch (e) {}
  document.querySelectorAll('[data-fav]').forEach(b => {
    if (b.dataset.fav !== filePath) return;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
    const label = t(on ? 'appFavRemove' : 'appFavAdd');
    b.setAttribute('aria-label', label);
    b.title = label;
  });
  if (window.UNEC) UNEC.toast(t(on ? 'favAdded' : 'favRemoved'));
  window.dispatchEvent(new CustomEvent('unec:favchange'));
  return on;
}

document.addEventListener('click', function (e) {
  const b = e.target.closest('[data-fav]');
  if (!b) return;
  e.preventDefault();
  toggleFavorite(b.dataset.fav);
});

// ── Xəta Bildiriş Modal ───────────────────────────────────────
let reportSubjectName = '';
let reportCourseName  = '';
let reportMaterial = null;

function openReportModal(subjectName, courseName, material = null) {
  reportSubjectName = subjectName;
  reportCourseName  = courseName;
  reportMaterial = material ? { file: String(material.file || ''), name: String(material.name || ''), url: String(material.url || ''), page: location.href } : null;

  const overlay  = document.getElementById('reportOverlay');
  const ctx      = document.getElementById('report-context');
  const form     = document.getElementById('report-form');
  const success  = document.getElementById('report-success');
  const textarea = document.getElementById('report-message');
  const select   = document.getElementById('report-type');

  if (ctx) ctx.textContent = [subjectName, reportMaterial?.file].filter(Boolean).join(' · ');
  if (form)     form.classList.remove('hidden');
  if (success)  success.classList.add('hidden');
  if (textarea) textarea.value       = '';
  if (select)   select.selectedIndex = 0;

  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeReportModal() {
  document.getElementById('reportOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

function closeReportIfOutside(e) {
  if (e.target === document.getElementById('reportOverlay')) closeReportModal();
}

async function sendReport() {
  const type    = document.getElementById('report-type').value;
  const message = document.getElementById('report-message').value.trim();
  const sendBtn = document.getElementById('report-send-btn');

  if (!message) {
    document.getElementById('report-message').focus();
    return;
  }

  sendBtn.disabled    = true;
  sendBtn.textContent = t('reportSending');

  try {
    const response = await fetch('https://formspree.io/f/xkoyapnj', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        "Kurs":      reportCourseName,
        "Fənn":      reportSubjectName,
        "Xəta növü": type,
        "Məzmun":    message,
        ...(reportMaterial ? { "Fayl": reportMaterial.file, "Material": reportMaterial.name, "Fayl keçidi": reportMaterial.url, "Səhifə": reportMaterial.page } : {})
      })
    });

    if (response.ok) {
      document.getElementById('report-form').classList.add('hidden');
      document.getElementById('report-success').classList.remove('hidden');
      setTimeout(closeReportModal, 2800);
    } else {
      throw new Error('Formspree error');
    }
  } catch (err) {
    const body = encodeURIComponent(
      `Kurs: ${reportCourseName}\nFənn: ${reportSubjectName}\nXəta növü: ${type}\n${reportMaterial ? `Fayl: ${reportMaterial.file}\nMaterial: ${reportMaterial.name}\nFayl keçidi: ${reportMaterial.url}\nSəhifə: ${reportMaterial.page}\n` : ''}\n${message}`
    );
    window.open(`mailto:unecstudentshub@gmail.com?subject=UNEC%20X%C9%99ta%20Bildiri%C5%9Fi&body=${body}`, '_blank');
    closeReportModal();
  } finally {
    sendBtn.disabled  = false;
    sendBtn.textContent = t('reportSend');
  }
}

// ── Məlumat Paneli ────────────────────────────────────────────
function toggleInfoPanel() {
  const panel = document.getElementById('subject-info-panel');
  if (panel) panel.classList.toggle('hidden');
}

function closeInfoPanel() {
  const panel = document.getElementById('subject-info-panel');
  if (panel) panel.classList.add('hidden');
}

document.addEventListener('click', function(e) {
  const panel = document.getElementById('subject-info-panel');
  if (panel && !panel.classList.contains('hidden') &&
      !panel.contains(e.target) &&
      !e.target.closest('.info-btn, [data-info-toggle]')) {
    panel.classList.add('hidden');
  }
});

// ── Easter Egg ────────────────────────────────────────────────
let easterClickCount = 0;
let easterTimer = null;

function easterEggClick() {
  easterClickCount++;
  clearTimeout(easterTimer);
  easterTimer = setTimeout(() => { easterClickCount = 0; }, 2000);
  if (easterClickCount >= 3) {
    easterClickCount = 0;
    clearTimeout(easterTimer);
    openEaster();
  }
}

function openEaster() {
  document.getElementById('easterOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeEaster() {
  document.getElementById('easterOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

function closeEasterIfOutside(e) {
  if (e.target === document.getElementById('easterOverlay')) closeEaster();
}

// ── Təşəkkürlər Modali ────────────────────────────────────────
function openThanks() {
  renderThanks();
  document.getElementById('thanksOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeThanks() {
  document.getElementById('thanksOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

function closeThanksIfOutside(e) {
  if (e.target === document.getElementById('thanksOverlay')) closeThanks();
}

// ── Klaviatura — ESC ──────────────────────────────────────────
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    closeThanks();
    closeEaster();
    closeReportModal();
    closeSidebar();
    closeAboutModal();
    closePrivacyModal();
    closeTermsModal();
  }
});

// ── About ──────────────────────────────────────────────────────
function openAboutModal() {
  closeSidebar();
  document.getElementById('aboutOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeAboutModal() {
  document.getElementById('aboutOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

// ── Privacy ────────────────────────────────────────────────────
function openPrivacyModal() {
  closeSidebar();
  document.getElementById('privacyOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePrivacyModal() {
  document.getElementById('privacyOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

// ── Terms ──────────────────────────────────────────────────────
function openTermsModal() {
  closeSidebar();
  document.getElementById('termsOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeTermsModal() {
  document.getElementById('termsOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

// ── Başlanğıc ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  try { computeStats(); }      catch(e) { console.warn('computeStats:', e); }
  // i18n.js already applies translations on DOMContentLoaded.
  try { renderCourses(); }     catch(e) { console.warn('renderCourses:', e); }
  try { initSearch(); }        catch(e) { console.warn('initSearch:', e); }
});
