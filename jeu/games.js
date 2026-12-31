// Five movements, all made with the head in front of the screen. A game is one of them, with words and a picture
const Games = (() => {
  // stage: the part of the screen kept for the drawing, above the player. count: what one point is called
  const MOVES = {
    danser: { name: 'Imite', how: 'Fais comme lui avec ta tête.', verbs: ['Danse avec', 'Suis', 'Imite'], unit: '', count: ['pas de danse', 'pas de danse'], house: 12, stage: .47, hint: 'le bourgmestre, ton chef, ta mère' },
    fuir: { name: 'Esquive', how: 'Ça fonce sur toi. Penche-toi de l’autre côté.', verbs: ['Fuis', 'Évite', 'Esquive'], unit: '', count: ['esquive', 'esquives'], house: 8, stage: .34, hint: 'ton ex, ton chef, le lundi matin' },
    frotter: { name: 'Frotte', how: 'Ta tête est l’éponge. Va sur la tache et fais non.', verbs: ['Nettoie', 'Efface', 'Gratte', 'Astique'], unit: '', count: ['tache partie', 'taches parties'], house: 6, stage: .22, hint: 'la friterie, ton passé, le tableau du prof' },
    caresser: { name: 'Berce', how: 'Penche-toi à gauche, puis à droite, doucement. S’il ouvre un œil, ne bouge plus.', verbs: ['Berce', 'Endors', 'Calme', 'Hypnotise'], unit: '', count: ['balancement', 'balancements'], house: 10, stage: .47, hint: 'le sanglier, le videur, ta belle-mère' },
    porter: { name: 'Porte', how: 'Le plateau est sur ta tête. Penche-la pour qu’il reste droit.', verbs: ['Porte', 'Sauve', 'Protège'], unit: 's', count: ['sans tout casser', 'sans tout casser'], house: 15, stage: .34, hint: 'les bières, les frites, ta dignité' },
  };
  const HOUSE = [
    { move: 'danser', verb: 'Danse avec', what: 'le bourgmestre', art: 'bourgmestre', cry: 'Liège est fière' },
    { move: 'fuir', verb: 'Fuis', what: 'ton ex', art: 'ex', cry: 'On peut parler ?' },
    { move: 'frotter', verb: 'Nettoie', what: 'la friterie', art: 'graisse', cry: 'Contrôle dans deux minutes' },
    { move: 'caresser', verb: 'Endors', what: 'le sanglier', art: 'sanglier', cry: 'Grrrr' },
    { move: 'porter', verb: 'Porte', what: 'les bières', art: 'biere', cry: 'Pardon, je passe' },
    { move: 'fuir', verb: 'Évite', what: 'l’addition', art: 'addition', cry: 'Et le pourboire ?' },
    { move: 'frotter', verb: 'Efface', what: 'tes messages de 3 h du matin', art: 'message', cry: 'Vu à 03:15' },
    { move: 'caresser', verb: 'Berce', what: 'le videur', art: 'videur', cry: 'Pas ce soir' },
    { move: 'porter', verb: 'Sauve', what: 'les frites', art: 'frites', cry: 'Je peux en prendre une ?' },
  ];
  const DEFAULT = { danser: 'bourgmestre', fuir: 'ex', frotter: 'graisse', caresser: 'sanglier', porter: 'biere' };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), rad = Math.PI / 180;
  const LEFT = 'Penche-toi à gauche', RIGHT = 'Penche-toi à droite', STILL = 'Ne bouge plus !';

  // Each game gives: steps (what is learnt first: words, an arrow, and when it is done), play(dt), and what it draws.
  // s: the state that everybody sees. me: the head, from the place where it was at the start. side: -1 is far enough on the left, 1 on the right
  const GAMES = {
    danser(kit, s, me) {
      const WORDS = { g: LEFT, d: RIGHT, b: 'Baisse-toi', o: 'Ouvre la bouche' }, TO = { g: [-1, 0, 0], d: [1, 0, 0], b: [0, 1, 0], o: [0, 0, 1] };
      Object.assign(s, { pose: '', age: 0, long: 2.4, n: 0, x: 0, down: 0, mouth: 0 });
      const did = () => ({ g: me.side < -1, d: me.side > 1, b: me.down > 1, o: me.open > .07 })[s.pose];
      const pick = () => { let p; do p = 'gdgdbbo'[Math.floor(Math.random() * 7)]; while (p === s.pose); s.pose = p; s.age = 0; s.hit = false; s.long = Math.max(1.05, 2.4 - s.n * .035); s.tempo = s.long / 4; s.n++; };
      return {
        steps: ['g', 'd', 'b', 'o'].map(p => ({ say: WORDS[p], arrow: p, begin: () => { s.pose = p; }, ok: did })),
        ready() { s.pose = ''; s.hit = true; s.age = 9; },
        play(dt) {
          s.age += dt;
          if (s.age >= s.long) { if (s.pose && !s.hit) s.lose(); pick(); }
          else if (!s.hit && s.age > .1 && did()) { s.point(); if (s.score % 8 === 0) kit.flash(kit.cry); }
        },
        move(dt) { const [x, down, mouth] = TO[s.pose] ?? [0, 0, 0], k = Math.min(1, dt * 13); s.x += (x - s.x) * k; s.down += (down - s.down) * k; s.mouth += (mouth - s.mouth) * k; },
        hint: () => !s.hit && s.pose ? { say: s.n < 9 ? WORDS[s.pose] : '', arrow: s.pose } : null,
        back(g, X, floor) { const on = s.phase === 'play', beat = Math.sin(s.all * 5); kit.dancer(g, X / 2 + s.x * X * .17, floor + 6, floor * .84, { hop: Math.abs(beat) * (on ? 1 : .3), down: s.down, lean: s.x * 13, mouth: s.mouth, side: s.x, swing: on ? beat : 0 }); },
      };
    },
    fuir(kit, s, me) { // it shows on which side it comes, then it runs at the player
      Object.assign(s, { from: 0, age: 0, long: 2.4, gone: 0, wait: .6, n: 0 });
      const away = () => me.side * -s.from > 1 || me.down > 1, begin = from => { s.from = from; s.age = 0; s.gone = 0; };
      return {
        steps: [-1, 1].map(from => ({ say: from < 0 ? RIGHT : LEFT, arrow: from < 0 ? 'd' : 'g', begin: () => begin(from), ok: away })),
        ready() { s.from = 0; s.wait = .5; },
        play(dt) {
          if (!s.from) { s.wait -= dt; if (s.wait < 0) { begin(Math.random() < .5 ? -1 : 1); s.long = Math.max(1.15, 2.4 - s.n++ * .05); kit.noise('jump'); } return; }
          if (s.gone) { s.gone += dt; if (s.gone > .5) { s.from = 0; s.wait = Math.max(.15, .5 - s.n * .015); } return; }
          s.age += dt;
          if (s.age >= s.long) { s.gone = .001; if (away()) s.point(); else { s.lose(); kit.noise('cry'); } s.caught = !s.hit; s.hit = false; }
        },
        move(dt) { if (s.phase === 'learn') s.age = Math.min(s.long * .62, s.age + dt); },
        hint: () => s.from && !s.gone ? { say: s.n < 5 ? s.from < 0 ? RIGHT : LEFT : '', arrow: s.from < 0 ? 'd' : 'g' } : null,
        front(g, X, Y, floor, at, zero) {
          if (!s.from) return;
          const p = s.age / s.long, run = clamp((p - .4) / .6, 0, 1) ** 1.7, x0 = X * (.5 + s.from * .33), y0 = floor * .6, x1 = zero.x + s.from * zero.w * (s.caught && s.gone ? 0 : .3), size = zero.w * (1.05 + run * .55);
          const x = s.gone && !s.caught ? x1 - s.from * s.gone * X * 1.6 : x0 + (x1 - x0) * run, y = s.gone && !s.caught ? zero.y + s.gone * s.gone * Y : y0 + (zero.y - y0) * run;
          kit.put(g, kit.pic, x, y, size * (s.caught && s.gone ? 1.3 : 1), Math.sin(s.all * 14) * .09);
          if (run < .1) kit.bubble(g, kit.cry, x - s.from * X * .2, floor * .98);
        },
      };
    },
    frotter(kit, s, me) {
      Object.assign(s, { spot: null, foam: [], limit: 30 });
      const next = x => { s.spot = { x: x ?? [-.55, 0, .55].filter(v => v !== s.spot?.x)[Math.floor(Math.random() * 2)], left: 1, turn: rnd(-.5, .5) }; }, on = () => s.spot && Math.abs(me.x - s.spot.x) < .5;
      const rub = () => {
        if (!s.spot || !me.rub || !on()) return false;
        s.spot.left -= me.rub / 2.4;
        for (let i = 0; i < 2; i++) s.foam.push({ x: rnd(-.6, .6), y: rnd(-.6, .4), r: rnd(6, 18), t: 0 });
        kit.noise('rub');
        return s.spot.left <= 0;
      };
      return {
        steps: [{ say: 'Fais non de la tête', arrow: 'gd', begin: () => next(0), ok: rub }, { say: 'Va sur la tache et fais non', begin: () => next(.55), ok: rub, get arrow() { return on() ? 'gd' : 'd'; } }],
        ready() { next(-.55); },
        play() { if (rub()) { s.point(); s.hit = false; next(); if (s.score % 4 === 0) kit.flash(kit.cry); } },
        move(dt) { for (const b of s.foam) b.t += dt; s.foam = s.foam.filter(b => b.t < .7).slice(-40); if (s.phase === 'learn' && s.hit) s.spot = null; },
        hint: () => on() ? { say: 'Fais non', arrow: 'gd' } : { say: 'Va sur la tache', arrow: me.x > s.spot.x ? 'g' : 'd' },
        front(g, X, Y, floor, at, zero) {
          if (s.spot) { g.globalAlpha = clamp(.2 + s.spot.left * .75, 0, 1); kit.put(g, kit.pic, zero.x + s.spot.x * zero.w, zero.y, zero.w * (1 + s.spot.left * .45), s.spot.turn); g.globalAlpha = 1; }
          for (const b of s.foam) { g.globalAlpha = 1 - b.t / .7; g.fillStyle = '#fff'; g.beginPath(); g.arc(at.x + b.x * at.w, at.y + b.y * at.w - b.t * 60, b.r, 0, 7); g.fill(); g.globalAlpha = 1; }
          kit.wear(g, kit.sponge, at, 1.1, .95);
        },
      };
    },
    caresser(kit, s, me) {
      Object.assign(s, { last: 0, since: 9, eye: 0, next: 5, from: null, roll: 0, hearts: [], limit: 40 });
      const swing = () => { const side = me.side > .8 ? 1 : me.side < -.8 ? -1 : 0; if (!side || side === s.last) return false; s.last = side; return true; };
      const moved = () => Math.abs(me.x - s.from.x) > .2 || Math.abs(me.tilt - s.from.tilt) > 9 || Math.abs(me.y - s.from.y) > .2;
      return {
        steps: [{ say: LEFT, arrow: 'g', begin() {}, ok: () => me.side < -.8 }, { say: RIGHT, arrow: 'd', begin() {}, ok: () => me.side > .8 },
          { say: STILL, arrow: '', begin() { s.eye = .001; s.from = null; kit.noise('eye'); }, ok(dt) { if (!s.from || moved()) { s.from = { ...me }; s.eye = .001; } s.eye += dt; return s.eye > 1.3; } }],
        ready() { s.eye = 0; s.last = 0; },
        play(dt) {
          s.since += dt;
          if (s.eye) { // one eye open: a moment to stop, then nothing may move
            s.eye += dt;
            if (!s.from && s.eye > Math.max(.65, 1.1 - s.t * .01)) s.from = { ...me };
            if (s.from && s.eye < 9 && moved()) { s.lose(); s.eye = 9; }
            if (s.eye > (s.eye >= 9 ? 9.8 : 2.4)) { s.eye = 0; s.last = 0; s.since = 9; s.next = Math.max(2.4, rnd(3.6, 5.6) - s.t * .03); }
            return;
          }
          s.next -= dt;
          if (s.next < 0) { s.eye = .001; s.from = null; kit.noise('eye'); return; }
          if (swing()) {
            if (s.since < .36) { s.lose(); s.eye = 9; kit.flash('Trop vite !'); return; }
            s.since = 0; s.score++; kit.noise('purr'); s.hearts.push({ x: rnd(-.25, .25), t: 0 });
          }
        },
        move(dt) { s.roll += (clamp(me.side, -1.3, 1.3) - s.roll) * Math.min(1, dt * 7); for (const h of s.hearts) h.t += dt; s.hearts = s.hearts.filter(h => h.t < 1.3); },
        hint: () => s.eye ? { say: s.eye >= 9 ? '' : STILL, arrow: '' } : { say: s.score < 4 ? s.last < 0 ? RIGHT : LEFT : '', arrow: s.last < 0 ? 'd' : 'g' },
        back(g, X, floor) {
          const size = floor * .86, x = X / 2 + s.roll * X * .12, y = floor * .56;
          kit.put(g, s.eye ? kit.awake : kit.pic, x, y, size * (1 + Math.sin(s.all * 2.2) * .02), s.roll * .24, !s.eye);
          if (!s.eye) for (let i = 0; i < 3; i++) { const p = (s.all * .5 + i / 3) % 1; g.globalAlpha = 1 - p; kit.text(g, 'z', x + size * .36 + p * 34, y - size * .2 - p * 60, 30, '#fffaf0', 4); g.globalAlpha = 1; }
          for (const h of s.hearts) { g.globalAlpha = 1 - h.t / 1.3; kit.heart(g, X / 2 + h.x * X, floor * .5 - h.t * 80, 22); g.globalAlpha = 1; }
        },
      };
    },
    porter(kit, s, me) { // the tray leans with the head, and somebody pushes it: the head has to lean the other way
      Object.assign(s, { push: 0, go: 0, next: 1, slide: 0, falls: [], own: true });
      return {
        steps: [{ say: 'Penche la tête à gauche', arrow: 'g', begin() {}, ok: () => me.tilt < -9 }, { say: 'Penche la tête à droite', arrow: 'd', begin() {}, ok: () => me.tilt > 9 }],
        ready() {},
        play(dt) {
          s.next -= dt;
          if (s.next < 0) { s.go = (Math.random() < .5 ? -1 : 1) * Math.min(23, rnd(10, 13) + s.t * .28); s.next = Math.max(2.2, rnd(3.6, 4.8) - s.t * .03); kit.noise('jump'); kit.flash(kit.cry); }
          s.push += (s.go - s.push) * Math.min(1, dt * 4);
          const lean = me.tilt + s.push;
          s.slide += Math.abs(lean) < 5 ? -s.slide * Math.min(1, dt * 2) : lean / 27 * dt;
          if (Math.abs(s.slide) > 1) { s.falls.push({ side: Math.sign(s.slide), t: 0 }); s.slide = 0; s.go = 0; s.next = 1.8; kit.noise('crash'); s.lose(); }
          s.score = s.t;
        },
        move(dt) { for (const f of s.falls) f.t += dt; s.falls = s.falls.filter(f => f.t < 1.3); },
        hint: () => Math.abs(s.slide) > .22 ? { say: s.slide > 0 ? 'Penche la tête à gauche' : 'Penche la tête à droite', arrow: s.slide > 0 ? 'g' : 'd' } : null,
        front(g, X, Y, floor, at) {
          const a = me.real * rad, w = Math.min(X * .8, at.w * 1.75), up = at.w * .74, each = w / 3.1, x = at.x + Math.sin(a) * up, y = at.y - Math.cos(a) * up;
          g.save(); g.translate(x, y); g.rotate((me.tilt + s.push) * rad);
          for (let i = 0; i < s.lives; i++) kit.put(g, kit.pic, (i - (s.lives - 1) / 2) * each * .9 + s.slide * w * .3, -each * .52, each * 1.2, s.slide * .3, false);
          g.fillStyle = '#c9ccd6'; g.strokeStyle = Art.INK; g.lineWidth = 5; g.beginPath(); g.roundRect(-w / 2, 0, w, 18, 9); g.fill(); g.stroke(); g.restore();
          for (const f of s.falls) kit.put(g, kit.pic, x + f.side * (w * .4 + f.t * 90), y + f.t * f.t * 800, each * 1.2, f.side * f.t * 7, false);
        },
      };
    },
  };

  // What all the games share: first the head in the circle, then each movement tried once, then 3, 2, 1, then the game
  function engine(move, kit) {
    const { face } = kit, stage = MOVES[move].stage, me = { x: 0, y: 0, tilt: 0, real: 0, turn: 0, open: 0, side: 0, down: 0, rub: 0 };
    const s = { move, phase: 'head', score: 0, over: false, t: 0, all: 0, zero: null, still: 0, lesson: 0, wait: 0, hit: false, lives: 3, good: 0, bad: 0, lost: 0, bits: [], tempo: .42, beat: 0, i: 0, limit: 0 };
    let seen = 0;
    s.cheer = () => { s.hit = true; s.good = 1; kit.noise('pop'); for (let i = 0; i < 12; i++) s.bits.push({ x: 0, y: 0, vx: rnd(-240, 240), vy: rnd(-420, -120), t: 0, c: ['#e3291d', '#ffc917', '#4fd6a2', '#ff7fa8'][i % 4], r: rnd(5, 11) }); };
    s.point = () => { s.score++; s.cheer(); };
    s.lose = () => { s.lives--; s.bad = 1; kit.noise('no'); navigator.vibrate?.(120); if (s.lives <= 0) s.over = true; };
    const game = GAMES[move](kit, s, me), begin = () => { s.phase = 'learn'; s.hit = false; game.steps[s.lesson].begin(); }, count = () => { s.phase = 'count'; s.wait = 2.7; game.ready(); };
    const look = () => {
      const z = s.zero, x = (face.x - z.x) / z.w, tilt = face.tilt - z.tilt, turn = face.turn - z.turn, new_ = face.at !== seen, went = Math.abs(x - me.x) + Math.abs(turn - me.turn) * 1.3;
      me.rub = new_ && went > .03 ? Math.min(.5, went) : 0; seen = face.at;
      Object.assign(me, { x, tilt, turn, real: face.tilt, y: (face.y - z.y) / z.w / kit.ratio(), open: face.open - z.open });
      me.side = Math.abs(x / .36) > Math.abs(tilt / 14) ? x / .36 : tilt / 14; me.down = me.y / .32;
    };
    s.step = dt => {
      s.all += dt; s.good = Math.max(0, s.good - dt * 1.4); s.bad = Math.max(0, s.bad - dt * 1.4);
      for (const b of s.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt; }
      s.bits = s.bits.filter(b => b.t < 1.2);
      s.lost = face.on ? 0 : s.lost + dt;
      if (!face.on) return; // nothing moves and nothing is lost while the head is not in the picture
      if (s.phase === 'head') {
        const good = Math.abs(face.x - .5) < .2 && face.w > .16 && face.w < .75 && face.open < .12;
        s.still = good ? s.still + dt : 0;
        if (s.still > .8) { const { x, y, w, tilt, turn, open } = face; s.zero = { x, y, w, tilt, turn, open }; seen = face.at; kit.noise('beep'); if (kit.first) begin(); else count(); }
        return;
      }
      look();
      game.move?.(dt);
      if (s.phase === 'learn') {
        if (s.hit) { s.wait -= dt; if (s.wait <= 0) { s.lesson++; if (s.lesson < game.steps.length) begin(); else count(); } }
        else if (game.steps[s.lesson].ok(dt)) { s.cheer(); s.wait = 1; }
      } else if (s.phase === 'count') {
        const n = Math.ceil(s.wait / .9);
        s.wait -= dt;
        if (Math.ceil(s.wait / .9) < n) kit.noise(n === 1 ? 'start' : 'beep');
        if (s.wait <= 0) { s.phase = 'play'; kit.flash('C’est parti !'); }
      } else {
        s.t += dt; s.beat -= dt;
        if (s.beat <= 0 && move !== 'caresser') { s.beat += s.tempo; kit.noise('beat', { i: s.i++, long: s.tempo }); }
        game.play(dt);
        if (s.limit && s.t >= s.limit) s.over = s.done = true;
      }
    };
    s.draw = (g, X, Y) => {
      const floor = Y * stage, red = s.bad > .5, on = face.on && s.zero, at = kit.onScreen(face, X, Y), zero = s.zero && kit.onScreen(s.zero, X, Y);
      g.fillStyle = red ? '#ff5d5d' : '#ffc917'; g.fillRect(0, 0, X, floor);
      g.save(); g.beginPath(); g.rect(0, 0, X, floor); g.clip();
      g.fillStyle = red ? '#ff7a75' : '#ffd84f';
      for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI + s.all * .15; g.beginPath(); g.moveTo(X / 2, floor * .55); g.arc(X / 2, floor * .55, X * 1.3, a, a + Math.PI / 12); g.fill(); }
      for (const x of [.86, .14]) kit.perron(g, X * x, floor - 6, floor * .62); // the Perron of Liège
      game.back?.(g, X, floor);
      g.restore();
      g.fillStyle = Art.INK; g.fillRect(0, floor - 4, X, 9);
      if (on) { if (!['frotter', 'porter'].includes(move)) kit.wear(g, kit.ahead() ? kit.crown : kit.hat, at, 1.15, 1.14); game.front?.(g, X, Y, floor, at, zero); }
      for (const b of s.bits) { g.fillStyle = b.c; g.fillRect(X / 2 + b.x, Y * .7 + b.y, b.r, b.r * 1.6); }
      const middle = floor + (Y - floor) * .5, tell = !on ? { say: !face.on ? 'Mets ta tête ici' : Math.abs(face.x - .5) > .2 ? 'Au milieu' : face.w < .16 ? 'Approche-toi' : face.w > .75 ? 'Recule un peu' : 'Reste droit' }
        : s.phase === 'learn' ? s.hit ? null : game.steps[s.lesson] : s.phase === 'play' && !s.over ? game.hint() : null;
      if (!on) { g.save(); g.strokeStyle = '#fffaf0'; g.lineWidth = 7; g.setLineDash([18, 14]); g.lineDashOffset = -s.all * 40; g.beginPath(); g.ellipse(X / 2, middle, X * .24, X * .31, 0, 0, 7); g.stroke(); g.restore(); }
      const yes = s.good > .35, words = tell?.say || (on && yes ? 'Oui !' : ''), n = Math.ceil(s.wait / .9);
      if (words) kit.text(g, words, X / 2, Y - 50, Math.min(40, X * .1, X * 1.75 / words.length), tell?.say ? '#fffaf0' : '#ffc917', 7);
      for (const a of tell?.arrow ?? '') if (a === 'b') kit.arrow(g, X / 2, Y - 108, true, 1.3, Math.PI / 2); else if (a !== 'o') kit.arrow(g, a === 'd' ? X - 50 : 50, middle, a === 'd', 1.3);
      if (on && s.phase === 'count' && n > 0) kit.text(g, String(n), X / 2, middle, X * .42, '#ffc917', 10);
      if (!s.own) for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.lives ? 1 : .25; kit.heart(g, X / 2 + 44 - i * 34, 36, 11); g.globalAlpha = 1; }
      if (s.limit && s.phase === 'play') { g.fillStyle = Art.INK; g.fillRect(0, Y - 14, X, 14); g.fillStyle = '#ffc917'; g.fillRect(0, Y - 10, X * Math.max(0, 1 - s.t / s.limit), 7); }
    };
    return s;
  }

  // The little scene that shows what to do, before each game. The round head is the player
  function you(g, x, y, r, m = {}) {
    g.lineWidth = 5; g.strokeStyle = Art.INK; g.lineCap = 'round';
    g.fillStyle = '#4fd6a2'; g.beginPath(); g.ellipse(x, y + r * 1.95, r * 1.25, r * .8, 0, Math.PI, 0); g.fill(); g.stroke();
    g.save(); g.translate(x + (m.side ?? 0) * r * .7, y + (m.down ?? 0) * r * .5); g.rotate((m.tilt ?? m.side ?? 0) * .35);
    g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
    const look = (m.look ?? 0) * r * .4;
    g.fillStyle = Art.INK; for (const e of [-.35, .35]) { g.beginPath(); g.arc(look + e * r, -r * .12, r * .11, 0, 7); g.fill(); }
    g.beginPath(); if (m.open) { g.ellipse(look, r * .45, r * .2, r * .26 * m.open, 0, 0, 7); g.fill(); } else { g.arc(look, r * .22, r * .32, .3, Math.PI - .3); g.stroke(); }
    m.on?.(-r); g.restore();
  }
  function demo(g, move, t, kit) { // on a canvas of 320 by 240
    g.clearRect(0, 0, 320, 240);
    const put = (pic, x, y, size, turn = 0) => pic && kit.put(g, pic, x, y, size, turn, false), wave = (a, b) => clamp(Math.sin(a) * b, -1, 1);
    if (move === 'danser') {
      const at = u => { const p = Math.floor(Math.max(0, u) / 1.3) % 4, k = clamp(Math.sin((Math.max(0, u) / 1.3 % 1) * Math.PI) * 2, 0, 1); return { side: p === 0 ? -k : p === 1 ? k : 0, down: p === 2 ? k : 0, open: p === 3 ? k : 0 }; }, him = at(t);
      put(kit.pic, 82 + him.side * 26, 104 + him.down * 26, 130 * (1 + him.open * .12), him.side * .3); you(g, 236, 112, 44, at(t - .35));
    } else if (move === 'fuir') {
      const from = Math.floor(t / 2) % 2 ? 1 : -1, p = t % 2 / 2, k = clamp((p - .25) * 5, 0, 1) * clamp((1 - p) * 6, 0, 1);
      you(g, 160, 120, 44, { side: -from * k * 1.1 }); put(kit.pic, 160 + from * (130 - 105 * clamp(p * 1.7, 0, 1)), 110, 108, -from * .15);
    } else if (move === 'frotter') {
      const p = t % 2.4 / 2.4, shake = Math.sin(t * 13);
      you(g, 160, 130, 48, { side: shake * .22, tilt: 0, look: shake, on: top => put(kit.sponge, 0, top - 14, 84) }); g.globalAlpha = clamp(.95 - p * 1.1, 0, 1); put(kit.pic, 160, 128, 150 - p * 40, .2); g.globalAlpha = 1;
    } else if (move === 'caresser') {
      const u = t % 5.6, still = u > 3.9, side = still ? 0 : wave(u / 3.9 * Math.PI * 4, 1.1);
      put(still ? kit.awake : kit.pic, 86 + side * 14, 104, 142, side * .26); you(g, 238, 116, 44, { side });
      if (still) kit.text(g, STILL, 160, 24, 26, '#fffaf0', 5);
    } else {
      const push = Math.sin(t * 1.7), tilt = -Math.sin(t * 1.7 - .5);
      you(g, 160, 150, 44, { tilt, on: top => { g.save(); g.translate(0, top - 6); g.rotate(-(tilt * .35) + (push + tilt) * .3); for (const i of [-1, 0, 1]) put(kit.pic, i * 44 + (push + tilt) * 20, -28, 62); g.fillStyle = '#c9ccd6'; g.beginPath(); g.roundRect(-78, 0, 156, 12, 6); g.fill(); g.lineWidth = 4; g.stroke(); g.restore(); } });
    }
  }

  const title = g => `${g.verb} ${g.what}`;
  const shown = (move, score) => MOVES[move].unit ? `${score.toFixed(1).replace('.', ',')}\u00a0s` : String(Math.floor(score + 1e-9));
  const counted = (move, score) => `${shown(move, score)} ${MOVES[move].count[Math.floor(score) > 1 ? 1 : 0]}`;
  return { MOVES, HOUSE, DEFAULT, engine, demo, title, shown, counted };
})();
