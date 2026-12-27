(function () {
  'use strict';
  // Azerbaijan has used a fixed UTC+4 throughout the Hub's history.
  const start = year => Date.UTC(year,0,1,-4);
  function summarize(rows,year) {
    const months = Array(12).fill(0), days = new Set(), subjects = new Map();
    let count = 0, sum = 0, best = 0, written = 0;
    for (const row of rows) {
      const ms = row.timestamp?.toMillis?.();
      if (!Number.isFinite(ms) || ms < start(year) || ms >= start(year+1) || row.incomplete) continue;
      const pct = row.percent ?? (Number.isFinite(row.score) && Number.isFinite(row.total) && row.total > 0
        ? Math.round(100 * row.score / row.total) : null);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) continue;
      const date = new Date(ms + 4*3600000);
      months[date.getUTCMonth()]++;
      days.add(date.toISOString().slice(0,10));
      count++;
      sum += pct;
      best = Math.max(best,pct);
      if (row.format === 'written') written++;
      const subject = typeof row.subject === 'string' && row.subject.trim();
      if (subject) subjects.set(subject,(subjects.get(subject)||0)+1);
    }
    const top = [...subjects].sort((a,b)=>b[1]-a[1])[0];
    return {count,months,days:days.size,best,average:count ? Math.round(sum/count) : null,written,top};
  }
  if (typeof module !== 'undefined') { module.exports = {start,summarize}; return; }

  const dialog = document.getElementById('wrapped');
  const tr = (az,en) => lang === 'en' ? en : az;
  const labels = () => tr('Yan Fev Mar Apr May İyn İyl Avq Sen Okt Noy Dek',
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' ');
  const metrics = s => [
    [s.count,tr('Sınaq','Quizzes')], [s.days,tr('Sınaq günü','Quiz days')],
    [s.best+'%',tr('Ən yüksək nəticə','Best score')], [s.written,tr('Yazılı sınaq','Written exams')]
  ];
  let session;
  function close() {
    session = null;
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
  }
  const valid = state => !!state && state === session && dialog.open && DashboardLock.allowed() &&
    state.uid === getCurrentUser()?.uid;
  const button = (action,label) => `<button type="button" class="btn btn--primary" data-wrap="${action}">${label}</button>`;
  function report(s) {
    const max = Math.max(...s.months);
    return `<div class="wr-score"><strong>${s.average}%</strong>${tr('Orta nəticə','Average score')}</div>
      <dl>${metrics(s).map(([value,label])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <h3>${tr('Aylar üzrə sınaqlar','Quizzes by month')}</h3>
      <ol>${labels().map((name,i)=>`<li><b>${s.months[i]||''}</b><i style="height:${s.months[i]*66/max}px"></i>${name}</li>`).join('')}</ol>
      ${s.top ? `<p>${tr('Ən çox işlədiyin fənn','Most practised subject')}<br><strong>${UNEC.esc(s.top[0])} · ${s.top[1]}</strong></p>` : ''}
      <small>${tr('Yalnız qiymətləndirilmiş sınaqlar hesablanır. Şəkildə adın və fənn adları görünmür.',
        'Only graded quizzes count. Your name and subject names are omitted from the image.')}</small>
      ${button('save',UNEC.ic('download')+tr('Şəkli yüklə','Download image'))}`;
  }
  async function load(state) {
    const body = dialog.querySelector('[role="status"]');
    body.textContent = tr('Nəticələr hesablanır…','Calculating results…');
    try {
      const query = getDb().collection('users').doc(state.uid).collection('quiz_results')
        .where('timestamp','>=',new Date(start(state.year)))
        .where('timestamp','<',new Date(start(state.year+1))).orderBy('timestamp','desc');
      // Read in small pages, only on request. Never present a partial year as complete.
      for (let page=0; page<5; page++) {
        const snap = await (state.cursor ? query.startAfter(state.cursor) : query).limit(20).get({source:'server'});
        if (!valid(state)) return;
        for (const doc of snap.docs) {
          const {timestamp,percent,score,total,format,incomplete,subject} = doc.data();
          state.rows.push({timestamp,percent,score,total,format,incomplete,subject});
        }
        state.cursor = snap.docs.at(-1);
        if (snap.docs.length < 20) {
          state.result = summarize(state.rows,state.year);
          state.rows = [];
          state.cursor = null;
          body.innerHTML = state.result.count ? report(state.result) :
            `<p>${tr('Bu il üçün qiymətləndirilmiş sınaq yoxdur.','No graded quizzes for this year.')}</p>
            <a class="btn btn--primary" href="#/tests">${tr('Sınaqlara keç','Go to quizzes')}</a>`;
          return;
        }
      }
      body.innerHTML = `<p>${state.rows.length} ${tr('qeyd oxundu. İllik xülasəni tamamlamaq üçün davam et.','records loaded. Continue to complete your recap.')}</p>`+
        button('more',tr('Davam et','Continue'));
    } catch {
      if (valid(state)) body.innerHTML = '<p>'+tr('Nəticələri yükləmək olmadı.','Could not load results.')+'</p>'+
        button('more',tr('Yenidən yoxla','Retry'));
    }
  }
  function select(year) {
    session = {uid:getCurrentUser().uid,year,rows:[]};
    load(session);
  }
  document.getElementById('wrapped-open').onclick = () => {
    if (!DashboardLock.allowed()) return;
    const year = Number(StudyPlanner.today().slice(0,4));
    dialog.innerHTML = `<header><h2 id="wrapped-title">UNEC Wrapped</h2>
      <select aria-label="${tr('İl','Year')}">${[year,year-1,year-2].map(y=>'<option>'+y+'</option>').join('')}</select>
      <button type="button" class="icon-btn" data-wrap="close" aria-label="${tr('Bağla','Close')}">${UNEC.ic('x')}</button>
      </header><div role="status"></div>`;
    dialog.showModal();
    select(year);
  };
  dialog.onchange = event => { if (valid(session)) select(Number(event.target.value)); };
  dialog.oncancel = close;
  dialog.onclose = () => { if (!dialog.open) close(); };
  dialog.onclick = event => {
    const action = event.target.closest('[data-wrap]')?.dataset.wrap;
    if (!valid(session) || action === 'close') return close();
    if (action === 'more') load(session);
    if (action === 'save') save(session);
  };
  function save(state) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d'), s = state.result;
    const gradient = ctx.createLinearGradient(0,0,1080,1350);
    gradient.addColorStop(0,'#073e73');
    gradient.addColorStop(1,'#030e25');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,1080,1350);
    function text(value,x,y,size,color='#fff') {
      ctx.fillStyle = color;
      ctx.font = 'bold '+size+'px sans-serif';
      ctx.fillText(value,x,y);
    }
    const cyan = '#65e6ff';
    text('UNEC Wrapped',68,110,65);
    text(state.year,825,110,65,cyan);
    text(s.average+'%',60,366,196,cyan);
    text(tr('Orta nəticə','Average score'),72,438,44);
    metrics(s).forEach(([value,label],i)=>{
      const x = 70+i%2*490, y = 590+Math.floor(i/2)*165;
      text(value,x,y,76);
      text(label,x,y+52,34,cyan);
    });
    ctx.textAlign = 'center';
    labels().forEach((label,i)=>{
      const x = 100+i*80, h = 210*s.months[i]/Math.max(...s.months);
      ctx.fillStyle = cyan;
      ctx.fillRect(x-22,1150-h,44,h);
      if (h) text(s.months[i],x,1128-h,28);
      text(label,x,1196,26);
    });
    text('UNEC Students Hub  ·  unecstudentshub.com',540,1300,32,cyan);
    const link = document.createElement('a');
    link.download = 'UNEC-Wrapped-'+state.year+'.png';
    link.href = canvas.toDataURL();
    link.click();
  }
  window.UNECWrapped = {close};
  window.addEventListener('unec:langchange',close);
})();
