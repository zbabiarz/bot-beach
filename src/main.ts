import '@fontsource/shrikhand';
import '@fontsource-variable/rubik';
import './style.css';
import * as THREE from 'three';
import { applyEvent, type Beach, type Message } from './state';
import { demoPlan, startDemo } from './demo';
import { ask, startLive, type Live } from './live';
import { Huddle, rounds } from './huddle';
import { setFelt, setPlan, setStar, sortJob } from './ninety';
import { NinetyTen } from './ninety-ui';
import { groove, setSound } from './sound';
import { benchPress, type Bench } from './bench-game';
import { paddleOut } from './surf-game';
import { comeIn, leave } from './signin';
import { setBanner, setupAddBot, showArrivals, starArrived, UI, face } from './ui';
import { Cameras, type CamMode } from './world/camera';
import { Crew } from './world/crew';
import { Life } from './world/life';
import { makeProps, PLAYS, type Play } from './world/props';
import { makeMore, makeScenery } from './world/scenery';
import { makeNorthStar } from './world/north-star';
import { HORIZON, makeSea, makeSky, makeSpray, SEA, SUN_DIR } from './world/sea';

function start(canvas: HTMLCanvasElement, owner: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Shadows are the costliest part, so they're redrawn every other frame.
  renderer.shadowMap.autoUpdate = false;
  let odd = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 45, 190);
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 900);

  scene.add(new THREE.HemisphereLight('#fff0f6', '#e6b49c', 2.3));
  // Warm key from the camera side keeps faces readable; the sunset rims from behind.
  const key = new THREE.DirectionalLight('#fff0da', 2.2);
  key.position.set(-11, 15, 15);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -19, right: 19, top: 17, bottom: -17, near: 1, far: 55 });
  key.shadow.normalBias = 0.04;
  const rim = new THREE.DirectionalLight('#ff7f8e', 1.8);
  rim.position.copy(SUN_DIR).multiplyScalar(30).setY(8);
  scene.add(key, rim, makeSky(), makeSea(), makeSpray());
  const scenery = makeScenery();
  const more = makeMore();
  scene.add(scenery, more.group);
  const palms: THREE.Object3D[] = [];
  for (const g of [scenery, more.group]) g.traverse((o) => { if (o.name === 'sway') palms.push(o); });
  const rackbar = scenery.getObjectByName('rackbar')!, bag = scenery.getObjectByName('bag')!, music = scenery.getObjectByName('music')!;
  const props = makeProps();
  scene.add(props);
  const life = new Life();
  scene.add(life.group);
  const north = makeNorthStar();
  scene.add(north);
  let swing = 0, push = 0;

  const beach: Beach = new Map();
  const crew = new Crew();
  crew.aspect = camera.aspect;
  scene.add(crew.group);
  crew.onSplash = (x, z) => life.splash(x, z, 3, 2.6);
  let picked: string | null = null;
  const cams = new Cameras(camera, canvas);

  /** Opens the beach up for a big crew: more sand, a wider view and smaller names. */
  const fit = (now: boolean) => {
    const { side, front, back } = crew.room;
    more.show(new Set([...crew.surfers.values()].filter((s) => s.phase !== 'walk' && s.spot?.id.startsWith('sand')).map((s) => s.spot!.id)), side);
    cams.fit(back, now);
    document.body.classList.toggle('many', back > 1);
    const c = key.shadow.camera, wide = Math.max(19, side + 5), near = -Math.max(17, front + 4);
    if (c.right !== wide || c.bottom !== near) { c.right = wide; c.left = -wide; c.bottom = near; c.updateProjectionMatrix(); }
  };
  const showMode = () => document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === cams.mode)));
  const setCam = (m: CamMode) => {
    if (huddle.open) return huddle.close();
    if (m === 'follow' && !picked) picked = [...beach.values()].find((b) => b.status !== 'free')?.id ?? beach.keys().next().value ?? null;
    resize();
    cams.set(m);
    showMode();
    refresh();
  };
  const pick = (id: string | null) => {
    if (huddle.open) huddle.close();
    picked = id;
    resize();
    if (!id && cams.mode === 'follow') setCam('beach');
    refresh();
  };
  /** At the table, tapping a bot calls it over instead of opening its card. */
  const tap = (id: string | null) => { if (!huddle.open) pick(id); else if (id) huddle.toggle(id); };
  const ui = new UI(tap, (id, shape, color) => {
    const b = beach.get(id);
    if (!b) return;
    const was = { shape: b.shape, color: b.color };
    beach.set(id, { ...b, shape, color });
    if (owner) ask('/api/beach', { id, shape, color }).catch(() => {
      const now = beach.get(id);
      if (now) beach.set(id, { ...now, ...was });
      setBanner("That look didn't save. Please try again.");
    });
    refresh();
  }, {
    send: async (id, msg, text) => {
      const line: Message = { id: msg, from: 'me', text, at: clock(), state: owner ? 'sending' : 'sent' };
      const add = (m: Message) => { const b = beach.get(id); if (b && !b.chat?.some((c) => c.id === m.id)) beach.set(id, { ...b, chat: [...(b.chat ?? []), m] }); refresh(); };
      add(line);
      if (owner) {
        try { await ask('/api/send', { id, msg, text }, null, 25_000); } finally { live?.soon(); }
        return;
      }
      setTimeout(() => { line.state = 'answered'; add({ id: `${msg}-r`, from: 'bot', text: "I'm a pretend bot, so I can't really do that. Yours will!", at: clock() }); }, 2200);
    },
    connect: async (id, url, key) => { await ask('/api/beach', { do: 'connect', id, url, key }); live?.soon(); },
    message: async () => (await ask<{ messaging: string }>('/api/beach?setup')).messaging,
  }, owner, () => openSetup('skills'));
  const note = document.getElementById('note')!;
  /** The bench game happens at the gym itself, with everything else cleared away. */
  let bench: Bench | null = null;
  ui.isBenching = (id) => crew.onBench(id);
  ui.onBench = (id) => {
    const b = beach.get(id);
    if (!b || game || bench) return;
    crew.press = { id, bar: 0, discs: 1 };
    const back = cams.mode;
    bench = benchPress(b, {
      record: () => crew.cheer(id),
      done: () => { bench = crew.press = null; document.body.classList.remove('lifting'); setCam(back); },
    });
    document.body.classList.add('lifting');
    resize();
    cams.set('bench');
  };
  let hush = 0;
  /** Sends a bot off to play, and says in a few words who went. */
  const play = (what: Play, who: string | null) => {
    if (!beach.size) return;
    const r = crew.play(what, who), name = (id: string | null) => (id && beach.get(id)?.name) || 'That bot';
    note.textContent = 'no' in r ? (r.no === 'full' ? 'No room there right now' : who ? `${name(who)} is busy right now` : 'Everyone is busy right now') : `${name(r.id)} ${r.already ? 'is already on it' : PLAYS[what].off}`;
    clearTimeout(hush);
    hush = window.setTimeout(() => { note.textContent = ''; }, 3200);
  };
  ui.onPlay = (id, what) => play(what, id);
  ui.isUp = (id) => !!crew.surfers.get(id)?.awake;
  ui.isSurfing = (id) => crew.surfing(id);
  /** The surf game covers the beach, so the beach rests until it's over. */
  let game: ReturnType<typeof paddleOut> | null = null;
  ui.onSurf = (id) => {
    const b = beach.get(id);
    if (!b || game || bench) return;
    const heard = sound.getAttribute('aria-pressed') === 'true';
    setSound(false);
    try {
      game = paddleOut(b, crew.surfers.get(id)?.seed ?? 0, () => { game = null; setSound(heard); refresh(); });
    } catch (e) {
      console.error(e);
      note.textContent = "The surf game couldn't start on this device";
    }
  };
  let openSetup: ReturnType<typeof setupAddBot> = () => {};
  let live: Live | null = null;
  let skew = 0, sharp = 1.75;
  const clock = () => Date.now() + skew;
  const huddle = new Huddle({
    send: async (ids, msg, text) => {
      const add = (id: string, m: Message) => { const b = beach.get(id); if (b && !b.chat?.some((c) => c.id === m.id)) beach.set(id, { ...b, chat: [...(b.chat ?? []), m] }); refresh(); };
      if (owner) {
        ids.forEach((id) => add(id, { id: msg, from: 'me', text, at: clock(), state: 'sending', huddle: true }));
        try { await ask('/api/send', { ids, msg, text }, null, 30_000); } finally { live?.soon(); }
        return;
      }
      ids.forEach((id, i) => {
        const line: Message = { id: msg, from: 'me', text, at: clock(), state: 'sent', huddle: true };
        add(id, line);
        setTimeout(() => { line.state = 'answered'; add(id, { id: `${msg}-r`, from: 'bot', to: msg, text: `I'm a pretend bot, but this is where your ${beach.get(id)?.role.toLowerCase() ?? 'bot'} would weigh in.`, at: clock() }); }, 2600 + i * 1500);
      });
    },
    chat: (id) => pick(id),
    changed: () => refresh(),
    closed: () => { ui.read(beach, new Set(rounds(beach).map((r) => r.id))); resize(); setCam('beach'); huddleBtn.focus({ preventScroll: true }); },
  }, owner, (b) => face(b.shape, b.color));
  const ninety = new NinetyTen(async (c) => {
    if (owner) { await ask('/api/beach', c); await live!.fresh(); return; }
    const m = c as Record<string, unknown>;
    beach.plan = m.do === 'plan' ? setPlan(beach.plan, m, clock()) : m.do === 'sort' ? sortJob(beach.plan, m) : m.do === 'star' ? setStar(beach.plan, m) : setFelt(beach.plan, m, clock());
    refresh();
  }, owner, () => openSetup('sorting'), () => openSetup('star'));
  const huddleBtn = document.getElementById('huddle-open')!;
  huddleBtn.onclick = () => { picked = null; huddle.update(beach, clock()); huddle.show(); resize(); cams.set('table'); showMode(); refresh(); };
  document.getElementById('hud-add')!.onclick = () => document.getElementById('add')!.click();
  const refresh = () => {
    // A phone has no room for signs above the huddle window, and it holds the same words.
    ui.update(beach, clock(), picked, huddle.open && innerWidth <= 700);
    huddle.update(beach, clock());
    ninety.update(beach, clock(), innerWidth <= 700 && (huddle.open || !!picked));
    crew.gather(huddle.seated(clock()));
    huddleBtn.hidden = huddle.open || !!picked || !beach.size;
  };

  let stop: () => void;
  if (owner) {
    let first = true, version: string | undefined, here = new Set<string>(), idea = '';
    setBanner('Finding your bots...');
    openSetup = setupAddBot(async (kind) => {
      const m = await ask<{ key: string; message: string; all: string; bring: string; rekey: string; skills: string; sorting: string; star: string }>(`/api/beach?setup=${kind}`);
      return { words: kind === 'add' ? m.message : m[kind], short: kind === 'all' ? m.bring : kind === 'star' ? m.star : undefined, key: kind === 'add' || kind === 'all' || kind === 'rekey' ? m.key : undefined };
    }, async () => { await ask('/api/beach', { do: 'rekey' }); });
    ui.onRemove = async (id) => { await ask('/api/beach', { do: 'remove', id }); picked = null; await live!.fresh(); refresh(); };
    const out = document.getElementById('leave')!;
    out.hidden = false;
    out.onclick = () => leave().catch(() => setBanner("Couldn't sign out. Please try again."));
    live = startLive(beach, (s, k, v) => {
      if (s === 'locked') return location.reload();
      if (s === 'lost') return setBanner('Lost touch with your bots. Trying again...');
      // The page was updated: pick up the new one, but never in the middle of typing.
      version ??= v;
      if (v && v !== version && !game && !bench && !ui.busy() && !huddle.busy()) return location.reload();
      skew = k;
      setBanner(beach.size ? '' : 'Nobody here yet. Add your first bot!');
      // Bots already here are in place. Anyone new walks in.
      crew.sync(beach, clock(), first);
      if (first) crew.update(0, 0);
      fit(first);
      // Someone just walked on while the message window was open: say so, and point at what's next.
      const came = first ? [] : [...beach.values()].filter((b) => !here.has(b.id)).map((b) => b.name);
      here = new Set(beach.keys());
      if (came.length) showArrivals(came, beach.plan ? null : () => ninety.open());
      const said = beach.plan?.idea?.text ?? '';
      if (said && said !== idea && starArrived()) ninety.open();
      idea = said;
      // A brand new beach goes straight to adding bots.
      if (first && !beach.size) openSetup('all');
      first = false;
      refresh();
    });
    stop = live.stop;
  } else {
    beach.plan = demoPlan();
    stop = startDemo((e) => { applyEvent(beach, e); const b = beach.get(e.botId); if (b) b.reachable = true; });
    crew.sync(beach, clock(), true);
    crew.update(0, 0);
    fit(true);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((b) => (b.onclick = () => setCam(b.dataset.cam as CamMode)));
  const sound = document.getElementById('sound')!;
  sound.onclick = () => { const on = sound.getAttribute('aria-pressed') !== 'true'; sound.setAttribute('aria-pressed', String(on)); setSound(on); };
  document.getElementById('s-needs-btn')!.onclick = () => {
    const b = [...beach.values()].find((x) => x.status === 'needs');
    if (b) pick(b.id);
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) pick(null); });

  // A click picks a bot; a drag moves the camera.
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  let down: [number, number] | null = null;
  const bodyAt = (e: PointerEvent): string | null => {
    ray.setFromCamera(at.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    return ray.intersectObjects([...crew.surfers.values()].map((s) => s.body.hit), false)[0]?.object.userData.id ?? null;
  };
  const hint = document.getElementById('hint')!;
  const onStar = () => north.visible && !huddle.open && ray.intersectObject(north, false).length > 0;
  const propAt = (): Play | null => (huddle.open ? null : ray.intersectObjects(props.children, false)[0]?.object.userData.play ?? null);
  /** The bot whose card is open goes if it can. Otherwise, whoever is free. */
  const chosen = () => { const a = picked && crew.surfers.get(picked)?.activity; return a === 'free' || a === 'napping' ? picked : null; };
  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const id = bodyAt(e), what = propAt(); if (id) tap(id); else if (onStar()) ninety.open(); else if (life.poke(ray)) { /* crabs are just for fun */ } else if (what) play(what, chosen()); else if (cams.mode !== 'follow') tap(null); }
    down = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons) { hint.hidden = true; return; }
    const on = bodyAt(e) || life.over(ray), star = !on && onStar(), what = on || star ? null : propAt();
    canvas.style.cursor = on || what || star ? 'pointer' : 'grab';
    hint.hidden = !(what || star) || e.pointerType !== 'mouse';
    if (what || star) { hint.textContent = what ? PLAYS[what].hint : 'My North Star'; hint.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - 240)}px, ${e.clientY + 18}px)`; }
  });
  canvas.addEventListener('pointerleave', () => { hint.hidden = true; });

  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharp));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = crew.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 60 : 42;
    // On a phone the card covers the lower half, so slide the view up above it.
    if (bench) camera.clearViewOffset();
    else if ((picked || huddle.open) && innerWidth <= 700) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (huddle.open ? 0.24 : 0.13), innerWidth, innerHeight);
    // On a wide screen the huddle sits on the right, so slide the table left of it.
    else if (huddle.open) camera.setViewOffset(innerWidth, innerHeight, 175, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();
  cams.set('beach');

  const v = new THREE.Vector3();
  let t = 0, tick = 1, beat = 0;
  const step = (dt: number) => {
    t += dt;
    SEA.value = t;
    if ((odd = !odd)) renderer.shadowMap.needsUpdate = true;
    if ((tick += dt) > 0.25) { tick = 0; if (picked && (crew.surfing(picked) || crew.onBench(picked))) crew.linger(picked); if (!owner || crew.surfers.size) crew.sync(beach, clock(), false); fit(false); refresh(); }
    if (bench && crew.press) {
      bench.tick(dt);
      // Taken off the beach from somewhere else: nobody left to spot.
      if (!crew.surfers.has(crew.press.id)) bench.close();
      else Object.assign(crew.press, { bar: bench.bar, discs: bench.discs });
    }
    crew.update(dt, t);
    life.update(dt, t, crew.surfers.values());
    north.visible = !!beach.plan?.star;
    north.userData.twinkle(t);
    rackbar.visible = !crew.benching;
    // Half-beats, two a second for each beat, in step with the dancing.
    const half = Math.floor(t * 4);
    if (crew.dancing && half !== beat) groove(half);
    beat = half;
    music.scale.y = crew.dancing ? 1 + 0.07 * Math.abs(Math.sin(t * Math.PI * 2)) : 1;
    // The bag is a weight on a rope: punches push it, gravity brings it back.
    push += (crew.jab * 9 - swing * 22 - push * 1.8) * dt;
    swing += push * dt;
    bag.rotation.x = -swing;
    palms.forEach((p, i) => { p.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.035; p.rotation.x = Math.sin(t * 0.7 + i) * 0.03; });
    cams.update(dt, picked ? crew.surfers.get(picked)?.pos ?? null : null);
    renderer.render(scene, camera);
    for (const s of crew.surfers.values()) {
      const seat = s.phase === 'there' && (s.activity === 'napping' || s.spot?.pose === 'bench') ? 1.9 : 2.55;
      const far = v.set(s.pos.x, s.pos.y + seat, s.pos.z).distanceTo(camera.position);
      v.project(camera);
      ui.place(s.id, v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 ? { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, z: far * 10 } : null);
    }
    ui.settle();
  };
  let last = performance.now(), slow = 0, seen = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    if (game) { last = now; return; }
    // Coming back to a sleeping tab: carry on, don't leap.
    step(Math.min(0.05, (now - last) / 1000));
    // Struggling phones get a slightly softer picture instead of a jerky one.
    if (now - last < 250) { seen++; if (now - last > 27) slow++; }
    if (seen >= 90) { if (slow > 45 && sharp > 1) { sharp = Math.max(1, sharp - 0.35); resize(); } seen = slow = 0; }
    last = now;
  });
  refresh();
  if (import.meta.env.DEV) Object.assign(window, { beachTest: { get game() { return game; }, get bench() { return bench; }, play, props, huddle, life, beach, crew, camera, cams, renderer, step, pick } });
  import.meta.hot?.dispose(() => { stop(); renderer.setAnimationLoop(null); });
}

comeIn().then((owner) => start(document.getElementById('view') as HTMLCanvasElement, owner)).catch((e) => {
  console.error(e);
  document.getElementById('oops')!.hidden = false;
});
