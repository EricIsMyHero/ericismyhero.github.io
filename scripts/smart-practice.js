// Numeric progress only. The private PDF history lives in memory for this session.
(function (root) {
  'use strict';
  const today = () => Math.floor((Date.now() + 4 * 3600000) / 86400000);
  const steps = [1, 3, 7, 14];

  function score(items, kernel) {
    const {api, buf} = kernel || {};
    if (api?.practice && buf?.length >= 2) {
      try {
        const size = Math.floor(buf.length / 2);
        for (let start = 0; start < items.length; start += size) {
          const batch = items.slice(start, start + size);
          batch.forEach((r,i) => { buf[i*2] = r.stage; buf[i*2+1] = r.age; });
          if (!api.practice(batch.length)) throw Error('practice');
          batch.forEach((r,i) => { r.points = buf[i*2]; r.priority = buf[i*2+1]; });
        }
        return;
      } catch { /* Recompute the entire pool on older devices. */ }
    }
    for (const r of items) {
      const i = r.stage - 1, late = r.age - steps[i];
      r.points = r.stage <= 0 ? 0 : [70,85,95,100][i] * Math.max(0, 1 - Math.max(0,late)/(2*steps[i]));
      r.priority = r.stage < 0 ? 0 : !r.stage ? 300 + Math.min(99,r.age)
        : late >= 0 ? 200 + Math.min(99,late/steps[i]) : 100 + late;
    }
  }

  // Use repeated terms in distinct missed questions as clues, not topic labels
  // supplied by the university. Never persist these terms.
  const stop = new Set('hansı hansıdır hansıların aşağıdakılardan aşağıdakı düzgün doğru səhv variant cavab uyğun deyil qeyd edilir aiddir müəyyən verilir seçin tapın nədir üçün olan necə hansısa hansılarını nəticəsində göstərilən haqqında əsasən sual ifadə which what following correct answer question from this that these with about'.split(' '));
  function terms(q) {
    return new Set((q.question.toLocaleLowerCase('az').match(/\p{L}{4,}/gu) || []).filter(w=>!stop.has(w)));
  }
  function analyze(pool, history, key, day, kernel) {
    const rows = new Map((history?.rows || []).map(r=>[r[0], r]));
    const items = pool.map(q => {
      const row = rows.get(key(q));
      return {q, stage:row ? row[1] : -1, age:row ? Math.max(0,day-row[2]) : 0};
    });
    score(items, kernel);
    const words = new Map();
    let missed=0, due=0, seen=0, points=0;
    for (const r of items) {
      points += r.points;
      if (r.stage >= 0) seen++;
      if (r.priority >= 200 && r.stage > 0) due++;
      if (r.stage === 0) {
        missed++;
        for (const word of terms(r.q)) words.set(word,(words.get(word)||0)+1);
      }
    }
    const weak = [...words].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([w])=>w);
    const level = history?.last >= 80 ? 2 : history?.last < 50 ? 0 : 1;
    return {items, missed, due, seen, weak, level, readiness:Math.round(points/(items.length||1))};
  }

  function choose(report, count, random=Math.random) {
    const {items, level, weak} = report;
    const review=[], fresh=[], later=[];
    for (const r of items) {
      const target = r.stage < 0 ? fresh : r.priority >= 200 ? review : later;
      const related = target === fresh && weak.length && [...terms(r.q)].some(w=>weak.includes(w));
      target.push({q:r.q, rank:r.priority + (related ? 1 : 0) + random()});
    }
    for (const group of [review,fresh,later]) group.sort((a,b)=>b.rank-a.rank);
    const take = Math.min(fresh.length, Math.floor(count * [0.2,0.4,0.6][level]));
    const head = review.splice(0, count-take);
    return [...head, ...fresh, ...review, ...later].slice(0,count).map(r=>r.q);
  }

  function update(history, state, key, day) {
    if (history?.attempt === state.resultId) return history;
    const rows = new Map((history?.rows || []).map(r=>[r[0], r]));
    state.currentQuiz.forEach((q,i)=>{
      const id=key(q), old=rows.get(id);
      // Repeating the same test today cannot advance multiple intervals.
      const advance = !old || !old[1] || day-old[2] >= steps[old[1]-1];
      if (q.answer !== state.userAnswers[i]) rows.set(id,[id,0,day]);
      else if (advance) rows.set(id,[id,Math.min(4,(old?.[1]||0)+1),day]);
    });
    return {attempt:state.resultId, last:state.result.pct, previous:history?.last, rows:[...rows.values()]};
  }
  if (typeof module !== 'undefined') { module.exports = {analyze,choose,update}; return; }

  const L=root.UNECLearning, $=id=>document.getElementById(id);
  const tr=(az,en)=>lang==='en'?en:az;
  const key=q=>root.UNECMistakes.questionCode(q);
  const privateRows=new Map();
  function subjectList() {
    const uid=L.owner(), box=$('smart-subjects');
    box.hidden=true;
    box.replaceChildren();
    if (!uid) return;
    const sources = new Map();
    for (const source of Object.values(root.TEST_CATALOG || {}).flat()) {
      if (!source.private && source.url.startsWith('https://')) sources.set(L.version(source),source);
    }
    const shown=new Set(), entries=[];
    for (const row of L.read('adaptive',uid)) {
      const source=sources.get(row.id);
      if (!source || shown.has(source.subject) || !Number.isFinite(row.last)) continue;
      shown.add(source.subject);
      const button=document.createElement('button');
      button.type='button';
      button.className='smart-subject';
      const before=Number.isFinite(row.previous) ? row.previous+'% → ' : '';
      button.innerHTML='<span>'+UNEC.esc(source.subject)+'</span><b>'+before+row.last+'%</b>';
      button.onclick=()=>{
        if (uid!==L.owner()) return;
        selectSubject(source.subject,null,false,source.url);
        $('testSubjectSelect').focus();
      };
      entries.push(button);
    }
    if (!entries.length) return;
    box.hidden=false;
    box.innerHTML='<summary>'+tr('Fənlər üzrə irəliləyiş','Subject progress')+'</summary><small class="wp-muted">'+
      tr('Hər fənnin son seçilmiş kataloq PDF-i üzrə nəticələr. Təkrar üçün fənni seç.',
         'Scores for the most recent catalog PDF per subject. Choose a subject to practise.')+'</small>';
    box.append(...entries);
  }
  function context(state) {
    const uid=L.owner();
    const source=uid && UNECTests.sources(state.selectedSubject).find(s=>s.url===state.selectedFile);
    if (!source) return null;
    const id=L.version(source), personal=!!source.private || !source.url.startsWith('https://');
    const all=personal ? [] : L.read('adaptive',uid);
    let history=personal ? privateRows.get(id) : all.find(r=>r.id===id);
    if (history && (!Array.isArray(history.rows) || history.rows.some(r=>!Array.isArray(r) ||
        !Number.isInteger(r[1]) || r[1]<0 || r[1]>4 || !Number.isInteger(r[2])))) history=null;
    if (!personal && !history) {
      const missed=L.read('mistakes',uid).filter(r=>r.version===id && !r.mastered);
      history={rows:missed.map(r=>[r.code,0,today()])};
    }
    return {uid,id,personal,all,history};
  }
  const report=(pool,c)=>analyze(pool,c.history,key,today(),root.UNECStudyKernel);
  function summary(r,c) {
    const title=tr('Hazırlıq','Readiness');
    const value=r.seen ? r.readiness+'%' : '—';
    const trend=Number.isFinite(c.history?.last) ? '<p>'+tr('Son nəticə','Last score')+' · '+
      (Number.isFinite(c.history.previous)?Number(c.history.previous)+'% → ':'')+Number(c.history.last)+'%</p>' : '';
    return '<div class="smart-head"><b>'+title+'</b><strong>'+value+'</strong></div>'+
      '<progress aria-label="'+title+'" value="'+r.readiness+'" max="100"></progress>'+
      '<p>'+tr('İşlənib','Attempted')+' '+r.seen+'/'+r.items.length+' · '+tr('Səhv və boş','Missed')+' '+r.missed+' · '+tr('Təkrar vaxtıdır','Due')+' '+r.due+'</p>'+
      (r.weak.length?'<p>'+tr('Səhvlərdə təkrarlanan sözlər','Frequent terms in missed questions')+' · '+UNEC.esc(r.weak.join(', '))+'</p>':'')+trend+
      '<details><summary>'+tr('Necə hesablanır?','How is this calculated?')+'</summary><p>'+
      tr('Bu PDF-də bütün suallar nəzərə alınır. İlk düzgün cavab 70%, vaxtında düzgün təkrarlar 85%, 95% və 100% verir. Səhv, boş və işlənməmiş suallar 0% sayılır. Təkrar 1, 3, 7 və 14 gün sonra planlanır. Gecikdikcə bal azalır. Bu, imtahan balı proqnozu deyil.',
      'All questions in this PDF count. First success earns 70%, then correct scheduled reviews earn 85%, 95% and 100%. Missed and unseen questions count as zero. Reviews follow after 1, 3, 7 and 14 days. Overdue scores decay. This is not a predicted exam grade.')+' '+
      (c.personal?tr('Şəxsi PDF üçün yalnız bu sessiyada saxlanılır.','Private PDF progress lasts for this session only.'):tr('Bu cihazda saxlanılır.','Saved on this device.'))+'</p></details>';
  }
  function render(state,pool,range) {
    const box=$('smart-config'), toggle=$('smart-toggle');
    const c=!state.subjectLoading && pool.length && context(state);
    box.hidden=!c || range;
    if (box.hidden) return;
    $('smart-label').textContent=tr('Ağıllı sınaq','Smart practice');
    toggle.disabled=!!state.starting;
    const r=report(pool,c);
    $('smart-info').innerHTML=summary(r,c);
    $('smart-hint').textContent=!r.seen ? tr('İlk sınaqdan sonra seçim cavablarına uyğunlaşacaq.','Selection adapts after your first attempt.') :
      tr('Səhvlər və vaxtı çatmış təkrarlar önə çəkilir. Yeni sual hədəfi','Missed and due questions come first. New question target')+' · '+[20,40,60][r.level]+'%';
  }
  function record(state,pool) {
    const c=context(state);
    if (!c || c.uid!==state.ownerUid) return;
    const next={...update(c.history,state,key,today()),id:c.id};
    if (c.personal) privateRows.set(c.id,next);
    else if (!L.write('adaptive',c.uid,[next,...c.all.filter(r=>r.id!==c.id)].slice(0,30))) {
      $('smart-result').textContent=tr('Hazırlıq məlumatı saxlanılmadı.','Could not save readiness data.');
      return;
    }
    c.history=next;
    if (!c.personal) subjectList();
    $('smart-result').innerHTML=summary(report(pool,c),c);
  }
  root.SmartPractice={render,record,select(state,pool,count){
    if (!$('smart-toggle').checked) return null;
    const c=context(state);
    return c ? choose(report(pool,c),count) : null;
  }};
  root.addEventListener('unec:langchange',()=>{
    subjectList();
    if (testState.result && testState.ownerUid===L.owner()) {
      const c=context(testState), pool=QUESTION_BANK[testState.selectedSubject];
      if (c && pool) $('smart-result').innerHTML=summary(report(pool,c),c);
    }
  });
  root.addEventListener('unec:authchange',subjectList);
  root.addEventListener('unec:ownerchange',()=>{
    $('smart-subjects').open=false;
    $('smart-subjects').hidden=true;
    $('smart-subjects').replaceChildren();
    privateRows.clear();
    $('smart-toggle').checked=false;
    $('smart-config').hidden=true;
    for(const id of ['smart-info','smart-hint','smart-result']) $(id).replaceChildren();
  });
})(typeof window==='undefined'?globalThis:window);
