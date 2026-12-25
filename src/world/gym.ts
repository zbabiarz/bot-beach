// The beach gym: bench press, dumbbells and a punching bag on a wooden deck.
import * as THREE from 'three';
import { ball, box, mesh, part, rod } from './kit';
import { DECK_TOP, GYM, SPOTS } from './layout';

const IRON = '#3a3547', CHROME = '#cfcbd8', WOOD = '#a8693c', PLANK = '#b87a49', RED = '#ef4056';
const DISCS = ['#ef4056', '#2f7df2', '#ffc247', '#2ec4b6', '#7b45e0'];
export const MAX_DISCS = DISCS.length;

/** A bar with up to five discs on each end. `userData.load(n)` shows n of them. */
export function barbell() {
  const o = new THREE.Group();
  o.add(mesh([part(rod(0.028, 2.5), CHROME, [0, 0, 0], [0, 0, Math.PI / 2])]));
  const discs = DISCS.map((c, i) => {
    const r = 0.36 - i * 0.045, x = 0.9 + i * 0.085;
    const m = mesh([-1, 1].flatMap((s) => [part(rod(r, 0.07, r, 24), c, [s * x, 0, 0], [0, 0, Math.PI / 2]), part(rod(r * 0.42, 0.076, r * 0.42, 18), '#fff6e6', [s * x, 0, 0], [0, 0, Math.PI / 2])]));
    o.add(m);
    return m;
  });
  const load = (n: number) => discs.forEach((d, i) => { d.visible = i < Math.max(1, Math.min(MAX_DISCS, n)); });
  load(2);
  return { o, load };
}
export const dumbbellParts = (c: string, x = 0, y = 0, z = 0) => [
  part(rod(0.03, 0.3), CHROME, [x, y, z], [0, 0, Math.PI / 2]),
  ...[-1, 1].map((s) => part(rod(0.12, 0.13, 0.12, 6), c, [x + s * 0.16, y, z], [0, 0, Math.PI / 2])),
];

function sign() {
  const c = document.createElement('canvas'), W = (c.width = 512), H = (c.height = 128), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const x = c.getContext('2d')!;
    x.fillStyle = '#23205a'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#ffc247'; x.lineWidth = 7; x.strokeRect(9, 9, W - 18, H - 18);
    x.fillStyle = '#ff6f8f'; x.font = "70px 'Shrikhand', serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('Beach Gym', W / 2, H / 2 + 4);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.load("70px 'Shrikhand'").then(draw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.575), new THREE.MeshBasicMaterial({ map: t }));
  return m;
}

export function makeGym() {
  const o = new THREE.Group(), [bench, curl, punch] = SPOTS.gym;
  o.name = 'gym';
  const deck: THREE.BufferGeometry[] = [], n = 11;
  for (let i = 0; i < n; i++) deck.push(part(box(GYM.w / n - 0.03, 0.14, GYM.d), i % 2 ? PLANK : WOOD, [GYM.x - GYM.w / 2 + (i + 0.5) * (GYM.w / n), DECK_TOP - 0.07, GYM.z]));
  o.add(mesh(deck));

  // Bench, with the bar waiting on its rack.
  const b = new THREE.Group();
  b.position.set(bench.x, DECK_TOP, bench.z);
  b.rotation.y = bench.face;
  b.add(mesh([
    part(box(0.5, 0.12, 1.2), RED, [0, 0.46, -0.12]), part(box(0.52, 0.04, 1.22), IRON, [0, 0.39, -0.12]),
    ...[-0.6, 0.34].flatMap((z) => [part(box(0.08, 0.38, 0.08), IRON, [0, 0.2, z]), part(box(0.6, 0.06, 0.1), IRON, [0, 0.03, z])]),
    ...[-0.72, 0.72].flatMap((x) => [part(box(0.09, 1.5, 0.09), IRON, [x, 0.75, -0.82]), part(box(0.09, 0.06, 0.24), IRON, [x, 1.42, -0.72]), part(box(0.09, 0.14, 0.05), IRON, [x, 1.48, -0.62]), part(box(0.12, 0.06, 0.6), IRON, [x, 0.03, -0.75])]),
    part(box(1.44, 0.07, 0.07), IRON, [0, 0.7, -0.86]),
  ]));
  const bar = barbell();
  bar.o.position.set(0, 1.49, -0.72);
  bar.o.name = 'rackbar';
  b.add(bar.o);
  o.add(b);

  // Dumbbell rack with the sign on top.
  const r = new THREE.Group();
  r.position.set(curl.x, DECK_TOP, GYM.z - GYM.d / 2 + 0.32);
  const bells = [RED, '#2f7df2', '#ffc247', '#2ec4b6'];
  r.add(mesh([
    ...[-1.2, 1.2].map((x) => part(box(0.09, 1.0, 0.4), IRON, [x, 0.5, 0])),
    ...[0.34, 0.74].map((y) => part(box(2.4, 0.06, 0.42), IRON, [0, y, 0.04], [0.18, 0, 0])),
    ...bells.flatMap((c, i) => [...dumbbellParts(c, -0.84 + i * 0.56, 0.48, 0.08), ...dumbbellParts(bells[3 - i], -0.84 + i * 0.56, 0.88, 0.08)]),
  ]));
  o.add(r);
  // The sign leans at the front edge, where nobody stands in the way.
  const s = sign(), w = new THREE.Group();
  s.position.z = 0.04;
  w.add(s, mesh([part(box(2.4, 0.66, 0.06), WOOD)]));
  w.position.set(GYM.x + 2.35, 0.38, GYM.z + GYM.d / 2 + 0.22);
  w.rotation.x = -0.2;
  o.add(w);

  // Punching bag on a bamboo arm.
  const p = new THREE.Group(), swing = new THREE.Group();
  p.position.set(punch.x, DECK_TOP, punch.z);
  p.rotation.y = punch.face;
  p.add(mesh([part(rod(0.09, 3.2), '#c99a5b', [0, 1.6, 1.62]), part(rod(0.07, 1.1), '#c99a5b', [0, 3.05, 1.2], [Math.PI / 2, 0, 0]), part(rod(0.05, 0.8), '#c99a5b', [0, 2.75, 1.36], [Math.PI / 4, 0, 0]), part(rod(0.32, 0.12), IRON, [0, 0.06, 1.62])]));
  swing.position.set(0, 3.0, 1.0);
  swing.name = 'bag';
  swing.add(mesh([part(rod(0.015, 0.95), CHROME, [0, -0.48, 0]), part(new THREE.CapsuleGeometry(0.29, 0.8, 8, 22), RED, [0, -1.62, 0]), part(rod(0.297, 0.12, 0.297, 22), '#fff6e6', [0, -1.36, 0]), part(rod(0.297, 0.12, 0.297, 22), '#fff6e6', [0, -1.86, 0])]));
  p.add(swing);
  o.add(p);

  // Somebody's kettlebell and ball, left out.
  o.add(mesh([
    part(ball(0.2), '#7b45e0', [GYM.x - 2.9, DECK_TOP + 0.18, GYM.z + 1.15]), part(new THREE.TorusGeometry(0.12, 0.032, 8, 18), IRON, [GYM.x - 2.9, DECK_TOP + 0.41, GYM.z + 1.15]),
    part(ball(0.36, 26, 18), '#2ec4b6', [GYM.x + 2.85, DECK_TOP + 0.35, GYM.z - 1.2]),
  ]));
  return o;
}
