import * as firestore from './firestore.js';
import { verifyIdToken } from './payments.js';
import { rules } from './mission-rules.js';

export const rankFor=xp=>[[3000,'Professor'],[1500,'Master'],[700,'Expert'],[300,'Analyst'],[100,'Scholar'],[0,'Freshman']].find(([min])=>xp>=min)[1];
const DAY=86400000;
const baku=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baku'});
export function period(time) {
  const day=baku.format(time);
  const mondayOffset=(new Date(day).getUTCDay()+6)%7;
  return {day,week:new Date(Date.parse(day)-mondayOffset*DAY).toISOString().slice(0,10)};
}

const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
function evaluate(values,rule) {
  const {targets,rewards,bonus}=rule;
  const done=targets.map((goal,i)=>values[i]>=goal);
  const complete=done.filter(Boolean).length;
  const earned=done.reduce((xp,ok,i)=>xp+(ok?rewards[i]:0),complete===4?bonus:0);
  return {values,complete,earned,stars:complete===4?3:Math.min(2,complete)};
}
function tally(days){
  return [days.reduce((n,d)=>n+d.answers,0),days.reduce((n,d)=>n+d.focus,0)*25,
    new Set(days.flatMap(d=>d.subjects)).size,days.reduce((n,d)=>n+d.high,0)];
}

// Reconcile this week and the previous one, so a delayed sync crossing
// midnight still pays the original day. A high-water mark prevents replays.
export function score(profile,results,now,cardProgress={}){
  const {day,week}=period(now);
  const first=period(Date.parse(week)-7*DAY).day;
  const activity={},credits={},badges=new Set(profile.badges||[]);
  const days=new Map(),weeks=new Map();
  for(let time=Date.parse(first);time<=Date.parse(day);time+=DAY){
    const key=period(time);
    const record=profile.missionActivity?.[key.day];
    if(record) activity[key.day]=record;
    const stats={answers:0,high:0,focus:count(record?.focus),subjects:record?.subjects||[]};
    days.set(key.day,stats);
    if(!weeks.has(key.week)) weeks.set(key.week,[]);
    weeks.get(key.week).push(stats);
  }
  for(const result of results){
    const {score,total,timestamp,format,mistakes,answered}=result;
    const time=Date.parse(timestamp);
    if(!Number.isFinite(time)||!Number.isFinite(score)||score<0||!Number.isFinite(total)||total<=0||score>total||result.incomplete) continue;
    const stats=days.get(baku.format(time));
    if(!stats)continue;
    stats.answers+=format==='written'?count(answered):Math.min(count(total),count(score)+count(mistakes));
    if(score*100>=total*90) stats.high++;
  }
  let gain=0;
  function settle(key,stats,kind,badge){
    const summary=evaluate(tally(stats),rules[kind]);
    const id=kind+'_'+key;
    const paid=count(profile.missionCredits?.[id]);
    if(summary.earned||paid) credits[id]=Math.max(paid,summary.earned);
    gain+=Math.max(0,summary.earned-paid);
    if(summary.complete===4)badges.add(badge);
    return summary;
  }
  let daily,weekly;
  for(const [key,stats] of days) daily=settle(key,[stats],'daily','mission_day');
  for(const [key,stats] of weeks) weekly=settle(key,stats,'weekly','mission_week');
  // Independent bonus. Preserve the four original missions and badges.
  const {target,reward}=rules.cards;
  for (const key of days.keys()) {
    const id='cards_'+key, paid=count(profile.missionCredits?.[id]);
    if (paid || count(cardProgress[key])>=target) {
      credits[id]=reward;
      gain+=Math.max(0,reward-paid);
    }
  }
  const cards={target,reward,value:credits['cards_'+day]?target:Math.min(target,count(cardProgress[day]))};
  const xp=count(profile.xp)+gain;
  if(gain && xp>=500) badges.add('active_student');
  if(gain && xp>=2000) badges.add('unec_legend');
  const rank=rankFor(xp);
  const patch={xp,rank,badges:[...badges],missionCredits:credits,missionActivity:activity};
  return {day,week,daily,weekly,cards,gain,badges:patch.badges.filter(id=>['mission_day','mission_week','active_student','unec_legend'].includes(id)),patch};
}

export async function missionAction(input,{db=firestore,verify=verifyIdToken,now=Date.now()}={}){
  const user=await verify(input.idToken);
  if(!user)return {status:401,json:{error:'login_required'}};
  const home='users/'+user.uid;
  if(await db.getDoc('account_deletions/'+user.uid)) return {status:409,json:{error:'account_deleting'}};
  const start=period(Date.parse(period(now).week)-7*DAY).day;
  const rows=await db.runQuery({
    from:[{collectionId:'quiz_results'}],
    select:{fields:['timestamp','score','total','mistakes','answered','format','incomplete'].map(fieldPath=>({fieldPath}))},
    where:{fieldFilter:{field:{fieldPath:'timestamp'},op:'GREATER_THAN_OR_EQUAL',value:{timestampValue:start+'T00:00:00+04:00'}}}
  },process.env,home);
  const study=await db.getDoc(home+'/study_data/main',process.env,['cardProgress']);
  const path=home+'/progress/main';
  for(let attempt=0;attempt<4;attempt++){
    const doc=await db.getDoc(path);
    if(!doc)return {status:409,json:{error:'profile_pending'}};
    const {patch,...view}=score(doc.data,rows.map(row=>row.data),now,study?.data?.cardProgress);
    // Do not overwrite newer credits if another tab crossed a week boundary.
    if(doc.data.missionDate>view.day)return {status:409,json:{error:'refresh'}};
    if(view.gain||Object.keys(doc.data.missionActivity||{}).some(key=>key<start)){
      try{
        await db.patchDoc(path,{...patch,missionDate:view.day},{ifUpdateTime:doc.updateTime});
      }catch(e){
        if(e.code==='conflict')continue;
        throw e;
      }
    }
    return {status:200,json:{...view,xp:patch.xp}};
  }
  return {status:409,json:{error:'refresh'}};
}
