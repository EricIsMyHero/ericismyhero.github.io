// The catalogue sets the route. A result from any island can open that island early.
export function journey(subjects, results, kernel = globalThis.UNECStudyKernel) {
  const islands = subjects.map(name => ({name, count: 0, best: null, open: false, remaining: 0}));
  const byName = new Map(islands.map(i => [i.name, i]));
  let attempts = 0;
  for (const {subject, personal, incomplete, score, total} of results) {
    const island = byName.get(subject);
    if (!island || personal || incomplete || !Number.isFinite(score) || !Number.isFinite(total)
        || total <= 0 || score < 0 || score > total) continue;
    island.count++;
    island.best = Math.max(island.best ?? 0, Math.round(score / total * 100));
    attempts++;
  }
  if (kernel && islands.length <= kernel.buf.length) {
    for (const [n, island] of islands.entries()) kernel.buf[n] = island.count;
    const opened = kernel.api.atlas(islands.length, attempts);
    for (const [n, island] of islands.entries()) {
      island.remaining = kernel.buf[n];
      island.open = island.remaining === 0;
    }
    return {islands, opened, attempts};
  }
  const opened = Math.min(islands.length, attempts + 1);
  // Reserve slots for the starting island and all subjects already practised.
  let slots = opened - islands.filter((i, n) => i.count || n === 0).length;
  let remaining = 0;
  for (const [n, island] of islands.entries()) {
    if (island.count || n === 0) island.open = true;
    else if (slots > 0) {
      island.open = true;
      slots--;
    } else island.remaining = ++remaining;
  }
  return {islands, opened, attempts};
}
