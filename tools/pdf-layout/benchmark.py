"""Compare the two in-browser PDF paths with local files, using headless Chromium."""
import argparse
import json
from pathlib import Path
import shutil
from statistics import median
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]

RUN = r"""async useWasm => {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
  const data = await (await fetch('/sample.pdf')).arrayBuffer();
  if (!useWasm) window._loadPdfLayout = async () => null;
  const rebuild = _rebuildPageLines, rust = _wasmPageLines;
  let layoutMs = 0, wasmPages = 0, wasmBytes = 0;
  const base = performance.memory.usedJSHeapSize;
  let peak = base;
  window._wasmPageLines = (items, width, wasm) => {
    const lines = rust(items, width, wasm);
    if (lines) wasmPages++;
    wasmBytes = wasm.memory.buffer.byteLength;
    return lines;
  };
  window._rebuildPageLines = (...args) => {
    const start = performance.now();
    const lines = rebuild(...args);
    layoutMs += performance.now() - start;
    peak = Math.max(peak, performance.memory.usedJSHeapSize);
    return lines;
  };
  const tasks = [];
  const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()));
  observer.observe({entryTypes: ['longtask']});
  const start = performance.now();
  const task = pdfjsLib.getDocument({data, isEvalSupported: false});
  const doc = await task.promise;
  const text = await _pdfToText(doc, true);
  const result = UNECTestBank.parse(text);
  await task.destroy();
  const totalMs = performance.now() - start;
  await new Promise(resolve => setTimeout(resolve, 50));
  tasks.push(...observer.takeRecords());
  observer.disconnect();
  const bytes = new TextEncoder().encode(JSON.stringify([text, result]));
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  return {hash, pages: doc.numPages, accepted: result.questions.length, rejected: result.stats.rejected,
    totalMs, layoutMs, wasmPages, wasmKiB: wasmBytes / 1024, heapDeltaMiB: (peak - base) / 1048576,
    longTasks: tasks.length, longestTaskMs: Math.max(0, ...tasks.map(t => t.duration))};
}"""


def measure(browser, args, pdf, wasm):
    files = {"/sample.pdf": pdf, "/pdf.min.js": args.pdfjs / "pdf.min.js",
             "/pdf.worker.min.js": args.pdfjs / "pdf.worker.min.js"}
    for name in ["test-bank.js", "pdf-loader.js", "pdf-layout.wasm"]:
        files["/scripts/" + name] = ROOT / "scripts" / name

    def serve(route):
        path = urlsplit(route.request.url).path
        if path == "/":
            route.fulfill(content_type="text/html", body='<meta charset="utf-8">')
        elif path in files:
            route.fulfill(path=files[path])
        else:
            route.abort()

    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page.route("**/*", serve)
    page.goto("http://localhost/")
    for script in ["/pdf.min.js", "/scripts/test-bank.js", "/scripts/pdf-loader.js"]:
        page.add_script_tag(url=script)
    session = page.context.new_cdp_session(page)
    session.send("Emulation.setCPUThrottlingRate", {"rate": args.cpu})
    result = page.evaluate(RUN, wasm)
    page.close()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="+")
    parser.add_argument("--pdfjs", type=Path, required=True, help="Directory with the two PDF.js 3.11.174 bundles")
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--cpu", type=int, default=1, help="CPU slowdown factor")
    args = parser.parse_args()
    if args.runs < 1 or args.cpu < 1:
        parser.error("runs and cpu must be positive")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"),
                                             args=["--enable-precise-memory-info"])
        print(f"Chromium {browser.version}, {args.cpu}x CPU slowdown, medians of {args.runs} runs", flush=True)
        for pdf in args.files:
            samples = {"JS": [], "WASM": []}
            hashes = set()
            for i in range(args.runs):
                for mode in (["WASM", "JS"] if i % 2 else ["JS", "WASM"]):
                    result = measure(browser, args, pdf, mode == "WASM")
                    hashes.add(tuple(result.pop("hash")))
                    if len(hashes) > 1:
                        raise ValueError(f"{pdf}: text or parser results differ")
                    if mode == "WASM" and not result["wasmPages"]:
                        raise ValueError(f"{pdf}: no pages processed with WASM")
                    samples[mode].append(result)
            for mode, rows in samples.items():
                metrics = {k: round(median(row[k] for row in rows), 2) for k in rows[0]}
                print(pdf.name, mode, json.dumps(metrics), flush=True)
        browser.close()


if __name__ == "__main__":
    main()
