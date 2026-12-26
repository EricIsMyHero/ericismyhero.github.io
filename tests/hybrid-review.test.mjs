import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runReview} from '../scripts/hybrid-review.mjs';

function setup(overrides={}){
  const calls=[];
  const opts={mode:'auto',offline:false,online:()=>true,localAvailable:true,
    signal:new AbortController().signal,
    local:async()=>{calls.push('local');return 'local text';},
    cloud:async()=>{calls.push('cloud');return {reply:'cloud text',usage:{remaining:2}};},
    ...overrides};
  return {calls,opts};
}
test('automatic prefers Qwen, falls back once to Groq and reports the actual source',async()=>{
  const {opts,calls}=setup();
  assert.equal((await runReview(opts)).source,'local');
  assert.deepEqual(calls,['local']);
  opts.local=async()=>{calls.push('retry');throw Error('lost')};
  const result=await runReview(opts);
  assert.equal(result.source,'cloud');
  assert.equal(result.remaining,2);
  assert.deepEqual(calls,['local','retry','cloud']);
});
test('unavailable devices use cloud only with explicit cloud or auto selection',async()=>{
  for(const mode of ['local','auto','cloud','invalid']){
    const {opts,calls}=setup({mode,localAvailable:false});
    if(['auto','cloud'].includes(mode)){
      await runReview(opts);
      assert.deepEqual(calls,['cloud']);
    }else{
      await assert.rejects(runReview(opts));
      assert.deepEqual(calls,[]);
    }
  }
});
test('offline copies, lost connectivity, cancellation and failed local-only review never send drafts',async()=>{
  const controller=new AbortController();
  for(const override of [{offline:true},{offline:true,mode:'cloud'},{online:()=>false},{mode:'local'},{signal:controller.signal}]){
    const {opts,calls}=setup(override);
    opts.local=async()=>{if(override.signal)controller.abort();throw Error('local failed');};
    await assert.rejects(runReview(opts));
    assert.deepEqual(calls,[]);
  }
});
test('explicit cloud is not retried on quota failure',async()=>{
  const {opts,calls}=setup({mode:'cloud'});
  opts.cloud=async()=>{calls.push('attempt');throw Error('quota_exceeded');};
  await assert.rejects(runReview(opts),/quota_exceeded/);
  assert.deepEqual(calls,['attempt']);
});
