const test = require('node:test');
const assert = require('node:assert/strict');
const L = global.UNECLearning = require('../scripts/learning.js');
const M = require('../scripts/mistakes.js');
const source = { subject:'İKT', file:'a.pdf', url:'https://example.test/a.pdf', addedAt:'2026-01-01' };

test('reader remembers the last page, including backwards navigation, per owner and PDF revision', () => {
  const saved = new Map();
  global.localStorage = {getItem:k=>saved.get(k), setItem:(k,v)=>saved.set(k,v), removeItem:k=>saved.delete(k)};
  let uid = null;
  global.getCurrentUser = () => uid && {uid};
  L.remember(null, source, 37, 'first');
  assert.equal(L.progress(source), 37);
  uid = 'student';
  assert.equal(L.progress(source), 1);
  L.remember(uid, source, 42, 'first');
  L.remember(uid, source, 20, 'first');
  assert.equal(L.progress(source, 'first'), 20);
  assert.equal(L.progress(source, 'second'), 1);
  assert.equal(L.progress({...source, addedAt:'2026-01-02'}), 1);
  uid = 'another';
  assert.equal(L.remember('student', source, 2, 'first'), false);
  assert.equal(L.progress(source), 1);
  uid = 'student';
  L.write('reading', uid, []);
  assert.equal(L.progress(source), 1);
  uid = null;
  assert.equal(L.progress(source), 37);
});

test('same subject first, then unique confirmed semester matches in the selected major', () => {
  const doc = file => ({kind:'pdf', file, subject:file});
  const [m, other, a, b, x] = ['one','two','a','b','unknown'].map(doc);
  other.subject = m.subject;
  const terms = (subject, _, major) => subject === 'one' || major === subject ? [2] : [];
  const related = major => L.related(m, [m, other, other], [a,b,m,other,x,a], major, terms);
  assert.deepEqual(related('a').subject, [other]);
  assert.deepEqual(related('a').semester, [a]);
  assert.deepEqual(related('b').semester, [b]);
  assert.deepEqual(related('all').semester, [a,b,x]);
});

test('20 questions, 4 wrong, 2 blank, replay, shuffle, private exclusions and version changes', () => {
  const state = { selectedFile:source.url, selectedSubject:source.subject, resultId:'r1',
    currentQuiz:Array.from({length:20},(_,i)=>({question:'Example', options:['A','B'],answer:1,sources:[{...source,page:5,number:30-i}]})),
    userAnswers:Array.from({length:20},(_,i)=>i<4 ? 0 : i<6 ? null : 1) };
  const rows = M.collect([], state, source, 'v1');
  assert.equal(M.filter(rows,'','').length,6);
  assert.equal(M.filter(rows,'İKT','wrong').length,4);
  assert.equal(M.filter(rows,'','skip').length,2);
  assert.equal(rows[0].number,30);
  assert.equal(rows[0].page,5);
  rows[0].mastered = true;
  assert.deepEqual(M.collect(rows,state,source,'v1'),rows);
  assert.equal(M.filter(rows,'','known').length,1);
  assert.equal(M.collect(rows,state,{...source,addedAt:'2026-02-01'},'v1').length,12);
  assert.deepEqual(M.collect([],{...state,selectedFile:'private:x'},{...source,url:'private:x'},'v1'),[]);
  assert.equal(M.after(3,'2026-12-30'),'2027-01-02');
  const again = M.review(rows[1],true);
  assert.equal(again.due,M.after(3));
  assert.equal(M.review(again,true).due,M.after(7));
  assert.equal(M.review(M.review(again,true),true).mastered,true);
  assert.equal(M.review(again,false).due,M.after(1));
});

test('source question matching survives shuffled options but rejects replacements', () => {
  const row = { question:'Q', options:['A','B'], answer:0 };
  assert.equal(M.questionCode(row), M.questionCode({...row, options:['B','A'], answer:1}));
  assert.notEqual(M.questionCode(row), M.questionCode({...row, question:'New'}));
  assert.notEqual(M.questionCode(row), M.questionCode({...row, answer:1}));
});
