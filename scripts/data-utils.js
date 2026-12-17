// ============================================================
// DATA-UTILS.JS
// İçindəkilər:
// - İmtahan tipinə görə avtomatik qeydlər (EXAM_NOTES)
// - Təşəkkürlər data (thanksData)
// - Fənn tipi badge-i (getTypeBadgeHTML)
// - PDF tipi badge-i (getPdfTypeBadgeHTML)
// - Tərcümə sistemi (translations, setLang, applyTranslations)
// - Tema sistemi (themes, applyTheme)
// - Statistika (computeStats)
// ============================================================

// ── İmtahan tipinə görə avtomatik qeydlər ───────────────────
const EXAM_NOTES = {
  test: [
    "<span class=\"material-symbols-outlined msi\">desktop_windows</span>Bu fənn <strong>Elektron-Test</strong> formatındadır.",
    "<span class=\"material-symbols-outlined msi\">shuffle</span>Sualların sırası fərqli ola bilər. Cavabları sıraya görə deyil, mənaya görə öyrənin.",
    "<span class=\"material-symbols-outlined msi\">warning</span>Materiallardakı cavablar köhnə ola bilər, müəllimin dediyi mövzularla müqayisə edin.",
    "<span class=\"material-symbols-outlined msi\">lightbulb</span>Bütün variantları nəzərdən keçirin, bəzən test tipli fənnlər yazılıya çevrilə bilər."
  ],
  yazili: [
    "<span class=\"material-symbols-outlined msi\">edit</span>Bu fənn <strong>Elektron-Yazılı</strong> formatındadır.",
    "<span class=\"material-symbols-outlined msi\">edit_note</span>Cavablarınızı tam, əsaslandırılmış və ən önəmlisi fərqli şəkildə yazmağa diqqət göstərin.",
    "<span class=\"material-symbols-outlined msi\">warning</span>Materiallardakı suallar köhnə ola bilər, sillabusunuzla mütləq uyğunlaşdırın.",
    "<span class=\"material-symbols-outlined msi\">lightbulb</span>Əlavə mənbələrdən də istifadə etməyi tövsiyə edirik, bəzən yazılı tipli fənnlər testə çevrilə bilər."
  ]
};

// ── Təşəkkürlər data ─────────────────────────────────────────
const thanksData = [
  { name: "Nərimanov Elnur",  initial: "E", role: "code" },
  { name: "Şükürova Güləyar", initial: "G", role: "pdf"  },
  { name: "Hacıyev Tofiq",    initial: "T", role: "pdf"  },
  { name: "Səfail Zeynalov",  initial: "s", role: "pdf"  },
  { name: "İslamlı Həsən",    initial: "H", role: "pdf"  },
  { name: "Həsənli Əsmər",    initial: "Ə", role: "pdf"  },
];

function renderThanks() {
  const ul = document.getElementById('thanks-list');
  if (!ul) return;
  ul.replaceChildren();
  const groups = [
    { key: 'code', label: '<span class="material-symbols-outlined msi">computer</span>Kod töhfəçiləri' },
    { key: 'pdf',  label: '<span class="material-symbols-outlined msi">description</span>PDF töhfəçiləri' }
  ];
  groups.forEach(group => {
    const people = thanksData.filter(p => p.role === group.key);
    if (people.length === 0) return;
    const header = document.createElement('li');
    header.className = 'thanks-section-label';
    header.innerHTML = group.label;
    ul.appendChild(header);
    people.forEach(p => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="thanks-avatar">${p.initial}</span>
        <div class="thanks-person"><span class="thanks-name">${p.name}</span></div>
        <span class="thanks-heart material-symbols-outlined">favorite</span>
      `;
      ul.appendChild(li);
    });
  });
}

// ── Fənn tipi badge-i ────────────────────────────────────────
function getTypeBadgeHTML(type) {
  if (type === 'test')   return `<span class="exam-type-badge exam-type-test"><span class="material-symbols-outlined msi">desktop_windows</span>Test</span>`;
  if (type === 'yazili') return `<span class="exam-type-badge exam-type-yazili"><span class="material-symbols-outlined msi">edit</span>Yazılı</span>`;
  return '';
}

// ── PDF tipi badge-i ─────────────────────────────────────────
function getPdfTypeBadgeHTML(pdfType) {
  if (!pdfType || !PDF_TYPES[pdfType]) return '';
  const t = PDF_TYPES[pdfType];
  return `<span class="pdf-type-badge" style="--pdf-badge-color:${t.color}">${t.label}</span>`;
}

// ── Tema sistemi ─────────────────────────────────────────────
const themes = {
  unec:     { '--bg':'#030B19','--surface':'#0B2140','--surface2':'#102B50','--accent':'#087BFF','--accent2':'#4DA6FF','--accent3':'#0A4FB3','--text':'#F3F7FF','--muted':'#8CA3C4','--border':'#17365D','--glow':'rgba(8,123,255,0.10)' },
  rainbow:  { '--bg':'#0d0014','--surface':'#160020','--surface2':'#1e0030','--accent':'#c026d3','--accent2':'#f59e0b','--accent3':'#06b6d4','--text':'#f0e8ff','--muted':'#8866aa','--border':'rgba(192,38,211,0.2)','--glow':'rgba(192,38,211,0.1)' },
  sakura:   { '--bg':'#1a0010','--surface':'#2a0018','--surface2':'#3d0025','--accent':'#f472b6','--accent2':'#fb7185','--accent3':'#fda4af','--text':'#ffe4f0','--muted':'#c084a0','--border':'rgba(244,114,182,0.2)','--glow':'rgba(244,114,182,0.1)' },
  neon:     { '--bg':'#000000','--surface':'#080808','--surface2':'#0f0f0f','--accent':'#00ff88','--accent2':'#00d4ff','--accent3':'#ff00aa','--text':'#e0ffe8','--muted':'#3a7a5a','--border':'rgba(0,255,136,0.22)','--glow':'rgba(0,255,136,0.12)' },
  forest:   { '--bg':'#071a0d','--surface':'#0d2e1a','--surface2':'#124022','--accent':'#22c55e','--accent2':'#4ade80','--accent3':'#86efac','--text':'#e2e8f0','--muted':'#6b7280','--border':'rgba(34,197,94,0.15)','--glow':'rgba(34,197,94,0.08)' },
  midnight: { '--bg':'#0a0a0a','--surface':'#141414','--surface2':'#1f1f1f','--accent':'#ffffff','--accent2':'#a3a3a3','--accent3':'#737373','--text':'#e5e5e5','--muted':'#525252','--border':'rgba(255,255,255,0.1)','--glow':'rgba(255,255,255,0.04)' },
  candy:    { '--bg':'#fafafa','--surface':'#ffffff','--surface2':'#f3f4f6','--accent':'#a855f7','--accent2':'#ec4899','--accent3':'#8b5cf6','--text':'#1e1b4b','--muted':'#6b7280','--border':'rgba(168,85,247,0.15)','--glow':'rgba(168,85,247,0.06)' },
  arctic:   { '--bg':'#f0f9ff','--surface':'#ffffff','--surface2':'#e0f2fe','--accent':'#0284c7','--accent2':'#0ea5e9','--accent3':'#38bdf8','--text':'#0c1a2e','--muted':'#64748b','--border':'rgba(2,132,199,0.15)','--glow':'rgba(2,132,199,0.06)' },
  solar:    { '--bg':'#120900','--surface':'#1e1000','--surface2':'#2d1800','--accent':'#d97706','--accent2':'#f59e0b','--accent3':'#fcd34d','--text':'#fef3c7','--muted':'#78716c','--border':'rgba(217,119,6,0.18)','--glow':'rgba(217,119,6,0.09)' },
  rose:     { '--bg':'#130008','--surface':'#200010','--surface2':'#300018','--accent':'#e11d48','--accent2':'#f43f5e','--accent3':'#fb7185','--text':'#ffe4e6','--muted':'#9f7a82','--border':'rgba(225,29,72,0.18)','--glow':'rgba(225,29,72,0.09)' },
  slate:    { '--bg':'#f8fafc','--surface':'#ffffff','--surface2':'#f1f5f9','--accent':'#334155','--accent2':'#64748b','--accent3':'#94a3b8','--text':'#0f172a','--muted':'#64748b','--border':'rgba(51,65,85,0.15)','--glow':'rgba(51,65,85,0.05)' },
};

const themeRgb = hex => hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16));
const mixThemeColor = (a, b, amount) => a.map((value, i) => Math.round(value + (b[i] - value) * amount));
const themeCssRgb = rgb => `rgb(${rgb.join(' ')})`;

function themeLuminance(rgb) {
  const [r, g, b] = rgb.map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function themeContrast(a, b) {
  const x = themeLuminance(a), y = themeLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function readableThemeText(preferred, text, backgrounds) {
  const color = themeRgb(preferred);
  for (let step = 0; step < 20; step++) {
    const candidate = mixThemeColor(color, text, step / 20);
    if (backgrounds.every(background => themeContrast(candidate, background) >= 4.8)) return themeCssRgb(candidate);
  }
  return themeCssRgb(text);
}

// Enter can confirm an IME candidate. Safari may end composition before
// dispatching the confirming keydown, but still reports the process key.
function onEnter(input, action) {
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    action();
  });
}

function applyTheme(name, btn) {
  if (!Object.hasOwn(themes, name)) return;
  const vars = themes[name];
  const root = document.documentElement;
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  const accent = themeRgb(vars['--accent']);
  const text = themeRgb(vars['--text']);
  const surfaces = ['--bg', '--surface', '--surface2'].map(key => themeRgb(vars[key]));
  const backgrounds = [...surfaces, ...surfaces.map(surface => mixThemeColor(surface, accent, 0.2))];
  const black = [0, 0, 0], white = [255, 255, 255];
  const useDarkInk = themeContrast(black, accent) >= themeContrast(white, accent);
  root.style.setProperty('--muted', readableThemeText(vars['--muted'], text, backgrounds));
  root.style.setProperty('--accent2', readableThemeText(vars['--accent2'], text, backgrounds));
  root.style.setProperty('--color-on-primary', useDarkInk ? '#000' : '#fff');
  root.style.setProperty('--color-primary-hover', themeCssRgb(mixThemeColor(accent, useDarkInk ? white : black, 0.14)));
  root.style.colorScheme = themeLuminance(surfaces[0]) > 0.5 ? 'light' : 'dark';
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.content = root.style.colorScheme;
  document.body.setAttribute('data-theme', name);
  localStorage.setItem('theme', name);
  document.querySelectorAll('.theme-opt, .sidebar-theme-opt').forEach(b => b.classList.remove('active'));
  if (!btn) btn = document.querySelector('.sidebar-theme-opt[data-theme="' + name + '"]');
  if (btn) btn.classList.add('active');
  // brauzer üst zolağı (mobil) tema fonuna uyğunlaşsın
  const meta = document.querySelector('meta[name="theme-color"]:not(#sp-theme)');
  if (meta && vars['--bg']) meta.setAttribute('content', vars['--bg']);
}

// ── Statistika ───────────────────────────────────────────────
function computeStats() {
  const totalSubjects = Object.keys(UNEC.getSubjectCatalog()).length;
  const totalPdfs = UNEC.getIndex().length;
  const legacyCourseCounter = document.getElementById('stat-courses');
  if (legacyCourseCounter) legacyCourseCounter.textContent = '';
  document.getElementById('stat-subjects').textContent = totalSubjects;
  document.getElementById('stat-pdfs').textContent     = totalPdfs;

  // Yeni böyük stat kartları — real hesablanmış dəyərlərlə yenilə + counter işə sal
  const scMat  = document.getElementById('sc-materials');
  const scSubj = document.getElementById('sc-subjects');
  if (scMat)  { scMat.setAttribute('data-target',  totalPdfs);      _runCounter(scMat,  totalPdfs); }
  if (scSubj) { scSubj.setAttribute('data-target', totalSubjects);  _runCounter(scSubj, totalSubjects); }

  function _runCounter(el, target) {
    let startTime = null;
    const delay = parseInt(el.getAttribute('data-delay') || '0', 10);
    setTimeout(function() {
      function step(ts) {
        if (!startTime) startTime = ts;
        const p = Math.min((ts - startTime) / 1800, 1);
        const ease = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        el.textContent = Math.floor(ease * target).toLocaleString('az-AZ');
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = target.toLocaleString('az-AZ') + '+';
      }
      requestAnimationFrame(step);
    }, delay);
  }
}

// ── Tema genişlənmə ──────────────────────────────────────────
function toggleExtraThemes() {
  const extras = document.querySelectorAll('.theme-extra');
  const icon   = document.getElementById('themeExpandIcon');
  const label  = document.getElementById('themeExpandLabel');
  const isOpen = extras[0] && extras[0].classList.contains('theme-extra-visible');
  extras.forEach(el => el.classList.toggle('theme-extra-visible', !isOpen));
  if (icon)  icon.classList.toggle('rotated', !isOpen);
  if (label) label.textContent = isOpen ? t('sidebarMoreThemes') : t('sidebarLessThemes');
}

// ── Başlanğıc — Tema yüklə + Genişlənmiş tema ────────────────
document.addEventListener('DOMContentLoaded', function () {
  const saved = localStorage.getItem('theme') || 'unec';
  if (themes[saved]) {
    const btn = document.querySelector(`.sidebar-theme-opt[data-theme="${saved}"]`);
    applyTheme(saved, btn);
  }
  if (['midnight', 'candy', 'arctic'].includes(saved)) {
    document.querySelectorAll('.theme-extra').forEach(el => el.classList.add('theme-extra-visible'));
    const icon  = document.getElementById('themeExpandIcon');
    const label = document.getElementById('themeExpandLabel');
    if (icon)  icon.classList.add('rotated');
    if (label) label.textContent = t('sidebarLessThemes');
  }
});
