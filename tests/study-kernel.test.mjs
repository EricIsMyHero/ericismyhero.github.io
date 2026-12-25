import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {forest,plot} from '../scripts/forest-model.mjs';
import {journey} from '../scripts/atlas-model.mjs';

const read = name => readFileSync(new URL('../scripts/'+name,import.meta.url));
const api = new WebAssembly.Instance(new WebAssembly.Module(read('study.wasm'))).exports;
const buf = new Float64Array(api.memory.buffer,api.buffer(),4096);
const calls=new Set();
const kernel={buf,api:Object.fromEntries(Object.entries(api).filter(([,v])=>typeof v==='function')
  .map(([k,v])=>[k,(...args)=>{calls.add(k);return v(...args);}]))};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);

test('GPA and predicted grade preserve failed credits, decimal scores and invalid inputs',()=>{
  const context=vm.createContext({window:{addEventListener(){}}});
  vm.runInContext(read('gpa.js').toString(),context);
  for(const rows of [[],[[6,51],[6,50]],[[3,100],[6,0],[2,90.25]],[[0,80],[4,Infinity],[1,87]],[[2,50.99],[3,51]]]){
    const list=rows.map(([credit,score])=>({credit,score}));
    context.window.UNECStudyKernel=null;
    const result=context.calculateGPA(list);
    context.window.UNECStudyKernel=kernel;
    assert.equal(context.calculateGPA(list),result);
    buf.set(rows.flat());
    const gpa=api.gpa(rows.length,85,6);
    assert.equal(gpa.toFixed(2),result);
    if(rows.every(([c,s])=>c>0&&Number.isFinite(s))){
      const sum=rows.reduce((v,[c,s])=>v+(s>=51?c*s:0),0);
      near(buf[2],(85*(6+rows.reduce((v,[c])=>v+c,0))-sum)/6);
    }
  }
  assert.ok(calls.has('gpa'));
});

test('all forest milestones and plots match the browser model',()=>{
  for(let n=0;n<=300;n++){
    const args={pomodoroSessions:n,streak:n%32};
    const state=forest(args);
    assert.deepEqual(forest(args,kernel),state);
    for(let i=0;i<state.plots;i++) assert.deepEqual(plot(state,i,kernel),plot(state,i));
  }
  assert.ok(calls.has('forest') && calls.has('plot'));
});

test('atlas unlock order agrees across repeats and out-of-order subjects',()=>{
  const names=Array.from({length:75},(_,i)=>'subject '+i);
  const rows=[];
  for(let i=0;i<100;i++){
    assert.deepEqual(journey(names,rows,kernel),journey(names,rows));
    rows.push({subject:names[(i*27)%75],score:i,total:100});
  }
  assert.ok(calls.has('atlas'));
});

test('ring reflection conserves speed and a gap lets the ball pass',()=>{
  assert.equal(api.ring(71,0,100,0,.02,72,Math.PI,.4),0);
  near(buf[0],71.85);
  near(buf[2],-100);
  assert.equal(api.ring(71,0,100,0,.02,72,0,.4),73);
  near(buf[2],100);
  assert.equal(api.ring(0,0,20,20,.02,72,0,.4),0);
  near(buf[0],.4);
});

test('tower charge, power, bounce and landing timers',()=>{
  assert.equal(api.tower(.1,.22,1,.6,.06,.24,.65),1);
  near(buf[0],.04); near(buf[1],.24); near(buf[2],.66);
  assert.equal(api.tower(0,0,0,.05,.01,.24,.13),0);
  near(buf[2],.06);
});

test('koi spine offsets agree with the original 49 by 17 mesh',()=>{
  for(const phase of [0,1.1,18,124]){
    const coords=new Float32Array(api.memory.buffer,api.spine(phase),49*17*3);
    for(let i=0;i<49*17;i++){
      const t=Math.fround((i%49)/48-.5)+.5;
      const y=Math.fround(.2-Math.floor(i/49)*.025);
      const expected=Math.fround(y+(.012+.115*t*t)*Math.sin(phase-5*t));
      assert.equal(coords[i*3+1],expected);
    }
  }
});

test('koi steer toward food, avoid a nearby fish, and stay inside the pond',()=>{
  buf.set([.5,.5]);
  assert.equal(api.swim(1,0,400,300,100,.6,.5,0,0,.02,1),1);
  near(buf[0],.5+100*.27*1.9*.02/400);
  near(buf[1],.5);
  near(buf[3],.02*2.6*1.9);
  buf.set([.5,.5,.51,.5]);
  api.swim(2,0,400,300,100,.52,.5,0,0,.02,0);
  near(Math.abs(buf[2]),1.6*.02);
  near(buf[0],.5+100*.27*.32*Math.cos(.032)*.02/400);
  buf.set([.82,.5]);
  api.swim(1,0,400,300,100,1,.5,0,0,.1,0);
  near(buf[0],.82);
});

test('oversized batches keep the JS path instead of truncating work',()=>{
  const names=Array.from({length:4097},(_,n)=>String(n));
  const results=[{subject:names.at(-1),score:1,total:2}];
  assert.deepEqual(journey(names,results,kernel),journey(names,results));
  const context=vm.createContext({window:{addEventListener(){},UNECStudyKernel:kernel}});
  vm.runInContext(read('gpa.js').toString(),context);
  assert.equal(context.calculateGPA(Array(2049).fill({score:65,credit:5})),'65.00');
});

test('device analysis counts words, whole terms and exact prompt echoes, clearing draft bytes',()=>{
  const analyze=(title,draft)=>{
    const enc=new TextEncoder(), q=enc.encode(title), a=enc.encode(draft);
    const bytes=new Uint8Array(api.memory.buffer,api.draft_buffer(),q.length+a.length);
    bytes.set(q);bytes.set(a,q.length);
    assert.equal(api.analyze_draft(q.length,a.length),1);
    assert.ok(bytes.every(x=>x===0));
    return Array.from(buf.slice(0,3+3*buf[1]));
  };
  const result=analyze('əmək və tələb nədir?', 'əmək əmək tələbələr üçün vacibdir.');
  assert.deepEqual(result.slice(0,3),[5,2,0]);
  assert.equal(result[5],1);
  assert.equal(result[8],0);
  assert.deepEqual(analyze('what is inflation?', 'what is inflation?').slice(0,3),[3,1,1]);
  assert.deepEqual(analyze('what is inflation?', '').slice(0,3),[0,1,0]);
  assert.equal(api.analyze_draft(65535,1),0);
});
