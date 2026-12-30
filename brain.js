// Recognises taught places from pictures. Everything runs on the phone: no picture is sent anywhere.
const Brain = (() => {
  const SIDE = 224;
  let net = null, canvas = null, ctx = null;

  async function fetchJson(url, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    if (!res.body) return res.json();
    const reader = res.body.getReader(), parts = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      onBytes?.(value.length);
    }
    return JSON.parse(await new Blob(parts).text());
  }

  async function load(onBytes) {
    if (net) return;
    const [spec, weights] = await Promise.all([fetchJson('model/model.json', onBytes), fetchJson('model/weights.json', onBytes)]);
    const raw = atob(weights.data), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    await tf.ready();
    const loaded = await tf.loadLayersModel({
      load: async () => ({
        modelTopology: spec.modelTopology,
        weightSpecs: spec.weightsManifest[0].weights,
        weightData: bytes.buffer,
      }),
    });
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    net = loaded;
    await embed(canvas, 0, 0, SIDE); // first run is slow: do it while the loading screen is up
  }

  function unit(v) {
    let n = 0;
    for (const x of v) n += x * x;
    n = Math.sqrt(n) || 1;
    return Float32Array.from(v, x => x / n);
  }

  // A square of the picture -> 1280 numbers that describe what it looks like
  async function embed(source, x, y, side) {
    ctx.drawImage(source, x, y, side, side, 0, 0, SIDE, SIDE);
    const out = tf.tidy(() => net.predict(tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims(0)).mean([1, 2]).squeeze());
    const v = await out.data();
    out.dispose();
    return unit(v);
  }

  // Light and detail of the last picture given to embed(), to warn about dark or plain places
  function look() {
    const d = ctx.getImageData(0, 0, SIDE, SIDE).data;
    let sum = 0, edges = 0, n = 0;
    const grey = i => (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
    for (let y = 0; y < SIDE - 4; y += 4) for (let x = 0; x < SIDE - 4; x += 4) {
      const i = (y * SIDE + x) * 4, g = grey(i);
      sum += g;
      edges += Math.abs(g - grey(i + 16)) + Math.abs(g - grey(i + SIDE * 16));
      n++;
    }
    return { light: sum / n, detail: edges / n };
  }

  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

  // groups: [{id, views: [vector]}]; the group with id null is the rest of the flat.
  // What all places share (same light, same floor) is removed, so only the differences count.
  function fit(groups) {
    const mean = new Float32Array(1280);
    for (const g of groups) for (const v of g.views) for (let i = 0; i < 1280; i++) mean[i] += v[i] / g.views.length / groups.length;
    const shift = v => unit(v.map((x, i) => x - mean[i]));
    return { shift, groups: groups.map(g => ({ id: g.id, views: g.views.map(shift) })) };
  }

  function rank(model, vector) {
    const v = model.shift(vector);
    return model.groups.map(g => {
      const best = g.views.map(w => dot(v, w)).sort((a, b) => b - a).slice(0, 3);
      return { id: g.id, score: best.reduce((a, b) => a + b, 0) / best.length };
    }).sort((a, b) => b.score - a.score);
  }

  // The only place worth a strict check of its details, or null
  const LOOK = 0.25;
  const guess = ranking => { const best = ranking.find(r => r.id !== null); return best && best.score >= LOOK ? best.id : null; };
  // Which kept pictures look most like this one
  const nearest = (views, vector, n) => views.map((v, i) => [dot(v, vector), i]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);

  const pack = v => { const b = new Uint8Array(v.length); const m = Math.max(...v.map(Math.abs)) || 1; v.forEach((x, i) => b[i] = Math.round(x / m * 127) + 128); return btoa(String.fromCharCode(...b)); };
  const unpack = s => unit(Array.from(atob(s), c => c.charCodeAt(0) - 128));

  return { load, embed, look, fit, rank, guess, nearest, pack, unpack };
})();
