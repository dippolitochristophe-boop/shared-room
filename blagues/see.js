// Sees a head (where it is, how it leans, an open mouth, a kiss) or a hand (where it is, open or closed) in the camera picture. Not who it is. Nothing leaves the phone.
// Also turns every face of a photo into a cartoon head, always cut the same way: mouth at MOUTH of the height, so that it can sing
const See = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0', SIZES = { wasm: 13793926, face: 3758596, hand: 7819105, cut: 249537 };
  const SIZE = 300, MOUTH = .76, FACE = .56;
  const face = { on: false, x: .5, y: .5, w: .3, tilt: 0, turn: 0, open: 0, kiss: 0, lips: .4, at: 0 }, hand = { on: false, x: .5, y: .5, w: .3, tilt: 0, turn: 0, open: 1, at: 0 };
  let base = null, faces = null, hands = null, marker = null, palm = null, cutter = null, lib = null, files = null, got = 0, all = 1, turn = 0;

  async function fetched(url, whole) {
    all += whole;
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    const reader = r.body.getReader(), parts = [];
    let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; got += value.length; }
    got += whole - n;
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  const once = (f, again) => f().catch(e => { again(); throw e; });
  const common = () => base ??= once(async () => {
    [lib] = await Promise.all([import(`${LIB}/vision_bundle.mjs`), fetched(`${LIB}/wasm/vision_wasm_internal.wasm`, SIZES.wasm)]);
    files = await lib.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
  }, () => { base = null; });
  const eyes = () => faces ??= once(async () => {
    const [data] = await Promise.all([fetched('see/face_landmarker.task', SIZES.face), common()]);
    marker = await lib.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: data, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
  }, () => { faces = null; });
  const palms = () => hands ??= once(async () => {
    const [data] = await Promise.all([fetched('see/hand_landmarker.task', SIZES.hand), common()]);
    palm = await lib.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: data, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .35, minHandPresenceConfidence: .35, minTrackingConfidence: .35 });
  }, () => { hands = null; });
  const load = what => what === 'hand' ? palms() : eyes(); // each part comes only when a game needs it
  const progress = () => Math.min(.99, got / all);

  // Where things are in one picture, from 0 to 1. The picture is turned like a mirror
  function read(points, w, h) {
    const p = i => ({ x: (1 - points[i].x) * w, y: points[i].y * h }), left = p(454), right = p(234), top = p(10), chin = p(152), wide = Math.hypot(left.x - right.x, left.y - right.y), high = Math.hypot(chin.x - top.x, chin.y - top.y);
    const [a, b] = left.x < right.x ? [left, right] : [right, left], up = p(13), low = p(14), nose = p(1);
    return { x: (a.x + b.x) / 2 / w, y: (top.y + chin.y) / 2 / h, w: Math.max(wide, high * .72) / w, tilt: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, turn: (nose.x - (a.x + b.x) / 2) / wide, lips: Math.hypot(p(61).x - p(291).x, p(61).y - p(291).y) / wide, open: Math.hypot(low.x - up.x, low.y - up.y) / high };
  }
  // The palm: its middle, its size, and how far the fingers are from the wrist
  function grip(points, w, h) {
    const p = i => ({ x: (1 - points[i].x) * w, y: points[i].y * h }), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), wrist = p(0), knuckle = p(9), size = Math.max(far(wrist, knuckle), far(p(5), p(17)) * 1.25), tips = [8, 12, 16, 20].reduce((n, i) => n + far(p(i), wrist), 0) / 4;
    return { x: (wrist.x + knuckle.x * 2) / 3 / w, y: (wrist.y + knuckle.y * 2) / 3 / h, w: size * 1.7 / w, open: Math.max(0, Math.min(1, (tips / size - 1.1) / .55)) };
  }
  async function start(video, what = 'face') {
    const now = ++turn, seen = what === 'hand' ? hand : face;
    let last = -1;
    face.on = hand.on = false;
    if (what !== 'hand') await marker.setOptions({ runningMode: 'VIDEO', numFaces: 1 });
    while (now === turn) {
      if (video.readyState >= 2 && video.currentTime !== last) {
        last = video.currentTime;
        const W = video.videoWidth, H = video.videoHeight;
        let found = null;
        if (what === 'hand') { const points = palm.detectForVideo(video, performance.now()).landmarks[0]; found = points && grip(points, W, H); }
        else { const r = marker.detectForVideo(video, performance.now()), points = r.faceLandmarks[0]; found = points && { ...read(points, W, H), kiss: r.faceBlendshapes?.[0]?.categories.find(c => c.categoryName === 'mouthPucker')?.score ?? 0 }; }
        if (found) Object.assign(seen, found, { on: true, at: performance.now() });
        else if (performance.now() - seen.at > 500) seen.on = false;
      }
      await new Promise(r => setTimeout(r, 12));
    }
  }
  const stop = () => { turn++; face.on = hand.on = false; };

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
  // image: a canvas. Gives the cartoon heads on nothing, from left to right, none if there is no face
  async function cartoons(image, most = 12) {
    await load();
    stop();
    await marker.setOptions({ runningMode: 'IMAGE', numFaces: most });
    const W = image.width, H = image.height, found = [];
    const look = (x, y, w, h) => { // a part of the photo: small faces are only seen from close
      let part = image;
      if (w < W || h < H) { part = Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) }); part.getContext('2d').drawImage(image, -x, -y); }
      for (const points of marker.detect(part).faceLandmarks) {
        const f = points.map(p => [p.x * w + x, p.y * h + y]), [a, b] = [f[10], f[152]], high = Math.hypot(a[0] - b[0], a[1] - b[1]), at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const edge = part !== image && [f[10], f[152], f[234], f[454]].some(([u, v]) => u < x + 4 && x > 0 || v < y + 4 && y > 0 || u > x + w - 4 && x + w < W - 1 || v > y + h - 4 && y + h < H - 1); // cut by the side of the part: another part sees it whole
        if (high > 36 && !edge && !found.some(o => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < Math.max(o.high, high) * .6)) found.push({ f, at, high });
      }
    };
    look(0, 0, W, H);
    for (const n of Math.max(W, H) > 700 ? [2, 3.4] : []) { const steps = Math.ceil(n * 2) - 1; for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) { look(i / (steps - 1) * (W - W / n), j / (steps - 1) * (H - H / n), W / n, H / n); await new Promise(r => setTimeout(r)); } }
    found.sort((a, b) => a.at[0] - b.at[0]);
    const heads = [];
    for (const one of found.slice(0, most)) { heads.push(await head(image, one, found)); await new Promise(r => setTimeout(r)); }
    return heads;
  }
  async function head(image, one, everybody) {
    const p = i => one.f[i], [tx, ty] = p(10), [cx, cy] = p(152), [mx, my] = p(13), turned = Math.atan2(cx - tx, cy - ty), k = SIZE * FACE / Math.hypot(cx - tx, cy - ty);
    const c = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#888'; g.fillRect(0, 0, SIZE, SIZE);
    g.translate(SIZE / 2, SIZE * MOUTH); g.rotate(turned); g.scale(k, k); g.translate(-mx, -my);
    const place = new DOMMatrix([...['a', 'b', 'c', 'd', 'e', 'f'].map(n => g.getTransform()[n])]), put = at => { const q = place.transformPoint(new DOMPoint(...at)); return [q.x, q.y]; }, to = i => put(p(i)), here = put(one.at), others = everybody.filter(o => o !== one).map(o => [...put(o.at), one.high / o.high]);
    g.drawImage(image, 0, 0); g.resetTransform();
    // who is in front, and the shape of the head: everything of the person above the chin, and the round of the jaw
    cutter ??= await lib.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: await fetched('see/selfie_segmenter.tflite', SIZES.cut), delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    const result = cutter.segment(c), masks = result.confidenceMasks, front = masks.at(-1), mw = front.width, mh = front.height, person = Float32Array.from(front.getAsFloat32Array());
    result.close?.();
    const jaw = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356, 389, 251, 284, 332, 297, 338, 10, 109, 67, 103, 54, 21, 162, 127].map(to), low = to(152)[1] - SIZE * .07;
    const m = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), q = m.getContext('2d', { willReadFrequently: true });
    q.beginPath(); jaw.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.closePath(); q.fill();
    const mine = (x, y) => others.every(([u, v, r]) => Math.hypot(x - u, y - v) * r > Math.hypot(x - here[0], y - here[1])); // in a group, each point goes to the nearest head
    const inside = q.getImageData(0, 0, SIZE, SIZE).data, soft = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, who = person[Math.min(mh - 1, Math.floor(y / SIZE * mh)) * mw + Math.min(mw - 1, Math.floor(x / SIZE * mw))], out = ((x / SIZE - .5) / .47) ** 2 + ((y / SIZE - .5) / .5) ** 4;
      soft[i] = inside[i * 4 + 3] > 128 || (y < low && out < 1 && who > .5 && mine(x, y) && Math.abs(x / SIZE - .5) < .5 - Math.max(0, y / SIZE - .55) * .85) ? 1 : 0;
    }
    const keep = new Float32Array(SIZE * SIZE), todo = [Math.round(here[1]) * SIZE + Math.round(here[0])]; // only what holds to the face: no lost piece around it
    while (todo.length) { const i = todo.pop(); if (!soft[i] || keep[i]) continue; keep[i] = 1; if (i % SIZE) todo.push(i - 1); if (i % SIZE < SIZE - 1) todo.push(i + 1); todo.push(i - SIZE, i + SIZE); }
    const shape = blur(keep, SIZE, 3), d = g.getImageData(0, 0, SIZE, SIZE), colour = flat(d.data, SIZE, 4), light = new Float32Array(SIZE * SIZE);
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
  return { load, progress, start, stop, cartoons, face, hand, MOUTH, ready: what => !!(what === 'hand' ? palm : marker) };
})();
