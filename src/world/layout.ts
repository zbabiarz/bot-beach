// Where everything on the beach is, and the spots a surfer can take.
import type { Box, P } from './nav';

export type PoseName = 'stand' | 'type' | 'surf' | 'volley' | 'chill' | 'nap' | 'wave' | 'bench' | 'curl' | 'punch' | 'huddle' | 'dance' | 'drink' | 'toast';
export interface Spot extends P {
  id: string;
  /** Direction faced: 0 looks at the camera, PI looks out to sea. */
  face: number;
  pose: PoseName;
  /** Seat height. 0 is the sand. */
  seat: number;
  /** Laptop height above the sand, when there is one. */
  desk?: number;
  /** Where to walk to before stepping in. */
  from: P;
}

export const TIKI = { x: -9.2, z: 0.4 };
export const TABLE = { x: 9, z: 2.2, len: 6.4 };
export const NET = { x: 5, z: -3 };
export const UMBRELLA = { x: -3.1, z: -2.2 };
/** The boombox. */
export const MUSIC = { x: 0.6, z: 1.1 };

export const GYM = { x: -8.9, z: 6.6, w: 6.7, d: 3.4 };
/** Height of the gym's wooden floor. */
export const DECK_TOP = 0.13;

export const BLOCKED: Box[] = [
  { x: GYM.x, z: GYM.z + 0.15, w: GYM.w + 0.5, d: GYM.d + 0.5 },
  { x: TIKI.x, z: TIKI.z - 0.3, w: 6.6, d: 3.6 },
  { x: TABLE.x, z: TABLE.z, w: 8, d: 4.4 },
  { x: UMBRELLA.x, z: UMBRELLA.z, w: 4.6, d: 2.8 },
  { x: NET.x, z: NET.z, w: 0.9, d: 4 },
  { x: MUSIC.x, z: MUSIC.z, w: 1.6, d: 0.8 },
];

/** How much of the beach a crew gets: how far to each side, how near the camera, and how far back the camera stands. */
export interface Room { side: number; front: number; back: number; /** How wide the view is, this far from the water. */ view: (z: number) => number }
type Size = [most: number, side: number, front: number, back: number];
const WIDE: Size[] = [[10, 13, 8, 1], [24, 20.5, 12.2, 1.32], [Infinity, 26, 15.2, 1.5]];
/** A phone is tall, so a big crew spreads toward you instead of off the sides. */
const TALL: Size[] = [[10, 13, 8, 1], [24, 11, 24.5, 1.08], [Infinity, 13, 30.5, 1.3]];
export function roomFor(bots: number, aspect: number): Room {
  const tall = aspect < 1, [, side, front, back] = (tall ? TALL : WIDE).find(([most]) => bots <= most)!;
  const eye = 26.4 * back * (tall ? 1.6 : 1) - 1, slope = Math.tan(((tall ? 60 : 42) * Math.PI) / 360) * aspect * 0.9;
  return { side, front, back, view: (z) => (eye - z) * slope };
}

/** Palms at the far ends, only there when the beach opens up: x, z, height, lean, seed, and the side it needs. */
export const FAR_PALMS = [[-23.4, -1.6, 7.2, 0.28, 23, 20], [23.6, -2, 7, -0.3, 29, 20], [-28.4, 4.4, 6.6, 0.2, 31, 26], [28.6, 3.6, 6.8, -0.24, 37, 26]] as const;
/** Trunks, rocks, bushes and boards that stand at the edges (see scenery.ts), so nobody lies down in one. */
const EDGES: [number, number][] = [[-13.8, -1.2], [14.2, -1.6], [-15.8, 7.2], [16.4, 5.6], [-14.6, 3.6], [14.6, 7.6], [15.3, 8.6], [-15.2, 4.8], [13.8, -4.6], [-14.4, 10], [14.6, 9.6], [13.6, 6.2], [-13.2, -2.4], [11.2, -4.3], [13.2, -4.3], ...FAR_PALMS.map(([x, z]): [number, number] => [x, z])];
BLOCKED.push(...EDGES.map(([x, z]) => ({ x, z, w: 1.4, d: 1.4 })));

const spot = (id: string, x: number, z: number, face: number, pose: PoseName, seat: number, from: P, desk?: number): Spot => ({ id, x, z, face, pose, seat, from, desk });

export const SPOTS: Record<'work' | 'needs' | 'nap' | 'surf' | 'volley' | 'chill' | 'gym' | 'dance' | 'drink', Spot[]> = {
  work: [
    ...[-0.9, 0.9].map((o, i) => spot(`tiki${i}`, TIKI.x + o * 1.1, TIKI.z - 0.65, 0, 'type', 0.72, { x: TIKI.x + o * 1.1, z: TIKI.z - 2.6 }, 1.28)),
    ...[0, -1.9, 1.9].map((o, i) => spot(`table${i}`, TABLE.x + o, TABLE.z - 1.25, 0, 'type', 0.55, { x: TABLE.x + o, z: TABLE.z - 2.7 }, 1.04)),
    ...[-1.9, 1.9, 0].map((o, i) => spot(`tableB${i}`, TABLE.x + o, TABLE.z + 1.25, Math.PI, 'type', 0.55, { x: TABLE.x + o, z: TABLE.z + 2.7 }, 1.04)),
  ],
  needs: [0, -2.2, 2.2, -4.4, 4.4].map((x, i) => spot(`needs${i}`, x, 9.4, 0, 'wave', 0, { x, z: 9.4 })),
  nap: [-1, 1].map((o, i) => spot(`nap${i}`, UMBRELLA.x + o * 1.15, UMBRELLA.z + 0.1, 0, 'nap', 0, { x: UMBRELLA.x + o * 1.15, z: UMBRELLA.z + 1.9 })),
  // Where they sit and wait for a wave.
  surf: [-6.4, -8.4, -4.4].map((x, i) => spot(`surf${i}`, x, -10.1 + (i % 2) * 0.5, 0, 'surf', 0, { x: x * 0.8, z: -5.3 })),
  volley: [-1, 1].map((o, i) => spot(`volley${i}`, NET.x + o * 2, NET.z, -o * Math.PI / 2, 'volley', 0, { x: NET.x + o * 2, z: NET.z })),
  gym: [
    spot('bench', -10.9, 6.75, 0.62, 'bench', 0, { x: -10.9, z: 9 }),
    spot('curl', -8.75, 6.95, 0.12, 'curl', 0, { x: -8.75, z: 9 }),
    spot('punch', -7.35, 6.5, 1.25, 'punch', 0, { x: -8.4, z: 9 }),
  ],
  // Two on the bar stools, two standing out front.
  drink: [
    ...[-0.9, 0.9].map((o, i) => spot(`drink${i}`, TIKI.x + o * 1.1, TIKI.z - 0.65, 0, 'drink', 0.72, { x: TIKI.x + o * 1.1, z: TIKI.z - 2.6 })),
    ...[2.5, -2.5].map((o, i) => spot(`drink${i + 2}`, TIKI.x + o, TIKI.z + 1.75, -o * 0.12, 'toast', 0, { x: TIKI.x + o, z: TIKI.z + 1.75 })),
  ],
  dance: [[-1, 1.9], [2.2, 1.9], [0.6, 3.5], [-1.2, 3.2]].map(([x, z], i) => spot(`dance${i}`, x, z, (0.6 - x) * 0.12, 'dance', 0, { x, z })),
  chill: [[-2.9, 4.2, 0.35], [3.4, 5.6, -0.3], [7.4, 6.9, -0.4]].map(([x, z, f], i) => spot(`chill${i}`, x, z, f, 'chill', 0.06, { x, z })),
};

/** The same chairs, for a huddle. Seats facing the camera fill first. */
export const SEATS: Spot[] = SPOTS.work.filter((s) => s.id.startsWith('table')).map((s, i) => ({ ...s, id: `seat${i}`, pose: 'huddle' }));

/** Open sand for lying, sitting or working, an easy step from everything else. Nearest the middle first. */
export const SAND: P[] = (() => {
  const out: P[] = [], near = (p: P, q: P, d: number) => Math.hypot(p.x - q.x, p.z - q.z) < d;
  const used = Object.values(SPOTS).flat().filter((s) => s.pose !== 'surf' && s.pose !== 'wave');
  for (let row = 0; row < 12; row++) for (let col = -8; col <= 8; col++) {
    // Nudged off the grid a little, so it looks like people chose their own place.
    const p = { x: col * 3.5 + (row % 2 ? 1.75 : 0) + Math.sin(row * 5.1 + col * 2.3) * 0.35, z: -3.4 + row * 3 + Math.sin(row * 1.7 + col * 3.9) * 0.3 };
    if (Math.abs(p.x) > 26) continue;
    // This stretch is for bots waving at their owner.
    if (Math.abs(p.x) < 6.4 && p.z > 8 && p.z < 11) continue;
    if (BLOCKED.some((b) => Math.abs(p.x - b.x) < b.w / 2 + 0.8 && Math.abs(p.z - b.z) < b.d / 2 + 1.1)) continue;
    if (used.some((q) => near(p, q, 2.4) || near(p, q.from, 1.6))) continue;
    out.push(p);
  }
  return out.sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
})();
export const sandSpot = (n: number, pose: PoseName): Spot => {
  const { x, z } = SAND[n];
  return { id: `sand${n}`, x, z, face: -x * 0.022, pose, seat: pose === 'chill' ? 0.06 : 0, from: { x, z }, desk: pose === 'type' ? 0.36 : undefined };
};
/** Last resort when every place is taken: anywhere to stand and wave, side by side. */
export const waveSpot = (n: number): Spot => {
  const x = (n % 2 ? -1 : 1) * Math.ceil((n % 11) / 2) * 1.9 + (Math.floor(n / 11) % 2 ? 0.95 : 0), z = Math.min(16.4, 10.8 + Math.floor(n / 11) * 1.3);
  return { id: `wave${n}`, x, z, face: 0, pose: 'wave', seat: 0, from: { x, z } };
};
