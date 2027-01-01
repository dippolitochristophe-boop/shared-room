// The shops of the game "J’arrive dans 5 minutes". One per line: the name | what the shopkeeper says. Lines can be added, changed or removed freely.
// The building follows the words of the name: pizza, kebab, bar, restaurant (Emirates: a palace by the sea), discothèque. Any other name gets a plain shop
const SHOPS = `
Pizza Mario | Ca fera 50 euros Madame Lisa
Kebab Mokhtar | Salade, tomate, oignon ?
Bar Le Cuivre 5 | T'as soif ?
Restaurant Emirates Sea | Sharjah vie sinon quelle vie
Discothèque Le Jason | Un dernier verre?
Discothèque La Prova | Wallah bonne ambiance
`;

// The games: vote with the hand, catch with the hand, run and dive with the mouth, drive by leaning. All seen by the selfie camera
const Play = (() => {
  const $ = id => document.getElementById(id), video = $('video'), canvas = $('canvas'), g = canvas.getContext('2d'), INK = '#1c120c', PAPER = '#fffaf0', RED = '#e3291d', SUN = '#ffc917';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), tick = () => new Promise(requestAnimationFrame);
  // top: the part of the screen kept for the drawing, above the player
  const GAMES = {
    vote: { hand: true, top: 0, how: 'Ferme la main sur une enveloppe. Ouvre-la au-dessus de l’urne.', unit: '', count: ['vote', 'votes'] },
    catch: { hand: true, top: 0, how: 'Ferme la main sur sa tête. Une prise te rend du temps, un raté t’en prend.', unit: '', count: ['prise', 'prises'] },
    run: { hand: false, top: .52, how: 'Ouvre la bouche : il saute. Plus longtemps, il saute plus haut.', unit: '\u00a0m', count: ['mètre', 'mètres'] },
    zombie: { hand: false, top: .52, how: 'Ouvre la bouche pour sauter les packs de bière. Un fantôme arrive ? Ferme la bouche.', unit: '\u00a0m', count: ['mètre', 'mètres'] },
    dive: { hand: false, top: .52, how: 'Bouche ouverte, il remonte. Bouche fermée, il descend. Évite les requins, et va respirer en haut.', unit: '\u00a0m', count: ['mètre', 'mètres'] },
    drive: { hand: false, top: .52, how: 'Penche-toi à gauche ou à droite pour changer de file. Une flèche ? Penche-toi et tiens bon.', unit: '\u00a0m', count: ['mètre', 'mètres'] },
  };
  let engine = null, top = 0, stream = null, sound = null, turn = 0, closing = 0, numbers = '';

  // ---- Camera. The first thing after a touch, or an iPhone refuses ----
  async function open() {
    clearTimeout(closing);
    sound ??= window.AudioContext ? new AudioContext() : null;
    sound?.resume().catch(() => {});
    if (stream?.active) return true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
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
    bell: () => [0, .16, .42, .58].forEach(t => note('sine', 1320, 1180, .14, .25, t)), miss: () => note('sawtooth', 260, 110, .25, .16), jump: () => note('sine', 240, 760, .18, .22), hit: () => { note('sawtooth', 200, 50, .35, .28); note('square', 90, 40, .3, .2); }, gone: () => note('sine', 900, 300, .2, .16),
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
  function runner(c, pic, x, y, H, step, air, zombie = false) {
    const hip = y - H * .3, neck = y - H * .56, swing = air ? .9 : Math.sin(step) * .95, limb = (x0, y0, a, b, l) => { const kx = x0 + Math.sin(a) * l, ky = y0 + Math.cos(a) * l; return [x0, y0, kx, ky, kx + Math.sin(b) * l, ky + Math.cos(b) * l]; };
    const leg = H * .155, arm = H * .12, stiff = d => [x, neck + H * (.06 + d), x + H * .16, neck + H * (.03 + d + Math.sin(step + d * 40) * .012), x + H * .29, neck + H * (.05 + d)], lines = zombie ? [[limb(x, hip, -swing, Math.min(-swing, -swing * .4) - .35, leg), '#33302e'], [stiff(0), '#566773'], [[x, neck, x - H * .01, (neck + hip) / 2, x, hip], '#6b7f8f', 1.9], [limb(x, hip, swing, Math.min(swing, swing * .4) - .35, leg), '#4a4542'], [stiff(.06), '#6b7f8f']] : [[limb(x, neck + H * .06, -swing * 1.1, -swing * 1.1 + 1.2, arm), '#2b63d9'], [limb(x, hip, -swing, Math.min(-swing, -swing * .4) - .35, leg), '#33302e'], [[x, neck, x - H * .01, (neck + hip) / 2, x, hip], '#3b7dff', 1.9], [limb(x, hip, swing, Math.min(swing, swing * .4) - .35, leg), '#4a4542'], [limb(x, neck + H * .06, swing * 1.1, swing * 1.1 + 1.2, arm), '#3b7dff']];
    c.lineCap = c.lineJoin = 'round';
    for (const [p, colour, fat = 1] of lines) for (const [more, ink] of [[H * .045, INK], [0, colour]]) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.lineWidth = H * .065 * fat + more; c.strokeStyle = ink; c.stroke(); }
    if (zombie) for (const d of [0, .06]) { c.beginPath(); c.arc(x + H * .31, neck + H * (.055 + d), H * .04, 0, 7); c.fillStyle = '#9fdc72'; c.fill(); c.lineWidth = H * .022; c.strokeStyle = INK; c.stroke(); }
    put(c, pic, x + H * .03, neck - H * .17, H * .56, air ? -.16 : Math.sin(step * 2) * .05);
  }
  function crate(c, x, y, w, h) { box(c, x - w / 2, y - h, w, h, 5, RED, 4); c.fillStyle = PAPER; c.fillRect(x - w * .3, y - h * .62, w * .6, h * .26); for (const i of [-1, 0, 1]) box(c, x + i * w * .27 - w * .07, y - h - h * .22, w * .14, h * .24, 2, '#6b3e16', 3); }
  // A head turned into a zombie: green, sleepy drawn eyes, a plaster. eyes: where they are on the picture, from 0 to 1
  function zombied(pic, eyes = [[.394, .518], [.573, .5]]) {
    const n = pic.width, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), q = c.getContext('2d');
    q.drawImage(pic, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = '#a4e076'; q.fillRect(0, 0, n, n); q.globalCompositeOperation = 'destination-in'; q.drawImage(pic, 0, 0); q.globalCompositeOperation = 'source-over'; q.scale(n, n); q.lineCap = q.lineJoin = 'round'; q.strokeStyle = INK;
    eyes.forEach(([x, y], i) => {
      const r = i ? .074 : .087, lid = i ? -.018 : .004; q.lineWidth = .015; q.beginPath(); q.arc(x, y, r, 0, 7); q.fillStyle = '#fff7c9'; q.fill(); q.save(); q.clip(); q.fillStyle = INK; q.beginPath(); q.arc(x + (i ? .02 : -.018), y + .03, .02, 0, 7); q.fill(); q.fillStyle = '#7fbf55'; q.fillRect(x - r, y - r, r * 2, r + lid); q.restore();
      q.beginPath(); q.arc(x, y, r, 0, 7); q.stroke(); q.beginPath(); q.moveTo(x - r, y + lid); q.lineTo(x + r, y + lid); q.stroke();
    });
    q.save(); q.translate(.55, .2); q.rotate(-.22); q.lineWidth = .013; q.beginPath(); q.roundRect(-.11, -.04, .22, .08, .03); q.fillStyle = PAPER; q.fill(); q.stroke(); q.fillStyle = '#d8c9a8'; q.fillRect(-.035, -.03, .07, .06); q.restore();
    return c;
  }
  function ghost(c, x, y, r, t, kind) { // more silly than frightening
    const sway = Math.sin(t * 5) * r * .08;
    c.save(); c.translate(x, y + Math.sin(t * 3 + kind) * r * .12); c.rotate(Math.sin(t * 2.4 + kind) * .12); c.lineWidth = r * .1; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.fillStyle = ['#fffaf0', '#d9f3ff', '#ffe1ee'][kind];
    for (const k of [-1, 1]) { c.beginPath(); c.ellipse(k * r * .92, -r * .22 - Math.abs(Math.sin(t * 6)) * r * .2, r * .3, r * .17, k * -.7, 0, 7); c.fill(); c.stroke(); }
    c.beginPath(); c.moveTo(-r * .78, r * .8); c.lineTo(-r * .78, -r * .2); c.arc(0, -r * .2, r * .78, Math.PI, 0); c.lineTo(r * .78, r * .8 + sway); for (const [i, up] of [[.52, .52], [.26, .84], [0, .52], [-.26, .84], [-.52, .52], [-.78, .8]]) c.lineTo(r * i, r * up + sway * (i > 0 ? 1 : -1)); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = r * .07; for (const [ex, er, px, py] of [[-.27, .22, .5, .3], [.25, .28, -.45, -.2]]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(r * ex, -r * .3, r * er, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(r * (ex + px * er), r * (-.3 + py * er), r * .08, 0, 7); c.fill(); }
    c.fillStyle = '#7d0f12'; c.beginPath(); c.ellipse(-r * .04, r * .2, r * .24, r * .19, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#ff7fa8'; c.beginPath(); c.roundRect(-r * .1, r * .2, r * .2, r * .36, r * .1); c.fill(); c.stroke();
    if (kind === 1) { c.fillStyle = INK; c.fillRect(-r * .5, -r * 1.12, r, r * .14); c.fillRect(-r * .32, -r * 1.55, r * .64, r * .48); c.fillStyle = RED; c.fillRect(-r * .32, -r * 1.22, r * .64, r * .1); } // a top hat
    if (kind === 2) { c.fillStyle = RED; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, -r * .98); c.lineTo(k * r * .38, -r * 1.24); c.lineTo(k * r * .38, -r * .76); c.closePath(); c.fill(); c.stroke(); } } // a bow
    c.restore();
  }
  function pack6(c, x, y, w, h) { // a pack of beers, seen from the front
    for (const i of [-1, 0, 1]) { const bx = x + i * w * .3; box(c, bx - w * .065, y - h * 1.32, w * .13, h * .5, 3, '#6b3e16', 3); box(c, bx - w * .08, y - h * 1.38, w * .16, h * .12, 2, SUN, 2.5); box(c, bx - w * .13, y - h * .95, w * .26, h * .5, 5, '#8a531f', 3); }
    box(c, x - w / 2, y - h * .62, w, h * .62, 5, RED, 4); c.fillStyle = PAPER; c.beginPath(); c.ellipse(x, y - h * .31, w * .27, h * .2, 0, 0, 7); c.fill(); text(c, 'BIÈRE', x, y - h * .3, w * .17, RED, 0);
  }
  function pigeon(c, x, y, r, t) {
    c.save(); c.translate(x, y); c.lineWidth = 4; c.strokeStyle = INK; c.lineJoin = 'round'; c.fillStyle = '#9aa3b5'; c.beginPath(); c.ellipse(0, 0, r, r * .55, 0, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(-r * .95, -r * .35, r * .38, 0, 7); c.fill(); c.stroke(); c.fillStyle = SUN; c.beginPath(); c.moveTo(-r * 1.28, -r * .42); c.lineTo(-r * 1.7, -r * .22); c.lineTo(-r * 1.25, -r * .15); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(-r * 1.02, -r * .42, r * .08, 0, 7); c.fill(); c.fillStyle = '#c3cad8'; c.beginPath(); c.moveTo(-r * .3, 0); c.quadraticCurveTo(r * .2, -Math.sin(t * 16) * r * 1.6, r * .7, 0); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  // The diver, flat in the water. u: the size of the head
  function diver(c, pic, x, y, u, t, lean) {
    const line = (p, w, colour) => { for (const [more, ink] of [[u * .09, INK], [0, colour]]) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.lineWidth = w + more; c.strokeStyle = ink; c.stroke(); } }, kick = Math.sin(t * 9) * u * .2;
    c.save(); c.translate(x, y); c.rotate(lean); c.lineCap = c.lineJoin = 'round';
    for (const k of [-1, 1]) { const fx = -u * 1.62, fy = u * .16 + k * kick; line([-u * 1.05, u * .16, fx, fy], u * .12, '#f0b48c'); c.beginPath(); c.moveTo(fx, fy - u * .05); c.lineTo(fx - u * .42, fy - u * .16 + k * kick * .5); c.lineTo(fx - u * .42, fy + u * .16 + k * kick * .5); c.closePath(); c.fillStyle = SUN; c.fill(); c.lineWidth = u * .05; c.strokeStyle = INK; c.stroke(); }
    line([-u * .3, u * .14, -u * 1.0, u * .16], u * .34, RED); for (const i of [.5, .72, .94]) { c.beginPath(); c.moveTo(-u * i, 0); c.lineTo(-u * i, u * .3); c.lineWidth = u * .08; c.strokeStyle = PAPER; c.stroke(); }
    line([-u * .3, u * .24, u * .16, u * .6, u * .62 + Math.sin(t * 5) * u * .08, u * .52], u * .12, '#f0b48c');
    line([-u * .3, -u * .08, -u * .36, -u * .62, -u * .26, -u * .66], u * .06, '#4fd6a2');
    c.rotate(-lean * .5); c.drawImage(pic, -u / 2, -u / 2, u, u);
    line([-u * .3, 0, -u * .22, u * .01], u * .05, INK); c.beginPath(); c.roundRect(-u * .22, -u * .09, u * .42, u * .2, u * .08); c.fillStyle = '#bff1ff77'; c.fill(); c.lineWidth = u * .05; c.strokeStyle = INK; c.stroke(); c.lineWidth = u * .022; c.strokeStyle = SUN; c.stroke();
    c.restore();
  }
  // A shark that looks to the left. L: its length. bite: how open the mouth is. kind: who it is
  function shark(c, x, y, L, t, bite, kind) {
    const h = L * .3, skin = ['#8294ad', '#6fa3a8', '#a58bb5'][kind], tail = Math.sin(t * 8 + kind) * h * .3, open = .28 + bite * .5;
    const shape = (fill, draw) => { c.beginPath(); draw(); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); };
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 4 + kind) * .05); c.lineWidth = L * .032; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round';
    shape(skin, () => { c.moveTo(L * .36, 0); c.lineTo(L * .56, -h * .75 + tail); c.lineTo(L * .5, tail * .5); c.lineTo(L * .55, h * .6 + tail); });
    shape(skin, () => { c.moveTo(-L * .02, -h * .42); c.lineTo(L * .13, -h * 1.05); c.lineTo(L * .2, -h * .35); });
    shape(skin, () => { c.moveTo(-L * .5, -h * .12); c.quadraticCurveTo(-L * .3, -h * .72, L * .02, -h * .52); c.quadraticCurveTo(L * .28, -h * .36, L * .42, 0); c.quadraticCurveTo(L * .2, h * .58, -L * .12, h * .56); c.quadraticCurveTo(-L * .34, h * .54, -L * .44, h * .28); });
    c.beginPath(); c.moveTo(L * .3, h * .16); c.quadraticCurveTo(L * .1, h * .52, -L * .12, h * .5); c.quadraticCurveTo(-L * .16, h * .3, L * .3, h * .16); c.fillStyle = PAPER; c.fill();
    shape('#7d0f12', () => { c.moveTo(-L * .49, -h * .06); c.quadraticCurveTo(-L * .28, h * .04, -L * .1, -h * .12); c.quadraticCurveTo(-L * .12, h * (.16 + open * .5), -L * .3, h * (.2 + open * .55)); c.quadraticCurveTo(-L * .42, h * (.12 + open * .5), -L * .49, -h * .06); }); // the big laugh
    c.fillStyle = '#ff7fa8'; c.beginPath(); c.ellipse(-L * .27, h * (.14 + open * .38), L * .08, h * .1, 0, 0, 7); c.fill();
    c.lineWidth = L * .014; for (const [i, w, d] of [[-.44, .05, .2], [-.36, .045, .34], [-.29, .06, .18], [-.2, .05, .3], [-.14, .035, .16]]) { c.beginPath(); c.moveTo(L * (i - w / 2), -h * .03); c.lineTo(L * i, h * (d * (.6 + open * .5))); c.lineTo(L * (i + w / 2), -h * .03); c.closePath(); c.fillStyle = kind === 2 && i === -.36 ? SUN : PAPER; c.fill(); c.stroke(); } // crooked teeth
    c.lineWidth = L * .022; for (const [ex, ey, r, px, py] of [[-.3, -.52, .062, -.4, .35], [-.17, -.6, .078, .45, -.3]]) { c.beginPath(); c.arc(L * ex, h * ey, L * r, 0, 7); c.fillStyle = PAPER; c.fill(); c.stroke(); c.beginPath(); c.arc(L * (ex + px * r), h * ey + L * py * r, L * (kind === 2 ? .014 : .024), 0, 7); c.fillStyle = INK; c.fill(); } // eyes that do not look at the same thing
    if (kind === 0) { c.fillStyle = PAPER; c.beginPath(); c.moveTo(-L * .14, h * .46); c.lineTo(L * .1, h * .44); c.lineTo(-L * .03, h * 1.02); c.closePath(); c.fill(); c.stroke(); c.fillStyle = RED; for (const [a, b] of [[-.06, .6], [.01, .56], [-.03, .78]]) { c.beginPath(); c.arc(L * a, h * b, L * .014, 0, 7); c.fill(); } } // a napkin: it is dinner time
    if (kind === 1) { c.fillStyle = '#6b3e16'; c.beginPath(); c.ellipse(-L * .43, -h * .2, L * .075, h * .1, -.35, 0, 7); c.ellipse(-L * .33, -h * .2, L * .075, h * .1, .35, 0, 7); c.fill(); c.stroke(); } // a moustache
    if (kind === 2) { c.fillStyle = '#4fd6a2'; c.beginPath(); c.moveTo(-L * .1, -h * .64); c.lineTo(L * .03, -h * 1.5); c.lineTo(L * .09, -h * .5); c.closePath(); c.fill(); c.stroke(); c.fillStyle = SUN; c.beginPath(); c.arc(L * .03, -h * 1.5, L * .032, 0, 7); c.fill(); c.stroke(); } // a party hat
    c.restore();
  }
  // ---- J’arrive dans 5 minutes: what it draws with. x, y: the ground under the thing. u: the width of a lane there ----
  function shape(c, fill, points, line = 0) { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); } }
  function disc(c, x, y, r, fill, line = 0, ry = r) { c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } }
  function fitted(c, words, x, y, wide, px, color, edge = 0) { c.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`; text(c, words, x, y, px * Math.min(1, wide / Math.max(1, c.measureText(words).width)), color, edge); }
  function car(c, pic, x, y, u, t, lean) { // from behind. The driver looks at us, never at the road
    c.save(); c.translate(x, y); c.rotate(lean * .1); const l = u * .035;
    for (const k of [-1, 1]) box(c, k * u * .3 - u * .09, -u * .17, u * .18, u * .19, u * .04, '#2b2522', l);
    c.save(); c.translate(0, -u * .68); c.rotate(lean * .28 + Math.sin(t * 7) * .03); box(c, -u * .13, -u * .04, u * .26, u * .2, u * .06, '#3b7dff', l); put(c, pic, 0, -u * .3 + Math.abs(Math.sin(t * 9)) * u * .025, u * .74); c.restore();
    shape(c, '#e8432e', [[-u * .29, -u * .66], [u * .29, -u * .66], [u * .4, -u * .36], [-u * .4, -u * .36]], l);
    shape(c, '#bfe6f2', [[-u * .23, -u * .61], [u * .23, -u * .61], [u * .31, -u * .39], [-u * .31, -u * .39]], l * .7);
    box(c, -u * .44, -u * .4, u * .88, u * .3, u * .08, '#e8432e', l); for (const k of [-1, 1]) box(c, k * u * .34 - u * .07, -u * .34, u * .14, u * .1, u * .03, SUN, l * .7);
    box(c, -u * .17, -u * .29, u * .34, u * .12, u * .02, PAPER, l * .6); text(c, '5 MIN', 0, -u * .227, u * .1, RED, 0); box(c, -u * .46, -u * .14, u * .92, u * .07, u * .03, '#8b8580', l * .7);
    c.restore();
  }
  function cone(c, x, y, u) { const l = Math.max(1.5, u * .03); box(c, x - u * .17, y - u * .07, u * .34, u * .07, 2, '#ff7a1a', l); shape(c, '#ff7a1a', [[x - u * .11, y - u * .07], [x - u * .03, y - u * .5], [x + u * .03, y - u * .5], [x + u * .11, y - u * .07]], l); shape(c, PAPER, [[x - u * .083, y - u * .2], [x - u * .055, y - u * .34], [x + u * .055, y - u * .34], [x + u * .083, y - u * .2]]); }
  function barrier(c, x, y, u) { const l = Math.max(1.5, u * .03); for (const k of [-1, 1]) box(c, x + k * u * .32 - u * .03, y - u * .5, u * .06, u * .5, 1, '#8b8580', l); box(c, x - u * .44, y - u * .55, u * .88, u * .24, u * .03, PAPER, l); for (const i of [-1, 0, 1]) shape(c, RED, [[x + u * (i * .28 - .1), y - u * .33], [x + u * (i * .28 - .01), y - u * .53], [x + u * (i * .28 + .11), y - u * .53], [x + u * (i * .28 + .02), y - u * .33]]); }
  function signal(c, x, y, u, green) { const l = Math.max(1.5, u * .035); box(c, x - u * .3, y - u * 2.02, u * .6, u * 1.08, u * .12, '#2b2522', l); disc(c, x, y - u * 1.74, u * .21, green ? '#5b2420' : '#ff3b2b', l); disc(c, x, y - u * 1.23, u * .21, green ? '#3dff7a' : '#1f4a2c', l); if (!green) barrier(c, x, y, u); else shape(c, '#3dff7a', [[x - u * .24, y], [x, y - u * .2], [x + u * .24, y], [x, y - u * .07]]); }
  function granny(c, x, y, u, t, way) {
    const l = Math.max(1.5, u * .03), step = Math.sin(t * 5) * u * .06; c.save(); c.translate(x, y); c.scale(way, 1);
    for (const k of [-1, 1]) box(c, k * step - u * .05, -u * .16, u * .11, u * .16, 2, '#6b3e16', l);
    shape(c, '#8e4fc2', [[-u * .13, -u * .74], [u * .13, -u * .74], [u * .22, -u * .13], [-u * .22, -u * .13]], l); disc(c, -u * .13, -u * 1.06, u * .09, '#e9e6e2', l); disc(c, 0, -u * .9, u * .19, '#f3c39d', l);
    c.beginPath(); c.arc(0, -u * .93, u * .2, Math.PI * .95, Math.PI * 1.9); c.closePath(); c.fillStyle = '#e9e6e2'; c.fill(); c.lineWidth = l; c.strokeStyle = INK; c.stroke(); disc(c, u * .08, -u * .88, u * .06, '#fff', l * .8);
    c.beginPath(); c.moveTo(u * .1, -u * .58); c.lineTo(u * .36, -u * .56); c.lineTo(u * .4, -u * .1); c.lineWidth = l * 1.6; c.stroke(); box(c, u * .3, -u * .5, u * .28, u * .4, u * .04, '#2f8f5b', l); c.fillStyle = RED; c.fillRect(u * .31, -u * .34, u * .26, u * .06); c.fillRect(u * .42, -u * .49, u * .05, u * .38); disc(c, u * .44, -u * .05, u * .06, INK);
    c.restore();
  }
  function tram(c, x, y, u, side) { // side: where its tail is. x: its middle, over two lanes
    const l = Math.max(1.5, u * .035), w = u * 1.9, tail = u * 2.6; c.save(); c.translate(x, y); c.scale(-side, 1); // now it drives to the right
    box(c, -w / 2 - tail, -u * 1.5, w + tail, u * 1.38, u * .16, PAPER, l); c.fillStyle = RED; c.fillRect(-w / 2 - tail + l, -u * .62, w + tail - l * 2, u * .34); for (let i = 0; i < 6; i++) box(c, w / 2 - u * (.5 + i * .68), -u * 1.3, u * (i ? .54 : .4), u * .5, u * .05, i ? '#9fd6e8' : '#d9f3ff', l);
    for (const i of [1, 3, 4]) { disc(c, w / 2 - u * (.24 + i * .68), -u * .98, u * .12, '#f3c39d', l * .7); } disc(c, w / 2 - u * .1, -u * .45, u * .09, SUN, l); for (let i = 0; i < 4; i++) disc(c, w / 2 - u * (.35 + i * .95), -u * .07, u * .11, '#2b2522'); c.restore();
  }
  function cow(c, x, y, u) { const l = Math.max(1.5, u * .03); for (const i of [-.26, -.12, .12, .26]) box(c, x + u * i - u * .045, y - u * .28, u * .09, u * .28, 2, PAPER, l); box(c, x - u * .36, y - u * .7, u * .72, u * .48, u * .18, PAPER, l); disc(c, x - u * .16, y - u * .5, u * .11, INK); disc(c, x + u * .2, y - u * .4, u * .09, INK); for (const k of [-1, 1]) { shape(c, SUN, [[x + k * u * .1, y - u * .98], [x + k * u * .22, y - u * 1.1], [x + k * u * .17, y - u * .92]], l); disc(c, x + k * u * .25, y - u * .86, u * .09, PAPER, l, u * .05); } box(c, x - u * .17, y - u * .98, u * .34, u * .42, u * .13, PAPER, l); disc(c, x, y - u * .62, u * .17, '#ff9fb8', l, u * .1); for (const k of [-1, 1]) { disc(c, x + k * u * .07, y - u * .62, u * .022, INK); disc(c, x + k * u * .08, y - u * .82, u * .035, INK); } }
  function bath(c, x, y, u, t) { const l = Math.max(1.5, u * .03); for (const k of [-1, 1]) disc(c, x + k * u * .28, y - u * .05, u * .06, SUN, l); for (const [a, r] of [[-.25, .1], [-.1, .13], [.06, .11], [.22, .12]]) disc(c, x + u * a, y - u * .58, u * r, '#e8f8ff', l); c.beginPath(); c.moveTo(x - u * .44, y - u * .55); c.lineTo(x + u * .44, y - u * .55); c.quadraticCurveTo(x + u * .42, y - u * .08, x + u * .22, y - u * .08); c.lineTo(x - u * .22, y - u * .08); c.quadraticCurveTo(x - u * .42, y - u * .08, x - u * .44, y - u * .55); c.fillStyle = '#ff9fc4'; c.fill(); c.lineWidth = l; c.strokeStyle = INK; c.stroke(); disc(c, x + u * .1, y - u * (.74 + Math.sin(t * 4) * .03), u * .1, SUN, l); shape(c, '#ff7a1a', [[x + u * .18, y - u * .76], [x + u * .28, y - u * .73], [x + u * .18, y - u * .69]], l * .7); }
  function sofa(c, x, y, u) { const l = Math.max(1.5, u * .03); box(c, x - u * .38, y - u * .72, u * .76, u * .5, u * .12, '#2f9e7a', l); box(c, x - u * .34, y - u * .36, u * .68, u * .24, u * .06, '#4fd6a2', l); for (const k of [-1, 1]) { box(c, x + k * u * .38 - u * .09, y - u * .5, u * .18, u * .42, u * .08, '#2f9e7a', l); disc(c, x + k * u * .36, y - u * .03, u * .04, '#6b3e16', l); } box(c, x - u * .03, y - u * .6, u * .24, u * .22, u * .05, SUN, l); }
  const ODD = [cow, bath, sofa];
  function bubble(c, words, x, y, wide, px, to) { // x: its right side, y: its top, to: who speaks. Cuts the words into lines
    c.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`; const lines = ['']; for (const w of words.split(/\s+/)) { const more = `${lines.at(-1)} ${w}`.trim(); if (c.measureText(more).width > wide - px && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = more; }
    const shown = lines.slice(0, 4), w = Math.min(wide, Math.max(...shown.map(n => c.measureText(n).width)) + px * 1.2), h = shown.length * px * 1.12 + px * .7, m = x - w / 2, k = to[0], tail = [[k - px * .45, y + h - 5], to, [k + px * .45, y + h - 5]];
    shape(c, PAPER, tail, 5); box(c, x - w, y, w, h, px * .5, PAPER, 5); shape(c, PAPER, [[k - px * .3, y + h - 8], [k, y + h + 3], [k + px * .3, y + h - 8]]); shown.forEach((n, i) => fitted(c, n, m, y + px * (.92 + i * 1.12), w - px * .5, px, INK));
  }

  // ---- The shops ----
  const shops = SHOPS.split('\n').map(l => l.split('|').map(w => w.trim())).filter(l => l[0]).map(([name, says]) => ({ name, says: says || 'Bonjour !' }));
  if (!shops.length) shops.push({ name: 'Magasin', says: 'Bonjour !' });
  const simple = name => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), number = name => [...name].reduce((n, l) => n * 31 + l.charCodeAt(0) >>> 0, 7);
  const kindOf = name => { const n = simple(name); return (/pizz/.test(n) ? 'pizza' : /kebab|kebap|doner|durum/.test(n) ? 'kebab' : /discoth|disco|club|dancing|boite/.test(n) ? 'disco' : /emirat|dubai|sharjah|palace/.test(n) ? 'palace' : /restaurant|resto|brasserie|trattoria/.test(n) ? 'resto' : /\b(bar|cafe|pub|taverne|bistrot?)\b/.test(n) ? 'bar' : 'plain'); };
  function striped(c, x, y, w, h, colours, n = 10) { const s = w / n; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(x + i * s, y); c.lineTo(x + (i + 1) * s, y); c.lineTo(x + (i + 1) * s, y + h); c.arc(x + (i + .5) * s, y + h, s / 2, 0, Math.PI); c.closePath(); c.fillStyle = colours[i % colours.length]; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); } }
  function palm_tree(c, x, y, h) { c.lineCap = 'round'; for (const [w, k] of [[20, INK], [12, '#a8703a']]) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - h * .5, x, y - h); c.lineWidth = w; c.strokeStyle = k; c.stroke(); } for (const a of [-2.9, -2.3, -1.57, -.85, -.25]) { c.save(); c.translate(x, y - h); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(38, -24, 74, 12); c.quadraticCurveTo(36, 6, 0, 0); c.fillStyle = '#2fa35c'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); c.restore(); } }
  function beer(c, x, y, h) { box(c, x + h * .24, y - h * .62, h * .24, h * .42, h * .1, '#00000000', h * .07); box(c, x - h * .3, y - h * .8, h * .6, h * .8, h * .07, '#ffb81f', 5); c.fillStyle = '#ffdb7a'; for (const i of [-.17, 0, .17]) c.fillRect(x + h * i - h * .03, y - h * .58, h * .06, h * .44); for (const [a, b, r] of [[-.22, -.8, .15], [0, -.86, .18], [.2, -.8, .15]]) disc(c, x + h * a, y + h * b, h * r, PAPER, 5); c.fillStyle = PAPER; c.fillRect(x - h * .26, y - h * .84, h * .52, h * .14); }
  function spit(c, x, y, h, b) { c.fillStyle = '#c9c4be'; c.fillRect(x - 4, y - h * 1.12, 8, h * 1.2); for (let i = 0; i < 8; i++) { const w = h * (.54 - i * .035), k = (i + b) % 2; box(c, x - w / 2 + (k ? 4 : -4), y - h + (i) * h * .12, w, h * .13, 9, k ? '#8a4a1f' : '#b9652b', 4); } box(c, x - h * .34, y - h * .02, h * .68, 12, 5, '#c9c4be', 4); }
  // A whole building, on 640 by 460. b: 0 or 1, two pictures that follow each other and make it live
  const FRONTS = {
    pizza(c, name, b) {
      box(c, 60, 100, 520, 360, 6, '#fff0cf', 6); for (const x of [110, 270, 430]) { box(c, x, 118, 100, 62, 4, '#9fd6e8', 5); for (const k of [-1, 1]) box(c, x + 50 + k * 62 - 12, 116, 24, 66, 2, '#2f9e55', 4); }
      c.save(); c.translate(320, 62); c.rotate(b ? .06 : -.06); shape(c, '#ffcf4d', [[-96, -38], [96, -38], [0, 74]], 6); box(c, -108, -56, 216, 30, 15, '#c9803a', 6); for (const [x, y, r] of [[-44, -8, 15], [36, -10, 16], [-4, 26, 14]]) disc(c, x, y, r, RED, 4); c.restore();
      box(c, 84, 300, 280, 130, 6, '#ffcf87', 6); disc(c, 168, 420, 62, '#b5532c', 6, 84); disc(c, 168, 426, 40, '#3a1a10', 5, 52); shape(c, '#ff7a1a', [[138, 430], [150, b ? 388 : 400], [164, 416], [176, b ? 396 : 380], [198, 430]]); disc(c, 290, 404, 52, '#c9803a', 5, 17); disc(c, 290, 400, 42, '#ffcf4d', 0, 12); for (const x of [266, 290, 314]) disc(c, x, 400, 7, RED, 0, 4);
      box(c, 400, 300, 130, 160, 4, '#2f9e55', 6); box(c, 418, 316, 94, 84, 4, '#ffe9b0', 5); striped(c, 66, 262, 508, 34, ['#2f9e55', PAPER, RED], 12); return { sign: RED, ink: PAPER };
    },
    kebab(c, name, b) {
      box(c, 60, 96, 520, 364, 6, '#ffb52e', 6); for (const x of [96, 440]) { box(c, x, 112, 104, 66, 4, '#5b3423', 5); } box(c, 216, 20, 208, 74, 12, '#1b1210', 6); text(c, 'DÖNER', 320, 58, 48, b ? '#ff4a36' : '#ffd23e', 0); c.fillStyle = b ? '#ffd23e' : '#ff4a36'; for (let i = 0; i < 9; i++) { c.fillRect(226 + i * 22, 25, 9, 6); c.fillRect(226 + i * 22, 83, 9, 6); }
      box(c, 84, 288, 320, 144, 6, '#fff3c4', 6); spit(c, 168, 424, 118, b); c.fillStyle = '#ff6a2b'; for (let i = 0; i < 5; i++) c.fillRect(216, 316 + i * 21, 10, 13); box(c, 250, 392, 146, 40, 2, '#c9c4be', 5); for (const [x, k] of [[272, '#e3291d'], [306, '#67b53f'], [340, '#f6e7ff'], [374, '#ffcf4d']]) disc(c, x, 392, 16, k, 4, 10); box(c, 262, 304, 126, 48, 6, RED, 4); text(c, 'FRITES', 325, 322, 21, SUN, 0); text(c, 'SAUCE', 325, 341, 17, PAPER, 0);
      box(c, 432, 292, 116, 168, 4, '#7a1b14', 6); box(c, 448, 308, 84, 92, 4, '#fff3c4', 5); text(c, '24h/24', 490, 354, 22, RED, 0); striped(c, 66, 260, 508, 26, [RED, '#ffd23e'], 14); return { sign: '#c41f15', ink: '#ffe14d' };
    },
    bar(c, name, b) {
      box(c, 60, 112, 520, 348, 4, '#5a2e17', 6); for (const x of [104, 270, 436]) { box(c, x, 126, 100, 54, 4, b ? '#ffcf6b' : '#ffc14d', 5); c.fillStyle = INK; c.fillRect(x + 48, 128, 4, 50); } shape(c, '#3a1c0e', [[44, 116], [84, 72], [556, 72], [596, 116]], 6); beer(c, 320, 106, 112);
      box(c, 84, 280, 300, 150, 4, '#ffc14d', 6); c.fillStyle = '#6b3e16'; c.fillRect(88, 340, 292, 8); for (const [i, k] of [[0, '#2f9e55'], [1, '#8a3b1c'], [2, '#e8e2d5'], [3, '#2f6f9e'], [4, '#8a3b1c'], [5, '#2f9e55'], [6, '#d9a21c']]) { box(c, 102 + i * 39, 306, 18, 34, 4, k, 3); box(c, 107 + i * 39, 292, 8, 16, 2, k, 3); } box(c, 88, 394, 292, 36, 2, '#7d4320', 5); for (const x of [140, 232, 324]) beer(c, x, 394, 38);
      box(c, 420, 280, 124, 180, 4, '#2f5a3a', 6); disc(c, 482, 334, 34, '#ffc14d', 5); disc(c, 524, 388, 6, SUN, 3); for (const x of [34, 606]) { box(c, x - 32, 376, 64, 84, 18, '#a9662f', 6); c.fillStyle = INK; c.fillRect(x - 31, 396, 62, 6); c.fillRect(x - 31, 434, 62, 6); beer(c, x, 374, 42); } return { sign: '#1f3d28', ink: '#ffd56b' };
    },
    palace(c, name, b) {
      for (const [x, r] of [[140, 46], [500, 46], [320, 74]]) { c.beginPath(); c.moveTo(x - r, 116); c.bezierCurveTo(x - r * 1.35, 116 - r * .8, x - r * .3, 116 - r * 1.05, x, 116 - r * 1.5); c.bezierCurveTo(x + r * .3, 116 - r * 1.05, x + r * 1.35, 116 - r * .8, x + r, 116); c.closePath(); c.fillStyle = SUN; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); }
      box(c, 60, 112, 520, 348, 4, '#fdfaf2', 6); c.fillStyle = '#18a7b5'; c.fillRect(63, 116, 514, 14); for (let i = 0; i < 12; i++) disc(c, 84 + i * 43, 154, 15, i % 2 === b ? SUN : '#18a7b5', 4);
      for (const x of [92, 212, 428]) { c.beginPath(); c.moveTo(x, 440); c.lineTo(x, 336); c.quadraticCurveTo(x, 300, x + 50, 272); c.quadraticCurveTo(x + 100, 300, x + 100, 336); c.lineTo(x + 100, 440); c.closePath(); c.fillStyle = '#18a7b5'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); }
      for (const [x, k] of [[142, 1], [262, -1], [478, 1]]) { const y = 366 + (b ? 7 : -7) * k; disc(c, x, y, 28, '#ff8b3d', 4, 17); shape(c, '#ff8b3d', [[x - k * 22, y], [x - k * 44, y - 16], [x - k * 44, y + 16]], 4); disc(c, x + k * 13, y - 4, 4, INK); } c.fillStyle = '#8fe6ff'; for (const x of [96, 216, 432]) c.fillRect(x, 410, 92, 27);
      box(c, 332, 296, 78, 164, 36, '#8a5a1c', 6); disc(c, 394, 388, 6, SUN, 3); palm_tree(c, 32, 460, 236); palm_tree(c, 608, 460, 236); return { sign: '#0c6f7d', ink: '#ffe08a' };
    },
    disco(c, name, b) {
      const n = number(name) % 3, [one, two] = [['#ff3fa4', '#35e0ff'], ['#a6ff3d', '#b25cff'], ['#ffb52e', '#ff4a36']][n], lit = b ? one : two, other = b ? two : one;
      for (const [a, k] of [[-.9, one], [-.3, two], [.35, one], [.95, two]]) { const t = a + (b ? .14 : -.14); c.globalAlpha = .55; shape(c, k, [[320, 60], [320 + Math.sin(t - .13) * 330, 60 - Math.cos(t - .13) * 120 + 20], [320 + Math.sin(t + .13) * 330, 60 - Math.cos(t + .13) * 120 + 20]]); c.globalAlpha = 1; }
      box(c, 60, 108, 520, 352, 6, '#17102b', 6); c.lineWidth = 8; c.strokeStyle = lit; c.strokeRect(78, 124, 484, 330); c.fillStyle = INK; c.fillRect(317, 74, 6, 36); disc(c, 320, 56, 48, '#cfd6e6', 6); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (Math.hypot(i - 2, j - 2) < 2.5) { c.fillStyle = [one, '#fff', two, '#8d97b0'][(i * 2 + j + b) % 4]; c.fillRect(284 + i * 15, 20 + j * 15, 12, 12); }
      for (let i = 0; i < 9; i++) { const h = 14 + (number(name) >> i & 3) * 7 + ((i + b) % 2) * 15; c.fillStyle = i % 2 ? one : two; c.fillRect(112 + i * 47, 182 - h, 34, h); }
      box(c, 226, 292, 188, 168, 4, '#050308', 6); c.lineWidth = 7; c.strokeStyle = other; c.strokeRect(234, 300, 172, 160); for (const [x, k] of [[278, 1], [358, -1]]) { const up = b ? 1 : -1; c.lineCap = 'round'; c.lineWidth = 11; c.strokeStyle = k > 0 ? one : two; c.beginPath(); c.moveTo(x, 372); c.lineTo(x, 414); c.lineTo(x - 15, 452); c.moveTo(x, 414); c.lineTo(x + 15, 452); c.moveTo(x - 25, 380 - up * k * 22); c.lineTo(x, 380); c.lineTo(x + 25, 380 + up * k * 22); c.stroke(); disc(c, x, 350, 14, k > 0 ? one : two); }
      for (const k of [-1, 1]) { const x = 320 + k * 172; disc(c, x, 318, 23, '#d99a6c', 5); box(c, x - 19, 310, 38, 12, 4, INK, 0); box(c, x - 36, 342, 72, 82, 14, '#2b2b36', 5); shape(c, PAPER, [[x - 11, 344], [x + 11, 344], [x, 376]], 3); box(c, x - 28, 420, 24, 40, 2, INK, 0); box(c, x + 4, 420, 24, 40, 2, INK, 0); } return { sign: '#050308', ink: lit };
    },
    resto(c, name, b) {
      box(c, 60, 104, 520, 356, 6, '#f1d9c4', 6); for (const x of [110, 270, 430]) box(c, x, 120, 100, 60, 4, '#ffe9a3', 5); disc(c, 320, 60, 46, PAPER, 6); disc(c, 320, 60, 30, '#e9e2d6', 3); box(c, 246, 12, 10, 92, 4, '#c9c4be', 4); for (const i of [-9, 9]) box(c, 251 + i - 4, 10, 8, 36, 3, '#c9c4be', 3); box(c, 384, 12, 15, 92, 7, '#c9c4be', 4);
      box(c, 84, 296, 300, 134, 4, '#ffe9a3', 6); for (const x of [150, 310]) { shape(c, PAPER, [[x - 46, 382], [x + 46, 382], [x + 56, 428], [x - 56, 428]], 5); box(c, x - 5, 346, 10, 34, 2, PAPER, 3); disc(c, x, b ? 336 : 339, 6, '#ff7a1a', 3, 10); } box(c, 424, 296, 116, 164, 4, '#7a2b3b', 6); box(c, 440, 312, 84, 84, 4, '#ffe9a3', 5); striped(c, 66, 262, 508, 28, ['#7a2b3b', PAPER], 12); return { sign: '#7a2b3b', ink: PAPER };
    },
    plain(c, name) {
      const k = ['#3b7dff', '#2f9e7a', '#b25cff', '#e3291d'][number(name) % 4]; box(c, 60, 76, 520, 384, 6, '#e6c7a0', 6); for (const x of [110, 270, 430]) box(c, x, 100, 100, 72, 4, '#9fd6e8', 5);
      box(c, 84, 300, 300, 130, 4, '#d9f3ff', 6); for (const [x, h, f] of [[110, 52, SUN], [176, 76, k], [252, 44, '#4fd6a2'], [314, 64, '#ff9fb8']]) box(c, x, 428 - h, 50, h, 5, f, 4); box(c, 424, 300, 116, 160, 4, k, 6); box(c, 440, 316, 84, 84, 4, '#d9f3ff', 5); striped(c, 66, 262, 508, 32, [k, PAPER], 12); return { sign: k, ink: PAPER };
    },
  };
  function front({ name }) { // drawn once when the turn is announced, then only shown: light for the phone
    return [0, 1].map(b => { const pic = Object.assign(document.createElement('canvas'), { width: 640, height: 500 }), c = pic.getContext('2d'); c.translate(0, 38); const { sign, ink } = FRONTS[kindOf(name)](c, name, b); box(c, 48, 190, 544, 68, 10, sign, 6); fitted(c, name, 320, 226, 510, 50, ink); return pic; });
  }
  function keeper(c, kind, x, y, r, t) { // the shopkeeper, r: the size of the head
    c.save(); c.translate(x, y + Math.sin(t * 9) * r * .05); const coat = { pizza: PAPER, kebab: '#c41f15', bar: '#2f5a3a', palace: '#fdfaf2', disco: '#17102b', resto: '#2b2522', plain: '#3b7dff' }[kind];
    box(c, -r * 1.15, r * .8, r * 2.3, r * 2.4, r * .5, coat, 5); if (kind === 'bar' || kind === 'kebab') box(c, -r * .65, r * 1.3, r * 1.3, r * 2, r * .1, PAPER, 4); disc(c, 0, 0, r, '#e9b48a', 5);
    for (const k of [-1, 1]) disc(c, k * r * .36, -r * .12, r * .12, INK); c.fillStyle = '#7d0f12'; c.beginPath(); c.ellipse(0, r * .55, r * .32, r * (.14 + Math.abs(Math.sin(t * 12)) * .16), 0, 0, 7); c.fill();
    if (kind === 'pizza') { box(c, -r * .8, -r * 1.35, r * 1.6, r * .62, 4, PAPER, 5); for (const i of [-.55, 0, .55]) disc(c, r * i, -r * 1.5, r * .46, PAPER, 5); c.fillStyle = PAPER; c.fillRect(-r * .74, -r * 1.5, r * 1.48, r * .5); }
    if (kind === 'pizza' || kind === 'kebab') for (const k of [-1, 1]) disc(c, k * r * .25, r * .27, r * .3, INK, 0, r * .12);
    if (kind === 'kebab') { box(c, -r * .95, -r * 1.05, r * 1.9, r * .48, r * .2, '#c41f15', 5); box(c, r * 1.25, -r * .5, r * .22, r * 1.8, 4, '#dfe4ea', 4); box(c, r * 1.2, r * 1.2, r * .34, r * .7, 4, '#6b3e16', 4); }
    if (kind === 'bar') { c.beginPath(); c.arc(0, r * .1, r * .96, .1, Math.PI - .1); c.quadraticCurveTo(0, r * .5, r * .95, r * .2); c.fillStyle = '#a8562a'; c.fill(); c.stroke(); disc(c, 0, r * .6, r * .24, '#7d0f12', 0, r * .13); beer(c, r * 1.5, r * 1.5, r * 1.5); }
    if (kind === 'palace' || kind === 'resto') { for (const k of [-1, 1]) shape(c, RED, [[0, r * 1.15], [k * r * .5, r * .9], [k * r * .5, r * 1.4]], 4); c.beginPath(); c.arc(0, -r * .18, r, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fillStyle = '#2b2522'; c.fill(); c.stroke(); }
    if (kind === 'disco') { box(c, -r * .8, -r * .34, r * 1.6, r * .42, r * .1, INK, 0); c.beginPath(); c.arc(0, -r * .1, r * 1.12, Math.PI, 0); c.lineWidth = r * .18; c.strokeStyle = '#ff3fa4'; c.stroke(); for (const k of [-1, 1]) box(c, k * r * 1.08 - r * .2, -r * .3, r * .4, r * .7, r * .15, '#ff3fa4', 4); }
    if (kind === 'plain') { c.beginPath(); c.arc(0, -r * .15, r, Math.PI, 0); c.closePath(); c.fillStyle = '#6b3e16'; c.fill(); c.stroke(); }
    c.restore();
  }

  function flash(words) { const s = document.createElement('span'); s.textContent = words; $('flash').replaceChildren(s); }

  // Where the hand or the face is on the screen now: the picture is already a little old, so the movement is carried on
  function place(f, X, Y) {
    const w = video.videoWidth || 3, h = video.videoHeight || 4, t = Y * top, H = Y - t, k = Math.max(X / w, H / h), on = clamp((performance.now() - f.shot) / 1000, 0, .14) * .7;
    return { x: X / 2 + (f.x + f.vx * on - .5) * w * k, y: t + H / 2 + (f.y + f.vy * on - .5) * h * k, w: f.w * w * k };
  }
  // How late the game sees a movement, in seconds
  const late = () => clamp(See.stats.lag / 1000 + (See.stats.rate ? .5 / See.stats.rate : 0), 0, .25);

  // ---- The three games ----
  // s: what everybody sees, me: the player. Each gives step(dt, real), hint(), draw(X, Y). In the practice (real is false) nothing moves away and nothing is lost: done says that it was understood
  const RULES = {
    vote(s, me, pack) {
      Object.assign(s, { x: .5, a: 0, held: false, free: 0, fly: [], limit: 30, left: 30, said: 0, good: 9 });
      const slot = Y => Y * .27, near = () => me.y > me.Y * .56, above = () => Math.abs(me.x - s.x * me.X) < me.X * .25 && me.y < me.Y * .55;
      return {
        step(dt, real) {
          if (real) { s.left -= dt; if (s.left <= 0) s.over = true; if (s.score > 1) s.a += dt * Math.min(2.7, .7 + s.score * .12); }
          s.x = .5 + Math.sin(s.a) * .24; s.good = above() ? 0 : s.good + dt; s.said = Math.max(0, s.said - dt);
          for (const e of s.fly) e.t += dt * (e.good ? 4 : 1.5);
          s.fly = s.fly.filter(e => e.t < 1);
          if (!s.held) { if (me.shut && near()) { s.held = true; s.free = 0; noise('take'); } return; }
          s.free = me.grip > .55 ? s.free + dt : 0; // one wrong picture is not an open hand
          if (s.free < .05) return;
          s.held = false;
          const good = s.good < .1 + late(); // it was above when the hand opened
          s.fly.push({ x: me.x, y: me.y - me.w * .5, t: 0, good });
          if (good) { s.score++; s.said = .8; s.done = true; noise('good'); navigator.vibrate?.(40); } else noise('miss');
        },
        hint: () => s.held ? above() ? 'Ouvre la main !' : 'Va au-dessus de l’urne' : near() ? me.grip < .55 ? 'Ouvre d’abord la main' : 'Ferme la main' : 'Prends une enveloppe en bas',
        draw(X, Y) {
          const x = s.x * X, y = slot(Y), w = X * .56;
          urn(g, x, y, w, pack.vote);
          for (const [i, a] of [[-1, -.16], [1, .14], [0, .03]]) envelope(g, X / 2 + i * X * .2, Y * .76 + Math.abs(i) * 8, X * .27, a, pack.vote);
          for (const e of s.fly) if (e.good) envelope(g, e.x + (x - e.x) * e.t, e.y + (y - e.y) * e.t, X * .27 * (1 - e.t * .55), 0, pack.vote); else envelope(g, e.x + Math.sin(e.t * 9) * 24, e.y + e.t * e.t * Y * .8, X * .27, Math.sin(e.t * 7) * .5, pack.vote);
          if (me.on && s.held) envelope(g, me.x, me.y - me.w * .5, X * .29, Math.sin(s.all * 5) * .05, pack.vote);
          if (s.said) text(g, 'A voté !', x, y - w * .24, X * .1, SUN);
        },
      };
    },
    catch(s, me, pack) {
      Object.assign(s, { x: .5, y: .5, vx: 0, vy: 0, limit: 15, left: 15, turn: 1, hide: 0, next: 3, pop: [], shy: 0, wrong: 0, no: 0, other: null, soon: 1, trail: [] });
      const size = () => me.X * Math.max(.24, .42 - s.score * .013), speed = () => Math.min(1.2, .32 + s.score * .05);
      const away = () => { let x, y; do { x = rnd(.18, .82); y = rnd(.24, .78); } while (Math.hypot(x * me.X - me.x, y * me.Y - me.y) < me.X * .4); s.x = x; s.y = y; s.trail = []; };
      const aim = () => { const a = rnd(0, 6.28), v = speed(); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v * .6; };
      const fly = o => { if (o.x < .13 && o.vx < 0 || o.x > .87 && o.vx > 0) o.vx *= -1; if (o.y < .2 && o.vy < 0 || o.y > .82 && o.vy > 0) o.vy *= -1; };
      const near = o => Math.hypot(me.x - o.x * me.X, me.y - o.y * me.Y) < size() * .5 + me.X * .12;
      const touch = who => s.trail.some(o => o.who === who && near(o)); // where they were when the hand closed, not where they are when the phone notices it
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
          s.trail = s.trail.filter(o => s.all - o.t < late() + .1); if (!s.hide) s.trail.push({ who: 1, x: s.x, y: s.y, t: s.all }); if (s.other) s.trail.push({ who: 2, x: s.other.x, y: s.other.y, t: s.all });
          if (!me.closed) return;
          if (touch(1)) {
            s.pop.push({ x: s.x * me.X, y: s.y * me.Y, t: 0 }); s.score++; s.done = true; noise('good'); navigator.vibrate?.(40);
            if (real) { s.left = Math.min(20, s.left + Math.max(.4, 2.6 - s.score * .09)); away(); aim(); }
          } else if (s.other && touch(2)) { s.wrong = 1.3; flash(NO[s.no++ % 3]); noise('hit'); navigator.vibrate?.(150); s.left -= 3; s.other = null; s.soon = rnd(1.5, 3); }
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
    zombie: (s, me, pack) => RULES.run(s, me, pack, true),
    run(s, me, pack, zombie = false) {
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
            const p = Math.random(), kind = s.score > (zombie ? 25 : 120) && p < (zombie ? .38 : .22) ? 'bird' : s.score > 60 && p < (zombie ? .62 : .5) ? 'two' : 'one';
            s.list.push({ x: 1.15, kind, who: Math.floor(Math.random() * 3) }); s.next = rnd(1.15, Math.max(1.6, 2.3 - s.t * .012));
          }
          for (const o of s.list) if (!s.safe && Math.abs(o.x - at) < (o.kind === 'bird' ? .06 : .075) && (o.kind === 'bird' ? s.h > .09 : s.h < (o.kind === 'two' ? .2 : .1))) {
            s.lives--; s.safe = 1.5; s.slow = 1; noise('hit'); navigator.vibrate?.(150); flash(o.kind !== 'bird' ? zombie ? 'Oh non, les bières !' : 'Aïe !' : zombie ? 'Bouh !' : 'Le pigeon !');
            if (s.lives <= 0) s.over = true;
          }
        },
        hint: () => { const o = s.list.find(q => q.x > at); return s.phase === 'try' ? 'Ouvre la bouche' : o?.kind === 'bird' && o.x < .95 ? `${zombie ? 'Fantôme' : 'Pigeon'} : ferme la bouche !` : s.score < 40 ? 'Ouvre la bouche pour sauter' : ''; },
        draw(X, Y) {
          const H = Y * top, floor = H * .87;
          g.save(); g.beginPath(); g.rect(0, 0, X, H); g.clip(); if (zombie) {
            g.fillStyle = '#2a1d5c'; g.fillRect(0, 0, X, H); g.fillStyle = '#ffe9a3'; g.beginPath(); g.arc(X * .74, H * .27, H * .11, 0, 7); g.fill(); g.fillStyle = '#f2d683'; for (const [a, b, r] of [[-.04, -.03, .02], [.03, .02, .03], [-.02, .05, .014]]) { g.beginPath(); g.arc(X * .74 + H * a, H * (.27 + b), H * r, 0, 7); g.fill(); }
            for (let i = 0; i < 7; i++) { const x = ((i * .3 - s.far * .2) % 2.1 + 2.1) % 2.1 * X - X * .4, h = H * (.26 + (i * 7 % 5) * .05); g.fillStyle = '#1c1244'; g.fillRect(x, floor - h, X * .24, h); g.beginPath(); g.moveTo(x - 6, floor - h); g.lineTo(x + X * .12, floor - h - H * .1); g.lineTo(x + X * .24 + 6, floor - h); g.fill(); g.fillStyle = i % 2 ? SUN : '#8d6f2c'; g.fillRect(x + X * .05, floor - h * .7, 11, 15); g.fillRect(x + X * .15, floor - h * .45, 11, 15); }
          } else rays(g, X, H, s.all * .1);
          g.globalAlpha = zombie ? .45 : 1; for (let i = 0; i < 3; i++) perron(g, ((i * .7 - s.far * .35) % 2.1 + 2.1) % 2.1 * X - X * .3, floor, H * .5);
          g.globalAlpha = 1; g.fillStyle = zombie ? '#3c6b45' : '#46a35c'; g.fillRect(0, floor, X, H); g.fillStyle = INK; g.fillRect(0, floor - 2, X, 6); g.fillStyle = '#388a4b';
          for (let i = 0; i < 9; i++) g.fillRect(((i * .16 - s.far) % 1.44 + 1.44) % 1.44 * X - X * .2, floor + H * .05, X * .06, 6);
          for (const o of s.list) if (o.kind === 'bird') { if (zombie) ghost(g, o.x * X, floor - H * .59, H * .09, s.all, o.who); else pigeon(g, o.x * X, floor - H * .56, H * .055, s.all); } else if (zombie) { pack6(g, o.x * X, floor, X * .14, H * .1); if (o.kind === 'two') pack6(g, o.x * X, floor - H * .1, X * .14, H * .1); } else { crate(g, o.x * X, floor, X * .11, H * .1); if (o.kind === 'two') crate(g, o.x * X, floor - H * .1, X * .11, H * .1); }
          if (!s.safe || Math.floor(s.all * 12) % 2) runner(g, zombie ? pack.zombie : pack.run.pic, at * X, floor - s.h * H, H * .42, s.legs, s.air, zombie);
          g.restore(); g.fillStyle = INK; g.fillRect(0, H - 4, X, 9);
          for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.lives ? 1 : .25; heart(g, X / 2 + 40 - i * 34, 36, 11); g.globalAlpha = 1; }
          if (me.on && s.zero) { g.strokeStyle = me.agape ? RED : PAPER; g.lineWidth = 7; g.beginPath(); g.ellipse(me.x, me.y + me.w * .38, me.w * .2, me.w * (me.agape ? .2 : .06), 0, 0, 7); g.stroke(); }
        },
      };
    },
    // d: how far ahead a thing is, 0 at the car. x: -1, 0 or 1 for the three lanes. A row: what comes at one distance, lanes: those it blocks
    drive(s, me, pack) {
      const FAR = 14, near = d => 3 / (3 + Math.max(d, -1.5)), CRY = { cones: 'Les travaux !', lights: 'Feu rouge !', granny: 'Pardon madame !', tram: 'Ding ding !' }, ODDLY = ['Meuh !', 'Le bain est prêt !', 'Pause canapé !'], PLEA = ['Tu m’emmènes ?', 'Allô ?', 'Sérieux ?', 'Je t’ai vu !', 'Je le dis à maman !'];
      const pace = () => Math.min(6, 3.3 + s.t * .045) * (1 - s.slow * .5), stage = () => s.score < 90 ? 0 : s.score < 200 ? 1 : 2, hard = k => k === 'lights' || k === 'tram';
      const fresh = () => Object.assign(s, { lane: 0, x: 0, gone: 0, list: [], turn: null, swing: null, crash: null, lives: 3, safe: 0, slow: 0, known: [], free: 0, next: 0, plan: 'cones', corner: 42, turns: 0, rides: 0, ride: 20 });
      Object.assign(s, { far: 0, armed: true, side: 0, tried: [], bag: [], lit: 0 }); fresh();
      // How far to lean, in widths of the face. Less when the head would leave the picture
      const reach = side => clamp(((side > 0 ? 1 - s.zero.x : s.zero.x) - .04) / s.zero.w - .5, .22, .4);
      const lean = () => { const side = Math.sign(me.lean); return side && Math.abs(me.lean) > reach(side) ? side : 0; }, middle = () => Math.abs(me.lean) < reach(Math.sign(me.lean) || 1) / 2;
      const pick = () => { // a new one comes alone the first time
        const all = [['cones', 0], ['lights', 18], ['granny', 45], ['tram', 75], ['odd', 200]].filter(([, from]) => s.score >= from).map(([k]) => k), news = all.find(k => !s.known.includes(k));
        if (news) return news;
        const at = stage(), many = at === 2 ? ['odd', 'odd', 'odd', 'granny', 'lights', 'tram', 'cones'] : at === 1 ? ['cones', 'cones', 'cones', 'lights', 'tram', 'granny'] : ['cones', 'lights', 'lights', 'granny', 'tram'];
        return many.filter(k => all.includes(k))[Math.floor(Math.random() * many.filter(k => all.includes(k)).length)];
      };
      const gap = () => pace() * (Math.max(1.2, 1.95 - s.t * .01) + rnd(0, .4) + (hard(s.plan) || stage() ? .4 : 0) + (s.known.includes(s.plan) ? 0 : .7)); // enough to lean, come back and lean again
      function add(d) {
        const kind = s.plan, first = !s.known.includes(kind), lanes = [-1, 0, 1], two = hard(kind) || !first && stage() > 0 && kind !== 'granny' && Math.random() < .55;
        const aimed = Math.random() < .85, may = lanes.filter(l => (kind !== 'tram' || l) && !(aimed && l === s.lane)), free = may[Math.floor(Math.random() * may.length)]; // always one free lane, and mostly not the one where the car is: who does not move does not go far
        const row = { kind, d, free, way: Math.random() < .5 ? 1 : -1, what: Math.floor(Math.random() * 3), lanes: two ? lanes.filter(l => l !== free) : [aimed ? s.lane : Math.floor(rnd(-1, 2))] };
        if (kind === 'tram') { row.way = -free; noise('bell'); flash('Ding ding !'); }
        if (first) s.known.push(kind);
        s.list.push(row); s.plan = pick(); s.next = gap();
      }
      function shopAhead() {
        if (!s.bag.length) { s.bag = [...shops].sort(() => Math.random() - .5); if (s.bag.length > 1 && s.bag.at(-1) === s.shop) s.bag.reverse(); }
        s.shop = s.bag.pop(); const side = Math.random() < .5 ? -1 : 1;
        s.turn = { d: FAR + pace() * 1.2, side, hold: 0, ok: false, shop: s.shop, pics: front(s.shop) }; flash(side > 0 ? 'Tourne à droite !' : 'Tourne à gauche !'); noise('beep');
      }
      const after = () => { s.turn = null; s.list = []; s.lane = s.x = 0; s.armed = false; s.side = 0; s.turns++; s.corner = s.gone + Math.max(26, 50 - s.turns * 5) + rnd(0, 8); s.plan = pick(); add(Math.max(8, pace() * 2.4)); }; // the next straight road
      const open = () => s.turn && !s.swing && !s.crash && !s.list.some(o => o.d > -.3); // the moment when a lean is a turn
      const lost = words => { s.lives--; s.slow = 1; noise('hit'); navigator.vibrate?.(150); if (words) flash(words); };

      // ---- The picture ----
      const at = (x, d, X, H) => { const q = near(d), u = Math.min(X * .31, H * .5) * q; return [X / 2 + (x - s.x * .35) * u, H * .34 + H * .61 * q, u]; };
      function street(X, H, end, turn) { // the sky, the houses and the road, until the distance end
        const now = stage(), sky = ['#8fd8f0', '#f6c98b', '#c9a2ff'][now], top = H * .34, P = (x, d) => at(x, d, X, H).slice(0, 2);
        g.fillStyle = sky; g.fillRect(-X, 0, X * 3, H); disc(g, X * .8, H * .17, H * .07, now === 2 ? '#ff9fc4' : SUN); g.fillStyle = ['#7cc47f', '#b9a37c', '#ff9fc4'][now]; g.fillRect(-X, top, X * 3, H); if (!turn) { g.save(); if (now === 2) { g.translate(X / 2, top - H * .2); g.rotate(Math.PI); perron(g, 0, 0, H * .2); } else perron(g, X / 2, top + 3, H * .2); g.restore(); }
        const e = Math.min(end, 40);
        shape(g, '#cfc6b8', [P(-1.85, e), P(1.85, e), P(1.85, -1.4), P(-1.85, -1.4)]); shape(g, '#4b4a52', [P(-1.5, e), P(1.5, e), P(1.5, -1.4), P(-1.5, -1.4)]);
        g.fillStyle = PAPER; for (const x of [-.5, .5]) for (let d = 14 - s.far % 2; d > -2; d -= 2) if (d + .9 < e) { const [a, b, u] = at(x, d, X, H), [m, n, v] = at(x, d + .9, X, H); g.beginPath(); g.moveTo(a - u * .03, b); g.lineTo(a + u * .03, b); g.lineTo(m + v * .03, n); g.lineTo(m - v * .03, n); g.fill(); }
        const first = Math.floor(s.far / 2.4); for (let i = first + 6; i >= first; i--) { const d = i * 2.4 - s.far + .6; if (d > e - .5) continue; for (const k of [-1, 1]) { const [x, y, u] = at(k * 2.75, d, X, H), h = u * (1.7 + (i * 7 + k + 1) % 4 * .28), w = u * 1.6; if (x + k * -w / 2 > X || x + w / 2 < 0) continue; const l = Math.max(1.5, u * .03), c = [['#c4593f', '#e0a95c', '#a8482f', '#d9c3a0'], ['#b06a4a', '#c9a777', '#8f6a52', '#d9c3a0'], ['#4fd6a2', '#ffcf4d', '#ff7fa8', '#6fb8ff']][now][(i * 3 + k + 1) % 4]; box(g, x - w / 2, y - h, w, h, 1, c, l); shape(g, '#5b4a52', [[x - w * .54, y - h], [x, y - h - u * .5], [x + w * .54, y - h]], l); g.fillStyle = '#d9f3ff'; for (const a of [-.3, .08]) for (const b of [.2, .55]) g.fillRect(x + w * a, y - h * (1 - b), w * .22, h * .2); } }
      }
      function corner(X, H) { // the road that crosses, and the shop in front
        const { d, pics, side, ok: good } = s.turn, [x, y, u] = at(0, d, X, H), [, back, v] = at(0, d + 1, X, H);
        g.fillStyle = '#a8705a'; g.fillRect(-X, back - v * 1.9, X * 3, v * 1.9); g.fillStyle = INK; g.fillRect(-X, back - v * 1.9 - 3, X * 3, 4); g.fillStyle = '#4b4a52'; g.fillRect(-X, back, X * 3, y - back); g.fillStyle = '#cfc6b8'; g.fillRect(-X, back - 2, X * 3, Math.max(3, v * .12));
        const w = v * 4, h = w * 500 / 640; g.drawImage(pics[Math.floor(s.all * 4) % 2], X / 2 - s.x * .35 * v - w / 2, back - h * .995, w, h);
        if (s.crash) return;
        const r = Math.min(X * .11, H * .13), ax = X / 2 + side * X * .36, ay = H * .78, k = good ? '#3dff7a' : Math.sin(s.all * 12) > -.3 ? SUN : PAPER, push = Math.sin(s.all * 9) * r * .12 * side;
        disc(g, ax, ay, r * 1.06, INK); if (s.turn.hold) { g.beginPath(); g.arc(ax, ay, r * 1.02, -1.57, -1.57 + 6.28 * Math.min(1, s.turn.hold / .5)); g.lineWidth = r * .16; g.strokeStyle = '#3dff7a'; g.stroke(); }
        shape(g, k, [[-.62, -.2], [.02, -.2], [.02, -.56], [.72, 0], [.02, .56], [.02, .2], [-.62, .2]].map(([a, b]) => [ax + push + a * r * side, ay + b * r]), 3);
      }
      function thing(o, X, H) {
        if (o.kind === 'hitch') { const [x, y, u] = at(o.x, o.d, X, H); box(g, x - u * .17, y - u * .62, u * .34, u * .62, u * .1, '#ff7fa8', Math.max(1.5, u * .03)); const way = -Math.sign(o.x); g.lineCap = 'round'; for (const [w, k] of [[.16, INK], [.1, '#f0b48c']]) { g.beginPath(); g.moveTo(x + way * u * .12, y - u * .5); g.lineTo(x + way * u * .42, y - u * .62); g.lineTo(x + way * u * .42, y - u * .78); g.lineWidth = u * w; g.strokeStyle = k; g.stroke(); } put(g, pack.catch.pic, x, y - u * .92, u * .78, Math.sin(s.all * 4) * .08); if (u > 20 && o.d > 0) { const px = clamp(u * .28, 13, 24); g.font = `400 ${px}px "Bagel Fat One",Impact,sans-serif`; const w = g.measureText(o.says).width / 2 + 10; text(g, o.says, clamp(x, w, X - w), y - u * 1.45, px, PAPER, 4); } return; }
        const draw = (x, y, u, lane) => { if (o.kind === 'cones') { if (o.what) for (const k of [-.3, 0, .3]) cone(g, x + k * u, y, u); else barrier(g, x, y, u); } else if (o.kind === 'granny') granny(g, x, y, u * 1.05, s.all, o.way); else if (o.kind === 'odd') ODD[(o.what + lane + 1) % 3](g, x, y, u * 1.05, s.all); };
        const thrown = (x, y, u, f) => { if (!o.hit) return f(x, y, u); g.save(); g.translate(x + o.away * o.hit * X * .9, y - Math.sin(Math.min(1, o.hit * 1.2) * Math.PI) * H * .5); g.rotate(o.away * o.hit * 7); f(0, u * .4, u); g.restore(); };
        if (o.kind === 'lights') { const [a, b, u] = at(-1.5, o.d, X, H), [c] = at(1.5, o.d, X, H), l = Math.max(2, u * .05); g.fillStyle = INK; g.fillRect(a, b - u * 2.02, c - a, l * 1.5); for (const x of [a, c]) g.fillRect(x - l / 2, b - u * 2.02, l, u * 2.02); for (const k of [-1, 0, 1]) { const [x, y] = at(k, o.d, X, H); if (k === o.free) signal(g, x, y, u, true); else thrown(x, y, u, (m, n) => signal(g, m, n, u, false)); } return; }
        if (o.kind === 'tram') { const [, y, u] = at(0, o.d, X, H), slide = clamp((o.d - 7.5) / 5, 0, 1) * 4, [x] = at(o.way * (.5 + slide), o.d, X, H); g.fillStyle = '#8b8580'; for (const k of [.06, -.05]) g.fillRect(-X, y - u * k, X * 3, Math.max(1.5, u * .03)); thrown(x, y, u, (m, n) => tram(g, m, n, u, o.way)); return; }
        for (const lane of o.lanes) { const [x, y, u] = at(o.kind === 'granny' ? walk(o) : lane, o.d, X, H); thrown(x, y, u, (m, n, v) => draw(m, n, v, lane)); }
      }
      const walk = o => o.lanes[0] - o.way * o.d * .085; // the granny is in her lane when the car arrives
      function window_broken(X, H) { // the car in the shop
        const t = s.crash.t, x = X / 2, y = H * .93, u = Math.min(X * .27, H * .42), jolt = Math.max(0, 1 - t * 3) * 9 * Math.sin(t * 90);
        shape(g, '#1b1210', Array.from({ length: 18 }, (_, i) => { const a = i / 18 * 6.28, r = u * (i % 2 ? .72 : 1.12); return [x + Math.cos(a) * r, y - u * .55 + Math.sin(a) * r * .85]; }), 5); car(g, pack.run.pic, x + jolt, y, u, s.all, .25);
        for (let i = 0; i < 9; i++) { const a = i * 2.4, r = u * (.5 + t * 2.2), sx = x + Math.cos(a) * r, sy = y - u * .5 + Math.sin(a) * r * .6 + t * t * H * .5; shape(g, '#d9f3ff', [[sx, sy - 11], [sx + 9, sy + 6], [sx - 8, sy + 4]], 2); }
        const r = Math.min(X * .075, H * .075), kx = X * .84, ky = H - r * 2.1; if (t > .25) { keeper(g, kindOf(s.turn.shop.name), kx, ky, r, s.all); bubble(g, s.turn.shop.says, X * .95, H * .17, X * .9, Math.min(27, X * .063), [kx, ky - r * 2.1]); }
      }
      function steering(X, Y) { // over the camera: shoulders that lean, a wheel that turns, a mark on each side
        const z = place({ ...s.zero, vx: 0, vy: 0 }, X, Y), w = z.w, a = clamp(me.sway, -.8, .8), on = lean(), y = Math.min(Y - 104, me.y + w * .98), pull = s.turn && open() ? s.turn.side : 0;
        for (const k of [-1, 1]) { const r = clamp(w * .2, 20, 32), x = clamp(z.x + k * (reach(k) + .56) * w, r + 8, X - r - 8), lit = on === k, want = pull === k || s.phase === 'try' && s.want === k; disc(g, x, z.y, r * (lit ? 1.25 : want ? 1.05 + Math.sin(s.all * 10) * .12 : 1), lit ? '#3dff7a' : want ? SUN : '#1c120c99', 5); shape(g, lit || want ? INK : PAPER, [[x - k * r * .35, z.y - r * .5], [x + k * r * .5, z.y], [x - k * r * .35, z.y + r * .5]]); }
        g.save(); g.translate(me.x, y); g.rotate(a * .45); g.lineCap = g.lineJoin = 'round'; for (const [n, k] of [[20, INK], [10, on ? '#3dff7a' : PAPER]]) { g.beginPath(); g.moveTo(-w * 1.02, w * .3); g.quadraticCurveTo(-w * .95, 0, -w * .5, 0); g.lineTo(w * .5, 0); g.quadraticCurveTo(w * .95, 0, w * 1.02, w * .3); g.lineWidth = n; g.strokeStyle = k; g.stroke(); }
        g.rotate(a * 2.2); const r = clamp(w * .27, 24, 44); disc(g, 0, 0, r + 5, INK); for (const [n, k] of [[13, INK], [8, on ? '#3dff7a' : SUN]]) { g.lineWidth = n; g.strokeStyle = k; g.beginPath(); g.arc(0, 0, r - 3, 0, 7); for (const q of [0, 2.1, 4.2]) { g.moveTo(0, 0); g.lineTo(Math.cos(q + .52) * (r - 3), Math.sin(q + .52) * (r - 3)); } g.stroke(); } g.restore();
      }

      return {
        ready() { fresh(); s.armed = false; },
        step(dt, real) {
          const now = lean(); if (middle() || now && now === -s.side) s.armed = true;
          const turning = real && open();
          if (now && s.armed && !turning && !s.swing && !s.crash) { s.armed = false; s.side = now; const was = s.lane; s.lane = clamp(s.lane + now, -1, 1); if (s.lane !== was) noise('jump'); if (!real && !s.tried.includes(now)) s.tried.push(now); }
          s.x += (s.lane - s.x) * (1 - Math.exp(-dt * 13)); s.safe = Math.max(0, s.safe - dt); s.slow = Math.max(0, s.slow - dt * .8);
          if (!real) { s.far += dt * 3; s.want = s.tried.includes(1) ? s.tried.includes(-1) ? 0 : -1 : 1; if (s.tried.length === 2 && middle()) s.done = true; return; }
          if (s.crash) { if ((s.crash.t += dt) > 1.7) { if (s.lives <= 0) { s.over = true; return; } s.swing = { t: .5, side: s.turn.side, half: true }; s.crash = null; s.safe = 1.5; after(); } return; }
          if (s.swing) { s.swing.t += dt / .75; if (s.swing.t >= .5 && !s.swing.half) { s.swing.half = true; after(); } if (s.swing.t >= 1) s.swing = null; return; }
          const v = s.turn ? Math.min(pace(), 4.6) : pace(); s.far += v * dt; s.gone += v * dt; s.score = Math.floor(s.gone * 1.6);
          for (const o of s.list) { o.d -= v * dt; if (o.hit) o.hit += dt; }
          s.list = s.list.filter(o => o.d > -1.4 && !(o.hit > 1));
          for (const o of s.list) if (o.kind !== 'hitch' && !o.hit && !s.safe && o.d < .25 && o.d > -.3 && (o.kind === 'granny' ? Math.abs(walk(o) - s.x) < .6 : o.lanes.some(l => Math.abs(l - s.x) < .55))) { o.hit = .01; o.away = s.x > 0 ? -1 : 1; s.safe = 1.5; lost(CRY[o.kind] ?? ODDLY[(o.what + Math.round(s.x) + 1) % 3]); if (s.lives <= 0) { s.over = true; return; } }
          if (s.turn) {
            s.turn.d -= v * dt;
            if (turning) { s.lane = 0; if (!s.turn.ok) { s.turn.hold = now === s.turn.side ? s.turn.hold + dt : Math.max(0, s.turn.hold - dt * 2); if (s.turn.hold >= .5) { s.turn.ok = true; noise('good'); flash('Bien joué !'); } } }
            if (s.turn.ok && s.turn.d < 1.6) { s.swing = { t: 0, side: s.turn.side, half: false }; noise('gone'); } else if (s.turn.d < .2) { s.crash = { t: 0 }; lost(''); $('flash').replaceChildren(); }
          } else if ((s.next -= v * dt) < 0) { if (s.gone > s.corner) shopAhead(); else add(FAR); }
          if (!s.turn && s.gone > s.ride) { s.list.push({ kind: 'hitch', d: FAR, x: Math.random() < .5 ? -1.72 : 1.72, says: PLEA[Math.min(s.rides++, PLEA.length - 1)] }); s.ride = s.gone + rnd(38, 55); }
        },
        hint: () => s.phase === 'try' ? !s.armed && !middle() ? 'Reviens au milieu' : s.want === 1 ? 'Penche-toi à droite' : s.want === -1 ? 'Penche-toi à gauche' : 'Reviens au milieu' : s.crash || s.swing ? '' : open() ? s.turn.ok ? 'Reviens au milieu' : s.turn.side > 0 ? 'Tourne à droite, tiens bon !' : 'Tourne à gauche, tiens bon !' : s.score < 50 ? 'Penche-toi pour changer de file' : '',
        draw(X, Y) {
          const H = Y * top; g.save(); g.beginPath(); g.rect(0, 0, X, H); g.clip();
          const w = s.swing, e = w ? w.t < .5 ? (w.t * 2) ** 2 : (2 - w.t * 2) ** 2 : 0; g.save();
          if (w) { g.fillStyle = '#4b4a52'; g.fillRect(0, 0, X, H); g.translate((w.t < .5 ? -1 : 1) * w.side * X * 1.1 * e, 0); } else if (s.slow > .6) g.translate(Math.sin(s.all * 70) * 5, 0);
          street(X, H, s.turn ? s.turn.d : 40, !!s.turn); if (s.turn) corner(X, H);
          const rows = [...s.list].sort((a, b) => b.d - a.d); for (const o of rows) if (o.d >= 0) thing(o, X, H);
          g.restore();
          if (w) { g.fillStyle = '#ffffff66'; for (let i = 0; i < 9; i++) g.fillRect((i * 97 + s.all * 900) % (X * 1.4) - X * .3, H * (.08 + i * .09), X * .34, 4); }
          if (s.crash) window_broken(X, H); else if (!s.safe || Math.floor(s.all * 12) % 2) { const [x, y, u] = at(s.x, 0, X, H); car(g, pack.run.pic, x, y - Math.abs(Math.sin(s.far * 2.2)) * u * .025, u * .95, s.all, clamp((s.lane - s.x) * 1.3 + (w ? w.side * 1.2 : 0), -1.3, 1.3)); }
          for (const o of rows) if (o.d < 0) thing(o, X, H);
          g.restore(); g.fillStyle = INK; g.fillRect(0, H - 4, X, 9);
          for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.lives ? 1 : .25; heart(g, X / 2 + 40 - i * 34, 36, 11); g.globalAlpha = 1; }
          if (me.on && s.zero) steering(X, Y);
        },
      };
    },
    dive(s, me, pack) { // y: from 0 at the surface to 1 on the sand
      Object.assign(s, { y: .45, v: 0, air: 1, far: 0, gone: 0, extra: 0, list: [], food: [], next: 1.2, treat: 4, lives: 3, safe: 0, slow: 0, puffs: [], sip: 0, n: 0 });
      const at = .3, pace = () => Math.min(1.25, .5 + s.t * .011) * (1 - s.slow * .4), CRY = ['Croc !', 'Miam !', 'Aïe, mes fesses !'];
      const hurt = words => { s.lives--; s.safe = 1.8; s.slow = 1; noise('hit'); navigator.vibrate?.(150); flash(words); if (s.lives <= 0) s.over = true; };
      return {
        ready() { s.y = .4; s.air = 1; s.puffs = []; },
        step(dt, real) {
          s.v += ((me.agape ? -.85 : .5) - s.v) * Math.min(1, dt * 6); s.y += s.v * dt;
          if (s.y < 0 || s.y > 1) { s.y = clamp(s.y, 0, 1); s.v = 0; }
          s.safe = Math.max(0, s.safe - dt); s.slow = Math.max(0, s.slow - dt * .7); s.far += (real ? pace() : .4) * dt;
          if ((s.sip -= dt) < 0) { s.sip = .35; if (s.y > .1) s.puffs.push({ x: at + .1, y: s.y, r: rnd(3, 8) }); }
          for (const b of s.puffs) { b.y -= dt * .55; b.x -= dt * .25; }
          s.puffs = s.puffs.filter(b => b.y > .02);
          if (s.y < .04) s.done = true;
          if (!real) return;
          if (s.y < .06) { if (s.air < .7) noise('take'); s.air = Math.min(1, s.air + dt * 2.2); } else s.air -= dt / 13;
          if (s.air <= 0) { s.air = .6; hurt('De l’air !'); }
          s.gone += pace() * dt; s.score = Math.floor(s.gone * 8) + s.extra;
          if ((s.next -= dt) < 0) { // most of them come where the diver is: nobody can stay at the same place
            const kind = s.score > 140 && Math.random() < .3 ? 2 : s.score > 60 && Math.random() < .4 ? 1 : 0;
            s.list.push({ x: 1.3, y: Math.random() < .65 ? clamp(s.y + rnd(-.08, .08), .03, .95) : rnd(.05, .95), kind, fast: [1.3, 1.15, 1.9][kind], a: rnd(0, 6) }); s.next = rnd(1.05, Math.max(1.35, 2.1 - s.t * .012)); if (kind === 2) noise('gone');
          }
          if ((s.treat -= dt) < 0) { s.food.push({ x: 1.2, y: rnd(.45, .95) }); s.treat = rnd(4, 7); }
          for (const o of s.list) { o.x -= pace() * o.fast * dt; o.a += dt * 2.6; o.now = clamp(o.y + (o.kind === 1 ? Math.sin(o.a) * .16 : 0), 0, 1); if (!s.safe && Math.abs(o.x - at + .02) < .17 && Math.abs(o.now - s.y) < .15) { o.fed = true; hurt(CRY[s.n++ % 3]); if (s.over) return; } }
          for (const o of s.food) { o.x -= pace() * dt; if (Math.abs(o.x - at) < .13 && Math.abs(o.y - s.y) < .15) { o.eaten = true; s.extra += 10; flash('Des frites ! + 10'); noise('good'); } }
          s.list = s.list.filter(o => o.x > -.3); s.food = s.food.filter(o => o.x > -.2 && !o.eaten);
        },
        hint: () => s.phase === 'try' ? 'Ouvre la bouche : il remonte' : s.air < .35 ? 'Va respirer : bouche ouverte !' : s.score < 25 ? me.agape ? 'Ferme : il descend' : 'Ouvre : il remonte' : '',
        draw(X, Y) {
          const H = Y * top, sea = H * .2, low = H * .88, deep = y => sea + H * .07 + y * (low - sea - H * .15), wave = (y, k, colour) => { g.fillStyle = colour; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= X + 20; x += 20) g.lineTo(x, y + Math.sin(x / 26 + s.all * 2.4 * k + s.far * 8) * 4); g.lineTo(X, H); g.fill(); };
          g.save(); g.beginPath(); g.rect(0, 0, X, H); g.clip(); rays(g, X, sea * 1.8, s.all * .1);
          wave(sea, 1, '#5fd0e6'); wave(sea + H * .24, -.6, '#3fb4d6'); wave(sea + H * .47, .4, '#2b93bd');
          for (let i = 0; i < 2; i++) { g.globalAlpha = .5; perron(g, ((i * 1.1 - s.far * .5) % 2.2 + 2.2) % 2.2 * X - X * .4, low + 6, H * .42); g.globalAlpha = 1; }
          for (let i = 0; i < 7; i++) { const x = ((i * .23 - s.far) % 1.61 + 1.61) % 1.61 * X - X * .2, l = H * (.1 + i % 3 * .04); for (const [w, colour] of [[13, INK], [6, '#46a35c']]) { g.beginPath(); g.moveTo(x, low + 6); g.quadraticCurveTo(x + Math.sin(s.all * 2 + i) * 14, low - l * .5, x + Math.sin(s.all * 2 + i + 1) * 10, low - l); g.lineWidth = w; g.lineCap = 'round'; g.strokeStyle = colour; g.stroke(); } }
          g.fillStyle = '#ffe29a'; g.fillRect(0, low, X, H); g.fillStyle = INK; g.fillRect(0, low - 2, X, 5);
          g.lineWidth = 2; g.strokeStyle = '#ffffffcc'; for (const b of s.puffs) { g.beginPath(); g.arc(b.x * X, deep(b.y), b.r, 0, 7); g.stroke(); }
          for (const o of s.food) put(g, pack.fries, o.x * X, deep(o.y), H * .17, Math.sin(s.all * 3) * .15);
          if (!s.safe || Math.floor(s.all * 12) % 2) diver(g, pack.run.pic, at * X, deep(s.y), H * .2, s.all, clamp(s.v * .45, -.4, .3));
          for (const o of s.list) { if (o.kind === 2 && o.x > 1.02) text(g, '!', X - 24, deep(o.now ?? o.y), 44, RED, 5); shark(g, o.x * X, deep(o.now ?? o.y), X * .36, s.all, o.fed ? 0 : clamp(1.4 - Math.abs(o.x - at) * 2.4, 0, 1), o.kind); }
          g.restore(); g.fillStyle = INK; g.fillRect(0, H - 4, X, 9);
          for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.lives ? 1 : .25; heart(g, X / 2 + 40 - i * 34, 36, 11); g.globalAlpha = 1; }
          if (s.phase === 'play') { const w = X * .3; box(g, X / 2 - w / 2 + 6, 58, w, 16, 8, INK, 3); g.fillStyle = s.air < .35 ? RED : '#8fe6ff'; g.beginPath(); g.roundRect(X / 2 - w / 2 + 9, 61, Math.max(8, (w - 6) * s.air), 10, 5); g.fill(); }
          if (me.on && s.zero) { g.strokeStyle = me.agape ? RED : PAPER; g.lineWidth = 7; g.beginPath(); g.ellipse(me.x, me.y + me.w * .38, me.w * .2, me.w * (me.agape ? .2 : .06), 0, 0, 7); g.stroke(); }
        },
      };
    },
  };

  // What the games share: the hand or the face in the circle, one try, 3, 2, 1, then the game
  function start(id, pack, learnt) {
    const { hand } = GAMES[id], f = hand ? See.hand : See.face, me = { on: false, x: 0, y: 0, w: 1, X: 1, Y: 1, grip: 1, shut: false, closed: false, agape: false, wide: false, armed: true, lean: 0, sway: 0 };
    const s = { id, phase: 'find', score: 0, over: false, done: false, t: 0, all: 0, still: 0, wait: 0, zero: null }, game = RULES[id](s, me, pack);
    const look = dt => {
      me.X = canvas.clientWidth; me.Y = canvas.clientHeight; const to = place(f, me.X, me.Y), soft = me.on ? 1 - Math.exp(-dt / .025) : 1; me.on = f.on; for (const i of ['x', 'y', 'w']) me[i] += (to[i] - me[i]) * soft;
      me.closed = me.wide = false;
      if (hand) { me.grip = f.open; if (!me.shut && f.open < .35) me.shut = me.closed = true; else if (f.open > .55) me.shut = false; }
      else { // how far the head moved to the side, in widths of the face, with a little of its tilt. Then the mouth: one that is opening or closing fast is enough, without waiting for the end of the movement
        if (s.zero) { const on = clamp((performance.now() - f.shot) / 1000, 0, .14) * .7; me.lean = (f.x + f.vx * on - s.zero.x) / s.zero.w + (f.tilt - s.zero.tilt) / 60; me.sway += (me.lean - me.sway) * soft; }
        const o = f.open - (s.zero?.open ?? 0);
        if (o < .04) me.armed = true;
        if (me.armed && (o > .055 || o > .03 && f.vo > .6)) { me.agape = me.wide = true; me.armed = false; } else if (o < .04 || f.vo < -1) me.agape = false;
      }
    };
    const count = () => { s.phase = 'count'; s.wait = 2.4; };
    s.step = dt => {
      s.all += dt; look(dt);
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
    else if (id === 'drive') {
      const k = t % 3 / 3, a = k < .12 ? 0 : k < .4 ? 1 : k < .62 ? 0 : k < .9 ? -1 : 0, x = 95 + a * 46;
      c.save(); c.beginPath(); c.rect(0, 0, 190, 240); c.clip(); c.fillStyle = '#8fd8f0'; c.fillRect(0, 0, 190, 90); c.fillStyle = '#7cc47f'; c.fillRect(0, 84, 190, 160); shape(c, '#4b4a52', [[88, 84], [102, 84], [210, 240], [-20, 240]]); c.fillStyle = PAPER; for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const q = (i + t * 1.6 % 1) / 4, y = 84 + q * q * 156; c.fillRect(95 + m * (3 + q * q * 36) - 1, y, 3, 6 + q * 14); }
      const q = (k * 2 + .4) % 1, lane = k < .3 || k > .8 ? 0 : 1; cone(c, 95 + lane * (8 + q * q * 48), 90 + q * q * 140, 14 + q * q * 44); car(c, pack.run.pic, x, 226, 78, t, a); c.restore();
      c.fillStyle = INK; c.fillRect(190, 0, 5, 240); c.save(); c.translate(256, 210); c.rotate(a * .3); c.lineCap = c.lineJoin = 'round'; for (const [w, ink] of [[20, INK], [11, a ? '#3dff7a' : PAPER]]) { c.beginPath(); c.moveTo(-42, 4); c.quadraticCurveTo(-40, -52, 0, -52); c.quadraticCurveTo(40, -52, 42, 4); c.lineWidth = w; c.strokeStyle = ink; c.stroke(); } disc(c, 0, -104, 34, PAPER, 5); for (const e of [-12, 12]) disc(c, e, -110, 4, INK); c.beginPath(); c.arc(0, -98, 12, .3, 2.84); c.lineWidth = 4; c.stroke(); c.rotate(a * .9); c.beginPath(); c.arc(0, -26, 20, 0, 7); c.moveTo(-20, -26); c.lineTo(20, -26); for (const [w, ink] of [[15, INK], [7, SUN]]) { c.lineWidth = w; c.strokeStyle = ink; c.stroke(); } c.restore();
    }
    else {
      const dive = id === 'dive', night = id === 'zombie', k = t % 2 / 2, up = clamp(Math.sin((k - .3) / .5 * Math.PI), 0, 1) * (k > .3 && k < .8 ? 1 : 0), open = dive ? k < .5 : k > .28 && k < .55;
      c.save(); c.beginPath(); c.rect(0, 0, 190, 240); c.clip();
      if (dive) { c.fillStyle = '#5fd0e6'; c.fillRect(0, 36, 190, 210); c.fillStyle = '#3fb4d6'; c.fillRect(0, 130, 190, 110); shark(c, 150, 178 - Math.sin(k * 6.28) * 8, 104, t, .6, 0); diver(c, pack.run.pic, 104, 112 - Math.sin(k * 6.28) * 36, 62, t, 0); }
      else { if (night) { c.fillStyle = '#2a1d5c'; c.fillRect(0, 0, 190, 240); } c.fillStyle = night ? '#3c6b45' : '#46a35c'; c.fillRect(0, 176, 190, 64); (night ? pack6 : crate)(c, 250 - k * 260, 176, night ? 44 : 34, 26); if (night) ghost(c, 156, 34, 20, t, 0); runner(c, night ? pack.zombie : pack.run.pic, 72, 176 - up * 62, 120, t * 12, up > 0, night); }
      c.restore(); c.fillStyle = INK; c.fillRect(190, 0, 5, 240);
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
      let ahead = false, last = performance.now(), sharp = Math.min(2, devicePixelRatio || 1), pace = 16;
      const frame = at => {
        const X = canvas.clientWidth, Y = canvas.clientHeight, goal = need();
        let rest = clamp((at - last) / 1000, 0, .15);
        pace = pace * .96 + Math.min(100, at - last) * .04; if (pace > 24 && sharp > 1) { sharp = Math.max(1, sharp - .5); pace = 16; } // too slow for this phone: a little less sharp, and smooth
        const k = sharp;
        if (canvas.width !== Math.round(X * k) || canvas.height !== Math.round(Y * k)) { canvas.width = Math.round(X * k); canvas.height = Math.round(Y * k); }
        last = at; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, X, Y);
        while (rest > .0005 && !s.over) { const dt = Math.min(rest, .034); s.step(dt); rest -= dt; } // a slow phone draws less often, but time goes as fast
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
      numbers = `${Math.round(1000 / pace)} images/s, vue ${Math.round(See.stats.rate)}/s, retard ${Math.round(See.stats.lag)} ms${See.apart ? '' : ', à part non'}`;
      return alive() ? s.score : null;
    } finally {
      document.removeEventListener('visibilitychange', away);
      if (alive()) { See.stop(); $('play').hidden = true; wipe(); clearTimeout(closing); closing = setTimeout(close, 20000); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  return { GAMES, open, run, noise, envelope, runner, diver, car, zombied, get engine() { return engine; }, get numbers() { return numbers; } };
})();
