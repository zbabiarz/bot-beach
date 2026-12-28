import * as THREE from 'three';
import { wetSand } from './sea';
import { boardGeometry, boardPaint } from './board';
import { makeGym } from './gym';
import { boombox } from './props';
import { rng } from './kit';
import { bush, palm } from './plants';
import { DECK_TOP, FAR_PALMS, GYM, NET, SAND, SPOTS, TABLE, TIKI, UMBRELLA } from './layout';

const mat = (color: string, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
const M = {
  wood: mat('#8a5330'), dark: mat('#5e3621'), bamboo: mat('#c99a5b'), straw: mat('#d9b06c', 0.95), leaf: mat('#5f9a3c', 0.6),
  leaf2: mat('#4a8434', 0.6), white: mat('#fff6ea'), rope: mat('#e9d3a6'), rock: mat('#7a6470', 0.95), trunk: mat('#9a6641', 0.9),
};
M.leaf.side = M.leaf2.side = THREE.DoubleSide;

function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, r: [number, number, number] = [0, 0, 0]) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.rotation.set(...r);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
const cyl = (r: number, h: number, r2 = r) => new THREE.CylinderGeometry(r, r2, h, 14);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

export function sandHeight(x: number, z: number) {
  const shore = z < -5 ? -0.17 * (-5 - z) : 0;
  const dunes = 0.05 * Math.sin(x * 0.9 + z * 0.4) + 0.04 * Math.sin(x * 0.35 - z * 1.1);
  const rim = Math.max(0, Math.abs(x) - 15) * 0.06;
  // Level the sand under the gym floor.
  const gym = Math.max(Math.abs(x - GYM.x) - GYM.w / 2, Math.abs(z - GYM.z) - GYM.d / 2);
  return (shore + dunes * Math.min(1, Math.max(0, (z + 7) / 3))) * Math.min(1, Math.max(0, gym - 0.3)) + rim;
}
/** What feet stand on: sand, or the gym floor. */
export const groundHeight = (x: number, z: number) => (Math.abs(x - GYM.x) < GYM.w / 2 && Math.abs(z - GYM.z) < GYM.d / 2 ? DECK_TOP : sandHeight(x, z));

function sand() {
  const g = new THREE.PlaneGeometry(110, 64, 200, 150);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 18);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), rand = rng(7);
  const dry = new THREE.Color('#fbe0b4'), wet = new THREE.Color('#c39a7e'), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, sandHeight(x, z) + (rand() - 0.5) * 0.035);
    k.copy(wet).lerp(dry, THREE.MathUtils.smoothstep(z, -6.8, -4.2)).multiplyScalar(0.97 + rand() * 0.06).toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, wetSand(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  m.receiveShadow = true;
  return m;
}

/** A soft round glow. */
export function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffffff66'); g.addColorStop(1, '#fff0');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function tiki() {
  const o = new THREE.Group(), rand = rng(42);
  o.position.set(TIKI.x, 0, TIKI.z);
  add(o, box(5, 1.02, 0.8), M.dark, 0, 0.51, 0.35);
  for (let i = 0; i < 24; i++) add(o, cyl(0.1, 1.02), i % 3 ? M.bamboo : M.wood, -2.42 + i * 0.21, 0.51, 0.77);
  add(o, box(5.4, 0.14, 1.15), M.wood, 0, 1.09, 0.35);
  for (const x of [-2.5, 2.5]) for (const z of [-1.5, 0.95]) add(o, cyl(0.12, 3.5), M.bamboo, x, 1.75, z);
  add(o, box(5.1, 0.5, 0.1), M.wood, 0, 0.5, -1.5);
  // Roof: stacked cones, then loose straw for the shaggy edge.
  for (let i = 0; i < 3; i++) add(o, new THREE.ConeGeometry(3.75 - i * 1.05, 1.15, 4 * 8), M.straw, 0, 3.75 + i * 0.52, -0.25).scale.z = 0.72;
  const N = 420, straw = new THREE.InstancedMesh(box(0.1, 0.62, 0.05), M.straw, N), d = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const tier = i % 3, a = rand() * Math.PI * 2, r = (3.68 - tier * 1.05) * (0.97 + rand() * 0.05);
    d.position.set(Math.cos(a) * r, 3.22 + tier * 0.52 + rand() * 0.12, -0.25 + Math.sin(a) * r * 0.72);
    d.rotation.set(0, -a + Math.PI / 2, 0);
    d.rotateX(-0.75 + rand() * 0.25);
    d.updateMatrix();
    straw.setMatrixAt(i, d.matrix);
    straw.setColorAt(i, tint.setHSL(0.1, 0.35, 0.75 + rand() * 0.25));
  }
  straw.castShadow = true;
  o.add(straw);
  // String lights along the front.
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe9b0', toneMapped: false });
  const halo = new THREE.SpriteMaterial({ map: softDot(), color: '#ffb45e', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 9; i++) {
    const u = i / 8, m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), glow);
    m.position.set(-2.4 + u * 4.8, 3.0 - 0.32 * Math.sin((u * 2 % 1 || 0) * Math.PI), 1.05);
    const h = new THREE.Sprite(halo);
    h.position.copy(m.position);
    h.scale.setScalar(0.75);
    o.add(m, h);
  }
  for (const s of SPOTS.work.slice(0, 2)) {
    add(o, cyl(0.3, 0.1), M.wood, s.x - TIKI.x, 0.67, s.z - TIKI.z);
    add(o, cyl(0.06, 0.66), M.dark, s.x - TIKI.x, 0.33, s.z - TIKI.z);
  }
  // A drink with a slice of fruit, and a small plant.
  add(o, cyl(0.12, 0.3, 0.09), new THREE.MeshStandardMaterial({ color: '#ff6f61', roughness: 0.2 }), 0, 1.31, 0.55);
  add(o, cyl(0.12, 0.03), mat('#ffc93c'), 0.1, 1.48, 0.55, [Math.PI / 2, 0, 0]);
  add(o, cyl(0.15, 0.24, 0.11), M.white, 2.25, 1.28, 0.4);
  for (let i = 0; i < 6; i++) add(o, new THREE.ConeGeometry(0.06, 0.4, 6), M.leaf, 2.25 + Math.cos(i) * 0.07, 1.55, 0.4 + Math.sin(i) * 0.07, [Math.sin(i) * 0.4, 0, -Math.cos(i) * 0.4]);
  return o;
}

function table() {
  const o = new THREE.Group();
  o.position.set(TABLE.x, 0, TABLE.z);
  for (let i = 0; i < 5; i++) add(o, box(TABLE.len, 0.13, 0.31), i % 2 ? M.wood : mat('#95603a'), 0, 0.9, -0.66 + i * 0.33);
  for (const x of [-1, 1]) for (const z of [-0.55, 0.55]) add(o, box(0.2, 0.86, 0.2), M.dark, x * (TABLE.len / 2 - 0.4), 0.43, z);
  for (const s of SPOTS.work.slice(2)) {
    const c = new THREE.Group(), back = s.face === 0 ? -1 : 1;
    c.position.set(s.x - TABLE.x, 0, s.z - TABLE.z);
    add(c, box(0.72, 0.1, 0.62), M.wood, 0, 0.48, 0);
    // Low backs, so nobody is hidden behind a chair.
    add(c, box(0.72, 0.22, 0.08), M.wood, 0, 0.78, back * 0.3);
    for (const x of [-0.3, 0.3]) for (const z of [-0.25, 0.25]) add(c, box(0.08, z * back > 0 ? 0.9 : 0.46, 0.08), M.dark, x, z * back > 0 ? 0.45 : 0.23, z);
    o.add(c);
  }
  return o;
}

function umbrella() {
  const o = new THREE.Group();
  o.position.set(UMBRELLA.x, 0, UMBRELLA.z - 0.7);
  add(o, cyl(0.07, 3.3), M.white, 0, 1.6, 0);
  const canopy = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const g = new THREE.SphereGeometry(2.5, 6, 8, (i / 12) * Math.PI * 2, Math.PI / 6, 0, 1.05);
    const m = mat(i % 2 ? '#fff6ea' : '#ff5d73', 0.8);
    m.side = THREE.DoubleSide;
    add(canopy, g, m);
  }
  canopy.scale.y = 0.62;
  canopy.position.y = 1.75;
  o.add(canopy);
  add(o, new THREE.SphereGeometry(0.12, 12, 10), M.white, 0, 3.32, 0);
  o.rotation.z = -0.1;
  const all = new THREE.Group();
  all.add(o);
  const towels = [...SPOTS.nap.map((s) => ({ ...s, z: s.z })), ...SPOTS.chill];
  const paint = ['#2ec4b6', '#ffb627', '#ff7aa8', '#5bb8ff', '#ffd166'];
  towels.forEach((s, i) => all.add(towel(s, paint[i])));
  return all;
}

function towel(s: { x: number; z: number; face: number }, color: string) {
  const t = new THREE.Group();
  add(t, box(1.15, 0.05, 2.2), mat(color, 0.95), 0, 0.09, 0.25);
  for (const z of [-0.65, 1.15]) add(t, box(1.16, 0.055, 0.16), M.white, 0, 0.09, z);
  t.position.set(s.x, sandHeight(s.x, s.z), s.z);
  t.rotation.y = s.face;
  return t;
}

/** What a bigger crew adds: a towel under anyone on open sand, and palms further along. */
export function makeMore() {
  const group = new THREE.Group(), towels = new Map<string, THREE.Object3D>(), paint = ['#5bb8ff', '#ffd166', '#ff7aa8', '#2ec4b6', '#ff9f5a', '#b28dff'];
  const palms = FAR_PALMS.map(([x, z, h, lean, seed, side]) => {
    const p = palm(h, lean, seed);
    p.position.set(x, sandHeight(x, z), z);
    p.userData.side = side;
    group.add(p);
    return p;
  });
  return {
    group,
    /** `taken` holds the ids of the sand spots in use. */
    show(taken: Set<string>, side: number) {
      for (const p of palms) p.visible = side >= p.userData.side;
      for (const id of taken) if (!towels.has(id)) {
        const n = +id.slice(4), { x, z } = SAND[n], t = towel({ x, z, face: -x * 0.022 }, paint[n % paint.length]);
        towels.set(id, t);
        group.add(t);
      }
      for (const [id, t] of towels) t.visible = taken.has(id);
    },
  };
}

function net() {
  const o = new THREE.Group();
  o.position.set(NET.x, 0, NET.z);
  for (const z of [-1.8, 1.8]) add(o, cyl(0.09, 2.5), M.bamboo, 0, 1.25, z);
  const w = new THREE.MeshStandardMaterial({ color: '#fff6ea', roughness: 0.9 });
  for (let i = 0; i <= 5; i++) add(o, box(0.03, i === 0 || i === 5 ? 0.07 : 0.022, 3.6), w, 0, 1.35 + i * 0.2, 0);
  for (let i = 1; i < 16; i++) add(o, box(0.022, 1, 0.022), w, 0, 1.85, -1.8 + i * 0.225);
  return o;
}

function extras() {
  const o = new THREE.Group(), rand = rng(99), bg = boardGeometry();
  // Boards standing in the sand, decks to the camera.
  ([['#ff5d73', '#ffc247', 0], ['#ffb627', '#ef4056', 2], ['#2ec4b6', '#ff7aa8', 3], ['#5b6cf0', '#ffc247', 1]] as const).forEach(([c, d, style], i) => {
    const m = new THREE.MeshStandardMaterial({ map: boardPaint(c, d, style), roughness: 0.28 });
    const b = add(o, bg, m, 10.9 + i * 0.86, 1.16, -4.3 + (i % 2) * 0.16);
    b.rotation.order = 'ZYX';
    b.rotation.set(-Math.PI / 2 + 0.1, Math.PI, (i - 1.5) * -0.05);
  });
  for (const [x, z, s] of [[-14.6, 3.6, 1], [14.6, 7.6, 1.1], [15.3, 8.6, 0.6], [-15.2, 4.8, 0.55], [13.8, -4.6, 0.7]]) {
    const g = new THREE.IcosahedronGeometry(s, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.12 * Math.sin(p.getX(i) * 5 + p.getZ(i) * 4 + x); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.62 * k, p.getZ(i) * k); }
    g.computeVertexNormals();
    add(o, g, M.rock, x, 0.1, z);
  }
  // Leafy clumps around the edges.
  for (const [x, z, k] of [[-14.4, 10, 1.2], [14.6, 9.6, 1.3], [13.6, 6.2, 0.8], [-13.2, -2.4, 0.9]]) {
    const f = bush(k, rand);
    f.position.set(x, sandHeight(x, z), z);
    o.add(f);
  }
  // Starfish and shells.
  for (let i = 0; i < 9; i++) {
    const x = -11 + rand() * 22, z = -4.6 + rand() * 0.9;
    add(o, new THREE.SphereGeometry(0.1, 10, 6), mat(['#ffd9c7', '#ffb3a7', '#fff1dc'][i % 3]), x, sandHeight(x, z) + 0.03, z).scale.set(1, 0.5, 1.2);
  }
  return o;
}

export function makeScenery() {
  const o = new THREE.Group();
  o.add(sand(), tiki(), table(), umbrella(), net(), extras(), makeGym());
  const music = boombox();
  music.name = 'music';
  o.add(music);
  for (const [x, z, h, lean, seed] of [[-13.8, -1.2, 7, 0.3, 3], [14.2, -1.6, 7.6, -0.32, 11], [-15.8, 7.2, 6, 0.2, 5], [16.4, 5.6, 6.4, -0.2, 17]]) {
    const p = palm(h, lean, seed);
    p.position.set(x, sandHeight(x, z), z);
    o.add(p);
  }
  return o;
}
