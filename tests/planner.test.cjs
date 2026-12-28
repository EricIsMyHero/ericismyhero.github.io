const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../scripts/planner-core.js');
const lesson = {id:'a', date:'2026-12-21', until:'2027-01-11', repeat:7, skip:[], start:'09:00', end:'10:20'};
const dates = rows => P.occurrences(rows,'2026-12-01','2027-02-01').map(x=>x.date);

test('weekly and fortnightly classes cross years, with single-class exceptions',()=>{
  assert.equal(P.monday('2027-01-03'),'2026-12-28');
  assert.deepEqual(dates([lesson]),['2026-12-21','2026-12-28','2027-01-04','2027-01-11']);
  assert.deepEqual(dates([{...lesson,repeat:14}]),['2026-12-21','2027-01-04']);
  const rest = P.remove([lesson],'a','2026-12-28');
  assert.deepEqual(dates([...rest,{...lesson,id:'b',date:'2026-12-29',repeat:0}]),
    ['2026-12-21','2026-12-29','2027-01-04','2027-01-11']);
  assert.deepEqual(P.remove(rest,'a'),[]);
  assert.equal(lesson.skip.length,0);
});

test('conflicts consider later occurrences, skipped dates and touching edges',()=>{
  const one = {...lesson,id:'b',date:'2027-01-04',repeat:0,start:'10:19',end:'11:00'};
  assert.equal(P.conflict([lesson],one).date,one.date);
  assert.equal(P.conflict([lesson],{...one,start:'10:20'}),undefined);
  assert.equal(P.conflict(P.remove([lesson],'a',one.date),one),undefined);
});

test('four half-hours cover 45/45/30 and an earlier exam cuts off invalid study days',()=>{
  const plan = {targets:[45,45,30],slots:Object.fromEntries([1,2,3,4].map(i=>['2027-01-0'+i,{minutes:30}]))};
  const all = P.allocate(plan,'2027-01-05','2027-01-01');
  assert.deepEqual(all.blocks.map(b=>b.parts),[[30,0,0],[15,15,0],[0,30,0],[0,0,30]]);
  assert.deepEqual(all.remaining,[0,0,0]);
  assert.deepEqual(P.allocate(plan,'2027-01-03','2027-01-01').remaining,[0,30,30]);
  plan.slots['2027-01-01'].done = [30,0,0];
  const moved = P.allocate(plan,'2027-01-05','2027-01-03');
  assert.equal(moved.blocks[0].done,true);
  assert.deepEqual(moved.blocks[1].parts,[15,15,0]);
  assert.deepEqual(moved.remaining,[0,0,30]);
});

test('Baku calendar uses stable UIDs and UTC times, escapes text and folds UTF-8',()=>{
  const start = P.instant('2027-01-01','00:30');
  const event = {id:'stable',name:'İmtahan,\nX;'+ 'Ə'.repeat(80),sequence:1,start,end:start+3600000,alarms:[24,1]};
  const output = P.calendar([event]);
  assert.match(output,/DTSTART:20261231T203000Z/);
  assert.match(output,/TRIGGER:-PT24H/);
  assert.match(output,/TRIGGER:-PT1H/);
  assert(output.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert(output.includes('İmtahan\\,\\nX\\;'));
  const next = P.calendar([{...event,sequence:2,start:start+86400000,end:event.end+86400000,alarms:[]}]);
  assert.equal(output.match(/UID:.+/)[0],next.match(/UID:.+/)[0]);
  assert(!next.includes('VALARM'));
  assert(!next.includes('20261231T203000Z'));
});

test('reminders are invalidated by changes, deletion, disabled settings and expiry',()=>{
  const exam={id:1,date:'2027-01-05'};
  const plans={1:{notify:true,time:'09:00',alarms:[24,1]}};
  const now=P.instant('2027-01-04','09:00');
  assert.equal(P.due([exam],plans,now)[0].hours,24);
  assert.equal(P.due([exam],plans,now+23*3600000)[0].hours,1);
  assert.deepEqual(P.due([exam],plans,now+120000),[]);
  assert.deepEqual(P.due([{...exam,date:'2027-01-06'}],plans,now),[]);
  assert.deepEqual(P.due([],plans,now),[]);
  plans[1].notify=false;
  assert.deepEqual(P.due([exam],plans,now),[]);
});

test('upper and lower weeks follow the first actual class across New Year and skipped days',()=>{
  const a={...lesson,repeat:14,weekType:'upper',skip:['2027-01-04']};
  assert.equal(P.phase(a,'2026-12-27'),'upper');
  assert.equal(P.phase(a,'2026-12-28'),'lower');
  assert.equal(P.phase(a,'2027-01-04'),'upper');
  assert.equal(P.cycleConflict([a],{...a,date:'2026-12-29'}),true);
  assert.equal(P.cycleConflict([a],{...a,date:'2026-12-29',weekType:'lower'}),false);
  assert.equal(P.cycleConflict([a],{...a,date:'2027-02-02',until:'2027-04-02'}),false);
  assert.equal(P.phase(lesson,lesson.date),'');
  assert.equal(P.upcoming([a],P.instant(a.date,a.start)),null);
});
test('next class and alerts honor Baku midnight, opt-out and skipped occurrences',()=>{
  const midnight={...lesson,start:'00:05',end:'01:15',skip:['2026-12-28']};
  const now=P.instant('2026-12-20','23:55');
  assert.equal(P.upcoming([lesson,midnight],now).start,'00:05');
  assert.equal(P.upcoming([midnight],now+600000).date,'2027-01-04');
  assert.equal(P.classAlerts([midnight],10,now)[0].lesson.date,lesson.date);
  for(const ms of [-1,120000,7*86400000]) assert.deepEqual(P.classAlerts([midnight],10,now+ms),[]);
  assert.deepEqual(P.classAlerts([midnight],0,now),[]);
  const output=P.calendar([{id:'c',name:'UNEC',start:now,end:now+60000,alertMinutes:15}]);
  assert.match(output,/TRIGGER:-PT15M/);
});
test('agenda merges exam times and flags overlaps without guessing missing times',()=>{
  const exams=[1,2,3].map(id=>({id,date:lesson.date,name:'Exam '+id}));
  const rows=P.agenda([lesson],exams,{1:{time:'09:30',duration:30},2:{time:'10:20'}},lesson.date,lesson.date);
  assert.deepEqual(rows.map(r=>r.id),[3,'a',1,2]);
  assert.deepEqual(rows.filter(r=>r.overlaps).map(r=>r.id),[1]);
  assert.equal(rows[0].start,'');
});

const personal = (goal=120) => ({
  targets:[goal,0,0],slots:{},start:'2026-12-21',
  auto:{days:[1,2,3,4,5],from:'09:00',to:'11:00',limit:45,skip:[]}
});
const clock = P.instant('2026-12-21','08:00');
const exam = {id:1,date:'2026-12-26'};
test('personal plans avoid classes, respect partial windows and balance the remaining minutes',()=>{
  const plan=personal();
  const result=P.personalize([lesson],[exam],{1:plan},clock)[1];
  assert.deepEqual(Object.keys(result.slots),['2026-12-21','2026-12-22','2026-12-23']);
  assert.deepEqual(result.slots['2026-12-21'],{at:'10:20',minutes:40,auto:true});
  assert.equal(result.slots['2026-12-22'].minutes,40);
  assert.deepEqual(P.allocate(result,exam.date,result.start).remaining,[0,0,0]);
  assert.deepEqual(plan.slots,{});
});
test('earlier exams take priority, untimed exams reserve the day, manual entries and completed work survive',()=>{
  const urgent={id:2,date:'2026-12-24'};
  const later=personal(270);
  later.slots['2026-12-22']={at:'09:15',minutes:45};
  const plans=P.personalize([], [exam,urgent],{1:later,2:personal(90)},clock);
  assert.equal(plans[2].slots['2026-12-21'].at,'09:00');
  assert.equal(plans[1].slots['2026-12-21'].at,'09:45');
  assert.equal(plans[2].slots['2026-12-22'].at,'10:00');
  assert.deepEqual(plans[1].slots['2026-12-22'],later.slots['2026-12-22']);
  assert.equal(plans[1].slots['2026-12-24'],undefined);
  assert.equal(P.allocate(plans[1],exam.date,plans[1].start).remaining[0],90);
});
test('missed work moves forward on the next Baku day without moving completed work or using skipped days',()=>{
  const first=P.personalize([], [exam],{1:personal()},clock);
  first[1].slots['2026-12-21'].done=[40,0,0];
  first[1].auto.skip=['2026-12-24'];
  const next=P.personalize([],[exam],first,P.instant('2026-12-23','09:12'))[1];
  assert.deepEqual(Object.keys(next.slots),['2026-12-21','2026-12-23','2026-12-25']);
  assert.equal(next.slots['2026-12-23'].at,'09:00'); // Already started, still available to mark done.
  assert.deepEqual(next.slots['2026-12-21'].done,[40,0,0]);
  assert.deepEqual(P.allocate(next,exam.date,next.start).remaining,[0,0,0]);
});
test('a planned exam blocks only its own duration and date changes leave no sessions after the deadline',()=>{
  const other={id:2,date:'2026-12-21'};
  const result=P.personalize([], [other,{...exam,date:'2026-12-22'}],{1:personal(),2:{slots:{},time:'09:00',duration:90}},clock);
  assert.deepEqual(result[1].slots,{'2026-12-21':{at:'10:30',minutes:30,auto:true}});
  assert.deepEqual(P.allocate(result[1],'2026-12-22',result[1].start).remaining,[90,0,0]);
});
test('new sessions round up to the next five-minute mark and are stable across reloads',()=>{
  const now=P.instant('2026-12-21','09:12');
  const fresh=P.personalize([], [exam],{1:personal()},now);
  assert.equal(fresh[1].slots['2026-12-21'].at,'09:15');
  assert.deepEqual(P.personalize([], [exam],fresh,now),fresh);
});
