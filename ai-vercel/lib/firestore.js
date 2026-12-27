// lib/firestore.js
// Firestore REST (service account) — yalnız server tərəfdə, ödəniş qeydləri və push abunəçiləri üçün.
// Brauzer bu kolleksiyalara birbaşa yazmır; qaydalar üçün PAYMENTS-SETUP.md və PUSH-SETUP.md-ə bax.
import crypto from 'node:crypto';

// Eyni access token həm Firestore-a (datastore), həm də FCM push göndərişinə (firebase.messaging) yarayır.
const SCOPE = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging';
let _tok = { value: null, exp: 0 };

export function serviceAccount(env = process.env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT təyin edilməyib');
  return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
}

export async function getAccessToken(env = process.env) {
  const now = Math.floor(Date.now() / 1000);
  if (_tok.value && _tok.exp - 120 > now) return _tok.value;

  const sa = serviceAccount(env);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email, sub: sa.client_email,
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600, scope: SCOPE,
  })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${sig}`,
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw new Error('Firebase token alınmadı');
  _tok = { value: data.access_token, exp: now + (data.expires_in || 3600) };
  return _tok.value;
}
export function _resetTokenCache() { _tok = { value: null, exp: 0 }; }

// ── Dəyər çevirmələri ─────────────────────────────────────────
// Dəstəklənir: null, string, boolean, rəqəm, Date, massiv, sadə obyekt (map). Massiv və obyekt iç-içə ola bilər.
export function toValue(v) {
  if (v === null)                  return { nullValue: null };
  if (v instanceof Date)           return { timestampValue: v.toISOString() };
  if (typeof v === 'string')       return { stringValue: v };
  if (typeof v === 'boolean')      return { booleanValue: v };
  if (typeof v === 'number')       return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v))            return { arrayValue: v.length ? { values: v.map(toValue) } : {} };
  if (v && typeof v === 'object')  return { mapValue: { fields: toFields(v) } };
  throw new Error('Dəstəklənməyən sahə növü');
}
export function toFields(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    try { out[k] = toValue(v); } catch (e) { throw new Error('Dəstəklənməyən sahə növü: ' + k); }
  }
  return out;
}
export function fromValue(f) {
  if (f.stringValue !== undefined)         return f.stringValue;
  if (f.integerValue !== undefined)        return parseInt(f.integerValue, 10);
  if (f.doubleValue !== undefined)         return parseFloat(f.doubleValue);
  if (f.booleanValue !== undefined)        return f.booleanValue;
  if (f.timestampValue !== undefined)      return f.timestampValue;
  if (f.arrayValue !== undefined)          return (f.arrayValue.values || []).map(fromValue);
  if (f.mapValue !== undefined)            return fromFields(f.mapValue.fields);
  return null;
}
export function fromFields(fields) {
  const out = {};
  for (const [k, f] of Object.entries(fields || {})) out[k] = fromValue(f);
  return out;
}

function base(env) {
  const pid = serviceAccount(env).project_id;
  return `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents`;
}
async function authed(env, init = {}) {
  const token = await getAccessToken(env);
  return { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
}
function docResult(json) {
  const id = json.name.split('/').pop();
  return { id, path: json.name.split('/documents/')[1], data: fromFields(json.fields), updateTime: json.updateTime };
}

/** Sənədi oxu → { id, data, updateTime } | null */
export async function getDoc(path, env = process.env, mask = []) {
  const query = new URLSearchParams();
  for (const field of mask) query.append('mask.fieldPaths', field);
  const url = `${base(env)}/${path}` + (mask.length ? '?' + query : '');
  const res = await fetch(url, await authed(env));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore oxuma xətası: ${res.status}`);
  return docResult(await res.json());
}

/** Yeni sənəd yarat (id artıq varsa → 'exists' xətası) */
export async function createDoc(collection, id, data, env = process.env) {
  const url = `${base(env)}/${collection}?documentId=${encodeURIComponent(id)}`;
  const res = await fetch(url, await authed(env, { method: 'POST', body: JSON.stringify({ fields: toFields(data) }) }));
  if (res.status === 409) { const e = new Error('exists'); e.code = 'exists'; throw e; }
  if (!res.ok) throw new Error(`Firestore yazma xətası: ${res.status}`);
  return docResult(await res.json());
}

/** Sahələri yenilə. opts.ifUpdateTime verilibsə — yalnız sənəd dəyişməyibsə (yarış qorunması). */
export async function patchDoc(path, data, { ifUpdateTime } = {}, env = process.env) {
  const params = Object.keys(data).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`);
  // Precondition yalnız biri ola bilər: updateTime (yarış qorunması) və ya exists
  if (ifUpdateTime) params.push(`currentDocument.updateTime=${encodeURIComponent(ifUpdateTime)}`);
  else params.push('currentDocument.exists=true');
  const res = await fetch(`${base(env)}/${path}?${params.join('&')}`, await authed(env, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) }));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const st = body && body.error && body.error.status;
    // updateTime uyğunsuzluğu (FAILED_PRECONDITION / ABORTED) və ya sənəd yoxdur (NOT_FOUND) → başqa sorğu artıq dəyişib
    if (['FAILED_PRECONDITION', 'ABORTED', 'NOT_FOUND'].includes(st) || res.status === 409 || res.status === 412) {
      const e = new Error('conflict'); e.code = 'conflict'; e.status = res.status; throw e;
    }
    throw new Error(`Firestore yeniləmə xətası: ${res.status}`);
  }
  return docResult(await res.json());
}

/**
 * Atomik yeniləmə (documents:commit): `data` sahələri yazılır, `increments` ({sahə: n}) artırılır, `serverTimes` sahələri server vaxtına qoyulur.
 * Sənəd yoxdursa xəta ('not_found'). `data` boş ola bilməz (boş updateMask bütün sənədi əvəz edə bilərdi).
 */
export async function commitUpdate(path, data, { increments = {}, serverTimes = [] } = {}, env = process.env) {
  const keys = Object.keys(data).filter(k => data[k] !== undefined);
  if (!keys.length) throw new Error('commitUpdate: ən azı bir sahə lazımdır');
  const pid = serviceAccount(env).project_id;
  const write = {
    update: { name: `projects/${pid}/databases/(default)/documents/${path}`, fields: toFields(data) },
    updateMask: { fieldPaths: keys },
    currentDocument: { exists: true },
    updateTransforms: [
      ...Object.entries(increments).map(([fieldPath, n]) => ({ fieldPath, increment: { integerValue: String(n) } })),
      ...serverTimes.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })),
    ],
  };
  const res = await fetch(`${base(env)}:commit`, await authed(env, { method: 'POST', body: JSON.stringify({ writes: [write] }) }));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if ((body && body.error && body.error.status) === 'NOT_FOUND' || res.status === 404) { const e = new Error('not_found'); e.code = 'not_found'; throw e; }
    throw new Error(`Firestore commit xətası: ${res.status}`);
  }
  return true;
}

/** structuredQuery → [{ id, data }] */
export async function runQuery(structuredQuery, env = process.env, parent = '') {
  const endpoint = base(env) + (parent ? '/' + parent : '');
  const res = await fetch(`${endpoint}:runQuery`, await authed(env, { method: 'POST', body: JSON.stringify({ structuredQuery }) }));
  if (!res.ok) throw new Error(`Firestore sorğu xətası: ${res.status}`);
  const rows = await res.json();
  return rows.filter(r => r.document).map(r => docResult(r.document));
}

/** Sənədi tam əvəz et; yoxdursa yarat (upsert). */
export async function setDoc(path, data, env = process.env) {
  const res = await fetch(`${base(env)}/${path}`, await authed(env, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) }));
  if (!res.ok) throw new Error(`Firestore yazma xətası: ${res.status}`);
  return docResult(await res.json());
}

/** Sənədi sil (olmayan sənəd xəta sayılmır). */
export async function deleteDoc(path, env = process.env) {
  const res = await fetch(`${base(env)}/${path}`, await authed(env, { method: 'DELETE' }));
  if (!res.ok && res.status !== 404) throw new Error(`Firestore silmə xətası: ${res.status}`);
  return true;
}

/** Kolleksiyanı səhifə-səhifə oxu → { docs: [{ id, data }], nextPageToken } */
export async function listDocs(collection, { pageSize = 300, pageToken, showMissing = false } = {}, env = process.env) {
  const q = new URLSearchParams({ pageSize: String(pageSize) });
  if (pageToken) q.set('pageToken', pageToken);
  if (showMissing) q.set('showMissing', 'true');
  const res = await fetch(`${base(env)}/${collection}?${q}`, await authed(env));
  if (!res.ok) throw new Error(`Firestore siyahı xətası: ${res.status}`);
  const json = await res.json();
  return { docs: (json.documents || []).map(docResult), nextPageToken: json.nextPageToken || null };
}

export async function listCollections(path, env = process.env) {
  const ids = []; let pageToken;
  do {
    const res = await fetch(`${base(env)}/${path}:listCollectionIds`, await authed(env, {
      method: 'POST', body: JSON.stringify({ pageSize: 100, ...(pageToken ? { pageToken } : {}) }),
    }));
    if (!res.ok) throw new Error(`Firestore collections: ${res.status}`);
    const json = await res.json(); ids.push(...(json.collectionIds || [])); pageToken = json.nextPageToken;
  } while (pageToken);
  return ids;
}

// Preserve an anonymous rating and its aggregate, atomically removing the UID-keyed vote.
export async function anonymizeVote(doc, env = process.env) {
  const prefix = `projects/${serviceAccount(env).project_id}/databases/(default)/documents/`;
  const target = doc.path.replace(/[^/]+$/, 'deleted-' + crypto.randomUUID());
  const res = await fetch(`${base(env)}:commit`, await authed(env, { method: 'POST', body: JSON.stringify({ writes: [
    { update: { name: prefix + target, fields: toFields({ stars: doc.data.stars || 0 }) }, currentDocument: { exists: false } },
    { delete: prefix + doc.path, currentDocument: { updateTime: doc.updateTime } },
  ] }) }));
  if (!res.ok) throw new Error(`Firestore anonymous rating: ${res.status}`);
}

// A privacy change must reach every leaderboard together, including concurrent first scores.
export async function commitPatches(patches, env = process.env) {
  const pid = serviceAccount(env).project_id;
  const writes = patches.map(({ path, data, updateTime }) => ({
    update: { name: 'projects/' + pid + '/databases/(default)/documents/' + path, fields: toFields(data) },
    updateMask: { fieldPaths: Object.keys(data) },
    currentDocument: updateTime ? { updateTime } : { exists: false }
  }));
  const res = await fetch(base(env) + ':commit', await authed(env, { method: 'POST', body: JSON.stringify({ writes }) }));
  if (!res.ok) throw new Error('Firestore batch failed: ' + res.status);
}

// Count scored multiple-choice and written results without fetching answers.
export async function countScoredTests(uid, env = process.env) {
  const query = {
    structuredQuery: {
      from: [{collectionId:'quiz_results'}],
      where: {fieldFilter:{field:{fieldPath:'score'}, op:'GREATER_THAN_OR_EQUAL', value:{integerValue:'0'}}}
    },
    aggregations: [{alias:'completed',count:{}}]
  };
  const res = await fetch(base(env) + '/users/' + encodeURIComponent(uid) + ':runAggregationQuery',
    await authed(env, {method:'POST', body:JSON.stringify({structuredAggregationQuery:query})}));
  if (!res.ok) throw new Error('quiz_count_unavailable');
  const rows = await res.json();
  const count = Number(rows.find(row=>row.result)?.result.aggregateFields?.completed?.integerValue);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('invalid_quiz_count');
  return count;
}

// A single atomic write per observation. The update mask preserves counters
// from concurrent requests and allows the first event to create the day.
export async function incrementMetric(path, field, signal, env = process.env) {
  const name = 'projects/' + serviceAccount(env).project_id + '/databases/(default)/documents/' + path;
  const write = {
    update: { name, fields: toFields({ version: 1 }) },
    updateMask: { fieldPaths: ['version'] },
    updateTransforms: [
      { fieldPath: field, increment: { integerValue: '1' } },
      { fieldPath: field + 'At', setToServerValue: 'REQUEST_TIME' }
    ]
  };
  const res = await fetch(base(env) + ':commit', await authed(env, {
    method: 'POST', signal, body: JSON.stringify({ writes: [write] })
  }));
  if (!res.ok) throw new Error('metric_write_failed');
}
