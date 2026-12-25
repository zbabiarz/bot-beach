// Palms with ringed, curving trunks and feathery leaves.
import * as THREE from 'three';
import { ball, join, leafy, part, rng, toy } from './kit';

const DEEP = new THREE.Color('#1f7a45'), FRESH = new THREE.Color('#7cc24a'), TIP = new THREE.Color('#d6d65a');

/** One leaf reaching along +x: a rib with fat leaflets down both sides. `droop` bends it to the ground. */
export function frond(len: number, droop: number, rand: () => number) {
  const v: number[] = [], c: number[] = [], k = new THREE.Color(), n = 17;
  const rib = (u: number) => new THREE.Vector3(len * (u - 0.16 * droop * u * u), 0.62 * Math.sin(u * 1.9) * (1.3 - droop * 0.4) - droop * 1.75 * u ** 2.3, 0);
  const tri = (pts: [THREE.Vector3, number][]) => pts.forEach(([p, m]) => {
    v.push(p.x, p.y, p.z);
    k.copy(DEEP).lerp(FRESH, Math.min(1, m)).lerp(TIP, Math.max(0, m - 0.8) * 1.4).toArray(c, c.length);
  });
  for (let i = 0; i < 12; i++) {
    const a = rib(i / 12), b = rib((i + 1) / 12), w = new THREE.Vector3(0, 0, 0.045 * (1 - i / 13));
    tri([[a.clone().add(w), 0.6], [a.clone().sub(w), 0.6], [b.clone().add(w), 0.6]]);
    tri([[a.clone().sub(w), 0.6], [b.clone().sub(w), 0.6], [b.clone().add(w), 0.6]]);
  }
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const u = 0.1 + 0.9 * (i / (n - 1)), at = rib(u), l = len * 0.36 * Math.sin((0.16 + u * 0.72) * Math.PI) ** 0.8 * (0.92 + rand() * 0.16);
    const ahead = 0.35 + u * 0.75, dir = new THREE.Vector3(ahead, -0.28 - droop * 0.22, s).normalize(), side = new THREE.Vector3(1, 0, -s * ahead).normalize().multiplyScalar(0.085 + 0.02 * len);
    const mid = at.clone().addScaledVector(dir, l * 0.45).add(new THREE.Vector3(0, 0.05, 0)), tip = at.clone().addScaledVector(dir, l).add(new THREE.Vector3(0, -l * 0.28, 0));
    const p = mid.clone().add(side), q = mid.clone().sub(side), m = 0.25 + u * 0.5;
    tri([[at, m * 0.4], [p, m], [q, m]]);
    tri([[p, m], [tip, m + 0.45], [q, m]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  // Lean every face toward the sky, so leaves glow softly instead of flickering light and dark.
  const N = g.attributes.normal, q = new THREE.Vector3();
  for (let i = 0; i < N.count; i++) { q.fromBufferAttribute(N, i); if (q.y < 0) q.negate(); q.y += 0.7; q.normalize(); N.setXYZ(i, q.x, q.y, q.z); }
  return g;
}

function trunk(h: number, lean: number) {
  const R = 14, rows = 72, v: number[] = [], c: number[] = [], idx: number[] = [], k = new THREE.Color();
  const light = new THREE.Color('#b98a5c'), dark = new THREE.Color('#7d5233');
  let px = 0, py = -0.3;
  for (let i = 0; i <= rows; i++) {
    const u = i / rows, a = lean * (0.35 + u * 1.1), ring = (u * 13) % 1;
    if (i) { px += Math.sin(a) * (h / rows); py += Math.cos(a) * (h / rows); }
    const r = 0.3 - 0.13 * u + 0.2 * Math.exp(-u * 11) + 0.035 * ring;
    k.copy(dark).lerp(light, 0.25 + 0.75 * Math.min(1, ring * 1.6));
    for (let j = 0; j < R; j++) {
      const t = (j / R) * Math.PI * 2;
      v.push(px + Math.cos(t) * r * Math.cos(a), py - Math.cos(t) * r * Math.sin(a), Math.sin(t) * r);
      k.toArray(c, c.length);
      if (i < rows) { const n = (j + 1) % R, A = i * R + j, B = i * R + n; idx.push(A, A + R, B, B, A + R, B + R); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, x: px, y: py };
}

const solid = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

export function palm(h: number, lean: number, seed: number) {
  const o = new THREE.Group(), rand = rng(seed), top = new THREE.Group(), t = trunk(h, lean);
  o.add(solid(t.g, toy));
  top.position.set(t.x, t.y, 0);
  top.name = 'sway';
  const leaves: THREE.BufferGeometry[] = [];
  const tier = (n: number, droop: number, up: number, off: number, len: number) => {
    for (let i = 0; i < n; i++) leaves.push(frond(len * (0.9 + rand() * 0.2), droop + rand() * 0.2, rand).rotateZ(up).rotateY((i / n) * Math.PI * 2 + off + rand() * 0.25));
  };
  tier(8, 1.15, 0.02, 0, 3.2);
  tier(6, 0.75, 0.38, 0.4, 3.0);
  tier(4, 0.4, 0.85, 0.2, 2.2);
  top.add(solid(join(leaves), leafy));
  top.add(solid(join([0, 1, 2, 3].map((i) => part(ball(0.19, 14, 10), i % 2 ? '#6b4326' : '#7f5230', [Math.cos(i * 1.7) * 0.26, -0.24 - (i % 2) * 0.1, Math.sin(i * 1.7) * 0.26]))), toy));
  o.add(top);
  return o;
}

/** A leafy clump that hugs the sand. */
export function bush(size: number, rand: () => number) {
  const g = Array.from({ length: 11 }, (_, i) => frond(1.35 * size, 0.55 + rand() * 0.4, rand).rotateZ(0.55 + rand() * 0.5).rotateY((i / 11) * 6.28 + rand() * 0.4));
  return solid(join(g), leafy);
}
