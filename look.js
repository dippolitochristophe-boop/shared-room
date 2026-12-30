// What the game looks like: the map of the room, and the signs that light up on the real objects. Knows nothing of the phones or of who sees what.
const Look = (() => {
  const C = 16.4, OX = 180, OY = 96, FLAT = .56, WALL = 74;
  const COLORS = ['#ff4f86', '#37d5ff', '#ffc23d', '#7dff9b'], FOLK = ['#ff9d6e', '#8fd3b6', '#ffb347', '#e77a9b', '#9fc6ff', '#d8b4ff', '#f3e27a'];
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  const P = (x, y, z = 0) => [+(OX + (x - y) * C).toFixed(1), +(OY + (x + y) * C * FLAT - z).toFixed(1)];
  const floor = (sx, sy) => { const a = (sx - OX) / C, b = (sy - OY) / (C * FLAT); return [(a + b) / 2, (b - a) / 2]; }; // from a point of the drawing back to the room
  const poly = (pts, fill) => `<path d="M${pts.map(p => p.join(' ')).join('L')}Z" fill="${fill}"/>`;
  // A block standing on the floor, in the middle of x, y. c: top, left side, right side
  const box = (x, y, w, d, h, c, z = 0) => { x -= w / 2; y -= d / 2;
    return poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], c[1]) + poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], c[2]) + poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], c[0]); };
  const dot = (x, y, z, rx, ry, c) => { const [a, b] = P(x, y, z); return `<ellipse cx="${a}" cy="${b}" rx="${rx}" ry="${ry}" fill="${c}"/>`; };
  const wood = ['#b5633a', '#7c3a23', '#5c2719'], red = ['#e0574e', '#b23c3d', '#8f292d'], wine = ['#6d2136', '#4b1424', '#390d1a'], cream = ['#fbeedb', '#e0c9b4', '#b99d8c'], teal = ['#4b9a9c', '#2f6f73', '#235457'];

  // The name of the place chooses its shape. An unknown name gets a plain stand: the map must work for any room. [what the name contains, height of the pin, drawing]
  const SHAPES = [
    [/tableau|miroir|cadre|affiche|poster|fen[êe]tre/, 56, (x, y) => box(x, y, 2, .3, 34, wood, 14) + poly([P(x - .8, y + .16, 19), P(x + .8, y + .16, 19), P(x + .8, y + .16, 43), P(x - .8, y + .16, 43)], '#8fd3b6')],
    [/canap|sofa|fauteuil|banquette|\blit\b|pouf/, 30, (x, y) => box(x, y - .55, 2.8, .5, 24, red) + box(x, y + .2, 2.8, 1.1, 11, red) + box(x - 1.3, y + .15, .4, 1.2, 17, red) + box(x + 1.3, y + .15, .4, 1.2, 17, red)],
    [/t[ée]l[ée]|[ée]cran|\btv\b|ordi/, 46, (x, y) => box(x, y, 2.4, .8, 9, wood) + box(x, y, 2.3, .2, 26, wine, 12) + poly([P(x - 1.05, y + .12, 15), P(x + 1.05, y + .12, 15), P(x + 1.05, y + .12, 35), P(x - 1.05, y + .12, 35)], '#37d5ff')],
    [/frigo|armoire|placard|distrib|penderie/, 56, (x, y) => box(x, y, 1.4, 1.3, 50, cream) + poly([P(x - .7, y + .66, 31), P(x + .7, y + .66, 31), P(x + .7, y + .66, 32.5), P(x - .7, y + .66, 32.5)], '#8f6f62')],
    [/lampe|lumi|lustre/, 58, (x, y) => dot(x, y, 0, 38, 21, '#ffc23d2e') + box(x, y, .8, .8, 3, wine) + box(x, y, .14, .14, 40, wood) + box(x, y, 1, 1, 13, ['#fff0c2', '#ffd27a', '#e8a94a'], 36)],
    [/biblio|[ée]tag|livre|vinyle/, 54, (x, y) => box(x, y, 2.2, .8, 48, wood) + [8, 21, 34].map(z => [0, 1, 2, 3, 4, 5].map(i => box(x - .8 + i * .3, y + .42, .22, .04, 9 + i * 5 % 3, [COLORS[(i + z) % 4], ['#ff7a59', '#fbeedb', '#8fd3b6', '#ffb347', '#d4577a'][(i * 2 + z) % 5], '#5c2719'], z - 3)).join('')).join('')],
    [/plante|fleur|arbre|palmier/, 50, (x, y) => box(x, y, .8, .8, 13, ['#5c2719', '#d4743f', '#a8522a']) + [[-.5, 0, 24], [.5, .1, 25], [0, -.4, 32], [0, .4, 20], [.1, 0, 38]].map(([a, b, z], i) => dot(x + a, y + b, z, 9, 8, i % 2 ? '#2f8a5f' : '#46a876')).join('')],
    [/billard|baby|flipper|ping/, 24, (x, y) => box(x, y, 3, 1.8, 15, ['#1f8a63', '#5c2719', '#451b12']) + dot(x - .6, y, 17, 2.5, 2.5, '#fbeedb') + dot(x + .7, y + .3, 17, 2.5, 2.5, '#ff5a4e') + dot(x + .4, y - .4, 17, 2.5, 2.5, '#ffb347')],
    [/porte|toilet|\bwc\b|entr[ée]e|sortie|couloir/, 60, (x, y) => box(x, y, 1.5, .3, 52, teal) + poly([P(x - .5, y + .17, 25), P(x + .5, y + .17, 25), P(x + .5, y + .17, 45), P(x - .5, y + .17, 45)], '#8fd3d3') + dot(x + .5, y + .17, 20, 1.8, 1.8, '#ffc23d')],
    [/\bdj\b|platine|sc[èe]ne|musique|enceinte|piano|micro/, 32, (x, y) => box(x, y, 2.4, 1.1, 21, wine) + [-.6, .6].map(d => dot(x + d, y, 22, 8, 4.5, '#16050b') + dot(x + d, y, 22, 2.5, 1.5, '#ff4f86')).join('')],
    [/comptoir|\bbar\b|cuisine|[ée]vier|caisse/, 36, (x, y) => box(x, y, 3.2, 1, 21, wood) + [-1, -.4, .3, .9].map((d, i) => box(x + d, y - .1, .2, .2, 9 + i % 2 * 3, [['#ffb347', '#8fd3b6', '#ff7a59', '#fbeedb'][i], '#7d2b3f', '#5c2719'], 21)).join('')],
    [/table|bureau|chaise|commode|meuble/, 24, (x, y) => box(x, y, 1.9, 1.4, 14, wood) + box(x - .3, y, .22, .22, 9, ['#ffb347', '#ffb347', '#c9731f'], 14)],
    [/./, 30, (x, y) => dot(x, y, 0, 26, 15, '#ff4f862e') + box(x, y, 1.3, 1.3, 17, ['#ff4f86', '#a12a50', '#74193a'])],
  ];
  const shape = name => SHAPES.find(([r]) => r.test(name.toLowerCase())) ?? SHAPES.at(-1);
  const AROUND = [[.4, 1.9], [1.9, .5], [-1, 1.9], [2, -.9], [1.6, 1.7], [-1.9, .9], [2.6, 1.6], [.6, 2.9]], keep = v => Math.max(.5, Math.min(9.5, v));

  // spots: [{id, name, pos: [x, y]}]. people: [{id, name, at, me}]. pins: Map(spot id -> {text, hot}). Gives the inside of an svg of 360 x 296
  function room({ spots, people = [], pins = new Map() }) {
    let s = '<path d="M0 0H360V296H0Z" fill="#2a0913"/>' + poly([P(0, 10), P(10, 10), P(10, 10, -9), P(0, 10, -9)], '#1d060d') + poly([P(10, 0), P(10, 10), P(10, 10, -9), P(10, 0, -9)], '#16050b') + poly([P(0, 0), P(10, 0), P(10, 10), P(0, 10)], '#5a1a2b');
    for (let i = 0; i < 10; i++) for (let j = i % 2; j < 10; j += 2) s += poly([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], '#642034');
    s += poly([P(0, 0), P(0, 10), P(0, 10, WALL), P(0, 0, WALL)], '#7a2439') + poly([P(0, 0), P(10, 0), P(10, 0, WALL), P(0, 0, WALL)], '#8e2c43');
    const a = P(1.2, 0, 62), b = P(4.2, 0, 62);
    s += `<path d="M${a}L${b}" stroke="#ff4f86" stroke-width="12" stroke-linecap="round" opacity=".28"/><path d="M${a}L${b}" stroke="#ffc2d6" stroke-width="3.5" stroke-linecap="round"/>` + dot(2.6, 1.6, 0, 62, 34, '#ff4f8626') + dot(6, 6, 0, 80, 45, '#ffb3471c');
    const all = [], count = new Map();
    for (const p of spots) {
      const [, , draw] = shape(p.name), [x, y] = p.pos;
      all.push({ z: x + y, s: `<g class="spot" data-s="${esc(p.id)}">${draw(x, y)}${(([u, v]) => `<circle cx="${u}" cy="${v - 14}" r="24" fill="#0000"/>`)(P(x, y))}</g>` });
    }
    people.forEach((p, i) => {
      const spot = spots.find(q => q.id === p.at), key = spot?.id ?? '', n = count.get(key) ?? 0, [dx, dy] = AROUND[n % AROUND.length], [x, y] = spot ? spot.pos : [2.8, 6];
      count.set(key, n + 1);
      const u = keep(x + dx), v = keep(y + dy), [e, f] = P(u, v), c = p.me ? '#fff3e2' : FOLK[i % FOLK.length];
      all.push({ z: u + v, s: `<g class="folk" data-p="${esc(p.id)}" transform="translate(${e} ${f})">${p.me ? '<ellipse class="ring" rx="22" ry="12" fill="none" stroke="#fff3e2" stroke-width="2.5"/>' : ''}<ellipse rx="8" ry="4.5" fill="#16050b" opacity=".5"/><g class="sway" style="animation-delay:-${i * .4}s"><path d="M-6.5 0Q-7-16 0-17 7-16 6.5 0 0 4-6.500 0" fill="${c}"/><path d="M0-17Q7-16 6.5 0 3.5 2.5 1 2.3 5-8 0-17" fill="#16050b" opacity=".25"/><circle cy="-21" r="5.6" fill="${c}"/></g><text y="16" text-anchor="middle" font-size="12.500" font-weight="700" fill="#fff3e2" stroke="#2a0913" stroke-width="3" paint-order="stroke">${esc(p.me ? 'Toi' : p.name)}</text><circle cy="-10" r="19" fill="#0000"/></g>` });
    });
    s += all.sort((p, q) => p.z - q.z).map(o => o.s).join('');
    for (const p of spots) {
      const pin = pins.get(p.id), [u, v] = P(...p.pos, shape(p.name)[1]);
      if (!pin) continue;
      const w = 20 + pin.text.length * 7.6, at = Math.max(w / 2 + 4, Math.min(356 - w / 2, u)), c = pin.hot ? '#ff4f86' : '#fff3e2';
      s += `<g class="pin" data-s="${esc(p.id)}"><g class="bob"><path d="M${u - 7} ${v - 13}h14L${u} ${v}Z" fill="${c}"/><rect x="${at - w / 2}" y="${v - 39}" width="${w}" height="28" rx="9" fill="${c}"/><text x="${at}" y="${v - 20}" text-anchor="middle" font-size="14" font-weight="700" fill="#2a0913">${esc(pin.text)}</text></g></g>`;
    }
    return s;
  }

  // Where to draw a place seen in the direction turn (radians, clockwise, 0 for the first one) from the middle: along the walls, where things usually stand
  const place = turn => { const dx = Math.sin(turn), dy = -Math.cos(turn), k = 3.5 / Math.max(Math.abs(dx), Math.abs(dy)); return [5 + dx * k, 5 + dy * k]; };

  const tag = (name, cls, ...inside) => { const n = document.createElement(name); if (cls) n.className = cls; n.append(...inside); return n; };
  // One thing left on an object: neon, tag, poster or dare, and what the others stuck under it
  function sign(t, notes = []) {
    const size = t.text.length, node = tag('div', `sign ${t.kind}`), body = tag('div', 'body'), words = tag('div', 'words');
    node.style.setProperty('--c', COLORS[t.color] ?? COLORS[0]);
    words.style.fontSize = { neon: [70, 56, 46, 38], tag: [62, 50, 42, 34], affiche: [46, 36, 30, 24], defi: [36, 31, 27, 23] }[t.kind][size <= 12 ? 0 : size <= 26 ? 1 : size <= 44 ? 2 : 3] + 'px';
    t.text.split(' ').forEach((w, i) => { const n = tag('span', '', w); n.style.animationDelay = `${(.25 + i * .16).toFixed(2)}s`; words.append(n, ' '); });
    if (t.kind === 'defi') body.append(tag('div', 'head', 'Défi'));
    body.append(words);
    if (t.kind === 'tag') for (let i = 0; i < 5; i++) { const n = tag('i', 'drip'); n.style.cssText = `left:${14 + i * 17}%;height:${18 + i * 37 % 34}px;animation-delay:${.7 + i * .15}s`; body.append(n); }
    if (t.kind === 'neon' || t.kind === 'defi') for (let i = 0; i < 16; i++) { const n = tag('i', 'spark'), a = i * 2.4, r = 50 + i * 37 % 90; n.style.cssText = `left:${10 + i * 53 % 80}%;top:${20 + i * 31 % 60}%;--to:${(Math.cos(a) * r).toFixed()}px,${(Math.abs(Math.sin(a)) * r + 60).toFixed()}px;animation-delay:${(.3 + i % 6 * .13).toFixed(2)}s`; body.append(n); }
    node.append(body, tag('div', 'from', t.from), tag('div', 'notes'));
    stickers(node, notes);
    return node;
  }
  function stickers(node, notes) {
    const box = node.querySelector('.notes'), old = new Set([...box.children].map(n => n.dataset.id));
    box.replaceChildren(...notes.slice(-4).map((n, i) => { const s = tag('span', old.has(n.id) ? 'still' : '', n.text); s.dataset.id = n.id; s.style.setProperty('--tilt', [-6, 4, 5, -4][i] + 'deg'); s.style.background = ['#ffd27a', '#8fd3b6', '#ffb0c8', '#fff3e2'][i]; s.title = n.from; return s; }));
  }
  return { room, sign, stickers, place, floor, COLORS };
})();
