import {test} from 'node:test';
import assert from 'node:assert/strict';
import {premiumDeadline} from '../ai-vercel/lib/ai.js';
import {britainPanorama} from '../ai-vercel/lib/britain.js';

const receipt = (plan,redeemedAt,status='used')=>({data:{plan,redeemedAt,status}});
test('British panoramas use the furthest valid receipt and ignore unused codes',async()=>{
  const start = '2026-01-01T00:00:00Z';
  assert.equal(premiumDeadline([receipt('15d',start),receipt('32d',start),receipt('7d',start)]),Date.parse(start)+32*86400000);
  assert.equal(premiumDeadline([receipt('lifetime')]),Infinity);
  const denied = await britainPanorama('student',false,async()=>[receipt('lifetime',null,'unused'),receipt('7d','invalid'),receipt('7d','2020-01-01')]);
  assert.deepEqual(denied,{status:403,json:{error:'premium_required'}});
});
test('verified accounts get all nine original WebP banners in the requested resolution',async()=>{
  for (const small of [true,false]) {
    const result = await britainPanorama('student',small,async uid=>{
      assert.equal(uid,'student');
      return [receipt(small?'lifetime':'7d',new Date().toISOString())];
    });
    assert.equal(result.status,200);
    const {images,remainingMs} = result.json;
    assert.ok(small?remainingMs===null:remainingMs>0&&remainingMs<=7*86400000);
    assert.equal(new Set(Object.values(images)).size,9);
    assert.ok(JSON.stringify(result.json).length < 4*1024*1024);
    for(const data of Object.values(images)) {
      const buf = Buffer.from(data,'base64');
      assert.equal(buf.toString('ascii',8,12),'WEBP');
      assert.equal(buf.readUInt16LE(26)&16383,small?780:1254);
    }
  }
});
