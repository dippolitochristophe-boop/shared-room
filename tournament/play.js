// The three games of the evening: vote with the hand, catch with the hand, run and jump with the mouth. All seen by the selfie camera
const Play = (() => {
  const $ = id => document.getElementById(id), video = $('video'), canvas = $('canvas'), g = canvas.getContext('2d'), INK = '#1c120c', PAPER = '#fffaf0', RED = '#e3291d', SUN = '#ffc917';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), tick = () => new Promise(requestAnimationFrame);
  // top: the part of the screen kept for the drawing, above the player
  const GAMES = {
    vote: { hand: true, top: 0, how: 'Ferme la main sur une enveloppe. Ouvre-la au-dessus de l’urne.', unit: '', count: ['vote', 'votes'] },
    catch: { hand: true, top: 0, how: 'Ferme la main sur sa tête. Une prise te rend du temps, un raté t’en prend.', unit: '', count: ['prise', 'prises'] },
    run: { hand: false, top: .52, how: 'Ouvre la bouche : il saute. Plus longtemps, il saute plus haut.', unit: '\u00a0m', count: ['mètre', 'mètres'] },
  };
  let engine = null, top = 0, stream = null, sound = null, turn = 0, closing = 0;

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
  function note(kind, from, to, long, loud, late = 0) {
    if (sound?.state !== 'running') return;
    const t = sound.currentTime + late, o = sound.createOscillator(), v = sound.createGain();
    o.type = kind; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
    v.gain.setValueAtTime(loud, t); v.gain.exponentialRampToValueAtTime(.0008, t + long);
    o.connect(v).connect(sound.destination); o.start(t); o.stop(t + long + .02);
  }
  const NOISES = {
    beep: () => note('square', 440, 440, .1, .12), start: () => note('square', 880, 880, .3, .14), take: () => note('sine', 260, 520, .09, .25), good: () => { note('sine', 520, 1100, .12, .25); note('sine', 780, 1560, .14, .16, .08); },
    miss: () => note('sawtooth', 260, 110, .25, .16), jump: () => note('sine', 240, 760, .18, .22), hit: () => { note('sawtooth', 200, 50, .35, .28); note('square', 90, 40, .3, .2); }, gone: () => note('sine', 900, 300, .2, .16),
    end: () => [523, 659, 784].forEach((f, i) => note('square', f, f, .2, .12, i * .12)), record: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note('square', f, f, .22, .13, i * .11)),
  };
  const noise = name => NOISES[name]();

  // ---- What the games draw with ----
  function put(c, pic, x, y, size, a = 0) { c.save(); c.translate(x, y); c.rotate(a); c.drawImage(pic, -size / 2, -size / 2, size, size); c.restore(); }
  function text(c, words, x, y, px, color = PAPER, edge = 7) {
    c.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = edge * 2; if (edge) c.strokeText(words, x, y); c.fillStyle = color; c.fillText(words, x, y);
  }
  function box(c, x, y, w, h, r, fill, line = 5) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } }
  function envelope(c, x, y, w, a, name) {
    const k = w / 124;
    c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); box(c, -62, -40, 124, 80, 7, PAPER);
    c.beginPath(); c.moveTo(-60, -37); c.lineTo(0, 10); c.lineTo(60, -37); c.lineJoin = 'round'; c.stroke();
    const px = Math.min(28, 92 / Math.max(2, name.length) * 1.3); box(c, -34, -6, 68, 38, 7, RED, 4); text(c, name, 0, 14, px, PAPER, 0); c.restore();
  }
  function urn(c, x, y, w, name) { // y: the slot
    const h = w * .62; box(c, x - w * .44, y, w * .88, h, 12, PAPER, 6); box(c, x - w / 2, y - w * .08, w, w * .16, 12, RED, 6); box(c, x - w * .3, y - w * .022, w * .6, w * .044, 6, INK, 0);
    text(c, `Votez ${name}`, x, y + h * .56, Math.min(w * .17, w * 1.35 / (name.length + 6)), RED, 0);
  }
  function glove(c, x, y, r, open) { // a plain hand, open or closed
    c.save(); c.translate(x, y); c.lineWidth = 5; c.strokeStyle = INK; c.fillStyle = PAPER;
    for (const [a, n] of [[-1.25, .72], [-.42, 1], [-.14, 1.08], [.14, 1.04], [.42, .92]]) { c.save(); c.rotate(a); c.beginPath(); c.roundRect(-r * .17, -r * (.5 + n * open), r * .34, r * (.5 + n * open), r * .17); c.fill(); c.stroke(); c.restore(); }
    c.beginPath(); c.roundRect(-r * .55, -r * .55, r * 1.1, r * 1.15, r * .4); c.fill(); c.stroke(); c.restore();
  }
  function heart(c, x, y, r) { c.fillStyle = RED; c.strokeStyle = PAPER; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 2, y - r * .3, x - r, y - r * 1.4, x, y - r * .4); c.bezierCurveTo(x + r, y - r * 1.4, x + r * 2, y - r * .3, x, y + r); c.stroke(); c.fill(); }
  function rays(c, X, H, spin) { c.fillStyle = SUN; c.fillRect(0, 0, X, H); c.fillStyle = '#ffd84f'; for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI + spin; c.beginPath(); c.moveTo(X / 2, H * .55); c.arc(X / 2, H * .55, X * 1.4, a, a + Math.PI / 12); c.fill(); } }
  function perron(c, x, y, h) { // the column that every Liégeois knows
    c.save(); c.translate(x, y); c.fillStyle = '#eeb300'; c.strokeStyle = '#d99a00'; c.lineWidth = 3;
    for (const [w, a, b] of [[.44, 0, .07], [.34, .07, .14], [.24, .14, .21], [.09, .21, .74], [.17, .74, .79]]) { c.beginPath(); c.rect(-w * h / 2, -b * h, w * h, (b - a) * h); c.fill(); c.stroke(); }
    c.beginPath(); c.ellipse(0, -.85 * h, .06 * h, .075 * h, 0, 0, 7); c.fill(); c.stroke(); c.restore();
  }
  // The small runner. y: the ground under the feet. H: the size of a whole small guy. step: where the legs are
  function runner(c, pic, x, y, H, step, air) {
    const hip = y - H * .3, neck = y - H * .56, swing = air ? .9 : Math.sin(step) * .95, limb = (x0, y0, a, b, l) => { const kx = x0 + Math.sin(a) * l, ky = y0 + Math.cos(a) * l; return [x0, y0, kx, ky, kx + Math.sin(b) * l, ky + Math.cos(b) * l]; };
    const leg = H * .155, arm = H * .12, lines = [[limb(x, neck + H * .06, -swing * 1.1, -swing * 1.1 + 1.2, arm), '#2b63d9'], [limb(x, hip, -swing, Math.min(-swing, -swing * .4) - .35, leg), '#33302e'], [[x, neck, x - H * .01, (neck + hip) / 2, x, hip], '#3b7dff', 1.9], [limb(x, hip, swing, Math.min(swing, swing * .4) - .35, leg), '#4a4542'], [limb(x, neck + H * .06, swing * 1.1, swing * 1.1 + 1.2, arm), '#3b7dff']];
    c.lineCap = c.lineJoin = 'round';
    for (const [p, colour, fat = 1] of lines) for (const [more, ink] of [[H * .045, INK], [0, colour]]) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.lineWidth = H * .065 * fat + more; c.strokeStyle = ink; c.stroke(); }
    put(c, pic, x + H * .03, neck - H * .17, H * .56, air ? -.16 : Math.sin(step * 2) * .05);
  }
  function crate(c, x, y, w, h) { box(c, x - w / 2, y - h, w, h, 5, RED, 4); c.fillStyle = PAPER; c.fillRect(x - w * .3, y - h * .62, w * .6, h * .26); for (const i of [-1, 0, 1]) box(c, x + i * w * .27 - w * .07, y - h - h * .22, w * .14, h * .24, 2, '#6b3e16', 3); }
  function pigeon(c, x, y, r, t) {
    c.save(); c.translate(x, y); c.lineWidth = 4; c.strokeStyle = INK; c.lineJoin = 'round'; c.fillStyle = '#9aa3b5'; c.beginPath(); c.ellipse(0, 0, r, r * .55, 0, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(-r * .95, -r * .35, r * .38, 0, 7); c.fill(); c.stroke(); c.fillStyle = SUN; c.beginPath(); c.moveTo(-r * 1.28, -r * .42); c.lineTo(-r * 1.7, -r * .22); c.lineTo(-r * 1.25, -r * .15); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(-r * 1.02, -r * .42, r * .08, 0, 7); c.fill(); c.fillStyle = '#c3cad8'; c.beginPath(); c.moveTo(-r * .3, 0); c.quadraticCurveTo(r * .2, -Math.sin(t * 16) * r * 1.6, r * .7, 0); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  function flash(words) { const s = document.createElement('span'); s.textContent = words; $('flash').replaceChildren(s); }

  // Where the hand or the face is on the screen
  function place(f, X, Y) {
    const w = video.videoWidth || 3, h = video.videoHeight || 4, t = Y * top, H = Y - t, k = Math.max(X / w, H / h);
    return { x: X / 2 + (f.x - .5) * w * k, y: t + H / 2 + (f.y - .5) * h * k, w: f.w * w * k };
  }

  // ---- The three games ----
  // s: what everybody sees, me: the player. Each gives step(dt, real), hint(), draw(X, Y). In the practice (real is false) nothing moves away and nothing is lost: done says that it was understood
  const RULES = {
    vote(s, me, pack) {
      Object.assign(s, { x: .5, a: 0, held: false, free: 0, fly: [], limit: 30, left: 30, said: 0 });
      const slot = Y => Y * .27, near = () => me.y > me.Y * .56, above = () => Math.abs(me.x - s.x * me.X) < me.X * .21 && me.y < me.Y * .5;
      return {
        step(dt, real) {
          if (real) { s.left -= dt; if (s.left <= 0) s.over = true; if (s.score > 1) s.a += dt * Math.min(2.7, .7 + s.score * .12); }
          s.x = .5 + Math.sin(s.a) * .24; s.said = Math.max(0, s.said - dt);
          for (const e of s.fly) e.t += dt * (e.good ? 4 : 1.5);
          s.fly = s.fly.filter(e => e.t < 1);
          if (!s.held) { if (me.closed && near()) { s.held = true; s.free = 0; noise('take'); } return; }
          s.free = me.grip > .55 ? s.free + dt : 0; // one wrong picture is not an open hand
          if (s.free < .05) return;
          s.held = false;
          const good = above();
          s.fly.push({ x: me.x, y: me.y - me.w * .5, t: 0, good });
          if (good) { s.score++; s.said = .8; s.done = true; noise('good'); navigator.vibrate?.(40); } else noise('miss');
        },
        hint: () => s.held ? above() ? 'Ouvre la main !' : 'Va au-dessus de l’urne' : near() ? me.grip < .55 ? 'Ouvre d’abord la main' : 'Ferme la main' : 'Prends une enveloppe en bas',
        draw(X, Y) {
          const x = s.x * X, y = slot(Y), w = X * .56;
          urn(g, x, y, w, pack.vote);
          for (const [i, a] of [[-1, -.16], [1, .14], [0, .03]]) envelope(g, X / 2 + i * X * .2, Y * .82 + Math.abs(i) * 8, X * .27, a, pack.vote);
          for (const e of s.fly) if (e.good) envelope(g, e.x + (x - e.x) * e.t, e.y + (y - e.y) * e.t, X * .27 * (1 - e.t * .55), 0, pack.vote); else envelope(g, e.x + Math.sin(e.t * 9) * 24, e.y + e.t * e.t * Y * .8, X * .27, Math.sin(e.t * 7) * .5, pack.vote);
          if (me.on && s.held) envelope(g, me.x, me.y - me.w * .5, X * .29, Math.sin(s.all * 5) * .05, pack.vote);
          if (s.said) text(g, 'A voté !', x, y - w * .24, X * .1, SUN);
        },
      };
    },
    catch(s, me, pack) {
      Object.assign(s, { x: .5, y: .5, vx: 0, vy: 0, limit: 15, left: 15, turn: 1, hide: 0, next: 3, pop: [], shy: 0, wrong: 0, no: 0, other: null, soon: 1 });
      const size = () => me.X * Math.max(.24, .42 - s.score * .013), speed = () => Math.min(1.2, .32 + s.score * .05);
      const away = () => { let x, y; do { x = rnd(.18, .82); y = rnd(.24, .78); } while (Math.hypot(x * me.X - me.x, y * me.Y - me.y) < me.X * .4); s.x = x; s.y = y; };
      const aim = () => { const a = rnd(0, 6.28), v = speed(); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v * .6; };
      const fly = o => { if (o.x < .13 && o.vx < 0 || o.x > .87 && o.vx > 0) o.vx *= -1; if (o.y < .2 && o.vy < 0 || o.y > .82 && o.vy > 0) o.vy *= -1; };
      const touch = o => Math.hypot(me.x - o.x * me.X, me.y - o.y * me.Y) < size() * .5 + me.X * .1;
      const NO = [`Non, c’est ${pack.run.name} !`, `Pas ${pack.run.name} !`, `C’est pas ${pack.catch.name} !`];
      return {
        ready() { away(); aim(); },
        step(dt, real) {
          for (const p of s.pop) p.t += dt * 2.4;
          s.pop = s.pop.filter(p => p.t < 1); s.shy = Math.max(0, s.shy - dt); s.wrong = Math.max(0, s.wrong - dt);
          if (real) {
            s.left -= dt; if (s.left <= 0) { s.over = true; return; }
            if (s.hide) { s.hide += dt; if (s.hide > .32 && !s.moved) { away(); aim(); s.moved = true; } if (s.hide > .64) s.hide = 0; } // gone here, back there
            else {
              s.x += s.vx * dt; s.y += s.vy * dt;
              fly(s);
              if (s.score >= 4 && (s.turn -= dt) < 0) { aim(); s.turn = rnd(.5, 1.3); } // from the fourth on, it changes its mind
              if (s.score >= 8 && (s.next -= dt) < 0) { s.hide = .001; s.moved = false; s.next = rnd(2, 3.6); noise('gone'); } // from the eighth on, it disappears
            }
            const o = s.other; // sometimes the other one flies along: not the right head
            if (o) { o.x += o.vx * dt; o.y += o.vy * dt; o.left -= dt; fly(o); if (o.left < 0) { s.other = null; s.soon = rnd(1.2, 3); } }
            else if (s.score > 0 && (s.soon -= dt) < 0) { const v = speed() * .9, side = s.x < .5 ? 1 : -1; s.other = { x: .5 + side * .36, y: rnd(.26, .76), vx: -side * v * .8, vy: rnd(-.4, .4) * v, left: rnd(2.6, 4.4) }; }
          }
          if (!me.closed) return;
          if (!s.hide && touch(s)) {
            s.pop.push({ x: s.x * me.X, y: s.y * me.Y, t: 0 }); s.score++; s.done = true; noise('good'); navigator.vibrate?.(40);
            if (real) { s.left = Math.min(20, s.left + Math.max(.4, 2.6 - s.score * .09)); away(); aim(); }
          } else if (s.other && touch(s.other)) { s.wrong = 1.3; flash(NO[s.no++ % 3]); noise('hit'); navigator.vibrate?.(150); s.left -= 3; s.other = null; s.soon = rnd(1.5, 3); }
          else { noise('miss'); if (real) { s.left -= 1.5; s.shy = .7; aim(); } }
        },
        hint: () => s.wrong ? 'Moins 3 s' : s.shy ? 'Raté ! Moins 1,5 s' : !s.done || s.score < 3 ? me.grip < .5 ? 'Ouvre la main' : 'Ferme la main dessus' : '',
        draw(X, Y) {
          const x = s.x * X, y = s.y * Y, w = size(), k = s.hide ? Math.abs(1 - s.hide / .32) : 1;
          if (!s.done || s.phase !== 'try') { if (Math.hypot(s.vx, s.vy) > .55 && !s.hide) for (const i of [2, 1]) { g.globalAlpha = .16 * (3 - i); put(g, pack.catch.pic, x - s.vx * X * .035 * i, y - s.vy * Y * .035 * i, w); } g.globalAlpha = 1; put(g, pack.catch.pic, x, y, w * k, Math.sin(s.all * 3) * .09); }
          if (s.other) put(g, pack.run.pic, s.other.x * X, s.other.y * Y, w, -Math.sin(s.all * 3) * .09);
          for (const p of s.pop) { g.globalAlpha = 1 - p.t; g.strokeStyle = SUN; g.lineWidth = 9; g.beginPath(); g.arc(p.x, p.y, X * (.14 + p.t * .2), 0, 7); g.stroke(); g.globalAlpha = 1; }
          if (me.on) { g.strokeStyle = me.shut ? RED : PAPER; g.lineWidth = 7; g.beginPath(); g.arc(me.x, me.y, me.w * (.3 + me.grip * .22), 0, 7); g.stroke(); }
        },
      };
    },
    run(s, me, pack) {
      Object.assign(s, { h: 0, v: 0, up: 0, air: false, far: 0, list: [], next: 1.6, lives: 3, safe: 0, slow: 0, legs: 0 });
      const at = .24, pace = () => Math.min(1.6, .58 + s.t * .012) * (1 - s.slow * .5);
      const leap = dt => {
        if (me.wide && !s.air) { s.air = true; s.v = 1.75; s.up = 0; noise('jump'); }
        if (!s.air) return;
        s.up += dt; const soft = me.agape && s.up < .35 && s.v > 0; // the mouth still open: higher
        s.v -= (soft ? 4 : 7) * dt; s.h += s.v * dt;
        if (s.h <= 0) { s.h = s.v = 0; s.air = false; s.done = true; }
      };
      return {
        step(dt, real) {
          leap(dt); s.safe = Math.max(0, s.safe - dt); s.slow = Math.max(0, s.slow - dt * .8);
          const v = real ? pace() : .45; s.legs += dt * (6 + v * 9); s.far += v * dt;
          if (!real) return;
          s.score = Math.floor((s.gone = (s.gone ?? 0) + v * dt) * 8);
          for (const o of s.list) o.x -= v * dt * (o.kind === 'bird' ? 1.18 : 1);
          s.list = s.list.filter(o => o.x > -.2);
          if ((s.next -= dt) < 0) {
            const p = Math.random(), kind = s.score > 120 && p < .22 ? 'bird' : s.score > 60 && p < .5 ? 'two' : 'one';
            s.list.push({ x: 1.15, kind }); s.next = rnd(1.15, Math.max(1.6, 2.3 - s.t * .012));
          }
          for (const o of s.list) if (!s.safe && Math.abs(o.x - at) < (o.kind === 'bird' ? .06 : .075) && (o.kind === 'bird' ? s.h > .09 : s.h < (o.kind === 'two' ? .2 : .1))) {
            s.lives--; s.safe = 1.5; s.slow = 1; noise('hit'); navigator.vibrate?.(150); flash(o.kind === 'bird' ? 'Le pigeon !' : 'Aïe !');
            if (s.lives <= 0) s.over = true;
          }
        },
        hint: () => { const o = s.list.find(q => q.x > at); return s.phase === 'try' ? 'Ouvre la bouche' : o?.kind === 'bird' && o.x < .95 ? 'Pigeon : ferme la bouche !' : s.score < 40 ? 'Ouvre la bouche pour sauter' : ''; },
        draw(X, Y) {
          const H = Y * top, floor = H * .87;
          g.save(); g.beginPath(); g.rect(0, 0, X, H); g.clip(); rays(g, X, H, s.all * .1);
          for (let i = 0; i < 3; i++) perron(g, ((i * .7 - s.far * .35) % 2.1 + 2.1) % 2.1 * X - X * .3, floor, H * .5);
          g.fillStyle = '#46a35c'; g.fillRect(0, floor, X, H); g.fillStyle = INK; g.fillRect(0, floor - 2, X, 6); g.fillStyle = '#388a4b';
          for (let i = 0; i < 9; i++) g.fillRect(((i * .16 - s.far) % 1.44 + 1.44) % 1.44 * X - X * .2, floor + H * .05, X * .06, 6);
          for (const o of s.list) if (o.kind === 'bird') pigeon(g, o.x * X, floor - H * .56, H * .055, s.all); else { crate(g, o.x * X, floor, X * .11, H * .1); if (o.kind === 'two') crate(g, o.x * X, floor - H * .1, X * .11, H * .1); }
          if (!s.safe || Math.floor(s.all * 12) % 2) runner(g, pack.run.pic, at * X, floor - s.h * H, H * .42, s.legs, s.air);
          g.restore(); g.fillStyle = INK; g.fillRect(0, H - 4, X, 9);
          for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.lives ? 1 : .25; heart(g, X / 2 + 40 - i * 34, 36, 11); g.globalAlpha = 1; }
          if (me.on && s.zero) { g.strokeStyle = me.agape ? RED : PAPER; g.lineWidth = 7; g.beginPath(); g.ellipse(me.x, me.y + me.w * .38, me.w * .2, me.w * (me.agape ? .2 : .06), 0, 0, 7); g.stroke(); }
        },
      };
    },
  };

  // What the three share: the hand or the face in the circle, one try, 3, 2, 1, then the game
  function start(id, pack, learnt) {
    const { hand } = GAMES[id], f = hand ? See.hand : See.face, me = { on: false, x: 0, y: 0, w: 1, X: 1, Y: 1, grip: 1, shut: false, closed: false, agape: false, wide: false };
    const s = { id, phase: 'find', score: 0, over: false, done: false, t: 0, all: 0, still: 0, wait: 0, zero: null }, game = RULES[id](s, me, pack);
    const look = () => {
      me.X = canvas.clientWidth; me.Y = canvas.clientHeight; me.on = f.on; Object.assign(me, place(f, me.X, me.Y));
      me.closed = me.wide = false;
      if (hand) { me.grip = f.open; if (!me.shut && f.open < .35) me.shut = me.closed = true; else if (f.open > .55) me.shut = false; }
      else { const o = f.open - (s.zero?.open ?? 0); if (!me.agape && o > .07) me.agape = me.wide = true; else if (o < .045) me.agape = false; }
    };
    const count = () => { s.phase = 'count'; s.wait = 2.4; };
    s.step = dt => {
      s.all += dt; look();
      if (!f.on) return; // nothing moves and nothing is lost while the camera does not see the player
      if (s.phase === 'find') {
        const good = hand ? Math.abs(f.x - .5) < .3 && f.w > .1 && f.open > .5 : Math.abs(f.x - .5) < .22 && f.w > .16 && f.w < .8 && f.open < .1;
        s.still = good ? s.still + dt : 0;
        if (s.still > .6) { s.zero = { ...f }; noise('beep'); if (learnt) count(); else s.phase = 'try'; }
      } else if (s.phase === 'try') {
        if (!s.done) game.step(dt, false); else { if (!s.wait) flash('Oui !'); s.wait += dt; if (id === 'vote') game.step(dt, false); if (s.wait > .9) count(); }
      } else if (s.phase === 'count') {
        const n = Math.ceil(s.wait / .8);
        s.wait -= dt;
        if (Math.ceil(s.wait / .8) < n) noise(n === 1 ? 'start' : 'beep');
        if (s.wait <= 0) { s.phase = 'play'; s.score = 0; s.list &&= []; s.held = false; game.ready?.(); flash('C’est parti !'); }
      } else { s.t += dt; game.step(dt, true); }
    };
    s.draw = (X, Y) => {
      const middle = Y * top + (Y - Y * top) / 2, n = Math.ceil(s.wait / .8);
      game.draw(X, Y);
      const lost = !f.on ? hand ? 'Montre ta main' : 'Mets ta tête ici' : s.phase !== 'find' ? '' : Math.abs(f.x - .5) > (hand ? .3 : .22) ? 'Au milieu' : f.w < (hand ? .1 : .16) ? 'Plus près' : hand && f.open <= .5 ? 'Ouvre la main' : !hand && f.w > .8 ? 'Recule un peu' : !hand && f.open >= .1 ? 'Ferme la bouche' : 'Reste comme ça';
      if (lost) { g.save(); g.strokeStyle = PAPER; g.lineWidth = 7; g.setLineDash([18, 14]); g.lineDashOffset = -s.all * 40; g.beginPath(); g.ellipse(X / 2, middle, X * .24, X * .3, 0, 0, 7); g.stroke(); g.restore(); }
      const words = lost || (s.phase === 'try' && s.done || s.phase === 'count' || s.over ? '' : game.hint());
      if (words) text(g, words, X / 2, Y - 46, Math.min(38, X * 1.75 / words.length));
      if (!lost && s.phase === 'count' && n > 0) text(g, String(n), X / 2, middle, X * .42, SUN, 10);
      if (s.limit && s.phase === 'play') { const low = s.left < 5; g.fillStyle = INK; g.fillRect(0, Y - 16, X, 16); g.fillStyle = low ? RED : SUN; g.fillRect(0, Y - 12, X * clamp(s.left / (id === 'catch' ? 20 : s.limit), 0, 1), 9); if (low && s.left > 0) text(g, String(Math.ceil(s.left)), X / 2, 60, 46, SUN); }
    };
    return s;
  }

  // The little scene before each game, on 320 by 240
  function demo(c, id, t, pack) {
    c.clearRect(0, 0, 320, 240);
    if (id === 'vote') { const k = t % 3 / 3, hold = k > .25 && k < .75, m = clamp((k - .3) / .35, 0, 1), y = 190 - m * 112; urn(c, 160, 62, 130, pack.vote); for (const i of [-1, 1]) envelope(c, 160 + i * 62, 206, 72, i * .12, pack.vote); if (k < .25) envelope(c, 160, 206, 72, 0, pack.vote); else if (hold) envelope(c, 160, y - 16, 72, 0, pack.vote); glove(c, 176, k < .75 ? y + 20 : 98, 24, hold ? .25 : 1); }
    else if (id === 'catch') { const k = t % 2.2 / 2.2, got = k > .55, x = got ? 200 : 60 + k / .55 * 140, y = got ? 106 : 106 - Math.sin(k / .55 * Math.PI) * 40; put(c, pack.catch.pic, x, y, got ? 96 : 120, 0); glove(c, 208, got ? 126 : 160, 36, got ? .25 : 1); }
    else {
      const k = t % 2 / 2, up = clamp(Math.sin((k - .3) / .5 * Math.PI), 0, 1) * (k > .3 && k < .8 ? 1 : 0), open = k > .28 && k < .55;
      c.fillStyle = '#46a35c'; c.fillRect(0, 176, 190, 64); c.save(); c.beginPath(); c.rect(0, 0, 190, 240); c.clip(); crate(c, 250 - k * 260, 176, 34, 26); runner(c, pack.run.pic, 72, 176 - up * 62, 120, t * 12, up > 0); c.restore(); c.fillStyle = INK; c.fillRect(190, 0, 5, 240);
      c.lineWidth = 5; c.strokeStyle = INK; c.fillStyle = PAPER; c.beginPath(); c.arc(258, 112, 46, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; for (const e of [-16, 16]) { c.beginPath(); c.arc(258 + e, 102, 5, 0, 7); c.fill(); } c.beginPath(); if (open) { c.ellipse(258, 134, 12, 14, 0, 0, 7); c.fill(); } else { c.moveTo(244, 132); c.lineTo(272, 132); c.stroke(); }
    }
  }
  const wipe = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); for (const i of ['flash', 'score', 'count']) $(i).replaceChildren(); $('count').className = ''; };

  // Plays one game. need: the score to beat and by whom, asked again at every moment. Gives the score, or null if it was left
  async function run(id, { title, pack, learnt, need, who }) {
    const now = ++turn, count = $('count'), alive = () => now === turn, part = GAMES[id].hand ? 'hand' : 'face';
    let left = false, failed = false, ready = false;
    engine = null; ({ top } = GAMES[id]);
    wipe();
    $('play').style.setProperty('--top', `${top * 100}%`); $('play').hidden = false;
    $('quit').onclick = () => { left = true; };
    const away = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', away);
    try {
      const make = (what, words) => Object.assign(document.createElement(what), { textContent: words }), scene = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }), button = Object.assign(make('button', ''), { type: 'button', className: 'go', disabled: true, onclick: () => { ready = true; } }), c = scene.getContext('2d'), how = make('p', GAMES[id].how);
      count.className = 'card'; count.replaceChildren(make('div', title), scene, how, button);
      See.load(part).catch(() => { failed = true; });
      const from = performance.now();
      while (alive() && !left && !failed && !(See.ready(part) && ready)) {
        const at = await tick(), ok = See.ready(part), words = ok ? `${who}, à toi` : `Je me réveille… ${Math.round(See.progress() * 100)} %`;
        c.setTransform(2, 0, 0, 2, 0, 0); demo(c, id, (at - from) / 1000, pack);
        if (button.textContent !== words) button.textContent = words;
        button.disabled = !ok;
      }
      if (failed && alive()) { how.textContent = 'Pas de connexion, je ne peux pas te voir bouger. Réessaie.'; button.remove(); await new Promise(r => setTimeout(r, 3000)); }
      if (!alive() || left || failed) return null;
      wipe();
      See.start(video, part);
      const s = engine = start(id, pack, learnt), big = make('div', ''), small = make('small', '');
      $('score').replaceChildren(big, small);
      let ahead = false, last = performance.now();
      const frame = at => {
        const X = canvas.clientWidth, Y = canvas.clientHeight, k = Math.min(2, devicePixelRatio || 1), dt = clamp((at - last) / 1000, 0, .05), goal = need();
        if (canvas.width !== Math.round(X * k) || canvas.height !== Math.round(Y * k)) { canvas.width = Math.round(X * k); canvas.height = Math.round(Y * k); }
        last = at; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, X, Y);
        if (!s.over) s.step(dt);
        s.draw(X, Y);
        big.textContent = s.phase === 'play' ? s.score + GAMES[id].unit : s.phase === 'try' ? 'Essaie' : '';
        small.textContent = goal && s.phase === 'play' && !ahead ? `${goal.name} : ${goal.score}` : '';
        if (goal && !ahead && s.phase === 'play' && s.score > goal.score) { ahead = true; big.className = 'ahead'; flash('Tu es devant !'); noise('good'); }
      };
      while (alive() && !left && !s.over) frame(await tick());
      if (!alive() || left) return null;
      navigator.vibrate?.(250); noise('end');
      const end = performance.now();
      count.textContent = 'Fini !';
      while (alive() && performance.now() - end < 1500) frame(await tick());
      return alive() ? s.score : null;
    } finally {
      document.removeEventListener('visibilitychange', away);
      if (alive()) { See.stop(); $('play').hidden = true; wipe(); clearTimeout(closing); closing = setTimeout(close, 20000); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  return { GAMES, open, run, noise, envelope, runner, get engine() { return engine; } };
})();
