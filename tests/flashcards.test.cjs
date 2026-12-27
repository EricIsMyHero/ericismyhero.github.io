const test=require('node:test');
const assert=require('node:assert/strict');
const {collect,review}=require('../scripts/flashcards.js');
const {questionCode}=require('../scripts/mistakes.js');
const day='2026-12-31';
const source={url:'https://example.invalid/quiz.pdf',subject:'Maliyyə'};
const state={selectedFile:source.url,selectedSubject:source.subject,userAnswers:[0,0,null],
  currentQuiz:[0,1,2].map(i=>({question:'Sual '+i,options:['A','B'],answer:i?1:0,sources:[source]}))};
test('only missed public questions become subject cards, once even when options change order',()=>{
  const {cards}=collect([],state,source,questionCode,day);
  assert.deepEqual(cards.map(c=>[c.subject,c.front,c.back]),[['Maliyyə','Sual 1','B'],['Maliyyə','Sual 2','B']]);
  const retry={...state,userAnswers:[1,1,null],currentQuiz:state.currentQuiz.map(q=>({...q,answer:1-q.answer,options:['B','A']}))};
  assert.equal(collect(cards,retry,source,questionCode,day).added,0);
  assert.equal(collect([],state,{...source,private:true},questionCode,day).added,0);
  assert.equal(collect([],state,{...source,url:'private:today'},questionCode,day).added,0);
  assert.equal(collect(Array(500).fill({}),state,source,questionCode,day).skipped,2);
});
test('1/3/7-day schedule does not advance twice in a day and misses reset it',()=>{
  const a=review({stage:0,due:day},true,day);
  assert.deepEqual(a,{stage:1,due:'2027-01-01',reviewed:day});
  assert.deepEqual(review(a,true,day),a);
  const b=review(a,true,a.due);
  assert.equal(b.due,'2027-01-04');
  const c=review(b,true,b.due);
  assert.equal(c.due,'2027-01-11');
  assert.deepEqual(review(c,false,c.due),{stage:0,reviewed:c.due,due:'2027-01-12'});
});
