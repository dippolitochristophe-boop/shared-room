// What a phone does while someone plays: the player in the selfie camera, the drawings, noises, voice
const Play = (() => {
  const $ = id => document.getElementById(id), video = $('video'), canvas = $('canvas'), g = canvas.getContext('2d');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let engine = null, stage = .47, stream = null, sound = null, turn = 0, closing = 0;
  const known = new Set(); // the movements already learnt since the page was opened

  // ---- Camera. The first thing after a touch, or an iPhone refuses ----
  async function open() {
    clearTimeout(closing);
    sound ??= window.AudioContext ? new AudioContext() : null;
    sound?.resume().catch(() => {});
    if (stream?.active) return true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      video.srcObject = stream;
      await video.play().catch(() => {});
      return true;
    } catch { return false; }
  }
  function close() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }

  // ---- Noises ----
  function note(kind, from, to, long, loud, pan = 0, late = 0) {
    if (sound?.state !== 'running') return;
    const t = sound.currentTime + late, o = sound.createOscillator(), v = sound.createGain(), p = sound.createStereoPanner();
    o.type = kind; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
    v.gain.setValueAtTime(loud, t); v.gain.exponentialRampToValueAtTime(.0008, t + long);
    p.pan.value = pan;
    o.connect(v).connect(p).connect(sound.destination); o.start(t); o.stop(t + long + .02);
  }
  const NOISES = {
    jump: () => note('square', 180, 620, .18, .08), cry: () => note('sawtooth', 420, 190, .35, .1),
    rub: () => note('sawtooth', 900, 500, .05, .025), pop: () => { note('sine', 380, 1100, .12, .25); note('sine', 700, 1500, .12, .15, 0, .08); }, eye: () => note('triangle', 900, 300, .4, .25), purr: () => note('triangle', 70, 90, .3, .4),
    no: () => { note('sawtooth', 160, 90, .3, .16); note('square', 110, 70, .3, .08); }, beat: m => band(m.i, m.long),
    smack: () => { note('sine', 300, 1500, .07, .3); note('square', 1700, 500, .05, .06, 0, .06); }, laugh: k => { for (const i of [0, 1, 2]) note('triangle', 480 + k * 260 - i * 30, 330 + k * 200, .08, .2, 0, i * .1); }, squeak: () => { note('sine', 900, 1900, .1, .25); note('sine', 1900, 700, .14, .2, 0, .1); },
    crash: () => { for (const f of [2100, 2900, 3700]) note('square', f, f * .6, .16, .05, 0, Math.random() * .06); }, beep: () => note('square', 440, 440, .12, .1), start: () => note('square', 880, 880, .3, .12),
    win: () => [523, 659, 784, 1047].forEach((f, i) => note('square', f, f, .2, .12, 0, i * .12)), lose: () => [330, 311, 294, 220].forEach((f, i) => note('sawtooth', f, f * .97, i === 3 ? .7 : .2, .1, 0, i * .22)), splat: () => note('sawtooth', 300, 40, .3, .3),
  };
  // A small brass band: bass and drum on one, chord on two, and a silly tune on top
  const TUNE = [67, 71, 74, 71, 72, 69, 66, 69, 67, 71, 74, 79, 78, 74, 72, 69], BASS = [43, 50, 38, 45], pitch = n => 440 * 2 ** ((n - 69) / 12);
  function band(i, long) {
    const half = long / 2, bar = Math.floor(i / 4) % 4, chord = [[67, 71, 74], [67, 71, 74], [66, 69, 72], [66, 69, 72]][bar];
    if (i % 2 === 0) { note('sine', 150, 42, .16, .5); note('triangle', pitch(BASS[(i / 2) % 4]), pitch(BASS[(i / 2) % 4]), long * .8, .3); } else { note('square', 1800, 900, .04, .05); for (const n of chord) note('square', pitch(n), pitch(n), half * .7, .025); }
    note('sawtooth', pitch(TUNE[i % 16]), pitch(TUNE[i % 16]), half * .9, .07); if (i % 4 === 3) note('sawtooth', pitch(TUNE[(i + 1) % 16]), pitch(TUNE[(i + 1) % 16]), half * .8, .05, 0, half);
  }
  const noise = (name, more) => NOISES[name]?.(more);

  // ---- Voice: three seconds, as plain numbers, so that every phone can play what another one recorded ----
  const RATE = 12000;
  async function record(ms, onLevel) { // must follow a touch
    sound ??= new AudioContext();
    await Promise.race([sound.resume(), wait(800)]);
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
    try {
      const rec = new MediaRecorder(mic), parts = [], start = performance.now();
      rec.ondataavailable = e => parts.push(e.data);
      const done = new Promise(r => { rec.onstop = r; });
      rec.start();
      while (performance.now() - start < ms) { onLevel((performance.now() - start) / ms); await wait(60); }
      rec.stop();
      await done;
      return await sound.decodeAudioData(await new Blob(parts, { type: rec.mimeType }).arrayBuffer());
    } finally { mic.getTracks().forEach(t => t.stop()); }
  }
  // mask: 1 the real voice, less a deep one, more a small one. It is changed here, so the real one never leaves this phone
  async function pack(heard, mask) {
    const off = new OfflineAudioContext(1, Math.ceil(Math.min(4.4, heard.duration / mask) * RATE), RATE), s = off.createBufferSource();
    s.buffer = heard; s.playbackRate.value = mask; s.connect(off.destination); s.start();
    const x = (await off.startRendering()).getChannelData(0), top = x.reduce((a, b) => Math.max(a, Math.abs(b)), .02), out = new Int16Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = x[i] / top * 30000;
    const u = new Uint8Array(out.buffer);
    let text = '';
    for (let i = 0; i < u.length; i += 8192) text += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(text);
  }
  function speak(voice) {
    if (!voice || sound?.state !== 'running') return;
    try {
      const raw = Uint8Array.from(atob(voice), c => c.charCodeAt(0)), x = new Int16Array(raw.buffer, 0, raw.length >> 1), b = sound.createBuffer(1, x.length, RATE), s = sound.createBufferSource();
      const y = b.getChannelData(0);
      for (let i = 0; i < x.length; i++) y[i] = x[i] / 32768;
      s.buffer = b; s.connect(sound.destination); s.start();
    } catch { /* a broken voice stays silent */ }
  }

  // ---- What the games draw with ----
  const boil = () => Math.floor(performance.now() / 170) % 3;
  function put(c, pic, x, y, size, turn = 0, live = true) {
    c.save(); c.translate(x, y); c.rotate(turn + (live ? [0, .025, -.02][boil()] : 0));
    c.drawImage(pic, -size / 2, -size / 2, size, size); c.restore();
  }
  function text(c, words, x, y, px, color = '#fffaf0', edge = 7) {
    c.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = Art.INK; c.lineWidth = edge * 2; if (edge) c.strokeText(words, x, y); c.fillStyle = color; c.fillText(words, x, y);
  }
  function bubble(c, words, x, y) {
    let px = 25;
    c.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`;
    const X = canvas.clientWidth, w = Math.min(X - 24, c.measureText(words).width + 36);
    if (w === X - 24) px = Math.max(13, px * (w - 30) / c.measureText(words).width);
    const cx = Math.max(12 + w / 2, Math.min(X - 12 - w / 2, x)), cy = Math.max(120, y);
    c.fillStyle = '#fffaf0'; c.strokeStyle = Art.INK; c.lineWidth = 5; c.beginPath(); c.roundRect(cx - w / 2, cy - 26, w, 52, 22); c.fill(); c.stroke();
    text(c, words, cx, cy + 1, px, Art.INK, 0);
  }
  function arrow(c, x, y, right, k, turned = 0) {
    c.save(); c.translate(x, y); c.rotate(turned); c.scale(right ? k : -k, k * (1 + Math.sin(performance.now() / 90) * .06));
    c.beginPath(); c.moveTo(22, 0); c.lineTo(-12, -30); c.lineTo(-12, 30); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = Art.INK; c.stroke(); c.fillStyle = '#e3291d'; c.fill(); c.restore();
  }
  function heart(c, x, y, r) { c.fillStyle = '#e3291d'; c.strokeStyle = '#fffaf0'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 2, y - r * .3, x - r, y - r * 1.4, x, y - r * .4); c.bezierCurveTo(x + r, y - r * 1.4, x + r * 2, y - r * .3, x, y + r); c.stroke(); c.fill(); }
  // Something worn on the head: it leans with it. up: how far above the middle of the face
  function wear(c, pic, at, size, up) { const a = at.tilt * Math.PI / 180, far = at.w * up; put(c, pic, at.x + Math.sin(a) * far, at.y - Math.cos(a) * far, at.w * size, a, false); }
  function flash(words) { const s = document.createElement('span'); s.textContent = words; $('flash').replaceChildren(s); }

  // The column that every Liégeois knows, very simply
  function perron(c, x, y, h) {
    c.save(); c.translate(x, y); c.fillStyle = '#eeb300'; c.strokeStyle = '#d99a00'; c.lineWidth = 3;
    for (const [w, a, b] of [[.44, 0, .07], [.34, .07, .14], [.24, .14, .21], [.09, .21, .74], [.17, .74, .79]]) { c.beginPath(); c.rect(-w * h / 2, -b * h, w * h, (b - a) * h); c.fill(); c.stroke(); }
    c.beginPath(); c.ellipse(0, -.85 * h, .06 * h, .075 * h, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -.92 * h); c.lineTo(0, -h); c.moveTo(-.035 * h, -.965 * h); c.lineTo(.035 * h, -.965 * h); c.lineWidth = 5; c.stroke(); c.restore();
  }
  function lips(c, x, y, r, turn = 0) { // the mark of a kiss
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(r / 10, r / 10); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-14, 0); c.bezierCurveTo(-9, -8, -4, -10, 0, -5); c.bezierCurveTo(4, -10, 9, -8, 14, 0); c.bezierCurveTo(8, 10, -8, 10, -14, 0); c.closePath();
    c.fillStyle = '#e3291d'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#7d0f12'; c.stroke(); c.beginPath(); c.moveTo(-11, 0); c.quadraticCurveTo(0, 4, 11, 0); c.stroke(); c.restore();
  }
  // A head alone, middle at x and y, whose jaw drops: mouth from 0 to 1
  const headed = head => (c, x, y, size, mouth) => {
    const n = head.width, half = (8 + See.MOUTH * 324) / 340, drop = Math.max(0, mouth) * size * .15, cut = size * half, top = y - size / 2;
    c.drawImage(head, x - size / 2, top, size, size);
    if (drop <= 1) return;
    c.fillStyle = '#5b0f12'; c.beginPath(); c.roundRect(x - size * .17, top + cut - 5, size * .34, drop + 14, 8); c.fill(); c.fillStyle = '#ff7d7d'; c.beginPath(); c.ellipse(x, top + cut + drop, size * .1, drop * .5, 0, 0, 7); c.fill();
    c.save(); c.beginPath(); c.ellipse(x, top + cut + drop, size * .235, size - cut, 0, 0, Math.PI); c.clip(); c.drawImage(head, 0, n * half, n, n * (1 - half), x - size / 2, top + cut + drop, size, size - cut); c.restore(); // the chin alone comes down, the hair stays
  };
  // A body of rubber under any head. The head is cut at the mouth, and the jaw drops when it sings
  function dancer(head) {
    const jaw = headed(head), tube = (c, path, w, colour) => { c.lineCap = c.lineJoin = 'round'; for (const [extra, ink] of [[9, Art.INK], [0, colour]]) { c.beginPath(); c.moveTo(...path[0]); c.quadraticCurveTo(...path[1], ...path[2]); c.lineWidth = w + extra; c.strokeStyle = ink; c.stroke(); } };
    const ball = (c, x, y, r, colour) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = colour; c.fill(); c.lineWidth = 5; c.strokeStyle = Art.INK; c.stroke(); };
    return (c, x, floor, H, m) => {
      const hop = m.hop * H * .02, low = m.down * H * .2, hip = -H * .24 + low * .8, neck = hip - H * .27 + low * .15, lean = m.lean * Math.PI / 180, w = H * .15, size = H * .62;
      c.save(); c.translate(x, floor);
      for (const s of [-1, 1]) { const kick = Math.max(0, m.swing * s) * H * .03, knee = [s * (w * .7 + low * 1.1), hip * .5 - kick], foot = [s * w * .62, -H * .035 - kick]; tube(c, [[s * w * .4, hip], knee, foot], H * .06, '#23284a'); c.beginPath(); c.ellipse(foot[0] + s * H * .03, foot[1] + H * .012, H * .06, H * .03, 0, 0, 7); c.fillStyle = '#5a2e17'; c.fill(); c.lineWidth = 5; c.strokeStyle = Art.INK; c.stroke(); }
      c.translate(0, -hop); c.save(); c.translate(0, hip); c.rotate(lean); c.translate(0, -hip);
      const arm = s => { const wide = m.mouth, up = m.down, toward = m.side * s, hand = [s * (w * 1.5 + wide * H * .13 + Math.max(0, toward) * H * .12), neck + H * .16 - wide * H * .14 - up * H * .24 - Math.max(0, toward) * H * .17 + m.swing * s * H * .035]; tube(c, [[s * w * .8, neck + H * .05], [s * w * 1.75, (neck + hand[1]) / 2 + H * .07], hand], H * .055, '#2f3767'); ball(c, hand[0], hand[1], H * .038, '#fffaf0'); };
      arm(-1); arm(1);
      const coat = new Path2D(); coat.moveTo(-w, neck + H * .03); coat.quadraticCurveTo(0, neck - H * .03, w, neck + H * .03); coat.lineTo(w * .82, hip + H * .03); coat.quadraticCurveTo(0, hip + H * .06, -w * .82, hip + H * .03); coat.closePath(); c.fillStyle = '#2f3767'; c.fill(coat);
      c.save(); c.clip(coat); c.fillStyle = '#fffaf0'; c.beginPath(); c.moveTo(-w * .42, neck); c.lineTo(w * .42, neck); c.lineTo(0, neck + H * .17); c.fill();
      c.lineCap = 'butt'; for (const [k, colour] of [[-1, '#1c120c'], [0, '#ffd21f'], [1, '#e3291d']]) { c.beginPath(); c.moveTo(-w * 1.1 + k * H * .026, neck - H * .02 + H * .03); c.lineTo(w * .9 + k * H * .026, hip + H * .06); c.lineWidth = H * .024; c.strokeStyle = colour; c.stroke(); } c.restore();
      c.lineWidth = 6; c.strokeStyle = Art.INK; c.stroke(coat);
      const top = neck + H * .07 - size * .88;
      c.save(); c.translate(0, neck); c.rotate(lean * .8 + m.swing * .05); c.translate(0, -neck); jaw(c, 0, top + size / 2, size, m.mouth);
      c.restore(); c.restore(); c.restore();
    };
  }

  const drops = [];
  function splat() { // sauce thrown by the champion
    const X = canvas.clientWidth, Y = canvas.clientHeight;
    drops.push({ x: X * (.25 + Math.random() * .5), y: Y * (.3 + Math.random() * .3), t: 0, blobs: Array.from({ length: 13 }, (_, i) => ({ a: i / 13 * 6.3, d: X * (.16 + Math.random() * .2), r: X * (.05 + Math.random() * .07) })) });
    noise('splat'); navigator.vibrate?.([80, 40, 120]);
  }
  function sauce(dt, X) {
    for (const s of drops) {
      s.t += dt;
      g.globalAlpha = Math.min(1, Math.max(0, 2.6 - s.t) * 1.6); g.fillStyle = '#e3291d';
      const y = s.y + s.t * s.t * 22;
      g.beginPath(); g.arc(s.x, y, X * .25, 0, 7); g.fill();
      for (const b of s.blobs) { const bx = s.x + Math.cos(b.a) * b.d, by = y + Math.sin(b.a) * b.d; g.beginPath(); g.arc(bx, by, b.r, 0, 7); g.fill(); g.beginPath(); g.roundRect(bx - b.r * .4, by, b.r * .8, s.t * 70, b.r * .4); g.fill(); }
      g.fillStyle = '#ff8b7d'; g.beginPath(); g.ellipse(s.x - X * .09, y - X * .11, X * .05, X * .03, -.6, 0, 7); g.fill(); g.globalAlpha = 1;
    }
    while (drops[0]?.t > 2.6) drops.shift();
  }

  // A place in the camera picture, on the screen: the picture fills the lower part and what is too much is cut
  function inPicture(f, X, Y) {
    const w = video.videoWidth || 4, h = video.videoHeight || 3, top = Y * stage, H = Y - top, k = Math.max(X / w, H / h);
    return { x: X / 2 + (f.x - .5) * w * k, y: top + H / 2 + (f.y - .5) * h * k, w: f.w * w * k, tilt: f.tilt ?? 0 };
  }
  function dressed(pic, draw) { const c = document.createElement('canvas'); c.width = c.height = pic.width; const q = c.getContext('2d'); q.drawImage(pic, 0, 0); q.scale(c.width, c.width); q.lineJoin = 'round'; q.strokeStyle = Art.INK; draw(q); return c; }
  const asleep = pic => dressed(pic, q => { q.fillStyle = '#3b7dff'; q.lineWidth = .016; q.beginPath(); q.roundRect(.24, .485, .52, .13, .06); q.fill(); q.stroke(); q.lineWidth = .014; for (const x of [.385, .615]) { q.beginPath(); q.arc(x, .54, .05, .3, Math.PI - .3); q.stroke(); } });
  const awoken = pic => dressed(pic, q => { for (const x of [.4, .6]) { q.fillStyle = '#fff'; q.lineWidth = .014; q.beginPath(); q.arc(x, .55, .075, 0, 7); q.fill(); q.stroke(); q.fillStyle = Art.INK; q.beginPath(); q.arc(x, .56, .026, 0, 7); q.fill(); q.lineWidth = .026; q.beginPath(); q.moveTo(x + (x < .5 ? -.08 : .08), .43); q.lineTo(x + (x < .5 ? .06 : -.06), .47); q.stroke(); } });
  const pictures = async game => {
    const own = game.pic || null, name = Art.has(game.art) ? game.art : Games.DEFAULT[game.move], src = own ?? Art.url(name, false), pic = await Art.sticker(src), thin = await Art.sticker(src, 340, 5), sleeps = game.move === 'caresser';
    return { pic: sleeps && own ? asleep(pic) : pic, awake: !sleeps ? pic : own ? awoken(pic) : await Art.sticker(Art.url(name, true)), jaw: headed(thin), dancer: dancer(thin) };
  };

  const wipe = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); $('flash').replaceChildren(); $('score').replaceChildren(); $('count').replaceChildren(); $('count').className = ''; drops.length = 0; };

  // Plays one game. goal: the score to beat, asked again at every moment because it melts. Gives the score, or null if it was left
  async function run(game, { goal, onScore = () => {}, onStart = () => {} }) {
    const now = ++turn, count = $('count'), score = $('score'), alive = () => now === turn, M = Games.MOVES[game.move], first = !known.has(game.move), tick = () => new Promise(requestAnimationFrame);
    let left = false;
    engine = null; stage = M.stage;
    wipe();
    $('play').style.setProperty('--top', `${stage * 100}%`); $('play').hidden = false;
    $('quit').onclick = () => { left = true; };
    const away = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', away);
    try {
      // The card: what to do, shown by a little scene. The first time it waits for the player
      const title = document.createElement('div'), how = document.createElement('p'), scene = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }), go = Object.assign(document.createElement('button'), { type: 'button', className: 'go', disabled: true }), c = scene.getContext('2d');
      title.textContent = Games.title(game).replace(/ (?=[!?:])/g, '\u00a0'); how.textContent = M.how;
      count.className = 'card'; count.replaceChildren(title, scene, how, go);
      let own = null, failed = false, ready = false;
      go.onclick = () => { ready = true; };
      const part = M.hand ? 'hand' : 'face';
      See.load(part).catch(() => { failed = true; });
      Promise.all([pictures(game), Art.sticker(Art.url('eponge')), Art.sticker(Art.url('chapeau')), Art.sticker(Art.url('couronne')), Art.sticker(Art.url('plume'))]).then(([p, sponge, hat, crown, feather]) => { own = { ...p, sponge, hat, crown, feather }; }, () => { failed = true; });
      const from = performance.now();
      while (alive() && !left && !failed && !(own && See.ready(part) && (first ? ready : performance.now() - from > 2200))) {
        const at = await tick(), ok = own && See.ready(part), words = ok ? first ? 'J’ai compris' : 'Prépare-toi' : `Je me réveille… ${Math.round(See.progress() * 100)} %`;
        c.setTransform(2, 0, 0, 2, 0, 0); Games.demo(c, game.move, (at - from) / 1000, { put, text, lips, ...own });
        if (go.textContent !== words) go.textContent = words;
        go.disabled = !ok || !first;
      }
      if (failed && alive()) { how.textContent = 'Pas de connexion, je ne peux pas te voir bouger. Réessaie.'; go.remove(); await wait(3000); }
      if (!alive() || left || failed) return null;
      wipe();
      See.start(video, part);
      onStart();
      let ahead = false, last = performance.now(), told = 0;
      const kit = { ...own, noise, flash, put, text, bubble, arrow, heart, wear, perron, cry: game.cry || Games.title(game), face: See.face, hand: See.hand, lips, screen: () => [canvas.clientWidth, canvas.clientHeight], first, ahead: () => ahead, ratio: () => (video.videoWidth || 4) / (video.videoHeight || 3), onScreen: inPicture }, s = engine = Games.engine(game.move, kit);
      const big = document.createElement('div'), small = document.createElement('small');
      score.replaceChildren(big, small);
      const frame = at => {
        const X = canvas.clientWidth, Y = canvas.clientHeight, k = Math.min(2, devicePixelRatio || 1), dt = Math.max(0, Math.min(.05, (at - last) / 1000));
        if (canvas.width !== Math.round(X * k) || canvas.height !== Math.round(Y * k)) { canvas.width = Math.round(X * k); canvas.height = Math.round(Y * k); }
        last = at;
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, X, Y);
        if (!s.over) s.step(dt);
        s.draw(g, X, Y);
        sauce(dt, X);
        const need = goal?.() ?? null;
        big.textContent = s.phase === 'play' ? Games.shown(game.move, s.score) : s.phase === 'learn' ? 'Essaie' : '';
        small.textContent = need == null || s.phase !== 'play' ? '' : `à battre : ${Games.shown(game.move, need)}`;
        if (need != null && !ahead && s.score > need) { ahead = true; big.className = 'ahead'; flash('Tu es devant'); noise('pop'); }
        if (at - told > 700) { told = at; onScore(s.score); }
      };
      while (alive() && !left && !s.over) frame(await tick());
      if (!alive() || left) return null;
      known.add(game.move);
      navigator.vibrate?.(250);
      const end = performance.now();
      count.textContent = s.done ? 'Fini !' : 'Perdu !';
      while (alive() && performance.now() - end < 1800) frame(await tick());
      return alive() ? s.score : null;
    } finally {
      document.removeEventListener('visibilitychange', away);
      if (alive()) { See.stop(); $('play').hidden = true; wipe(); clearTimeout(closing); closing = setTimeout(close, 20000); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  return { open, run, splat, record, pack, speak, noise, pictures, get engine() { return engine; }, stop: () => { turn++; $('play').hidden = true; } };
})();
