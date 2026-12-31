import {test} from 'node:test';
import assert from 'node:assert/strict';
import {premiumDeadline} from '../ai-vercel/lib/ai.js';
import {premiumPanorama} from '../ai-vercel/lib/panoramas.js';

const receipt = (plan,redeemedAt,status='used')=>({data:{plan,redeemedAt,status}});
for (const action of ['britain-panorama','france-panorama']) {
test(action+' panoramas use the furthest valid receipt and ignore unused codes',async()=>{
  const start = '2026-01-01T00:00:00Z';
  assert.equal(premiumDeadline([receipt('15d',start),receipt('32d',start),receipt('7d',start)]),Date.parse(start)+32*86400000);
  assert.equal(premiumDeadline([receipt('lifetime')]),Infinity);
  const denied = await premiumPanorama(action,'student',false,async()=>[receipt('lifetime',null,'unused'),receipt('7d','invalid'),receipt('7d','2020-01-01')]);
  assert.deepEqual(denied,{status:403,json:{error:'premium_required'}});
});
test(action+' verified accounts get all nine original WebP banners in the requested resolution',async()=>{
  for (const small of [true,false]) {
    const result = await premiumPanorama(action,'student',small,async uid=>{
      assert.equal(uid,'student');
      return [receipt(small?'lifetime':'7d',new Date().toISOString())];
    });
    assert.equal(result.status,200);
    const {images,remainingMs} = result.json;
    assert.ok(small?remainingMs===null:remainingMs>0&&remainingMs<=7*86400000);
    assert.ok(action === 'france-panorama' ? images.paris : images.westminster);
    assert.equal(new Set(Object.values(images)).size,9);
    assert.ok(JSON.stringify(result.json).length < 4*1024*1024);
    for(const data of Object.values(images)) {
      const buf = Buffer.from(data,'base64');
      assert.equal(buf.toString('ascii',8,12),'WEBP');
      assert.equal(buf.readUInt16LE(26)&16383,small?780:1254);
    }
  }
});
}
