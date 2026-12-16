const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const bank = require('../scripts/test-bank.js');
function loader(extra = {}) {
  const c = { console, setTimeout, clearTimeout, UNECTestBank: bank, ...extra };
  c.window = c;
  vm.runInNewContext(fs.readFileSync('scripts/pdf-loader.js', 'utf8'), c);
  return c;
}
function item(str, x, y, width = 10, height = 10) {
  return { str, transform: [1,0,0,height,x,y], width, height };
}
const columns = [item('• Bakı', 28, 60), item('√ Bir', 375, 79), item('1. Şəhər?', 25, 100),
  item('2. Say?', 370, 100), item('√ Gəncə', 28, 80), item('• İki', 375, 60)];
test('layout pilot keeps Azerbaijani options in their own columns', async () => {
  const c = loader();
  const expected = ['1. Şəhər?', '√ Gəncə', '• Bakı', '2. Say?', '√ Bir', '• İki'];
  assert.deepEqual(Array.from(c._rebuildPageLines(columns, 600)), expected);
  assert.equal(typeof c._loadPdfLayout, 'function');
  assert.equal(await c._loadPdfLayout(), null);
});
