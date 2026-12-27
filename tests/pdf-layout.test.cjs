const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const bank = require('../scripts/test-bank.js');

function item(str, x, y, width = str.length * 4, height = 10) {
  return { str, width, height, transform: [1, 0, 0, 10, x, y] };
}
const columns = [
  item('2. Çay?', 350, 760), item('• Yaşıl', 350, 740), item('√ Qara', 350, 720),
  item('Şəhər?', 32, 755), item('1.', 20, 760), item('√ Bakı', 20, 740), item('• Gəncə', 20, 720),
];
const expected = ['1. Şəhər?', '√ Bakı', '• Gəncə', '2. Çay?', '• Yaşıl', '√ Qara'];

function loader(fetch = url => new Response(fs.readFileSync(new URL(url, 'https://example.org/').pathname.slice(1)))) {
  const c = vm.createContext({ fetch, WebAssembly, UNECTestBank: bank, pdfjsLib: { OPS: {} }, setTimeout, clearTimeout });
  c.window = c;
  vm.runInContext(fs.readFileSync('scripts/pdf-loader.js', 'utf8'), c);
  return c;
}

function documentOf(items) {
  return { numPages: 1, getPage: async () => ({
    getViewport: () => ({ width: 600 }), cleanup() {},
    getTextContent: async () => ({ items }),
    getOperatorList: async () => ({ fnArray: [], argsArray: [] }),
  }) };
}

test('the packaged Rust module reconstructs both columns before question parsing', async () => {
  const c = loader();
  const wasm = await c._loadPdfLayout();
  assert.ok(wasm?.memory instanceof WebAssembly.Memory);
  assert.deepEqual(Array.from(c._wasmPageLines(columns, 600, wasm)), expected);
  const reconstruct = c._wasmPageLines;
  let used = false;
  c._wasmPageLines = (...args) => {
    const lines = reconstruct(...args);
    used = !!lines;
    return lines;
  };
  const result = bank.parse(await c._pdfToText(documentOf(columns), true));
  assert.ok(used);
  assert.deepEqual(result.questions.map(q => [q.number, q.options[q.answer]]), [[1, 'Bakı'], [2, 'Qara']]);
});

test('WASM keeps JS geometry thresholds, stable ties, UTF-16 spacing and whitespace', async () => {
  const c = loader();
  const wasm = await c._loadPdfLayout();
  const items = [
    item('😀', 20, 800, 10), item('A', 32, 794), item('ß', 20, 793),
    item('C', 20, 770, 0), item('D', 20, 770), item('  E\t F ', 55, 770),
    item('G', 20, 750, 10, 0), item('H', 33, 744),
  ];
  const lines = ['😀 A', 'ß', 'CD E F', 'GH'];
  assert.deepEqual(Array.from(c._wasmPageLines(items, 600, wasm)), lines);
  assert.deepEqual(Array.from(c._rebuildPageLines(items, 600)), lines);
});

test('concurrent test imports share one optional load and never wait for it', async () => {
  let requests = 0;
  const c = loader(() => { requests++; return new Promise(() => {}); });
  const pdf = documentOf(columns);
  assert.equal(await c._pdfToText(pdf, false), expected.join('\n'));
  assert.equal(requests, 0);
  const output = await Promise.all([c._pdfToText(pdf, true), c._pdfToText(pdf, true)]);
  assert.deepEqual(output, [expected.join('\n'), expected.join('\n')]);
  assert.equal(requests, 1);
});

test('unsupported, missing and corrupt WASM leave page text and answers intact', async () => {
  for (const fetch of [undefined, async () => new Response('', { status: 404 }), async () => new Response('invalid')]) {
    const c = loader(fetch);
    if (!fetch) c.WebAssembly = undefined;
    assert.equal(await c._loadPdfLayout(), null);
    assert.equal(await c._pdfToText(documentOf(columns), true), expected.join('\n'));
  }
});

test('the offline shell includes the module used for quiz PDFs', async () => {
  const c = { self: {} };
  vm.runInNewContext(fs.readFileSync('offline-assets.js', 'utf8'), c);
  let url;
  await loader(async path => { url = path; return new Response('', { status: 404 }); })._loadPdfLayout();
  assert.ok(c.self.UNEC_OFFLINE.assets.includes(url));
});

test('the WASM buffer stays bounded and can handle a smaller page after overflow', async () => {
  const c = loader(), wasm = await c._loadPdfLayout();
  const many = Array.from({ length: 16384 }, (_, i) => item('A', 0, i * 20));
  assert.equal(c._wasmPageLines(many, 600, wasm).length, many.length);
  assert.equal(c._wasmPageLines([...many, columns[0]], 600, wasm), null);
  assert.deepEqual(Array.from(c._wasmPageLines(columns, 600, wasm)), expected);
});

test('a layout error falls back to JS for the current page', () => {
  const c = loader();
  const broken = { prepare() { throw new WebAssembly.RuntimeError(); } };
  assert.deepEqual(Array.from(c._rebuildPageLines(columns, 600, broken)), expected);
});

test('WASM matches JS across shuffled fragments, equal gaps and changing page sizes', async () => {
  const c = loader(), wasm = await c._loadPdfLayout();
  let seed = 123;
  const next = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  for (const size of [1, 5, 6, 7, 60, 300, 17, 5000, 4]) {
    const items = Array.from({ length: size }, (_, i) =>
      item(String(i), next(3) * 200 + next(3) * 5, next(80), next(12), next(20)));
    for (const width of [0, 600, 760, 800]) {
      assert.deepEqual(Array.from(c._wasmPageLines(items, width, wasm)),
        Array.from(c._rebuildPageLines(items, width)), `size=${size} width=${width}`);
    }
  }
});

test('the reader and quiz share one lazy PDF library request and a failed download is retryable', async () => {
  const c = loader(), scripts = [];
  delete c.pdfjsLib;
  c.document = {head:{append(el){scripts.push(el);}}, createElement:()=>({remove(){}})};
  assert.doesNotMatch(fs.readFileSync('index.html','utf8'), /<script[^>]+src="[^"]*pdf\.min\.js/);
  const first = c._loadPdfLibrary(), second = c._loadPdfLibrary();
  assert.equal(scripts.length, 1);
  scripts[0].onerror();
  for (const promise of [first, second]) await assert.rejects(promise, /pdf_library_unavailable/);
  const retry = c._loadPdfLibrary();
  assert.equal(scripts.length, 2);
  assert.match(scripts[1].integrity, /^sha384-/);
  c.pdfjsLib = {GlobalWorkerOptions:{},getDocument(){}};
  scripts[1].onload();
  assert.equal(await retry, c.pdfjsLib);
  assert.match(c.pdfjsLib.GlobalWorkerOptions.workerSrc, /pdf\.worker\.min\.js$/);
  assert.equal(await c._loadPdfLibrary(), c.pdfjsLib);
  assert.equal(scripts.length, 2);
});

test('text extraction disables PDF evaluation, yields between batches and disposes the worker', async () => {
  const c = loader();
  let yields = 0, destroys = 0;
  c.scheduler = {async yield(){yields++;}};
  const doc = {...documentOf(columns), numPages:6};
  c.pdfjsLib.GlobalWorkerOptions = {};
  c.pdfjsLib.getDocument = input => {
    assert.equal(input.url, '/exam.pdf');
    assert.equal(input.isEvalSupported, false);
    return {promise:Promise.resolve(doc),destroy(){destroys++;}};
  };
  const text = await c.extractPdfText('/exam.pdf');
  assert.equal(text.split('\n\f\n').length, 6);
  assert.equal(yields, 1);
  assert.equal(destroys, 1);
});

test('dense, sparse and near-threshold PDF pages keep the reference reading order', async () => {
  const c = loader(), wasm = await c._loadPdfLayout();
  for (const gap of [20, 149.99, 150, 150.01, 300, 2200]) {
    const items = Array.from({length:800}, (_, i) => {
      const col = i % 16;
      return item(String(i), -40 + col * 20 + (col >= 8 ? gap - 20 : 0), 800 - Math.floor(i / 16) * 14);
    });
    assert.deepEqual(Array.from(c._wasmPageLines(items,600,wasm)), Array.from(c._rebuildPageLines(items,600)));
  }
});
