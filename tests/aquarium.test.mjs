import test from 'node:test';
import assert from 'node:assert/strict';
import { aquariumAction } from '../ai-vercel/lib/aquarium.js';

function setup() {
  let state, version = 0;
  const progress = { xp:200, pomodoroSessions:2, streak:7 };
  const db = {
    getDoc: async path => path === 'users/me/progress/main' ? {data:progress} :
      path === 'users/me/aquarium/main' ? state && {data:structuredClone(state),updateTime:String(version)} : null,
    countScoredTests: async uid => { assert.equal(uid,'me'); return 3; },
    createDoc: async (collection,id,data) => {
      assert.equal(collection,'users/me/aquarium');
      if (state) throw Object.assign(Error(),{code:'exists'});
      state = data; version++;
    },
    patchDoc: async (path,data,opts) => {
      if (opts.ifUpdateTime !== String(version)) throw Object.assign(Error(),{code:'conflict'});
      state = data; version++;
    }
  };
  const call = async (op,extra={}) => aquariumAction({op,uid:'other',idToken:'valid',...extra},{db,verify:async token=> token==='valid' && {uid:'me'}});
  return {progress,call};
}
test('signed-in totals include existing study, do not multiply on load and unlock permanent rewards',async()=>{
  const {progress,call}=setup();
  assert.equal((await call('load',{idToken:''})).status,401);
  const first=(await call('load')).json;
  assert.equal(first.food,35);
  assert.equal(first.fish.some(f=>f.id==='platinum'),true);
  assert.equal((await call('load')).json.food,35);
  progress.streak=30;
  assert.equal((await call('load')).json.special,true);
  progress.streak=1;
  assert.equal((await call('load')).json.special,true);
});
test('purchases use aquarium XP only and validate ownership and names',async()=>{
  const {progress,call}=setup();
  let pond=(await call('load')).json;
  assert.equal((await call('rename',{id:'showa',name:'Tea',revision:pond.revision})).status,400);
  pond=(await call('buy',{id:'showa',revision:pond.revision,price:0})).json;
  assert.equal(pond.balance,100);
  assert.equal(progress.xp,200);
  assert.equal((await call('buy',{id:'ogon',revision:pond.revision})).status,400);
  assert.equal((await call('rename',{id:'showa',name:'  ',revision:pond.revision})).status,400);
  pond=(await call('rename',{id:'showa',name:'İnci',revision:pond.revision})).json;
  assert.equal(pond.fish.find(f=>f.id==='showa').name,'İnci');
});
test('stale or repeated feed requests cannot debit twice',async()=>{
  const {call}=setup();
  const {revision}=(await call('load')).json;
  const results=await Promise.all([call('feed',{revision}),call('feed',{revision})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await call('load')).json.food,34);
});

test('only species and lighting round trip through shared views',async()=>{
  const {encode,decode}=await import('../scripts/pond-share.mjs');
  const value=encode({fish:[{id:'kohaku',name:'Private'},{id:'ogon'}],special:true,uid:'user',food:99});
  assert.equal(value,'kon');
  assert.deepEqual(decode(value),{fish:[{id:'kohaku'},{id:'ogon'}],special:true});
  for (const bad of ['','x','kk','ks<>','n','sk']) assert.equal(decode(bad),null);
});
test('requires a verified account',async()=>{
  assert.equal((await aquariumAction({op:'load'},{verify:async()=>null})).status,401);
});
