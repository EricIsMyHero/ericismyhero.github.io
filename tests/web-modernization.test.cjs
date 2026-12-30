const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function browser() {
  const context = vm.createContext({
    document: { addEventListener() {} }, window: { addEventListener() {} }, setTimeout() {}
  });
  for (const file of ['data-utils', 'features']) {
    vm.runInContext(fs.readFileSync('scripts/' + file + '.js','utf8'), context);
  }
  return context;
}

test('confirming an IME character cannot submit a message or dismiss a search field', () => {
  const {onEnter} = browser();
  let handle, actions = 0, prevented = 0;
  onEnter({addEventListener(type, fn) { assert.equal(type, 'keydown'); handle = fn; }}, () => actions++);
  const key = {key:'Enter', preventDefault(){prevented++;}};
  handle({...key, isComposing:true});
  handle({...key, keyCode:229});
  handle({...key, key:'a'});
  assert.equal(actions, 0);
  assert.equal(prevented, 0);
  handle(key);
  assert.equal(actions, 1);
  assert.equal(prevented, 1);
});

test('random test selections never mutate the question bank or repeat a question', () => {
  const {sampleQuestions} = browser();
  const source = Object.freeze(Array.from({length:100}, (_,i) => i));
  for (const count of [0, 5, 50, 100, 120]) {
    const selection = sampleQuestions(source, count);
    assert.equal(selection.length, Math.min(count, source.length));
    assert.equal(new Set(selection).size, selection.length);
    assert(selection.every(n => source.includes(n)));
  }
});

test('splash uses the first supported URL override and removes the early error listener on cleanup', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const marker = html.indexOf('__spCleanup');
  const start = html.lastIndexOf('<script>', marker);
  const end = html.indexOf('</script>', marker);
  assert(start >= 0 && marker > start && end > marker);
  const boot = html.slice(start + '<script>'.length, end);
  const attributes = new Map(), events = new Map();
  const document = {
    documentElement: {
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute: key => attributes.delete(key),
      classList: {remove() {}}
    },
    getElementById() {}, querySelectorAll: () => [], querySelector() {},
    head: {appendChild() {}}, createElement: () => ({setAttribute() {}})
  };
  const navigator = {userAgent: 'Browser'};
  const window = {
    navigator, setTimeout() {},
    addEventListener(type, fn) { events.set(type, fn); },
    removeEventListener(type, fn) { if (events.get(type) === fn) events.delete(type); },
  };
  const run = (search, hash = '') => vm.runInNewContext(boot, {document, window, navigator, URLSearchParams, location:{search, hash}});
  for (const hash of ['#/material/Subject/one.pdf', '#/extra/two.pdf']) {
    run('', hash);
    assert.equal(attributes.size, 0);
  }
  run('?splash=unknown&splash=short&splash=off');
  assert.equal(attributes.get('data-splash'), 'short');
  assert.ok(events.has('error'));
  window.__spCleanup();
  assert.equal(events.size, 0);
  run('?splash=off');
  assert.equal(attributes.size, 0);
  assert.equal(events.size, 0);
});

test('Unepoly delegates Three.js UUIDs to Web Crypto and supports older WebViews', () => {
  const html = fs.readFileSync('games/unepoly/index.html', 'utf8');
  assert.equal(html.includes('Math.random('), false);
  const start = html.indexOf('function secureUUID()');
  const end = html.indexOf('</script>', start);
  assert(start >= 0 && end > start);
  const crypto = { getRandomValues: buffer => buffer.fill(255) };
  const context = vm.createContext({ crypto });
  vm.runInContext(html.slice(start, end), context);
  const { MathUtils, Vector3 } = context.THREE;
  const uuid = MathUtils.generateUUID;
  const visualSample = () => [
    MathUtils.seededRandom(42), MathUtils.randInt(1, 6), MathUtils.randFloat(0, 1),
    ...new Vector3().random().toArray(), ...new Vector3().randomDirection().toArray()
  ];
  const sample = visualSample();
  assert(sample.every(Number.isFinite));
  assert.deepEqual(visualSample(), sample);
  assert.equal(uuid(), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  crypto.randomUUID = () => '12345678-1234-4321-8123-123456789abc';
  assert.equal(uuid(), crypto.randomUUID());
  assert.equal(new context.THREE.Object3D().uuid, crypto.randomUUID());
});

test('Unepoly rolls and shuffles reject leftover values and cover every bucket', () => {
  const html = fs.readFileSync('games/unepoly/index.html', 'utf8');
  const draws = [];
  const context = vm.createContext({
    crypto: { getRandomValues(buffer) {
      assert(draws.length, 'Unexpected extra draw');
      return buffer.fill(draws.shift());
    } }
  });
  const start = html.indexOf('function randomIndex(');
  vm.runInContext(html.slice(start, html.indexOf('console.warn', start)), context);
  vm.runInContext(html.slice(html.indexOf('const shuffledIndices ='), html.indexOf('function persist()')), context);
  assert.equal(context.randomIndex(1), 0);
  assert.throws(() => context.randomIndex(2 ** 32 + 1), /Invalid range/);
  draws.push(0xffffffff);
  assert.equal(context.randomIndex(2 ** 32), 0xffffffff);
  for (let i = 0; i < 6; i++) {
    // Reject both unused three-bit patterns, then accept each face.
    draws.push(6, 7, i, 0xfffffff8 + i);
    assert.equal(context.rollDie(), i + 1);
    assert.equal(context.rollDie(), i + 1);
  }
  draws.push(0xffffffff, 0, 0xffffffff);
  assert.deepEqual([...vm.runInContext('shuffledIndices([0,1,2])', context)], [2,1,0]);
  assert.equal(draws.length, 0);
  assert.throws(() => context.randomIndex(0), /Invalid range/);
});
