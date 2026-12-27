// Load once on a relevant screen. A failed fetch leaves the JS paths active.
(() => {
  let pending;
  window.loadStudyKernel = () => pending ??= load();
  async function load() {
    try {
      if (typeof WebAssembly === 'undefined') return;
      const response = await fetch('/scripts/study.wasm', {signal: AbortSignal.timeout(1200)});
      if (!response.ok) return;
      const {instance: {exports: api}} = await WebAssembly.instantiate(await response.arrayBuffer());
      const required = ['buffer','gpa','forest','plot','atlas','ring','tower','swim','spine'];
      if (!required.every(key => typeof api[key] === 'function')) return;
      // Fixed storage. Each operation reads its numeric output before yielding.
      const buf = new Float64Array(api.memory.buffer, api.buffer(), 4096);
      window.UNECStudyKernel = {api, buf};
      return window.UNECStudyKernel;
    } catch { return; }
  }
  window.addEventListener('unec:routechange', ({detail:r}) => {
    if (['tests','gpa','aquarium','forest','atlas'].includes(r.tab) ||
        (r.tab === 'games' && ['ring-escape','tower-descent'].includes(r.view))) {
      window.loadStudyKernel();
    }
  });
  window.addEventListener('unec:ownerchange', () => window.UNECStudyKernel?.buf.fill(0));
})();
