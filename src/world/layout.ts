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

/** Extra sand spots for a big crew, once the good seats are taken. */
export function sandSpot(n: number, pose: PoseName): Spot {
  const rows: Record<string, [number, number]> = { wave: [10.6, 1.9], nap: [11.2, 2.2] };
  const [z0, gap] = rows[pose] ?? [3.6, 2];
  const perRow = 11, col = n % perRow, row = Math.floor(n / perRow);
  const x = (Math.ceil(col / 2) * (col % 2 ? -1 : 1)) * gap + (row % 2 ? gap / 2 : 0);
  const z = Math.min(12.3, z0 + row * 1.5);
  return { id: `sand-${pose}-${n}`, x, z, face: 0, pose, seat: 0, from: { x, z }, desk: pose === 'type' ? 0.36 : undefined };
}
