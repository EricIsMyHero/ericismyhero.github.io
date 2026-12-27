const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {analyze, choose, update} = require('../scripts/smart-practice.js');
const {questionCode:key} = require('../scripts/mistakes.js');
const pool = Array.from({length:30}, (_,i)=>({question:'İnflyasiya '+i+'?',options:['Bəli','Xeyr'],answer:0}));
const api = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('scripts/study.wasm'))).exports;
const kernel = {api,buf:new Float64Array(api.memory.buffer, api.buffer(),4096)};
const attempt = (id,answer)=>({currentQuiz:[pool[0]],userAnswers:[answer],resultId:id,result:{pct:answer===0?100:0}});

test('practice WASM and JS agree across batches, intervals and failed initialization',()=>{
  const large = Array.from({length:4300},(_,i)=>({question:String(i),i}));
  const h={rows:large.slice(0,-1).map(({i})=>[i,i%5,i%40])};
  const ref=analyze(large,h,q=>q.i,40);
  assert.deepEqual(analyze(large,h,q=>q.i,40,kernel),ref);
  assert.deepEqual(analyze(large,h,q=>q.i,40,{...kernel,api:{practice:()=>false}}),ref);
  assert.equal(api.practice(2049),0);
});
test('readiness counts unseen items, decay, skips and scheduled reviews, not repeated same-day guesses',()=>{
  const a=update(null,attempt('a',0),key,10);
  assert.equal(update(a,attempt('a',1),key,10),a);
  assert.equal(analyze(pool.slice(0,2),a,key,10,kernel).readiness,35);
  assert.equal(analyze(pool,a,key,11,kernel).due,1);
  assert.equal(analyze([pool[0]],a,key,12,kernel).readiness,35);
  let h=update(a,attempt('b',0),key,10);
  assert.equal(h.rows[0][1],1);
  for(const day of [11,14,21]) h=update(h,attempt('d'+day,0),key,day);
  assert.equal(analyze([pool[0]],h,key,21,kernel).readiness,100);
  assert.equal(analyze([pool[0]],h,key,35,kernel).due,1);
  const skip=update(h,attempt('e',null),key,22);
  assert.equal(analyze(pool,skip,key,22).missed,1);
  assert.equal(key({...pool[0],options:['Xeyr','Bəli'],answer:1}),key(pool[0]));
  assert.ok(!JSON.stringify(skip).includes('İnflyasiya'));
});
test('adaptive selection mixes weak, overdue and unseen questions, changing targets with performance',()=>{
  const rows=pool.slice(0,12).map((q,i)=>[key(q),i<2?0:1,1]);
  for(const [last,newCount] of [[35,2],[60,4],[95,6]]){
    const report=analyze(pool,{rows,last},key,5,kernel);
    assert.deepEqual(report.weak,['inflyasiya']);
    const selected=choose(report,10);
    assert.equal(new Set(selected).size,10);
    assert.ok(selected.includes(pool[0])&&selected.includes(pool[1]));
    assert.equal(selected.filter(q=>pool.indexOf(q)>=12).length,newCount);
    assert.equal(choose(report,50).length,30);
  }
});

test('private practice stays in session memory, owner changes clear results and stale records are ignored',()=>{
  const vm=require('node:vm');
  let uid='alice', writes=0;
  const nodes=new Map(), listeners={};
  const element=id=>{
    if(!nodes.has(id)) nodes.set(id,{replaceChildren(){this.innerHTML='';}});
    return nodes.get(id);
  };
  const root={
    UNECLearning:{owner:()=>uid,version:s=>s.url,read:()=>[],write:()=>{writes++;}},
    UNECMistakes:{questionCode:key},
    addEventListener:(name,fn)=>listeners[name]=fn
  };
  const state={...attempt('a',0),ownerUid:uid,selectedSubject:'private',selectedFile:'private:today'};
  vm.runInNewContext(fs.readFileSync('scripts/smart-practice.js','utf8'),{
    window:root, document:{getElementById:element}, lang:'en', UNEC:{esc:String},
    UNECTests:{sources:()=>[{url:'private:today',private:true}]}
  });
  root.SmartPractice.record(state,pool);
  assert.match(element('smart-result').innerHTML,/Readiness/);
  root.SmartPractice.render(state,pool,false);
  assert.match(element('smart-info').innerHTML,/Attempted 1\/30/);
  uid='bob';
  listeners['unec:ownerchange']();
  root.SmartPractice.record(state,pool);
  assert.equal(element('smart-result').innerHTML,'');
  root.SmartPractice.render(state,pool,false);
  assert.match(element('smart-info').innerHTML,/Attempted 0\/30/);
  assert.equal(writes,0);
});
