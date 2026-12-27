// Only show activity that can be reopened for the current student.
(function (U, L, P) {
  'use strict';
  const panel = document.getElementById('studyDay');
  const tr = (az,en) => lang === 'en' ? en : az;
  const {ic,esc} = U;
  function recent(uid) {
    const rows = L.read('reading',uid).reverse().filter(r => Number.isSafeInteger(r.page) && r.page > 1);
    if (!rows.length) return;
    const pdfs = new Map(U.getIndex().filter(m => m.kind === 'pdf').map(m => [m.url,m]));
    for (const row of rows) {
      const material = pdfs.get(row.url);
      if (material && L.version(material) === row.version) return {material,page:row.page};
    }
  }
  function action(icon,caption,title,href) {
    const tag = href ? 'a' : 'button';
    return `<${tag} ${href ? 'href="#'+esc(href)+'"' : 'type="button" data-action="'+icon+'" aria-haspopup="dialog"'}>
      ${ic(icon)}<span><small>${esc(caption)}</small><strong>${esc(title)}</strong></span>${ic('chevron-right')}
    </${tag}>`;
  }
  let lastHTML;
  function clear() {
    lastHTML = null;
    panel.hidden = true;
    panel.replaceChildren();
    panel.onclick = null;
  }
  function render() {
    const uid = L.owner();
    if (U.route?.tab !== 'home' || (uid && !UNECStudy.owns(uid))) return clear();
    const day = P.today();
    const reading = recent(uid);
    const due = L.read('cards',uid).filter(c => c.due && c.due <= day).length;
    const exam = JSON.parse(UNECStudy.getItem('exam_countdowns') || '[]')
      .filter(e => e?.date > day && Number.isFinite(Date.parse(e.date)))
      .sort((a,b) => a.date.localeCompare(b.date))[0];
    const rows = [];
    if (reading) rows.push(action('book-open',tr('Oxumağa davam et · səh. ','Continue reading · p. ')+reading.page,reading.material.name));
    if (due) rows.push(action('layers',tr('Bu gün təkrar et','Review today'),tr(due+' yaddaş kartı',due+' flashcard'+(due===1?'':'s'))));
    let subject;
    if (exam) {
      const days = (Date.parse(exam.date)-Date.parse(day))/86400000;
      if (days <= 7) {
        const normalize = name => name.trim().toLocaleLowerCase('az');
        subject = Object.keys(U.getSubjectCatalog()).find(name => normalize(name) === normalize(String(exam.name)));
      }
      rows.push(action('clock',tr('İmtahana '+days+' gün qalıb',days===1?'Exam tomorrow':'Exam in '+days+' days'),exam.name,'/timer?section=exams'));
    }
    if (!rows.length && document.getElementById('home-agenda').hidden)
      rows.push(action('calendar-days',tr('Həftəni planlaşdır','Plan your week'),tr('Dərs cədvəlini qur','Set up your timetable'),'/timer?section=planner'));
    const active = document.querySelector('[data-study-timer]:not([hidden])');
    if (subject && !due && !active) {
      rows.push(action('bookmark',tr('İmtahana hazırlaş','Prepare for your exam'),subject,U.subjectHref(subject).slice(1)));
    } else if (!due || active) {
      rows.push(action('timer',active ? tr('Taymerə qayıt','Return to timer') : tr('Günün tövsiyəsi','Study tip'),
        active ? active.querySelector('[data-study-mode]').textContent : tr('25 dəqiqə fokuslan','Focus for 25 minutes'),'/timer'));
    }
    const {complete,failed} = UNECMissions.summary();
    const ready = Number.isInteger(complete) && !failed;
    const status = ready ? complete+' / 4' : failed ? tr('Yüklənmədi','Unavailable') : '…';
    const mission = uid ? `<a class="day-missions" href="#/missions">${ic('target')}${tr('Dərs missiyaları','Study missions')}
      <b>${status}</b>${ic('chevron-right')}
      ${ready ? '<progress aria-label="'+tr('Gündəlik missiyalar','Daily missions')+'" max="4" value="'+complete+'"></progress>' : ''}
      </a>` : '';
    const html = `<div class="home-heading"><h2 id="studyDayTitle">${tr('Bu gün','Today')}</h2></div>
      <div class="day-actions">${rows.join('')}</div>${mission}`;
    panel.hidden = false;
    if (lastHTML !== html) {
      lastHTML = html;
      const focused = panel.contains(document.activeElement) && document.activeElement;
      panel.innerHTML = html;
      if (focused) [...panel.querySelectorAll('a,button')].find(el =>
        el.href === focused.href && el.dataset.action === focused.dataset.action)?.focus({preventScroll:true});
    }
    panel.onclick = event => {
      if (uid !== L.owner() || (uid && !UNECStudy.owns(uid))) return clear();
      const key = event.target.closest('button')?.dataset.action;
      if (key === 'layers') U.desk.open('cards');
      if (key === 'book-open') U.reader.open(reading.material);
    };
  }
  window.addEventListener('unec:ownerchange',clear);
  for (const event of ['authchange','routechange','langchange','studychange','readingchange','missionprogress','examedit'])
    window.addEventListener('unec:'+event,render);
  document.addEventListener('close',event => {
    if (event.target.matches?.('.study-desk')) render();
  },true);
  document.addEventListener('visibilitychange',() => { if (!document.hidden) render(); });
  const timer = document.querySelector('[data-study-timer]');
  if (timer) new MutationObserver(render).observe(timer,{attributes:true,attributeFilter:['hidden']});
  render();
})(UNEC, UNECLearning, StudyPlanner);
