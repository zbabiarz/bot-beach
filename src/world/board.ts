// Surfboards: a pointed nose, a rounded tail, three fins, and painted decks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HALF = 0.36, LONG = 1.28;
export function boardGeometry() {
  const N = 36, R = 18, v: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    // Rows bunch up toward both ends, where the outline turns fastest.
    const u = -Math.cos((i / N) * Math.PI), a = Math.abs(u);
    const w = HALF * (u > 0 ? (1 - a ** 2.1) ** 0.78 : (1 - a ** 3.4) ** 0.5), h = 0.058 * (1 - a ** 4) ** 0.6;
    const rock = u > 0 ? 0.17 * u ** 3 : 0.05 * a ** 3;
    for (let j = 0; j < R; j++) {
      const t = (j / R) * Math.PI * 2, x = Math.cos(t) * w;
      v.push(x, rock + Math.sin(t) * h, u * LONG);
      uv.push(0.5 + x / HALF / 2, 0.5 + u / 2);
      if (i < N) { const n = (j + 1) % R, A = i * R + j, B = i * R + n; idx.push(A, B, A + R, B, B + R, A + R); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const parts = [g.toNonIndexed()];
  for (const [x, z, s] of [[0, -1.0, 1], [-0.17, -0.78, 0.8], [0.17, -0.78, 0.8]]) {
    const f = new THREE.Shape();
    f.moveTo(0.13, 0); f.quadraticCurveTo(0.02, -0.16, -0.12, -0.2); f.quadraticCurveTo(-0.06, -0.08, -0.09, 0);
    const e = new THREE.ExtrudeGeometry(f, { depth: 0.02, bevelEnabled: false, curveSegments: 5 });
    e.rotateY(-Math.PI / 2);
    e.scale(s, s, s);
    e.translate(x, -0.03, z);
    const q = e.attributes.uv;
    for (let i = 0; i < q.count; i++) q.setXY(i, 0.5, 0.01);
    parts.push(e.index ? e.toNonIndexed() : e);
  }
  return mergeGeometries(parts)!;
}

/** `style` picks one of four paint jobs. */
export function boardPaint(color: string, second: string, style: number) {
  const c = document.createElement('canvas'), W = (c.width = 128), H = (c.height = 512), x = c.getContext('2d')!;
  const fill = (s: string, a: number, b: number, w: number, h: number) => { x.fillStyle = s; x.fillRect(a, b, w, h); };
  fill('#fff6e6', 0, 0, W, H);
  if (style % 4 === 0) {
    fill(color, W / 2 - 22, 0, 44, H); fill(second, W / 2 - 32, 0, 5, H); fill(second, W / 2 + 27, 0, 5, H);
  } else if (style % 4 === 1) {
    x.save(); x.translate(W / 2, 170); x.rotate(-0.5);
    fill(color, -120, -40, 240, 62); fill(second, -120, 30, 240, 26); fill(color, -120, 64, 240, 12);
    x.restore(); fill(color, 0, 440, W, 72);
  } else if (style % 4 === 2) {
    fill(color, 0, 0, W, H);
    [['#fff6e6', 78], [second, 58], ['#fff6e6', 38], [color, 20]].forEach(([s, r]) => { x.fillStyle = s as string; x.beginPath(); x.arc(W / 2, 300, r as number, Math.PI, 0); x.fill(); });
    fill('#fff6e6', 0, 316, W, 8); fill(second, 0, 332, W, 8);
  } else {
    fill(color, 0, 0, W, 200); fill(second, 0, 200, W, 16); fill(color, 0, 226, W, 8);
    x.fillStyle = '#fff6e6';
    for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(W / 2 + Math.cos(i * 1.257) * 17, 130 + Math.sin(i * 1.257) * 17, 13, 13, 0, 0, 7); x.fill(); }
    x.fillStyle = second; x.beginPath(); x.arc(W / 2, 130, 8, 0, 7); x.fill();
  }
  fill('#7a4d2c', W / 2 - 1, 0, 2, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
