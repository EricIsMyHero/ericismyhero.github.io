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
  const boot = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(([, code]) => code.includes('__spCleanup'))[1];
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
  const run = search => vm.runInNewContext(boot, {document, window, navigator, URLSearchParams, location:{search}});
  run('?splash=unknown&splash=short&splash=off');
  assert.equal(attributes.get('data-splash'), 'short');
  assert.ok(events.has('error'));
  window.__spCleanup();
  assert.equal(events.size, 0);
  run('?splash=off');
  assert.equal(attributes.size, 0);
  assert.equal(events.size, 0);
});
