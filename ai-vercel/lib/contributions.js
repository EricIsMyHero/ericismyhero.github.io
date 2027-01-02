import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createDoc, getDoc, patchDoc, runQuery } from './firestore.js';
import { presignPut, r2Delete, r2Config, presignUrl } from './r2.js';
import { sources } from './contribution-sources.js';

const rates = { test: 20, yazili: 30 };
const ledger = 'pdf_contributions';
export const sha = input => createHash('sha256').update(input).digest('hex');
export const catalogVersion = sha(JSON.stringify(sources));
export const username = /^[a-z0-9][a-z0-9._-]{2,39}$/;
export const bucketName = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const reply = (status, error) => ({ status, json: { error } });
const ok = json => ({ status: 200, json });
const monthOf = now => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit'
}).format(now);

// Match re-exported text documents too. Scans without enough text use exact file identity.
export async function fingerprint(bytes) {
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
      !bytes.subarray(-2048).includes(Buffer.from('%%EOF'))) throw Error('invalid_pdf');
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { isEvalSupported: false, maxImageSize: 16000000 });
  const hash = createHash('sha256');
  let length = 0;
  try {
    if (!pdf.numPages || pdf.numPages > 1000) throw Error('pages');
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const text = content.items.map(item => item.str).join('').normalize('NFKC')
        .toLowerCase().replace(/[\s\u00ad\u200b]/gu, '');
      length += text.length;
      if (length > 8000000) throw Error('large');
      hash.update(text);
      page.cleanup();
    }
    return { id: length >= 150 ? hash.digest('hex') : sha(bytes), raw: sha(bytes), pages: pdf.numPages };
  } finally { await pdf.loadingTask.destroy(); }
}

function storage(env, bucket) {
  return {
    R2_ACCOUNT_ID: env.COLLECT_R2_ACCOUNT_ID, R2_ACCESS_KEY_ID: env.COLLECT_R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: env.COLLECT_R2_SECRET_ACCESS_KEY, R2_BUCKET: bucket
  };
}

const production = {
  index: async () => (await getDoc('pdf_collection_config/catalog'))?.data,
  find: id => getDoc(ledger + '/' + id),
  reserve: (id, data) => createDoc(ledger, id, data),
  update: (id, data, ifUpdateTime) => patchDoc(ledger + '/' + id, data, { ifUpdateTime }),
  rows: (month, owner) => runQuery({
    from: [{ collectionId: ledger }],
    where: { fieldFilter: {
      field: { fieldPath: owner ? 'ownerMonth' : 'month' }, op: 'EQUAL',
      value: { stringValue: owner ? owner + '/' + month : month }
    } }
  }),
  async put(key, bytes, config) {
    const url = presignPut(key, 'application/pdf', { expires: 90 }, config);
    const result = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' },
      body: bytes, redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!result.ok) throw Error('upload');
  },
  remove: r2Delete, fingerprint
};

export async function contributions(b, db = production, env = process.env, now = new Date()) {
  if (!env.COLLECT_ACCOUNTS || !r2Config(storage(env, 'check'))) return reply(503, 'disabled');
  const accounts = JSON.parse(env.COLLECT_ACCOUNTS);
  if (b.op === "availability") return ok({ active: true });
  const name = typeof b.name === 'string' ? b.name.trim().toLowerCase() : '';
  const account = username.test(name) && Object.hasOwn(accounts, name) && accounts[name];
  const code = typeof b.code === 'string' && b.code.length <= 128 ? b.code : '';
  if (!account || code.length < 20 || !/^[a-f0-9]{64}$/.test(account.hash) ||
      !timingSafeEqual(Buffer.from(sha(code)), Buffer.from(account.hash))) return reply(401, 'login');
  const admin = account.admin === true;
  if (!admin && !bucketName.test(account.bucket || '')) return reply(503, 'disabled');
  const month = monthOf(now);
  const selected = b.month || month;
  if (typeof selected !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(selected) || selected > month) return reply(400, 'invalid');
  const index = await db.index();
  const ready = index?.version === catalogVersion && index?.count === sources.length &&
    Array.isArray(index.keys) && index.keys.length >= sources.length;
  if (b.op === 'dashboard') {
    const rows = (await db.rows(selected, admin ? null : name))
      .filter(d => d.data.month === selected && (admin || d.data.owner === name))
      .map(({ id, data: d }) => ({ id, owner: d.owner, subject: d.subject, title: d.title,
        type: d.type, cents: d.cents, state: d.state, date: d.date, pages: d.pages }))
      .sort((a, b) => b.date.localeCompare(a.date));
    return ok({ rows, admin, month, selected, ready, name });
  }
  if (b.op === 'upload' && !admin) {
    if (!ready) return reply(503, 'catalog');
    const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    const subject = clean(b.subject), title = clean(b.title);
    if (!['test','yazili'].includes(b.type) || !subject || !title || subject.length > 100 || title.length > 140 ||
        typeof b.pdf !== 'string' || !b.pdf.length || b.pdf.length > 4194304) return reply(400, 'invalid');
    const bytes = Buffer.from(b.pdf, 'base64');
    let file;
    try { file = await db.fingerprint(bytes); } catch { return reply(400, 'pdf'); }
    if (index.keys.includes(file.id) || index.keys.includes(file.raw) || await db.find(file.id)) return reply(409, 'duplicate');
    const config = storage(env, account.bucket);
    // Use a distinct object per attempt so losing a race cannot overwrite or delete the winner.
    const key = name + '/' + b.type + '/' + month + '/' + randomUUID() + '.pdf';
    await db.put(key, bytes, config);
    try {
      await db.reserve(file.id, { owner: name, month, ownerMonth: name + '/' + month, type: b.type,
        subject, title, pages: file.pages, raw: file.raw, key, bucket: account.bucket,
        date: now.toISOString(), cents: rates[b.type], state: 'pending' });
    } catch (err) {
      // Ambiguous network failures may have committed. Only remove a proven loser.
      if (err.code !== 'exists') throw err;
      await db.remove(key, config);
      return reply(409, 'duplicate');
    }
    return ok({ state: 'pending' });
  }
  if (!admin || typeof b.id !== 'string' || !/^[a-f0-9]{64}$/.test(b.id)) return reply(403, 'denied');
  const item = await db.find(b.id);
  if (!item) return reply(404, 'missing');
  const d = item.data;
  if (b.op === 'open') {
    const config = r2Config(storage(env, d.bucket));
    return ok({ url: presignUrl({ ...config, method: 'GET', path: '/' + d.bucket + '/' + d.key, expires: 90 }) });
  }
  const permitted = d.state === 'pending' ? ['approved', 'rejected'] : d.state === 'approved' ? ['paid'] : [];
  if (b.op !== 'review' || !permitted.includes(b.state)) return reply(409, 'changed');
  if (b.state === 'approved') {
    if (!ready) return reply(503, 'catalog');
    if (index.keys.includes(b.id) || index.keys.includes(d.raw)) return reply(409, 'duplicate');
  }
  try {
    await db.update(b.id, { state: b.state, [b.state + 'At']: now.toISOString(), [b.state + 'By']: name }, item.updateTime);
  } catch (err) {
    if (err.code === 'conflict') return reply(409, 'changed');
    throw err;
  }
  return ok({ state: b.state });
}
