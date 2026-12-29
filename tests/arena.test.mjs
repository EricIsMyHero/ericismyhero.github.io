import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaAction, arenaPaths } from '../ai-vercel/lib/arena.js';

function fixture() {
  const records = new Map();
  let version = 0, now = new Date('2026-11-27T19:59:00Z');
  const fail = code => { throw Object.assign(new Error(code), { code }); };
  const store = (path, data) => records.set(path, { path, data, updateTime: String(++version) });
  const db = {
    getDoc: async path => structuredClone(records.get(path)),
    createDoc: async (collection, id, data) => {
      const path = collection + '/' + id;
      if (records.has(path)) fail('exists');
      store(path, { ...records.get(path)?.data, ...data });
    },
    patchDoc: async (path, data, { ifUpdateTime }) => {
      if (records.get(path)?.updateTime !== ifUpdateTime) fail('conflict');
      store(path, { ...records.get(path)?.data, ...data });
    },
    deleteDoc: async path => records.delete(path),
    commitPatches: async patches => {
      for (const {path, data} of patches) store(path, {...records.get(path)?.data, ...data});
    },
    runQuery: async (query, env, parent) => [...records.values()]
      .filter(row => row.path.startsWith(parent + '/scores/'))
      .filter(row => row.data.publicRank >= Number(query.where?.fieldFilter.value.integerValue ?? 0))
      .sort((a, b) => b.data.publicRank - a.data.publicRank).slice(0, query.limit)
  };
  const users = {
    a: { uid: 'owner-1', email: 'aysu@example.test' },
    b: { uid: 'owner-2', email: 'elvin@example.test' }
  };
  const call = value => arenaAction(value, {}, { db, now: () => now, verify: async token => users[token] });
  const ring = (score, won = false) => ({ board: 'ring-escape--easy', score, won });
  return {
    records, store, ring, call, setTime: time => { now = new Date(time); },
    read: (board, idToken) => call({ action: 'arena-list', board, idToken }),
    submit: (idToken, results) => call({
      action: 'arena-submit', idToken, results, uid: 'impersonated', email: 'forged@example.test',
      player: 'Fake', gender: 'female', look: {
        character: 'girl', head: 'cap', effect: '<script>', gender: 'female', mood: 'smug', backdrop: 'rainy-baku',
        pet: 'router', border: 'talabaplus', pose: 'diploma'
      }
    })
  };
}

test('anonymous visitors see authenticated global scores using explicit nicknames and public cosmetics', async () => {
  const { submit, read, ring, records, call } = fixture();
  await submit('a', [ring(550)]);
  assert.deepEqual((await read('ring-escape--easy')).json.rows, []);
  assert.equal((await submit('', [ring(550)])).status, 401);
  assert.equal((await submit('a', [ring(550)])).status, 200);
  assert.equal((await submit('b', [ring(950, true)])).status, 200);
  await call({ action:'arena-profile', idToken:'a', nickname:'Nova', visible:true });
  await call({ action:'arena-profile', idToken:'b', nickname:'Luna', visible:true });
  const { status, json } = await read('ring-escape--easy');
  assert.equal(status, 200);
  assert.equal(json.mine, null);
  assert.deepEqual(json.rows.map(row => [row.player, row.score]), [['Luna', 950], ['Nova', 550]]);
  const published = JSON.stringify(json);
  assert.doesNotMatch(published, /example\.test|owner-|impersonated|gender/);
  assert.equal(published.includes('<'), false);
  assert.equal(json.rows[0].look.head, 'cap');
  assert.equal(json.rows[0].look.character, 'girl');
  const { mood, backdrop, pet, border, pose } = json.rows[0].look;
  assert.deepEqual([mood, backdrop, pet, border, pose], ['smug', 'rainy-baku', 'router', 'talabaplus', 'diploma']);
  assert.equal((await read('ring-escape--easy', 'a')).json.mine.score, 550);
  assert.equal(records.size, 30);
  await call({ action:'arena-profile', idToken:'a', visible:false });
  assert.equal((await read('ring-escape--easy')).json.rows.length, 1);
  assert.equal((await read('ring-escape--easy', 'a')).json.mine.score, 550);
});

test('racing submissions and replay cannot replace a better result or create duplicate records', async () => {
  const { submit, read, ring, records, call } = fixture();
  await call({ action:'arena-profile', idToken:'a', nickname:'Nova', visible:true });
  await submit('a', [ring(100)]);
  await Promise.all([550, 840, 740, 900, 600].map(score => submit('a', [ring(score, score === 900)])));
  await submit('a', [ring(430)]);
  const { rows } = (await read('ring-escape--easy')).json;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].score, 840);
  assert.equal(records.size, 15);
});

test('validates bounds and board IDs, ranks waves, and respects account deletion', async () => {
  const { submit, read, ring, store, call } = fixture();
  for (const idToken of ['a', 'b']) await call({action:'arena-profile', idToken, nickname:'Nova', visible:true});
  assert.equal((await read('../users')).status, 400);
  assert.equal((await submit('a', [ring(999, true)])).status, 400);
  const batch = await submit('a', [
    ring(1100),
    { board: 'semester-waves', reached: 7, cleared: 6 },
    { board: 'tower-descent--standard', score: 600, won: true }
  ]);
  assert.deepEqual(batch.json.accepted, ['semester-waves', 'tower-descent--standard']);
  await submit('b', [{ board: 'semester-waves', reached: 8, cleared: 5 }]);
  assert.deepEqual((await read('semester-waves')).json.rows.map(row => row.reached), [8, 7]);
  store('account_deletions/owner-1', {});
  assert.equal((await submit('a', [ring(800)])).status, 409);
  assert.equal(arenaPaths('owner-1').length, 15);
  assert(arenaPaths('owner-1').every(path => !path.includes('owner-1')));
});

test('the daily leaderboard rolls over at Baku midnight independently of other scoreboards', async () => {
  const { submit, read, ring, setTime, call } = fixture();
  for (const idToken of ['a', 'b']) await call({action:'arena-profile', idToken, nickname:'Nova', visible:true});
  const board = 'semester-defense--daily';
  await submit('a', [ring(550), { board, day: '2026-11-27', score: 1850, won: true }]);
  await submit('b', [{ board, day: '2026-11-27', score: 500, won: false }]);
  const yesterday = (await read(board, 'a')).json;
  assert.equal(yesterday.day, '2026-11-27');
  assert.equal(yesterday.rows[0].player, 'Nova');
  assert.equal(yesterday.mine.score, 1850);
  setTime('2026-11-27T20:00:00Z');
  assert.deepEqual((await read(board, 'a')).json, { rows: [], mine: null, profile:{nickname:'Nova',visible:true}, day: '2026-11-28' });
  assert.equal((await submit('b', [{ board, day: '2026-11-27', score: 2300, won: true }])).status, 400);
  await submit('a', [{ board, day: '2026-11-28', score: 100, won: false }]);
  assert.equal((await read(board)).json.rows[0].score, 100);
  assert.equal((await read('ring-escape--easy')).json.rows[0].score, 550);
});

test('legacy handles are never returned and opting in preserves the existing score', async () => {
  const {store, call, read} = fixture();
  const board = 'ring-escape--easy';
  store(arenaPaths('owner-1')[0], {player:'aysu', score:750, rank:1500, won:false, look:{}});
  const before = (await read(board,'a')).json;
  assert.deepEqual(before.rows, []);
  assert.equal(before.mine.score,750);
  assert.doesNotMatch(JSON.stringify(before), /aysu/);
  const set = nickname => call({action:'arena-profile', idToken:'a', visible:true, nickname});
  assert.equal((await set('test@example.test')).status,400);
  assert.equal((await set('Aysel <b>')).status,400);
  assert.equal((await set('Şimşək')).status,200);
  const after = (await read(board)).json;
  assert.equal(after.rows[0].player,'Şimşək');
  assert.equal(after.rows[0].score,750);
});
