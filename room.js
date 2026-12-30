{
const KEY = 'shared-room-1', TF = 'https://cdnjs.cloudflare.com/ajax/libs/tensorflow/4.22.0/tf.min.js', TF_SUM = 'sha384-vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre';
const MAX = 8, FILM = 7000, TEXT = 140, NAME = 16, THINGS = 500, SHOWN = 6;
const IDEAS = ['Le canapé', 'La lampe', 'La table', 'La télé', 'La bibliothèque', 'Un tableau', 'Une plante', 'Le frigo'];
const KINDS = { '💬': 'un message', '❤️': 'un cœur', '🎁': 'un cadeau', '🎤': 'un défi', '👻': 'un fantôme', '🍺': 'une bière' };

const $ = id => document.getElementById(id), sheet = $('sheet'), video = $('video'), finder = $('finder'), tag = $('tag').firstElementChild;
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const invited = /^#r=([a-z0-9]{16})$/.exec(location.hash)?.[1] ?? null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
// me: this phone, known to all. key: proves it, known only to the phone that holds the room. room: only on the phone that holds the room, with its pictures. They never leave it
// waiting: left while the room was closed, sent when it opens again
let P = { me: code(10), key: code(16), name: '', room: null, waiting: [], ...read() }, stream = null, run = 0, bytes = 0, ready = null, failed = false, unsaved = false;
const mine = !!P.room && (!invited || invited === P.room.id), guest = invited && !mine ? invited : null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); unsaved = false; } catch { unsaved = true; } };
const wait = ms => new Promise(r => setTimeout(r, ms));

// What this phone knows of the shared world
const W = { spots: [], rest: [], things: [], people: [], host: '', link: null, state: '', rev: '', total: 0 };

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

let step = 'home', given = {}, waking = false;
function go(next, more = {}) { run++; step = next; given = more; save(); draw(); }
function draw() { waking = false; screens[step](given); }

function stage(kind) { // 'cam' with the square to aim, 'world' with what was left, or nothing for the drawing
  document.body.classList.toggle('cam', !!kind);
  $('room').toggleAttribute('hidden', !!kind);
  video.hidden = !kind;
  finder.hidden = kind !== 'cam';
  $('wake').hidden = !kind || !!stream;
  $('air').replaceChildren();
  $('who').replaceChildren();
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
  waking = true;
  wake().then(() => { done = true; }, () => {});
  await wait(60);
  if (!done) {
    show(el('h1', 'Je me réveille…'), el('p', 'Quelques secondes, la première fois seulement.'), el('div.bar', bar));
    while (now === run && !done && !failed) { bar.style.width = Math.min(97, bytes / 3760000 * 100) + '%'; await wait(150); }
  }
  if (now !== run) return false;
  waking = false;
  if (!done) show(el('h1', 'Je n’arrive pas à me réveiller'), el('p', 'Vérifie ta connexion internet, puis réessaie.'), button('Réessayer', () => go(step, given)));
  return done;
}

// ---- Camera ----
let lock = null;
async function openCamera() {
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
  if (document.hidden) { if (stream) { closeCamera(); run++; } } else { stayOn(); W.link?.wake?.(); if (!video.hidden || step === 'join' || waking) draw(); }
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
    await wait(Math.max(30, ms / 20 - (performance.now() - start - t)));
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
const aim = { yaw: 0, pit: 0, on: false }, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
addEventListener('deviceorientation', e => {
  if (e.alpha == null || e.beta == null) return;
  const k = Math.PI / 180, a = e.alpha * k, b = e.beta * k, c = e.gamma * k;
  const x = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c)), y = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c)), z = -Math.cos(b) * Math.cos(c);
  Object.assign(aim, { yaw: Math.atan2(x, y), pit: Math.asin(Math.max(-1, Math.min(1, z))), on: true });
});
function onScreen(at, [px, py, side], w, h) {
  const X = $('stage').clientWidth, Y = $('stage').clientHeight, k = Math.max(X / w, Y / h);
  return { x: X / 2 + (px + at.x * side - w / 2) * k, y: Y / 2 + (py + at.y * side - h / 2) * k };
}
const sizes = () => { const X = $('stage').clientWidth, Y = $('stage').clientHeight; return { X, Y, f: Math.max(X, Y) * .8 }; };
const toSky = (p, from) => { const { X, Y, f } = sizes(); return { az: from.yaw + Math.atan((p.x - X / 2) / f), up: from.pit + Math.atan((Y / 2 - p.y) / f) }; };
function toScreen(o) { const { X, Y, f } = sizes(), d = wrap(o.az - aim.yaw); return Math.abs(d) > 1.2 ? null : { x: X / 2 + f * Math.tan(d), y: Y / 2 - f * Math.tan(o.up - aim.pit) }; }

// The things of the spot in view float around it and follow it
function floating(onTouch) {
  const now = run, air = $('air'), begin = performance.now(), s = { id: null, last: 0, sky: null, at: null, nodes: [] };
  const fill = () => {
    s.nodes = W.things.filter(t => t.spot === s.id).slice(-SHOWN).reverse().map(t => { const n = el('button.thing', { onclick: () => onTouch(t) }, el('b', t.kind), el('span', t.from)); n.setAttribute('aria-label', `${KINDS[t.kind]} de ${t.from}`); return n; });
    air.replaceChildren(...s.nodes);
  };
  (function frame(at) {
    if (now !== run) return;
    const t = calm ? 0 : (at - begin) / 1000;
    if (s.id && at - s.last > (aim.on ? 4000 : 1500)) { s.id = null; fill(); }
    const p = s.id && (aim.on ? toScreen(s.sky) : s.at);
    s.nodes.forEach((n, i) => {
      n.style.visibility = p ? 'visible' : 'hidden';
      if (!p) return;
      const many = s.nodes.length, wide = Math.min(3, many - i + i % 3), half = (Math.min(3, many) - 1) * 48 + 46, { X, Y } = sizes(); // rows of three, the newest first, always inside the screen
      const x = Math.max(half, Math.min(X - half, p.x)) + (i % 3 - (wide - 1) / 2) * 96, y = Math.max(60, Math.min(Y - (many > 3 ? 150 : 60), p.y)) + Math.floor(i / 3) * 96;
      n.style.transform = `translate(${x.toFixed(1)}px,${(y + Math.sin(t * 2 + i * 1.8) * 6).toFixed(1)}px)`;
    });
    requestAnimationFrame(frame);
  })(begin);
  return {
    fill,
    see(id, at, from, sure) {
      if (s.id !== id && !sure) return;
      const sky = toSky(at, from), first = s.id !== id;
      s.at = first ? at : { x: s.at.x + (at.x - s.at.x) * .4, y: s.at.y + (at.y - s.at.y) * .4 };
      s.sky = first || Math.abs(wrap(sky.az - s.sky.az)) > .2 ? sky : { az: s.sky.az + wrap(sky.az - s.sky.az) * .35, up: s.sky.up + (sky.up - s.sky.up) * .35 };
      s.last = performance.now();
      if (first) { s.id = id; fill(); navigator.vibrate?.(60); }
    },
  };
}

// ---- The shared world. The phone that holds the room is the only one that decides what is in it ----
const words = (x, most) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '';
const proper = t => { // what comes from another phone is never trusted as it is
  const id = words(t?.id, 24), text = words(t?.text, TEXT), from = words(t?.from, NAME), by = words(t?.by, 24), spot = words(t?.spot, 24);
  const to = Array.isArray(t?.to) ? t.to.slice(0, 40).map(x => words(x, 24)).filter(Boolean) : []; // empty: for everyone
  return id && from && by && Object.hasOwn(KINDS, t.kind) && W.spots.some(s => s.id === spot) ? { id, text, from, by, spot, to, kind: t.kind } : null;
};
const sees = (t, who) => !t.to?.length || t.by === who || t.to.includes(who);
const nameOf = id => W.people.find(p => p.id === id)?.name ?? '?', here = () => W.people.filter(p => p.here).map(p => p.name).join(', ');
const FULL = 'La pièce est pleine : enlève d’abord quelque chose.';
let changed = () => {}; // what the screen does when the world changes
function news(before) {
  for (const t of W.things) if (!before.has(t.id) && t.by !== P.me) say(`${t.from} a laissé ${KINDS[t.kind]} : ${W.spots.find(s => s.id === t.spot)?.name ?? ''}`, 5000);
  changed();
}
function hold() { // on the phone that has the room
  const ids = new Map(), R = P.room, keys = R.keys ??= {}, known = R.known ??= {}; // everyone who came once, so that something can be left for someone who is out
  known[P.me] = P.name;
  const own = () => { W.things = R.things.filter(t => sees(t, P.me)); };
  Object.assign(W, { spots: R.spots, rest: R.rest, host: P.name, rev: R.rev });
  own();
  stayOn();
  const list = () => { const now = new Set([P.me, ...ids.values()]); W.people = Object.entries(known).map(([id, name]) => ({ id, name, here: now.has(id), holds: id === P.me })); };
  const people = () => { list(); W.link.all({ t: 'people', people: W.people }); changed(); };
  const give = c => W.link.send(c, { t: 'things', things: R.things.filter(t => sees(t, ids.get(c))) }); // each phone only gets what is for it
  const put = things => { const before = new Set(W.things.map(t => t.id)); R.things = things; own(); save(); for (const c of W.link.guests) if (ids.has(c)) give(c); news(before); };
  W.link = Link.host(R.id, {
    state(s) { W.state = s; changed(); },
    gone(c) { ids.delete(c); people(); },
    data(c, m) {
      if (m?.t === 'hello') {
        const id = words(m.me, 24), key = words(m.key, 24), name = words(m.name, NAME);
        if (ids.has(c) || !id || !key || !name || id === P.me || (!known[id] && Object.keys(known).length >= 40)) return;
        if ((keys[id] ??= key) !== key) return; // someone else's name
        ids.set(c, id);
        known[id] = name;
        save();
        W.link.send(c, { t: 'room', rev: R.rev, host: P.name, total: R.spots.length });
        if (m.rev !== R.rev) {
          for (const { id, name, views, marks, centres } of R.spots) W.link.send(c, { t: 'spot', rev: R.rev, spot: { id, name, views, marks, centres } }); // never the picture
          W.link.send(c, { t: 'rest', rev: R.rev, rest: R.rest });
        }
        people();
        give(c);
      } else if (m?.t === 'leave') {
        const by = ids.get(c), t = by && proper({ ...m.thing, by, from: known[by] }); // who it is from is known here, not asked
        const fresh = t && !R.things.some(x => x.id === t.id);
        if (fresh && R.things.length >= THINGS) W.link.send(c, { t: 'full', id: t.id }); else if (fresh) put([...R.things, t]); else if (by) give(c);
      } else if (m?.t === 'take' && ids.has(c)) put(R.things.filter(t => !(t.id === m.id && t.by === ids.get(c))));
    },
  });
  W.leave = t => { if (R.things.length >= THINGS) return false; put([...R.things, t]); return true; };
  W.take = t => { put(R.things.filter(x => x.id !== t.id)); return true; };
  list();
}
function enter() { // on the others
  let coming = null;
  const hello = () => { if (W.state === 'open' && !coming && !W.met) { W.link.send({ t: 'hello', me: P.me, key: P.key, name: P.name, rev: W.rev }); setTimeout(hello, 1500); } };
  W.link = Link.join(guest, {
    state(s) { W.state = s; if (s !== 'open') { W.met = false; coming = null; } changed(); },
    open() { hello(); },
    data(m) {
      if (m?.t === 'room') {
        W.met = true; W.host = words(m.host, NAME); W.total = m.total;
        if (m.rev !== W.rev) { coming = { rev: m.rev, spots: [] }; W.got = 0; }
        for (const w of P.waiting) if (w.room === guest) W.link.send({ t: 'leave', thing: w.thing });
      } else if (m?.t === 'spot' && coming) { coming.spots.push({ ...m.spot, name: words(m.spot.name, 28) }); W.got = coming.spots.length; }
      else if (m?.t === 'rest' && coming) { Object.assign(W, { spots: coming.spots, rest: m.rest, rev: coming.rev, trained: false }); coming = null; }
      else if (m?.t === 'things' && Array.isArray(m.things)) {
        const before = new Set(W.things.map(t => t.id)), first = !W.seen;
        W.things = m.things.map(proper).filter(Boolean);
        P.waiting = P.waiting.filter(w => !W.things.some(x => x.id === w.thing.id));
        save();
        W.seen = true;
        return first ? changed() : news(before);
      } else if (m?.t === 'full') {
        P.waiting = P.waiting.filter(w => w.thing.id !== m.id);
        save();
        say(FULL, 6000);
      } else if (m?.t === 'people' && Array.isArray(m.people)) W.people = m.people.slice(0, 60).map(p => ({ id: words(p?.id, 24), name: words(p?.name, NAME), here: !!p?.here, holds: !!p?.holds }));
      changed();
    },
  });
  W.leave = t => { P.waiting = [...P.waiting, { room: guest, thing: t }].slice(-30); save(); W.link.send({ t: 'leave', thing: t }); return true; };
  W.take = t => W.link.send({ t: 'take', id: t.id });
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
    if (guest) return askName('On t’invite dans une pièce', 'Entre, vise les endroits de la pièce avec ton téléphone, et laisse quelque chose aux autres.', 'Entrer', () => go('camera', { next: 'join' }));
    const R = P.room;
    if (R?.rest.length) return show(el('h1', 'Ta pièce est prête'), el('p', `${R.spots.map(s => s.name).join(', ')}.`), button('Ouvrir la pièce', () => go('camera', { next: 'invite' })), button('Tout recommencer', () => go('wipe'), 'link'));
    askName('Une pièce à nous', 'Filme quelques endroits d’une pièce. Les autres la rejoignent avec leur téléphone, et chacun y laisse des choses pour les autres.', 'Préparer ma pièce', () => {
      P.room ??= { id: code(16), rev: '', spots: [], rest: [], things: [] };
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
    show(el('h1', 'J’ai besoin de tes yeux'), el('p', 'Ton téléphone va demander la permission. Les images restent dans ton téléphone.'), button('Ouvrir la caméra', async e => {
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
    show(el('h1', name), el('p', 'Mets-le dans le carré, puis filme pendant sept secondes.'), button('Filmer', async () => {
      const bar = el('i'), title = el('h1', ''), now = run;
      show(title, el('div.bar', bar));
      const got = await collect(FILM, t => { bar.style.width = t * 100 + '%'; title.textContent = t < .25 ? 'Ne bouge pas…' : t < .5 ? 'Recule d’un pas' : t < .75 ? 'Un pas à gauche' : 'Un pas à droite'; });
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
    show(el('h1', s.name), el('p', 'Oublier cet endroit ?'), el('div.two', button('Garder', () => go('kept'), ''), button('Oublier', () => { P.room.spots = P.room.spots.filter(x => x !== s); go(P.room.spots.length ? 'kept' : 'teach'); })));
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
      go('invite');
    }));
  },
  invite() {
    stage();
    if (!W.link) hold();
    const box = el('div', { id: 'qr' }), who = el('p.soft'), url = address(), qr = qrcode(0, 'M');
    qr.addData(url); qr.make(); box.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
    const share = button('Envoyer le lien', async () => { try { if (navigator.share) await navigator.share({ title: 'Une pièce à nous', url }); else { await navigator.clipboard.writeText(url); share.textContent = 'Lien copié'; } } catch { /* closed without sending */ } }, '');
    show(el('h1', 'Invite les autres'), el('p', 'Ils scannent ce code avec leur téléphone. Garde cette page ouverte : c’est ton téléphone qui tient la pièce.'), box, who, el('div.two', share, button('Entrer dans la pièce', () => go('world'))));
    changed = () => { who.textContent = W.state !== 'open' ? 'Je prépare l’invitation…' : W.link.guests.length ? `Dans la pièce : ${here()}` : 'Personne d’autre pour l’instant.'; };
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
      text.textContent = W.state === 'absent' ? 'La pièce est fermée. L’autre téléphone doit garder la page ouverte.' : ['', 'open'].includes(W.state) ? 'Quelques secondes.' : 'La connexion est difficile, je réessaie.';
      bar.style.width = (W.total ? 100 * (W.got ?? 0) / W.total : 3) + '%';
      if (W.spots.length) go('world');
    };
    changed();
  },
  async world() {
    stage('world');
    if (!await awake()) return;
    if (!stream) return show(el('h1', 'La pièce'), el('p', 'Rallume la caméra pour continuer.'));
    if (!W.trained) { train(); W.trained = true; }
    const now = run, air = floating(t => go('open', { thing: t })), who = $('who'), names = W.spots.map(s => s.name).join(', ');
    let spot = null, last = 0, painted = '';
    const waiting = k => k > 0 && el('p.soft', k > 1 ? `${k} choses partiront dès que la pièce répond.` : 'Ce que tu as laissé partira dès que la pièce répond.');
    const paint = () => {
      const s = W.spots.find(x => x.id === spot), n = W.things.filter(t => t.spot === spot).length, late = guest ? P.waiting.filter(w => w.room === guest).length : 0, key = `${spot} ${n} ${W.things.length} ${late}`;
      who.replaceChildren(el('span', W.state !== 'open' && (guest || !W.link.guests.length) ? 'Connexion perdue, je réessaie…' : here()));
      if (key === painted) return;
      painted = key;
      if (s) show(el('h1', s.name), el('p', n ? 'Touche ce qui flotte pour l’ouvrir.' : 'Rien ici pour l’instant.'), waiting(late), button('Laisser quelque chose', () => go('leave', { spot: s.id })), n > SHOWN && button(`Voir les ${n}`, () => go('all', { spot: s.id }), ''));
      else show(el('h1', 'Promène-toi'), el('p', `Vise un de ces endroits : ${names}.`), waiting(late), W.things.length > 0 && el('p.soft', `${W.things.length} chose${W.things.length > 1 ? 's' : ''} dans la pièce.`), !guest && button('Inviter quelqu’un', () => go('invite'), 'link'), button('Détails du test', () => go('test'), 'link'));
    };
    changed = () => { if (now !== run) return; if (!W.trained) return go('world'); air.fill(); paint(); };
    paint();
    watch(({ id, at, sure, aim: from }) => {
      if (id && at) air.see(id, at, from, sure);
      if (sure) { spot = sure; last = performance.now(); } else if (spot && id !== spot && performance.now() - last > 3500) spot = null;
      paint();
    });
  },
  leave({ spot, to = [] }) {
    stage();
    let kind = '💬';
    const area = el('textarea', { rows: 2, maxLength: TEXT, placeholder: 'Ton message' }), name = W.spots.find(s => s.id === spot)?.name;
    area.setAttribute('aria-label', 'Ton message');
    const kinds = Object.keys(KINDS).map(k => { const b = el('button', { onclick: () => { kind = k; sync(); } }, k); b.setAttribute('aria-label', KINDS[k]); return b; });
    const others = W.people.filter(p => p.id !== P.me), chosen = new Set(to), holder = others.find(p => p.holds), note = el('p.soft'), all = el('button', { onclick: () => { chosen.clear(); sync(); } }, 'Tout le monde');
    const each = others.map(p => [p, el('button', { onclick: () => { if (!chosen.delete(p.id)) chosen.add(p.id); sync(); } }, p.name)]);
    const put = button('Laisser ici', () => { const put = W.leave({ id: code(12), spot, kind, text: words(area.value, TEXT), from: P.name, by: P.me, to: [...chosen] }); go('world'); if (!put) say(FULL, 6000); });
    const sync = () => { note.textContent = holder && chosen.size && !chosen.has(holder.id) ? `${holder.name} ne le verra pas à l’écran, mais son téléphone le garde : c’est lui qui tient la pièce.` : ''; kinds.forEach(b => b.setAttribute('aria-pressed', b.textContent === kind)); all.setAttribute('aria-pressed', !chosen.size); each.forEach(([p, b]) => b.setAttribute('aria-pressed', chosen.has(p.id))); put.disabled = ['💬', '🎤'].includes(kind) && !area.value.trim(); area.placeholder = kind === '🎤' ? 'Ton défi : chante une chanson…' : 'Ton message'; };
    area.oninput = sync;
    show(el('h1', name), el('div.kinds', ...kinds), area, others.length > 0 && el('p.soft', 'Qui peut le voir ?'), others.length > 0 && el('div.chips.whom', all, ...each.map(x => x[1])), note, put, button('Retour', () => go('world'), 'link'));
    sync();
    changed = () => {};
  },
  all({ spot }) {
    stage();
    show(el('h1', W.spots.find(s => s.id === spot)?.name), el('div.help', ...W.things.filter(t => t.spot === spot).reverse().map(t => button(`${t.kind} ${t.from}${t.text ? ' : ' + t.text.slice(0, 40) : ''}`, () => go('open', { thing: t }), ''))), button('Retour', () => go('world'), 'link'));
    changed = () => {};
  },
  open({ thing: t }) {
    stage();
    const own = t.by === P.me;
    show(el('h1', `${t.kind} ${own ? 'De toi' : 'De ' + t.from}`), el('p.said', t.text || `${t.from} a laissé ${KINDS[t.kind]}.`), t.to?.length > 0 && el('p.soft', own ? `Pour ${t.to.map(nameOf).join(', ')} seulement.` : 'Tout le monde ne le voit pas.'), button('Répondre ici', () => go('leave', { spot: t.spot, to: t.to?.length && !own ? [t.by] : [] })), (own || !guest) && button('Enlever', () => { if (W.take(t)) go('world'); else say('Connexion perdue : réessaie dans un instant.', 4000); }, ''), button('Retour', () => go('world'), 'link'));
    changed = () => {};
  },
  test() {
    stage();
    show(el('h1', 'Détails du test'), el('p', `Un regard prend ${Math.round(speed)} millisecondes. ${W.spots.length} endroits. ${W.people.filter(p => p.here).length} dans la pièce. ${aim.on ? 'Mouvement du téléphone : oui.' : 'Mouvement du téléphone : non.'}`), el('p.soft', navigator.userAgent), button('Retour', () => go('world')));
    changed = () => {};
  },
};
addEventListener('hashchange', () => location.reload());
save();
if (window.Peer && window.qrcode) draw(); else { stage(); show(el('h1', 'Je n’arrive pas à me connecter'), el('p', 'Vérifie ta connexion internet, puis réessaie.'), button('Réessayer', () => location.reload())); }
}
