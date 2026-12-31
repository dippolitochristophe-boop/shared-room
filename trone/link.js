// The phones talk to each other directly. One holds the game of the evening, the others join it. A public service (PeerJS) only introduces them.
const Link = (() => {
  const PREFIX = 'detrone-moi-', PING = 3000, DEAD = 20000;

  // Says something regularly, so that a phone that went away is noticed even if nobody told us
  function guard(conn, onDead) {
    let heard = performance.now();
    const timer = setInterval(() => {
      if (performance.now() - heard > DEAD) { stop(); onDead(); } else if (conn.open) try { conn.send({ t: 'ping' }); } catch { /* the next beat sees it */ }
    }, PING);
    const stop = () => clearInterval(timer);
    return { stop, heard: () => { heard = performance.now(); } };
  }

  // on: state(text), data(conn, message), gone(conn)
  function host(id, on) {
    const guests = new Map();
    let peer = null, over = false;
    const later = () => { if (!over) setTimeout(open, 2500); };
    function drop(conn) {
      if (!guests.has(conn)) return;
      guests.get(conn).stop();
      guests.delete(conn);
      try { conn.close(); } catch { /* already closed */ }
      on.gone(conn);
    }
    function open() {
      if (over) return;
      const mine = peer = new Peer(PREFIX + id, { debug: 0 });
      mine.on('open', () => on.state('open'));
      mine.on('connection', conn => {
        conn.on('open', () => guests.set(conn, guard(conn, () => drop(conn))));
        conn.on('data', m => { guests.get(conn)?.heard(); if (m?.t !== 'ping') on.data(conn, m); });
        conn.on('close', () => drop(conn));
        conn.on('error', () => drop(conn));
      });
      mine.on('disconnected', () => {
        on.state('away');
        setTimeout(() => { if (!over && mine === peer && mine.disconnected && !mine.destroyed) mine.reconnect(); }, 1500);
      });
      mine.on('error', e => {
        if (mine !== peer || mine.open || (guests.size && e.type !== 'unavailable-id')) return; // the guests already here do not need the service
        on.state(e.type);
        peer = null;
        mine.destroy();
        later();
      });
    }
    open();
    return {
      send: (conn, m) => { if (conn.open) try { conn.send(m); } catch { drop(conn); } },
      all(m) { for (const c of [...guests.keys()]) this.send(c, m); },
      get guests() { return [...guests.keys()]; },
      stop() { over = true; for (const c of [...guests.keys()]) drop(c); peer?.destroy(); },
    };
  }

  // on: state(text), open(), data(message). Tries again until stop()
  function join(id, on) {
    let peer = null, conn = null, beat = null, over = false, timer = 0;
    function again(why) {
      if (over) return;
      clearTimeout(timer);
      beat?.stop();
      const old = peer;
      peer = conn = beat = null;
      old?.destroy();
      on.state(why);
      timer = setTimeout(open, 2000);
    }
    function open() {
      if (over) return;
      const mine = peer = new Peer({ debug: 0 }), live = () => mine === peer;
      timer = setTimeout(() => live() && again('slow'), 20000);
      mine.on('open', () => {
        if (!live()) return;
        const c = conn = mine.connect(PREFIX + id, { reliable: true });
        c.on('open', () => { if (!live()) return; clearTimeout(timer); beat = guard(c, () => live() && again('lost')); on.state('open'); on.open(); });
        c.on('data', m => { if (!live()) return; beat?.heard(); if (m?.t !== 'ping') on.data(m); });
        c.on('close', () => live() && again('lost'));
        c.on('error', () => live() && again('lost'));
      });
      mine.on('error', e => live() && !conn?.open && again(e.type === 'peer-unavailable' ? 'absent' : e.type));
    }
    open();
    return {
      send(m) { if (conn?.open) try { conn.send(m); return true; } catch { /* sent again later */ } return false; },
      wake() { if (!conn?.open) again('lost'); },
      stop() { over = true; clearTimeout(timer); beat?.stop(); peer?.destroy(); },
    };
  }
  return { host, join };
})();
