import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../scripts/academy-catalog.mjs';

test('linear algebra includes both SDU courses and another teacher', () => {
  const rows = catalog['Xətti cəbr və riyazi analiz'];
  const sdu = rows.filter(c => c.channel === 'Sumqayıt Dövlət Universiteti');
  for (const title of ['Xətti cəbr və riyazi analiz','Xətti cəbr və analitik həndəsə']) {
    assert.ok(sdu.some(c => c.title === title));
  }
  assert.ok(new Set(rows.map(c=>c.channel)).size > 1);
});
test('catalog only contains unique YouTube playlists with ordered, named lessons', () => {
  const lists = new Set();
  for (const [subject, rows] of Object.entries(catalog)) {
    assert.ok(subject && rows.length);
    for (const {list,title,language,channel,lessons} of rows) {
      assert.match(list,/^PL[\w-]{12,48}$/);
      assert.ok(!lists.has(list), list);
      lists.add(list);
      assert.ok(title.trim() && channel.trim());
      assert.ok(['az','tr','en'].includes(language));
      assert.ok(lessons.length >= 2);
      assert.equal(new Set(lessons.map(l=>l[0])).size,lessons.length);
      for (const [id,name] of lessons) {
        assert.match(id,/^[\w-]{11}$/);
        assert.ok(name.trim());
      }
    }
  }
});
