// Which taught place is in front of the phone, and where exactly in the picture. Used by the game and by checks.py.
const Seek = (() => {
  const VOTES = 5, AGREED = 4;
  let places = new Map(), model = null;

  // The start of the film says what the place is: what is in the middle. The camera moves while filming, so this finds that same thing in the other
  // pictures. The one that starts is, among the first third, the one most others agree with: the very first can be blurred or show something else
  function centres(marks) {
    const agrees = i => marks.filter(m => m !== marks[i] && Detail.agree(m, marks[i]).n >= Detail.ENOUGH).length;
    let start = 0, most = -1;
    for (let i = 0; i < Math.ceil(marks.length / 3); i++) { const n = agrees(i); if (n > most) { most = n; start = i; } }
    const out = marks.map((m, i) => i === start ? { x: .5, y: .5 } : null), todo = [start];
    while (todo.length) {
      const from = todo.shift();
      marks.forEach((m, i) => {
        if (out[i]) return;
        const same = Detail.agree(m, marks[from]);
        if (same.n >= Detail.ENOUGH) { out[i] = Detail.middle(same, out[from]); todo.push(i); }
      });
    }
    return out;
  }

  // list: [{id, views: [vector], marks: [details], centres: kept from the teaching}], rest: [vector] of what is not a place
  function train(list, rest) {
    places = new Map(list.map(p => [p.id, { ...p, centres: p.centres ?? centres(p.marks) }]));
    model = Brain.fit([...list.map(p => ({ id: p.id, views: p.views })), ...(rest.length ? [{ id: null, views: rest }] : [])]);
  }

  // Same look first, then the same details in the same arrangement. Gives where the middle of the place is, or null
  function locate(id, vector, marks) {
    const place = places.get(id);
    let best = null, centre = null;
    for (const i of Brain.nearest(place.views, vector, 4)) {
      const found = Detail.agree(marks, place.marks[i]);
      if (place.centres[i] && found.n >= Detail.ENOUGH && found.n > (best?.n ?? 0)) { best = found; centre = place.centres[i]; }
    }
    const at = best && Detail.middle(best, centre);
    return at && Math.max(Math.abs(at.x - .5), Math.abs(at.y - .5)) < .44 ? at : null; // its edge is in view, not the place itself
  }

  const settle = scores => [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);

  // Several crops of one photo
  function once(vectors, marks) {
    const scores = new Map();
    for (const v of vectors.slice(0, 3)) for (const r of Brain.rank(model, v)) scores.set(r.id, (scores.get(r.id) ?? 0) + r.score / 3);
    const id = Brain.guess(settle(scores));
    if (id) for (let i = 0; i < vectors.length; i++) { const at = locate(id, vectors[i], marks[i]); if (at) return { id, at, crop: i, scores }; }
    return { id: null, at: null, crop: 0, scores };
  }

  // Live: id is what is seen now, sure is what was seen in 4 looks out of 5
  function tracker() {
    const scores = new Map(), votes = [];
    return (vector, marks) => {
      for (const r of Brain.rank(model, vector)) scores.set(r.id, (scores.get(r.id) ?? r.score) * .6 + r.score * .4);
      const maybe = Brain.guess(settle(scores)), at = maybe && locate(maybe, vector, marks), id = at ? maybe : null;
      votes.push(id);
      if (votes.length > VOTES) votes.shift();
      return { id, at, scores, sure: id && votes.filter(v => v === id).length >= AGREED ? id : null };
    };
  }

  // Can this place be recognised strictly? Most pictures must find their own details in pictures taken well before or after
  function clear(marks, gap, middles = centres(marks)) {
    const good = marks.filter((m, i) => marks.some((o, j) => Math.abs(i - j) >= Math.min(gap, marks.length >> 1) && Detail.agree(m, o).n >= Detail.ENOUGH));
    return good.length >= marks.length * .6 && middles.filter(Boolean).length >= marks.length * .6;
  }

  return { train, once, tracker, clear, centres };
})();
