const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load() {
  const c = vm.createContext({ window: { UNEC: {} }, setTimeout, clearTimeout });
  if (fs.existsSync('scripts/pdf-reader.js')) vm.runInContext(fs.readFileSync('scripts/pdf-reader.js','utf8'), c);
  assert.ok(c.window.UNEC.reader);
  return c.window.UNEC.reader;
}

test('limits canvas allocation on phones and retains the logical zoom size', () => {
  const { canvasSize } = load();
  const phone = canvasSize(340, 480, 2);
  assert.equal(phone.width, 680);
  assert.equal(phone.height, 960);
  for (const [width,height] of [[2400,3600],[240,20000],[17900,200]]) {
    const canvas = canvasSize(width,height,4);
    assert.ok(canvas.width * canvas.height <= 4194304);
    assert.ok(Math.max(canvas.width,canvas.height) <= 4096);
    assert.ok(Math.abs(canvas.width / width - canvas.height / height) <= 1 / Math.min(width,height));
  }
});

test('a jump cancels the prior render, reads only requested pages and releases the worker on close', async () => {
  const { session } = load();
  let release, drawn = [], cancelled = 0, destroyed = 0;
  const requested = [];
  const pdf = { numPages: 100, async getPage(n) {
    requested.push(n);
    return { n, cleanup(){} };
  }};
  const s = session({ promise:Promise.resolve(pdf), destroy(){destroyed++;} });
  await s.ready;
  assert.deepEqual(requested,[]);
  const pending = s.show(1, page => ({
    promise:new Promise(resolve => {release=resolve;}),
    cancel(){cancelled++; release();}
  })).then(done=>{if(done) drawn.push(1);});
  await new Promise(resolve => setImmediate(resolve));
  const ok = await s.show(91, () => ({ promise:Promise.resolve() }));
  if(ok) drawn.push(91);
  await pending;
  assert.deepEqual(requested,[1,91]);
  assert.deepEqual(drawn,[91]);
  assert.equal(cancelled,1);
  await s.close();
  await s.close();
  assert.equal(destroyed,1);
});

test('late page loads never render after closing or replacing the document', async () => {
  const { session } = load();
  let release;
  const s = session({promise:Promise.resolve({getPage:()=>new Promise(resolve=>{release=resolve;})}), destroy(){}});
  await s.ready;
  const pending=s.show(4,()=>assert.fail('stale paint'));
  await new Promise(resolve=>setImmediate(resolve));
  await s.close();
  release({cleanup(){}});
  assert.equal(await pending,false);
});

test('a failed render releases its page and a subsequent request can succeed', async () => {
  const { session } = load();
  let cleaned = 0;
  const s = session({
    promise: Promise.resolve({ getPage: async () => ({ cleanup() { cleaned++; } }) }),
    destroy() {}
  });
  await assert.rejects(s.show(2, () => ({ promise: Promise.reject(new Error('bad page')) })), /bad page/);
  assert.equal(await s.show(3, () => ({ promise: Promise.resolve() })), true);
  assert.equal(cleaned, 2);
  await s.close();
  assert.equal(await s.show(4, () => assert.fail('closed reader')), false);
});
