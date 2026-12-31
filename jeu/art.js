// Everything that is stuck on the camera picture: drawn here, drawn by a player with a finger, or a player's own face
const Art = (() => {
  const INK = '#1c120c';
  const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 240 240"><g fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`, dot = (x, y, r = 6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="none"/>`;
  const heart = (x, y, s, color = '#e3291d') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 10C-16-2-11-14-4-13c3 0 4 3 4 4 0-1 1-4 4-4C11-14 16-2 0 10Z" fill="${color}" stroke-width="${4 / s}"/>`;
  const PICTURES = {
    ex: () => svg(fill('M44 236c0-46 26-70 76-70s76 24 76 70Z', '#8f7bea') + fill('M100 150h40v26c-10 12-30 12-40 0Z', '#f6bd93') + fill('M66 92c0-44 24-66 54-66s54 22 54 66-24 74-54 74-54-30-54-74Z', '#f6bd93')
      + fill('M60 98C50 40 84 12 122 14c46 0 66 34 58 82-8-26-24-36-40-40-22 14-54 12-64 8-8 8-12 20-16 34Z', '#7a3517') + heart(98, 98, 1.5) + heart(142, 98, 1.5) + fill('M94 128c14 24 40 24 52 0Z', '#fff') + `<path d="M80 114c-6 12-6 18 0 20 6-2 6-8 0-20Z" fill="#67c8ff" stroke-width="4"/>`
      + fill('M170 236l20-62h18l22 62Z', '#fff') + `<g stroke-width="6"><circle cx="182" cy="158" r="17" fill="#e3291d"/><circle cx="212" cy="150" r="17" fill="#ff7fa8"/><circle cx="200" cy="176" r="15" fill="#e3291d"/></g>`),
    addition: () => svg(fill('M40 236c0-44 28-66 80-66s80 22 80 66Z', '#2b2b38') + fill('M96 172l24 64 24-64Z', '#fff') + fill('M66 94c0-42 24-62 54-62s54 20 54 62-24 72-54 72-54-30-54-72Z', '#f0b48a')
      + fill('M64 82c2-46 28-62 56-62s54 16 56 62c-14-22-30-28-56-28s-42 6-56 28Z', '#241a14') + dot(100, 96) + dot(140, 96) + `<path d="M86 80l24 6M154 80l-24 6"/>` + fill('M120 122c-12-10-30-8-40 4 14 10 30 10 40 2 10 8 26 8 40-2-10-12-28-14-40-4Z', '#241a14') + `<path d="M108 146h24"/>`
      + fill('M100 184l20 10 20-10v24l-20-10-20 10Z', '#e3291d') + fill('M168 116l52-10 6 104-12-8-10 12-10-10-12 12-10-10Z', '#fff') + `<path d="M180 134l30-5M182 152l30-5M184 170l18-3" stroke-width="5"/>`),
    graisse: () => svg(fill('M118 40c30-22 48 6 66 20s40 14 36 42-26 24-24 48-26 50-54 36-40 20-68 6-24-34-42-50-14-46 12-54 38-26 74-48Z', '#c98514') + fill('M100 86c16-10 28 0 38 8s22 10 18 24-18 14-20 24-18 16-32 8-24 4-32-8 0-26 6-32 10-16 22-24Z', '#ffd24a', 'stroke="none"') + `<g fill="#ffe58a"><path d="M66 150l52-34 9 14-52 34Z"/><path d="M124 156l42-54 13 10-42 54Z"/></g>` + dot(178, 142, 8) + dot(62, 118, 6)),
    message: () => svg(fill('M34 40h172c14 0 20 8 20 20v88c0 14-8 20-20 20h-84l-46 42 6-42H34c-14 0-20-8-20-20V60c0-14 8-20 20-20Z', '#5fd16a') + `<text x="120" y="102" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="40" fill="${INK}" stroke="none">tu dors ?</text><text x="196" y="146" text-anchor="end" font-family="Arial,sans-serif" font-weight="700" font-size="22" fill="${INK}" stroke="none">03:14</text>`),
    sanglier: up => svg(fill('M20 150c0-56 44-88 104-88s96 36 96 84c0 42-34 62-98 62S20 196 20 150Z', '#8a5a36') + `<path d="M50 90l-6-22 22 10 2-24 22 16 8-24 20 20 14-20 14 22" fill="#4d2c17"/>` + fill('M150 82l14-32 22 30Z', '#8a5a36') + fill('M150 150c0-30 22-46 46-44 26 2 38 20 36 40s-20 34-42 32-40-10-40-28Z', '#c58a5c')
      + fill('M200 128c12-4 28 0 30 14s-8 22-20 22-20-8-20-18 2-16 10-18Z', '#f2a7a0') + dot(204, 144, 5) + dot(218, 144, 5) + fill('M176 170l-6-24 18 14Z', '#fff')
      + (up ? `<circle cx="164" cy="110" r="15" fill="#fff"/>` + dot(168, 112, 7) + `<path d="M144 90l28 8"/>` : `<path d="M150 112c8 8 18 8 26 0"/>`) + `<path d="M64 206v20M96 208v20M150 206v20"/>`),
    videur: up => svg(fill('M14 236c0-52 40-74 106-74s106 22 106 74Z', '#23232e') + fill('M68 60c0-26 22-38 52-38s52 12 52 38v66c0 28-22 42-52 42s-52-14-52-42Z', '#d99a70') + fill('M66 62c0-30 24-44 54-44s54 14 54 44c-30-10-78-10-108 0Z', '#3a2a20')
      + (up ? `<circle cx="98" cy="90" r="13" fill="#fff"/><circle cx="142" cy="90" r="13" fill="#fff"/>` + dot(100, 92) + dot(140, 92) + `<path d="M82 66l28 12M158 66l-28 12M100 140c12-12 28-12 40 0"/>` : `<path d="M86 92c8 8 18 8 24 0M130 92c8 8 18 8 24 0"/>` + `<ellipse cx="120" cy="136" rx="10" ry="8" fill="${INK}"/>`)
      + `<path d="M120 100v14h-9M172 96c14 4 10 26 4 46" stroke-width="6"/>` + fill('M52 196c30-14 60 0 74 8s44 14 66-4l6 22c-30 20-60 14-80 4s-40-12-62-4Z', '#3b3b4a')),
    biere: () => svg(fill('M66 66h108l-12 156c0 8-84 8-84 0Z', '#ffb21a') + `<path d="M92 104l5 92M120 104v92M148 104l-5 92" stroke="#ffe08a" stroke-width="8"/>` + fill('M54 72c-12-22 12-40 28-30 6-24 44-26 54-6 18-14 50 0 46 24 6 18-14 28-26 20-6 14-26 14-34 4-10 12-30 10-36-4-14 8-26 4-32-8Z', '#fffaf0')),
    frites: () => svg(`<g fill="#ffcf3f"><path d="M70 110L56 34l20-4 14 78Z"/><path d="M92 110l0-92h20v92Z"/><path d="M118 110l10-86 20 3-10 86Z"/><path d="M140 112l28-76 19 7-28 76Z"/></g>` + fill('M46 98c40 20 108 20 148 0l-56 130c-6 10-30 10-36 0Z', '#e3291d') + fill('M64 96c10-20 30-22 44-14 14-14 44-8 50 8 16 0 22 10 18 16-36 14-80 14-116 2 0-4 0-8 4-12Z', '#fff6d8') + `<path d="M84 142l40 66M154 142l-36 66" stroke="#fff"/>`),
    main: () => svg(fill('M84 226c-26-30-44-62-60-92-8-16 12-26 24-10l26 34V56c0-20 28-20 28 0v52-72c0-20 28-20 28 0v72-62c0-18 28-18 28 0v66-40c0-18 26-18 26 0v82c0 40-16 58-24 72Z', '#ffe0b8') + `<path d="M84 226h78" stroke-width="16"/>`),
    eponge: () => svg(fill('M28 96c0-14 8-22 22-22h140c14 0 22 8 22 22v64c0 14-8 22-22 22H50c-14 0-22-8-22-22Z', '#ffd93b') + fill('M28 146h184v16c0 14-8 22-22 22H50c-14 0-22-8-22-22Z', '#2fae62') + `<g fill="#e8a90c" stroke="none"><circle cx="66" cy="104" r="9"/><circle cx="104" cy="124" r="7"/><circle cx="142" cy="100" r="10"/><circle cx="182" cy="122" r="8"/></g>`),
    bourgmestre: () => svg(fill('M52 92c-20 4-20 40 4 44M188 92c20 4 20 40-4 44', '#f2b48c') + fill('M54 96c-4-60 30-78 66-78s70 18 66 78c2 30-2 66-14 92-8 20-30 32-52 32s-44-12-52-32c-12-26-16-62-14-92Z', '#f6bd93')
      + fill('M50 104c-10-52 14-88 58-90 30-2 74 4 80 48 2 14 2 28-2 42-8-14-10-28-12-40-26 6-66 2-92-14-6 16-20 26-32 54Z', '#d9dbe2') + `<path d="M84 34c10 12 24 18 42 20M120 24c10 12 24 18 40 22" stroke-width="4"/>` + fill('M72 90c10-10 24-10 34-2M134 88c10-8 24-8 34 2', 'none', 'stroke="#8b8e99" stroke-width="10"')
      + `<g fill="#fff" fill-opacity=".85"><circle cx="90" cy="114" r="21"/><circle cx="150" cy="114" r="21"/></g><path d="M111 112c6-5 12-5 18 0" stroke-width="6"/>` + dot(93, 116, 7) + dot(147, 116, 7) + fill('M112 122c-10 18-10 32 8 32s18-14 8-32', '#ee9f86') + `<g fill="#f08a78" stroke="none" opacity=".7"><ellipse cx="72" cy="150" rx="14" ry="9"/><ellipse cx="168" cy="150" rx="14" ry="9"/></g>`
      + fill('M120 158c-14-10-38-6-46 14 18 8 34 6 46-2 12 8 28 10 46 2-8-20-32-24-46-14Z', '#d9dbe2') + `<path d="M92 184c18 8 38 8 56 0" stroke-width="6"/>`),
    chapeau: () => svg(fill('M120 30L58 200h124Z', '#ff7fa8') + `<g stroke="#fffaf0" stroke-width="12"><path d="M100 92l42 22M82 142l72 34"/></g>` + fill('M52 196c20 16 116 16 136 0v18c-20 16-116 16-136 0Z', '#4fd6a2') + `<circle cx="120" cy="30" r="16" fill="#ffc917"/>`),
    couronne: () => svg(fill('M36 190L20 74l54 44 46-74 46 74 54-44-16 116Z', '#e3291d') + `<path d="M39 160h162l-5 30H44Z" fill="#ffc917" stroke-width="6"/><circle cx="20" cy="70" r="12" fill="#ffc917"/><circle cx="120" cy="42" r="13" fill="#67c8ff"/><circle cx="220" cy="70" r="12" fill="#ffc917"/>`),
  };
  const url = (name, up) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PICTURES[name](up));
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });

  // A cut-out: white paper all around, whatever the drawing. This is what makes everything look from the same hand
  async function sticker(src, size = 340, edge = 11) {
    const image = await load(src), c = document.createElement('canvas'), shape = document.createElement('canvas');
    c.width = c.height = shape.width = shape.height = size;
    const inner = size - edge * 2 - 6, k = Math.min(inner / image.width, inner / image.height), w = image.width * k, h = image.height * k, at = [(size - w) / 2, (size - h) / 2, w, h];
    const s = shape.getContext('2d'), g = c.getContext('2d');
    s.drawImage(image, ...at);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#fffaf0';
    s.fillRect(0, 0, size, size);
    for (let a = 0; a < 24; a++) g.drawImage(shape, Math.cos(a * Math.PI / 12) * edge, Math.sin(a * Math.PI / 12) * edge);
    g.drawImage(image, ...at);
    return c;
  }
  // Paper inside the closed lines of a drawing: a round head becomes a real head and not a hoop
  function filled(c) {
    const n = c.width, g = c.getContext('2d'), d = g.getImageData(0, 0, n, n), out = new Uint8Array(n * n), todo = [];
    const look = i => { if (!out[i] && d.data[i * 4 + 3] < 100) { out[i] = 1; todo.push(i); } };
    for (let k = 0; k < n; k++) { look(k); look(n * (n - 1) + k); look(k * n); look(k * n + n - 1); }
    while (todo.length) { const i = todo.pop(), x = i % n; if (x) look(i - 1); if (x < n - 1) look(i + 1); if (i >= n) look(i - n); if (i < n * (n - 1)) look(i + n); }
    const paper = g.createImageData(n, n), under = document.createElement('canvas');
    for (let i = 0; i < n * n; i++) if (!out[i]) paper.data.set([255, 250, 240, 255], i * 4);
    under.width = under.height = n;
    under.getContext('2d').putImageData(paper, 0, 0);
    g.globalCompositeOperation = 'destination-over'; g.drawImage(under, 0, 0); g.globalCompositeOperation = 'source-over';
    return c;
  }
  return { url, sticker, filled, INK, has: name => Object.hasOwn(PICTURES, name) };
})();
