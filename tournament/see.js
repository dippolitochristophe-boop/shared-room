// Sees a head (where it is, an open mouth) or a hand (where it is, open or closed) in the camera picture. Not who it is. Nothing leaves the phone.
// The recognition is slow on a phone: it works apart from the drawing, so that the game stays smooth while it thinks
const See = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0', SIZES = { wasm: 13793926, face: 3758596, hand: 7819105 }, CHIP = /[?&]gpu\b/.test(location.search) ? 'GPU' : 'CPU';
  // at: last seen. shot: when that picture was taken. vx, vy, vo: how fast it moves and opens, per second
  const blank = () => ({ on: false, x: .5, y: .5, w: .3, tilt: 0, open: 0, at: 0, shot: 0, vx: 0, vy: 0, vo: 0 });
  const face = blank(), hand = { ...blank(), open: 1 }, stats = { rate: 0, lag: 0 }, brains = {}, loading = {};
  let warm = null, got = 0, all = 1, turn = 0;

  // Written out as text for the worker: it uses nothing from around it
  function Brain() {
    let task = null, points = [];
    return {
      async load(what, LIB, data, delegate) {
        const lib = await import(`${LIB}/vision_bundle.mjs`), files = await lib.FilesetResolver.forVisionTasks(`${LIB}/wasm`), baseOptions = { modelAssetBuffer: data, delegate };
        points = what === 'hand' ? [...Array(21).keys()] : [1, 10, 13, 14, 152, 234, 454];
        task = what === 'hand' ? await lib.HandLandmarker.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .35, minHandPresenceConfidence: .35, minTrackingConfidence: .35 })
          : await lib.FaceLandmarker.createFromOptions(files, { baseOptions, runningMode: 'VIDEO', numFaces: 1 });
      },
      see(image) {
        const r = task.detectForVideo(image, performance.now()), flat = (r.landmarks ?? r.faceLandmarks)[0], deep = r.worldLandmarks?.[0], pick = list => Object.fromEntries(points.map(i => [i, { x: list[i].x, y: list[i].y, z: list[i].z }]));
        return flat ? { flat: pick(flat), deep: deep && pick(deep) } : null;
      },
    };
  }
  // Made from text and not from a file: this way the worker also obeys the rule of the page about who it may talk to
  async function apart(what, data) {
    const url = URL.createObjectURL(new Blob([`const brain=(${Brain})();onmessage=async({data:[id,name,args]})=>{try{const r=await brain[name](...args);args[0]?.close?.();postMessage([id,r])}catch(e){postMessage([id,null,String(e)])}}`], { type: 'text/javascript' }));
    const worker = new Worker(url), waiting = new Map();
    let n = 0;
    worker.onmessage = ({ data: [id, r, wrong] }) => { const [yes, no] = waiting.get(id); waiting.delete(id); if (wrong) no(new Error(wrong)); else yes(r); };
    worker.onerror = e => { for (const [, no] of waiting.values()) no(new Error(e.message)); waiting.clear(); };
    const ask = (name, args, give = []) => new Promise((yes, no) => { waiting.set(++n, [yes, no]); worker.postMessage([n, name, args], give); });
    try { await ask('load', [what, LIB, data, CHIP]); } catch (e) { worker.terminate(); throw e; } finally { URL.revokeObjectURL(url); }
    return { apart: true, see: async video => { const image = await createImageBitmap(video); return ask('see', [image], [image]); } };
  }
  async function here(what, data) { // an old phone that cannot do it apart
    const brain = Brain();
    await brain.load(what, LIB, data, 'CPU');
    return { apart: false, see: async video => brain.see(video) };
  }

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
  const load = what => loading[what] ??= (async () => { // each part comes only when a game needs it
    warm ??= fetched(`${LIB}/wasm/vision_wasm_internal.wasm`, SIZES.wasm); // the library finds it again in the memory of the browser
    const [data] = await Promise.all([fetched(`see/${what}_landmarker.task`, SIZES[what]), warm]);
    brains[what] = await apart(what, data).catch(() => here(what, data));
  })().catch(e => { loading[what] = warm = null; throw e; });
  const progress = () => Math.min(.99, got / all);

  // Where things are in one picture, from 0 to 1. The picture is turned like a mirror
  function read({ flat }, w, h) {
    const p = i => ({ x: (1 - flat[i].x) * w, y: flat[i].y * h }), left = p(454), right = p(234), top = p(10), chin = p(152), wide = Math.hypot(left.x - right.x, left.y - right.y), high = Math.hypot(chin.x - top.x, chin.y - top.y), up = p(13), low = p(14);
    return { x: (left.x + right.x) / 2 / w, y: (top.y + chin.y) / 2 / h, w: Math.max(wide, high * .72) / w, tilt: Math.atan2(right.y - left.y, right.x - left.x) * 180 / Math.PI, open: Math.hypot(low.x - up.x, low.y - up.y) / high };
  }
  // The palm: its middle and its size. Open: is the tip of each finger further from the wrist than its middle joint? Flat and in depth, so that a hand that points at the camera is read well too
  function grip({ flat, deep }, w, h) {
    const p = i => ({ x: (1 - flat[i].x) * w, y: flat[i].y * h, z: 0 }), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), wrist = p(0), knuckle = p(9), size = Math.max(far(wrist, knuckle), far(p(5), p(17)) * 1.25);
    const long = at => [8, 12, 16, 20].reduce((n, i) => n + far(at(i), at(0)) / far(at(i - 2), at(0)), 0) / 4;
    return { x: (wrist.x + knuckle.x * 2) / 3 / w, y: (wrist.y + knuckle.y * 2) / 3 / h, w: size * 1.7 / w, open: Math.max(0, Math.min(1, ((long(p) + long(i => deep[i])) / 2 - .8) / .4)) };
  }
  function learn(seen, found, shot) {
    const now = performance.now(), gap = (shot - seen.shot) / 1000;
    if (!found) { if (now - seen.at > 500) seen.on = false; return; }
    const speed = (v, a, b) => seen.on && gap > .005 && gap < .3 ? v * .35 + (b - a) / gap * .65 : 0;
    Object.assign(seen, { vx: speed(seen.vx, seen.x, found.x), vy: speed(seen.vy, seen.y, found.y), vo: speed(seen.vo, seen.open, found.open) }, found, { on: true, at: now, shot });
  }
  // When the newest picture of the camera was taken. Always the newest: those that came while the phone was thinking are skipped
  function watch(video, alive) {
    let shot = 0, seen = 0, last = -1;
    const note = (now, more) => { shot = Math.min(now, more.captureTime ?? now); if (alive()) video.requestVideoFrameCallback(note); };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(note);
    return async () => {
      while (alive()) {
        if (!video.requestVideoFrameCallback && video.currentTime !== last) { last = video.currentTime; shot = performance.now(); }
        if (shot > seen && video.readyState >= 2) return seen = shot;
        await new Promise(r => setTimeout(r, 4));
      }
      return 0;
    };
  }
  async function start(video, what = 'face') {
    const now = ++turn, alive = () => now === turn, seen = what === 'hand' ? hand : face, brain = brains[what], newest = watch(video, alive);
    let before = 0;
    face.on = hand.on = false; stats.rate = stats.lag = 0;
    for (;;) {
      const shot = await newest();
      if (!alive()) return;
      const W = video.videoWidth, H = video.videoHeight, found = await brain.see(video).catch(() => null);
      if (!alive()) return;
      learn(seen, found && (what === 'hand' ? grip : read)(found, W, H), shot);
      const end = performance.now(), mix = (a, b) => a ? a * .9 + b * .1 : b;
      if (before) stats.rate = mix(stats.rate, 1000 / (end - before));
      stats.lag = mix(stats.lag, end - shot); before = end;
      if (!brain.apart) await new Promise(r => setTimeout(r, 12));
    }
  }
  const stop = () => { turn++; face.on = hand.on = false; };

  return { load, progress, start, stop, face, hand, stats, get apart() { return Object.values(brains).every(b => b.apart); }, ready: what => !!brains[what] };
})();
