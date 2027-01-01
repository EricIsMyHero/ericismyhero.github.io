// ============================================================
// FEATURES.JS
// İçindəkilər:
// - PDF Yükləmə Overlay (showPdfLoading, hidePdfLoading)
// - AI Widget (toggleAI, sendMessage, addBotMsg, addUserMsg, typing)
// - AI Sorğu Funksiyası (askAI, buildContext)
// - Test Sistemi (initTestSystem, selectSubject, startTest,
//                 renderQuizQuestion, selectAnswer, finishTest,
//                 renderReview, resetTest, timer)
// - PWA / Service Worker
// - Support Toast
// ============================================================

// ── PDF Yükləmə Overlay ───────────────────────────────────────
let pdfProgressInterval = null;

function showPdfLoading(isDownload) {
  const overlay = document.getElementById('pdfLoadingOverlay');
  const title   = document.getElementById('pdfLoadingTitle');
  const fill    = document.getElementById('pdfProgressFill');

  title.textContent = isDownload ? 'PDF Endirilir...' : 'PDF Açılır...';
  fill.style.width  = '0%';
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  let progress = 0;
  clearInterval(pdfProgressInterval);
  pdfProgressInterval = setInterval(() => {
    if (progress < 90) {
      progress += 30;
      fill.style.width = Math.min(progress, 90) + '%';
    }
  }, 100);

  setTimeout(hidePdfLoading, 4000);
}

function hidePdfLoading() {
  const overlay = document.getElementById('pdfLoadingOverlay');
  const fill    = document.getElementById('pdfProgressFill');

  clearInterval(pdfProgressInterval);
  fill.style.width = '100%';

  setTimeout(() => {
    overlay.classList.add('hidden');
    document.body.style.overflow = '';
    fill.style.width = '5%';
  }, 300);
}

// ── AI Widget ─────────────────────────────────────────────────
const BACKEND_URL   = "https://ericismyhero-github-io.vercel.app";
const AI_FREE_DAILY = 5;
const AI_FREE_CHARS = 250;
const AI_PREM_DAILY = 12;
const AI_PREM_CHARS = 400;
let aiOpen = false;

const PREMIUM_PLANS_INFO = [
  { key: '7d',       name: '7 gün',   price: '2.49₼' },
  { key: '15d',      name: '15 gün',  price: '4.99₼' },
  { key: '32d',      name: '32 gün',  price: '9.99₼' },
  { key: 'lifetime', name: 'Ömürlük', price: '19.99₼' },
];

function toggleAI() {
  aiOpen = !aiOpen;
  const chat = document.getElementById('ai-chat');
  const trigger = document.getElementById('homeAssistant');
  trigger.setAttribute('aria-expanded', String(aiOpen));
  if (!aiOpen && chat.contains(document.activeElement)) trigger.focus();
  chat.inert = !aiOpen;
  if (aiOpen) {
    chat.classList.add('ai-open');
    refreshAiAuthState();
    if (!document.getElementById('ai-messages').children.length) {
      addBotMsg(t('aiGreeting'));
    }
  } else {
    chat.classList.remove('ai-open');
  }
}

function _aiTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

function _aiIsPremiumActive(d) {
  if (!d) return false;
  if (d.premiumLifetime) return true;
  if (d.premiumExpiresAt && new Date(d.premiumExpiresAt) > new Date()) return true;
  return false;
}

async function _aiGetUsage() {
  const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
  if (!user) return { count: 0, remaining: 0, dailyLimit: 5, charLimit: 250, isPremium: false };
  try {
    const res = await fetch(`${BACKEND_URL}/api/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'usage', idToken: await user.getIdToken() }) });
    if (!res.ok) throw new Error('usage_unavailable');
    return await res.json();
  } catch (_) { return { unavailable: true, count: 0, remaining: 0, dailyLimit: 5, charLimit: 250, isPremium: false }; }
}

// ── Giriş / limit vəziyyətinə görə input sahəsi ─────────────
async function refreshAiAuthState() {
  const area = document.getElementById('ai-input-area');
  if (!area) return;

  if (typeof isLoggedIn !== 'function' || !isLoggedIn()) {
    area.innerHTML = `
      <button class="chat-login-btn" onclick="openAuthModal('login')">
        ${t('aiLoginToWrite')}
      </button>
    `;
    return;
  }

  const { remaining, dailyLimit, charLimit, isPremium, unavailable } = await _aiGetUsage();
  if (unavailable) {
    area.innerHTML = `<p role="status">${t('aiConnError')}</p><button type="button" class="btn btn--secondary" onclick="refreshAiAuthState()">${lang === 'en' ? 'Try again' : 'Yenidən yoxla'}</button>`;
    return;
  }

  area.innerHTML = `
    <div id="ai-input-meta">
      <span id="ai-char-count">0/${charLimit}</span>
      <span id="ai-daily-count">${isPremium ? 'Student+' : 'Student'} · ${t('aiDailyRemaining')} ${remaining}/${dailyLimit}</span>
    </div>
    <div id="ai-input-row">
      <input type="text" id="ai-input" placeholder="${t('aiInputPlaceholder')}" autocomplete="off" maxlength="${charLimit}" />
      <button id="ai-send-btn" onclick="sendMessage()">${t('btnSend')}</button>
    </div>
  `;

  const input   = document.getElementById('ai-input');
  const sendBtn = document.getElementById('ai-send-btn');

  onEnter(input, sendMessage);
  input.addEventListener('input', () => {
    document.getElementById('ai-char-count').textContent = `${input.value.length}/${charLimit}`;
  });

  if (remaining <= 0) {
    input.disabled     = true;
    input.placeholder  = t('aiLimitReachedPlaceholder');
    sendBtn.disabled    = true;
  } else {
    input.focus();
  }
}

// ── Student+ modalı ───────────────────────────────────────────
function openPremiumModal() {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn()) {
    if (typeof openAuthModal === 'function') openAuthModal('login');
    return;
  }
  premiumPayment.plan = '7d';
  premiumPayment.method = 'birbank';
  renderPremiumPayment();
  const msg = document.getElementById('premium-redeem-msg');
  msg.textContent = '';
  document.getElementById('premium-code-input').value = '';
  document.getElementById('premiumOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePremiumModal() {
  document.getElementById('premiumOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

const premiumPayment = { plan: '7d', method: 'birbank' };
const premiumText = (az, en) => lang === 'en' ? en : az;
function premiumPlanName(plan, full = false) {
  if (plan.key === 'lifetime') return premiumText(full ? 'Ömürlük Student+ planı' : 'Ömürlük', full ? 'Lifetime Student+ plan' : 'Lifetime');
  const days = parseInt(plan.key, 10);
  return premiumText(days + (full ? ' günlük Student+ planı' : ' gün'), days + (full ? '-day Student+ plan' : ' days'));
}
function premiumMailLink(plan, paid) {
  const method = premiumPayment.method === 'birbank' ? 'Birbank' : 'm10';
  const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
  const account = user?.email || premiumText('[Saytda istifadə etdiyim e-poçt]', '[My account email]');
  const name = premiumPlanName(plan, true);
  const subject = premiumText(paid ? 'Student+ ödənişini etdim — ' : 'Student+ üçün alternativ ödəniş — ', paid ? 'Student+ payment completed — ' : 'Alternative Student+ payment — ') + name;
  const body = paid
    ? premiumText(`Salam!

${name} üçün ${plan.price} məbləğində ${method} vasitəsilə ödəniş etdim.
Ödənişi yoxlayıb aktivləşdirmə kodunu mənə göndərməyinizi xahiş edirəm.

Hesabımın e-poçtu: ${account}
Plan: ${name}
Məbləğ: ${plan.price}
Ödəniş üsulu: ${method}

Qeyd: Göndərməzdən əvvəl ödəniş qəbzinin şəklini bu məktuba əlavə edin.`, `Hello!

I paid ${plan.price} for the ${name} using ${method}.
Please verify my payment and send me the activation code.

Account email: ${account}
Plan: ${name}
Amount: ${plan.price}
Payment method: ${method}

Reminder: Attach an image of the payment receipt before sending this email.`)
    : premiumText(`Salam!

${name} (${plan.price}) üçün yazıram. Birbank və m10 vasitəsilə ödəniş edə bilmirəm.
Zəhmət olmasa, alternativ ödəniş üsulu və aktivləşdirmə qaydası barədə məlumat verin.

Hesabımın e-poçtu: ${account}
Seçdiyim plan: ${name}
Məbləğ: ${plan.price}

Təşəkkür edirəm!`, `Hello!

I would like the ${name} (${plan.price}), but cannot pay using Birbank or m10.
Please let me know an alternative payment method and how to activate my plan.

Account email: ${account}
Selected plan: ${name}
Amount: ${plan.price}

Thank you!`);
  return 'mailto:unecstudentshub@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}
function renderPremiumPayment() {
  const plan = PREMIUM_PLANS_INFO.find(p => p.key === premiumPayment.plan);
  if (!plan) return;
  const esc = window.UNEC.esc;
  const method = premiumPayment.method === 'birbank' ? 'Birbank' : 'm10';
  document.getElementById('premium-plans').innerHTML = PREMIUM_PLANS_INFO.map(p => `
    <button type="button" class="premium-plan-btn" aria-pressed="${p.key === plan.key}" onclick="choosePremiumPlan('${p.key}')">
      <span class="premium-plan-btn-name">${esc(premiumPlanName(p))}</span><span class="premium-plan-btn-price">${esc(p.price)}</span>
    </button>`).join('');
  const daily = premiumText('gün', 'day');
  const rows = [
    [premiumText('AI sorğuları', 'AI questions'), '5 / ' + daily, '12 / ' + daily],
    [premiumText('Mesaj uzunluğu', 'Message length'), '250 ' + premiumText('simvol', 'characters'), '400 ' + premiumText('simvol', 'characters')],
    [premiumText('Elektron-Test', 'Electronic Test'), '5 / ' + daily, '10 / ' + daily],
    [premiumText('Elektron-Yazılı', 'Electronic Written'), '3 / ' + daily, '5 / ' + daily],
    [premiumText('Şəxsi PDF yükləmə', 'Private PDF uploads'), '1 / ' + daily, '3 / ' + daily]
  ];
  document.getElementById('premium-comparison').innerHTML = `<h3 id="premium-comparison-title">${esc(premiumText('Student və Student+ planları', 'Student and Student+ plans'))}</h3>
    <table class="premium-comparison-table" aria-labelledby="premium-comparison-title"><thead><tr><th scope="col">${esc(premiumText('İmkan', 'Feature'))}</th><th scope="col">Student</th><th scope="col">Student+</th></tr></thead>
    <tbody>${rows.map(([name,free,premium])=>`<tr><th scope="row">${esc(name)}</th><td>${esc(free)}</td><td>${esc(premium)}</td></tr>`).join('')}</tbody></table>
    <p class="premium-email-note">${esc(premiumText('Limitlər Bakı vaxtı ilə gecə yarısı yenilənir. Student+ imkanları bütün müddətlər üçün eynidir.', 'Daily limits reset at midnight in Baku. Every Student+ plan has these allowances; only its duration differs.'))}</p>`;
  document.getElementById('premium-payment-summary').textContent = premiumPlanName(plan, true) + ' · ' + plan.price;
  document.getElementById('premium-method-name').textContent = method;
  const image = document.getElementById('premium-qr-img');
  image.src = premiumPayment.method === 'birbank' ? 'images/birbankqr.png' : 'images/m10qr.png';
  image.alt = method + ' QR';
  document.getElementById('premium-qr-hint').textContent = premiumText(`${method} tətbiqində QR-i skan et və ${plan.price} göndər. Bu telefondasan? Aşağıdakı düymə ilə tətbiqi aç.`, `Scan the QR in ${method} and send ${plan.price}. On this phone? Open the app using the button below.`);
  const app = document.getElementById('premium-open-app');
  app.href = premiumPayment.method === 'birbank' ? 'https://app.birbank.az/qp?t=2&id=3F12353F2088F167E0634C0214ACD220' : 'https://m10.onelink.me/g54T/cw5bg1gx';
  app.textContent = premiumText(method + ' tətbiqini aç', 'Open ' + method);
  document.querySelectorAll('[data-premium-switch]').forEach(button => button.setAttribute('aria-label', premiumText(method === 'Birbank' ? 'm10 QR-ni göstər' : 'Birbank QR-ni göstər', method === 'Birbank' ? 'Show m10 QR' : 'Show Birbank QR')));
  document.getElementById('premium-instructions').innerHTML = `
    <h3>${esc(premiumText('Necə aktivləşdirilir?', 'How to activate'))}</h3>
    <ol><li>${esc(premiumText('Planı seç və göstərilən məbləği Birbank və ya m10 ilə göndər. Oxlarla QR-i dəyişə bilərsən.', 'Choose your plan and send the displayed amount via Birbank or m10. Use the arrows to switch QR codes.'))}</li>
    <li>${esc(premiumText('“Ödəniş etdim” düyməsini bas. Açılan hazır məktuba ödəniş qəbzinin şəklini əlavə et və göndər.', 'Choose “I have paid”. Attach an image of the payment receipt to the prepared email and send it.'))}</li>
    <li>${esc(premiumText('Ödəniş təsdiqləndikdən sonra aktivləşdirmə kodu e-poçtla göndəriləcək. Kodu aşağıdakı sahəyə yazıb “Aktivləşdir” düyməsini bas.', 'After payment is verified, an activation code will be emailed to you. Enter it below and choose “Activate”.'))}</li></ol>
    <p class="premium-manual-note">${esc(premiumText('Kod ödəniş anında avtomatik verilmir. “Ödəniş etdim” məktubunu göndərmək vacibdir.', 'The code is not issued automatically at payment. Please send the “I have paid” email.'))}</p>
    <a class="btn btn--primary premium-paid" id="premium-paid-mail" href="${esc(premiumMailLink(plan, true))}">${esc(premiumText('Ödəniş etdim', 'I have paid'))}</a>
    <p>${esc(premiumText('Birbank və m10 ilə ödəyə bilmirsən? Alternativ üsul üçün bizə yaz. Seçdiyin plana uyğun məktub hazır açılacaq.', 'Cannot use Birbank or m10? Email us for an alternative. The draft will include your selected plan.'))}</p>
    <a class="btn btn--secondary" id="premium-help-mail" href="${esc(premiumMailLink(plan, false))}">${esc(premiumText('Alternativ ödəniş üçün yaz', 'Ask about alternative payment'))}</a>
    <p class="premium-email-note">${esc(premiumText('Qəbzi məktuba özün əlavə et. E-poçt tətbiqi açılmırsa, unecstudentshub@gmail.com ünvanına seçdiyin planı və hesabının e-poçtunu yaz.', 'Attach the receipt yourself. If your email app does not open, write to unecstudentshub@gmail.com with your selected plan and account email.'))}</p>`;
}
function choosePremiumPlan(key) {
  if (!PREMIUM_PLANS_INFO.some(p => p.key === key)) return;
  premiumPayment.plan = key;
  renderPremiumPayment();
  document.querySelector('.premium-plan-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
}
function switchPremiumPayment() {
  premiumPayment.method = premiumPayment.method === 'birbank' ? 'm10' : 'birbank';
  renderPremiumPayment();
}
window.addEventListener('unec:langchange', () => {
  if (!document.getElementById('premiumOverlay')?.classList.contains('hidden')) renderPremiumPayment();
});

async function redeemPremiumCode() {
  const input = document.getElementById('premium-code-input');
  const msg   = document.getElementById('premium-redeem-msg');
  const code  = input.value.trim();
  if (!code) return;

  const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
  if (!user) { if (typeof openAuthModal === 'function') openAuthModal('login'); return; }

  msg.style.color  = 'var(--muted)';
  msg.textContent  = lang === 'en' ? 'Checking…' : 'Yoxlanılır…';

  try {
    const res = await fetch(`${BACKEND_URL}/api/redeem-code`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ code, idToken: await user.getIdToken() })
    });
    const d = await res.json();
    if (!res.ok) {
      msg.style.color = 'var(--red)';
      msg.textContent = lang === 'en' ? 'The code could not be activated. Check the code and try again.' : (d.error || 'Kod düzgün deyil.');
      return;
    }
    msg.style.color = 'var(--green)';
    msg.textContent = lang === 'en' ? 'Success! Student+ is active.' : 'Uğurlu! Student+ aktivləşdi.';
    input.value = '';
    window.dispatchEvent(new CustomEvent('unec:premiumchange'));
    setTimeout(() => { closePremiumModal(); refreshAiAuthState(); }, 1200);
  } catch (e) {
    msg.style.color = 'var(--red)';
    msg.textContent = lang === 'en' ? 'Connection error.' : 'Bağlantı xətası.';
  }
}

function addBotMsg(text) {
  const wrap = document.getElementById('ai-messages');
  const div  = document.createElement('div');
  div.className   = 'ai-msg bot';
  div.textContent = text;
  wrap.appendChild(div);
  wrap.scrollTop = wrap.scrollHeight;
}

function addUserMsg(text) {
  const wrap = document.getElementById('ai-messages');
  const div  = document.createElement('div');
  div.className   = 'ai-msg user';
  div.textContent = text;
  wrap.appendChild(div);
  wrap.scrollTop = wrap.scrollHeight;
}

function showTyping() {
  const wrap = document.getElementById('ai-messages');
  const el   = document.createElement('div');
  el.className = 'ai-msg bot typing';
  el.id        = 'ai-typing';
  el.innerHTML = '<span></span><span></span><span></span>';
  wrap.appendChild(el);
  wrap.scrollTop = wrap.scrollHeight;
}

function removeTyping() {
  const el = document.getElementById('ai-typing');
  if (el) el.remove();
}

const _aiPdfTextCache = {};
const AI_PDF_CHAR_CAP     = 6000;  // fənn üzrə mətn limiti
const AI_MAX_PDFS_PER_ASK = 2;     // sorğu başına oxunan PDF sayı

async function _aiExtractPdfCached(file) {
  if (_aiPdfTextCache[file] !== undefined) return _aiPdfTextCache[file];
  try {
    const url  = `${BASE}pdf/${file}`;
    const text = await extractPdfText(url);
    const trimmed = (text || '').slice(0, AI_PDF_CHAR_CAP);
    _aiPdfTextCache[file] = trimmed;
    return trimmed;
  } catch (e) {
    console.warn('[AI] PDF oxunmadı:', file, e.message);
    _aiPdfTextCache[file] = '';
    return '';
  }
}

async function buildContext(question) {
  const catalog = window.UNEC?.getSubjectCatalog?.() || {};
  const q = question.toLowerCase();
  const matched = Object.entries(catalog).filter(([subject]) => {
    const words = subject.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    return words.some(w => q.includes(w));
  }).map(([subject, subObj]) => ({ subject, subObj }));
  if (!matched.length) return `Saytda mövcud fənlər (heç biri sualla üst-üstə düşmədi):\n${Object.keys(catalog).join('\n')}`;

  // Uyğun fənnlərin PDF-lərindən əsl mətni çıxar (RAG)
  const pdfsToRead = [];
  for (const m of matched) {
    for (const pdf of (m.subObj.pdfs || [])) {
      pdfsToRead.push({ ...m, pdf });
      if (pdfsToRead.length >= AI_MAX_PDFS_PER_ASK) break;
    }
    if (pdfsToRead.length >= AI_MAX_PDFS_PER_ASK) break;
  }

  const sections = [];
  for (const m of matched) {
    sections.push(`Fənn: ${m.subject} | Növ: ${m.subObj.type} | Materiallar: ${(m.subObj.pdfs || []).map(p => p.name).join(', ')}`);
  }

  if (typeof extractPdfText === 'function' && typeof BASE !== 'undefined') {
    for (const { subject, pdf } of pdfsToRead) {
      const text = await _aiExtractPdfCached(pdf.file);
      if (text) sections.push(`\n--- "${pdf.name}" (${subject}) sənədinin mətni ---\n${text}`);
    }
  }

  return sections.join('\n');
}

async function sendMessage() {
  if (typeof isLoggedIn !== 'function' || !isLoggedIn()) {
    if (typeof openAuthModal === 'function') openAuthModal('login');
    return;
  }

  const input = document.getElementById('ai-input');
  if (!input) return;

  const usage = await _aiGetUsage();
  if (usage.unavailable) { addBotMsg(t('aiConnError')); return; }
  const text  = input.value.trim().slice(0, usage.charLimit);
  if (!text) return;

  if (usage.remaining <= 0) {
    addBotMsg(t('aiLimitReached').replace(/{n}/g, usage.dailyLimit));
    refreshAiAuthState();
    return;
  }

  input.value    = '';
  input.disabled = true;
  addUserMsg(text);
  showTyping();

  try {
    const res = await fetch(`${BACKEND_URL}/api/ask`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ idToken: await getCurrentUser().getIdToken(), question: text, context: (await buildContext(text)).slice(0, 24000), lang: (typeof lang !== 'undefined' ? lang : 'az') })
    });
    removeTyping();
    if (!res.ok) { addBotMsg(t('aiServerError') + ' (' + res.status + ').'); }
    else { const d = await res.json(); addBotMsg(d.reply || t('aiNoReply')); }
  } catch (e) {
    removeTyping();
    addBotMsg(t('aiConnError'));
  } finally {
    refreshAiAuthState();
  }
}

let deferredPrompt;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById("installBanner").classList.add("visible");
});

function installApp() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(() => { deferredPrompt = null; dismissBanner(); });
  }
}

function dismissBanner() {
  document.getElementById("installBanner").classList.remove("visible");
}

window.addEventListener("appinstalled", dismissBanner);

// ── Support toast: once per session, only on the home screen.
(function () {
  const key = 'unec_support_toast_seen';
  function seen() { try { return sessionStorage.getItem(key) === '1'; } catch (_) { return true; } }
  window.dismissToast = function () {
    document.getElementById('supportToast')?.classList.remove('st-visible');
    try { sessionStorage.setItem(key, '1'); } catch (_) {}
  };
  setTimeout(() => {
    if (seen() || document.hidden || !window.UNEC || UNEC.route?.tab !== 'home' || document.body.classList.contains('has-layer')) return;
    try { sessionStorage.setItem(key, '1'); } catch (_) {}
    document.getElementById('supportToast')?.classList.add('st-visible');
    setTimeout(window.dismissToast, 5000);
  }, 15000);
  const hideOnNavigation = () => {
    if (document.getElementById('supportToast')?.classList.contains('st-visible')) window.dismissToast();
  };
  window.addEventListener('hashchange', hideOnNavigation);
  window.addEventListener('unec:routechange', hideOnNavigation);
})();

// ================================================================
// TEST SİSTEMİ
// ----------------------------------------------------------------
// Məntiq (sualların seçilməsi, qarışdırma, taymer, qiymətləndirmə, Firebase-ə yazma) əvvəlki kimidir.
// Yenilik: təqdimat (kartlar, inline yükləmə vəziyyəti, nəticə halqası, baxışda filtr) və AZ/EN dəstəyi.
// ================================================================

// ── Kiçik köməkçilər ──────────────────────────────────────────
function _tEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function _tIc(name, cls) {
  return `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}
function _tTr(key, vars) {
  let s = t(key);
  if (vars) Object.keys(vars).forEach(k => { s = s.split('{' + k + '}').join(vars[k]); });
  return s;
}

// Fənn adına görə ikon (Testlər və Dashboard üçün ortaq)
function subjectIconName(subject) {
  const s = (window.UNEC && UNEC.normAz) ? UNEC.normAz(subject) : String(subject || '').toLowerCase();
  const rules = [
    [/riyaz|matemat|cebir|analiz/,                         'calculator'],
    [/statisti|istatistik|olasilik|ehtimal/,               'chart'],
    [/iqtisad/,                                            'trending-up'],
    [/karyera|career/,                                     'target'],
    [/muhasib|ucot/,                                       'receipt'],
    [/menecment|yonetim|organizasyon|idare/,               'briefcase'],
    [/market/,                                             'megaphone'],
    [/huquq/,                                              'scale'],
    [/tarix|tarih/,                                        'landmark'],
    [/ingilis|\bdil|kommunikasiya/,                        'globe'],
    [/informatika|proqram|komputer|\bikt\b|bilgi islem|texnologi/, 'laptop'],
    [/maliyye|bank|kredit/,                                'wallet'],
    [/audit/,                                              'search'],
    [/sosial|sosiol|psixolog/,                             'users'],
    [/felsef|bacariq|soft skills/,                         'sparkles'],
    [/mudafie/,                                            'shield-check']
  ];
  for (const [re, icon] of rules) if (re.test(s)) return icon;
  return 'book-open';
}

// ── Test State ────────────────────────────────────────────────
let testState = {
  initialized:     false,
  loading:         false,
  loadFailed:      false,
  subjectLoading:  false,
  subjectRequest:  0,
  selectedSubject: null,
  selectedFile:    null,
  selectedCount:   10,
  rangeBounds:     null,
  currentQuiz:     [],
  userAnswers:     [],
  currentIndex:    0,
  timerInterval:   null,
  timeLeft:        0,
  endAt:           0,
  result:          null
};

const TEST_MAX_QUESTIONS = 50;

// ── Init ──────────────────────────────────────────────────────
function initTestSystem() {
  if (testState.initialized) return;
  testState.initialized = true;
  UNECTests.init();
}

// "Yenidən cəhd et" — fənn siyahısı yüklənməyibsə
function retryTests() {
  testState.initialized = false;
  testState.loadFailed = false;
  if (typeof window.initTestSystem === 'function') window.initTestSystem();
}

function renderTestSubjects() {
  const select=document.getElementById('testSubjectSelect');if(!select)return;
  const names=Object.keys(window.TEST_CATALOG||{}).sort((a,b)=>a.localeCompare(b,'az'));
  select.innerHTML=names.map(name=>`<option value="${_tEsc(name)}" ${name===testState.selectedSubject?'selected':''}>${_tEsc(name)}</option>`).join('');
  select.disabled=!names.length||!!testState.starting;
  document.getElementById('testEmptyState').hidden=!!names.length;
  document.getElementById('testSubjectSection').hidden=!names.length;
  const route=window.UNEC?.route;
  const file = route?.query?.practice || route?.query?.dice;
  if(route?.tab==='tests'&&file&&route!==testState.practiceRoute&&
      !testState.currentQuiz.length&&!testState.starting&&window.getCurrentUser?.()){
    const choice=Object.values(window.TEST_CATALOG||{}).flat().find(row=>row.file===file&&row.url.startsWith('https://'));
    if(choice){
      testState.practiceRoute=route;
      selectSubject(choice.subject,null,false,choice.url);
      return;
    }
  }
  if(!testState.selectedSubject&&names.length&&typeof getCurrentUser==='function'&&getCurrentUser()&&window.UNEC?.route?.tab==='tests'&&window.UNEC.route.query?.mode!=='written')selectSubject(names[0]);
}

function _testSourceNumbers(question) {
  return [question.number, ...(question.sources || []).map(source => source.number)]
    .filter(number => Number.isInteger(number) && number > 0);
}

function _prepareTestRange(pool) {
  const numbers = pool.flatMap(_testSourceNumbers);
  testState.rangeBounds = numbers.length ? { first: Math.min(...numbers), last: Math.max(...numbers) } : null;
  const toggle = document.getElementById('testRangeMode');
  const from = document.getElementById('testRangeFrom');
  const to = document.getElementById('testRangeTo');
  const bounds = testState.rangeBounds;
  if (!bounds) {
    toggle.checked = false;
    from.value = to.value = '';
    return;
  }
  from.min = to.min = String(bounds.first);
  from.max = to.max = String(bounds.last);
  from.value = to.value = String(bounds.first);
}

function _testRangeSelection(pool) {
  const from = document.getElementById('testRangeFrom').valueAsNumber;
  const to = document.getElementById('testRangeTo').valueAsNumber;
  const bounds = testState.rangeBounds;
  if (!bounds || !Number.isInteger(from) || !Number.isInteger(to) ||
      from < bounds.first || from > to || to > bounds.last) {
    return { error: t('testRangeInvalid') };
  }
  const questions = pool.filter(question => _testSourceNumbers(question).some(number => number >= from && number <= to));
  if (!questions.length) return { error: t('testRangeEmpty') };
  if (questions.length > TEST_MAX_QUESTIONS) return { error: _tTr('testRangeTooLong', { n: questions.length }) };
  return { questions };
}

// Seçilmiş fənnin məlumat sətri, sual sayı düymələri və vaxt qeydi
function _renderTestConfig() {
  const subject = testState.selectedSubject;
  if (!subject || !QUESTION_BANK[subject]) return;
  const total = QUESTION_BANK[subject].length;
  const range = document.getElementById('testRangeMode');
  const busy = testState.subjectLoading || !!testState.starting;
  window.SmartPractice?.render(testState, QUESTION_BANK[subject], range.checked);
  range.disabled = busy || !testState.rangeBounds;
  document.getElementById('testCountConfig').hidden = range.checked;
  document.getElementById('testRangeConfig').hidden = !range.checked;
  document.getElementById('testRangeFrom').disabled = range.disabled;
  document.getElementById('testRangeTo').disabled = range.disabled;
  document.getElementById('testRangeBounds').textContent = testState.rangeBounds
    ? _tTr('testRangeBounds', testState.rangeBounds) : '';
  const picker=document.getElementById('testSubjectSelect');if(picker)picker.disabled=!!testState.starting;
  const all=document.getElementById('testAllCount');if(all){all.hidden=total>=10||!total;all.dataset.count=String(total);all.textContent=_tTr('closedAllQuestions',{n:total});}

  const info = document.getElementById('testSelectedInfo');
  if (info) {
    info.innerHTML = `<span class="tsi-icon">${_tIc(subjectIconName(subject))}</span>` +
      `<span class="tsi-text"><span class="tsi-label">${_tEsc(t('testSelected'))}</span><strong>${_tEsc(subject)}</strong>` +
      `<span class="tsi-count">${_tEsc(testState.subjectLoading ? t('testLoadingTitle') : _tTr('testAvailable', { n: total }))}</span></span>`;
  }
  if (busy) {
    document.querySelectorAll('.test-count-btn').forEach(b => { b.disabled = true; });
    _renderTestHint();
    return;
  }

  document.querySelectorAll('.test-count-btn:not(#testAllCount)').forEach(b=>{b.hidden=total>0&&total<10;});
  let anyEnabled = false;
  document.querySelectorAll('.test-count-btn').forEach(b => {
    const n = parseInt(b.dataset.count, 10);
    const off = n > total || b.hidden;
    b.disabled = off;
    b.classList.toggle('disabled', off);
    if (off) { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); }
    else anyEnabled = true;
  });

  if (anyEnabled) {
    // seçilmiş say uyğun deyilsə — ən böyük mövcud sayı götür deyil, ilk mövcudu
    let active = document.querySelector('.test-count-btn.active:not(.disabled)');
    if (!active) {
      active = document.querySelector('.test-count-btn:not(.disabled)');
      if (active) active.classList.add('active');
    }
    if (active) {
      testState.selectedCount = parseInt(active.dataset.count, 10);
      active.setAttribute('aria-pressed', 'true');
    }
  } else {
    // 10-dan az sual var: hamısı ilə test
    testState.selectedCount = total;
  }
  _renderTestHint();
}

function _renderTestHint() {
  const hint = document.getElementById('testTimeHint');
  const start = document.getElementById('testStartBtn');
  const pool = QUESTION_BANK[testState.selectedSubject] || [];
  const range = document.getElementById('testRangeMode').checked;
  const selection = range && !testState.subjectLoading ? _testRangeSelection(pool) : null;
  const count = selection ? selection.questions?.length || 0 : Math.min(testState.selectedCount, pool.length);

  for (const id of ['testRangeFrom', 'testRangeTo']) {
    document.getElementById(id).setAttribute('aria-invalid', String(!!selection?.error));
  }
  hint.textContent = testState.subjectLoading ? '' : selection?.error ||
    (count ? _tTr('testTimeHint', { n: count, min: count }) : '');
  start.disabled = !!testState.starting || testState.subjectLoading || !count || !window.TestAccess?.canStartClosed();
}

async function selectSubject(subject, btn, refresh = false, sourceUrl) {
  if (testState.starting || !window.TEST_CATALOG?.[subject]) return;
  const sources = UNECTests.sources(subject);
  const source = sources.find(s => s.url === sourceUrl) || (testState.selectedSubject === subject && sources.find(s => s.url === testState.selectedFile)) || sources[0];
  if (!source) return;
  if (testState.subjectLoading && testState.selectedSubject === subject && testState.selectedFile === source.url && !refresh) return;
  document.querySelectorAll('.test-subject-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  if (btn) { btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true'); }
  testState.selectedSubject = subject;
  const picker=document.getElementById('testSubjectSelect');if(picker)picker.value=subject;
  testState.selectedFile = source.url;
  _renderTestPdfPicker();
  const request = ++testState.subjectRequest;
  testState.subjectLoading = true;
  testState.rangeBounds = null;

  const config = document.getElementById('testConfigSection');
  _renderTestConfig();

  config.style.display = '';
  document.getElementById('testSources').replaceChildren();
  const load = document.getElementById('testLoadState');
  load.hidden = false;
  document.getElementById('testLoadCount').textContent = '';
  document.getElementById('testLoadFill').style.width = '0%';
  document.getElementById('testSourceStatus').textContent = '';
  document.getElementById('testSourceRetry').hidden = true;
  const task = UNECTests.load(subject, { sourceUrl: source.url, refresh, onProgress: (done, total) => {
    if (request !== testState.subjectRequest) return;
    document.getElementById('testLoadCount').textContent = `${done}/${total}`;
    document.getElementById('testLoadFill').style.width = (total ? done / total * 100 : 100) + '%';
  } });
  renderTestSubjects();
  try { await task; }
  finally {
    renderTestSubjects();
    if (request === testState.subjectRequest) {
      testState.subjectLoading = false; load.hidden = true;
      _prepareTestRange(QUESTION_BANK[subject] || []);
      _renderTestConfig(); _renderTestSources();
    }
  }
}

function _renderTestPdfPicker() {
  const select = document.getElementById('testPdfSelect');
  if (!select || !testState.selectedSubject) return;
  select.replaceChildren();
  const sources = UNECTests.sources(testState.selectedSubject);
  select.disabled = sources.length < 2 || !!testState.starting;
  sources.forEach((source, index) => {
    const option = document.createElement('option');
    option.value = source.url;
    const date = Date.parse(source.addedAt);
    const label = Number.isFinite(date) ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'az-AZ', { dateStyle: 'medium', timeZone: 'Asia/Baku' }).format(date) : '';
    const name = source.name + (sources.filter(s => s.name === source.name).length > 1 ? ' (' + source.file + ')' : '');
    option.textContent = name + (label ? ' · ' + label : '') + (index === 0 ? ' · ' + t('testLatestPdf') : '');
    option.selected = source.url === testState.selectedFile;
    select.appendChild(option);
  });
}

function selectTestPdf(url) { return selectSubject(testState.selectedSubject, null, false, url); }

function _renderTestSources() {
  if (testState.subjectLoading) return;
  const result = UNECTests.status(testState.selectedSubject)?.result;
  const box = document.getElementById('testSources');
  if (!result || !box) return;
  const status = document.getElementById('testSourceStatus');
  const omitted = result.rejected + result.conflicts;
  status.textContent = result.questions.length ? '' : t('testAutoEmpty');
  if (omitted) status.textContent += ' ' + _tTr('testOmitted', { n: omitted });
  if (result.failed) status.textContent += ' ' + _tTr('testFilesFailed', { n: result.failed });
  document.getElementById('testSourceRetry').hidden = !result.failed;
  box.innerHTML = `<details><summary>${_tEsc(_tTr('testSourceList', { n: result.files.length }))}</summary><ul>` + result.files.map(f =>
    `<li>${f.source.private?`<span>${_tEsc(f.source.name)}</span>`:`<a href="${_tEsc(f.source.url)}" target="_blank" rel="noopener">${_tEsc(f.source.name)}</a>`}<span>${_tEsc(f.error ? t('testSourceFailed') : f.questions.length ? _tTr('testQuestionsCount', { n: f.questions.length }) : t('testSourceEmpty'))}</span></li>`).join('') + '</ul></details>';
}

function selectCount(btn) {
  if(testState.starting||btn.disabled)return;
  document.querySelectorAll('.test-count-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  btn.classList.add('active');
  btn.setAttribute('aria-pressed', 'true');
  testState.selectedCount = parseInt(btn.dataset.count, 10);
  _renderTestHint();
}

// ── Testi Başlat ──────────────────────────────────────────────
// Partial Fisher-Yates, without reordering the source catalogue.
function sampleQuestions(pool, count) {
  const copy = pool.slice();
  const size = Math.min(count, copy.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(Math.random() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, size);
}

async function startTest() {
  const owner=typeof getCurrentUser==='function'?getCurrentUser():null;
  if(!owner){openAuthModal('login');return;}
  if(testState.starting||testState.currentQuiz.length&&!testState.result)return;
  const subject = testState.selectedSubject;
  if (!subject || testState.subjectLoading) return;

  const pool  = QUESTION_BANK[subject];
  if(!Array.isArray(pool))return;
  const range = document.getElementById('testRangeMode').checked;
  const selected = range
    ? _testRangeSelection(pool).questions
    : window.SmartPractice?.select(testState, pool, testState.selectedCount) ?? sampleQuestions(pool, testState.selectedCount);
  const count = selected?.length || 0;
  if (!count || count > TEST_MAX_QUESTIONS) return;
  const file=testState.selectedFile,request=testState.startRequest=(testState.startRequest||0)+1;testState.starting=true;_renderTestConfig();_renderTestPdfPicker();
  try{
    const reservation=await window.TestAccess.reserveClosed(file,count);
    if(request!==testState.startRequest||getCurrentUser()?.uid!==owner.uid||window.UNEC?.route?.tab!=='tests'||window.UNEC.route.query?.mode==='written')return;
    testState.ownerUid=owner.uid;testState.resultId=reservation.id;
    window.TestAccess.closedStarted();

  // Variantları hər sual üçün bir dəfə qarışdır, cavab indeksini yenilə
  testState.currentQuiz = selected.map(q => {
    const optionsWithIndex = sampleQuestions(q.options.map((opt, i) => ({ opt, i })), q.options.length);
    return {
      question: q.question,
      options:  optionsWithIndex.map(o => o.opt),
      answer:   optionsWithIndex.findIndex(o => o.i === q.answer),
      sources: q.sources
    };
  });

  testState.userAnswers  = new Array(count).fill(null);
  testState.currentIndex = 0;
  testState.timeLeft     = count * 60; // 1 dəq per sual
  testState.result       = null;

  document.getElementById('test-landing').style.display = 'none';
  document.getElementById('test-result').hidden = true;
  document.getElementById('test-quiz').style.display    = '';
  document.body.classList.add('in-quiz');

  document.getElementById('qTotalNum').textContent = count;
  renderQuizQuestion();
  startTimer();
  window.scrollTo({ top: 0, behavior: 'auto' });
  }catch(error){if(request===testState.startRequest&&getCurrentUser()?.uid===owner.uid)window.TestAccess?.closedError(error);}
  finally{if(request===testState.startRequest){testState.starting=false;_renderTestConfig();_renderTestPdfPicker();}}
}

// Testdən çıxış (nəticə yazılmır)
function exitTest() {
  if (!confirm(t('testExitConfirm'))) return;
  resetTest();
}

// ── Timer ──────────────────────────────────────────────────────
// Qalan vaxt bitmə anından hesablanır: tab arxa fonda olanda da düzgün işləyir.
function startTimer() {
  clearInterval(testState.timerInterval);
  testState.endAt = Date.now() + testState.timeLeft * 1000;
  updateTimerDisplay();
  testState.timerInterval = setInterval(() => {
    testState.timeLeft = Math.max(0, Math.ceil((testState.endAt - Date.now()) / 1000));
    updateTimerDisplay();
    if (testState.timeLeft <= 0) {
      clearInterval(testState.timerInterval);
      finishTest();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const m       = Math.floor(testState.timeLeft / 60);
  const s       = testState.timeLeft % 60;
  const display = document.getElementById('timerDisplay');
  if (display) {
    display.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    const timerEl = document.getElementById('testTimer');
    if (testState.timeLeft <= 60) timerEl.classList.add('timer-urgent');
    else                          timerEl.classList.remove('timer-urgent');
  }
}

// ── Sualı Göstər ──────────────────────────────────────────────
function renderQuizQuestion() {
  const idx   = testState.currentIndex;
  const q     = testState.currentQuiz[idx];
  const total = testState.currentQuiz.length;
  if (!q) return;

  document.getElementById('qCurrentNum').textContent = idx + 1;

  const bar = document.getElementById('testProgressBar');
  bar.max = total;
  bar.value = idx + 1;

  document.getElementById('testQNumber').textContent = `${t('testQuestionWord')} ${idx + 1}`;
  document.getElementById('testQText').textContent   = q.question;

  const optContainer = document.getElementById('testOptions');
  optContainer.replaceChildren();
  const letters = ['A', 'B', 'C', 'D', 'E'];

  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'test-option-btn';
    const chosen = testState.userAnswers[idx] === i;
    if (chosen) btn.classList.add('selected');
    btn.setAttribute('aria-pressed', String(chosen));
    const letter = document.createElement('span');
    letter.className = 'tob-letter';
    letter.textContent = letters[i] || String(i + 1);
    const text = document.createElement('span');
    text.className = 'tob-text';
    text.textContent = opt;
    btn.append(letter, text);
    btn.onclick = () => selectAnswer(i);
    optContainer.appendChild(btn);
  });

  const prevBtn   = document.getElementById('testPrevBtn');
  const nextBtn   = document.getElementById('testNextBtn');
  const finishBtn = document.getElementById('testFinishBtn');

  prevBtn.style.display   = idx === 0           ? 'none' : '';
  nextBtn.style.display   = idx === total - 1   ? 'none' : '';
  finishBtn.style.display = idx === total - 1   ? ''     : 'none';

  updateAnsweredInfo();
}

function selectAnswer(optIndex) {
  testState.userAnswers[testState.currentIndex] = optIndex;
  document.querySelectorAll('.test-option-btn').forEach((btn, i) => {
    btn.classList.toggle('selected', i === optIndex);
    btn.setAttribute('aria-pressed', String(i === optIndex));
  });
  updateAnsweredInfo();

}

function nextUnanswered() {
  const { currentIndex, userAnswers } = testState;
  for (let step = 1; step < userAnswers.length; step++) {
    const index = (currentIndex + step) % userAnswers.length;
    if (userAnswers[index] === null) {
      quizNav(index - currentIndex);
      return;
    }
  }
}

function updateAnsweredInfo() {
  const answered = testState.userAnswers.filter(a => a !== null).length;
  const total    = testState.currentQuiz.length;
  const el       = document.getElementById('testAnsweredInfo');
  const jump = document.getElementById('nextBlank');
  if (jump) jump.hidden = !testState.userAnswers.some((answer, i) => answer === null && i !== testState.currentIndex);
  if (el) el.textContent = _tTr('testAnswered', { a: answered, n: total });
}

function quizNav(dir) {
  const newIdx = testState.currentIndex + dir;
  if (newIdx < 0 || newIdx >= testState.currentQuiz.length) return;
  testState.currentIndex = newIdx;

  renderQuizQuestion();
  const question = document.getElementById('testQText');
  question.focus({ preventScroll: true });
  document.getElementById('test-quiz').scrollIntoView({ block: 'start' });
}

function confirmFinishTest() {
  const unanswered = testState.userAnswers.filter(a => a === null).length;
  if (unanswered > 0 && !confirm(_tTr('testUnansweredConfirm', { n: unanswered }))) return;
  finishTest();
}

// ── Testi Bitir ───────────────────────────────────────────────
function finishTest() {
  if(testState.result||!testState.currentQuiz.length)return;
  if(getCurrentUser()?.uid!==testState.ownerUid){resetTest();return;}
  clearInterval(testState.timerInterval);
  document.body.classList.remove('in-quiz');

  let correct = 0;
  testState.currentQuiz.forEach((q, i) => {
    if (testState.userAnswers[i] === q.answer) correct++;
  });
  const total   = testState.currentQuiz.length;
  const pct     = Math.round((correct / total) * 100);
  const skipped = testState.userAnswers.filter(a => a === null).length;
  const wrong   = total - correct - skipped;
  testState.result = { correct, wrong, skipped, total, pct };
  window.SmartPractice?.record(testState, QUESTION_BANK[testState.selectedSubject]);
  window.UNECMistakes?.record(testState);

  document.getElementById('test-quiz').style.display   = 'none';
  document.getElementById('test-result').hidden = false;

  _paintResult();
  renderReview();
  setReviewFilter('all');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Firebase — quiz nəticəsini saxla
  if (window.TestAccess) {
    const _subj = testState.selectedSubject || t('testUnknownSubject');
    window.TestAccess?.record({subject:_subj,score:correct,total,mistakes:wrong,uid:testState.ownerUid,id:testState.resultId,personal:String(testState.selectedFile).startsWith('private:'),source:testState.selectedFile});
  }
}

// Nəticə kartını (mətn, ikon, halqa) çək — dil dəyişəndə də çağırılır
function _paintResult() {
  const r = testState.result;
  if (!r) return;
  const { correct, wrong, skipped, total, pct } = r;

  let icon, titleKey, tone;
  if (pct >= 90)      { icon = 'trophy';     titleKey = 'testResExcellent'; tone = 'good'; }
  else if (pct >= 75) { icon = 'sparkles';   titleKey = 'testResGood';      tone = 'good'; }
  else if (pct >= 50) { icon = 'thumbs-up';  titleKey = 'testResAverage';   tone = 'mid'; }
  else                { icon = 'book-open';  titleKey = 'testResPractice';  tone = 'bad'; }

  const card = document.querySelector('#test-result .test-result-card');
  if (card) card.setAttribute('data-tone', tone);

  const subject = document.getElementById('practice-result-subject');
  if (subject) subject.textContent = testState.selectedSubject;
  for (const button of document.querySelectorAll('#testReviewFilters [data-rf]')) {
    const count = { all: total, wrong, skip: skipped }[button.dataset.rf];
    button.disabled = !count;
  }
  document.getElementById('resultEmoji').innerHTML = _tIc(icon);
  document.getElementById('resultTitle').textContent   = t(titleKey);
  document.getElementById('resultScore').textContent   = `${correct} / ${total}`;
  document.getElementById('resultPercent').textContent = `${pct}%`;
  document.getElementById('resultStats').innerHTML =
    `<span class="rs-correct"><b>${correct}</b>${_tEsc(t('testStatCorrect'))}</span>` +
    `<span class="rs-wrong"><b>${wrong}</b>${_tEsc(t('testStatWrong'))}</span>` +
    `<span class="rs-skip"><b>${skipped}</b>${_tEsc(t('testStatSkipped'))}</span>`;

  const ring = document.getElementById('resultRingFill');
  if (ring) {
    const C = 2 * Math.PI * 52;
    ring.style.strokeDasharray = C.toFixed(2);
    ring.style.strokeDashoffset = C.toFixed(2);
    setTimeout(() => { ring.style.strokeDashoffset = (C * (1 - pct / 100)).toFixed(2); }, 80);
  }
}

// ── İcmalı Göstər ─────────────────────────────────────────────
function renderReview() {
  const list    = document.getElementById('testReviewList');
  list.replaceChildren();
  const letters = ['A', 'B', 'C', 'D', 'E'];
  const counts  = { all: 0, wrong: 0, skip: 0 };

  testState.currentQuiz.forEach((q, i) => {
    const ua        = testState.userAnswers[i];
    const isCorrect = ua === q.answer;
    const isSkipped = ua === null;
    counts.all++;
    if (isSkipped) counts.skip++; else if (!isCorrect) counts.wrong++;

    const card = document.createElement('div');
    card.className = `review-item ${isCorrect ? 'ri-correct' : isSkipped ? 'ri-skip' : 'ri-wrong'}`;

    let optHtml = '';
    q.options.forEach((opt, j) => {
      let cls = 'ro-opt';
      if (j === q.answer)              cls += ' ro-correct';
      else if (j === ua && !isCorrect) cls += ' ro-wrong';
      // rəng tək başına məna daşımasın: ikon + ekran oxuyucu üçün mətn
      let mark = '';
      if (j === q.answer)              mark = `<span class="ro-mark">${_tIc('check')}<span class="sr-only">${_tEsc(t('testRevCorrect'))}</span></span>`;
      else if (j === ua && !isCorrect) mark = `<span class="ro-mark">${_tIc('x')}<span class="sr-only">${_tEsc(t('testRevWrong'))}</span></span>`;
      optHtml += `<div class="${cls}"><span class="ro-letter">${letters[j] || j + 1}</span><span class="ro-text">${_tEsc(opt)}</span>${mark}</div>`;
    });

    const badge = isCorrect ? _tIc('check') + _tEsc(t('testRevCorrect'))
                : isSkipped ? _tIc('minus') + _tEsc(t('testRevSkipped'))
                :             _tIc('x') + _tEsc(t('testRevWrong'));
    card.innerHTML = `
      <div class="ri-header">
        <span class="ri-num">${i + 1}</span>
        <span class="ri-badge">${badge}</span>
      </div>
      <div class="ri-question">${_tEsc(q.question)}</div>
      <div class="ri-options">${optHtml}</div>`;
    const source = q.sources?.[0];
    if (source) {
      const link = document.createElement('a');
      link.className = 'test-question-source'; link.target = '_blank'; link.rel = 'noopener';
      link.href = source.url + '#page=' + (source.page || 1);
      link.textContent = t('testQuestionSource') + ': ' + source.name + (source.number ? ' · ' + t('testQuestionWord') + ' ' + source.number : '');
      card.appendChild(link);
    }
    list.appendChild(card);
  });

  ['all', 'wrong', 'skip'].forEach(k => {
    const el = document.getElementById('rfc-' + k);
    if (el) el.textContent = counts[k];
  });
}

// Baxışda filtr: hamısı / yalnız yanlışlar / keçilmişlər
function setReviewFilter(f) {
  const list = document.getElementById('testReviewList');
  if (list) list.setAttribute('data-filter', f);
  document.querySelectorAll('#testReviewFilters [data-rf]').forEach(b => {
    const on = b.dataset.rf === f;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

function scrollToReview() {
  const el = document.getElementById('testReviewSection');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Reset ──────────────────────────────────────────────────────
function resetTest() {
  clearInterval(testState.timerInterval);
  document.body.classList.remove('in-quiz');
  testState.currentQuiz  = [];
  testState.userAnswers  = [];
  testState.currentIndex = 0;
  testState.result       = null;
  if (testState.selectedSubject) _renderTestConfig();

  document.getElementById('test-quiz').style.display    = 'none';
  document.getElementById('test-result').hidden = true;
  document.getElementById('test-landing').style.display = '';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Dil dəyişəndə dinamik mətnləri yenilə
window.addEventListener('unec:langchange', () => {
  if (!document.getElementById('testSubjectSelect')) return;
  renderTestSubjects();
  if (testState.selectedSubject) _renderTestConfig();
  _renderTestPdfPicker();
  _renderTestSources();
  if (document.getElementById('test-quiz').style.display === '' && testState.currentQuiz.length) {
    document.getElementById('testQNumber').textContent = `${t('testQuestionWord')} ${testState.currentIndex + 1}`;
    updateAnsweredInfo();
  }
  if (!document.getElementById('test-result').hidden && testState.result) {
    _paintResult();
    renderReview();
  }
});

// ── QR Ödəniş Modali ──────────────────────────────────────────
function openQRModal(type, customNote) {
  const overlay = document.getElementById('qrPayOverlay');
  const img     = document.getElementById('qrModalImg');
  const title   = document.getElementById('qrModalTitle');
  const icon    = document.getElementById('qrModalIcon');
  const note    = document.getElementById('qrModalNote');

  if (type === 'birbank') {
    img.src   = 'images/birbankqr.png';
    img.alt   = 'Birbank QR';
    title.textContent = 'Birbank QR';
    icon.textContent  = 'account_balance';
    note.textContent  = customNote || 'Birbank tətbiqini açın → QR Skan → kodu oxudun';
  } else {
    img.src   = 'images/m10qr.png';
    img.alt   = 'm10 QR';
    title.textContent = 'm10 QR';
    icon.textContent  = 'account_balance_wallet';
    note.textContent  = customNote || 'm10 tətbiqini açın → Köçürmə → QR Skan edin';
  }

  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeQRModal() {
  const overlay = document.getElementById('qrPayOverlay');
  overlay.classList.add('hidden');
  document.body.style.overflow = '';
}

// Esc düyməsi ilə bağla
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') closeQRModal();
});
