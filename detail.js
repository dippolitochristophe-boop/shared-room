// Second, strict check: the same details (corners, letters, edges) in the same arrangement.
const Detail = (() => {
  const N = 256, CELL = 16, PER_CELL = 2, WORDS = 8, REACH = 13;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let seed = 77;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const near = () => Math.round((rnd() + rnd() + rnd() - 1.5) / 1.5 * REACH);
  const PAIRS = Int8Array.from({ length: WORDS * 32 * 4 }, near); // always the same: kept places stay readable

  function blur(src, r) {
    const tmp = new Float32Array(N * N), out = new Float32Array(N * N), w = 2 * r + 1;
    for (let y = 0; y < N; y++) for (let x = r, s = null; x < N - r; x++) {
      if (s === null) { s = 0; for (let i = -r; i <= r; i++) s += src[y * N + x + i]; } else s += src[y * N + x + r] - src[y * N + x - r - 1];
      tmp[y * N + x] = s / w;
    }
    for (let x = 0; x < N; x++) for (let y = r, s = null; y < N - r; y++) {
      if (s === null) { s = 0; for (let i = -r; i <= r; i++) s += tmp[(y + i) * N + x]; } else s += tmp[(y + r) * N + x] - tmp[(y - r - 1) * N + x];
      out[y * N + x] = s / w;
    }
    return out;
  }

  // The strongest corners, spread over the picture: {n, xy, bits}
  function read(source, sx, sy, side) {
    ctx.drawImage(source, sx, sy, side, side, 0, 0, N, N);
    const rgba = ctx.getImageData(0, 0, N, N).data, grey = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) grey[i] = rgba[i * 4] * .3 + rgba[i * 4 + 1] * .59 + rgba[i * 4 + 2] * .11;
    const g = blur(grey, 1), xx = new Float32Array(N * N), yy = new Float32Array(N * N), xy = new Float32Array(N * N);
    for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
      const i = y * N + x, dx = g[i + 1] - g[i - 1], dy = g[i + N] - g[i - N];
      xx[i] = dx * dx; yy[i] = dy * dy; xy[i] = dx * dy;
    }
    const a = blur(xx, 2), b = blur(yy, 2), c = blur(xy, 2), force = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) force[i] = (a[i] + b[i]) / 2 - Math.sqrt(((a[i] - b[i]) / 2) ** 2 + c[i] * c[i]);
    const edge = REACH + 3, points = [];
    for (let cy = edge; cy < N - edge; cy += CELL) for (let cx = edge; cx < N - edge; cx += CELL) {
      const cell = [];
      for (let y = cy; y < Math.min(cy + CELL, N - edge); y++) for (let x = cx; x < Math.min(cx + CELL, N - edge); x++) {
        const i = y * N + x, f = force[i];
        if (f > 12 && f >= force[i - 1] && f > force[i + 1] && f >= force[i - N] && f > force[i + N]) cell.push([f, x, y]);
      }
      points.push(...cell.sort((p, q) => q[0] - p[0]).slice(0, PER_CELL));
    }
    const s = blur(grey, 2), bits = new Uint32Array(points.length * WORDS), at = new Uint8Array(points.length * 2);
    points.forEach(([, x, y], n) => {
      at[n * 2] = x; at[n * 2 + 1] = y;
      for (let k = 0; k < WORDS * 32; k++) {
        const j = k * 4;
        if (s[(y + PAIRS[j + 1]) * N + x + PAIRS[j]] < s[(y + PAIRS[j + 3]) * N + x + PAIRS[j + 2]]) bits[n * WORDS + (k >> 5)] |= 1 << (k & 31);
      }
    });
    return { n: points.length, xy: at, bits };
  }

  const count = v => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return (v + (v >>> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24; };

  // How many details agree on one same move (shift, zoom, slight turn) from picture p to picture q, and that move
  function agree(p, q) {
    const pairs = [];
    for (let i = 0; i < p.n; i++) {
      let best = 999, second = 999, at = -1;
      for (let j = 0; j < q.n; j++) {
        let d = 0;
        for (let w = 0; w < WORDS && d < second; w++) d += count(p.bits[i * WORDS + w] ^ q.bits[j * WORDS + w]);
        if (d < best) { second = best; best = d; at = j; } else if (d < second) second = d;
      }
      if (best < 70 && best < second * .85) pairs.push([p.xy[i * 2], p.xy[i * 2 + 1], q.xy[at * 2], q.xy[at * 2 + 1]]);
    }
    const m = pairs.length, tries = m > 3 ? 240 : 0;
    let top = { n: 0 };
    for (let t = 0; t < tries; t++) {
      const i = t % m, u = pairs[i], v = pairs[(i + 1 + (t * 7919 + i * 31) % (m - 1)) % m], dx = v[0] - u[0], dy = v[1] - u[1], l = dx * dx + dy * dy;
      if (l < 400) continue;
      const ex = v[2] - u[2], ey = v[3] - u[3], c = (dx * ex + dy * ey) / l, s = (dx * ey - dy * ex) / l, zoom = Math.hypot(c, s);
      if (zoom < .5 || zoom > 2 || Math.abs(s) > .5 * zoom) continue;
      const fits = w => { const x = w[0] - u[0], y = w[1] - u[1]; return (u[2] + c * x - s * y - w[2]) ** 2 + (u[3] + s * x + c * y - w[3]) ** 2 < 81; };
      let n = 0;
      for (const w of pairs) if (fits(w)) n++;
      if (n <= top.n) continue;
      const size = new Set(pairs.filter(fits).map(w => w[2] << 8 | w[3])).size; // one detail counts once
      if (size > top.n) top = { n: size, u, c, s };
    }
    return top;
  }

  // Where a point of the kept picture q (its middle if not said) is in the picture p, from 0 to 1, and how much bigger it looks there
  function middle({ u, c, s }, point = { x: .5, y: .5 }) {
    const l = c * c + s * s, x = N * point.x - u[2], y = N * point.y - u[3];
    return { x: (u[0] + (c * x + s * y) / l) / N, y: (u[1] + (c * y - s * x) / l) / N, zoom: 1 / Math.sqrt(l) };
  }

  const ENOUGH = 10; // measured on real rooms: fewer lets look-alikes through
  const text = a => { let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const pack = d => [text(d.xy), text(new Uint8Array(d.bits.buffer))];
  const unpack = ([xy, bits]) => { const at = bytes(xy); return { n: at.length / 2, xy: at, bits: new Uint32Array(bytes(bits).buffer) }; };
  return { read, agree, middle, pack, unpack, ENOUGH };
})();
