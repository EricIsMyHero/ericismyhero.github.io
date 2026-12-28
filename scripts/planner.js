(function (P, L) {
  'use strict';
  const root = document.getElementById('planner');
  const jump = document.getElementById('planner-jump');
  jump.onclick = () => root.scrollIntoView({block:'start'});
  const tr = (az,en) => lang === 'en' ? en : az;
  const esc = value => UNEC.esc(String(value));
  const id = () => crypto.randomUUID();
  const guide = window.UNEC_COMPASS_DATA.find(a => a.campusRoutes);
  const campuses = guide.campusRoutes.campuses;
  const campusName = key => campuses.find(c => c.id === key)?.name[lang] || '';
  const options = (items, current) => items.map(([value,label]) =>
    `<option value="${esc(value)}" ${String(value)===String(current)?'selected':''}>${esc(label)}</option>`).join('');
  const button = (action, text, primary = false) =>
    `<button type="button" class="btn btn--${primary?'primary':'secondary'} btn--sm" data-do="${action}">${esc(text)}</button>`;
  const field = (label, input) => `<label>${label}${input}</label>`;
  const input = (name, type, value, attrs='') =>
    `<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`;
  function format(d) {
    const dt = new Date(d);
    if (lang === 'en') return new Intl.DateTimeFormat('en-GB',
      {weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(dt);
    const weekdays = ['Bazar','B.e.','Ç.a.','Çər.','C.a.','Cümə','Şənbə'];
    return weekdays[dt.getUTCDay()] + ' · ' + d.slice(8) + '.' + d.slice(5,7);
  }
  const exams = () => JSON.parse(UNECStudy.getItem('exam_countdowns') || '[]')
    .filter(e => Number.isSafeInteger(e?.id) && Number.isFinite(Date.parse(e.date)))
    .sort((a,b) => a.date.localeCompare(b.date));
  let uid, state, cursor, editing, selected, view = 'week', draft;
  const home = document.getElementById('home-agenda');
  const weekName = key => key==='upper' ? tr('Üst həftə','Upper week') : key==='lower' ? tr('Alt həftə','Lower week') : '';
  const locationOf = c => [campusName(c.campus), c.room && tr('Aud. ','Room ')+c.room].filter(Boolean).join(' · ');
  const classWeek = day => {
    const c = state.classes.find(c=>P.phase(c,day) && P.monday(c.date)<=P.monday(day) && P.monday(c.until)>=P.monday(day));
    return c ? weekName(P.phase(c,day)) : '';
  };
  function countdown(next,now) {
    const mins=Math.ceil((next.at-now)/60000);
    const days=Math.floor(mins/1440), hours=Math.floor(mins%1440/60);
    return [days && days+tr(' gün','d'), hours && hours+tr(' saat','h'), (mins%60||!hours&&!days) && mins%60+tr(' dəq','m')].filter(Boolean).join(' ');
  }
  let lastDay, lastMinute;
  function refreshAgenda() {
    if (uid!==L.owner()) return;
    const day=P.today(), now=Date.now();
    lastDay=day; lastMinute=Math.floor(now/60000);
    const next=P.upcoming(state.classes,now);
    const events=P.agenda(state.classes,exams(),state.plans,day,day);
    const phase=classWeek(day);
    const upcoming=next ? `<div class="pl-next"><div><small>${tr('Növbəti dərs','Next class')} · ${esc(format(next.date))} · ${next.start}</small>
      <strong>${esc(next.name)}</strong><span>${esc(locationOf(next))}</span></div>
      <b data-countdown>${countdown(next,now)}</b></div>` : '';
    const panel=root.querySelector('#planner-next');
    if (panel) panel.innerHTML=upcoming;
    home.hidden=!next && !events.length;
    if (home.hidden) { home.replaceChildren(); return; }
    home.innerHTML=`<div class="home-heading"><h2 id="home-agenda-title">${tr('Bugünkü cədvəl','Today’s schedule')}</h2>
      <a href="#/timer?section=planner">${tr('Cədvəli aç','Timetable')} ${UNEC.ic('chevron-right')}</a></div>
      <small>${esc([format(day),phase,tr('Bakı vaxtı','Baku time')].filter(Boolean).join(' · '))}</small>
      ${next?.date===day?'':upcoming}
      ${events.length ? events.map(c=>{
        if (!c.exam && next?.date===day && c.id===next.id) return upcoming;
        const live=!c.exam && P.instant(day,c.start)<=now && now<P.instant(day,c.end);
        return `<div class="pl-home-event ${live?'pl-live':''}"><b>${c.start||'—'}</b><div><strong>${esc(c.name)}</strong>
          <small>${c.exam?tr('İmtahan','Exam'):esc([live?tr('Hazırda','In progress'):'',locationOf(c),c.end].filter(Boolean).join(' · '))}</small></div></div>`;
      }).join('') : `<p>${tr('Bu gün dərs yoxdur.','No classes today.')}</p>`}`;
  }
  let planningDay;
  function recompute() {
    planningDay = P.today();
    const plans = P.personalize(state.classes,exams(),state.plans,Date.now());
    if (plans !== state.plans && JSON.stringify(plans)!==JSON.stringify(state.plans)) {
      save({plans},false);
      draft = null;
    }
  }
  function reset() {
    uid = L.owner();
    const saved = L.read('planner', uid)[0];
    state = saved || {classes:[], plans:{}, major:getSelectedMajor(), term:1, scope:id(), sequence:0};
    if (uid && UNECStudy.owns(uid)) state.classes = L.read("lessons",uid);
    cursor = P.today();
    editing = draft = selected = null;
    recompute();
    render();
  }
  function save(changes,adapt=true) {
    const next = {...state, ...changes, sequence:state.sequence+1};
    if (adapt && (changes.plans || changes.classes)) {
      next.plans = P.personalize(next.classes,exams(),next.plans,Date.now());
    }
    const sync = uid && UNECStudy.owns(uid);
    if (!L.write('planner', uid, [sync ? {...next, classes:[]} : next]) ||
        (sync && changes.classes && !L.write('lessons', uid, changes.classes))) {
      alert(tr('Dəyişiklik yadda saxlanılmadı.', 'Could not save changes.'));
      return false;
    }
    state = next;
    if (changes.classes) draft = null;
    return true;
  }
  function subjects() {
    const courses = CURRICULUM_DATA[state.major]?.['semester'+state.term];
    return [...new Set(courses ? courses.map(c => c.name) : Object.keys(UNEC.getSubjectCatalog()))].sort();
  }
  function classForm() {
    const c = editing;
    const required = 'required';
    return `<form id="lesson-form">
      <div class="pl-fields">
      ${field(tr('Fənn','Subject'),input('name','text',c.name,'list="study-subjects" maxlength="120" required'))}
      ${field(tr('Tarix','Date'),input('date','date',c.date,required))}
      ${field(tr('Başlanğıc','Start'),input('start','time',c.start,required))}
      ${field(tr('Bitmə','End'),input('end','time',c.end,required))}
      ${field(tr('Korpus','Campus'),`<select name="campus">${options([['','—'],...campuses.map(v=>[v.id,v.name[lang]])],c.campus)}</select>`)}
      ${field(tr('Auditoriya','Room'),input('room','text',c.room,'maxlength="50"'))}
      ${field(tr('Təkrar','Repeat'),`<select name="repeat" ${c.single?'disabled':''}>${options([[0,tr('Bir dəfə','Once')],[7,tr('Hər həftə','Weekly')],[14,tr('İki həftədən bir','Fortnightly')],['upper',weekName('upper')],['lower',weekName('lower')]],c.repeat===14 && c.weekType || c.repeat)}</select>`)}
      ${field(tr('Son tarix','Until'),input('until','date',c.until,c.repeat?'required':'disabled'))}
      </div>
      <p>${tr('Alt və üst həftə üçün ilk dərsin faktiki tarixini seç. Dərs həmin tarixdən iki həftədən bir təkrarlanır.','For upper or lower weeks, choose the first actual class date. Classes repeat every two weeks from that date.')}</p>
      <div class="pl-actions"><button class="btn btn--primary">${tr('Yadda saxla','Save')}</button>
      ${button('cancel',tr('Ləğv et','Cancel'))}</div></form>`;
  }
  function schedule() {
    const start = view === 'week' ? P.monday(cursor) : cursor;
    const length = view === 'week' ? 7 : 1;
    const events = P.agenda(state.classes,exams(),state.plans,start,P.add(start,length-1));
    for (const exam of exams()) {
      const plan = state.plans[exam.id];
      if (!plan) continue;
      for (const b of P.allocate(plan,exam.date,plan.start).blocks) {
        if (b.date<start || b.date>P.add(start,length-1)) continue;
        events.push({study:true,id:exam.id,name:exam.name,...b,start:plan.slots[b.date].at||'09:00'});
      }
    }
    events.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
    const phase=classWeek(start);
    return `<div class="pl-fields">
      ${field(tr('İxtisas','Major'),`<select name="major">${options([['all',tr('Bütün fənlər','All subjects')],...Object.entries(CURRICULUM_DATA).map(([k,m])=>[k,m.name])],state.major)}</select>`)}
      ${field(tr('Semestr','Semester'),`<select name="term">${options(Array.from({length:8},(_,i)=>[i+1,i+1]),state.term)}</select>`)}
      </div>
      <div class="pl-actions">${button('prev',tr('Əvvəlki','Previous'))}
      ${input('cursor','date',cursor,'aria-label="'+tr('Tarix','Date')+'"')}
      ${button('next',tr('Növbəti','Next'))}${button('today',tr('Bu gün','Today'))}
      ${button('new',tr('+ Dərs əlavə et','+ Add class'),true)}</div>
      <div class="pl-cycle"><b>${esc(phase||tr('Bakı vaxtı','Baku time'))}</b>
        ${field(tr('Dərsdən əvvəl xatırlat','Class reminder'),`<select name="classAlert" ${editing?'disabled':''}>${options([[0,tr('Söndürülüb','Off')],...[5,10,15,30,60].map(n=>[n,n+tr(' dəq əvvəl',' min before')])],state.classAlert||0)}</select>`)}
      </div>
      ${state.classAlert?`<p>${'Notification' in window && Notification.permission==='granted' ?
        tr('Sayt açıq olanda bildiriş gələcək. Sayt bağlı olanda xatırlatma üçün cədvəli təqvimə əlavə et.','Notifications work while the site is open. Export to your calendar for reminders when closed.') :
        tr('Brauzer bildirişi aktiv deyil. Xatırlatma üçün cədvəli təqvimə əlavə et.','Browser notifications are off. Export to your calendar to receive reminders.')}</p>`:''}
      ${editing ? classForm() : ''}
      <div class="pl-days">${Array.from({length},(_,i)=>{
        const day = P.add(start,i);
        const list = events.filter(c=>c.date===day);
        return `<section class="pl-day ${day===P.today()?'is-today':''}"><h3><button class="pl-date" type="button" data-do="date" data-day="${day}">${esc(format(day))}</button></h3>
          <div>${list.map((c,j)=>{
            if (c.study) return `<article class="pl-session"><b>${c.done?'✓ ':''}${esc(c.start)} · ${tr('Hazırlıq','Study')}</b>
              <strong>${esc(c.name)}</strong><span>${describe(c.parts)}</span>
              <button type="button" class="exam-link" data-do="prepare" data-exam="${c.id}">${tr('Planı aç','Open plan')}</button></article>`;
            if (c.exam) return `<article class="pl-exam"><b>${tr('İmtahan','Exam')} · ${c.start||tr('Saat seçilməyib','Time unset')}</b>
              <strong>${esc(c.name)}</strong>${c.overlaps?`<span>${tr('Dərslə üst-üstə düşür','Overlaps a class')}</span>`:''}
              <button type="button" class="exam-link" data-do="prepare" data-exam="${c.id}">${tr('Hazırlıq planı','Study plan')}</button></article>`;
            const prev = list.slice(0,j).reverse().find(row=>!row.exam && !row.study)?.campus;
            const route = prev && c.campus && prev !== c.campus;
            return `${route?`<a href="#/compass/${guide.id}?from=${encodeURIComponent(prev)}&to=${encodeURIComponent(c.campus)}">${esc(campusName(prev))} → ${esc(campusName(c.campus))}</a>`:''}
              <article data-lesson="${esc(c.id)}" data-day="${day}">
              <b>${c.start} – ${c.end}</b> <strong>${esc(c.name)}</strong>
              <span>${esc([locationOf(c),weekName(c.weekType)].filter(Boolean).join(' · '))}</span>
              <div class="pl-actions">${button('edit',tr('Düzəlt','Edit'))}${button('delete',tr('Sil','Delete'))}
              ${c.repeat?button('series',tr('Bütün seriyanı düzəlt','Edit series'))+button('drop',tr('Seriyanı sil','Delete series')):''}</div>
              </article>`;
          }).join('') || '—'}</div></section>`;
      }).join('')}</div>`;
  }
  function saveLesson(form) {
    const data = Object.fromEntries(new FormData(form));
    const single = editing.single;
    const weekType=['upper','lower'].includes(data.repeat)?data.repeat:'';
    const repeat = weekType ? 14 : Number(data.repeat || 0);
    const lesson = {...data, name:data.name.trim(), repeat, weekType, until:repeat?data.until:data.date,
      id:single ? id() : editing.id, skip:single ? [] : editing.skip};
    if (!lesson.name || lesson.start >= lesson.end || lesson.until < lesson.date || lesson.until > P.add(lesson.date,366)) {
      alert(tr('Fənni, saatları və tarixləri yoxla. Müddət ən çox bir ildir.', 'Check subject, times and dates. Maximum span is one year.'));
      return;
    }
    const rest = P.remove(state.classes,editing.id,single);
    if (rest.length>=500) {
      alert(tr('500 dərs limitinə çatmısan. Əvvəlcə köhnə dərsləri sil.', 'The 500 class limit is reached. Remove old classes first.'));
      return;
    }
    if (P.cycleConflict(rest,lesson)) {
      alert(tr('Bu tarix digər dərslərin həftəsinə uyğun gəlmir. Tarixi 7 gün dəyiş və ya digər həftəni seç.',
        'This date conflicts with the existing week cycle. Shift it by seven days or select the other week.'));
      return;
    }
    const overlap = P.conflict(rest,lesson);
    if (overlap && !confirm(format(overlap.date)+tr(' tarixində dərslər üst-üstə düşür. Saxlanılsın?', ' has overlapping classes. Save anyway?'))) return;
    if (save({classes:[...rest,lesson]})) {
      cursor = lesson.date;
      editing = null;
      render();
    }
  }
  const labels = () => [tr('Oxu','Read'),tr('Sınaq','Quiz'),tr('Səhvlər','Review')];
  const describe = parts => parts.map((n,i)=>n ? labels()[i]+' '+n+' '+tr('dəq','min') : '').filter(Boolean).join(' · ');
  function personalPanel(p,blocks,remaining) {
    const pref = p.auto || {from:'18:00',to:'21:00',limit:45,days:[1,2,3,4,5,6,0],skip:[]};
    const days = tr(['B','B.e.','Ç.a.','Ç','C.a.','C','Ş'],['Sun','Mon','Tue','Wed','Thu','Fri','Sat']);
    const full = tr(['Bazar','Bazar ertəsi','Çərşənbə axşamı','Çərşənbə','Cümə axşamı','Cümə','Şənbə'],
      ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']);
    const sum = values=>values.reduce((a,b)=>a+b,0);
    const goal = sum(p.targets);
    const done = blocks.reduce((n,b)=>n+(b.done?sum(b.parts):0),0);
    const next = blocks.find(b=>!b.done);
    const caption = tr('Fərdi dərs planı','Personal study plan');
    return `<section class="pl-personal">
      <div class="pl-heading">${UNEC.ic('calendar-days')}<h3>${caption}</h3></div>
      ${p.auto ? `<div class="pl-progress">
        <b>${done} / ${goal} ${tr('dəq','min')}</b><span>${tr('Qalan vaxt','Remaining')} · ${goal-done} ${tr('dəq','min')}</span>
        <progress max="${goal||1}" value="${done}" aria-label="${caption}"></progress>
        ${next?`<strong>${tr('Növbəti məşğələ','Next session')} · ${esc(format(next.date))} · ${esc(p.slots[next.date].at || '09:00')}</strong>
        <span>${describe(next.parts)}</span>`:''}
        ${sum(remaining)?`<b>${tr('Boş vaxt tapılmadı','Unscheduled')} · ${sum(remaining)} ${tr('dəq','min')}</b>`:''}
      </div>`:''}
      <p>${tr('İmtahana qədər uyğun günləri və saatları seç. Plan dərsləri və digər imtahanları nəzərə alır. Bitirmədiyin işi növbəti gün yenidən bölür.',
        'Choose when you can study before the exam. The plan avoids classes and other exams, and reschedules unfinished work the next day.')}</p>
      <form id="personal-form">
        <fieldset><legend>${tr('Dərs oxuyacağım günlər','Study days')}</legend>
        <div class="pl-weekdays">${[1,2,3,4,5,6,0].map(n=>`<label title="${full[n]}"><input type="checkbox" name="days" value="${n}" aria-label="${full[n]}" ${pref.days.includes(n)?'checked':''}><span>${days[n]}</span></label>`).join('')}</div></fieldset>
        <div class="pl-fields">${field(tr('Başlanğıc','From'),input('from','time',pref.from,'required'))}
          ${field(tr('Son','Until'),input('to','time',pref.to,'required'))}
          ${field(tr('Bu fənn üçün gündəlik hədd · dəq','Daily limit for this subject · min'),input('limit','number',pref.limit,'required min="5" max="240"'))}
        </div>
        <small>${tr('Əl ilə əlavə etdiyin günlər və tamamlanmış məşğələlər saxlanılır. Saatı bilinməyən imtahanın günü boş qalır.',
          'Manual days and completed sessions stay in place. Days with untimed exams are kept free.')}</small>
        <div class="pl-actions"><button class="btn btn--primary">${p.auto?tr('Planı yenilə','Update plan'):tr('Planı qur','Build plan')}</button>
        ${p.auto?button('manual',tr('Əl rejiminə keç','Switch to manual')):''}
        ${p.auto?.skip.length?button('restore-days',tr('Buraxılan günləri bərpa et','Restore skipped days')):''}</div>
        <div role="alert"></div>
      </form>
    </section>`;
  }
  function preparation() {
    const list = exams();
    if (!list.length) return `<section class="pl-personal">
      <div class="pl-heading">${UNEC.ic('calendar-days')}<h3>${tr('Fərdi dərs planı','Personal study plan')}</h3></div>
      <p>${tr('Əvvəlcə imtahanın adını və tarixini əlavə et. Sonra uyğun günləri seç ki, oxu, sınaq və səhvlərin təkrarı üçün vaxt ayıraq.',
        'Add an exam name and date, then choose your study days to schedule reading, quizzes and review.')}</p>
      ${button('exam',tr('İmtahan əlavə et','Add exam'),true)}</section>`;
    const exam = list.find(e=>e.id===selected) || list.find(e=>e.date>P.today()) || list.at(-1);
    selected = exam.id;
    const p = draft ||= structuredClone(state.plans[selected] || {
      slots:{}, targets:[45,45,30], time:'09:00', duration:60, alarms:[], start:P.today(), subject:exam.name
    });
    const {blocks,remaining} = P.allocate(p,exam.date,p.start);
    const missed = blocks.some(b=>!b.done && b.date<P.today());
    const catalog = Object.keys(UNEC.getSubjectCatalog());
    const available = Object.entries(p.slots).sort(([a],[b])=>a.localeCompare(b));
    return `<div class="pl-fields">
      ${field(tr('İmtahan','Exam'),`<select name="exam">${options(list.map(e=>[e.id,e.date+' · '+e.name]),selected)}</select>`)}
      ${field(tr('İmtahan saatı','Exam time'),input('time','time',p.time))}
      ${field(tr('İmtahan müddəti · dəq','Exam duration · min'),input('duration','number',p.duration || 60,'min="1" max="720"'))}
      ${field(tr('Materialların fənni','Resource subject'),`<select name="subject">${options([...new Set([exam.name,...catalog])].map(n=>[n,n]),p.subject)}</select>`)}
      </div>
      <div class="pl-actions">${[24,1].map(h=>`<label><input type="checkbox" data-hours="${h}" ${p.alarms.includes(h)?'checked':''}> ${h} ${tr('saat əvvəl','hours before')}</label>`).join('')}</div>
      <p>${tr('Xatırlatmalar təqvim faylına əlavə olunur. Vaxt dəyişərsə, əvvəlki idxalı silib yeni faylı aç.', 'Reminders are included in the calendar file. After changes, remove the previous import and open the new file.')}</p>
      ${'Notification' in window ? `<label><input type="checkbox" name="notify" ${p.notify && Notification.permission==='granted'?'checked':''}> ${tr('Sayt açıq olanda da bildir','Also notify while the site is open')}</label>` : ''}
      <h3>${tr('Hazırlıq hədəfi · dəqiqə','Study goal · minutes')}</h3>
      <div class="pl-fields">${labels().map((label,i)=>field(label,input('target'+i,'number',p.targets[i],'min="0" max="10080"'))).join('')}</div>
      ${exam.date>P.today()?personalPanel(p,blocks,remaining):
        `<p>${tr('Fərdi plan üçün gələcək tarixli imtahan seç.', 'Choose a future exam to build a personal plan.')}</p>${button('exam',tr('İmtahan əlavə et','Add exam'))}`}
      <h3>${tr('Ayıra biləcəyin vaxt','Available study time')}</h3>
      ${exam.date > P.today()?`<form class="pl-actions" id="slot-form">
        ${field(tr('Gün','Day'),input('day','date',P.today(),'min="'+P.today()+'" max="'+P.add(exam.date,-1)+'" required'))}
        ${field(tr('Başlanğıc','Start'),input('at','time','09:00','required'))}
        ${field(tr('Dəqiqə','Minutes'),input('minutes','number',30,'min="1" max="1440" required'))}
        <button class="btn btn--secondary">${tr('Günü əlavə et','Add day')}</button>
        </form>`:''}
      ${available.map(([day,slot])=>{
        const block = blocks.find(b=>b.date===day);
        const invalid = day>=exam.date;
        return `<article data-day="${day}" class="${slot.auto?'pl-session':''}"><strong>${slot.auto?tr('Fərdi plan · ','Personal plan · '):''}${esc(format(day))} · ${esc(slot.at || '09:00')} · ${slot.minutes} ${tr('dəq','min')}</strong>
          <span>${invalid?tr('İmtahandan əvvəl tarix seç','Choose a date before the exam'):block?describe(block.parts):tr('Ayrılmayıb','Unassigned')}</span>
          <div class="pl-actions">${block?button('done',slot.done?tr('✓ Geri qaytar','✓ Undo'):tr('Bitirdim','Done')):''}
          ${slot.auto && !slot.done?button('skip-day',tr('Bu günü burax','Skip day')):button('unslot',tr('Sil','Remove'))}</div></article>`;
      }).join('')}
      ${missed ? button('redistribute',tr('Buraxılmış vaxtı yenidən böl','Redistribute missed time')):''}
      <p role="status">${remaining.some(Boolean) ? tr('Vaxt çatmır. Qalan işlər — ','Time needed — ')+describe(remaining):tr('Bütün hədəflər bölüşdürüldü.','All study goals allocated.')}</p>
      <div class="pl-actions">
      <a href="${catalog.includes(p.subject)?UNEC.subjectHref(p.subject):'#/materials/all'}">${tr('Materiallar','Materials')}</a>
      ${button('quiz',tr('Sınaq','Quiz'))}${button('review',tr('Səhv dəftəri','Mistakes'))}
      ${button('focus',tr('Fokusa başla · 25 dəq','Start focus · 25 min'))}</div>`;
  }
  function persistPlan() {
    if (!save({plans:{...state.plans,[selected]:draft}})) draft = null;
    else draft = structuredClone(state.plans[selected]);
    render();
  }
  function download() {
    const events = [];
    const prefix = state.scope+'-';
    const seq = state.sequence;
    for (const c of state.classes) {
      for (const lesson of P.occurrences([c],c.date,c.until)) {
        events.push({id:prefix+c.id+'-'+lesson.date, name:c.name, sequence:seq,
          start:P.instant(lesson.date,c.start), end:P.instant(lesson.date,c.end),
          alertMinutes:state.classAlert, location:[campusName(c.campus),c.room].filter(Boolean).join(' · ')});
      }
    }
    for (const e of exams()) {
      const p = state.plans[e.id];
      const start = P.instant(e.date,p?.time || '09:00');
      events.push({id:prefix+e.id, name:e.name, sequence:seq, start, end:start+(p?.duration || 60)*60000, alarms:p?.alarms});
      if (!p) continue;
      for (const b of P.allocate(p,e.date,p.start).blocks) {
        if (b.done) continue;
        const from = P.instant(b.date,p.slots[b.date].at || '09:00');
        events.push({id:prefix+e.id+'-'+b.date, name:e.name+' · '+describe(b.parts),
          sequence:seq,start:from,end:from+b.parts.reduce((a,n)=>a+n,0)*60000});
      }
    }
    if (!events.length) return alert(tr('Əvvəlcə dərs və ya imtahan əlavə et.','Add a class or exam first.'));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([P.calendar(events)],{type:'text/calendar;charset=utf-8'}));
    link.download = 'UNEC.ics';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function render() {
    jump.textContent = tr('Dərs cədvəli və hazırlıq planı ↓','Timetable and study plan ↓');
    const modes = [['week',tr('Həftə','Week')],['day',tr('Gün','Day')],['plan',tr('İmtahana hazırlıq','Exam prep')]];
    document.getElementById('study-subjects').innerHTML = options(subjects().map(s=>[s,s]));
    root.innerHTML = `<header><h2 id="planner-title">${tr('Dərs cədvəli','Study planner')}</h2>
      ${button('export',tr('Təqvimə əlavə et (.ics)','Export calendar (.ics)'))}</header>
      <p>${tr('Bakı vaxtı · Hesaba daxil olduqda cədvəl sinxronlaşdırılır. Hazırlıq seçimləri cihazda qalır.','Baku time · Classes sync when signed in. Study preferences stay on this device.')}</p>
      <div class="pl-actions">${modes.map(([k,text])=>button(k,text,k===view)).join('')}</div>
      <div id="planner-next"></div>
      ${view==='plan'?preparation():schedule()}`;
    refreshAgenda();
  }
  root.onsubmit = e => {
    e.preventDefault();
    if (e.target.id === 'lesson-form') return saveLesson(e.target);
    if (e.target.id === 'personal-form') {
      const form = new FormData(e.target);
      const days = form.getAll('days').map(Number);
      const {from,to,limit} = Object.fromEntries(form);
      const error = e.target.querySelector('[role=alert]');
      if (!days.length || from>=to) {
        error.textContent = tr('Ən azı bir gün seç və son saatı başlanğıcdan sonraya təyin et.', 'Choose at least one day and set the end after the start.');
        return;
      }
      if (!draft.targets.some(Boolean)) {
        error.textContent = tr('Əvvəlcə hazırlıq hədəfi təyin et.', 'Set a study goal first.');
        return;
      }
      draft.auto = {from,to,limit:Number(limit),days,skip:(draft.auto?.skip||[]).filter(d=>d>=P.today())};
      return persistPlan();
    }
    const {day,minutes,at} = Object.fromEntries(new FormData(e.target));
    if (draft.slots[day]?.done) return alert(tr('Əvvəlcə tamamlanmanı geri qaytar.', 'Undo completion first.'));
    const [hour,minute] = at.split(':').map(Number);
    if (hour*60+minute+Number(minutes)>1440) return alert(tr('Məşq həmin gün bitməlidir.', 'Finish the session on the same day.'));
    draft.slots[day] = {minutes:Number(minutes), at};
    persistPlan();
  };
  root.onchange = async e => {
    const el = e.target, {name,value} = el;
    if (name==='classAlert') {
      const owner=uid, minutes=Number(value);
      if (minutes && 'Notification' in window && Notification.permission==='default') {
        try { await Notification.requestPermission(); } catch { /* Calendar reminders still work. */ }
      }
      if (owner!==L.owner() || !el.isConnected) return;
      if (save({classAlert:minutes})) { render(); reminders(); }
      return;
    }
    if (name==='repeat') {
      const until = el.form.elements.until;
      until.disabled = value==='0';
      until.required = !until.disabled;
      return;
    }
    if (el.form) return;
    if (editing && (name==='major' || name==='term')) {
      save({[name]:value});
      document.getElementById('study-subjects').innerHTML = options(subjects().map(s=>[s,s]));
      return;
    }
    if (name==='major' || name==='term') save({[name]:value});
    else if (name==='cursor' && value) cursor = value;
    else if (name==='exam') { selected = Number(value); draft = null; }
    else if (view==='plan') {
      if (name==='notify') {
        const current = draft;
        const enabled = el.checked;
        if (enabled && Notification.permission!=='granted') {
          await Notification.requestPermission().catch(()=>{});
          if (current !== draft || uid !== L.owner()) return;
          if (Notification.permission!=='granted') alert(tr('Bildiriş icazəsi verilmədi.', 'Notifications are not permitted.'));
        }
        draft.notify = enabled && Notification.permission==='granted';
      }
      else if (el.dataset.hours) draft.alarms = [...root.querySelectorAll('[data-hours]:checked')].map(n=>Number(n.dataset.hours));
      else if (value && el.checkValidity()) {
        if (name.startsWith('target')) draft.targets[Number(name.slice(-1))] = Number(value);
        else if (name==='duration') draft.duration = Number(value);
        else if (name==='subject' || name==='time') draft[name] = value;
      }
      return persistPlan();
    }
    render();
  };
  root.onclick = e => {
    const action = e.target.closest('[data-do]')?.dataset.do;
    if (!action) return;
    const row = e.target.closest('[data-day]');
    const day = row?.dataset.day;
    const lesson = state.classes.find(c=>c.id===row?.dataset.lesson);
    switch (action) {
      case 'date': cursor=day; view='day'; editing=null; break;
      case 'prepare': selected=Number(e.target.closest('[data-exam]').dataset.exam); draft=editing=null; view='plan'; break;
      case 'week': case 'day': case 'plan': view = action; editing = null; break;
      case 'next': case 'prev': cursor = P.add(cursor,(view==='week'?7:1)*(action==='next'?1:-1)); break;
      case 'today': cursor = P.today(); break;
      case 'new': editing = {id:id(),date:cursor,name:'',campus:'',room:'',start:'09:00',end:'10:20',repeat:7,until:P.add(cursor,98),skip:[]}; break;
      case 'cancel': editing = null; break;
      case 'edit': case 'series':
        editing = action==='edit' && lesson.repeat ? {...lesson, date:day, single:day, repeat:0} : {...lesson};
        break;
      case 'delete': case 'drop':
        if (!confirm(tr('Silinsin?','Delete?'))) return;
        save({classes:P.remove(state.classes,lesson.id,action==='delete'?day:null)});
        editing = null;
        break;
      case 'exam': return showExamForm();
      case 'done': {
        const slot = draft.slots[day];
        const exam = exams().find(e=>e.id===selected);
        slot.done = slot.done ? null : P.allocate(draft,exam.date,draft.start).blocks.find(b=>b.date===day).parts;
        return persistPlan();
      }
      case 'manual':
        delete draft.auto;
        for (const slot of Object.values(draft.slots)) delete slot.auto;
        return persistPlan();
      case 'skip-day':
        draft.auto.skip.push(day);
        delete draft.slots[day];
        return persistPlan();
      case 'restore-days':
        draft.auto.skip = [];
        return persistPlan();
      case 'unslot': delete draft.slots[day]; return persistPlan();
      case 'redistribute':
        if (!confirm(tr('Qalan işi bu gündən başlayaraq yenidən bölək?', 'Redistribute remaining work from today?'))) return;
        draft.start = P.today();
        return persistPlan();
      case 'focus':
        focusSubject(draft.subject);
        document.getElementById('timer-pomo-title').scrollIntoView({block:'center'});
        return;
      case 'quiz': case 'review': {
        const subject = draft.subject;
        UNEC.go('/tests');
        if (!uid) return;
        if (action==='review') UNECMistakes.open(subject);
        else if (UNECTests.sources(subject).length) selectSubject(subject);
        else alert(tr('Bu fənn üçün Elektron-Test tapılmadı.', 'No multiple-choice test for this subject.'));
        return;
      }
      case 'export':
        if (!state.sequence && !save({})) return;
        return download();
    }
    render();
    if (editing) root.querySelector('[name=name]').focus();
  };
  document.getElementById('exam-list').addEventListener('click', e=>{
    const id = e.target.closest('[data-plan]')?.dataset.plan;
    if (!id) return;
    selected = Number(id);
    draft = editing = null;
    view = 'plan';
    render();
    root.scrollIntoView({block:'start'});
  });
  window.addEventListener('unec:examedit', e=>{
    const plans = {...state.plans};
    if (e.detail.deleted) delete plans[e.detail.id];
    else {
      selected = e.detail.id;
      if (plans[selected] && plans[selected].subject === e.detail.previousName) {
        plans[selected] = {...plans[selected],subject:e.detail.name};
      }
    }
    save({plans});
    draft = null;
    render();
  });
  window.addEventListener('unec:studychange', e=>{
    if (e.detail.source==='account' || e.detail.keys.includes('lessons')) reset();
    else if (e.detail.keys.includes('exam_countdowns')) { draft = null; recompute(); render(); }
  });
  window.addEventListener('storage',e=>{ if (e.key===L.key('planner',uid)) reset(); });
  window.addEventListener('unec:langchange',render);
  window.addEventListener('unec:ownerchange',()=>{
    home.hidden=true;
    home.replaceChildren();
    root.replaceChildren();
  });
  function tick() {
    if (uid!==L.owner() || document.hidden) return;
    const now=Date.now();
    if (planningDay!==P.today() && !editing && !root.querySelector('form:focus-within')) {
      recompute();
      if (view==='plan') render();
    }
    if (lastDay!==P.today() && !editing && view!=='plan') {
      if (cursor===lastDay) cursor=P.today();
      render();
    } else if (lastMinute!==Math.floor(now/60000)) refreshAgenda();
  }
  window.addEventListener('unec:routechange',({detail:r})=>{
    if (r.tab==='timer' && r.query?.section==='planner') {
      if (!editing) { view=r.query.view==='plan'?'plan':'week'; cursor=P.today(); render(); }
    } else if (r.tab==='home') refreshAgenda();
  });
  function dueAlerts(data) {
    const classes=data.classAlert && uid && UNECStudy.owns(uid) ? L.read('lessons',uid) : data.classes;
    const now=Date.now();
    return [...P.classAlerts(classes,data.classAlert,now),...P.due(exams(),data.plans,now)];
  }
  function reminders() {
    if (!state.classAlert && !Object.values(state.plans).some(plan=>plan.notify)) return;
    if (!('Notification' in window) || Notification.permission !== 'granted' || uid !== L.owner()) return;
    const run = async () => {
      const owner = uid;
      const data = L.read('planner', owner)[0];
      if (!data || owner !== L.owner()) return;
      const sent = L.read('alerts',owner);
      for (const {key} of dueAlerts(data)) {
        if (sent.some(row=>row.key===key)) continue;
        try {
          const registration = await navigator.serviceWorker?.getRegistration();
          const live = L.read('planner',owner)[0];
          if (owner !== L.owner() || !live) return;
          const alert=dueAlerts(live).find(x=>x.key===key);
          if (!alert) continue;
          const {lesson,exam,hours}=alert;
          const options = lesson ? {
            tag:key, body:[lesson.name,lesson.start,locationOf(lesson)].filter(Boolean).join(' · '),
            data:{url:'/#/timer?section=planner'}
          } : {tag:'exam-'+key,body:exam.name+' · '+hours+tr(' saat qalıb',' h left'),data:{url:'/#/timer?section=exams'}};
          if (registration?.active) await registration.showNotification('UNEC Students Hub',options);
          else new Notification('UNEC Students Hub',options);
          sent.push({key});
          L.write('alerts',owner,sent.slice(-200));
        } catch { /* Calendar export remains available on restricted browsers. */ }
      }
    };
    if (navigator.locks) navigator.locks.request('unec-exam-alerts',run);
    else void run();
  }
  setInterval(()=>{ tick(); reminders(); },30000);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) { tick(); reminders(); } });
  reset();
  reminders();
})(StudyPlanner, UNECLearning);
