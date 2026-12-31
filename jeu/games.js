// Four movements. A game is one of them, with words and a picture that anybody can change
const Games = (() => {
  const MOVES = {
    danser: { name: 'Danse', how: 'Fais comme lui avec ta tête.', verbs: ['Danse avec', 'Suis', 'Imite'], unit: '', house: 12, hint: 'le bourgmestre, ton chef, ta mère', front: true },
    fuir: { name: 'Tourne', how: 'Il arrive derrière toi. Tourne pour ne pas le voir en face.', verbs: ['Fuis', 'Évite', 'Esquive'], unit: 's', house: 9, hint: 'ton ex, ton chef, le lundi matin' },
    frotter: { name: 'Frotte', how: 'Vise une tache et secoue ton téléphone de haut en bas.', verbs: ['Nettoie', 'Efface', 'Gratte', 'Astique'], unit: '', house: 6, hint: 'la friterie, ton passé, le tableau du prof' },
    caresser: { name: 'Caresse', how: 'Balance doucement ton téléphone de gauche à droite. S’il se réveille, ne bouge plus.', verbs: ['Caresse', 'Calme', 'Berce', 'Hypnotise'], unit: '', house: 5, hint: 'le sanglier, le videur, ta belle-mère' },
    porter: { name: 'Porte', how: 'Garde le plateau à plat, même quand on te bouscule.', verbs: ['Porte', 'Sauve', 'Protège'], unit: 's', house: 9, hint: 'les bières, les frites, ta dignité' },
  };
  const HOUSE = [
    { move: 'danser', verb: 'Danse avec', what: 'le bourgmestre', art: 'bourgmestre', cry: 'Liège est fière' },
    { move: 'fuir', verb: 'Fuis', what: 'ton ex', art: 'ex', cry: 'On peut parler ?' },
    { move: 'frotter', verb: 'Nettoie', what: 'la friterie', art: 'graisse', cry: 'Contrôle dans deux minutes' },
    { move: 'caresser', verb: 'Caresse', what: 'le sanglier', art: 'sanglier', cry: 'Grrrr' },
    { move: 'porter', verb: 'Porte', what: 'les bières', art: 'biere', cry: 'Pardon, je passe' },
    { move: 'fuir', verb: 'Évite', what: 'l’addition', art: 'addition', cry: 'Et le pourboire ?' },
    { move: 'frotter', verb: 'Efface', what: 'tes messages de 3 h du matin', art: 'message', cry: 'Vu à 03:15' },
    { move: 'caresser', verb: 'Berce', what: 'le videur', art: 'videur', cry: 'Pas ce soir' },
    { move: 'porter', verb: 'Sauve', what: 'les frites', art: 'frites', cry: 'Je peux en prendre une ?' },
  ];
  const DEFAULT = { danser: 'bourgmestre', fuir: 'ex', frotter: 'graisse', caresser: 'sanglier', porter: 'biere' };
  const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const bar = (g, X, Y, k) => { g.fillStyle = Art.INK; g.fillRect(0, Y - 14, X, 14); g.fillStyle = '#ffc917'; g.fillRect(0, Y - 10, X * k, 7); };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a);

  // kit: pic, awake, hand, sponge (stickers), aim, noise(name, more), cry. Each engine gives step(seconds), draw(g, X, Y), score, over
  const ENGINES = {
    danser(kit) {
      const { face } = kit, STAGE = .47, WORDS = { g: 'À gauche', d: 'À droite', b: 'En bas', o: 'Ouvre la bouche' }, LESSONS = kit.first ? ['g', 'd', 'b', 'o'] : ['g', 'd'];
      const s = { score: 0, over: false, t: 0, all: 0, stage: STAGE, zero: null, still: 0, lesson: 0, wait: .8, pose: '', last: '', age: 0, long: 1.55, hit: false, hearts: 3, beat: 0, count: 0, good: 0, bad: 0, lost: 0, bits: [], x: 0, down: 0, lean: 0, mouth: 0, arm: 0 };
      const mine = () => { // what the player does, from the place where their head was at the start
        const z = s.zero;
        if (!face.on || !z) return {};
        const x = (face.x - z.x) / z.w, y = (face.y - z.y) / z.w / kit.ratio(), tilt = face.tilt - z.tilt;
        return { g: x < -.36 || tilt < -14, d: x > .36 || tilt > 14, b: y > .32, o: face.open - z.open > .07 };
      };
      const pick = () => { let p; do p = 'gdgdbbo'[Math.floor(Math.random() * 7)]; while (p === s.pose); s.last = s.pose; s.pose = p; s.age = 0; s.hit = false; s.long = Math.max(.74, 1.6 - s.count * .028); s.count++; };
      const yes = () => { s.hit = true; s.good = 1; kit.noise('pop'); for (let i = 0; i < 12; i++) s.bits.push({ x: 0, y: 0, vx: rnd(-240, 240), vy: rnd(-420, -120), t: 0, c: ['#e3291d', '#ffc917', '#4fd6a2', '#ff7fa8'][i % 4], r: rnd(5, 11) }); };
      s.step = dt => {
        s.all += dt; s.good = Math.max(0, s.good - dt * 1.6); s.bad = Math.max(0, s.bad - dt * 1.4);
        for (const b of s.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt; }
        s.bits = s.bits.filter(b => b.t < 1.2);
        const to = { g: [-1, 0, -13, 0], d: [1, 0, 13, 0], b: [0, 1, 0, 0], o: [0, 0, 0, 1] }[s.pose] ?? [0, 0, 0, 0], quick = Math.min(1, dt * 13);
        s.x += (to[0] - s.x) * quick; s.down += (to[1] - s.down) * quick; s.lean += (to[2] - s.lean) * quick; s.mouth += (to[3] - s.mouth) * quick;
        s.lost = face.on ? 0 : s.lost + dt;
        if (!face.on) return; // nothing is lost while the head is not in the picture
        if (!s.zero) { // first the head, straight and still
          const good = Math.abs(face.x - .5) < .2 && face.w > .16 && face.w < .75 && face.open < .12;
          s.still = good ? s.still + dt : 0;
          if (s.still > .7) { s.zero = { x: face.x, y: face.y, w: face.w, tilt: face.tilt, open: face.open }; s.wait = .5; kit.noise('beep'); }
          return;
        }
        const did = mine();
        if (s.lesson < LESSONS.length) { // then each movement once, as long as it takes
          if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) { if (s.hit) { s.lesson++; s.hit = false; s.pose = ''; s.wait = .45; if (s.lesson === LESSONS.length) { kit.flash('Musique !'); kit.noise('start'); s.age = 9; s.hit = true; } } else s.pose = LESSONS[s.lesson]; } }
          else if (!s.hit && did[s.pose]) { yes(); s.wait = .7; }
          return;
        }
        s.t += dt; s.age += dt; s.beat -= dt;
        if (s.age >= s.long) {
          if (s.pose && !s.hit) { s.hearts--; s.bad = 1; kit.noise('no'); navigator.vibrate?.(120); if (!s.hearts) { s.over = true; return; } }
          pick();
        }
        if (s.beat <= 0) { s.beat += s.long / 2; kit.noise('beat', { i: s.arm++, long: s.long / 2 }); }
        if (!s.hit && s.age > .1 && did[s.pose]) { yes(); s.score++; if (s.score % 8 === 0) kit.flash([kit.cry, 'Quel talent', 'Tout le bar te regarde'][s.score / 8 % 3] || 'Quel talent'); }
      };
      s.draw = (g, X, Y) => {
        const floor = Y * STAGE, hop = Math.abs(Math.sin(s.all * 5)) * (s.t ? 1 : .3), H = floor * .84;
        // the square, with the Perron of Liège behind
        g.fillStyle = s.bad > .5 ? '#ff5d5d' : '#ffc917'; g.fillRect(0, 0, X, floor);
        g.save(); g.beginPath(); g.rect(0, 0, X, floor); g.clip();
        g.fillStyle = s.bad > .5 ? '#ff7a75' : '#ffd84f';
        for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI + s.all * .15; g.beginPath(); g.moveTo(X / 2, floor * .55); g.arc(X / 2, floor * .55, X * 1.3, a, a + Math.PI / 12); g.fill(); }
        kit.perron(g, X * .86, floor - 6, floor * .62); kit.perron(g, X * .14, floor - 6, floor * .62);
        kit.dancer(g, X / 2 + s.x * X * .17, floor + 6, H, { hop, down: s.down, lean: s.lean, mouth: s.mouth, side: s.x, swing: s.t ? Math.sin(s.all * 5) : 0 });
        g.restore();
        g.fillStyle = Art.INK; g.fillRect(0, floor - 4, X, 9);
        // the player, with a paper hat that becomes a crown
        if (face.on) { const at = kit.onScreen(face, X, Y), w = at.w * 1.15, a = face.tilt * Math.PI / 180, up = at.w * 1.14; kit.put(g, kit.ahead() ? kit.crown : kit.hat, at.x + Math.sin(a) * up, at.y - Math.cos(a) * up, w, a, false); }
        for (const b of s.bits) { g.fillStyle = b.c; g.fillRect(X / 2 + b.x, Y * .7 + b.y, b.r, b.r * 1.6); }
        const label = !face.on ? (s.lost > .4 || !s.zero ? 'Mets ta tête ici' : '') : !s.zero ? 'Reste droit' : s.lesson < LESSONS.length ? (s.hit ? 'Oui !' : WORDS[s.pose] ?? '') : s.good > .35 ? 'Oui !' : s.count < 9 ? WORDS[s.pose] ?? '' : '';
        if (!s.zero || !face.on) { g.save(); g.strokeStyle = '#fffaf0'; g.lineWidth = 7; g.setLineDash([18, 14]); g.lineDashOffset = -s.all * 40; g.beginPath(); g.ellipse(X / 2, floor + (Y - floor) * .52, X * .24, X * .31, 0, 0, 7); g.stroke(); g.restore(); }
        if (label) kit.text(g, label, X / 2, Y - 46, Math.min(42, X * .1), label === 'Oui !' ? '#ffc917' : '#fffaf0', 7);
        if (s.zero && face.on && !s.hit && 'gd'.includes(s.pose || '-')) kit.arrow(g, s.pose === 'd' ? X - 54 : 54, floor + (Y - floor) * .5, s.pose === 'd', 1.3);
        if (s.zero && face.on && !s.hit && s.pose === 'b') kit.arrow(g, X / 2, Y - 100, true, 1.3, Math.PI / 2);
        for (let i = 0; i < 3; i++) { g.globalAlpha = i < s.hearts ? 1 : .25; kit.heart(g, X - 26 - i * 34, floor - 30, 11); g.globalAlpha = 1; }
      };
      return s;
    },
    fuir(kit) {
      const { aim } = kit, s = { score: 0, over: false, t: 0, at: aim.yaw + Math.PI, near: 0, jump: 4, foot: 0, side: 1, cry: 0 };
      s.step = dt => {
        s.t += dt;
        const speed = Math.min(2.5, .75 + s.t * .055);
        let d = wrap(s.at - aim.yaw);
        if (Math.abs(d) < 2.6) s.side = Math.sign(d) || 1; // right behind, it keeps coming from the same side
        s.at -= s.side * Math.min(speed * dt, Math.abs(d));
        s.jump -= dt;
        d = wrap(s.at - aim.yaw);
        if (s.jump < 0 && Math.abs(d) > .5) { s.at = aim.yaw - d * 1.1; s.side = -Math.sign(d); s.jump = rnd(2.6, 5) - Math.min(1.4, s.t * .04); kit.noise('jump'); kit.flash('Par l’autre côté !'); }
        const seen = Math.abs(d) < .3;
        s.near = clamp(s.near + (seen ? dt / Math.max(.5, 1.1 - s.t * .012) : -dt * .7), 0, 1);
        if (seen && !s.cry) kit.noise('cry');
        s.cry = seen ? 1 : Math.max(0, s.cry - dt * 2);
        s.foot -= dt;
        if (s.foot < 0) { const far = Math.abs(d) / Math.PI; s.foot = .16 + far * .4; kit.noise('step', { pan: clamp(Math.sin(d) * 1.4, -1, 1), loud: 1.1 - far }); }
        s.score = s.t;
        s.over = s.near >= 1;
      };
      s.draw = (g, X, Y) => {
        const d = wrap(s.at - aim.yaw), f = Math.max(X, Y) * .8, size = Math.min(X * .95, Y * .5) * (.62 + s.near * .85);
        if (Math.abs(d) < 1.15) { kit.put(g, kit.pic, X / 2 + f * Math.tan(d), Y * .56 + size * .08, size, Math.sin(s.t * 9) * .07); if (s.cry) kit.bubble(g, kit.cry, X / 2 + f * Math.tan(d) * .6, Y * .56 - size * .56); }
        else { const right = d > 0, close = 1 - Math.abs(d) / Math.PI; kit.arrow(g, right ? X - 34 : 34, Y * .5, right, .7 + close * .9); }
        if (s.near > 0) { g.fillStyle = `rgba(227,41,29,${s.near * .45})`; g.fillRect(0, 0, X, Y); }
      };
      return s;
    },
    frotter(kit) {
      const { aim } = kit, from = { yaw: aim.yaw, pit: aim.pit }, LAST = 25;
      const s = { score: 0, over: false, t: 0, pit: aim.pit, foam: [], list: [], on: null, left: LAST };
      const spawn = () => { for (let i = 0; i < 40; i++) { const m = { az: from.yaw + rnd(-.5, .5), up: from.pit + rnd(-.3, .34), left: 1, turn: rnd(-.6, .6), size: rnd(.8, 1.15) }; if (i === 39 || s.list.every(o => Math.hypot(wrap(o.az - m.az), o.up - m.up) > .2)) return s.list.push(m); } };
      for (let i = 0; i < 4; i++) spawn();
      s.step = dt => {
        s.t += dt; s.left = Math.max(0, LAST - s.t);
        const rub = Math.abs(aim.pit - s.pit);
        s.pit = aim.pit;
        s.on = s.list.map(m => ({ m, d: Math.hypot(wrap(m.az - aim.yaw), (m.up - aim.pit) * .6) })).filter(x => x.d < .17).sort((a, b) => a.d - b.d)[0]?.m ?? null;
        if (s.on && rub > .002) {
          s.on.left -= Math.min(.12, rub) / 1.15;
          if (Math.random() < .5) { s.foam.push({ x: rnd(-60, 60), y: rnd(-40, 40), r: rnd(6, 18), t: 0 }); kit.noise('rub'); }
          if (s.on.left <= 0) { s.list.splice(s.list.indexOf(s.on), 1); s.on = null; s.score++; kit.noise('pop'); spawn(); if (s.score % 5 === 0) kit.flash(kit.cry); }
        }
        for (const b of s.foam) b.t += dt;
        s.foam = s.foam.filter(b => b.t < .8);
        s.over = s.t >= LAST;
      };
      s.draw = (g, X, Y) => {
        const f = Math.max(X, Y) * .8;
        for (const m of s.list) {
          const d = wrap(m.az - aim.yaw), up = m.up - aim.pit;
          if (Math.abs(d) > 1.2 || Math.abs(up) > 1.2) continue;
          g.globalAlpha = .25 + m.left * .75;
          kit.put(g, kit.pic, X / 2 + f * Math.tan(d), Y / 2 - f * Math.tan(up), X * .42 * m.size * (.6 + m.left * .4), m.turn);
          g.globalAlpha = 1;
        }
        for (const b of s.foam) { g.globalAlpha = 1 - b.t / .8; g.fillStyle = '#fff'; g.beginPath(); g.arc(X / 2 + b.x, Y / 2 + b.y - b.t * 60, b.r, 0, 7); g.fill(); g.globalAlpha = 1; }
        kit.put(g, kit.sponge, X / 2, Y / 2 + (s.on ? Math.sin(s.t * 30) * 5 : 0), X * .3, -.2);
        bar(g, X, Y, s.left / LAST);
      };
      return s;
    },
    caresser(kit) {
      const LAST = 30, { aim } = kit, from = { yaw: aim.yaw, pit: aim.pit };
      const s = { score: 0, over: false, t: 0, last: { ...from }, speed: 0, way: 0, angry: 0, eye: 0, next: 5, hearts: [] };
      s.step = dt => {
        s.t += dt;
        const moved = Math.hypot(wrap(aim.yaw - s.last.yaw), aim.pit - s.last.pit);
        s.last = { yaw: aim.yaw, pit: aim.pit };
        s.speed += (moved / Math.max(dt, .001) - s.speed) * Math.min(1, dt * 9);
        const fast = Math.max(.5, 1 - s.t * .012), on = Math.abs(wrap(from.yaw - aim.yaw)) < .5 && Math.abs(from.pit - aim.pit) < .42;
        if (s.eye) { // one eye open: half a second to stop, then nothing may move
          s.eye += dt;
          if (s.eye > .75 && s.speed > .16) s.angry += dt * (1.1 + s.speed * 1.5);
          if (s.eye > 2.2) { s.eye = 0; s.next = Math.max(2.2, rnd(3.4, 6) - s.t * .04); }
        } else {
          s.next -= dt;
          if (s.next < 0) { s.eye = .001; kit.noise('eye'); kit.flash('Ne bouge plus'); }
          if (s.speed > fast) s.angry += dt * (s.speed - fast) * 1.5;
          else if (s.speed < .08) s.angry += dt * .16;
          else if (on) { s.way += moved; s.angry -= dt * .13; }
        }
        s.angry = clamp(s.angry, 0, 1);
        const n = Math.floor(s.way / .8);
        if (n > s.score) { s.score = n; kit.noise('purr'); s.hearts.push({ x: rnd(-90, 90), t: 0 }); }
        for (const h of s.hearts) h.t += dt;
        s.hearts = s.hearts.filter(h => h.t < 1.3);
        s.over = s.angry >= 1 || s.t >= LAST;
      };
      s.draw = (g, X, Y) => {
        const f = Math.max(X, Y) * .8, d = clamp(wrap(from.yaw - aim.yaw), -1.1, 1.1), up = clamp(from.pit - aim.pit, -1, 1), x = X / 2 + f * Math.tan(d), y = Y * .54 - f * Math.tan(up), size = X * 1.02 * (1 + Math.sin(s.t * 2.2) * .02);
        kit.put(g, s.eye || s.over ? kit.awake : kit.pic, x, y, size, s.angry * Math.sin(s.t * 40) * .05);
        if (!s.eye) { g.font = '400 34px "Bagel Fat One",sans-serif'; g.fillStyle = '#fffaf0'; for (let i = 0; i < 3; i++) { const p = (s.t * .5 + i / 3) % 1; g.globalAlpha = 1 - p; g.fillText('z', x + size * .2 + p * 50, y - size * .32 - p * 70); } g.globalAlpha = 1; }
        for (const h of s.hearts) { g.globalAlpha = 1 - h.t / 1.3; kit.heart(g, X / 2 + h.x, Y * .42 - h.t * 90, 26); g.globalAlpha = 1; }
        kit.put(g, kit.hand, X / 2, Y / 2 + 30, X * .38, clamp(s.speed, 0, 1) * .3);
        const w = X * .6; kit.gauge(g, (X - w) / 2, Y - 46, w, s.angry); kit.text(g, 'énervement', X / 2, Y - 68, 19, '#fffaf0', 4); bar(g, X, Y, Math.max(0, 1 - s.t / LAST));
      };
      return s;
    },
    porter(kit) {
      const { aim } = kit, zero = aim.roll, N = 8;
      const s = { score: 0, over: false, t: 0, push: 0, go: 0, next: 2.5, load: 0, lean: 0, slide: 0, falls: [], left: N, sway: rnd(0, 6) };
      s.step = dt => {
        s.t += dt;
        s.next -= dt;
        if (s.next < 0) { s.go = (Math.random() < .5 ? -1 : 1) * Math.min(30, rnd(11, 16) + s.t * .45); s.next = Math.max(1.6, rnd(3, 4.4) - s.t * .04); kit.noise('jump'); kit.flash(kit.cry); }
        s.push += (s.go - s.push) * Math.min(1, dt * 5);
        s.lean = (aim.roll - zero) + s.push + Math.sin(s.t * .9 + s.sway) * Math.min(12, 2 + s.t * .3);
        s.slide += (clamp(s.lean / 30, -1, 1) - s.slide) * Math.min(1, dt * 4);
        s.load = Math.max(0, s.load + (Math.abs(s.lean) > 8 ? dt * (Math.abs(s.lean) - 8) / 13 : -dt * .8));
        if (s.load > 1) { s.load = .35; s.left--; s.falls.push({ side: Math.sign(s.lean), t: 0 }); kit.noise('crash'); navigator.vibrate?.(60); }
        for (const f of s.falls) f.t += dt;
        s.falls = s.falls.filter(f => f.t < 1.2);
        s.score = s.t;
        s.over = s.left <= 0;
      };
      s.draw = (g, X, Y) => {
        const w = X * .92, y = Y * .66, a = clamp(s.lean, -40, 40) * Math.PI / 180, each = w / 4.6;
        g.save(); g.translate(X / 2, y); g.rotate(a);
        for (let i = 0; i < s.left; i++) { const row = i < 4 ? 0 : 1, k = i % 4; kit.put(g, kit.pic, (k - 1.5 + (row ? .25 : 0)) * each * .98 + s.slide * 26, -each * .62 - (row ? -each * .22 : each * .18), each * 1.35, s.slide * .25, false); }
        g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(-w / 2 - 7, -each * .06, w + 14, 40, 20); g.fill();
        g.fillStyle = '#c9ccd6'; g.strokeStyle = '#1c120c'; g.lineWidth = 5; g.beginPath(); g.roundRect(-w / 2, 0, w, 24, 12); g.fill(); g.stroke();
        g.restore();
        for (const f of s.falls) kit.put(g, kit.pic, X / 2 + f.side * (w * .4 + f.t * 120), y + f.t * f.t * 700, each * 1.3, f.side * f.t * 7, false);
        kit.level(g, X / 2, Y * .8, s.lean);
      };
      return s;
    },
  };
  const title = g => `${g.verb} ${g.what}`;
  const shown = (move, score) => MOVES[move].unit ? `${score.toFixed(1).replace('.', ',')}\u00a0s` : String(Math.floor(score + 1e-9));
  return { MOVES, HOUSE, DEFAULT, ENGINES, title, shown };
})();
