import {dayKey} from './ai.js';
import {incrementMetric} from './firestore.js';

// Only these fixed counter names may be stored. No request, response,
// exception text, user identifier or file metadata belongs in this collection.
const fields = {
  ai: ['ok', 'quota', 'fast', 'upstreamLimit', 'provider', 'failed'],
  pdf: ['ok', 'quota', 'invalid', 'large', 'empty', 'busy', 'failed'],
  study: ['failed']
};
const path = day => 'service_metrics/' + day;

export function metric(service, status, error) {
  if (!Object.hasOwn(fields, service)) return null;
  if (service === 'ai' && status === 502 && error === 'provider_limit') return 'ai_upstreamLimit';
  if (status >= 500) return service === 'ai' && error === 'provider_unavailable'
    ? 'ai_provider' : service + '_failed';
  if (service === 'study') return null;
  if (status === 200) return service + '_ok';
  if (service === 'ai') {
    if (status !== 429) return null;
    return error === 'quota_exceeded' ? 'ai_quota' : error === 'too_fast' ? 'ai_fast' : null;
  }
  switch (error) {
    case 'pdf_quota': return 'pdf_quota';
    case 'pdf_no_questions': return 'pdf_empty';
    case 'pdf_too_large':
    case 'pdf_question_bank_too_large': return 'pdf_large';
    case 'invalid_pdf': return 'pdf_invalid';
    case 'pdf_busy': return 'pdf_busy';
    default: return null;
  }
}

export async function observe(service, status, error, write = incrementMetric, now = new Date()) {
  const field = metric(service, status, error);
  if (!field) return;
  const signal = AbortSignal.timeout(500);
  try {
    await Promise.race([
      write(path(dayKey(now)), field, signal),
      new Promise(resolve => signal.addEventListener('abort', resolve, {once:true}))
    ]);
  } catch {
    // A telemetry outage must not invalidate an answer, retry a PDF or charge quota again.
    console.warn('[monitor] counter unavailable');
  }
}

export async function monitoring(db, now) {
  const day = dayKey(now);
  try {
    const row = (await db.getDoc(path(day)))?.data;
    const result = {day, observed: !!row};
    for (const [service, outcomes] of Object.entries(fields)) {
      const counts = {};
      let lastAt = null, lastError = null;
      for (const outcome of outcomes) {
        const key = service + '_' + outcome, count = row?.[key];
        counts[outcome] = Number.isSafeInteger(count) && count > 0 ? count : 0;
        const at = Date.parse(row?.[key + 'At']);
        if (!counts[outcome] || !Number.isFinite(at)) continue;
        if (['failed','provider','upstreamLimit'].includes(outcome)) lastError = Math.max(lastError, at);
        if (outcome === 'ok') lastAt = at;
      }
      result[service] = {counts, lastSuccess:lastAt, lastError};
    }
    return result;
  } catch { return {day, unavailable:true}; }
}
