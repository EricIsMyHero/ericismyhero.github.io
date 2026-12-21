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
