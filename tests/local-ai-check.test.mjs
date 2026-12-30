import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probeDevice, modelFit, profiles} from '../scripts/local-ai-check.mjs';

test('model estimates distinguish low, unknown and sufficient resources',()=>{
  const full={gpu:'passed',ram:8,space:3,wasm:true,cpu:true};
  assert.deepEqual(profiles.map(p=>modelFit(full,p)),['candidate','candidate','candidate']);
  for(const device of [{...full,ram:4},{...full,space:1}]){
    assert.deepEqual(profiles.map(p=>modelFit(device,p)),['candidate','low','candidate']);
  }
  for(const gpu of ['absent','software','failed','insecure','timeout']){
    assert.notEqual(modelFit({...full,gpu},profiles[0]),'candidate');
  }
  assert.equal(modelFit({...full,ram:null},profiles[0]),'unknown');
  assert.equal(modelFit({...full,space:null},profiles[0]),'unknown');
  assert.equal(modelFit({...full,wasm:false},profiles[0]),'unsupported');
});

test('browser estimates are bounded and missing values never imply free memory',async()=>{
  const result=await probeDevice({deviceMemory:4,storage:{estimate:async()=>({quota:3e9,usage:1e9})}},true);
  assert.deepEqual(result,{ram:4,space:2,gpu:'absent',wasm:true,cpu:false});
  const hidden=await probeDevice({get deviceMemory(){throw Error()},storage:{estimate:async()=>{throw Error()}}},false);
  assert.deepEqual(hidden,{ram:null,space:null,gpu:'insecure',wasm:true,cpu:false});
  assert.equal((await probeDevice({storage:{estimate:async()=>({quota:1,usage:2})}},true)).space,0);
});

test('absent, failed and stalled GPU requests degrade gracefully',async()=>{
  const check=async requestAdapter=>(await probeDevice({gpu:{requestAdapter}},true,20)).gpu;
  assert.equal(await check(async()=>null),'absent');
  assert.equal(await check(async()=>{throw Error()}),'failed');
  assert.equal(await check(async()=>({info:{isFallbackAdapter:true}})),'software');
  assert.equal(await check(()=>new Promise(()=>{})),'timeout');
});

test('a GPU device that arrives after timeout is released and never used',async()=>{
  let deliver, released=0;
  const device=new Promise(resolve=>{deliver=resolve;});
  const gpu={requestAdapter:async()=>({requestDevice:()=>device})};
  assert.equal((await probeDevice({gpu},true,20)).gpu,'timeout');
  deliver({destroy(){released++;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(released,1);
});

test('the probe releases a device after a shader failure',async()=>{
  let released=0;
  const gpu={requestAdapter:async()=>({requestDevice:async()=>({
    createShaderModule(){throw Error('shader failure');}, destroy(){released++;}
  })})};
  assert.equal((await probeDevice({gpu},true)).gpu,'failed');
  assert.equal(released,1);
});

test('CPU feedback can run independently of WebGPU on secure supported devices',async()=>{
  const cpu=profiles.find(p=>p.cpu);
  const device={cpu:true,wasm:true,ram:4,space:2,gpu:'absent'};
  for(const gpu of ['absent','software','timeout','failed']){
    assert.equal(modelFit({...device,gpu},cpu),'candidate');
  }
  for(const missing of [{cpu:false},{wasm:false},{gpu:'insecure'}]){
    assert.equal(modelFit({...device,...missing},cpu),'unsupported');
  }
  assert.equal(modelFit({...device,ram:2},cpu),'low');
  let touched=false;
  await probeDevice({get gpu(){touched=true;}},true,20,true);
  assert.equal(touched,false);
});
