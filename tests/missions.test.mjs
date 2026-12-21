import test from 'node:test';
import assert from 'node:assert/strict';
import {missionAction,period,score} from '../ai-vercel/lib/missions.js';

const now=Date.parse('2026-12-21T09:00:00Z');
const day='2026-12-21';
const quiz={timestamp:new Date(now).toISOString(),score:9,total:10,mistakes:1};
const activity={focus:1,subjects:['a','a','b','c']};
test('Baku midnight and Monday boundaries',()=>{
  assert.deepEqual(period(Date.parse('2026-12-20T19:59Z')),{day:'2026-12-20',week:'2026-12-14'});
  assert.deepEqual(period(Date.parse('2026-12-20T20:00Z')),{day,week:day});
});
test('completed tasks and all-day bonus credit 200 XP, with permanent badge',()=>{
  const result=score({missionActivity:{[day]:activity}},[quiz],now);
  assert.equal(result.gain,200);
  assert.equal(result.daily.stars,3);
  assert.equal(result.daily.earned,200);
  assert.equal(result.weekly.earned,0);
  assert.ok(result.patch.badges.includes('mission_day'));
  assert.equal(score(result.patch,[quiz],now).gain,0);
});
test('skipped answers, written marks, incomplete exams and duplicate subjects are not question counts',()=>{
  const data=score({missionActivity:{[day]:{subjects:['a','a']}}},[
    {...quiz,score:4,mistakes:2},{...quiz,format:'written',score:40,total:50,answered:2},
    {...quiz,score:null},{...quiz,score:89.9,total:100,format:'written'}],now);
  assert.deepEqual(data.daily.values,[8,0,1,0]);
  assert.equal(data.gain,0);
});
test('weekly tasks combine days, retain awards when the week changes and restart progress',()=>{
  const p={missionActivity:{[day]:activity,'2026-12-22':{focus:4,subjects:['a','d','e']}}};
  const result=score(p,Array(5).fill(quiz),now+86400000);
  assert.equal(result.weekly.stars,3);
  assert.ok(result.patch.badges.includes('mission_week'));
  const next=score(result.patch,Array(5).fill(quiz),now+7*86400000);
  assert.equal(next.gain,0);
  assert.deepEqual(next.weekly.values,[0,0,0,0]);
  assert.ok(next.badges.includes('mission_week'));
});
test('concurrent calls cannot credit twice, user-supplied XP and UID are ignored',async()=>{
  let profile={data:{xp:95},updateTime:'1'};
  const db={getDoc:async path=>path==='users/me/progress/main'?structuredClone(profile):null,
    runQuery:async(q,env,parent)=>{assert.equal(parent,'users/me');return [{data:quiz}];},
    patchDoc:async(path,data,{ifUpdateTime})=>{
      assert.equal(path,'users/me/progress/main');
      if(profile.updateTime!==ifUpdateTime)throw Object.assign(Error(),{code:'conflict'});
      profile={data:{...profile.data,...data},updateTime:'2'};
    }};
  const call=()=>missionAction({uid:'another',xp:9000},{verify:async()=>({uid:'me'}),db,now});
  const results=await Promise.all([call(),call()]);
  assert.equal(results.reduce((n,r)=>n+r.json.gain,0),65);
  assert.equal(profile.data.xp,160);
  assert.equal(profile.data.rank,'Scholar');
  assert.equal((await missionAction({},{verify:async()=>null})).status,401);
});

test('focus rewards and aquarium credits share one atomic write with a Baku date',async()=>{
  const {default:vm}=await import('node:vm');
  const {readFileSync}=await import('node:fs');
  const updates=[],events=[];
  const db={collection:()=>db,doc:()=>db,update:async data=>updates.push(data)};
  class Clock extends Date {constructor(){super('2026-12-20T21:00Z');}}
  const window={dispatchEvent:event=>events.push(event.type)};
  vm.runInNewContext(readFileSync('scripts/badges.js','utf8'),{
    window,Date:Clock,currentUser:{uid:'me'},_db:db,_updateStreak:async()=>{},
    firebase:{firestore:{FieldValue:{increment:n=>n}}},CustomEvent:Event
  });
  await window.badgeOnPomodoro();
  assert.deepEqual({...updates[0]},{pomodoroSessions:1,'missionActivity.2026-12-21.focus':1});
  assert.equal(updates.length,1);
  assert.deepEqual(events,['unec:pondreward']);
});

test('a later subject unlock adds only the missing XP and preserves existing badges',()=>{
  const partial=score({xp:300,badges:['first_login']},[quiz],now);
  const done=score({...partial.patch,missionActivity:{[day]:activity}},[quiz],now);
  assert.equal(done.gain,135);
  assert.equal(done.patch.xp,500);
  assert.deepEqual(done.patch.badges,['first_login','mission_day','active_student']);
  assert.equal(score(done.patch,[],now).gain,0);
});
