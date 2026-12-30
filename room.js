{
const KEY = 'shared-room-1', TF = 'https://cdnjs.cloudflare.com/ajax/libs/tensorflow/4.22.0/tf.min.js', TF_SUM = 'sha384-vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre';
const MAX = 8, FILM = 12000, TEXT = 70, SAID = 140, HELLO = 60, NOTE = 28, NAME = 16, THINGS = 500, CROWD = 300;
const IDEAS = ['Le canapé', 'La table', 'La télé', 'Le frigo', 'La lampe', 'La porte', 'Un tableau', 'La bibliothèque', 'Le comptoir'];
const KINDS = { neon: 'Néon', tag: 'Tag', affiche: 'Affiche', defi: 'Défi' };

const $ = id => document.getElementById(id), sheet = $('sheet'), video = $('video'), finder = $('finder'), tag = $('tag').firstElementChild;
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const invited = /^#r=([a-z0-9]{16})$/.exec(location.hash)?.[1] ?? null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
// me: this phone, known to all. key: proves it, known only to the phone that holds the room. room: only on the phone that holds the room, with its pictures. They never leave it
// seen: what was opened. read: the last message read from each player. hide: not shown on the map
// waiting, acts: left or asked while the room was closed, sent when it opens again
let P = { me: code(10), key: code(16), name: '', room: null, waiting: [], acts: [], seen: [], read: {}, hide: false, ...read() }, stream = null, run = 0, bytes = 0, ready = null, failed = false, unsaved = false;
const mine = !!P.room && (!invited || invited === P.room.id), guest = invited && !mine ? invited : null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); unsaved = false; } catch { unsaved = true; } };
const wait = ms => new Promise(r => setTimeout(r, ms));

// What this phone knows of the shared world
const W = { spots: [], rest: [], things: [], people: [], links: [], talk: [], pos: {}, target: '', host: '', holder: '', link: null, state: '', rev: '', total: 0 };
if (mine) Object.assign(W, { spots: P.room.spots, pos: P.room.pos ?? {} });

function el(what, ...rest) {
  const [name, ...classes] = what.split('.'), node = document.createElement(name);
  if (classes.length) node.className = classes.join(' ');
  if (name === 'button') node.type = 'button';
  for (const r of rest) if (r?.constructor === Object) Object.assign(node, r); else if (r != null && r !== false) node.append(typeof r === 'string' ? r.replace(/ (?=[!?:»])/g, '\u00a0').replace(/« /g, '«\u00a0') : r);
  return node;
}
const show = (...nodes) => { sheet.replaceChildren(...nodes.filter(Boolean), ...(unsaved ? [el('p.soft', 'Ton téléphone refuse de garder la pièce. Ne ferme pas cette page.')] : [])); sheet.scrollTop = 0; };
const button = (text, onclick, kind = 'go') => el(kind ? 'button.' + kind : 'button', { onclick }, text);
const progress = (done, total) => el('div.steps', ...Array.from({ length: total }, (_, i) => el(i < done ? 'i.on' : 'i')));
let toast = 0;
const say = (text, ms = 0) => { tag.textContent = text; clearTimeout(toast); if (ms) toast = setTimeout(() => { tag.textContent = ''; }, ms); };

let step = 'home', given = {};
function go(next, more = {}) { run++; step = next; given = more; save(); draw(); }
function draw() { screens[step](given); }

function stage(kind) { // 'cam' with the square to aim, 'world' with the signs, 'wall' to prepare one, or nothing for the map
  const seen = ['cam', 'world'].includes(kind), map = $('map');
  document.body.classList.toggle('cam', seen);
  sheet.classList.remove('hot');
  $('stage').classList.remove('lit', 'half');
  $('stage').classList.toggle('wall', kind === 'wall');
  map.toggleAttribute('hidden', !!kind);
  map.classList.remove('move');
  map.onclick = map.onpointerdown = map.onpointermove = map.onpointerup = map.onpointercancel = null;
  if (!kind) drawMap();
  video.hidden = !seen;
  finder.hidden = kind !== 'cam';
  $('sweep').hidden = true;
  $('wake').hidden = !seen || !!stream;
  $('air').replaceChildren();
  $('who').replaceChildren();
  clearTimeout(resting);
  say('');
  if (kind) requestAnimationFrame(place);
}
function place() { const s = Math.min($('stage').clientWidth, $('stage').clientHeight) * .82; finder.style.width = finder.style.height = s + 'px'; }
const resized = new ResizeObserver(place);
resized.observe($('stage'));

// ---- The recogniser, loaded in the background ----
function wake() {
  return ready ??= (async () => {
    failed = false;
    await new Promise((ok, no) => document.head.append(el('script', { src: TF, integrity: TF_SUM, crossOrigin: 'anonymous', onload: ok, onerror: () => no(new Error('tf')) })));
    bytes += 1470000;
    await Brain.load(n => { bytes += n; });
  })().catch(e => { ready = null; failed = true; throw e; });
}
async function awake() {
  const now = run, bar = el('i');
  let done = false;
  wake().then(() => { done = true; }, () => {});
  await wait(60);
  if (!done) {
    show(el('h1', 'Je me réveille…'), el('p', 'Quelques secondes, la première fois seulement.'), el('div.bar', bar));
    while (now === run && !done && !failed) { bar.style.width = Math.min(97, bytes / 3760000 * 100) + '%'; await wait(150); }
  }
  if (now !== run) return false;
  if (!done) show(el('h1', 'Je n’arrive pas à me réveiller'), el('p', 'Vérifie ta connexion internet, puis réessaie.'), button('Réessayer', () => go(step, given)));
  return done;
}

// ---- Camera ----
let lock = null;
async function openCamera() {
  sound ??= window.AudioContext ? new AudioContext() : null;
  sound?.resume().catch(() => {});
  const ask = window.DeviceOrientationEvent?.requestPermission?.().catch(() => {}); // iPhone: only right after a touch
  await ask;
  const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
  closeCamera();
  stream = got;
  video.srcObject = got;
  await video.play().catch(() => {});
  stayOn();
}
// The phone that holds the room must not fall asleep. The browser forgets this each time the page is left
async function stayOn() { if (!document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen').catch(() => null); }
function closeCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (stream) { closeCamera(); if (!video.hidden) run++; } } else { stayOn(); W.link?.wake?.(); if (!video.hidden) draw(); }
});
$('wake').onclick = async () => { try { await openCamera(); draw(); } catch { go('camera', { next: step, more: given, refused: true }); } };

function framed(zoom = 1) {
  const w = video.videoWidth, h = video.videoHeight, box = $('stage');
  const side = Math.min(w, h, (finder.clientWidth || Math.min(box.clientWidth, box.clientHeight) * .92) / Math.max(box.clientWidth / w, box.clientHeight / h)) * zoom;
  return [(w - side) / 2, (h - side) / 2, side];
}
const seeing = () => stream && video.videoWidth > 0;
function thumb(part) {
  const c = el('canvas', { width: 200, height: 200 });
  c.getContext('2d').drawImage(video, ...part, part[2], 0, 0, 200, 200);
  return c.toDataURL('image/jpeg', .7);
}
async function collect(ms, onTime) {
  const now = run, start = performance.now(), views = [], looks = [], marks = [];
  let image = null;
  for (let i = 0; ; i++) {
    const t = performance.now() - start;
    if (now !== run) return null;
    if ((t > ms && views.length >= 10) || t > ms * 3) break;
    onTime(Math.min(1, t / ms));
    if (seeing()) {
      const part = framed(i % 3 === 2 ? .75 : 1);
      views.push(Brain.pack(await Brain.embed(video, ...part)));
      marks.push(Detail.pack(Detail.read(video, ...part)));
      looks.push(Brain.look());
      if (!image && t > 700) image = thumb(framed());
    }
    await wait(Math.max(30, ms / 26 - (performance.now() - start - t)));
  }
  return views.length ? { views, marks, looks, image: image || thumb(framed()) } : null;
}

// ---- Recognition and what floats ----
const train = () => Seek.train(W.spots.map(s => ({ id: s.id, views: s.views.map(Brain.unpack), marks: s.marks.map(Detail.unpack), centres: s.centres })), W.rest.map(Brain.unpack));
const frozen = el('canvas', { width: 256, height: 256 });
let speed = 0; // milliseconds per look, shown in the test details
async function watch(onLook) {
  const now = run, track = Seek.tracker();
  while (now === run) {
    if (seeing()) {
      const part = framed(), then = { ...aim }, start = performance.now();
      frozen.getContext('2d').drawImage(video, ...part, part[2], 0, 0, 256, 256);
      const vector = await Brain.embed(frozen, 0, 0, 256);
      if (now !== run) return;
      const seen = track(vector, Detail.read(frozen, 0, 0, 256));
      speed = speed * .8 + (performance.now() - start) * .2;
      onLook({ ...seen, at: seen.at && onScreen(seen.at, part, video.videoWidth, video.videoHeight), aim: then });
    }
    await wait(60);
  }
}
const aim = { yaw: 0, pit: 0, roll: 0, on: false };
const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
addEventListener('deviceorientation', e => {
  if (e.alpha == null || e.beta == null) return;
  const k = Math.PI / 180, a = e.alpha * k, b = e.beta * k, c = e.gamma * k;
  const x = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c)), y = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c)), z = -Math.cos(b) * Math.cos(c);
  Object.assign(aim, { yaw: Math.atan2(x, y), pit: Math.asin(Math.max(-1, Math.min(1, z))), on: true });
  const side = -Math.cos(b) * Math.sin(c), up = Math.sin(b); // how far the phone leans, so that a sign stays level
  if (Math.hypot(side, up) > .35) aim.roll = Math.max(-35, Math.min(35, Math.atan2(side, up) / k));
});
function onScreen(at, [px, py, side], w, h) {
  const X = $('stage').clientWidth, Y = $('stage').clientHeight, k = Math.max(X / w, Y / h);
  return { x: X / 2 + (px + at.x * side - w / 2) * k, y: Y / 2 + (py + at.y * side - h / 2) * k };
}
const sizes = () => { const X = $('stage').clientWidth, Y = $('stage').clientHeight; return { X, Y, f: Math.max(X, Y) * .8 }; };
const toSky = (p, from) => { const { X, Y, f } = sizes(); return { az: from.yaw + Math.atan((p.x - X / 2) / f), up: from.pit + Math.atan((Y / 2 - p.y) / f) }; };
function toScreen(o) { const { X, Y, f } = sizes(), d = wrap(o.az - aim.yaw); return Math.abs(d) > 1.2 ? null : { x: X / 2 + f * Math.tan(d), y: Y / 2 - f * Math.tan(o.up - aim.pit) }; }

// The sign of the place in view: it stays on the object, level with the room, and turns a little when the phone moves around it
const mains = spot => W.things.filter(t => t.spot === spot && !t.re).reverse(); // what was left on a place, the newest first
const best = list => { const rank = t => (fresh(t) ? 0 : 2) + (t.to.includes(P.me) ? 0 : 1); return [...list].sort((a, b) => rank(a) - rank(b))[0]; }; // what lights up first: new and for me
const notesOf = t => W.things.filter(x => x.re === t.id);
const HOLD = 4500; // milliseconds a sign stays after the object was last recognised
function stick(onChange) {
  const now = run, air = $('air'), s = { id: null, last: 0, sky: null, at: null, shown: null, thing: null, node: null };
  const mount = t => {
    s.thing = t ?? null;
    s.node = t ? Look.sign(t, notesOf(t)) : null;
    air.replaceChildren(...(s.node ? [s.node] : []));
    light(t);
    if (!t) return;
    s.shown = null;
    navigator.vibrate?.(['neon', 'defi'].includes(t.kind) ? [25, 60, 25, 90, 60] : 60);
    if (['neon', 'defi'].includes(t.kind)) buzz();
    if (fresh(t)) { P.seen = [...P.seen, t.id].slice(-900); save(); }
  };
  const fill = () => {
    const list = s.id ? mains(s.id) : [], same = s.thing && list.find(t => t.id === s.thing.id);
    if (same) Look.stickers(s.node, notesOf(same)); else mount(best(list));
  };
  (function frame(at) {
    if (now !== run) return;
    if (s.id && at - s.last > HOLD) { s.id = null; mount(null); onChange(); }
    const p = s.node && (aim.on ? toScreen(s.sky) : s.at);
    if (s.node) s.node.style.visibility = p ? 'visible' : 'hidden';
    if (p) {
      const q = s.shown ??= { ...p, roll: aim.roll }, { X, Y } = sizes();
      const half = Math.min(X / 2 - 8, s.node.firstChild.offsetWidth / 2 + 8), inside = Math.max(half, Math.min(X - half, p.x)); // near the edge it leans back in, so that it can be read
      q.x += (p.x + (inside - p.x) * .8 - q.x) * .4; q.y += (p.y - q.y) * .4; q.roll += (aim.roll - q.roll) * .2;
      const side = Math.max(-1, Math.min(1, (q.x - X / 2) / X)), up = Math.max(-1, Math.min(1, (q.y - Y / 2) / Y));
      s.node.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) rotate(${q.roll.toFixed(2)}deg) perspective(700px) rotateY(${(side * -34).toFixed(1)}deg) rotateX(${(up * 20).toFixed(1)}deg)`;
      for (const n of ['dim', 'glow']) $(n).style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
    }
    requestAnimationFrame(frame);
  })(performance.now());
  return {
    fill,
    get spot() { return s.id; },
    get thing() { return s.thing; },
    turn(by) { const list = mains(s.id), i = list.findIndex(t => t.id === s.thing?.id); if (list.length) mount(list[(i + by + list.length) % list.length]); onChange(); },
    see(id, at, from, sure) {
      if (s.id !== id && !sure) return;
      const sky = toSky(at, from), first = s.id !== id;
      s.at = first ? at : { x: s.at.x + (at.x - s.at.x) * .4, y: s.at.y + (at.y - s.at.y) * .4 };
      s.sky = first || Math.abs(wrap(sky.az - s.sky.az)) > .2 ? sky : { az: s.sky.az + wrap(sky.az - s.sky.az) * .35, up: s.sky.up + (sky.up - s.sky.up) * .35 };
      s.last = performance.now();
      if (first) { s.id = id; mount(best(mains(id))); W.act({ t: 'at', spot: id }); onChange(); }
    },
  };
}
const fresh = t => t.by !== P.me && !P.seen.includes(t.id);
function light(t) { // the room goes dark around a neon, and only a little around paper or paint
  const lit = ['neon', 'defi'].includes(t?.kind), box = $('stage');
  box.classList.toggle('lit', false);
  void box.offsetWidth;                                                // so that the next sign lights up from the start
  box.classList.toggle('lit', lit);
  box.classList.toggle('half', !!t && !lit);
  if (t) box.style.setProperty('--c', Look.COLORS[t.color]);
}
let sound = null;
function buzz() { // the noise of a tube that starts
  if (sound?.state !== 'running') return;
  const t = sound.currentTime, o = sound.createOscillator(), g = sound.createGain();
  o.type = 'sawtooth'; o.frequency.value = 100;
  g.gain.setValueAtTime(0, t);
  for (const [at, v] of [[.2, .05], [.26, 0], [.42, .06], [.5, .01], [.64, .05], [1.3, .012], [1.6, 0]]) g.gain.linearRampToValueAtTime(v, t + at);
  o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 1.7);
}

// ---- The shared world. The phone that holds the room is the only one that decides what is in it ----
const words = (x, most) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '';
const proper = t => { // what comes from another phone is never trusted as it is
  const id = words(t?.id, 24), text = words(t?.text, TEXT), from = words(t?.from, NAME), by = words(t?.by, 24), spot = words(t?.spot, 24), re = words(t?.re, 24);
  const to = Array.isArray(t?.to) ? t.to.slice(0, 40).map(x => words(x, 24)).filter(Boolean) : []; // empty: for everyone
  return id && text && from && by && (re ? t.kind === 'note' : Object.hasOwn(KINDS, t.kind)) && W.spots.some(s => s.id === spot) ? { id, text, from, by, spot, to, re, kind: t.kind, color: [0, 1, 2, 3].includes(t.color) ? t.color : 0 } : null;
};
const sees = (t, who) => !t.to?.length || t.by === who || t.to.includes(who);
const person = id => W.people.find(p => p.id === id), nameOf = id => person(id)?.name ?? W.links.find(l => l.id === id)?.name ?? 'quelqu’un', here = () => W.people.filter(p => p.here), spotName = id => W.spots.find(s => s.id === id)?.name ?? '';
const link = id => W.links.find(l => l.id === id)?.state ?? '';
const lastFrom = id => W.talk.filter(m => m.from === id).at(-1)?.id, unread = id => !!lastFrom(id) && P.read[id] !== lastFrom(id);
const FULL = 'La pièce est pleine : enlève d’abord quelque chose.';
let changed = () => {}; // what the screen does when the world changes
function news(before) {
  for (const t of W.things) if (!before.has(t.id) && t.by !== P.me) say(t.re ? `${t.from} a commenté : ${spotName(t.spot)}` : t.to.includes(P.me) ? `${t.from} t’a laissé quelque chose : ${spotName(t.spot)}` : `${t.from} a laissé quelque chose : ${spotName(t.spot)}`, 5000);
  changed();
}
function absorb(links, talk) { // who I may talk to, and what was said
  const had = new Map(W.links.map(l => [l.id, l.state])), old = new Set(W.talk.map(m => m.id)), first = !W.met2;
  Object.assign(W, { links, talk, met2: true });
  if (!first) {
    for (const l of links) if (l.state !== had.get(l.id)) { if (l.state === 'answer') { say(`${nameOf(l.id)} veut te parler`, 5000); navigator.vibrate?.([80, 60, 80]); } else if (l.state === 'yes' && had.get(l.id) === 'asked') say(`${nameOf(l.id)} a accepté`, 5000); }
    const m = talk.filter(x => x.from !== P.me && !old.has(x.id)).at(-1);
    if (m && !(step === 'talk' && given.id === m.from)) { say(`${nameOf(m.from)} : ${m.text}`, 5000); navigator.vibrate?.(60); }
  }
  changed();
}
const SEEDS = [['defi', 2, 'Fais rire quelqu’un que tu ne connais pas'], ['neon', 0, 'Ce qui se passe ici reste ici'], ['tag', 3, 'Lis ton dernier texto à voix haute']];
function hold() { // on the phone that has the room
  const ids = new Map(), R = P.room, keys = R.keys ??= {}, known = R.known ??= {}, at = new Map(), out = new Set(); // known: everyone who came once
  R.links ??= []; R.talk ??= [];
  R.things = R.things.map(t => Object.hasOwn(KINDS, t.kind) || t.re ? t : { ...t, text: t.text || t.kind, kind: t.kind === '🎤' ? 'defi' : 'neon', color: 0, re: '', to: t.to ?? [] }); // left with the first version
  known[P.me] = P.name;
  if (P.hide) out.add(P.me);
  Object.assign(W, { spots: R.spots, rest: R.rest, host: P.name, rev: R.rev, pos: R.pos ?? {} });
  if (!R.seeded) { R.seeded = true; if (!R.things.length) R.things = SEEDS.slice(0, R.spots.length).map(([kind, color, text], i) => ({ id: code(12), text, from: 'La maison', by: 'maison', spot: R.spots[i].id, to: [], re: '', kind, color })); }
  const own = () => { W.things = R.things.filter(t => sees(t, P.me)); };
  own();
  stayOn();
  const each = f => { for (const c of W.link.guests) if (ids.has(c)) f(c, ids.get(c)); };
  // Who is where, for one player: those who hide are left out
  const roster = who => { const now = new Set([P.me, ...ids.values()]); return Object.entries(known).filter(([id]) => id === who || !out.has(id)).map(([id, name]) => ({ id, name, here: now.has(id), holds: id === P.me, at: at.get(id)?.spot ?? '', ago: Math.round((Date.now() - (at.get(id)?.time ?? Date.now())) / 1000) })); };
  const seen = list => list.map(p => ({ ...p, since: Date.now() - p.ago * 1000 }));
  const people = () => { W.people = seen(roster(P.me)); each((c, id) => W.link.send(c, { t: 'people', people: roster(id) })); changed(); };
  const give = c => W.link.send(c, { t: 'things', things: R.things.filter(t => sees(t, ids.get(c))) }); // each phone only gets what is for it
  const put = things => { const before = new Set(W.things.map(t => t.id)); R.things = things; own(); save(); each(give); news(before); };
  const between = (a, b) => R.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a)), friends = (a, b) => between(a, b)?.state === 'yes';
  // One player's side of it. The one who was refused only sees that there is no answer yet
  const linksOf = who => R.links.flatMap(l => { const id = l.a === who ? l.b : l.b === who ? l.a : ''; return !id || (l.state === 'no' && l.no === who) ? [] : [{ id, name: known[id], ...(l.state === 'yes' ? { state: 'yes' } : l.state === 'asked' && l.b === who ? { state: 'answer', text: l.text } : { state: 'asked' }) }]; });
  const talkOf = who => R.talk.filter(m => (m.from === who || m.to === who) && friends(m.from, m.to)).slice(-200);
  const tell = (...who) => { save(); each((c, id) => { if (who.includes(id)) W.link.send(c, { t: 'links', links: linksOf(id), talk: talkOf(id) }); }); if (who.includes(P.me)) absorb(linksOf(P.me), talkOf(P.me)); };
  // What one player asks for. The same rules for the phone that holds the room and for the others
  function act(by, m) {
    const to = words(m.to, 24), text = words(m.text, SAID), l = between(by, to);
    if (m.t === 'at' && R.spots.some(s => s.id === m.spot)) { at.set(by, { spot: m.spot, time: Date.now() }); people(); }
    else if (m.t === 'hide') { if (m.on) out.add(by); else out.delete(by); people(); }
    else if (!Object.hasOwn(known, to) || to === by) return;
    else if (m.t === 'ask') {
      if (l?.state === 'asked' && l.a === to) l.state = 'yes';
      else if (!l || (l.state === 'no' && l.no === by)) R.links = [...R.links.filter(x => x !== l), { a: by, b: to, state: 'asked', text: text.slice(0, HELLO) }].slice(-400);
      else return;
      tell(by, to);
    } else if (m.t === 'answer' && l?.state === 'asked' && l.b === by) { Object.assign(l, m.yes ? { state: 'yes' } : { state: 'no', no: by }); tell(by, to); }
    else if (m.t === 'cut' && l?.state === 'yes') { Object.assign(l, { state: 'no', no: by }); tell(by, to); }
    else if (m.t === 'dm' && text && l?.state === 'yes' && !R.talk.some(x => x.id === m.n && x.from === by)) { R.talk = [...R.talk, { id: words(m.n, 24) || code(10), from: by, to, text }].slice(-1000); tell(by, to); }
  }
  // May this be left? A comment is seen by those who see what it is about. Something private only goes to people who accepted
  function admit(m, by) {
    const t = proper({ ...m, by, from: known[by] });
    if (!t || R.things.some(x => x.id === t.id)) return 'known';
    if (R.things.length >= THINGS) return 'full';
    if (t.re) {
      const about = R.things.find(x => x.id === t.re && !x.re && sees(x, by));
      if (!about || (between(by, about.by)?.state === 'no' && between(by, about.by).no === about.by)) return 'gone'; // nor from someone its author refused
      Object.assign(t, { spot: about.spot, to: about.to.length ? [...new Set([...about.to, about.by])] : [], text: t.text.slice(0, NOTE) });
    } else if (t.to.length && !(t.to = t.to.filter(id => friends(by, id))).length) return 'gone';
    put([...R.things, t]);
    return '';
  }
  const remove = (id, by) => { if (R.things.some(t => t.id === id && (by === P.me || t.by === by))) put(R.things.filter(t => t.id !== id && t.re !== id)); };
  W.link = Link.host(R.id, {
    state(s) { W.state = s; changed(); },
    gone(c) { ids.delete(c); people(); },
    data(c, m) {
      const by = ids.get(c);
      if (m?.t === 'hello') {
        const id = words(m.me, 24), key = words(m.key, 24), name = words(m.name, NAME);
        if (by || !id || !key || !name || id === P.me) return;
        if (!known[id] && Object.keys(known).length >= CROWD) return W.link.send(c, { t: 'crowd' });
        if ((keys[id] ??= key) !== key) return; // someone else's name
        ids.set(c, id);
        known[id] = name;
        if (m.hide) out.add(id); else out.delete(id);
        save();
        W.link.send(c, { t: 'room', rev: R.rev, host: P.name, holder: P.me, total: R.spots.length });
        W.link.send(c, { t: 'map', pos: W.pos });
        if (m.rev !== R.rev) {
          for (const { id, name, views, marks, centres } of R.spots) W.link.send(c, { t: 'spot', rev: R.rev, spot: { id, name, views, marks, centres } }); // never the picture
          W.link.send(c, { t: 'rest', rev: R.rev, rest: R.rest });
        }
        people();
        W.link.send(c, { t: 'links', links: linksOf(id), talk: talkOf(id) });
        give(c);
      } else if (!by || !m) return;
      else if (m.t === 'leave') { const why = admit(m.thing, by); if (why === 'known') give(c); else if (why) W.link.send(c, { t: 'no', id: words(m.thing?.id, 24), why }); }
      else {
        if (m.t === 'take') remove(m.id, by); else act(by, m);
        if (m.n) W.link.send(c, { t: 'done', n: words(m.n, 24) });
      }
    },
  });
  W.leave = t => admit(t, P.me);
  W.take = t => { remove(t.id, P.me); return true; };
  W.act = m => { act(P.me, m); return true; };
  W.moved = () => { R.pos = W.pos; save(); each(c => W.link.send(c, { t: 'map', pos: W.pos })); };
  Object.assign(W, { people: seen(roster(P.me)), links: linksOf(P.me), talk: talkOf(P.me), met2: true });
}
function enter() { // on the others
  let coming = null;
  const hello = () => { if (W.state === 'open' && !coming && !W.met) { W.link.send({ t: 'hello', me: P.me, key: P.key, name: P.name, rev: W.rev, hide: P.hide }); setTimeout(hello, 1500); } };
  W.link = Link.join(guest, {
    state(s) { W.state = s; W.tries = (W.tries ?? 0) + (s === 'slow'); if (s !== 'open') { W.met = false; coming = null; } changed(); },
    open() { hello(); },
    data(m) {
      if (m?.t === 'crowd') W.crowd = true;
      else if (m?.t === 'room') {
        W.met = true; W.host = words(m.host, NAME); W.holder = words(m.holder, 24); W.total = m.total;
        if (m.rev !== W.rev) { coming = { rev: m.rev, spots: [] }; W.got = 0; }
        for (const w of P.waiting) if (w.room === guest) W.link.send({ t: 'leave', thing: w.thing });
        for (const w of P.acts) if (w.room === guest) W.link.send(w.m);
      } else if (m?.t === 'done') {
        P.acts = P.acts.filter(w => w.m.n !== m.n);
        save();
        return;
      } else if (m?.t === 'map' && m.pos) W.pos = m.pos;
      else if (m?.t === 'spot' && coming) { coming.spots.push({ ...m.spot, name: words(m.spot.name, 28) }); W.got = coming.spots.length; }
      else if (m?.t === 'rest' && coming) { Object.assign(W, { spots: coming.spots, rest: m.rest, rev: coming.rev, trained: false }); coming = null; }
      else if (m?.t === 'things' && Array.isArray(m.things)) {
        const before = new Set(W.things.map(t => t.id)), first = !W.seen;
        W.things = m.things.map(proper).filter(Boolean);
        P.waiting = P.waiting.filter(w => !W.things.some(x => x.id === w.thing.id));
        save();
        W.seen = true;
        return first ? changed() : news(before);
      } else if (m?.t === 'no') {
        P.waiting = P.waiting.filter(w => w.thing.id !== m.id);
        save();
        say(m.why === 'full' ? FULL : GONE, 6000);
      } else if (m?.t === 'links' && Array.isArray(m.links) && Array.isArray(m.talk)) {
        return absorb(settle(m.links.map(l => ({ id: words(l?.id, 24), name: words(l?.name, NAME), state: ['yes', 'asked', 'answer'].includes(l?.state) ? l.state : 'asked', text: words(l?.text, SAID) }))), m.talk.map(x => ({ id: words(x?.id, 24), from: words(x?.from, 24), to: words(x?.to, 24), text: words(x?.text, SAID) })));
      } else if (m?.t === 'people' && Array.isArray(m.people)) W.people = m.people.slice(0, CROWD).map(p => ({ id: words(p?.id, 24), name: words(p?.name, NAME), here: !!p?.here, holds: !!p?.holds, at: words(p?.at, 24), since: Date.now() - (+p?.ago || 0) * 1000 }));
      changed();
    },
  });
  W.leave = t => { P.waiting = [...P.waiting, { room: guest, thing: t }].slice(-30); save(); W.link.send({ t: 'leave', thing: t }); return ''; };
  W.take = t => W.act({ t: 'take', id: t.id });
  const settle = links => { // what I just answered counts at once on my phone, before the room confirms it
    for (const { room, m } of P.acts) {
      if (room !== guest) continue;
      const l = links.find(x => x.id === m.to);
      if (m.t === 'ask' && !l) links = [...links, { id: m.to, name: words(person(m.to)?.name, NAME), state: 'asked', text: '' }];
      else if (m.t === 'answer' && m.yes && l?.state === 'answer') l.state = 'yes';
      else if (m.t === 'cut' || (m.t === 'answer' && !m.yes && l?.state === 'answer')) links = links.filter(x => x !== l);
    }
    return links;
  };
  W.act = m => {
    if (!['at', 'hide'].includes(m.t)) { m.n = code(10); P.acts = [...P.acts, { room: guest, m }].slice(-60); W.links = settle(W.links); save(); }
    if (!W.link.send(m) && m.n) say('Ça partira dès que la pièce répond.', 4000);
    return true;
  };
}
const GONE = 'Ça n’a pas pu être laissé.', CUT = 'Connexion perdue : réessaie dans un instant.';
const act = m => { const done = W.act(m); if (!done) say(CUT, 4000); return done; };

// ---- The map ----
const DEMO = [['Le comptoir', 1.7, 4.4], ['Le DJ', 5, 1.4], ['Le canapé', 8.2, 3], ['Le billard', 6.6, 6.6], ['La table', 2.6, 8.2]].map(([name, x, y], i) => ({ id: 'demo' + i, name, pos: [x, y] }));
const placed = () => W.spots.map((s, i) => ({ id: s.id, name: s.name, pos: Array.isArray(W.pos[s.id]) ? W.pos[s.id].map(v => Math.max(1.2, Math.min(8.8, +v || 5))) : Look.place(i / W.spots.length * 2 * Math.PI) }));
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : 'il y a plus d’une heure'; };
function drawMap(live = false) {
  const spots = W.spots.length ? placed() : DEMO, pins = new Map();
  if (live) for (const s of spots) {
    const all = W.things.filter(t => t.spot === s.id && !t.re), mine = all.filter(t => fresh(t) && t.to.includes(P.me)), other = all.filter(fresh);
    if (mine.length) pins.set(s.id, { text: 'Pour toi', hot: true }); else if (other.length) pins.set(s.id, { text: other.some(t => t.kind === 'defi') ? 'Défi' : other.length > 1 ? `${other.length} nouveaux` : 'Nouveau' });
  } else for (const s of W.spots.length ? spots : []) pins.set(s.id, { text: s.name });
  $('map').innerHTML = Look.room({ spots, pins, people: live ? here().map(p => ({ ...p, me: p.id === P.me })) : [] });
}

// ---- Screens ----
const address = () => location.origin + location.pathname + '#r=' + P.room.id;
const askName = (title, text, label, then) => {
  const field = el('input', { type: 'text', id: 'name', maxLength: NAME, value: P.name, placeholder: 'Ton prénom', autocomplete: 'off' }), next = button(label, () => { P.name = words(field.value, NAME); save(); then(); });
  field.setAttribute('aria-label', 'Ton prénom');
  field.oninput = () => { next.disabled = !field.value.trim(); };
  field.oninput();
  show(el('h1', title), el('p', text), field, next);
};
const screens = {
  home() {
    stage();
    wake().catch(() => {});
    if (guest) return askName('On t’attend ici', 'Un plan, des gens, et des choses laissées un peu partout. Il faut aller sur place pour les lire.', 'Entrer', () => go('camera', { next: 'join' }));
    const R = P.room;
    if (R?.rest.length) return show(el('h1', 'Ta pièce est prête'), el('p', `${R.spots.map(s => s.name).join(', ')}.`), button('Ouvrir la pièce', () => go('camera', { next: 'invite' })), button('Tout recommencer', () => go('wipe'), 'link'));
    askName('Ce soir, ici', 'Filme quelques endroits. Les autres entrent avec leur téléphone, laissent des messages sur les murs et les objets, et se trouvent.', 'Préparer ma pièce', () => {
      P.room ??= { id: code(16), rev: '', spots: [], rest: [], things: [] };
      W.spots = P.room.spots;
      go('camera', { next: P.room.spots.length ? 'kept' : 'teach' });
    });
  },
  wipe() {
    stage();
    show(el('h1', 'Tout recommencer ?'), el('p', 'J’oublierai la pièce et tout ce qu’on y a laissé.'), el('div.two', button('Garder', () => go('home'), ''), button('Effacer', () => { P.room = null; save(); location.replace(location.pathname); })));
  },
  camera({ next, more, refused }) {
    stage();
    if (stream) return go(next, more);
    if (refused) {
      const copy = button('Copier le lien', async () => { try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Copié'; } catch { copy.textContent = location.href; } }, '');
      return show(el('h1', 'La caméra est bloquée'), el('p', 'Accepte la caméra si on te le demande. Sinon, ouvre ce lien dans Safari ou dans Chrome.'), button('Réessayer', () => go('camera', { next, more })), copy);
    }
    show(el('h1', 'J’ai besoin de tes yeux'), el('p', 'Ton téléphone va demander la permission. Les images ne quittent pas ton téléphone.'), button('Ouvrir la caméra', async e => {
      e.target.disabled = true;
      try { await openCamera(); go(next, more); } catch { go('camera', { next, more, refused: true }); }
    }));
  },
  async teach() {
    stage();
    if (!await awake()) return;
    const n = P.room.spots.length, field = el('input', { type: 'text', id: 'name', maxLength: 28, placeholder: 'Ou écris un autre nom', autocomplete: 'off' });
    field.setAttribute('aria-label', 'Nom de l’endroit');
    const next = button('C’est parti', () => go('film', { name: field.value.trim() })), chips = IDEAS.filter(k => !P.room.spots.some(s => s.name === k)).map(k => el('button', { onclick: () => { field.value = k; sync(); } }, k));
    const sync = () => { next.disabled = !field.value.trim(); chips.forEach(c => c.setAttribute('aria-pressed', c.textContent === field.value)); };
    field.oninput = sync;
    show(el('h1', n ? 'Un autre endroit ?' : 'Montre-moi un endroit'), !n && el('p', 'Choisis quelque chose avec des couleurs ou des formes. Trois endroits, c’est bien pour commencer.'), el('div.chips', ...chips), field, next, n > 0 && button('Retour', () => go('kept'), 'link'));
    sync();
  },
  async film({ name }) {
    stage('cam');
    if (!await awake()) return;
    if (!stream) return show(el('h1', name), el('p', 'Rallume la caméra pour continuer.'));
    show(el('h1', name), el('p', 'Mets-le dans le carré. Tu vas bouger autour pendant douze secondes, pour que je le reconnaisse de partout.'), button('Filmer', async () => {
      const bar = el('i'), title = el('h1', ''), now = run;
      show(title, el('div.bar', bar));
      const got = await collect(FILM, t => { bar.style.width = t * 100 + '%'; title.textContent = t < .22 ? 'Ne bouge pas…' : t < .42 ? 'Recule de deux pas' : t < .66 ? 'Va vers la gauche' : t < .9 ? 'Va vers la droite' : 'Reviens devant'; });
      if (!got) return now === run && go('film', { name });
      show(el('h1', 'Je retiens…'));
      await wait(40);
      if (now !== run) return;
      const details = got.marks.map(Detail.unpack), centres = Seek.centres(details), light = got.looks.reduce((a, l) => a + l.light, 0) / got.looks.length;
      const warn = light < 28 ? 'Il fait très sombre ici : allume une lampe et refais-le.' : !Seek.clear(details, 3, centres) ? 'Je ne vois pas assez de détails. Pour une porte ou un mur, prends plus large, avec ce qu’il y a autour.' : '';
      if (warn) return go('refused', { name, warn });
      P.room.spots.push({ id: 's' + code(8), name, views: got.views, marks: got.marks, centres, thumb: got.image });
      go('kept');
    }), button('Retour', () => go('teach'), 'link'));
  },
  refused({ name, warn }) {
    stage();
    show(el('h1', 'Hmm, pas facile'), el('p', warn), button('Refaire', () => go('film', { name })), button('Choisir un autre endroit', () => go('teach'), ''));
  },
  kept() {
    stage();
    const spots = P.room.spots;
    show(progress(spots.length, Math.max(3, spots.length)), el('h1', spots.length < 3 ? 'Je m’en souviendrai' : 'Je connais bien la pièce'), el('div.spots', ...spots.map(s => el('button', { onclick: () => go('drop', { id: s.id }) }, el('img', { src: s.thumb, alt: '' }), el('span', s.name)))),
      spots.length < MAX && button('Ajouter un endroit', () => go('teach'), spots.length < 3 ? 'go' : ''), button('Ça suffit', () => go('rest'), spots.length < 3 ? '' : 'go'));
  },
  drop({ id }) {
    stage();
    const s = P.room.spots.find(x => x.id === id);
    show(el('h1', s.name), el('p', 'Oublier cet endroit ?'), el('div.two', button('Garder', () => go('kept'), ''), button('Oublier', () => { W.spots = P.room.spots = P.room.spots.filter(x => x !== s); go(P.room.spots.length ? 'kept' : 'teach'); })));
  },
  async rest() {
    stage('cam');
    if (!await awake()) return;
    if (!stream) return show(el('h1', 'Et le reste ?'), el('p', 'Rallume la caméra pour continuer.'));
    show(el('h1', 'Et le reste ?'), el('p', 'Montre-moi ce qui n’est pas un endroit du jeu : les murs, le sol, le plafond. Comme ça, je ne me tromperai pas.'), button('Filmer en tournant', async () => {
      const bar = el('i'), now = run;
      show(el('h1', 'Tourne lentement'), el('p', 'Évite les endroits que tu viens de filmer.'), el('div.bar', bar));
      const got = await collect(FILM + 2000, t => { bar.style.width = t * 100 + '%'; });
      if (!got) return now === run && go('rest');
      Object.assign(P.room, { rest: got.views, rev: code(6) });
      go('locate');
    }));
  },
  async locate({ i = 0, seen = [], sure = false }) { // the map comes from here: in the middle of the room, one look at each place gives its direction
    stage('cam');
    if (!await awake()) return;
    const s = P.room.spots[i];
    if (!stream) return show(el('h1', s.name), el('p', 'Rallume la caméra pour continuer.'));
    const next = button('C’est là', async () => {
      const now = run;
      next.disabled = true;
      const turn = aim.on ? aim.yaw : null;
      const taught = s.marks.map(Detail.unpack), middles = [...s.centres]; // and it is one more point of view, from further away: learnt only if it really is this place
      let known = 0;
      for (const zoom of [1, .75, .5]) {
        const part = framed(zoom), view = Brain.pack(await Brain.embed(video, ...part)), marks = Detail.read(video, ...part);
        if (now !== run) return;
        const like = taught.map((m, k) => ({ same: Detail.agree(marks, m), centre: middles[k] })).filter(x => x.centre).sort((a, b) => b.same.n - a.same.n)[0], at = like?.same.n >= Detail.ENOUGH && Detail.middle(like.same, like.centre);
        if (at) { known++; s.views.push(view); s.marks.push(Detail.pack(marks)); s.centres.push(at); }
      }
      if (!known && !sure) return go('locate', { i, seen, sure: true });
      const all = [...seen, turn];
      if (all.length < P.room.spots.length) return go('locate', { i: i + 1, seen: all });
      const turned = all.every(t => t !== null), pos = {};
      P.room.spots.forEach((p, k) => {
        let [x, y] = Look.place(turned ? wrap(all[k] - all[0]) : k / all.length * 2 * Math.PI);
        while (Object.values(pos).some(([a, b]) => Math.hypot(a - x, b - y) < 1.8) && Math.hypot(x - 5, y - 5) > .6) { x = 5 + (x - 5) * .55; y = 5 + (y - 5) * .55; }
        pos[p.id] = [x, y];
      });
      Object.assign(P.room, { pos, blind: !turned, rev: code(6) });
      go('arrange', { next: 'invite' });
    });
    show(progress(i, P.room.spots.length), el('h1', `Vise : ${s.name}`), el('p', sure ? 'Je ne le reconnais pas d’ici. Vise-le mieux ou approche-toi, puis touche encore. Si c’est bien lui, je note juste sa direction.' : i ? 'Reste au même endroit et tourne-toi.' : 'Place-toi au milieu de la pièce. Je dessine le plan.'), next);
  },
  arrange({ next }) {
    stage();
    const R = P.room, map = $('map');
    W.spots = R.spots; W.pos = { ...R.pos };
    drawMap();
    map.classList.add('move');
    let held = null;
    const at = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse()); return Look.floor(p.x, p.y).map(v => Math.max(1.2, Math.min(8.8, v))); };
    map.onpointerdown = e => { held = e.target.closest('[data-s]')?.dataset.s ?? null; };
    map.onpointermove = e => { if (held) { W.pos[held] = at(e); drawMap(); } };
    map.onpointerup = map.onpointercancel = () => { held = null; };
    show(el('h1', 'Voilà ta pièce'), el('p', R.blind ? 'Ton téléphone ne donne pas sa direction : j’ai placé les endroits au hasard. Fais-les glisser à leur place.' : 'Quelque chose n’est pas à sa place ? Fais-le glisser sur le plan.'), button('C’est bon', () => { R.pos = W.pos; W.moved?.(); go(next); }));
    changed = () => {};
  },
  invite() {
    stage();
    if (!W.link) hold();
    drawMap();
    const box = el('div', { id: 'qr' }), who = el('p.soft'), url = address(), qr = qrcode(0, 'M');
    qr.addData(url); qr.make(); box.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
    const share = button('Envoyer le lien', async () => { try { if (navigator.share) await navigator.share({ title: 'Ce soir, ici', url }); else { await navigator.clipboard.writeText(url); share.textContent = 'Lien copié'; } } catch { /* closed without sending */ } }, '');
    show(el('h1', 'Fais entrer du monde'), box, el('p.soft', 'Ils scannent ce code. Garde cette page ouverte : c’est ton téléphone qui tient la pièce.'), who, el('div.two', share, button('Voir le plan', () => go('map'))));
    changed = () => { const n = here().filter(p => p.id !== P.me); who.textContent = W.state !== 'open' ? 'Je prépare l’invitation…' : n.length ? `Déjà là : ${n.map(p => p.name).join(', ')}` : 'Personne d’autre pour l’instant.'; };
    changed();
  },
  async join() {
    stage();
    if (!W.link) enter();
    const title = el('h1', ''), text = el('p', ''), bar = el('i'), now = run;
    show(title, text, el('div.bar', bar));
    changed = () => {
      if (now !== run) return;
      title.textContent = W.state === 'open' ? `Tu entres chez ${W.host || '…'}` : 'Je cherche la pièce…';
      text.textContent = W.crowd ? 'Il y a déjà trop de monde ici.' : W.state === 'absent' ? 'La pièce est fermée. L’autre téléphone doit garder la page ouverte.' : W.tries ? 'Vos téléphones n’arrivent pas à se joindre. Coupe le Wi-Fi sur un seul des deux, et laisse-le sur ses données mobiles.' : ['', 'open'].includes(W.state) ? 'Quelques secondes.' : 'La connexion est difficile, je réessaie.';
      bar.style.width = (W.total ? 100 * (W.got ?? 0) / W.total : 3) + '%';
      if (W.spots.length) go('map');
    };
    changed();
  },
  // The main screen: what is going on, where, and with whom. What was left only opens over there
  map() {
    stage();
    const now = run, who = $('who');
    clearTimeout(resting);
    resting = setTimeout(closeCamera, 30000);
    let painted = '';
    const paint = () => {
      drawMap(true);
      who.replaceChildren(...(lost() ? [el('span', 'Connexion perdue, je réessaie…')] : []));
      const asks = W.links.filter(l => l.state === 'answer'), mine = W.things.filter(t => fresh(t) && !t.re && t.to.includes(P.me)), wrote = W.links.filter(l => unread(l.id)), folk = here().filter(p => p.id !== P.me), left = W.things.filter(t => fresh(t) && !t.re).length;
      const key = JSON.stringify([asks, mine.map(t => t.id), wrote.map(l => l.id), folk.map(p => [p.id, link(p.id), unread(p.id)]), left, P.hide]);
      if (key === painted) return;
      painted = key;
      const more = [
        folk.length > 0 && el('div.chips', ...folk.map(p => { const b = button((link(p.id) === 'yes' ? '♥ ' : '') + p.name, () => go('person', { id: p.id }), ''); b.classList.toggle('new', unread(p.id)); return b; })),
        el('div.foot', button('Inviter', () => go(guest ? 'share' : 'invite'), 'link'), button(P.hide ? 'Réapparaître' : 'Me cacher', () => { P.hide = !P.hide; save(); act({ t: 'hide', on: P.hide }); painted = ''; paint(); }, 'link'), !guest && button('Arranger le plan', () => go('arrange', { next: 'map' }), 'link')),
      ];
      sheet.classList.toggle('hot', asks.length > 0);
      if (asks.length) { const a = asks[0]; return show(...ask(a)); }
      const aimAt = button('Viser un endroit', look);
      if (mine.length) show(el('h1', `${mine[0].from} t’a laissé quelque chose`), el('p', `${spotName(mine[0].spot)}. Va voir, ça s’ouvre là‑bas.`), aimAt, ...more);
      else if (wrote.length) show(el('h1', `${nameOf(wrote[0].id)} t’a écrit`), button('Lire', () => go('talk', { id: wrote[0].id })), button('Viser un endroit', look, ''), ...more);
      else show(el('h1', guest ? `Ce soir chez ${W.host}` : 'Ce soir, ici'), el('p', `${P.hide ? 'Personne ne te voit sur le plan. ' : ''}${left ? `${left} chose${left > 1 ? 's' : ''} à découvrir. Va sur place, ça s’ouvre là‑bas.` : 'Tu as tout vu. À toi de laisser quelque chose.'}`), aimAt, ...more);
    };
    $('map').onclick = e => { const p = e.target.closest('[data-p]')?.dataset.p, s = e.target.closest('[data-s]')?.dataset.s; if (p && p !== P.me) go('person', { id: p }); else if (s) go('spot', { id: s }); };
    changed = () => { if (now === run) paint(); };
    paint();
    (async () => { while (now === run) { await wait(30000); changed(); } })();                       // "5 minutes ago" moves on
  },
  spot({ id }) { // touched on the map: what waits there, never what it says
    stage();
    const list = W.things.filter(t => t.spot === id && !t.re), names = [...new Set(list.filter(fresh).map(t => t.from))], folk = here().filter(p => p.at === id && p.id !== P.me);
    drawMap(true);
    show(el('h1', spotName(id)), el('p', names.length ? `${names.join(', ')} : ça t’attend là‑bas.` : list.length ? 'Tu as déjà tout vu ici.' : 'Rien ici. Sois le premier.'), folk.length > 0 && el('p.soft', folk.map(p => `${p.name}, ${ago(p.since)}`).join(' · ')), button('J’y suis', look), button('Retour au plan', () => go('map'), 'link'));
    changed = () => {};
  },
  person({ id }) {
    stage();
    const now = run, p = person(id);
    if (!p) return go('map');
    const state = link(id), field = el('input', { type: 'text', id: 'hello', maxLength: HELLO, placeholder: 'Un mot pour donner envie', autocomplete: 'off' }), back = button('Retour au plan', () => go('map'), 'link');
    drawMap(true);
    field.setAttribute('aria-label', 'Un mot avec ta demande');
    if (state === 'yes') return go('talk', { id });
    sheet.classList.toggle('hot', state === 'answer');
    if (state === 'answer') show(...ask(W.links.find(l => l.id === id)), back);
    else show(el('h1', p.name), el('p.soft', p.at ? `${spotName(p.at)}, ${ago(p.since)}` : 'Pas encore vu quelque part.'), ...(state ? [el('p', 'Demande envoyée. Pas de réponse, c’est aussi une réponse.')] : [field, button('Demander à parler', () => { if (act({ t: 'ask', to: id, text: words(field.value, SAID) })) go('map'); })]), back);
    changed = () => { if (now === run && link(id) !== state) go('person', { id }); };
  },
  talk({ id }) {
    stage();
    drawMap(true);
    const via = W.holder && W.holder !== id;
    const now = run, log = el('div.log'), field = el('input', { type: 'text', id: 'say', maxLength: SAID, placeholder: 'Écris', autocomplete: 'off' }), form = el('form', field, el('button.go', { type: 'submit' }, 'Dire'));
    field.setAttribute('aria-label', 'Ton message');
    form.onsubmit = e => { e.preventDefault(); const text = words(field.value, SAID); if (text && act({ t: 'dm', to: id, text })) { field.value = ''; changed(); } };
    show(el('h1', nameOf(id)), log, form, button('Lui laisser quelque chose', () => { W.target = id; look(); }, ''), el('div.foot', button('Retour au plan', () => go('map'), 'link'), button('Ne plus lui parler', () => { if (act({ t: 'cut', to: id })) go('map'); }, 'link')));
    changed = () => {
      if (now !== run) return;
      if (link(id) !== 'yes') return go('map');
      const said = W.talk.filter(m => m.from === id || m.to === id), last = said.filter(m => m.from === id).at(-1)?.id;
      const late = P.acts.filter(w => w.room === guest && w.m.t === 'dm' && w.m.to === id && !said.some(m => m.id === w.m.n)).map(w => ({ from: P.me, text: w.m.text, late: true }));
      log.replaceChildren(...(said.length + late.length ? [...said, ...late].map(m => el(m.from === P.me ? m.late ? 'p.me.late' : 'p.me' : 'p', m.text)) : [el('p', `Vous pouvez vous parler.${via ? ` Vos messages passent par le téléphone de ${W.host}, qui tient la pièce.` : ''}`)]));
      log.scrollTop = 1e6;
      if (last && P.read[id] !== last) { P.read[id] = last; save(); }
    };
    changed();
  },
  share() {
    stage();
    const box = el('div', { id: 'qr' }), qr = qrcode(0, 'M');
    qr.addData(location.href); qr.make(); box.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
    show(el('h1', 'Fais entrer du monde'), box, button('Retour au plan', () => go('map'), 'link'));
    changed = () => {};
  },
  async world() { // through the camera
    stage('world');
    if (!await awake()) return;
    if (!stream) return show(el('h1', 'La pièce'), el('p', 'Rallume la caméra pour continuer.'));
    if (!W.trained) { train(); W.trained = true; }
    const now = run, who = $('who');
    let painted = '', air = null;
    const paint = () => {
      const s = W.spots.find(x => x.id === air.spot), t = air.thing, list = s ? mains(s.id) : [], late = guest ? P.waiting.filter(w => w.room === guest).length : 0, key = JSON.stringify([s?.id, t?.id, list.length, late, t && link(t.by)]);
      who.replaceChildren(...(lost() ? [el('span', 'Connexion perdue, je réessaie…')] : late ? [el('span', 'Ce que tu as laissé partira dès que la pièce répond.')] : []));
      $('sweep').hidden = !!s;
      if (key === painted) return;
      painted = key;
      const back = button('Retour au plan', () => { W.target = ''; go('map'); }, 'link'), put = kind => button(W.target ? `Laisser quelque chose à ${nameOf(W.target)}` : 'Laisser quelque chose', () => go('leave', { spot: s.id, to: W.target ? [W.target] : [] }), kind);
      if (!s) return show(el('h1', 'Vise un endroit'), el('p', `${W.spots.map(x => x.name).join(', ')}.`), back);
      if (!t) return show(el('h1', s.name), el('p', 'Rien ici. Sois le premier.'), put('go'), back);
      const own = t.by === P.me, i = list.findIndex(x => x.id === t.id), free = !own && t.by !== 'maison' && person(t.by) && !link(t.by);
      show(list.length > 1 && el('div.turn', button('‹', () => air.turn(-1), ''), el('p.soft', `${i + 1} sur ${list.length} · ${s.name}`), button('›', () => air.turn(1), '')),
        el('p.soft', t.to.length ? own ? `Pour ${t.to.map(nameOf).join(', ')} seulement` : `De ${t.from}, rien que pour toi` : own ? 'De toi, pour tout le monde' : t.by === 'maison' ? 'De la maison, pour tout le monde' : `De ${t.from}, pour tout le monde`),
        el('div.row', ...QUICK.map(q => button(q, () => note(t, q), '')), button('Écrire…', () => go('comment', { about: t }), '')), put('go'),
        el('div.foot', free && button(`Parler à ${t.from}`, () => go('person', { id: t.by }), 'link'), (own || !guest) && button('Enlever', () => { if (!W.take(t)) say(CUT, 4000); }, 'link'), back));
    };
    air = stick(() => { if (now === run) paint(); });
    changed = () => { if (now !== run) return; if (!W.trained) return go('world'); air.fill(); paint(); };
    paint();
    watch(({ id, at, sure, aim: from }) => { if (id && at) air.see(id, at, from, sure); });
  },
  comment({ about }) {
    stage();
    const field = el('input', { type: 'text', id: 'note', maxLength: NOTE, placeholder: 'Colle ton commentaire', autocomplete: 'off' });
    field.setAttribute('aria-label', 'Ton commentaire');
    show(el('h1', `Sous « ${about.text} »`), field, button('Coller', () => { const text = words(field.value, NOTE); if (text) { note(about, text); go('world'); } }), button('Retour', () => go('world'), 'link'));
    changed = () => {};
  },
  leave({ spot, to = [] }) { // with the sign as the others will see it
    stage('wall');
    let kind = 'neon', color = 0, shown = '';
    const friends = W.links.filter(l => l.state === 'yes'), chosen = new Set(to.filter(id => link(id) === 'yes'));
    const area = el('textarea', { rows: 2, id: 'text', maxLength: TEXT }), note = el('p.soft'), pick = (cls, list, set) => list.map(([v, text]) => { const b = el('button', { onclick: () => { set(v); sync(); } }, text); b.dataset.v = v; return b; });
    area.setAttribute('aria-label', 'Ton message');
    const kinds = pick('', Object.entries(KINDS), v => { kind = v; }), colors = pick('', Look.COLORS.map((c, i) => [i, '']), v => { color = v; });
    colors.forEach((b, i) => { b.style.setProperty('--c', Look.COLORS[i]); b.setAttribute('aria-label', ['Rose', 'Bleu', 'Jaune', 'Vert'][i]); });
    const all = el('button', { onclick: () => { chosen.clear(); sync(); } }, 'Tout le monde'), each = friends.map(l => [l.id, el('button', { onclick: () => { if (!chosen.delete(l.id)) chosen.add(l.id); sync(); } }, nameOf(l.id))]);
    const put = button('Laisser ici', () => { const why = W.leave({ id: code(12), spot, kind, color, re: '', text: words(area.value, TEXT), from: P.name, by: P.me, to: [...chosen] }); W.target = ''; go('world'); if (why) say(why === 'full' ? FULL : GONE, 6000); });
    const sync = () => {
      kinds.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === kind)); colors.forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === color));
      all.setAttribute('aria-pressed', !chosen.size); each.forEach(([id, b]) => b.setAttribute('aria-pressed', chosen.has(id)));
      note.textContent = W.holder && chosen.size && !chosen.has(W.holder) ? `${W.host} ne le verra pas à l’écran, mais son téléphone le garde : c’est lui qui tient la pièce.` : '';
      put.disabled = !area.value.trim();
      area.placeholder = kind === 'defi' ? 'Prouve-moi que tu sais danser' : 'Ce que tu n’oses pas dire';
      const text = words(area.value, TEXT) || area.placeholder, key = `${kind} ${color} ${text}`;
      if (key === shown) return;
      const still = shown.startsWith(`${kind} ${color} `), node = Look.sign({ kind, color, text, from: P.name }), { X, Y } = sizes();
      shown = key;
      node.classList.toggle('typing', still);
      node.style.transform = `translate(${X / 2}px,${Y / 2 - 8}px) scale(${Math.min(1, Y / 270).toFixed(2)})`;
      $('air').replaceChildren(node);
      if (!still) light({ kind, color });
      for (const n of ['dim', 'glow']) $(n).style.transform = `translate(${X / 2}px,${Y / 2}px)`;
    };
    area.oninput = sync;
    show(el('h1', spotName(spot)), area, el('div.chips', ...kinds), el('div.colors', ...colors), friends.length > 0 && el('div.chips.whom', all, ...each.map(x => x[1])), note, put, button('Retour', () => { W.target = ''; go('world'); }, 'link'));
    sync();
    changed = () => {};
  },
};
const QUICK = ['Cap', 'Même pas cap', 'Respect', 'On attend', 'Menteur', 'Santé'];
const lost = () => W.state !== 'open' && (guest || !W.link?.guests.length);
const note = (t, text) => { const why = W.leave({ id: code(12), spot: t.spot, kind: 'note', color: 0, re: t.id, text, from: P.name, by: P.me, to: [] }); if (why) say(why === 'full' ? FULL : GONE, 5000); };
const ask = l => [el('h1', `${nameOf(l.id)} veut te parler`), el('p', `${person(l.id)?.at ? spotName(person(l.id).at) + '. ' : ''}${l.text ? `« ${l.text} »` : ''}`), button('Accepter', () => { if (act({ t: 'answer', to: l.id, yes: true })) go('talk', { id: l.id }); }), button('Pas ce soir', () => { if (act({ t: 'answer', to: l.id, yes: false })) go('map'); }, ''), el('p.soft', `Si tu refuses, ${nameOf(l.id)} ne le saura pas.`)];
async function look() { try { if (!stream) await openCamera(); go('world'); } catch { go('camera', { next: 'world', refused: true }); } }
let resting = 0;
addEventListener('hashchange', () => location.reload());
save();
if (window.Peer && window.qrcode) draw(); else { stage(); show(el('h1', 'Je n’arrive pas à me connecter'), el('p', 'Vérifie ta connexion internet, puis réessaie.'), button('Réessayer', () => location.reload())); }
}
