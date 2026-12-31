// What a phone does while someone plays: camera behind, stickers in front, movement, noises, voice
const Play = (() => {
  const $ = id => document.getElementById(id), video = $('video'), canvas = $('canvas'), g = canvas.getContext('2d');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let engine = null, side = '', stream = null, sound = null, turn = 0, closing = 0;

  // ---- Movement ----
  const aim = { yaw: 0, pit: 0, roll: 0, on: false };
  addEventListener('deviceorientation', e => {
    if (e.alpha == null || e.beta == null) return;
    const k = Math.PI / 180, a = e.alpha * k, b = e.beta * k, c = e.gamma * k;
    const x = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c)), y = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c)), z = -Math.cos(b) * Math.cos(c);
    Object.assign(aim, { yaw: Math.atan2(x, y), pit: Math.asin(Math.max(-1, Math.min(1, z))), on: true });
    const side = -Math.cos(b) * Math.sin(c), up = Math.sin(b);
    if (Math.hypot(side, up) > .35) aim.roll = Math.max(-60, Math.min(60, Math.atan2(side, up) / k));
  });
  let finger = null; // a phone or a computer that does not say how it moves: the finger does it
  const box = $('play');
  box.onpointerdown = e => { finger = { x: e.clientX, y: e.clientY }; };
  box.onpointermove = e => { if (!finger || aim.on) return; aim.yaw -= (e.clientX - finger.x) * .006; aim.pit += (e.clientY - finger.y) * .006; aim.roll = Math.max(-60, Math.min(60, aim.roll + (e.clientX - finger.x) * .15)); finger = { x: e.clientX, y: e.clientY }; };
  box.onpointerup = box.onpointercancel = () => { finger = null; };

  // ---- Camera. The first thing after a touch, or an iPhone refuses ----
  async function open(front = false) {
    clearTimeout(closing);
    sound ??= window.AudioContext ? new AudioContext() : null;
    sound?.resume().catch(() => {});
    if (!front) await window.DeviceOrientationEvent?.requestPermission?.().catch(() => {});
    const want = front ? 'user' : 'environment';
    if (stream?.active && side === want) return true;
    close();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: want, width: { ideal: front ? 640 : 1280 } }, audio: false });
      side = want;
      video.srcObject = stream;
      await video.play().catch(() => {});
      return true;
    } catch { return false; } // without a camera the game is played on a plain colour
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
    step: m => note('sine', 120, 45, .11, .5 * (m?.loud ?? 1), m?.pan), jump: () => note('square', 180, 620, .18, .08), cry: () => note('sawtooth', 420, 190, .35, .1),
    rub: () => note('sawtooth', 900, 500, .05, .025), pop: () => { note('sine', 380, 1100, .12, .25); note('sine', 700, 1500, .12, .15, 0, .08); }, eye: () => note('triangle', 900, 300, .4, .25), purr: () => note('triangle', 70, 90, .3, .4),
    no: () => { note('sawtooth', 160, 90, .3, .16); note('square', 110, 70, .3, .08); }, beat: m => band(m.i, m.long),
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
  function gauge(c, x, y, w, k) { c.fillStyle = Art.INK; c.beginPath(); c.roundRect(x - 5, y - 5, w + 10, 26, 13); c.fill(); c.fillStyle = k > .6 ? '#e3291d' : '#ffc917'; if (k > .02) { c.beginPath(); c.roundRect(x, y, Math.max(16, w * k), 16, 8); c.fill(); } }
  function level(c, x, y, lean) { c.fillStyle = Art.INK; c.beginPath(); c.roundRect(x - 95, y - 15, 190, 30, 15); c.fill(); c.fillStyle = '#4fd6a2'; c.beginPath(); c.roundRect(x - 26, y - 10, 52, 20, 10); c.fill(); c.fillStyle = Math.abs(lean) > 8 ? '#e3291d' : '#fffaf0'; c.beginPath(); c.arc(x + Math.max(-82, Math.min(82, lean * 3.2)), y, 11, 0, 7); c.fill(); }
  function flash(words) { const s = document.createElement('span'); s.textContent = words; $('flash').replaceChildren(s); }

  // The column that every Liégeois knows, very simply
  function perron(c, x, y, h) {
    c.save(); c.translate(x, y); c.fillStyle = '#eeb300'; c.strokeStyle = '#d99a00'; c.lineWidth = 3;
    for (const [w, a, b] of [[.44, 0, .07], [.34, .07, .14], [.24, .14, .21], [.09, .21, .74], [.17, .74, .79]]) { c.beginPath(); c.rect(-w * h / 2, -b * h, w * h, (b - a) * h); c.fill(); c.stroke(); }
    c.beginPath(); c.ellipse(0, -.85 * h, .06 * h, .075 * h, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -.92 * h); c.lineTo(0, -h); c.moveTo(-.035 * h, -.965 * h); c.lineTo(.035 * h, -.965 * h); c.lineWidth = 5; c.stroke(); c.restore();
  }
  // A body of rubber under any head. The head is cut at the mouth, and the jaw drops when it sings
  function dancer(head) {
    const half = (8 + See.MOUTH * 324) / 340, tube = (c, path, w, colour) => { c.lineCap = c.lineJoin = 'round'; for (const [extra, ink] of [[9, Art.INK], [0, colour]]) { c.beginPath(); c.moveTo(...path[0]); c.quadraticCurveTo(...path[1], ...path[2]); c.lineWidth = w + extra; c.strokeStyle = ink; c.stroke(); } };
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
      const drop = m.mouth * size * .15, cut = size * half, top = neck + H * .07 - size * .88, n = head.width;
      c.save(); c.translate(0, neck); c.rotate(lean * .8 + m.swing * .05); c.translate(0, -neck);
      if (drop > 1) { c.fillStyle = '#5b0f12'; c.beginPath(); c.roundRect(-size * .2, top + cut - 6, size * .4, drop + 12, 6); c.fill(); c.fillStyle = '#ff7d7d'; c.beginPath(); c.ellipse(0, top + cut + drop, size * .12, drop * .45, 0, 0, 7); c.fill(); }
      if (drop <= 1) c.drawImage(head, -size / 2, top, size, size); else { c.drawImage(head, 0, n * half, n, n * (1 - half), -size / 2, top + cut + drop, size, size - cut); c.drawImage(head, 0, 0, n, n * half, -size / 2, top, size, cut + 1); }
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
    const w = video.videoWidth || 4, h = video.videoHeight || 3, top = Y * .47, H = Y - top, k = Math.max(X / w, H / h);
    return { x: X / 2 + (f.x - .5) * w * k, y: top + H / 2 + (f.y - .5) * h * k, w: f.w * w * k };
  }
  const pictures = async game => {
    const own = game.pic || null, name = Art.has(game.art) ? game.art : Games.DEFAULT[game.move], two = game.move === 'caresser';
    const pic = await Art.sticker(own ?? Art.url(name, false));
    if (game.move === 'danser') return { pic, awake: pic, dancer: dancer(await Art.sticker(own ?? Art.url(name, false), 340, 5)), hat: await Art.sticker(Art.url('chapeau')), crown: await Art.sticker(Art.url('couronne')) };
    return { pic, awake: two && !own ? await Art.sticker(Art.url(name, true)) : pic };
  };

  // Plays one game. goal: the score to beat, asked again at every moment because it melts. Gives the score, or null if it was left
  async function run(game, { goal, first = false, onScore = () => {}, onStart = () => {} }) {
    const front = !!Games.MOVES[game.move].front, now = ++turn, count = $('count'), score = $('score'), alive = () => now === turn;
    const say = (big, small) => { const p = document.createElement('p'); p.textContent = small; count.replaceChildren(big, small ? p : ''); if (small && !front && aim.on) count.append(Object.assign(document.createElement('div'), { className: `phone ${game.move}` })); };
    $('play').classList.toggle('selfie', front); $('play').hidden = false; $('flash').replaceChildren(); score.replaceChildren(); drops.length = 0;
    let left = false;
    $('quit').onclick = () => { left = true; };
    const away = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', away);
    try {
      say(Games.title(game), Games.MOVES[game.move].how);
      const mine = pictures(game);
      mine.then(p => { if (alive() && count.querySelector('p')) { const c = document.createElement('canvas'); c.width = c.height = 340; c.getContext('2d').drawImage(p.pic, 0, 0); count.prepend(c); } }, () => {});
      const [own, hand, sponge] = await Promise.all([mine, Art.sticker(Art.url('main')), Art.sticker(Art.url('eponge')), wait(2600)]);
      if (front) { // the eyes of the game: some megabytes, the first time only
        const base = Games.title(game);
        let failed = false;
        See.load().catch(() => { failed = true; });
        while (!See.ready && !failed && alive() && !left) { say(base, `J’ouvre les yeux… ${Math.round(See.progress() * 100)} %`); await wait(150); }
        if (failed) { say('Pas de connexion', 'Je n’arrive pas à ouvrir les yeux. Réessaie.'); await wait(2500); return null; }
        if (!alive() || left) return null;
        See.start(video);
      } else if (!aim.on && alive()) say(Games.title(game), 'Ton téléphone ne dit pas comment il bouge : joue en glissant le doigt.');
      if (!front && !aim.on) await wait(1800);
      for (const n of front ? [] : ['3', '2', '1']) { if (left || !alive()) return null; say(n); noise('beep'); await wait(620); }
      say(''); if (!front) noise('start');
      onStart();
      let ahead = false, last = performance.now(), told = 0;
      const kit = { ...own, hand, sponge, aim, noise, flash, put, text, bubble, arrow, heart, gauge, level, cry: game.cry || '', face: See.face, first, perron, ahead: () => ahead, ratio: () => (video.videoWidth || 4) / (video.videoHeight || 3), onScreen: inPicture }, s = engine = Games.ENGINES[game.move](kit);
      const big = document.createElement('div'), small = document.createElement('small');
      score.replaceChildren(big, small);
      const frame = at => {
        const X = canvas.clientWidth, Y = canvas.clientHeight, k = Math.min(2, devicePixelRatio || 1), dt = Math.min(.05, (at - last) / 1000);
        if (canvas.width !== Math.round(X * k) || canvas.height !== Math.round(Y * k)) { canvas.width = Math.round(X * k); canvas.height = Math.round(Y * k); }
        last = at;
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, X, Y);
        if (!s.over) s.step(dt);
        s.draw(g, X, Y);
        sauce(dt, X);
        const need = goal?.() ?? null;
        big.textContent = Games.shown(game.move, s.score);
        small.textContent = need == null ? '' : `à battre : ${Games.shown(game.move, need)}`;
        if (need != null && !ahead && s.score > need) { ahead = true; big.className = 'ahead'; flash('Tu es devant'); noise('pop'); }
        if (at - told > 700) { told = at; onScore(s.score); }
      };
      while (alive() && !left && !s.over) frame(await new Promise(requestAnimationFrame));
      if (!alive() || left) return null;
      navigator.vibrate?.(250);
      const end = performance.now();
      say(['frotter', 'caresser'].includes(game.move) && s.t >= 25 ? 'Fini !' : 'Perdu !');
      while (performance.now() - end < 1300) frame(await new Promise(requestAnimationFrame));
      return s.score;
    } finally {
      document.removeEventListener('visibilitychange', away);
      if (alive()) { See.stop(); $('play').hidden = true; count.replaceChildren(); clearTimeout(closing); closing = setTimeout(close, 20000); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  return { open, run, splat, record, pack, speak, noise, pictures, aim, get engine() { return engine; }, stop: () => { turn++; $('play').hidden = true; } };
})();
