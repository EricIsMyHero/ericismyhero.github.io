// Imported only by the aquarium and the economy simulator. Keep the compiled
// module, not the large scratch memory used once to paint the water.
async function compile() {
  if (typeof WebAssembly === 'undefined' || import.meta.url.startsWith('file:')) return null;
  try {
    const response = await fetch(new URL('./simulation.wasm', import.meta.url), {
      signal: AbortSignal.timeout(1200)
    });
    if (response.ok) return await WebAssembly.compile(await response.arrayBuffer());
  } catch { /* Older WebViews and offline cache misses use the JS models. */ }
  return null;
}
const module = await compile();

export function simulation() {
  if (!module) return null;
  try {
    const {exports: api} = new WebAssembly.Instance(module);
    if (api.memory && api.quote && api.sale && api.caustics) return api;
  } catch { /* A failed instantiation must not prevent study or play. */ }
  return null;
}
