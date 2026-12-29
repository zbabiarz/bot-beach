import * as THREE from 'three';
import type { Shape } from '../state';
import { OUTLINE, TAU } from '../shapes';
import { boardGeometry, boardPaint } from './board';
import { barbell, dumbbellParts } from './gym';
import { mesh as join } from './kit';
import { coconut } from './props';
import { softDot } from './scenery';

// ---------- Heads: a sphere whose outline is pushed into each shape ----------
export function headGeometry(shape: Shape): THREE.BufferGeometry {
  const seg = 96, rings = 40, f = OUTLINE[shape], v: number[] = [], idx: number[] = [];
  const edge = Array.from({ length: seg }, (_, i) => f((i / seg) * TAU));
  const mean = edge.reduce((a, b) => a + b) / seg;
  for (let j = 0; j <= rings; j++) {
    const p = (j / rings) * Math.PI, s = Math.sin(p) ** 0.86;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, r = THREE.MathUtils.lerp(mean, edge[i], THREE.MathUtils.smoothstep(s, 0.1, 0.95)) * s;
      v.push(Math.cos(a) * r, Math.sin(a) * r, Math.cos(p) * 0.72);
      if (j < rings) { const n = (i + 1) % seg, A = j * seg + i, B = j * seg + n; idx.push(A, A + seg, B, B, A + seg, B + seg); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- Clothes ----------
type Outfit = 'aloha' | 'wetsuit' | 'shorts' | 'hoodie' | 'tank';
const OUTFITS: Outfit[] = ['aloha', 'wetsuit', 'shorts', 'hoodie', 'tank'];
const LOOK: Partial<Record<Shape, Outfit>> = { flower: 'aloha', hex: 'wetsuit', round: 'shorts', drop: 'hoodie', star: 'tank', square: 'aloha', heart: 'tank', clover: 'shorts', pentagon: 'hoodie', snowflake: 'hoodie' };

function flowers(base: string, petal: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (const [px, py, r] of [[28, 30, 11], [92, 22, 8], [62, 72, 12], [18, 98, 8], [104, 100, 11]]) {
    x.fillStyle = petal;
    for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(px + Math.cos(i * 1.257) * r, py + Math.sin(i * 1.257) * r, r * 0.68, 0, TAU); x.fill(); }
    x.fillStyle = '#ffd166'; x.beginPath(); x.arc(px, py, r * 0.45, 0, TAU); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1.5);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Poses ----------
export interface Pose {
  y: number; rx: number; rz: number; ry: number;
  legL: number; legR: number; legOut: number;
  aLx: number; aLz: number; aRx: number; aRz: number; eL: number; eR: number; eRz: number;
  hx: number; hy: number; hz: number;
}
export const REST: Pose = { y: 0, rx: 0, rz: 0, ry: 0, legL: 0, legR: 0, legOut: 0.06, aLx: 0, aLz: 0.24, aRx: 0, aRz: 0.24, eL: -0.25, eR: -0.25, eRz: 0, hx: 0, hy: 0, hz: 0 };
export type Move = 'stand' | 'walk' | 'type' | 'surf' | 'volley' | 'chill' | 'nap' | 'wave' | 'cheer' | 'bench' | 'curl' | 'punch' | 'huddle' | 'dance' | 'drink' | 'toast' | 'paddle' | 'bob';

/** 0 to 1: how far a jab has landed. Hands take turns. */
export const punchAt = (t: number, hand: number) => Math.max(0, Math.sin(t * 5 + hand * Math.PI)) ** 4;

/** 0 to 1: how far a drink is up to the mouth. A long sip every few seconds. */
export const sipAt = (t: number) => THREE.MathUtils.smoothstep(Math.sin(t * 1.1), 0.25, 0.75);

/** Target pose for a move at time t. `bump` is 0..1 when hitting the ball, or -1 (top) to 1 (bottom) of a turn when surfing. `bar` holds the bench press at 0 (chest) to 1 (up). */
export function poseFor(move: Move, t: number, bump = 0, bar?: number): Pose {
  const s = Math.sin, p = { ...REST };
  switch (move) {
    case 'walk': {
      const w = s(t * 9.5);
      return { ...p, y: Math.abs(Math.cos(t * 9.5)) * 0.05, legL: w * 0.75, legR: -w * 0.75, aLx: -w * 0.6, aRx: w * 0.6, eL: -0.5, eR: -0.5, rz: w * 0.035, hz: -w * 0.05 };
    }
    case 'type':
      return { ...p, legL: -1.45, legR: -1.45, legOut: 0.1, aLx: -0.78 + s(t * 13) * 0.05, aRx: -0.78 + s(t * 11 + 2) * 0.05, aLz: 0.08, aRz: 0.08, eL: -0.85 + s(t * 13) * 0.1, eR: -0.85 + s(t * 11 + 2) * 0.1, eRz: 0, hx: 0.1 + s(t * 0.9) * 0.03, hy: s(t * 0.5) * 0.14 };
    case 'huddle': {
      // Hands on the table, looking round, now and then making a point.
      const say = Math.max(0, s(t * 0.8)) ** 3;
      return { ...p, legL: -1.45, legR: -1.45, legOut: 0.1, aLx: -0.7, aRx: -0.7 - say * 0.55, aLz: 0.16, aRz: 0.16 + say * 0.25, eL: -0.9, eR: -0.9 - say * (0.35 + s(t * 7) * 0.2), hx: 0.06 + s(t * 1.7) * 0.05, hy: s(t * 0.55) * 0.42, rx: 0.04 };
    }
    case 'surf':
      // Sideways on the board, low through the bottom turn, arms swinging round into each turn.
      return { ...p, y: -0.1 - Math.max(0, bump) * 0.1, ry: -1.15 - bump * 0.22, rx: 0.2 + bump * 0.12, rz: s(t * 2.3) * 0.04, legL: -0.15, legR: -0.05, legOut: 0.52, aLz: 1.25 + bump * 0.35, aRz: 1.25 - bump * 0.35, aLx: -0.35 * bump, aRx: 0.25 * bump, eL: -0.3, eR: -0.3, hy: 0.85, hx: -0.05, hz: s(t * 2.3 + 1) * 0.04 };
    case 'paddle': {
      // Flat on the board, one arm reaching while the other pulls.
      const w = t * 5.2;
      return { ...p, y: -0.27, rx: 1.4, legL: 0.06, legR: 0.06, legOut: 0.1, aLx: -1.7 + s(w) * 1.15, aRx: -1.7 - s(w) * 1.15, aLz: 0.4, aRz: 0.4, eL: -0.2, eR: -0.2, hx: -1.0, hz: s(w) * 0.08, rz: s(w) * 0.04 };
    }
    case 'bob':
      // Sitting up on the board, legs in the water, watching for a wave.
      return { ...p, y: -0.3, rx: -0.04, legL: -0.45, legR: -0.45, legOut: 0.75, aLx: -0.45, aRx: -0.45, aLz: 0.2, aRz: 0.2, eL: -0.4, eR: -0.4, hy: s(t * 0.6) * 0.5, rz: s(t * 1.1) * 0.05 };
    case 'drink': case 'toast': {
      const k = sipAt(t), sit = move === 'drink';
      return {
        ...p, y: sit ? 0 : s(t * 1.8) * 0.01, legL: sit ? -1.45 : 0, legR: sit ? -1.45 : 0, legOut: 0.1,
        aLx: sit ? -0.75 : -0.05, aLz: sit ? 0.15 : 0.3, eL: sit ? -0.85 : -0.3,
        aRx: -0.7 - k * 0.5, aRz: 0.16 - k * 0.2, eR: -0.95 - k * 0.55, hx: 0.03 + k * 0.1, hy: (1 - k) * s(t * 0.5) * 0.35, hz: (1 - k) * s(t * 0.8) * 0.1,
      };
    }
    case 'dance': {
      // Two bars of arms up, two bars of side steps, on the beat.
      const b = t * Math.PI * 2, up = Math.floor(t / 4) % 2 === 0, hop = Math.abs(s(b)) * 0.13, sway = s(b / 2);
      return up
        ? { ...p, y: hop, rz: sway * 0.12, ry: sway * 0.25, legL: -hop * 1.5, legR: hop * 1.5, legOut: 0.16, aLz: 2.3 + s(b) * 0.3, aRz: 2.3 - s(b) * 0.3, eL: -0.2, eR: -0.2, hz: -sway * 0.18, hx: -0.1 }
        : { ...p, y: hop * 0.7, rz: sway * 0.2, ry: sway * 0.55, legL: sway * 0.35, legR: -sway * 0.35, legOut: 0.2, aLx: -0.9 - sway * 0.6, aRx: -0.9 + sway * 0.6, aLz: 0.35, aRz: 0.35, eL: -1.3, eR: -1.3, hz: sway * 0.15, hy: sway * 0.3 };
    }
    case 'volley':
      return { ...p, y: bump * 0.22 - 0.03, legL: -0.12, legR: 0.12, legOut: 0.14, aLx: -1.0 - bump * 1.35, aRx: -1.0 - bump * 1.35, aLz: -0.12, aRz: -0.12, eL: -0.3, eR: -0.3, hx: -0.18 - bump * 0.15 };
    case 'chill':
      return { ...p, y: -0.34, rx: -0.32, legL: -1.2, legR: -1.32, legOut: 0.12, aLx: 0.85, aRx: 0.85, aLz: 0.35, aRz: 0.35, eL: 0, eR: 0, hx: 0.2 + s(t * 0.8) * 0.03, hz: s(t * 0.6) * 0.1 };
    case 'nap':
      return { ...p, y: -0.2 + s(t * 1.3) * 0.012, rx: -1.45, legL: 0.02, legR: 0.1, legOut: 0.14, aLx: 0.05, aRx: 0.05, aLz: 0.45, aRz: 0.45, eL: -0.1, eR: -0.1, hx: 0.25, hz: 0.12 + s(t * 0.65) * 0.02 };
    case 'wave':
      return { ...p, y: Math.max(0, s(t * 4)) * 0.05, aRx: 0, aRz: 1.8 + s(t * 8) * 0.1, eR: 0, eRz: 0.75 + s(t * 8) * 0.4, aLz: 0.3, hz: 0.13 + s(t * 4) * 0.05, rz: s(t * 4) * 0.03 };
    case 'bench': {
      // Push up quicker than it comes down.
      const k = bar ?? 0.5 + 0.5 * s(t * 2.2 + 0.5 * s(t * 2.2)), up = (a: number, b: number) => a + (b - a) * k;
      return { ...p, y: 0.22, rx: -1.5, legL: 0.8, legR: 0.8, legOut: 0.34, aLx: up(0.3, -1.48), aRx: up(0.3, -1.48), aLz: 0.3, aRz: 0.3, eL: up(-1.85, -0.08), eR: up(-1.85, -0.08), hx: 0.12 };
    }
    case 'curl': {
      const l = Math.max(0, s(t * 2.4)), r = Math.max(0, -s(t * 2.4));
      return { ...p, legOut: 0.14, aLx: -0.12 - l * 0.35, aRx: -0.12 - r * 0.35, aLz: 0.34, aRz: 0.34, eL: -0.15 - l * 1.85, eR: -0.15 - r * 1.85, rz: (l - r) * 0.05, hz: (r - l) * 0.07, y: -0.02 };
    }
    case 'punch': {
      const l = punchAt(t, 0), r = punchAt(t, 1);
      return { ...p, y: -0.04 + Math.abs(s(t * 5)) * 0.04, ry: (l - r) * 0.35, legL: -0.25, legR: 0.25, legOut: 0.14, aLx: -0.75 - l * 0.8, aRx: -0.75 - r * 0.8, aLz: 0.05, aRz: 0.05, eL: -1.75 + l * 1.7, eR: -1.75 + r * 1.7, hx: 0.05 };
    }
    case 'cheer': {
      const j = Math.abs(s(t * 6));
      return { ...p, y: j * 0.42, aLz: 2.6 + s(t * 12) * 0.15, aRz: 2.6 - s(t * 12) * 0.15, eL: 0, eR: 0, legL: -j * 0.4, legR: j * 0.3, legOut: 0.12 + j * 0.15, hx: -0.18 };
    }
    default:
      return { ...p, y: s(t * 1.8) * 0.008, hz: s(t * 0.9) * 0.05, hy: s(t * 0.5) * 0.25 };
  }
}

const G = {
  torso: new THREE.CapsuleGeometry(0.27, 0.26, 8, 24), limb: new THREE.CapsuleGeometry(0.088, 0.2, 6, 14), sleeve: new THREE.CapsuleGeometry(0.115, 0.1, 6, 14),
  leg: new THREE.CapsuleGeometry(0.125, 0.3, 6, 16), short: new THREE.CylinderGeometry(0.15, 0.185, 0.24, 18), foot: new THREE.SphereGeometry(0.15, 16, 12), hand: new THREE.SphereGeometry(0.118, 16, 12),
  waist: new THREE.CapsuleGeometry(0.285, 0.04, 6, 24), hood: new THREE.TorusGeometry(0.24, 0.1, 12, 28), eye: new THREE.CapsuleGeometry(0.072, 0.15, 6, 14), board: boardGeometry(),
  hit: new THREE.CapsuleGeometry(0.62, 1.5, 4, 8), screen: new THREE.BoxGeometry(0.66, 0.42, 0.03), base: new THREE.BoxGeometry(0.66, 0.035, 0.42),
};
const metal = new THREE.MeshStandardMaterial({ color: '#c9c3cf', roughness: 0.35, metalness: 0.5 });
const glow = new THREE.MeshBasicMaterial({ color: '#dff6ff', toneMapped: false });
const eyeMat = new THREE.MeshBasicMaterial({ color: '#fffdf8', toneMapped: false });
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const HIP = 0.55;
let halo: THREE.SpriteMaterial | null = null;
const shine = () => (halo ??= new THREE.SpriteMaterial({ map: softDot(), color: '#9fe8ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
const brass = new THREE.MeshStandardMaterial({ color: '#ffc247', roughness: 0.3, metalness: 0.4 });
const lens = new THREE.MeshBasicMaterial({ color: '#bff3ff', transparent: true, opacity: 0.4, depthWrite: false });

export class Character {
  readonly root = new THREE.Group();
  readonly board: THREE.Mesh;
  readonly laptop = new THREE.Group();
  readonly hit: THREE.Mesh;
  /** Floats beside anyone doing research. */
  readonly glass = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes = new THREE.Group();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private fore: THREE.Group[] = [];
  private pose: Pose = { ...REST };
  private blink = 2 + Math.random() * 3;
  private own: { dispose(): void }[] = [];

  constructor(shape: Shape, color: string, seed: number) {
    const outfit = LOOK[shape] ?? OUTFITS[seed % OUTFITS.length];
    const base = new THREE.Color(color), tone = { h: 0, s: 0, l: 0 };
    // Pure black would swallow its own shape, so lift it just enough to catch the light.
    if (base.getHSL(tone).l < 0.012) base.setRGB(0.012, 0.012, 0.016);
    color = `#${base.getHexString()}`;
    const skin = this.mat(color, tone.l < 0.05 ? 0.26 : 0.42);
    const shade = (l: number) => `#${base.clone().offsetHSL(0, -0.08, l).getHexString()}`;
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      to.add(o);
      return o;
    };
    const flowered = outfit === 'aloha' || outfit === 'shorts';
    const tex = flowered ? flowers(outfit === 'aloha' ? '#fff1d8' : '#fff6ea', color) : null;
    if (tex) this.own.push(tex);
    const print = this.mat('#ffffff', 0.85, tex);
    const topMat = outfit === 'aloha' ? print : outfit === 'wetsuit' ? this.mat('#23232d', 0.5) : outfit === 'hoodie' ? this.mat(shade(-0.09), 0.9) : outfit === 'tank' ? this.mat(shade(0.13), 0.85) : skin;
    const shortMat = outfit === 'shorts' ? print : outfit === 'wetsuit' ? topMat : this.mat(outfit === 'aloha' ? '#3f7fb5' : '#34354a', 0.85);

    this.root.add(this.body);
    this.body.position.y = HIP;
    mesh(G.torso, skin, this.body, 0, 0.34, 0).scale.z = 0.84;
    if (topMat !== skin) mesh(G.torso, topMat, this.body, 0, 0.345, 0).scale.set(1.07, 1.02, 0.92);
    mesh(G.waist, shortMat, this.body, 0, 0.09, 0).scale.set(1.05, 0.72, 0.93);
    if (outfit === 'hoodie') mesh(G.hood, topMat, this.body, 0, 0.7, -0.03).rotation.x = Math.PI / 2 + 0.2;

    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.155, 0.02, 0);
      mesh(G.leg, outfit === 'wetsuit' ? topMat : skin, leg, 0, -0.24, 0);
      if (outfit !== 'wetsuit') mesh(G.short, shortMat, leg, 0, -0.13, 0);
      mesh(G.foot, skin, leg, 0, -0.48, 0.06).scale.set(0.95, 0.62, 1.35);
      this.body.add(leg);
      this.legs.push(leg);

      const arm = new THREE.Group(), fore = new THREE.Group();
      arm.position.set(s * 0.3, 0.55, 0);
      arm.scale.setScalar(1.18);
      const long = outfit === 'wetsuit' || outfit === 'hoodie';
      mesh(G.limb, long ? topMat : skin, arm, 0, -0.13, 0).scale.setScalar(long ? 1.12 : 1);
      if (outfit === 'aloha') mesh(G.sleeve, topMat, arm, 0, -0.07, 0);
      fore.position.y = -0.27;
      mesh(G.limb, long ? topMat : skin, fore, 0, -0.1, 0).scale.setScalar(long ? 1.12 : 1);
      mesh(G.hand, skin, fore, 0, -0.27, 0);
      arm.add(fore);
      this.body.add(arm);
      this.arms.push(arm);
      this.fore.push(fore);
    }

    // Head, with two eyes placed on whatever surface the shape gives us.
    const hg = headGeometry(shape);
    this.own.push(hg);
    this.head.position.y = 0.66;
    const h = mesh(hg, skin, this.head, 0, 0.56, 0);
    h.scale.setScalar(0.66);
    h.updateMatrixWorld(true);
    const probe = new THREE.Mesh(hg, hitMat), ray = new THREE.Raycaster();
    for (const s of [-1, 1]) {
      const x = s * 0.235 + 0.03, y = 0.06;
      ray.set(new THREE.Vector3(x, y, 4), new THREE.Vector3(0, 0, -1));
      const at = ray.intersectObject(probe)[0];
      const e = mesh(G.eye, eyeMat, this.eyes, x, y, (at?.point.z ?? 0.7) - 0.005);
      const n = at?.face?.normal ?? new THREE.Vector3(0, 0, 1);
      e.rotation.set(-Math.asin(n.y) * 0.8, Math.asin(n.x) * 0.8, -0.14);
      e.scale.z = 0.3;
      e.castShadow = false;
    }
    this.eyes.position.y = 0.56;
    this.eyes.scale.setScalar(0.66);
    this.head.add(this.eyes);
    this.body.add(this.head);

    const paint = boardPaint(color, ['#ffc247', '#ff7aa8', '#2ec4b6', '#5b6cf0'][seed % 4], seed);
    this.own.push(paint);
    const boardMat = this.mat('#ffffff', 0.25, paint);
    this.board = mesh(G.board, boardMat, this.root);
    this.board.visible = false;

    mesh(G.base, metal, this.laptop);
    const lid = mesh(G.screen, metal, this.laptop, 0, 0.2, 0.25);
    lid.rotation.x = 0.28;
    const lit = mesh(new THREE.PlaneGeometry(0.58, 0.35), glow, lid, 0, 0, -0.017);
    lit.rotation.y = Math.PI;
    this.own.push(lit.geometry);
    const light = new THREE.Sprite(shine());
    light.position.set(0, 0.3, 0.05);
    light.scale.set(1.9, 1.3, 1);
    this.laptop.add(light);
    this.laptop.visible = false;
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.04, 10, 28), brass, this.glass), handle = mesh(new THREE.CapsuleGeometry(0.04, 0.24, 4, 10), brass, this.glass, 0.24, -0.27, 0), pane = mesh(new THREE.CircleGeometry(0.19, 24), lens, this.glass);
    handle.rotation.z = 0.72;
    pane.castShadow = false;
    this.own.push(ring.geometry, handle.geometry, pane.geometry);
    this.glass.visible = false;
    this.root.add(this.glass);
    this.root.add(this.laptop);

    this.hit = new THREE.Mesh(G.hit, hitMat);
    this.hit.position.y = 1.25;
    this.root.add(this.hit);
  }

  private mat(color: string, roughness: number, map: THREE.Texture | null = null) {
    const m = new THREE.MeshStandardMaterial({ color, roughness, map });
    this.own.push(m);
    return m;
  }

  private bar: ReturnType<typeof barbell> | null = null;
  private bells: THREE.Mesh[] = [];
  private cup: THREE.Mesh | null = null;
  private grip = new THREE.Vector3();
  /** Puts gym gear or a drink in the hands. Built the first time it's needed. `discs` is how loaded the bar is. */
  hold(move: Move | null, discs: number) {
    if (move === 'bench') {
      if (!this.bar) { this.bar = barbell(); this.root.add(this.bar.o); }
      this.bar.load(discs);
      this.root.updateMatrixWorld(true);
      const [a, b] = this.fore.map((f) => f.localToWorld(new THREE.Vector3(0, -0.29, 0)));
      this.bar.o.position.copy(this.root.worldToLocal(this.grip.addVectors(a, b).multiplyScalar(0.5)));
    }
    if (this.bar) this.bar.o.visible = move === 'bench';
    const thirsty = move === 'drink' || move === 'toast';
    if (thirsty) {
      if (!this.cup) { this.cup = coconut(); this.root.add(this.cup); }
      // Follows the hand but stays upright, so nothing spills.
      this.root.updateMatrixWorld(true);
      this.cup.position.copy(this.root.worldToLocal(this.fore[1].localToWorld(this.grip.set(-0.04, -0.4, 0.05))));
    }
    if (this.cup) this.cup.visible = thirsty;
    if (move === 'curl' && !this.bells.length) this.bells = this.fore.map((f) => { const m = join(dumbbellParts('#2f7df2', 0, -0.29, 0)); m.scale.setScalar(0.9); f.add(m); return m; });
    for (const b of this.bells) b.visible = move === 'curl';
  }

  /** `seat` raises the hips to a chair; `dt` 0 snaps straight to the pose. */
  animate(target: Pose, seat: number, move: Move, dt: number) {
    const k = dt === 0 ? 1 : 1 - Math.exp(-dt * 11), q = this.pose;
    for (const key in q) q[key as keyof Pose] += (target[key as keyof Pose] - q[key as keyof Pose]) * k;
    const sit = move === 'type' || move === 'huddle' || move === 'drink' ? seat + 0.14 : HIP + (move === 'chill' || move === 'nap' ? seat : 0);
    const hip = dt === 0 ? sit : this.body.position.y + (sit + q.y - this.body.position.y) * Math.min(1, k * 1.6);
    this.body.position.y = hip;
    this.body.rotation.set(q.rx, q.ry, q.rz);
    this.legs[0].rotation.set(q.legL, 0, -q.legOut);
    this.legs[1].rotation.set(q.legR, 0, q.legOut);
    this.arms[0].rotation.set(q.aLx, 0, -q.aLz);
    this.arms[1].rotation.set(q.aRx, 0, q.aRz);
    this.fore[0].rotation.set(q.eL, 0, 0);
    this.fore[1].rotation.set(q.eR, 0, q.eRz);
    this.head.rotation.set(q.hx, q.hy, q.hz);
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 2 + Math.random() * 4;
    this.eyes.scale.y = 0.66 * (move === 'nap' ? 0.14 : this.blink < 0 ? 0.12 : 1);
  }

  dispose() {
    this.root.removeFromParent();
    this.own.forEach((d) => d.dispose());
    for (const top of [this.bar?.o, this.cup, ...this.bells]) top?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
