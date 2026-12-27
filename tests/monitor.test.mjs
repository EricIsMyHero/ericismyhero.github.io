import test from 'node:test';
import assert from 'node:assert/strict';
import {metric, observe, monitoring} from '../ai-vercel/lib/monitor.js';
import {adminData} from '../ai-vercel/lib/admin.js';

const now = new Date('2026-12-19T20:01:00Z');
test('Baku counters store only fixed events, never the exception or a supplied field name',async()=>{
  const calls = [];
  const write = async (path,field) => calls.push([path,field]);
  await observe('pdf',422,'pdf_no_questions',write,now);
  await observe('ai',502,'private text',write,now);
  await observe('study',503,'private file',write,now);
  await observe('study',200,null,write,now);
  await observe('ai',400,'invalid_draft',write,now);
  await observe('custom',503,null,write,now);
  assert.deepEqual(calls,['pdf_empty','ai_failed','study_failed'].map(k=>['service_metrics/2026-12-20',k]));
  assert.equal(metric('ai',429,'too_fast'),'ai_fast');
  assert.equal(metric('pdf',429,'pdf_quota'),'pdf_quota');
  assert.equal(metric('pdf',422,'pdf_question_bank_too_large'),'pdf_large');
  assert.equal(metric('pdf',400,'invalid_pdf'),'pdf_invalid');
  assert.equal(metric('pdf',409,'pdf_busy'),'pdf_busy');
  assert.equal(metric('pdf',503,'pdf_unavailable'),'pdf_failed');
  assert.equal(metric('pdf',200),'pdf_ok');
});

test('missing, unavailable and populated telemetry are distinct and raw fields stay private',async()=>{
  assert.equal((await monitoring({getDoc:async()=>null},now)).observed,false);
  assert.equal((await monitoring({getDoc:async()=>{throw Error('offline')}},now)).unavailable,true);
  const m = await monitoring({getDoc:async()=>({data:{
    ai_provider:2, ai_providerAt:'2026-12-19T20:00:04Z', ai_ok:7, ai_okAt:now.toISOString(),
    pdf_failed:-1, pdf_invalid:'private', uid:'private', response:'private'
  }})},now);
  assert.equal(m.ai.counts.ok,7);
  assert.equal(m.ai.counts.provider,2);
  assert.ok(m.ai.lastSuccess>m.ai.lastError);
  assert.equal(m.pdf.counts.failed,0);
  assert.ok(!JSON.stringify(m).includes('private'));
});

test('overview uses UTC login dates across the Baku midnight boundary, without extra user reads',async()=>{
  const dates=['2026-12-19','2026-12-13','2026-12-12','2026-12-20',null];
  let reads=0;
  const db={
    async listDocs(c){return {docs:c==='users'?dates.map((_,i)=>({id:String(i),data:{}})):[]};},
    async runQuery(q){return q.from[0].collectionId==='progress'?dates.map((lastLoginDate,i)=>({
      path:'users/'+i+'/progress/main',data:{lastLoginDate}
    })):[];},
    async getDoc(){reads++;throw Error('unavailable');}
  };
  const {json}=await adminData({section:'all'},db,now);
  assert.equal(json.summary.activeToday,1);
  assert.equal(json.summary.activeWeek,2);
  assert.equal(json.monitor.unavailable,true);
  await adminData({section:'users'},db,now);
  assert.equal(reads,1);
});

test('telemetry write failures cannot invalidate a completed response', async()=>{
  await assert.doesNotReject(observe('ai',200,null,async()=>{throw Error('offline')},now));
});
