// Semester Defense visual effects. Keep Three.js resources out of WASM.
(function () {
  'use strict';
  const capacity = 460, stride = 10;
  function create() {
    const sprites = [];
    let motion = new Float64Array(capacity * stride), wasm;
    const ready = (async () => {
      try {
        if (typeof WebAssembly === 'undefined') return false;
        const response = await fetch('/scripts/particles.wasm');
        if (!response.ok) return false;
        const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
        const api = instance.exports;
        const ptr = api.buffer();
        const shared = new Float64Array(api.memory.buffer, ptr, motion.length);
        // Preserve any particles already moving when the download finishes.
        shared.set(motion);
        motion = shared;
        wasm = api;
        return true;
      } catch { return false; }
    })();

    function push(p) {
      if (sprites.length >= capacity) return;
      motion.set([p.x,p.y,p.z,p.vx,p.vy,p.vz,p.age,p.life,p.g,sprites.length], sprites.length * stride);
      sprites.push(p);
    }

    function advanceJS(dt) {
      const m = motion;
      let live = 0;
      for (let i = 0; i < sprites.length; i++) {
        const j = i * stride;
        m[j+6] += dt;
        if (m[j+6] >= m[j+7]) continue;
        m[j] += m[j+3] * dt;
        m[j+1] += m[j+4] * dt;
        m[j+2] += m[j+5] * dt;
        m[j+4] -= m[j+8] * dt;
        if (m[j+1] < .2 && m[j+8] > 0) {
          m[j+1] = .2;
          m[j+4] = Math.max(.12,-m[j+4]*.33);
          m[j+3] *= .68;
          m[j+5] *= .68;
        }
        m[j+9] = i;
        if (live !== i) m.copyWithin(live * stride, j, j + stride);
        live++;
      }
      return live;
    }

    function advance(dt) {
      if (!sprites.length) return;
      let live;
      if (wasm) {
        try { live = wasm.advance(sprites.length, dt); } catch { wasm = null; }
      }
      if (!wasm) live = advanceJS(dt);
      if (live === sprites.length) return;
      // Compaction preserves order. Each survivor references its old sprite.
      for (let i = 0; i < live; i++) sprites[i] = sprites[motion[i * stride + 9]];
      sprites.length = live;
    }
    return { sprites, stride, get motion() { return motion; }, ready, push, advance, reset() { sprites.length = 0; } };
  }
  window.UNECParticles = { create, capacity };
})();
