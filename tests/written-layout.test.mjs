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
