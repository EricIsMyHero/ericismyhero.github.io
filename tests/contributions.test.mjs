import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contributions, sha, fingerprint, catalogVersion } from '../ai-vercel/lib/contributions.js';
import { sources } from '../ai-vercel/lib/contribution-sources.js';

const code = 'fixture-access-code-for-test-only';
const env = {
  COLLECT_ACCOUNTS: JSON.stringify({
    'e.eliyev18': { hash: sha(code), bucket: 'test-one' },
    second: { hash: sha(code), bucket: 'test-two' },
    reviewer: { hash: sha(code), admin: true }
  }), COLLECT_R2_ACCOUNT_ID: 'account', COLLECT_R2_ACCESS_KEY_ID: 'fixture', COLLECT_R2_SECRET_ACCESS_KEY: 'fixture'
};
const first = 'e.eliyev18';
const upload = { op: 'upload', subject: 'Audit', title: 'Semestr', type: 'test', pdf: 'YWJj' };
function fixture() {
  const docs = new Map(), files = new Map();
  const db = {
    index: async () => ({ version: catalogVersion, count: sources.length, keys: Array(sources.length * 2).fill(sha('published')) }),
    fingerprint: async bytes => ({ id: sha(bytes), raw: sha(bytes), pages: 5 }),
    find: async id => docs.get(id),
    rows: async () => [...docs.values()],
    put: async (key, bytes, config) => files.set(key, config.R2_BUCKET),
    remove: async key => files.delete(key),
    reserve: async (id, data) => {
      if (docs.has(id)) throw Object.assign(Error(), { code: 'exists' });
      docs.set(id, { id, data, updateTime: 1 });
    },
    update: async (id, patch, time) => {
      const item = docs.get(id);
      if (time !== item.updateTime) throw Object.assign(Error(), { code: 'conflict' });
      docs.set(id, { id, updateTime: time + 1, data: { ...item.data, ...patch } });
    }
  };
  const call = (fields, name = first, now = new Date('2027-01-31T20:02:00Z')) =>
    contributions({ name, code, ...fields }, db, env, now);
  return { call, db, docs, files };
}

test('portal is closed without separate R2 configuration, rejects bad credentials and incomplete forms', async () => {
  const { call, db, files } = fixture();
  assert.equal((await contributions({ op:'availability' }, db, {})).status,503);
  assert.equal((await call({ op:'dashboard',code:'bad' })).status,401);
  for (const bad of [{ type:'' },{ type:'other' },{ title:'  ' },{ subject:null },{ pdf:'A'.repeat(4194305) }]) {
    assert.equal((await call({ ...upload, ...bad })).status,400);
  }
  db.index = async () => null;
  assert.equal((await call(upload)).json.error,'catalog');
  assert.equal(files.size,0);
});

test('catalog rejects existing content and concurrent submissions produce one global claim', async () => {
  const { call, docs, files } = fixture();
  assert.equal((await call({ ...upload, pdf:Buffer.from('published').toString('base64') })).status,409);
  const results = await Promise.all([call(upload), call({ ...upload, type:'yazili', title:'renamed' },'second')]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal(files.size,1);
  const item = docs.get(sha('abc')).data;
  assert.equal(files.get(item.key),item.bucket);
  assert.ok(item.key.startsWith(item.owner+'/'+item.type+'/2027-02/'));
  assert.equal((await call(upload,'second',new Date('2027-03-04'))).status,409);
});

test('rates, month and ownership are server-controlled, with separate approval and payment', async () => {
  const { call, docs } = fixture();
  await call({ ...upload, owner:'second', cents:9999, state:'paid' });
  await call({ ...upload, type:'yazili', pdf:'ZA==' },'second');
  const view = (await call({ op:'dashboard' })).json;
  assert.equal(view.rows.length,1);
  assert.equal(view.rows[0].cents,20);
  assert.equal(view.rows[0].state,'pending');
  assert.equal(view.month,'2027-02');
  assert.equal(view.rows[0].key,undefined);
  assert.equal((await call({ op:'dashboard', month:'2027-01' })).json.rows.length,0);
  const id = sha('abc');
  assert.equal((await call({ op:'open', id })).status,403);
  assert.equal((await call({ op:'review', id, state:'approved' })).status,403);
  assert.equal((await call({ op:'dashboard' },'reviewer')).json.rows.length,2);
  assert.equal(docs.get(sha('d')).data.cents,30);
  const review = (state, key = id) => call({ op:'review', id:key, state },'reviewer');
  assert.equal((await review('paid')).status,409);
  assert.equal((await review('approved')).status,200);
  assert.equal((await review('paid')).status,200);
  assert.equal((await review('paid')).status,409);
  assert.equal((await review('rejected',sha('d'))).status,200);
  assert.equal((await review('paid',sha('d'))).status,409);
});

test('storage failure cannot create payable records', async () => {
  const { db, call, docs } = fixture();
  db.put = async () => { throw Error('storage'); };
  await assert.rejects(call(upload), /storage/);
  assert.equal(docs.size,0);
});

test('real PDF fingerprint ignores metadata and rejects non-PDF bytes', async () => {
  const stream = 'BT /F1 4 Tf 10 700 Td (' + 'UNEC economy question '.repeat(10) + ') Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let source = '%PDF-1.4\n';
  const offsets = objects.map((object,i) => {
    const offset = String(source.length).padStart(10,'0');
    source += (i+1)+' 0 obj\n'+object+'\nendobj\n';
    return offset+' 00000 n \n';
  });
  source += 'xref\n0 6\n0000000000 65535 f \n'+offsets.join('')+'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n'+source.length+'\n%%EOF';
  const a = await fingerprint(Buffer.from(source));
  const b = await fingerprint(Buffer.from(source+'\n%copy'));
  assert.notEqual(a.raw,b.raw);
  assert.equal(a.id,b.id);
  await assert.rejects(fingerprint(Buffer.from('invalid')));
});
