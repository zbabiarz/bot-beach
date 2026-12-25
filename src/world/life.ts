// Everything on the beach that isn't a bot: crabs, a shark, gulls and a little sailboat.
import * as THREE from 'three';
import { ball, box, mesh, part, rod, toy } from './kit';
import { groundHeight } from './scenery';
import { seaHeight } from './sea';

const RED = '#f4523b', DARK = '#c93422', WHITE = '#fffaf0', INK = '#241a3a';
const E = THREE.MathUtils;

interface Crab { o: THREE.Group; legs: THREE.Object3D[]; claws: THREE.Object3D[]; x0: number; x1: number; z: number; to: number; rest: number; hop: number; fear: number; seed: number }
/** Where each crab lives: [from x, to x, z]. All are clear of the furniture. */
const HOMES: [number, number, number][] = [[-4.5, 3.4, -4.6], [3.4, 8.6, 8.4]];

function makeCrab(size: number) {
  const o = new THREE.Group(), legs: THREE.Object3D[] = [], claws: THREE.Object3D[] = [];
  o.add(mesh([
    part(ball(0.26), RED, [0, 0.2, 0], [0, 0, 0], [1.15, 0.68, 0.85]), part(ball(0.2), '#ffd9b8', [0, 0.15, 0.06], [0, 0, 0], [1.1, 0.55, 0.9]),
    ...[-1, 1].flatMap((s) => [part(rod(0.022, 0.16), RED, [s * 0.09, 0.42, 0.1]), part(ball(0.062), WHITE, [s * 0.09, 0.52, 0.11]), part(ball(0.034), INK, [s * 0.09, 0.525, 0.158])]),
  ]));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      g.position.set(s * 0.2, 0.16, -0.12 + i * 0.1);
      g.add(mesh([part(new THREE.CapsuleGeometry(0.026, 0.15, 4, 8), DARK, [s * 0.1, 0.02, 0], [0, 0, s * -1.2]), part(new THREE.CapsuleGeometry(0.022, 0.12, 4, 8), DARK, [s * 0.2, -0.07, 0], [0, 0, s * 0.35])]));
      o.add(g);
      legs.push(g);
    }
    const c = new THREE.Group();
    c.position.set(s * 0.3, 0.26, 0.14);
    c.add(mesh([part(new THREE.CapsuleGeometry(0.034, 0.12, 4, 8), DARK, [0, 0.02, 0], [0, 0, s * -0.7]), part(ball(0.11), RED, [s * 0.09, 0.15, 0], [0, 0, s * -0.3], [0.85, 1.1, 0.6]), part(new THREE.ConeGeometry(0.05, 0.15, 10), RED, [s * 0.04, 0.29, 0], [0, 0, s * 0.2]), part(new THREE.ConeGeometry(0.04, 0.13, 10), RED, [s * 0.15, 0.27, 0], [0, 0, s * -0.35])]));
    o.add(c);
    claws.push(c);
  }
  o.scale.setScalar(size);
  return { o, legs, claws };
}

/** Points on the shark's belly, for drawing its smile. */
function belly(x: number, z: number, out = 1.02) {
  const n = z / 1.65, r = 0.62 * (1 - 0.2 * n * n);
  return new THREE.Vector3(x, -r * out * Math.sqrt(Math.max(0, 1 - n * n - (x / r) ** 2)), z);
}
function makeShark() {
  const o = new THREE.Group(), tail = new THREE.Group();
  // One smooth body: blue on top, cream underneath.
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, c = new Float32Array(p.count * 3);
  const top = new THREE.Color('#5b83b5'), low = new THREE.Color('#fff4e4'), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), slim = z < 0 ? 1 - 0.62 * z * z : 1 - 0.2 * z * z;
    p.setXYZ(i, x * 0.62 * slim, y * 0.62 * slim + (z < 0 ? 0.08 * z * z : 0), z * 1.65);
    k.copy(low).lerp(top, E.smoothstep(y, -0.22, -0.02)).toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  const body = new THREE.Mesh(g, toy);
  body.castShadow = true;
  const fin = (w: number, h: number, back: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.quadraticCurveTo(-w * 0.1, h * 0.75, -back, h); s.quadraticCurveTo(-w * 0.1 + w * 0.3, h * 0.5, w / 2, 0);
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 2, curveSegments: 8 });
    e.translate(0, 0, -0.025);
    return e;
  };
  const BLUE = '#4f77a8';
  o.add(body, mesh([
    // Shapes are drawn along x, so turn them to run nose to tail.
    part(fin(0.85, 0.85, 0.5), BLUE, [0, 0.5, -0.1], [0, -Math.PI / 2, 0]),
    ...[-1, 1].map((s) => part(fin(0.6, 0.75, 0.42), BLUE, [s * 0.5, -0.15, 0.35], [0, -Math.PI / 2, s * -1.9])),
    ...[-1, 1].flatMap((s) => [part(ball(0.13), WHITE, [s * 0.44, 0.02, 1.08], [0, 0, 0], [0.6, 1, 1]), part(ball(0.07), INK, [s * 0.485, -0.03, 1.13], [0, 0, 0], [0.6, 1, 1])]),
    // A big friendly grin on the underside.
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((a) => belly(a * 0.31, 0.74 + 0.24 * a * a))), 30, 0.03, 8), INK),
    ...[-0.6, -0.2, 0.2, 0.6].map((a) => { const q = belly(a * 0.31, 0.74 + 0.24 * a * a + 0.055, 1.05); return part(new THREE.ConeGeometry(0.036, 0.085, 5), '#ffffff', [q.x, q.y, q.z], [-Math.PI / 2, 0, 0]); }),
    ...[-1, 1].map((s) => part(ball(0.07), '#ff9aa8', [...belly(s * 0.4, 0.98, 0.97).toArray()], [0, 0, 0], [1, 0.5, 1])),
  ]));
  tail.position.set(0, 0.1, -1.5);
  tail.add(mesh([part(fin(0.5, 0.85, 0.55), BLUE, [0, 0, -0.05], [0, -Math.PI / 2, 0]), part(fin(0.42, 0.55, 0.42), BLUE, [0, 0.05, -0.05], [0, -Math.PI / 2, Math.PI])]));
  o.add(tail);
  return { o, tail };
}

export class Life {
  readonly group = new THREE.Group();
  private crabs: Crab[];
  private shark = makeShark();
  private gulls: { o: THREE.Group; wings: THREE.Mesh[]; r: number; s: number; y: number; a: number }[] = [];
  private boat: THREE.Group;
  private drops: THREE.InstancedMesh;
  private wet: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private clock = 8;
  private side = 1;
  private was = 0;
  private hits: THREE.Mesh[] = [];

  constructor() {
    this.crabs = HOMES.map(([x0, x1, z], i) => {
      const c = makeCrab(i ? 0.95 : 1.25), hit = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.25;
      hit.userData.crab = i;
      c.o.add(hit);
      this.hits.push(hit);
      const x = (x0 + x1) / 2;
      c.o.position.set(x, groundHeight(x, z), z);
      this.group.add(c.o);
      return { ...c, x0, x1, z, to: x, rest: 1 + i, hop: 0, fear: 0, seed: i * 2.3 };
    });
    this.shark.o.rotation.order = 'YXZ';
    this.shark.o.scale.setScalar(1.2);
    this.shark.o.visible = false;
    this.group.add(this.shark.o);

    for (let i = 0; i < 4; i++) {
      const o = new THREE.Group();
      o.add(mesh([part(ball(0.3), WHITE, [0, 0, 0], [0, 0, 0], [0.6, 0.55, 1.35]), part(ball(0.17), WHITE, [0, 0.12, 0.42]), part(new THREE.ConeGeometry(0.06, 0.2, 8), '#ffb02e', [0, 0.1, 0.64], [Math.PI / 2, 0, 0])]));
      const wings = [-1, 1].map((s) => {
        const w = mesh([part(box(0.75, 0.035, 0.34), WHITE, [s * 0.42, 0, 0]), part(box(0.5, 0.035, 0.24), '#8d93a8', [s * 1.0, 0, -0.06], [0, s * 0.25, 0])]);
        w.castShadow = false;
        o.add(w);
        return w;
      });
      this.gulls.push({ o, wings, r: 9 + i * 3.4, s: (i % 2 ? -1 : 1) * (0.16 - i * 0.015), y: 8.2 + i * 1.3, a: i * 1.9 });
      o.scale.setScalar(1.25);
      this.group.add(o);
    }

    this.boat = new THREE.Group();
    const sail = (w: number, h: number) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.quadraticCurveTo(w * 0.35, h * 0.45, 0, h); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); };
    this.boat.add(mesh([part(ball(1, 24, 14), '#e8505b', [0, 0.35, 0], [0, 0, 0], [2.6, 0.75, 0.85]), part(rod(0.07, 6), '#7d5233', [0, 3.4, 0]), part(sail(2.4, 5), WHITE, [0.15, 1.2, 0]), part(sail(1.9, 4), '#ffc247', [-0.15, 1.2, 0], [0, Math.PI, 0])]));
    this.boat.scale.setScalar(1.35);
    this.boat.traverse((m) => { m.castShadow = false; });
    this.group.add(this.boat);

    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshStandardMaterial({ color: '#eafcff', roughness: 0.2 }), 130);
    this.drops.frustumCulled = false;
    for (let i = 0; i < 130; i++) this.wet.push({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0 });
    this.group.add(this.drops);
  }

  splash(x: number, z: number, n: number, up: number) {
    for (const d of this.wet) {
      if (d.life > 0) continue;
      const a = Math.random() * 6.28, r = Math.random() * 1.9;
      d.p.set(x + Math.cos(a) * 0.4, seaHeight(x, z), z + Math.sin(a) * 0.4);
      d.v.set(Math.cos(a) * r, up * (0.5 + Math.random() * 0.6), Math.sin(a) * r);
      d.life = 1.5;
      if (!--n) return;
    }
  }

  /** True when the click landed on a crab, which jumps and scuttles off. */
  poke(ray: THREE.Raycaster) {
    const h = ray.intersectObjects(this.hits, false)[0];
    if (!h) return false;
    const c = this.crabs[h.object.userData.crab as number];
    c.hop = 1;
    c.fear = 2.5;
    c.rest = 0;
    c.to = Math.abs(c.o.position.x - c.x0) > Math.abs(c.x1 - c.o.position.x) ? c.x0 : c.x1;
    return true;
  }
  over(ray: THREE.Raycaster) { return ray.intersectObjects(this.hits, false).length > 0; }

  update(dt: number, t: number, people: Iterable<{ pos: THREE.Vector3 }>) {
    const all = [...people];
    for (const c of this.crabs) this.crab(c, dt, t, all);
    this.swim(dt, t);
    for (const g of this.gulls) {
      const a = g.a + t * g.s, flap = Math.sin(t * 5 + g.a * 3) * (0.35 + 0.35 * Math.sin(t * 0.5 + g.a));
      g.o.position.set(Math.cos(a) * g.r * 1.5, g.y + Math.sin(t * 0.6 + g.a) * 0.6, -17 + Math.sin(a) * g.r * 0.8);
      g.o.rotation.set(0, Math.atan2(-Math.sin(a) * 1.5 * Math.sign(g.s), Math.cos(a) * 0.8 * Math.sign(g.s)), Math.sign(g.s) * -0.25);
      g.wings[0].rotation.z = -flap;
      g.wings[1].rotation.z = flap;
    }
    // The boat takes a few minutes to cross, then comes round again.
    this.boat.position.set(((t * 0.35 + 85) % 130) - 65, -0.1 + Math.sin(t * 0.9) * 0.2, -78);
    this.boat.rotation.z = Math.sin(t * 0.8) * 0.05;
    this.rain(dt);
  }

  private crab(c: Crab, dt: number, t: number, people: { pos: THREE.Vector3 }[]) {
    const p = c.o.position;
    const near = people.find((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 1.7);
    if (near && c.fear <= 0) { c.fear = 1.2; c.rest = 0; c.to = E.clamp(p.x + (p.x >= near.pos.x ? 3 : -3), c.x0, c.x1); }
    c.fear -= dt;
    c.hop = Math.max(0, c.hop - dt * 2);
    const d = c.to - p.x, moving = c.rest <= 0 && Math.abs(d) > 0.05;
    if (moving) p.x += Math.sign(d) * Math.min(Math.abs(d), dt * (c.fear > 0 ? 3.4 : 1.1));
    else if ((c.rest -= dt) <= 0) { if (Math.abs(d) <= 0.05) { c.to = c.x0 + Math.random() * (c.x1 - c.x0); c.rest = 1.5 + Math.random() * 4; } }
    if (moving && Math.abs(c.to - p.x) <= 0.05) c.rest = 1.5 + Math.random() * 4;
    const w = t * (c.fear > 0 ? 34 : 17) + c.seed;
    p.y = groundHeight(p.x, c.z) + Math.sin(c.hop * Math.PI) * 0.8 + (moving ? Math.abs(Math.sin(w)) * 0.03 : 0);
    c.legs.forEach((l, i) => { l.rotation.z = moving ? Math.sin(w + i * 2.1) * 0.35 : 0; });
    const wave = c.fear > 0 || (!moving && Math.sin(t * 0.9 + c.seed) > 0.4);
    c.claws.forEach((k, i) => { k.rotation.z = (i ? -1 : 1) * (wave ? 0.1 + Math.abs(Math.sin(t * 8 + i)) * 0.55 : 0.1); });
  }

  /** A 40 second show, all of it out behind the wave: a fin cruising past, a peek over the top, then a leap. */
  private swim(dt: number, t: number) {
    this.clock += dt;
    if (this.clock > 40) { this.clock = 0; this.was = 0; this.side = -this.side; }
    const c = this.clock, s = this.shark.o, d = this.side;
    this.shark.tail.rotation.y = Math.sin(t * 7) * 0.45;
    s.visible = true;
    if (c < 14) {
      const x = d * (-20 + (c / 14) * 40), z = -27 + Math.sin(c * 0.8) * 0.4;
      s.position.set(x, seaHeight(x, z) - 0.1 + Math.sin(t * 1.6) * 0.06, z);
      s.rotation.set(0, d * Math.PI / 2, Math.sin(t * 3) * 0.06);
    } else if (c > 18 && c < 25) {
      const u = (c - 18) / 7, x = d * 2.2, z = -20.5, up = E.smoothstep(u, 0, 0.16) * (1 - E.smoothstep(u, 0.84, 1));
      if (this.was < 18) this.splash(x, z, 16, 3.2);
      s.position.set(x, seaHeight(x, z) - 2.4 + up * 3.3 + Math.sin(t * 2) * 0.06, z);
      s.rotation.set(-1.25, Math.sin(t * 1.3) * 0.45, 0);
    } else if (c > 30 && c < 32.2) {
      const u = (c - 30) / 2.2, x = d * (4 - u * 8), z = -19.5;
      if (this.was < 30) this.splash(x, z, 24, 6);
      s.position.set(x, -1.6 + 27 * u * (1 - u), z);
      s.rotation.set(-1.0 * (1 - 2 * u), -d * Math.PI / 2, 0);
    } else {
      if (this.was < 32.2 && c >= 32.2) this.splash(d * -4, -19.5, 26, 6);
      s.visible = false;
    }
    this.was = c;
  }

  private d = new THREE.Object3D();
  private rain(dt: number) {
    this.wet.forEach((w, i) => {
      w.life -= dt;
      if (w.life > 0) { w.v.y -= 9 * dt; w.p.addScaledVector(w.v, dt); }
      this.d.position.copy(w.p);
      this.d.scale.setScalar(w.life > 0 ? Math.min(1, w.life) : 0);
      this.d.updateMatrix();
      this.drops.setMatrixAt(i, this.d.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
