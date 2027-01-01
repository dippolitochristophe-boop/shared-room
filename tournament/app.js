{
const KEY = 'ce-soir-1', ORDER = ['vote', 'catch', 'run', 'dive', 'zombie', 'drive'], ASIDE = ['dive'], NAME = 18, MOST = 9999;
const $ = id => document.getElementById(id), page = $('page'), toast = $('toast').firstElementChild;
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const words = (x, most) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '';
const asked = new URLSearchParams(location.hash.slice(1)), invited = /^[a-z0-9]{16}$/.test(asked.get('r') ?? '') ? asked.get('r') : null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
// me: this phone. best: the players of this phone, name to one score per game. others: the players of the other phones, only where the ranking is held. round: goes up each time everything starts again
const P = { me: code(10), key: '', now: '', best: {}, learnt: [], room: '', others: {}, round: 0, inside: '', ...read() };
const none = () => ORDER.map(() => 0), full = s => ORDER.map((id, i) => ASIDE.includes(id) ? 0 : +s?.[i] || 0); // a game put aside keeps its place, without its scores
for (const n in P.best) P.best[n] = full(P.best[n]); // kept from before a game was added
for (const r of Object.values(P.others)) r.s = full(r.s);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* the page still works, it only forgets */ } };
if (/^[\w-]{43}$/.test(asked.get('k') ?? '')) P.key = asked.get('k');
const guest = invited && invited !== P.room ? invited : null;
let pack = null, link = null, state = '', heard = [], here = 1;

function el(what, ...rest) {
  const [name, ...classes] = what.split('.'), node = document.createElement(name);
  if (classes.length) node.className = classes.join(' ');
  if (name === 'button') node.type = 'button';
  for (const r of rest) if (r?.constructor === Object) Object.assign(node, r); else if (r != null && r !== false) node.append(typeof r === 'string' ? r.replace(/ (?=[!?:»])/g, '\u00a0') : r);
  return node;
}
const button = (text, onclick, kind = '') => el(kind ? 'button.' + kind : 'button', { onclick }, text);
let fade = 0;
function say(text, ms = 3500) { toast.textContent = text; clearTimeout(fade); fade = setTimeout(() => { toast.textContent = ''; }, ms); }
let step = '', given = {}, run = 0, changed = () => {};
function go(next, more = {}) { run++; step = next; given = more; changed = () => {}; save(); page.replaceChildren(...screens[next](more).filter(Boolean)); changed(); scrollTo(0, 0); }

// ---- The faces: a file that only the key of the link can open ----
async function unlock() {
  const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const data = new Uint8Array(await (await fetch('heads.bin')).arrayBuffer()), key = await crypto.subtle.importKey('raw', raw(P.key), 'AES-GCM', false, ['decrypt']);
  const found = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12))));
  for (const who of ['catch', 'run']) found[who].pic = await Art.sticker(found[who].pic, 460, 13);
  found.zombie = Play.zombied(found.run.pic);
  found.fries = await Art.sticker(Art.url('frites'));
  return found;
}
const title = id => ({ vote: `Votez ${pack.vote}`, catch: `Attrape ${pack.catch.name}`, run: `Cours ${pack.run.name}`, dive: `Plonge ${pack.run.name}`, zombie: `Cours ${pack.run.name} zombie`, drive: 'J’arrive dans 5 minutes' })[id];
const shown = (id, n) => `${n}${Play.GAMES[id].unit}`;

// ---- The ranking. The best of each game has 100 points, the others their share ----
const mine = () => Object.entries(P.best).map(([name, s]) => ({ id: `${P.me}:${name}`, name, s }));
const rows = () => {
  const all = new Map([...(guest ? heard : Object.values(P.others)), ...mine()].map(r => [r.id, r])), list = [...all.values()].filter(r => r.s.some(n => n > 0)), top = ORDER.map((_, i) => Math.max(1, ...list.map(r => r.s[i])));
  return list.map(r => ({ ...r, points: r.s.reduce((n, v, i) => n + Math.round(100 * v / top[i]), 0) })).sort((a, b) => b.points - a.points);
};
const leader = i => rows().filter(r => r.s[i] > 0).sort((a, b) => b.s[i] - a.s[i])[0] ?? null;
const clean = list => (Array.isArray(list) ? list : []).slice(0, 60).map(r => ({ id: words(r?.id, 40), name: words(r?.name, NAME), s: full(r?.s).map(v => Math.max(0, Math.min(MOST, Math.floor(v)))) })).filter(r => /^[a-z0-9]{10}:./.test(r.id) && r.name); // what comes from another phone is never trusted as it is
let known = '';
function fresh() { // says when another phone takes a record
  const heads = ORDER.map((_, i) => leader(i)), sign = JSON.stringify(heads.map(h => h && [h.id, h.s]));
  if (known && sign !== known && $('play').hidden) { const old = JSON.parse(known); heads.forEach((h, i) => { if (h && !h.id.startsWith(P.me) && old[i]?.[1][i] !== h.s[i]) { say(`${h.name} prend le record : ${title(ORDER[i])}, ${shown(ORDER[i], h.s[i])}`, 5000); Play.noise('good'); } }); }
  known = sign; save(); changed();
}
function hold() { // this phone keeps the ranking
  const tell = to => { const m = { t: 'state', round: P.round, here: link.guests.length + 1, all: rows().map(({ id, name, s }) => ({ id, name, s })) }; if (to) link.send(to, m); else link.all(m); };
  link = Link.host(P.room, {
    state(s) { state = s; changed(); }, gone() { here = link.guests.length + 1; tell(); changed(); },
    data(c, m) {
      here = link.guests.length + 1;
      if (m?.t === 'scores' && m.round === P.round) for (const r of clean(m.list)) { if (r.id.startsWith(P.me)) continue; const was = P.others[r.id]?.s ?? none(); P.others[r.id] = { ...r, s: r.s.map((v, i) => Math.max(v, was[i])) }; }
      tell(); fresh();
    },
  });
  link.tell = tell;
  navigator.wakeLock?.request('screen').catch(() => {}); // the screen stays on, or the others lose the ranking
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && link && !guest) navigator.wakeLock?.request('screen').catch(() => {}); if (!document.hidden && guest) link?.wake(); });
function enter() {
  link = Link.join(guest, {
    state(s) { state = s; changed(); }, open() { link.send({ t: 'hello' }); },
    data(m) {
      if (m?.t !== 'state') return;
      if (P.inside === guest && m.round > P.round) { P.best = Object.fromEntries(Object.keys(P.best).map(n => [n, none()])); say('On recommence à zéro.'); known = ''; }
      const late = P.inside !== guest || m.round !== P.round, all = clean(m.all); P.inside = guest; P.round = +m.round || 0; here = +m.here || 1; heard = all;
      if (late || mine().some(r => r.s.some((v, i) => v > (all.find(q => q.id === r.id)?.s[i] ?? 0)))) share();
      fresh();
    },
  });
}
const share = () => { if (guest) link?.send({ t: 'scores', round: P.round, list: mine() }); else link?.tell(); };

// ---- Screens ----
function picture(id) {
  const c = el('canvas', { width: 220, height: 220 }), g = c.getContext('2d');
  if (id === 'vote') { document.fonts.load('28px "Bagel Fat One"', pack.vote).catch(() => {}).then(() => { Play.envelope(g, 100, 86, 150, -.16, pack.vote); Play.envelope(g, 120, 140, 150, .1, pack.vote); }); } else if (id === 'catch') g.drawImage(pack.catch.pic, 0, 0, 220, 220); else if (id === 'drive') Play.car(g, pack.run.pic, 110, 212, 172, 1.2, .5); else if (id !== 'dive') Play.runner(g, id === 'run' ? pack.run.pic : pack.zombie, id === 'run' ? 104 : 84, 214, 228, .9, false, id === 'zombie'); else Play.diver(g, pack.run.pic, 138, 100, 116, 1.3, -.32);
  c.setAttribute('aria-hidden', 'true');
  return c;
}
function board(most = 20) {
  const box = el('div', { id: 'rank' }), list = rows();
  if (!list.length) return el('p', 'Personne n’a encore joué. La place est libre.');
  box.append(el('h2', 'Classement'), el('ol', ...list.slice(0, most).map((r, i) => el(r.id === `${P.me}:${P.now}` ? 'li.mine' : 'li', el('b', String(i + 1)), el('span', el('strong', r.name), el('small', ORDER.map((id, k) => r.s[k] && `${title(id)} ${shown(id, r.s[k])}`).filter(Boolean).join(' · '))), el('b', String(r.points))))));
  return box;
}
const door = () => { if (!guest) return P.room && state !== 'open' ? 'Je rouvre le classement…' : ''; return state === 'open' ? '' : { absent: 'Le téléphone qui tient le classement doit garder la page ouverte. Tu peux jouer, ton score partira après.', slow: 'Ça ne passe pas. Mets un des deux téléphones en 4G. Tu peux jouer, ton score partira après.' }[state] ?? 'Je cherche le classement… Tu peux déjà jouer.'; };

async function play(id) { // the touch comes first: an iPhone wants it for the camera
  const now = ++run, i = ORDER.indexOf(id), who = P.now, lesson = `${who}/${id}`;
  changed = () => {};
  const camera = await Play.open();
  if (now !== run) return;
  if (!camera) { say('J’ai besoin de la caméra. Autorise-la, puis réessaie.', 6000); return go('home'); }
  const score = await Play.run(id, { title: title(id), pack, who, learnt: P.learnt.includes(lesson), need: () => { const b = leader(i); return b && { name: b.name, score: b.s[i] }; } });
  if (now !== run) return;
  if (score === null) return go('home');
  if (!P.learnt.includes(lesson)) P.learnt = [...P.learnt, lesson].slice(-90);
  const was = P.best[who][i], first = leader(i);
  P.best[who][i] = Math.max(was, Math.min(MOST, score));
  known = ''; share(); fresh();
  const best = score > 0 && (!first || score > first.s[i]);
  if (best) Play.noise('record');
  go('result', { id, score, best, better: score > was });
}

const screens = {
  who() { // who has the phone in hand
    const name = el('input', { type: 'text', id: 'name', maxLength: NAME, autocomplete: 'off', placeholder: 'Ton prénom' }), list = Object.keys(P.best), take = n => { P.now = n; P.best[n] ??= none(); go('home'); };
    return [el('h1.mid', 'Game Tournament'), el('p', `${ORDER.length - ASIDE.length} jeux, un seul classement.`), list.length > 0 && el('div.chips', ...list.map(n => button(n, () => take(n)))), el('label', list.length ? 'Quelqu’un d’autre' : 'Qui joue ?', name),
      button('C’est parti', () => { const n = words(name.value, NAME); if (!n) return say('Écris ton prénom.'); take(list.find(o => o.toLowerCase() === n.toLowerCase()) ?? n); }, 'go'), P.now && el('div.foot', button('Retour', () => go('home'), 'link'))];
  },
  home() {
    if (!P.now) return screens.who();
    const line = el('p.small'), list = el('div', { style: 'display:contents' }), game = id => { const best = el('small'); return { id, best, node: el('button', { onclick: () => play(id) }, picture(id), el('span', el('strong', title(id)), best)) }; }, games = ORDER.filter(id => !ASIDE.includes(id)).map(game);
    changed = () => { line.textContent = door(); line.hidden = !line.textContent; games.forEach(({ id, best }) => { const i = ORDER.indexOf(id), b = leader(i), me = P.best[P.now][i]; best.textContent = b ? `Record : ${shown(id, b.s[i])}, ${b.name}${me && b.id !== `${P.me}:${P.now}` ? `. Toi : ${shown(id, me)}` : ''}` : 'Pas encore de record'; }); list.replaceChildren(board()); };
    return [el('div.with', el('h1.mid', `À toi, ${P.now}`), button('Changer', () => go('who'))), el('div.games', ...games.map(x => x.node)), line, button('Ajouter un téléphone', () => { if (!guest && !P.room) { P.room = code(16); hold(); } go('invite'); }), list,
      el('div.foot', !guest && button('Remettre à zéro', () => { if (!confirm('Effacer tous les scores ?')) return; P.others = {}; P.best = Object.fromEntries(Object.keys(P.best).map(n => [n, none()])); P.round++; known = ''; share(); go('home'); }, 'link')), el('p.small', [`Version ${window.VERSION}`, Play.numbers].filter(Boolean).join(' · '))];
  },
  result({ id, score, best, better }) {
    const list = el('div', { style: 'display:contents' });
    changed = () => list.replaceChildren(board());
    return [el('h1', shown(id, score)), el('p', best ? 'Nouveau record !' : better ? 'Ton meilleur score.' : `Ton meilleur score reste ${shown(id, P.best[P.now][ORDER.indexOf(id)])}.`), button('Encore', () => play(id), 'go'), button('Passe le téléphone', () => go('who')), button('Les jeux', () => go('home')), list];
  },
  invite() {
    const url = `${location.origin}${location.pathname}#k=${P.key}&r=${guest ?? P.room}`, q = qrcode(0, 'L'), who = el('p');
    q.addData(url); q.make();
    changed = () => { who.textContent = state !== 'open' ? 'Je prépare l’invitation…' : here > 1 ? `${here} téléphones ensemble.` : 'Aucun autre téléphone pour l’instant.'; };
    return [el('h1.mid', 'Scanne pour jouer'), el('div', { id: 'qr', innerHTML: q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }), who, button('Envoyer le lien', async () => { try { if (navigator.share) await navigator.share({ url, title: 'Game Tournament' }); else { await navigator.clipboard.writeText(url); say('Lien copié'); } } catch { /* closed without sending */ } }),
      button('Les jeux', () => go('home'), 'go'), !guest && el('p.small', 'Garde cette page ouverte : ton téléphone tient le classement.')];
  },
};

(async () => {
  if (!P.key) return page.replaceChildren(el('h1.mid', 'Il manque la clé'), el('p', 'Demande le lien complet, ou scanne le code sur un autre téléphone.'));
  try { pack = await unlock(); } catch { return page.replaceChildren(el('h1.mid', 'Je n’arrive pas à ouvrir'), el('p', 'Le lien est incomplet, ou il n’y a pas de connexion.'), button('Réessayer', () => location.reload(), 'go')); }
  save();
  if (guest) enter(); else if (P.room) hold();
  go(P.now ? 'home' : 'who');
  See.load('hand').then(() => See.load('face')).catch(() => {}); // comes while the names are written
})();
}
