// One compiled module, independent indexes for the two static catalogues.
(function (U) {
  'use strict';
  let compiled;
  async function compile() {
    const response = await fetch('/scripts/search.wasm');
    if (!response.ok) throw new Error('search_unavailable');
    return WebAssembly.compile(await response.arrayBuffer());
  }

  async function build(texts) {
    if (!texts.length || texts.length > 4096 || typeof WebAssembly === 'undefined') return null;
    const wasm = new WebAssembly.Instance(await (compiled ||= compile())).exports;
    const capacity = Math.max(256, ...texts.map(s => s.length));
    const ptr = wasm.init(texts.length, capacity);
    if (!ptr) return null;
    const input = new Uint16Array(wasm.memory.buffer, ptr, capacity);
    function write(text) {
      for (let i = 0; i < text.length; i++) input[i] = text.charCodeAt(i);
    }
    texts.forEach((text, i) => {
      write(text);
      wasm.add(i, text.length);
    });
    const mask = new Uint32Array(wasm.memory.buffer, wasm.begin(), Math.ceil(texts.length / 32));
    return terms => {
      wasm.begin();
      for (const term of terms) {
        if (term.length < 3 || term.length > capacity) continue;
        write(term);
        wasm.narrow(term.length);
      }
      return mask;
    };
  }

  U.createSearchIndex = function (rows, normalize) {
    const texts = rows.map(normalize);
    let candidates;
    const ready = build(texts).then(run => { candidates = run; return !!run; }, () => false);
    function find(terms) {
      let mask;
      if (candidates) {
        try { mask = candidates(terms); } catch { candidates = null; }
      }
      return rows.filter((_, i) => {
        if (mask && !(mask[i >>> 5] & (1 << (i & 31)))) return false;
        return terms.every(term => texts[i].includes(term));
      });
    }
    return { find, ready };
  };
})(window.UNEC);
