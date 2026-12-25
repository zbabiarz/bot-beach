// The things on the beach that can be clicked, and what a bot does there.
import * as THREE from 'three';
import { DECK_TOP, MUSIC, NET, SPOTS, TIKI, UMBRELLA } from './layout';
import { ball, box, mesh, part, rod } from './kit';

export type Play = 'surf' | 'volley' | 'chill' | 'dance' | 'drink' | 'bench' | 'curl' | 'punch';
export const PLAYS: Record<Play, { hint: string; button: string; off: string }> = {
  surf: { hint: 'Send a bot surfing', button: 'Surf', off: 'is going surfing' },
  volley: { hint: 'Send a bot to play volleyball', button: 'Volleyball', off: 'is off to play volleyball' },
  bench: { hint: 'Send a bot to the bench press', button: 'Bench press', off: 'is hitting the bench press' },
  curl: { hint: 'Send a bot to do curls', button: 'Curls', off: 'is off to do curls' },
  punch: { hint: 'Send a bot to the punching bag', button: 'Punching bag', off: 'is hitting the punching bag' },
  dance: { hint: 'Get a bot dancing', button: 'Dance', off: 'is going to dance' },
  drink: { hint: 'Send a bot for a drink', button: 'Get a drink', off: 'is heading to the tiki bar' },
  chill: { hint: 'Send a bot to relax', button: 'Relax', off: 'is going to kick back' },
};

/** Invisible shapes a little bigger than the real things, so they are easy to hit. */
export function makeProps() {
  const o = new THREE.Group(), unseen = new THREE.MeshBasicMaterial({ visible: false });
  const add = (play: Play, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), unseen);
    m.position.set(x, y + h / 2, z);
    m.userData.play = play;
    o.add(m);
  };
  const [bench, curl, punch] = SPOTS.gym;
  add('volley', 0.7, 2.6, 4, NET.x, 0, NET.z);
  add('bench', 1.9, 1.9, 2.2, bench.x, DECK_TOP, bench.z - 0.2);
  add('curl', 2.5, 1.2, 0.8, curl.x, DECK_TOP, 5.2);
  add('punch', 1.1, 3.2, 1.6, punch.x + 1, DECK_TOP, punch.z + 0.3);
  add('surf', 3.6, 2.6, 0.7, 12.2, 0, -4.2);
  add('dance', 1.5, 1.2, 0.9, MUSIC.x, 0, MUSIC.z);
  add('drink', 5.4, 1.2, 1.2, TIKI.x, 0, TIKI.z + 0.35);
  add('drink', 6.4, 2.2, 4.4, TIKI.x, 2.9, TIKI.z - 0.25);
  for (const s of SPOTS.chill) add('chill', 1.4, 0.35, 2.3, s.x, 0, s.z + 0.2);
  add('chill', 4.4, 1.2, 4.4, UMBRELLA.x, 2.2, UMBRELLA.z - 0.7);
  return o;
}

/** A coconut with a straw and a little umbrella. */
export function coconut() {
  const o = mesh([
    part(ball(0.15, 20, 14), '#7a4a2a', [0, 0, 0], [0, 0, 0], [1, 0.92, 1]), part(rod(0.105, 0.03, 0.12, 20), '#fff8ea', [0, 0.125, 0]),
    part(rod(0.016, 0.3), '#ff5d73', [-0.05, 0.25, 0.02], [0.1, 0, 0.22]),
    part(rod(0.008, 0.24), '#fff6e6', [0.07, 0.22, 0], [0, 0, -0.3]), part(new THREE.ConeGeometry(0.13, 0.08, 10), '#ff7aa8', [0.105, 0.34, 0], [0, 0, -0.3]),
  ]);
  o.scale.setScalar(1.25);
  return o;
}
/** The boombox. */
export function boombox() {
  const o = new THREE.Group(), INK = '#2b1d4a', PINK = '#ff5d8f', GOLD = '#ffc247';
  o.position.set(MUSIC.x, 0.02, MUSIC.z);
  o.add(mesh([
    part(box(1.25, 0.66, 0.36), PINK, [0, 0.36, 0]), part(box(1.29, 0.07, 0.4), INK, [0, 0.06, 0]),
    part(box(0.42, 0.2, 0.03), '#fff6e6', [0, 0.52, 0.185]), part(box(0.34, 0.05, 0.03), INK, [0, 0.52, 0.2]),
    ...[-0.12, 0, 0.12].map((x, i) => part(box(0.08, 0.05, 0.05), [GOLD, '#2ec4b6', GOLD][i], [x, 0.3, 0.19])),
    ...[-0.4, 0.4].flatMap((x) => [part(rod(0.23, 0.05, 0.23, 24), INK, [x, 0.36, 0.18], [Math.PI / 2, 0, 0]), part(rod(0.16, 0.06, 0.16, 24), GOLD, [x, 0.36, 0.185], [Math.PI / 2, 0, 0]), part(ball(0.07), INK, [x, 0.36, 0.21])]),
    ...[-0.45, 0.45].map((x) => part(rod(0.03, 0.2), INK, [x, 0.77, 0])), part(rod(0.035, 0.94), INK, [0, 0.87, 0], [0, 0, Math.PI / 2]),
    part(rod(0.012, 0.75), '#cfcbd8', [0.62, 1.0, -0.12], [0, 0, -0.35]),
  ]));
  return o;
}
