import {journey} from './atlas-model.mjs';

const U = window.UNEC;
const {ic, esc, tr} = U;
const root = document.getElementById('atlasRoot');
const tx = (az,en) => lang === 'en' ? en : az;
const size = 5;
const start = ['Menecment','Mikroiqtisadiyyat','Makroiqtisadiyyat','Statistika','Maliyyə uçotu'];
let subjects, tests, trip, uid, stop, selected = 0, generation = 0;
const find = selector => root.querySelector(selector);

function sea() {
  return `<svg class="ta-water" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id="ta-ripples" width="83" height="51" patternUnits="userSpaceOnUse">
        <path d="M9 8q4 3 8 0t8 0M41 36q5 3 10 0m3 0h3" fill="none" stroke="#9bf4f6" stroke-width="1.4" stroke-linecap="round" opacity=".38"/>
      </pattern>
      <pattern id="ta-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M0 50V0H50" fill="none" stroke="#acf8ff" opacity=".14"/></pattern>
      <g id="ta-isle">
        <ellipse rx="66" ry="29" fill="#53ead8" opacity=".24"/>
        <ellipse rx="60" ry="25" fill="none" stroke="#a8ffef" stroke-dasharray="54 9 15 4"/>
        <path d="M-54 0Q-52 19-20 21L10 25Q44 22 51 7L53-3Z" fill="#8c624a"/>
        <path d="M-46 6L-44 14M-29 12L-27 18M22 14L21 20M33 8L31 16" stroke="#cb8f61" stroke-width="6"/>
        <path d="M-54 0Q-52-19-16-18L5-22Q43-20 53-4Q54 13 11 18L-22 15Q-45 13-54 0" fill="#ffd891"/>
        <ellipse cy="-4" rx="48" ry="17" fill="#65b660"/>
        <ellipse cx="-6" cy="-7" rx="41" ry="14" fill="#a3da68"/>
        <path d="M4 3L16 10L28 11L34 18" stroke="#fff3bd" fill="none" stroke-width="4"/>
      </g>
      <g id="ta-tree">
        <path d="M0 0v-12" stroke="#694331" stroke-width="3"/>
        <path d="M0-30L-9-8L0-5L9-8Z" fill="#086e5b"/><path d="M0-30L-9-8L0-5Z" fill="#19ac74"/>
      </g>
    </defs>
    <rect width="400" height="400" fill="url(#ta-grid)"/>
    <rect width="400" height="400" fill="url(#ta-ripples)"/>
    <path d="M93 72Q200 20 307 72C390 122 284 153 200 196S20 244 93 322Q200 285 307 322" stroke="#d8faf9" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round" fill="none" opacity=".72"/>
    <g transform="translate(58 175)"><g class="ta-boat"><ellipse cy="6" rx="17" ry="4" fill="#073c60" opacity=".44"/><path d="M-15-1H16L9 6H-9Z" fill="#ff974b"/><path d="M0-26V-3H-13Z" fill="white"/><path d="M3-21V-3H14Z" fill="#ffd868"/></g></g>
    <g transform="translate(347 209)" fill="#cdfbff" opacity=".8">
      <circle r="19" stroke="currentColor" fill="none"/>
      <path d="M0-28L5-5L22 0L5 5L0 28L-5 5L-22 0L-5-5Z"/>
      <path fill="#11718b" d="M0-28L5-5L0 0L-5 5L0 28Z"/>
      <text y="-32" text-anchor="middle" font-size="11" font-weight="800">N</text>
    </g>
  </svg>`;
}

// Small original isometric landmarks share the same shoreline and trees.
function landmark(index) {
  const page = Math.floor(index / size);
  const n = (index + page) % size;
  const buildings = [
    `<path d="M-23 3V-24H23V3Z" fill="#fff3d7"/><path d="M23 3L32-3V-27L23-24" fill="#c18558"/>
     <path d="M-29-23L0-42L29-23Z" fill="#ec784c"/><path d="M0-42L12-46L38-28L29-23Z" fill="#a13e38"/>
     <path d="M-21-18H21V-7H-21Z" fill="#163b64"/><text y="-9" text-anchor="middle" font-weight="900" font-size="10" fill="white">UNEC</text>
     <path d="M-26 4H26M-30 8H30" stroke-width="3" stroke="#e8c49a"/>`,
    `<path d="M-15 5L-8-39H8L15 5Z" fill="#fff8df"/><path d="M-11-26H11L12-15H-12Z M-15 5H15L14-5H-14Z" fill="#e75238"/>
     <path d="M-12-39H12V-53L0-61L-12-53Z" fill="#203958"/><path d="M-7-50H7V-42H-7Z" fill="#ffda61"/><path d="M-16-38H16" stroke="#122f49" stroke-width="4"/>`,
    `<path d="M-24 5V-21H23V5Z" fill="#faf3d9"/><path d="M-21-21A21 21 0 0 1 21-21Z" fill="#4177bc"/><path d="M-16-21Q-15-38 0-42L-6-21" fill="#70d8ed"/>
     <path d="M-28-21H28M-27 5H27" stroke="#225477" stroke-width="4"/><path d="M-7 5V-8A7 7 0 0 1 7-8V5" fill="#114262"/><path d="M5-33L27-51" stroke="#fff3d6" stroke-width="8"/>`,
    [-21,-5,11].map((x,i)=>`<g transform="translate(${x} 2)"><rect y="-${18+i*13}" width="13" height="${18+i*13}" fill="${['#ffd159','#fd7951','#377bef'][i]}"/><path d="M0-${18+i*13}l5-4h13l-5 4Z" fill="#fff3c5"/><path d="M13 0l5-4v-${18+i*13}l-5 4Z" fill="#264976"/></g>`).join(''),
    `<path d="M-23 2V-23H23V2" fill="#2b5463"/><path d="M-24-23V2M-8-23V2M8-23V2M24-23V2" stroke-width="7" stroke="#ffefcb"/>
     <path d="M-33-22L0-44L33-22Z" fill="#5462ae"/><circle cy="-31" r="5" fill="#ffda5f"/><path d="M-29 3H29M-33 8H33" stroke="#f9e2b7" stroke-width="4"/>`
  ];
  return `<svg class="ta-art" viewBox="-72 -66 144 100" aria-hidden="true">
    <use href="#ta-isle"/>
    ${page%2 ? '<path d="M-45 7l-14 8m5-10-13 7" stroke="#fff" stroke-width="2"/><path d="M28 13l18 10m-16-12 18 10" stroke="#af6b47" stroke-width="3"/>' : ''}
    <use href="#ta-tree" transform="translate(-36 -5) scale(1.2)"/>
    <use href="#ta-tree" transform="translate(38 -2)"/>${buildings[n]}
    <use href="#ta-tree" transform="translate(-31 9) scale(.67)"/>
  </svg>`;
}

function render() {
  const page = Math.floor(selected / size);
  const pages = Math.ceil(subjects.length / size);
  const focus = document.activeElement?.dataset.island;
  const current = trip.islands[selected];
  const status = i => i.count ? tx('Tamamlanıb','Completed') : i.open ? tx('Açıqdır','Open') : tx('Bağlıdır','Locked');
  const icon = i => ic(i.count ? 'circle-check' : i.open ? 'flag' : 'lock');
  const file = tests[current.name]?.[0]?.file;
  const detail = current.count
    ? tx('Sınaq sayı','Attempts')+' · '+current.count+' &nbsp; '+tx('Ən yaxşı nəticə','Best result')+' · '+current.best+'%'
    : current.open ? tx('Bu adada hələ sınaq tamamlamamısan.','No completed tests on this island yet.')
      : tx('Açmaq üçün qalan sınaq sayı','Tests left to unlock')+' · '+current.remaining;
  root.innerHTML = `<header class="ta-head">
    <a class="icon-btn" href="#/functions" aria-label="${tr('navFunctions')}">${ic('arrow-left')}</a>
    <h1>${tr('navAtlas')}</h1>
    <span>${ic('ship')} Tide Atlas</span>
  </header>
  <div class="ta-layout">
    <div>
      <div class="ta-map" data-sea="${page%3}">
        ${sea()}
        ${trip.islands.slice(page*size,page*size+size).map((i,n)=>{
          const index = page*size+n;
          return `<button class="ta-island ${i.open?'':'ta-locked'}" data-island="${index}"
            aria-label="${esc(i.name)} · ${status(i)}" aria-pressed="${index===selected}">
            ${landmark(index)}
            <span>${icon(i)}<b>${esc(i.name)}</b></span>
          </button>`;
        }).join('')}
      </div>
      <nav class="ta-pages" aria-label="${tx('Xəritələr','Maps')}">
        <button class="icon-btn" data-dir="-1" aria-label="${tx('Əvvəlki xəritə','Previous map')}" ${page===0?'disabled':''}>${ic('chevron-left')}</button>
        <span>${tx('Xəritə','Map')} ${page+1} / ${pages}</span>
        <button class="icon-btn" data-dir="1" aria-label="${tx('Növbəti xəritə','Next map')}" ${page===pages-1?'disabled':''}>${ic('chevron-right')}</button>
      </nav>
    </div>
    <section class="ta-info">
      <label for="ta-subject">${tx('Fənn seç','Select subject')}</label>
      <select id="ta-subject">${subjects.map((name,n)=>`<option value="${n}" ${n===selected?'selected':''}>${n+1}. ${esc(name)}</option>`).join('')}</select>
      <div class="ta-selection" aria-live="polite">
        <span>${icon(current)} ${status(current)} · ${tx('Ada','Island')} ${selected+1}</span>
        <h2>${esc(current.name)}</h2>
        <p>${detail}${file ? '' : '<br>'+tx('Bu fənn üçün hazırda qapalı sınaq yoxdur.','No multiple-choice test is available for this subject yet.')}</p>
      </div>
      <div class="ta-actions">
        ${file ? `<a class="btn btn--primary" href="#/tests?practice=${encodeURIComponent(file)}">${ic('clipboard-check')}${tx('Sınağı aç','Open test')}</a>` : ''}
        <a class="btn ${file?'btn--secondary':'btn--primary'}" href="${esc(U.subjectHref(current.name))}">${ic('book-open')}${tx('Materiallar','Materials')}</a>
      </div>
      <div class="ta-progress">
        <strong>${tx('Açılan adalar','Islands unlocked')} <span>${trip.opened} / ${subjects.length}</span></strong>
        <progress value="${trip.opened}" max="${subjects.length}" aria-label="${tx('Açılan adalar','Islands unlocked')}"></progress>
        <p>${trip.opened===subjects.length ? tx('Bütün adaları açmısan!','All islands unlocked!') : tx('Kataloqdakı fənlər üzrə hər tamamlanmış sınaq bir ada açır. Bağlı adada da dərs oxuya və sınaq verə bilərsən.','Each completed catalogue test opens an island. You can study and take tests on locked islands too.')}</p>
        ${uid ? '' : `<button class="btn btn--secondary" data-login>${ic('log-in')} ${tx('İrəliləyişini görmək üçün daxil ol','Sign in to see your progress')}</button>`}
      </div>
    </section>
  </div>`;
  if (focus !== undefined) find('[aria-pressed="true"]').focus({preventScroll:true});
}

async function mount(event) {
  const epoch = ++generation;
  stop?.();
  stop = null;
  trip = null;
  if (event?.type === 'unec:ownerchange') selected = 0;
  root.replaceChildren();
  if (U.route?.tab !== 'atlas') return;
  root.textContent = tx('Xəritə yüklənir…','Loading map…');
  if (!window.UNECStudyKernel) await window.loadStudyKernel?.();
  if (epoch !== generation) return;
  const names = Object.keys(U.getSubjectCatalog());
  subjects = [...new Set([...start.filter(s=>names.includes(s)),...names])];
  tests = UNECTestBank.catalog(data, BASE);
  uid = window.getCurrentUser?.()?.uid;
  if (selected >= subjects.length) selected = 0;
  if (!uid) {
    trip = journey(subjects, []);
    render();
    return;
  }
  const valid = () => epoch === generation && uid === window.getCurrentUser?.()?.uid;
  const fail = () => {
    if (valid()) root.innerHTML = `<p role="alert">${tx('Sınaq nəticələri yüklənmədi.','Could not load test results.')}</p>
      <button class="btn btn--secondary" data-retry>${tx('Yenidən yoxla','Retry')}</button>`;
  };
  try {
    stop = getDb().collection('users').doc(uid).collection('quiz_results').onSnapshot(snapshot=>{
      if (!valid()) return;
      trip = journey(subjects, snapshot.docs.map(doc=>doc.data()));
      render();
    },fail);
  } catch { fail(); }
}

root.addEventListener('click', event=>{
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.hasAttribute('data-login')) return openAuthModal('login');
  if (button.hasAttribute('data-retry')) return mount();
  const {island,dir} = button.dataset;
  if (dir) selected = (Math.floor(selected / size)+Number(dir))*size;
  else if (island !== undefined) selected = Number(island);
  else return;
  render();
  if (dir) (find(`[data-dir="${dir}"]:enabled`) || find('[data-dir]:enabled')).focus({preventScroll:true});
});
root.addEventListener('change',event=>{
  if (event.target.id !== 'ta-subject') return;
  selected = Number(event.target.value);
  render();
  find('select').focus({preventScroll:true});
});
for (const event of ['unec:routechange','unec:ownerchange']) window.addEventListener(event,mount);
window.addEventListener('unec:langchange',()=>{
  if (find('.ta-map')) render();
  else mount();
});
mount();
