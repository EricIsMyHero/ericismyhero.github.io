import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as written from '../ai-vercel/lib/written-pdf.js';

const item = (str, x, y, h=10, fontName='regular') =>
  ({ str, width: str.length * 4, transform: [1,0,0,h,x,y], fontName });

test('written layout uses each incoming fragment height, fixed gaps and the longest text font', () => {
  const path = 'ai-vercel/lib/pdf-layout.wasm';
  assert.ok(fs.existsSync(path), 'the server package needs a local WASM binary');
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path))).exports;
  assert.equal(typeof wasm.layout_written, 'function');
  const items = [
    item('nədir?', 97, 700, 20), item('1.', 20, 706), item('Maliyyə', 30, 700, 20,'title'),
    item('B', 300, 680), item('A', 295, 680), item('C', 306, 680),
  ];
  const expected = [
    {text:'1. Maliyyə nədir?', page:3, size:20, font:'title'},
    {text:'AB C', page:3, size:10, font:'regular'}
  ];
  assert.deepEqual(written.writtenPageLines(items,3,wasm), expected);
  assert.deepEqual(written.writtenPageLines(items,3,null), expected);
  assert.deepEqual(written.writtenPageLines(items,3), expected);
});

test('a failed module never drops written questions or changes tie order', () => {
  assert.equal(typeof written.writtenPageLines,'function');
  const items = [item('bir',10,600,12,'heading'),item('iki',10,600),item('üç',10,592)];
  const failed = {prepare(){throw new WebAssembly.RuntimeError();}};
  for(const mod of [null, failed, undefined]){
    assert.deepEqual(written.writtenPageLines(items,7,mod), [
      {text:'biriki',page:7,size:12,font:'heading'}, {text:'üç',page:7,size:10,font:'regular'}
    ]);
    assert.deepEqual(written.writtenPageLines([],7,mod),[]);
  }
});

function serverHeadings() {
  const bytes = fs.readFileSync('ai-vercel/lib/pdf-layout.wasm');
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  assert.equal(typeof wasm.select_headings, 'function');
  assert.equal(wasm.prepare_headings(0), 0);
  assert.equal(wasm.prepare_headings(32769), 0);
  return wasm;
}

const row = (text, size = 11, font = 'body', page = 1) => ({text, size, font, page});
const body = 'İqtisadi göstəricilər müxtəlif dövrlərdə müqayisə olunur. '.repeat(4);

test('server WASM selects headings by distinct numbers and pages and preserves the first style on ties', () => {
  const wasm = serverHeadings();
  let calls = 0;
  const tracking = {...wasm, select_headings() { calls++; return wasm.select_headings(); }};
  const lines = [{...row('8. Mündəricat?', 20), toc:true}];
  for (let n = 1; n <= 3; n++) {
    lines.push(row(n + '. Birinci mövzu ' + n, 11, 'a', n), row(body),
      row(n + ') İkinci mövzu ' + n, 11, 'b', n), row(body));
  }
  lines.push(row('1. Təkrar nömrə', 11, 'b', 1), row(body));
  const expected = written.writtenQuestions(lines, null);
  assert.deepEqual(expected.questions.map(q => q.title), ['Birinci mövzu 1','Birinci mövzu 2','Birinci mövzu 3']);
  assert.deepEqual(written.writtenQuestions(lines, tracking), expected);
  assert.equal(calls, 1);
  lines.push(row('1. Başqa səhifə', 11, 'b', 4), row(body));
  const changed = written.writtenQuestions(lines, wasm);
  assert.equal(changed.questions[0].title, 'İkinci mövzu 1');
  assert.deepEqual(changed, written.writtenQuestions(lines, null));
});

test('answer window, directives, body median, contents leaders and module failures preserve question IDs', () => {
  const wasm = serverHeadings();
  const lines = [
    row('1. Alt başlıq', 11, 'a'), row('2. Giriş', 11, 'a'), row('3 / 4'),
    row('giriş'), row('misal'), row('fəsil'), row('Answer: ' + body),
    row('3. Vergi nədir?', 10, 'b'), row(body),
    row('4. Siyahı . . . . 12', 20, 'c'), row('5. Hesabat', 13.7, 'c'), row(body),
    row('6. İqtisadi tarix', 13.8, 'c'), row(body),
  ];
  const expected = written.writtenQuestions(lines, null);
  assert.deepEqual(expected.questions.map(q => q.number), [2, 3, 6]);
  for (const mod of [wasm, undefined, {prepare_headings:()=>0},
    {...wasm, select_headings(){throw new WebAssembly.RuntimeError();}}]) {
    assert.deepEqual(written.writtenQuestions(lines, mod), expected);
  }
});

test('the reference threshold counts Unicode letters, including supplementary characters', () => {
  const parse = n => written.writtenQuestions([row('1. Vergi nədir?', 16), row('𐐀'.repeat(n) + ' 1234 '.repeat(12))]);
  assert.equal(parse(79).skipped, 1);
  assert.equal(parse(80).questions.length, 1);
});

test('quiz gutters require choice evidence on both sides and agree with the JS fallback', () => {
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('ai-vercel/lib/pdf-layout.wasm'))).exports;
  assert.equal(typeof wasm.quiz_gutter,'function');
  const side=(n,x)=>[n+'. Question?', '(A) One','(B) Two','Answer: B'].map((s,i)=>item(s,x,700-20*i));
  const items=[...side(1,30),...side(2,330)];
  for(const engine of [wasm,null]){
    const lines=written.privatePageLines(items,5,600,engine);
    assert.deepEqual(lines.map(l=>l.text),items.map(i=>i.str));
    const table=[...side(1,30),item('Revenue',330,700),item('Expenses',330,680)];
    assert.deepEqual(written.privatePageLines(table,5,600,engine),written.writtenPageLines(table,5,null));
    const spanning=[...items,{...item('Wide text',20,750),width:490}];
    assert.deepEqual(written.privatePageLines(spanning,5,600,engine),written.writtenPageLines(spanning,5,null));
  }
});
