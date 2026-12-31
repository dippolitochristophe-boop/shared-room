// Sees a head in the camera picture: where it is, how it leans, if the mouth is open. Not who it is. Nothing leaves the phone.
// Also turns a photo into a cartoon head, always cut the same way: mouth at MOUTH of the height, so that it can sing
const See = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0', SIZES = { wasm: 13793926, face: 3758596, cut: 249537 };
  const SIZE = 300, MOUTH = .76, FACE = .56;
  const face = { on: false, x: .5, y: .5, w: .3, tilt: 0, turn: 0, open: 0, at: 0 };
  let ready = null, marker = null, cutter = null, lib = null, files = null, got = 0, turn = 0;

  async function fetched(url, whole) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    const reader = r.body.getReader(), parts = [];
    let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; got += value.length; }
    got += whole - n;
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  const load = () => ready ??= (async () => {
    got = 0;
    const [m, , data] = await Promise.all([import(`${LIB}/vision_bundle.mjs`), fetched(`${LIB}/wasm/vision_wasm_internal.wasm`, SIZES.wasm), fetched('see/face_landmarker.task', SIZES.face)]);
    lib = m;
    files = await lib.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    marker = await lib.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: data, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1 });
  })().catch(e => { ready = null; throw e; });
  const progress = () => Math.min(.99, got / (SIZES.wasm + SIZES.face));

  // Where things are in one picture, from 0 to 1. The picture is turned like a mirror
  function read(points, w, h) {
    const p = i => ({ x: (1 - points[i].x) * w, y: points[i].y * h }), left = p(454), right = p(234), top = p(10), chin = p(152), wide = Math.hypot(left.x - right.x, left.y - right.y), high = Math.hypot(chin.x - top.x, chin.y - top.y);
    const [a, b] = left.x < right.x ? [left, right] : [right, left], up = p(13), low = p(14), nose = p(1);
    return { x: (a.x + b.x) / 2 / w, y: (top.y + chin.y) / 2 / h, w: Math.max(wide, high * .72) / w, tilt: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, turn: (nose.x - (a.x + b.x) / 2) / wide, open: Math.hypot(low.x - up.x, low.y - up.y) / high };
  }
  async function start(video) {
    const now = ++turn;
    let last = -1;
    face.on = false;
    await marker.setOptions({ runningMode: 'VIDEO' });
    while (now === turn) {
      if (video.readyState >= 2 && video.currentTime !== last) {
        last = video.currentTime;
        const points = marker.detectForVideo(video, performance.now()).faceLandmarks[0];
        if (points) Object.assign(face, read(points, video.videoWidth, video.videoHeight), { on: true, at: performance.now() });
        else if (performance.now() - face.at > 500) face.on = false;
      }
      await new Promise(r => setTimeout(r, 12));
    }
  }
  const stop = () => { turn++; face.on = false; };

  // ---- Photo to cartoon ----
  function blur(x, n, r) { // three quick averages: close to a soft blur
    let a = Float32Array.from(x), b = new Float32Array(n * n);
    for (let k = 0; k < 4; k++) { // along the lines, then turned over
      for (let j = 0; j < n; j++) { let s = 0; const at = i => a[j * n + Math.max(0, Math.min(n - 1, i))]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { b[i * n + j] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } }
      [a, b] = [b, a];
    }
    return a;
  }
  function flat(d, n, r) { // each point takes the colour of the calmest corner around it: large flat areas, clean edges
    const out = new Float32Array(n * n * 3), at = (x, y) => (Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))) * 4;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let best = Infinity, c = [0, 0, 0];
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        let R = 0, G = 0, B = 0, L = 0, L2 = 0, k = 0;
        for (let j = 0; j <= r; j++) for (let i = 0; i <= r; i++) { const p = at(x + i * sx, y + j * sy), l = d[p] * .3 + d[p + 1] * .59 + d[p + 2] * .11; R += d[p]; G += d[p + 1]; B += d[p + 2]; L += l; L2 += l * l; k++; }
        const v = L2 / k - (L / k) ** 2;
        if (v < best) { best = v; c = [R / k, G / k, B / k]; }
      }
      out.set(c, (y * n + x) * 3);
    }
    return out;
  }
  // image: a canvas. Gives a canvas with the cartoon head on nothing, or null if there is no face
  async function cartoon(image) {
    await load();
    stop();
    await marker.setOptions({ runningMode: 'IMAGE' });
    const points = marker.detect(image).faceLandmarks[0];
    if (!points) return null;
    const W = image.width, H = image.height, p = i => [points[i].x * W, points[i].y * H], [tx, ty] = p(10), [cx, cy] = p(152), [mx, my] = p(13), turned = Math.atan2(cx - tx, cy - ty), k = SIZE * FACE / Math.hypot(cx - tx, cy - ty);
    const c = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#888'; g.fillRect(0, 0, SIZE, SIZE);
    g.translate(SIZE / 2, SIZE * MOUTH); g.rotate(turned); g.scale(k, k); g.translate(-mx, -my);
    const place = new DOMMatrix([...['a', 'b', 'c', 'd', 'e', 'f'].map(n => g.getTransform()[n])]), to = i => { const q = place.transformPoint(new DOMPoint(...p(i))); return [q.x, q.y]; };
    g.drawImage(image, 0, 0); g.resetTransform();
    // who is in front, and the shape of the head: everything of the person above the chin, and the round of the jaw
    cutter ??= await lib.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: await fetched('see/selfie_segmenter.tflite', SIZES.cut), delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    const result = cutter.segment(c), masks = result.confidenceMasks, front = masks.at(-1), mw = front.width, mh = front.height, person = Float32Array.from(front.getAsFloat32Array());
    result.close?.();
    const jaw = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356, 389, 251, 284, 332, 297, 338, 10, 109, 67, 103, 54, 21, 162, 127].map(to), low = to(152)[1] - SIZE * .07;
    const m = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), q = m.getContext('2d', { willReadFrequently: true });
    q.beginPath(); jaw.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.closePath(); q.fill();
    const inside = q.getImageData(0, 0, SIZE, SIZE).data, soft = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, who = person[Math.min(mh - 1, Math.floor(y / SIZE * mh)) * mw + Math.min(mw - 1, Math.floor(x / SIZE * mw))], out = ((x / SIZE - .5) / .47) ** 2 + ((y / SIZE - .5) / .5) ** 4;
      soft[i] = inside[i * 4 + 3] > 128 || (y < low && out < 1 && who > .5 && (y < SIZE * .6 || Math.abs(x / SIZE - .5) < .34)) ? 1 : 0;
    }
    const shape = blur(soft, SIZE, 3), d = g.getImageData(0, 0, SIZE, SIZE), colour = flat(d.data, SIZE, 4), light = new Float32Array(SIZE * SIZE);
    // same light for every photo: the darkest becomes dark, the brightest bright
    const seen = [];
    for (let i = 0; i < light.length; i++) { light[i] = colour[i * 3] * .3 + colour[i * 3 + 1] * .59 + colour[i * 3 + 2] * .11; if (soft[i] && i % 7 === 0) seen.push(light[i]); }
    seen.sort((a, b) => a - b);
    const lo = seen[Math.floor(seen.length * .03)], hi = seen[Math.floor(seen.length * .97)], span = Math.max(40, hi - lo), near = blur(light, SIZE, 1), far = blur(light, SIZE, 3);
    for (let i = 0; i < light.length; i++) {
      const l = Math.max(0, Math.min(1, (light[i] - lo) / span)), level = l * 4, step = (Math.floor(level) + 1 / (1 + Math.exp(-14 * (level % 1 - .5)))) / 4, want = 38 + step * 205, k2 = want / Math.max(12, light[i]);
      const ink = Math.max(0, Math.min(1, (far[i] - near[i] - span * .022) / (span * .035)));
      for (let n = 0; n < 3; n++) { const v = colour[i * 3 + n] * k2, rich = want + (v - want) * 1.45; d.data[i * 4 + n] = rich * (1 - ink) + [28, 18, 12][n] * ink; }
      d.data[i * 4 + 3] = Math.max(0, Math.min(1, (shape[i] - .5) * 6 + .5)) * 255;
    }
    g.clearRect(0, 0, SIZE, SIZE); g.putImageData(d, 0, 0);
    // an ink line all around
    const line = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), e = line.getContext('2d');
    e.drawImage(c, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = Art.INK; e.fillRect(0, 0, SIZE, SIZE);
    g.globalCompositeOperation = 'destination-over';
    for (let a = 0; a < 16; a++) g.drawImage(line, Math.cos(a * Math.PI / 8) * 4, Math.sin(a * Math.PI / 8) * 4);
    g.globalCompositeOperation = 'source-over';
    return c;
  }
  return { load, progress, start, stop, cartoon, face, MOUTH, get ready() { return !!marker; } };
})();
