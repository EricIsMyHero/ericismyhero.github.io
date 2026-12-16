# Elektron-Test — Rust / WebAssembly pilot

Keep PDF.js, radio/image markers, the existing question parser, caching and scoring.
Only pass coordinates to a local Rust module. Compare the ordered lines and parsed
answers against the current JS path before considering broad rollout.

1. Exercise the current layout on a two-column fixture and a real radio-button
   export. Add regression checks for ties, whitespace, invalid geometry and
   disabled/unavailable WebAssembly.
2. Build a bounded, dependency-free Rust layout kernel for wasm32-unknown-unknown.
   Test exact line parity with scripts/pdf-loader.js, including randomized pages.
3. Wire the optional path into marked PDF extraction. Keep JS available on the
   same page if loading, validation or execution fails. Preserve cache behavior.
4. Measure both paths with the same input, including the JS/WASM boundary.
   Report startup, memory and responsiveness separately from throughput.
   Re-run the existing PDF and question tests and check the site build.
   Keep the pilot opt-in pending real device evidence.
