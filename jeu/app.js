{
const KEY = 'jeu-1', WHAT = 34, CRY = 40, NAME = 24, PLACE = 24, PIC = 260000, VOICE = 150000, CROWD = 300;
const THEMES = { moutarde: '#ffc917', grenadine: '#ff5d5d', menthe: '#4fd6a2', nuit: '#2a1d5c' };
const JABS = ['Raté. Revanche ?', 'Même pas proche', 'Encore, je m’ennuie', 'Viens me le dire en face'], BACK = ['J’arrive', 'Profites-en, ça fond', 'Lève les yeux'];
const FIRST = ['Boulette', 'Sirop', 'Cornet', 'Mayo', 'Gaufre', 'Pèket', 'Sanglier', 'Croquette', 'Lacquemant', 'Andalouse', 'Fricadelle', 'Moutarde'], LAST = ['Suprême', 'Terrible', 'Cosmique', 'Fragile', 'Toxique', 'Magnétique', 'Tragique', 'Atomique', 'Nostalgique', 'Héroïque', 'Illégitime', 'Diplomatique'];

const $ = id => document.getElementById(id), page = $('page'), toast = $('toast').firstElementChild;
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const any = list => list[Math.floor(Math.random() * list.length)], nick = () => `${any(FIRST)} ${any(LAST)}`;
const words = (x, most) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '';
const invited = /^#r=([a-z0-9]{16})$/.exec(location.hash)?.[1] ?? null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
// me: this phone, known to all. key: proves it. room: the evening, only on the phone that opened it
const P = { me: code(10), key: code(16), name: '', room: null, best: {}, maker: false, ...read() };
if ('learnt' in P) { delete P.learnt; P.best = {}; } // the points were counted in another way before the 31st of December
if (location.hash === '#atelier') P.maker = true; // the maker of games: only for whoever knows this address
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { say('Ton téléphone refuse de garder la partie. Ne ferme pas cette page.', 5000); } };
const guest = invited && invited !== P.room?.id ? invited : null;

// What this phone knows of the evening
const W = { link: null, state: '', place: '', theme: 'moutarde', game: null, taunt: {}, rev: 0, champ: null, rank: [], here: 0, live: [], act: () => {}, jab: null, tried: null, result: null };

function el(what, ...rest) {
  const [name, ...classes] = what.split('.'), node = document.createElement(name);
  if (classes.length) node.className = classes.join(' ');
  if (name === 'button') node.type = 'button';
  for (const r of rest) if (r?.constructor === Object) Object.assign(node, r); else if (r != null && r !== false) node.append(typeof r === 'string' ? r.replace(/ (?=[!?:»])/g, '\u00a0').replace(/« /g, '«\u00a0') : r);
  return node;
}
const button = (text, onclick, kind = '') => el(kind ? 'button.' + kind : 'button', { onclick }, text);
const press = (node, on) => { node.setAttribute('aria-pressed', on); return node; };
const chips = (list, now, pick) => { const box = el('div.chips'); const paint = v => box.replaceChildren(...list.map(([id, text]) => press(button(text, () => { paint(id); pick(id); }), id === v))); paint(now); return box; };
const field = (text, more) => el('label', text, el('input', { type: 'text', autocomplete: 'off', ...more }));
const crown = () => hero({ art: 'couronne' });
let fade = 0;
function say(text, ms = 3500) { toast.textContent = text; clearTimeout(fade); fade = setTimeout(() => { toast.textContent = ''; }, ms); }

let step = 'home', given = {}, run = 0, changed = () => {};
function go(next, more = {}) { run++; step = next; given = more; changed = () => {}; save(); screens[next](more); scrollTo(0, 0); }
const show = (...nodes) => page.replaceChildren(...nodes.filter(Boolean));
const theme = t => { document.body.dataset.theme = Object.hasOwn(THEMES, t) ? t : 'moutarde'; };

// ---- The rules. Only the phone that opened the evening decides ----
const melted = c => c.by ? c.score * Math.max(.35, 1 - (Date.now() - c.at) / 60000 * .04) : c.score; // a champion loses 4 % a minute: nobody sits there all night
const clean = g => { // what comes from another phone is never trusted as it is
  const what = words(g?.what, WHAT), M = Object.hasOwn(Games.MOVES, g?.move) ? Games.MOVES[g.move] : null;
  if (!M || !what || !M.verbs.includes(g.verb)) return null;
  const pic = typeof g.pic === 'string' && g.pic.length < PIC && /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(g.pic) ? g.pic : '';
  return { move: g.move, verb: g.verb, what, cry: words(g.cry, CRY), art: typeof g.art === 'string' && Art.has(g.art) ? g.art : Games.DEFAULT[g.move], pic };
};
const start = game => ({ game, taunt: {}, champ: { by: '', name: 'La maison', score: Games.MOVES[game.move].house, at: Date.now() } });

function hold() {
  const R = P.room, ids = new Map(), plays = new Map(), last = new Map(); // ids: who is behind each connection. plays: who is playing now. last: when each one last played
  R.known[P.me] = { name: P.name, key: P.key };
  R.base ??= R.game; // the game without the head of the champion
  if (R.champ.by) R.champ.at0 = Date.now(); // the hours when the page was closed do not count
  let rev = 1;
  const nameOf = id => R.known[id]?.name ?? '';
  const each = f => { for (const c of W.link.guests) if (ids.has(c)) f(c, ids.get(c)); };
  const to = (id, m) => { if (id === P.me) hear(m); else each((c, who) => { if (who === id) W.link.send(c, m); }); };
  const all = m => { each(c => W.link.send(c, m)); hear(m); };
  const gameNow = () => ({ t: 'game', rev, game: R.game, taunt: R.taunt });
  const reign = id => (R.reign[id] ?? 0) + (R.champ.by === id ? Date.now() - R.champ.at0 : 0);
  const state = () => ({ t: 'state', place: R.place, theme: R.theme, here: new Set([P.me, ...ids.values()]).size, champ: { by: R.champ.by, name: R.champ.name, score: R.champ.score, ago: Date.now() - R.champ.at },
    rank: Object.keys(R.known).map(id => ({ id, name: nameOf(id), ms: reign(id) })).filter(r => r.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 8), live: [...plays].map(([id, p]) => ({ id, name: nameOf(id), score: p.score })) });
  const rest = () => { if (R.champ.by) { R.reign[R.champ.by] = reign(R.champ.by); R.champ.at0 = Date.now(); } };
  const tell = () => { rest(); save(); all(state()); };
  let slow = 0;
  const soon = () => { slow ||= setTimeout(() => { slow = 0; all(state()); }, 600); };

  function act(by, m) {
    const now = Date.now(), p = plays.get(by), king = R.champ.by === by;
    if (m.t === 'start') { plays.set(by, { at: now, score: 0, rev, sauces: 2 }); last.set(by, now); tell(); if (R.champ.by && !king) to(R.champ.by, { t: 'try', id: by, name: nameOf(by) }); }
    else if (m.t === 'live' && p) { p.score = +m.score || 0; soon(); }
    else if (m.t === 'quit' && p) { plays.delete(by); tell(); }
    else if (m.t === 'end' && p) {
      plays.delete(by); last.set(by, now);
      const time = (now - p.at) / 1000, score = Math.max(0, Math.min(+m.score || 0, Games.MOVES[R.game.move].unit ? time + 1 : time * 2)), need = melted(R.champ), old = R.champ; // nobody lasts longer than the time that has passed
      if (p.rev !== rev) { to(by, { t: 'result', kind: 'stale', score }); return tell(); }
      if (score > need || (king && score > R.champ.score)) {
        rest();
        if (!king) { R.taunt = {}; R.game = R.base; }
        R.champ = { by, name: nameOf(by), score, at: now, at0: now };
        if (!king) { all(gameNow()); if (old.by) to(old.by, { t: 'fallen', name: nameOf(by), id: by, score }); }
        to(by, { t: 'result', kind: king ? 'kept' : 'won', score, need });
      } else { to(by, { t: 'result', kind: 'lost', score, need }); if (old.by && !king) to(old.by, { t: 'missed', id: by, name: nameOf(by), score }); }
      tell();
    }
    else if (m.t === 'sauce' && king) { const v = plays.get(m.to); if (v && m.to !== by && v.sauces-- > 0) to(m.to, { t: 'splat' }); }
    else if (m.t === 'jab' && Object.hasOwn(R.known, m.to) && m.to !== by && (king ? now - (last.get(m.to) ?? 0) < 300000 : R.champ.by === m.to && now - (last.get(by) ?? 0) < 300000)) { const line = (king ? JABS : BACK)[m.n]; if (line) to(m.to, { t: 'jab', id: by, name: nameOf(by), line, king }); }
    else if (m.t === 'face' && king) { // the others now play with the head of the champion
      const game = clean({ ...R.base, what: nameOf(by), pic: m.pic });
      if (!game?.pic) return;
      R.game = game; rev++;
      for (const x of plays.values()) if (x.rev === rev - 1) x.rev = rev;
      all(gameNow()); tell();
    }
    else if (m.t === 'taunt' && king) { R.taunt = { text: words(m.text, CRY), voice: typeof m.voice === 'string' && m.voice.length < VOICE && /^[\w+/=]*$/.test(m.voice) ? m.voice : '' }; rev++; for (const x of plays.values()) if (x.rev === rev - 1) x.rev = rev; all(gameNow()); tell(); }
    else if (m.t === 'game') {
      const game = clean(m.game), score = +m.score || 0;
      if (!game) return;
      if (!king) return to(by, { t: 'late', name: R.champ.name });
      rest(); R.game = R.base = game; rev++; R.champ = { ...R.champ, score: Math.min(score, 600), at: now, at0: now };
      all(gameNow()); tell();
    }
  }
  W.act = m => { act(P.me, m); return true; };
  W.reset = () => { rest(); Object.assign(R, start(R.first)); R.base = R.game; rev++; all(gameNow()); tell(); };
  hear(gameNow());
  W.link = Link.host(R.id, {
    state(s) { W.state = s; changed(); },
    gone(c) { const id = ids.get(c); ids.delete(c); if (id && ![...ids.values()].includes(id)) setTimeout(() => { if (![...ids.values()].includes(id) && plays.delete(id)) tell(); }, 25000); tell(); },
    data(c, m) {
      const by = ids.get(c);
      if (m?.t === 'hello') {
        const id = words(m.me, 24), key = words(m.key, 24), name = words(m.name, NAME);
        if (by || !id || !key || !name || id === P.me || ['__proto__', 'constructor'].includes(id)) return;
        const was = Object.hasOwn(R.known, id) ? R.known[id] : null;
        if (was ? was.key !== key : Object.keys(R.known).length >= CROWD) return W.link.send(c, { t: 'no' });
        R.known[id] = { name, key };
        if (R.champ.by === id) R.champ.name = name;
        ids.set(c, id);
        W.link.send(c, gameNow());
        tell();
      } else if (by && m && typeof m === 'object') act(by, m);
    },
  });
  hear(state());
}

function enter() {
  const later = []; // what could not leave because the line was cut
  W.act = m => { if (W.link.send(m)) return true; if (m.t === 'end') later.push(m); return false; };
  W.link = Link.join(guest, {
    state(s) { W.state = s; changed(); },
    open() { W.link.send({ t: 'hello', me: P.me, key: P.key, name: P.name }); for (const m of later.splice(0)) W.link.send(m); },
    data: hear,
  });
}

// What the phone that decides says to this one
function hear(m) {
  if (!m || typeof m !== 'object') return;
  const playing = !$('play').hidden;
  if (m.t === 'state' && m.champ) {
    W.place = words(m.place, PLACE); W.theme = m.theme; theme(m.theme); W.here = +m.here || 1;
    W.champ = { by: words(m.champ.by, 24), name: words(m.champ.name, NAME), score: +m.champ.score || 0, at: Date.now() - (+m.champ.ago || 0) };
    W.rank = (Array.isArray(m.rank) ? m.rank : []).slice(0, 8).map(r => ({ id: words(r?.id, 24), name: words(r?.name, NAME), ms: +r?.ms || 0 }));
    W.live = (Array.isArray(m.live) ? m.live : []).slice(0, 30).map(r => ({ id: words(r?.id, 24), name: words(r?.name, NAME), score: +r?.score || 0 }));
  } else if (m.t === 'game') { const g = clean(m.game); if (g) { W.game = g; W.rev = m.rev; W.taunt = { text: words(m.taunt?.text, CRY), voice: typeof m.taunt?.voice === 'string' && m.taunt.voice.length < VOICE ? m.taunt.voice : '' }; } }
  else if (m.t === 'splat') Play.splat();
  else if (m.t === 'try' && !playing) { navigator.vibrate?.([200, 80, 200]); Play.noise('jump'); say(`${words(m.name, NAME)} essaie de te battre. Regarde autour de toi.`, 5000); }
  else if (m.t === 'missed') { W.tried = { id: words(m.id, 24), name: words(m.name, NAME), score: +m.score || 0 }; }
  else if (m.t === 'jab') { W.jab = { id: words(m.id, 24), name: words(m.name, NAME), line: words(m.line, 60), king: !!m.king }; navigator.vibrate?.([60, 60, 60]); if (playing || step !== 'throne') say(`${W.jab.name} : ${W.jab.line}`, 5000); }
  else if (m.t === 'fallen') { W.tried = null; navigator.vibrate?.([400, 100, 400]); Play.noise('lose'); say(`${words(m.name, NAME)} t’a pris la couronne avec ${Games.shown(W.game.move, +m.score || 0)}.`, 6000); }
  else if (m.t === 'late') { say(`Trop tard : ${words(m.name, NAME)} t’a pris la couronne.`, 5000); if (step !== 'throne' && !playing) go('throne'); }
  else if (m.t === 'no') { W.state = 'full'; }
  else if (m.t === 'result') { W.result = { kind: m.kind, score: +m.score || 0, need: +m.need || 0 }; W.settle?.(); }
  changed();
}

// ---- Screens ----
const time = ms => { const s = Math.floor(ms / 1000), n = Math.floor(s / 60); return n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')}` : n ? `${n} min ${String(s % 60).padStart(2, '0')}` : `${s} s`; };
const heroes = new Map();
function hero(game) { // the sticker of a game, drawn once
  const key = game.pic || game.art, box = el('canvas', { width: 340, height: 340 });
  if (!heroes.has(key)) { if (heroes.size > 20) heroes.clear(); heroes.set(key, Play.pictures(game).then(p => p.pic)); }
  heroes.get(key).then(p => box.getContext('2d').drawImage(p, 0, 0), () => {});
  box.setAttribute('aria-hidden', 'true');
  return box;
}
const fitted = text => { const n = Math.max(...text.split(/[\s-]/).map(w => w.length)); return el('h1', { style: `font-size:min(84px,16vw,${(150 / n).toFixed(1)}vw,${Math.round(840 / n)}px)` }, text); }; // the longest word always fits on one line
const poster = game => el('div.poster', fitted(Games.title(game)), hero(game));
const isKing = () => W.champ?.by === P.me;
const inside = () => !!P.room || !!guest;

async function attempt(game, mode, more = {}) { // the touch comes first: an iPhone wants it for the camera and the movement
  const now = ++run;
  changed = () => {};
  const camera = await Play.open();
  if (now !== run) return;
  if (!camera) { say('Tu joues avec ta tête : j’ai besoin de la caméra. Autorise-la, puis réessaie.', 6000); return go(step, given); }
  const real = mode === 'real';
  let begun = false;
  const score = await Play.run(game, { goal: real ? () => melted(W.champ) : null, onScore: s => real && W.act({ t: 'live', score: s }), onStart: () => { begun = true; if (real) { W.result = null; W.act({ t: 'start' }); } } });
  if (now !== run) return;
  if (score === null) { if (real && begun) W.act({ t: 'quit' }); return go(more.back ?? (inside() ? 'throne' : 'home'), more.given); }
  const id = Games.title(game), record = !(P.best[id] >= score);
  if (record) P.best = { ...Object.fromEntries(Object.entries(P.best).slice(-40)), [id]: score };
  if (mode === 'example') return go('publish', { ...more.given, back: more.back, game, score });
  if (!real) return go('trained', { game, score, record });
  const sent = W.act({ t: 'end', score });
  if (!W.result) { show(el('h1.mid', sent ? 'On compte…' : 'Connexion perdue. Ton score part dès qu’elle revient.')); await Promise.race([new Promise(r => { W.settle = r; }), new Promise(r => setTimeout(r, 25000))]); W.settle = null; }
  if (now === run) go('result', { score });
}

const screens = {
  home() {
    theme(guest ? W.theme : P.room?.theme);
    const name = el('input', { type: 'text', id: 'name', maxLength: NAME, value: P.name || nick(), autocomplete: 'off' });
    const as = next => () => { P.name = words(name.value, NAME) || nick(); next(); };
    show(el('div.poster', el('h1', 'Un jeu idiot'), crown()), el('p', 'Tu joues avec ta tête, devant l’écran. Le meilleur prend la couronne, et tout le bar joue avec sa tête à lui.'),
      el('div.with', el('label', 'Ton nom ce soir', name), button('Un autre', () => { name.value = nick(); })),
      guest ? button('Entrer', as(() => { enter(); go('throne'); }), 'go') : button(P.room ? 'Rouvrir la partie' : 'Ouvrir une partie', as(() => { if (P.room) { hold(); go('throne'); } else go('open'); }), 'go'),
      button('Essayer les jeux', as(() => go('train'))),
      el('div.foot', P.room && !guest && button('Tout effacer', () => { if (confirm('Effacer cette partie et son classement ?')) { P.room = null; go('home'); } }, 'link')));
  },
  train() { // alone, for nothing
    show(el('h1.mid', 'Lequel ?'), el('p', 'Tout se joue avec ta tête. Tu ne touches jamais l’écran.'), el('div.cards', ...Games.HOUSE.map(g => el('button', { onclick: () => attempt(g, 'train') }, hero(g), Games.title(g), el('small', Games.MOVES[g.move].name)))), el('div.foot', button('Retour', () => go('home'), 'link')));
  },
  trained({ game, score, record }) {
    show(el('h1', Games.shown(game.move, score)), el('p', Games.MOVES[game.move].count[Math.floor(score) > 1 ? 1 : 0]), el('p', record ? 'C’est ton meilleur score.' : `Ton meilleur : ${Games.shown(game.move, P.best[Games.title(game)])}.`), hero(game), button('Encore', () => attempt(game, 'train'), 'go'), button('Un autre jeu', () => go('train')), el('div.foot', button('Accueil', () => go('home'), 'link')));
  },
  open({ place = '', color = 'moutarde', game = Games.HOUSE[0] } = {}) {
    theme(color);
    const now = { place, color, game }, name = field('Le lieu ou la bande', { id: 'place', maxLength: PLACE, value: place, placeholder: 'Chez Marcel' }), box = el('div.themes'), first = el('div');
    name.lastChild.oninput = e => { now.place = e.target.value; };
    const paint = () => { theme(now.color); box.replaceChildren(...Object.entries(THEMES).map(([id, c]) => { const b = press(button('', () => { now.color = id; paint(); }), id === now.color); b.style.setProperty('--c', c); b.setAttribute('aria-label', id); return b; })); };
    paint();
    first.append(chips([...Games.HOUSE.map((g, i) => [i, Games.title(g)]), ...(game.own ? [['own', Games.title(game)]] : [])], game.own ? 'own' : Games.HOUSE.indexOf(game), i => { now.game = i === 'own' ? game : Games.HOUSE[i]; }));
    show(el('h1.mid', 'Ta partie'), name, el('div', el('label', 'La couleur'), box), el('label', 'Le premier jeu'), first, P.maker && button('Inventer un jeu', () => go('make', { then: 'open', from: now })),
      button('Ouvrir', () => {
        const { own, ...g } = now.game;
        P.room = { id: code(16), place: words(now.place, PLACE), theme: now.color, first: clean(g), ...start(clean(g)), reign: {}, known: {} };
        hold(); go('invite');
      }, 'go'), el('div.foot', button('Retour', () => go('home'), 'link')));
  },
  invite() {
    const url = `${location.origin}${location.pathname}#r=${P.room?.id ?? guest}`, q = qrcode(0, 'M'), who = el('p');
    q.addData(url); q.make();
    const qr = el('div', { id: 'qr', innerHTML: q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) });
    show(el('h1.mid', 'Fais entrer du monde'), qr, who, button('Envoyer le lien', async () => { try { if (navigator.share) await navigator.share({ url, title: 'Un jeu idiot' }); else { await navigator.clipboard.writeText(url); say('Lien copié'); } } catch { /* closed without sending */ } }), button('Voir la partie', () => go('throne'), 'go'), P.room && el('p.small', 'Garde cette page ouverte : ton téléphone tient la partie.'));
    changed = () => { who.textContent = W.state !== 'open' ? 'Je prépare l’invitation…' : W.here > 1 ? `Vous êtes ${W.here}.` : 'Personne d’autre pour l’instant.'; };
    changed();
  },
  throne() {
    const now = run, box = el('div', { style: 'display:contents' }), score = el('span.big');
    let drawn = '', news = null; // news: rebuilt only when it says something else, or the buttons would slip away under the finger
    show(box);
    const tick = () => { if (now !== run) return; if (W.champ && W.game) score.textContent = Games.shown(W.game.move, melted(W.champ)); setTimeout(tick, 250); };
    changed = () => {
      if (!W.champ || !W.game || W.state === 'full') {
        const lost = { absent: 'La partie est fermée. Son téléphone doit garder la page ouverte.', full: 'Tu ne peux pas entrer : il y a trop de monde, ou ce nom est déjà pris par un autre téléphone.', slow: 'Ça ne passe pas. Mets un des deux téléphones en 4G, l’autre en Wi-Fi.' }[W.state];
        drawn = ''; news = null; return box.replaceChildren(el('h1.mid', lost ? 'Porte fermée' : 'J’entre…'), el('p', lost ?? 'Quelques secondes.'), el('div.foot', button('Accueil', () => location.reload(), 'link')));
      }
      const king = isKing(), others = W.live.filter(p => p.id !== P.me), jab = W.jab, tried = W.tried;
      const key = `${W.rev}/${W.champ.by}/${P.me}`, fresh = JSON.stringify([W.state, jab, tried, king, others.map(p => p.id)]);
      const live = king && others.length ? el('div.live', ...others.slice(0, 4).map(p => el('div.with', el('div', el('strong', p.name), el('br'), 'joue là, maintenant : ', el('b', { id: `at-${p.id}` }, Games.shown(W.game.move, p.score))), button('Lance une sauce', () => { W.act({ t: 'sauce', to: p.id }); say('Splatch'); })))) : null;
      const miss = king && tried ? el('div.live', el('p', `${tried.name} s’est arrêté à ${Games.shown(W.game.move, tried.score)}.`), el('div.chips', ...JABS.map((j, n) => button(j, () => { W.act({ t: 'jab', to: tried.id, n }); W.tried = null; changed(); say('Envoyé'); })))) : null;
      const said = jab ? el('div.live', el('h2', `« ${jab.line} »`), el('p', jab.name), el('div.chips', ...(jab.king && !king ? BACK.map((j, n) => button(j, () => { W.act({ t: 'jab', to: jab.id, n }); W.jab = null; changed(); say('Envoyé'); })) : []), button('Fermer', () => { W.jab = null; changed(); }))) : null;
      const down = W.state !== 'open' && el('p.small', guest ? 'Connexion perdue, je réessaie…' : 'Connexion en cours. Les autres ne peuvent pas encore entrer.');
      if (key !== drawn) { drawn = key; box.replaceChildren(...[el('p.big', { style: 'font-size:22px' }, W.place ? `${W.place}` : 'La partie'), poster(W.game), el('div.king', crown(), el('div', el('strong', king ? 'Toi' : W.champ.name), king ? 'ton score fond' : W.champ.by ? 'son score fond' : 'score à battre'), score), el('div', { id: 'news', style: 'display:contents' }),
        king ? button(W.game.pic ? 'Refaire ma tête' : 'Mets ta tête à sa place', () => go('face', { then: 'king' }), 'go') : button(W.champ.by ? `Bats ${W.champ.name}` : 'Prends la couronne', () => attempt(W.game, 'real'), 'go'),
        king && button(W.taunt.text || W.taunt.voice ? 'Changer ma moquerie' : 'Laisser une moquerie', () => go('taunt')), king && button('Changer le jeu', () => go('pick')), king && button('Rejouer pour remonter mon score', () => attempt(W.game, 'real')), el('div', { id: 'rank' }),
        el('div.foot', button('Inviter', () => go('invite'), 'link'), !guest && W.champ.by && button('Remettre le jeu du début', () => { if (confirm('Retirer ce jeu et ce champion ?')) W.reset(); }, 'link'))].filter(Boolean)); news = null; }
      if (fresh !== news) { news = fresh; $('news').replaceChildren(...[down, said, live, miss].filter(Boolean)); }
      for (const p of others) { const at = $(`at-${p.id}`); if (at) at.textContent = Games.shown(W.game.move, p.score); }
      $('rank').replaceChildren(...(W.rank.length ? [el('h2', 'Temps avec la couronne'), el('ol', ...W.rank.map((r, i) => el('li', el('b', `${i + 1}`), r.id === P.me ? 'Toi' : r.name, el('b', time(r.ms)))))] : [el('p', W.here > 1 ? `Vous êtes ${W.here} ici. Personne n’a encore pris la couronne.` : 'Personne n’a encore pris la couronne.')]));
      score.textContent = Games.shown(W.game.move, melted(W.champ));
    };
    changed(); tick();
  },
  result({ score }) {
    const r = W.result, m = W.game.move, back = button('Voir la partie', () => go('throne'));
    if (!r) return show(el('h1.mid', 'Pas de réponse'), el('p', 'Ton score n’est pas arrivé. Vérifie ta connexion.'), back);
    if (r.kind === 'stale') return show(el('h1.mid', 'Le jeu a changé pendant que tu jouais'), button('Voir le nouveau', () => go('throne'), 'go'));
    if (r.kind === 'kept') return show(el('h1', Games.shown(m, r.score)), el('p', 'Ton score remonte. Tu gardes la couronne.'), button('Voir la partie', () => go('throne'), 'go'));
    if (r.kind === 'won') { Play.noise('win'); return show(el('div.poster', el('h1', 'À toi la couronne'), crown()), el('p', `${Games.shown(m, r.score)}. Il fallait ${Games.shown(m, r.need)}. Maintenant, mets ta tête à sa place : c’est toi que les autres vont devoir ${{ danser: 'suivre', fuir: 'fuir', frotter: 'frotter', caresser: 'bercer', porter: 'porter' }[m]}.`), button('Mets ta tête', () => go('face', { then: 'king' }), 'go'), button('Laisser une moquerie', () => go('taunt')), el('div.foot', button('Garder ce jeu', () => go('throne'), 'link'))); }
    Play.noise('lose');
    setTimeout(() => Play.speak(W.taunt.voice), 1100);
    show(el('h1', Games.shown(m, r.score)), el('p', `Il fallait ${Games.shown(m, r.need)}. ${W.champ.name} garde la couronne.`), W.taunt.text ? el('div.live', el('h2', `« ${W.taunt.text} »`), el('p', W.champ.name)) : null, W.taunt.voice ? button('Réécouter', () => Play.speak(W.taunt.voice)) : null, button('Revanche', () => attempt(W.game, 'real'), 'go'), back);
  },
  pick() { // the champion chooses what everybody plays, and plays it first
    show(el('h1.mid', 'À quoi joue le bar ?'), el('p', 'Tu joues en premier. Ton score sera celui à battre.'), el('div.cards', ...Games.HOUSE.map(g => el('button', { onclick: () => attempt(g, 'example', { back: 'pick' }) }, hero(g), Games.title(g), el('small', Games.MOVES[g.move].name)))), P.maker && button('Inventer un jeu', () => go('make', { then: 'throne' })), el('div.foot', button('Retour', () => go('throne'), 'link')));
  },
  // Making a game: a movement, words, a picture
  make({ then, from, move }) {
    if (!move) return show(el('h1.mid', 'Quel geste ?'), el('div.cards', ...Object.entries(Games.MOVES).map(([id, m]) => el('button', { onclick: () => go('make', { then, from, move: id }) }, hero({ move: id, art: Games.DEFAULT[id] }), m.name))), el('div.foot', button('Retour', () => go(then, from), 'link')));
    const M = Games.MOVES[move], g = given.game ??= { move, verb: M.verbs[0], what: '', cry: '', art: Games.DEFAULT[move], pic: '' }, title = el('h1.mid'), seen = el('div', { style: 'display:grid;justify-items:center' }), next = button(then === 'open' ? 'C’est mon jeu' : 'Joue-le d’abord', () => { const ok = clean(g); if (!ok) return; if (then === 'open') go('open', { ...from, game: { ...ok, own: true } }); else attempt(ok, 'example', { back: 'make', given }); }, 'go');
    const paint = () => { title.textContent = `${g.verb} ${words(g.what, WHAT) || '…'}`; next.disabled = !words(g.what, WHAT); };
    const what = field('Qui, ou quoi ?', { id: 'what', maxLength: WHAT, value: g.what, placeholder: M.hint }), cry = field('Ce qui s’affiche pendant le jeu', { id: 'cry', maxLength: CRY, value: g.cry, placeholder: 'On peut parler ?' });
    what.lastChild.oninput = e => { g.what = e.target.value; paint(); };
    cry.lastChild.oninput = e => { g.cry = e.target.value; };
    seen.append(hero(g)); seen.firstChild.style.width = '170px';
    paint();
    show(title, chips(M.verbs.map(v => [v, v]), g.verb, v => { g.verb = v; paint(); }), what, seen, el('div.cards', button('Dessine-le', () => go('draw', { back: given })), button('Une tête', () => go('face', { back: given }))), move !== 'caresser' || g.pic ? cry : null, next,
      then === 'throne' && el('p.small', 'Tu joues en premier. Ton score sera celui à battre.'), el('div.foot', button('Un autre geste', () => go('make', { then, from }), 'link'), button('Laisser tomber', () => go(then, from), 'link')));
  },
  draw({ back }) {
    const pad = el('canvas', { id: 'pad', width: 512, height: 512 }), c = pad.getContext('2d'), INKS = ['#1c120c', '#e3291d', '#ffc917', '#2fae62', '#3b7dff', '#ff8fb8'], lines = [], box = el('div.inks');
    let ink = INKS[0], line = null;
    const paint = () => { c.clearRect(0, 0, 512, 512); c.lineCap = c.lineJoin = 'round'; for (const l of lines) { c.strokeStyle = c.fillStyle = l.ink; c.lineWidth = 24; c.beginPath(); l.at.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); if (l.at.length === 1) c.lineTo(l.at[0][0] + .1, l.at[0][1]); c.stroke(); } };
    const at = e => { const b = pad.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 512, (e.clientY - b.top) / b.height * 512]; };
    pad.onpointerdown = e => { try { pad.setPointerCapture(e.pointerId); } catch { /* the finger already left */ } line = { ink, at: [at(e)] }; lines.push(line); paint(); };
    pad.onpointermove = e => { if (line) { line.at.push(at(e)); paint(); } };
    pad.onpointerup = pad.onpointercancel = () => { line = null; };
    const inks = () => box.replaceChildren(...INKS.map((c, i) => { const b = press(button('', () => { ink = c; inks(); }), c === ink); b.style.setProperty('--c', c); b.setAttribute('aria-label', `Couleur ${i + 1}`); return b; }));
    inks();
    show(el('h1.mid', 'Dessine-le mal'), pad, box, el('div.cards', button('Annuler un trait', () => { lines.pop(); paint(); }), button('Tout effacer', () => { lines.length = 0; paint(); })), button('Garder', () => {
      if (!lines.length) return say('Il faut au moins un trait.');
      const all = lines.flatMap(l => l.at), [x0, x1] = [Math.min(...all.map(p => p[0])) - 14, Math.max(...all.map(p => p[0])) + 14], [y0, y1] = [Math.min(...all.map(p => p[1])) - 14, Math.max(...all.map(p => p[1])) + 14], side = Math.max(x1 - x0, y1 - y0), small = el('canvas', { width: 300, height: 300 });
      small.getContext('2d').drawImage(pad, (x0 + x1 - side) / 2, (y0 + y1 - side) / 2, side, side, 0, 0, 300, 300);
      back.game.pic = Art.filled(small).toDataURL('image/png'); go('make', back);
    }, 'go'), el('div.foot', button('Retour', () => go('make', back), 'link')));
  },
  async face({ back, then }) { // a photo, then the cartoon. then: 'king' puts it on the game of the evening, back goes on with the game being made
    const now = run, leave = () => then ? go('throne') : go('make', back);
    let cam = null;
    See.load().catch(() => {});
    try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false }); } catch { if (now === run && !P.maker) { say('Je n’ai pas accès à la caméra.'); return leave(); } }
    const stop = () => cam?.getTracks().forEach(t => t.stop());
    if (now !== run) return stop();
    const v = el('video', { id: 'me', playsInline: true, muted: true, autoplay: true, srcObject: cam }), wrong = why => { say(why, 4000); go('face', given); };
    v.play().catch(() => {});
    const draw = async (from, w, h) => {
      const k = Math.min(1, 900 / Math.max(w, h)), c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) });
      c.getContext('2d').drawImage(from, 0, 0, c.width, c.height);
      stop();
      show(el('h1.mid', 'Je te dessine…'), el('p', 'Quelques secondes la première fois.'));
      let head = null;
      try { head = await See.cartoon(c); } catch { return now === run && wrong('Pas de connexion, je ne peux pas dessiner. Réessaie.'); }
      if (now !== run) return;
      if (!head) return wrong('Je ne vois pas de visage. Mets-toi bien en face, avec un peu de lumière.');
      const pic = head.toDataURL('image/png');
      show(el('h1.mid', 'Et voilà'), hero({ move: 'fuir', pic }), button('Garder cette tête', () => {
        if (!then) { back.game.pic = pic; return leave(); }
        if (W.act({ t: 'face', pic })) go('taunt'); else say('Pas de connexion. Réessaie dans un instant.');
      }, 'go'), button('Recommencer', () => go('face', given)), el('div.foot', button('Laisser tomber', leave, 'link')));
    };
    const file = P.maker && el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { const b = await createImageBitmap(file.files[0], { imageOrientation: 'from-image' }); draw(b, b.width, b.height); } catch { wrong('Je n’arrive pas à lire cette image.'); } } });
    show(el('h1.mid', 'Fais la pire tête possible'), cam && v, cam && button('Photo', () => { if (v.videoWidth) draw(v, v.videoWidth, v.videoHeight); }, 'go'), file, file && button('Choisir une image', () => file.click()),
      el('p.small', 'La tienne, pas celle d’un autre. Je la transforme en dessin sur ton téléphone, et les joueurs de ce soir ne reçoivent que le dessin.'), el('div.foot', button('Retour', () => { stop(); leave(); }, 'link')));
  },
  publish({ score, ...given }) {
    const g = clean(given.game);
    show(el('h1', Games.shown(g.move, score)), el('p', 'C’est le score que les autres devront battre.'), hero(g), button('Lancer mon jeu', () => { if (W.act({ t: 'game', game: g, score })) { W.tried = null; go('taunt'); } else say('Pas de connexion. Réessaie dans un instant.'); }, 'go'), button('Refaire un meilleur score', () => attempt(g, 'example', { back: given.back ?? 'make', given })), el('div.foot', button('Retour', () => go(given.back ?? 'make', given), 'link')));
  },
  taunt() {
    const line = field('Ce que lisent ceux qui perdent', { id: 'line', maxLength: CRY, value: W.taunt.text ?? '', placeholder: 'Va te rasseoir' }), box = el('div', { style: 'display:grid;gap:12px' });
    let heard = null, mask = 1, voice = W.taunt.voice ?? '';
    const paint = () => box.replaceChildren(...[button(heard || voice ? 'Recommencer' : 'Enregistrer 3 secondes', listen), heard ? chips([[1, 'Ma voix'], [.72, 'Monstre'], [1.55, 'Souris']], mask, async v => { mask = v; voice = await Play.pack(heard, mask); Play.speak(voice); }) : null, voice ? button('Écouter', () => Play.speak(voice)) : null].filter(Boolean));
    async function listen(e) {
      const b = e.target, now = run;
      b.disabled = true;
      try { const got = await Play.record(3000, k => { b.textContent = `Parle… ${Math.ceil(3 - k * 3)}`; }); if (now !== run) return; heard = got; voice = await Play.pack(heard, mask); paint(); Play.speak(voice); }
      catch { if (now === run) { say('Je n’ai pas accès au micro.'); paint(); } }
    }
    paint();
    show(el('h1.mid', 'Moque-toi des perdants'), line, el('label', 'Ce qu’ils entendent'), box, button('C’est parti', () => { if (W.act({ t: 'taunt', text: line.lastChild.value, voice })) go('throne'); else say('Pas de connexion. Réessaie dans un instant.'); }, 'go'), el('div.foot', button('Sans moquerie', () => go('throne'), 'link')));
  },
};

document.addEventListener('visibilitychange', () => { if (!document.hidden) { W.link?.wake?.(); awake(); } });
let lock = null; // the phone that holds the evening must not fall asleep
async function awake() { if (!document.hidden && W.link && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen').catch(() => null); }
setInterval(awake, 5000);
addEventListener('hashchange', () => location.reload());
document.fonts?.load('30px "Bagel Fat One"').catch(() => {});
go('home');
}
