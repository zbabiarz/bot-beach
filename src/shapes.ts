// Our own drawing of each head shape: distance from the middle at every angle.
import type { Shape } from './state';

export const TAU = Math.PI * 2;
const poly = (angles: number[], dist: number[], k: number) => (a: number) => {
  let s = 0;
  angles.forEach((b, i) => { const c = Math.cos(a - b) / dist[i]; if (c > 0) s += c ** k; });
  return s ** (-1 / k);
};
const even = (n: number, off: number, k: number) => poly(Array.from({ length: n }, (_, i) => off + (i / n) * TAU), Array(n).fill(0.88), k);
/** Outline of overlapping circles [x, y, r] seen from the middle. */
const blobs = (cs: [number, number, number][]) => (a: number) => {
  let s = 0;
  for (const [x, y, r] of cs) {
    const b = x * Math.cos(a) + y * Math.sin(a), q = b * b - (x * x + y * y - r * r);
    if (q > 0 && b + Math.sqrt(q) > 0) s += (b + Math.sqrt(q)) ** 14;
  }
  return s ** (1 / 14);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const UP = Math.PI / 2;

export const OUTLINE: Record<Shape, (a: number) => number> = {
  round: () => 0.98,
  cloud: blobs([[0, 0, 0.7], [-0.52, -0.2, 0.5], [0.55, -0.14, 0.5], [-0.24, 0.4, 0.55], [0.34, 0.36, 0.52], [0, -0.3, 0.55]]),
  square: even(4, 0.16, 9),
  sparkle: (a) => 0.68 + 0.5 * Math.abs(Math.cos(2 * a)) ** 2.4,
  clover: (a) => 0.93 + 0.13 * Math.cos(4 * a + Math.PI),
  heart: blobs([[-0.4, 0.3, 0.62], [0.4, 0.3, 0.62], [0, -0.12, 0.72], [0, -0.55, 0.45]]),
  flower: (a) => 0.94 + 0.11 * Math.cos(6 * a + 0.4),
  drop: (a) => 0.88 + 0.44 * Math.exp(-((wrap(a - UP) / 0.42) ** 2)),
  pill: (a) => (Math.abs(Math.cos(a) / 1.2) ** 2.8 + Math.abs(Math.sin(a) / 0.8) ** 2.8) ** (-1 / 2.8),
  wedge: poly([-UP, UP - 1.05, UP + 1.05], [0.78, 0.72, 0.72], 5),
  pentagon: even(5, -UP, 11),
  star: (a) => 0.92 + 0.17 * Math.cos(7 * (a - UP)),
  hex: even(6, Math.PI / 6, 12),
  snowflake: (a) => 0.7 + 0.4 * Math.abs(Math.cos(3 * a)) ** 2.2,
};

/** The same outline as a flat picture, for buttons and cards. */
export function shapePath(shape: Shape): string {
  const f = OUTLINE[shape], n = 120;
  return `M${Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, r = f(a) * 40; return `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 - Math.sin(a) * r).toFixed(1)}`; }).join('L')}Z`;
}
