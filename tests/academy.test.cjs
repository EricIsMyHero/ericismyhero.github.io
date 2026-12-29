const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLinks } = require('../scripts/academy.js');

test('preserves unique lesson order and discards tracking parameters', () => {
  assert.deepEqual(parseLinks(`https://youtu.be/ABcd1234_-5?si=abc
    https://m.youtube.com/watch?v=12345678901&list=PL000000000
    https://www.youtube.com/shorts/ABcd1234_-5`), { ids: ['ABcd1234_-5','12345678901'] });
});
test('imports playlists from shared or watch links', () => {
  for (const path of ['playlist?', 'watch?v=12345678901&']) {
    assert.deepEqual(parseLinks('https://youtube.com/' + path + 'list=PL12345678-_'), {list:'PL12345678-_'});
  }
});
test('rejects malformed ids, unrelated sites and mixed invalid input', () => {
  for (const source of ['','https://youtube.com.evil.test/watch?v=12345678901',
    'https://youtube.com/playlist?list=PL12345678%22','https://youtu.be/12345678901\nhttps://youtu.be/abc',
    'javascript:alert(1)', 'https://youtube.com@other.test/watch?v=12345678901']) {
    assert.throws(() => parseLinks(source));
  }
});
