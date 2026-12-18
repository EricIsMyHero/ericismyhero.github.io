"""Compare warmed JS and Rust/WASM searches over the site's current material catalogue."""
from pathlib import Path
from shutil import which
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def serve(route):
    url = urlsplit(route.request.url)
    path = (ROOT / (unquote(url.path).lstrip('/') or 'index.html')).resolve()
    if url.hostname != 'localhost' or ROOT not in path.parents or not path.is_file():
        return route.abort()
    route.fulfill(path=path)


RUN = """async () => {
  const rows = UNEC.getIndex();
  const native = window.WebAssembly;
  let js;
  try {
    window.WebAssembly = undefined;
    js = UNEC.createSearchIndex(rows, row => row.search);
  } finally {
    window.WebAssembly = native;
  }
  const wasm = UNEC.createSearchIndex(rows, row => row.search);
  if (await js.ready || !await wasm.ready) throw Error('Unexpected search engine');
  const queries = ['iqtisadiyyat', 'maliyyə', 'az', 'azərbaycan iqtisadiyyatı', 'statistika',
    'elektron test', 'menecment', 'audit', 'ikt', 'marketinq'].map(q => UNEC.normAz(q).split(' '));
  for (const terms of queries) {
    const a = js.find(terms), b = wasm.find(terms);
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) throw Error('Mismatch: ' + terms);
  }
  const times = { js: [], wasm: [] };
  let hits = 0;
  // Alternate order, discarding two warm-up rounds.
  for (let i = -2; i < 9; i++) {
    for (const index of i % 2 ? [wasm, js] : [js, wasm]) {
      const start = performance.now();
      for (let repeat = 0; repeat < 100; repeat++) {
        for (const terms of queries) hits += index.find(terms).length;
      }
      const elapsed = performance.now() - start;
      if (i >= 0) times[index === js ? 'js' : 'wasm'].push(+elapsed.toFixed(2));
    }
  }
  const median = a => a.toSorted((a, b) => a - b)[4];
  return { rows: rows.length, hits, queriesPerRound: queries.length * 100,
    jsMs: median(times.js), wasmMs: median(times.wasm), times };
}"""


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True,
                                has_touch=True, service_workers='block', reduced_motion='reduce')
        page.route('**/*', serve)
        page.goto('http://localhost/?splash=off#/home')
        print('Chromium', browser.version, page.evaluate(RUN))
        browser.close()
