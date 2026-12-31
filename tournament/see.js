// Sees a head (where it is, how it leans, an open mouth, a kiss) or a hand (where it is, open or closed) in the camera picture. Not who it is. Nothing leaves the phone.
const See = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0', SIZES = { wasm: 13793926, face: 3758596, hand: 7819105 };
  const face = { on: false, x: .5, y: .5, w: .3, tilt: 0, turn: 0, open: 0, kiss: 0, lips: .4, at: 0 }, hand = { on: false, x: .5, y: .5, w: .3, tilt: 0, turn: 0, open: 1, at: 0 };
  let base = null, faces = null, hands = null, marker = null, palm = null, lib = null, files = null, got = 0, all = 1, turn = 0;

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

  return { load, progress, start, stop, face, hand, ready: what => !!(what === 'hand' ? palm : marker) };
})();
