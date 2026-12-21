import test from 'node:test';
import assert from 'node:assert/strict';
import {lines,draw,simulate} from '../scripts/dice-model.mjs';
import {diceAction} from '../ai-vercel/lib/dice.js';

test('blank and duplicated names are removed; each member gets a turn',()=>{
  const names=lines('  Əli \n\nƏLİ\n Nigar \nAysel ');
  assert.deepEqual(names,['Əli','Nigar','Aysel']);
  const used=new Set();
  for(let i=0;i<3;i++){
    const item=draw(names,used,()=>0);
    assert.ok(!used.has(item));used.add(item);
  }
  assert.equal(draw(names,used),undefined);
});
test('all entries can be picked, even when the list is longer than six',()=>{
  assert.equal(draw(Array.from({length:23},(_,i)=>i),new Set(),()=>.9999),22);
  assert.deepEqual(simulate(1000,()=>.9999),[0,0,0,0,0,1000]);
});
test('daily roll uses verified UID, Baku midnight and a conditional write',async()=>{
  let doc={data:{xp:90},updateTime:'1'};
  const db={getDoc:async path=>path==='users/me/progress/main'?structuredClone(doc):null,
    patchDoc:async(path,patch,{ifUpdateTime})=>{
      assert.equal(path,'users/me/progress/main');
      if(ifUpdateTime!==doc.updateTime)throw Object.assign(Error(),{code:'conflict'});
      doc={data:{...doc.data,...patch},updateTime:'2'};
    }};
  const run=(time,op='roll')=>diceAction({uid:'other',op,face:6,xp:999},{verify:async()=>({uid:'me'}),db,face:()=>3,now:Date.parse(time)});
  const now='2026-12-21T19:59Z';
  assert.equal((await run(now,'status')).json.face,0);
  const pair=await Promise.all([run(now),run(now)]);
  assert.equal(pair.reduce((sum,item)=>sum+item.json.gain,0),15);
  assert.equal(doc.data.xp,105);
  assert.equal(doc.data.rank,'Scholar');
  assert.equal((await run(now)).json.face,3);
  assert.equal((await run('2026-12-21T20:00Z')).json.gain,15);
  assert.equal(doc.data.xp,120);
  assert.equal((await diceAction({op:'roll'},{verify:async()=>null})).status,401);
});
