From @wllama/wllama 2.3.7 (MIT), npm package esm/index.min.js and
esm/single-thread/wllama.wasm. The JS build uses globalThis.location.href
in place of document.baseURI for dedicated workers and omits the source map.
Only the single-thread CPU backend is included. Model weights are downloaded
separately on request from bartowski/Qwen2.5-0.5B-Instruct-GGUF.
