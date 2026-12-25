// Run in the dev page's console, like the crowd test. Every line should say true.
(async () => {
  const S = await import('/src/state.ts'), { Crew } = await import('/src/world/crew.ts'), { PLAYS } = await import('/src/world/props.ts'), { seaHeight, SEA } = await import('/src/world/sea.ts');
  const T0 = Date.now(), out = {};
  const make = (n) => {
    const c = new Crew(), b = new Map(); let t = 0, now = T0;
    for (let i = 0; i < n; i++) S.applyEvent(b, { type: 'hello', botId: 'b' + i, at: now, name: 'B' + i, role: 'r', shape: S.SHAPES[i], color: '#000000' });
    c.sync(b, now, true); c.update(0, 0);
    const w = { c, b, get: (i) => c.surfers.get('b' + i), ev: (type, i) => S.applyEvent(b, { type, botId: 'b' + i, at: now, task: 'j' }), go: (s, f) => { for (let k = 0; k < s * 30; k++) { t += 1 / 30; now += 1000 / 30; SEA.value = t; if (k % 8 === 0) c.sync(b, now, false); c.update(1 / 30, t); f?.(t); } }, later: (ms) => { now += ms; c.sync(b, now, false); } };
    return w;
  };
  { // One bot alone, like most people start with.
    const w = make(1), s = w.get(0);
    for (const p of Object.keys(PLAYS)) {
      const r = w.c.play(p, null); w.go(16);
      out['alone ' + p] = r.id === 'b0' && s.phase === 'there' && s.spot.pose === (p === 'surf' ? 'surf' : p);
      if (p !== 'surf') out['again ' + p] = w.c.play(p, null).already === true && s.phase === 'there';
    }
    w.go(90); out['then lives its own life'] = s.sent === false && s.activity === 'free';
  }
  { // Asleep: gets up to play, then goes back to sleep.
    const w = make(1), s = w.get(0); w.later(200 * 3600_000); w.go(20);
    out['naps'] = s.activity === 'napping' && s.spot.pose === 'nap';
    w.c.play('dance', null); w.go(20); out['wakes to dance'] = s.awake && s.spot.pose === 'dance' && s.phase === 'there';
    w.go(60); out['back to sleep'] = !s.awake && s.activity === 'napping' && s.spot.pose === 'nap';
  }
  { // Work and huddles always come first.
    const w = make(3); w.ev('started', 0); w.go(8);
    out['busy says no'] = w.c.play('volley', 'b0').no === 'busy' && w.get(0).spot.pose === 'type';
    out['someone free goes'] = w.c.play('volley', null).id !== 'b0';
    w.c.gather(['b1', 'b2']); w.go(20); out['huddle says no'] = w.c.play('surf', null).no === 'busy' && w.get(1).spot.pose === 'huddle';
    w.c.gather([]); w.go(1); const who = w.c.play('punch', null).id; w.go(12); w.ev('started', +who[1]); w.go(16); out['work calls it back'] = w.get(+who[1]).spot.pose === 'type' && !w.get(+who[1]).sent;
  }
  { // Two clicks on the net make a game. A full bench swaps.
    const w = make(3), a = w.c.play('volley', null).id, b = w.c.play('volley', null).id; w.go(16);
    out['two clicks, two players'] = a !== b && w.get(+a[1]).spot.pose === 'volley' && w.get(+b[1]).spot.pose === 'volley';
    w.c.play('bench', 'b0'); w.go(16); w.c.play('bench', 'b1'); w.go(16);
    out['bench swaps'] = w.get(1).spot.id === 'bench' && w.get(0).spot.id !== 'bench';
  }
  { // A full tiki bar: two on stools, two standing, each in their own place, and work still pulls one away.
    const w = make(5), ids = [0, 1, 2, 3].map((i) => w.c.play('drink', 'b' + i).id); w.go(20);
    const at = ids.map((id) => w.c.surfers.get(id)), spots = new Set(at.map((s) => s.spot.id));
    out['four at the bar'] = spots.size === 4 && at.every((s) => s.phase === 'there' && s.spot.id.startsWith('drink'));
    out['two sit, two stand'] = at.filter((s) => s.spot.pose === 'drink').length === 2 && at.filter((s) => s.spot.pose === 'toast').length === 2;
    w.ev('started', 0); w.go(16); out['leaves the bar for work'] = w.get(0).spot.pose === 'type' && w.get(0).phase === 'there';
    // Desks at the bar share the stools: nobody may end up in the same place.
    for (const i of [1, 2, 3, 4]) w.ev('started', i); w.go(20);
    const xs = [...w.c.surfers.values()].map((s) => s.spot.x + ',' + s.spot.z); out['no shared stools'] = new Set(xs).size === xs.length;
  }
  { // Ten minutes with everyone surfing: no jumps, no sinking, no sliding backwards on a wave, one wave each.
    const w = make(3), last = {}, stages = new Set(); let jump = 0, under = 0, backward = 0, close = 0, rides = 0;
    w.go(600, (t) => {
      for (const s of w.c.surfers.values()) {
        s.funLeft = 99; if (s.fun !== 'surf') w.c.play('surf', s.id);
        const l = last[s.id], p = s.pos; if (l) jump = Math.max(jump, Math.hypot(p.x - l.x, p.z - l.z));
        if (s.phase === 'there') { stages.add(s.wave.k); if (p.y < seaHeight(p.x, p.z, t) - 0.03) under++; if (l && s.wave.k === 'ride' && l.k === 'ride' && p.x < l.x) backward++; if (s.wave.k === 'ride' && l && l.k !== 'ride') rides++; }
        last[s.id] = { x: p.x, z: p.z, k: s.wave.k };
      }
      const on = [...w.c.surfers.values()].filter((s) => s.phase === 'there' && s.wave.k === 'ride');
      for (const a of on) for (const b of on) if (a !== b && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 2) close++;
    });
    Object.assign(out, { 'smooth': jump < 0.25, 'on top of the water': under === 0, 'never slides back': backward === 0, 'nobody collides on a wave': close === 0, 'all stages': stages.size === 5 }); out.info = { jump: +jump.toFixed(3), rides, close };
  }
  return JSON.stringify({ failed: Object.entries(out).filter(([k, v]) => k !== 'info' && v !== true).map(([k]) => k), passed: Object.values(out).filter((v) => v === true).length, info: out.info });
})()
