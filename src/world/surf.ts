// One surfer's session: sit in the lineup, paddle for a wave, pop up, carve down the line, glide in, paddle back.
import * as THREE from 'three';
import type { Move } from './character';
import { breaking, ridgeZ } from './sea';

export interface Session { k: 'wait' | 'paddle' | 'ride' | 'glide' | 'back'; u: number; d: number; v: number }
export const newSession = (): Session => ({ k: 'wait', u: 0, d: 0, v: 0 });
/** Rides run from here to there along the wave. */
const START = -8.5, END = 6.5;
const DROP = 0.9, TURN = 2.5;
/** The takeoff is taken while someone paddles for it or is still close by. */
export const inTheWay = (w: Session, x: number) => w.k === 'paddle' || (w.k === 'ride' && x < START + 6.5);

export interface Look { move: Move; yaw: number; lean: number; bend: number; spray: number }

/** Moves `p` along (x and z only) and says how the surfer should look. `clear` means nobody is on the takeoff. */
export function surf(w: Session, p: THREE.Vector3, home: { x: number; z: number }, dt: number, t: number, clear: boolean): Look {
  w.u += dt;
  const go = (x: number, z: number, speed: number) => {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), k = d < 1e-4 ? 0 : Math.min(1, (speed * dt) / d);
    p.x += dx * k;
    p.z += dz * k;
    return { yaw: Math.atan2(dx, dz), there: d < 0.12 };
  };
  const still = { lean: 0, bend: 0, spray: 0 };
  if (w.k === 'wait') {
    go(home.x, home.z, 0.8);
    // Watch for a wave that is breaking just behind the takeoff, but don't wait forever.
    if (clear && w.u > 1.5 && (w.u > 6 || (breaking(START - 3, t) > 0.5 && breaking(START + 2, t) < 0.4))) { w.k = 'paddle'; w.u = 0; }
    return { move: 'bob', yaw: Math.PI - 0.6 + Math.sin(t * 0.4 + home.x) * 0.3, ...still };
  }
  if (w.k === 'paddle') {
    const { yaw, there } = go(START, ridgeZ(START, t) + 1.2, 2.9);
    if (there) { w.k = 'ride'; w.u = 0; w.d = 1.2; w.v = 1; }
    return { move: 'paddle', yaw, ...still };
  }
  if (w.k === 'back') {
    const { yaw, there } = go(home.x, home.z, 2.9);
    if (there) { w.k = 'wait'; w.u = 0; }
    return { move: 'paddle', yaw, ...still };
  }
  const x = p.x, z = p.z;
  let bend = 0, spray = 0;
  if (w.k === 'ride') {
    const a = Math.max(0, w.u - DROP) * TURN;
    if (w.u < DROP) { w.d = 1.2 + 1.6 * THREE.MathUtils.smoothstep(w.u, 0, DROP); w.v = 1 + (2.2 * w.u) / DROP; bend = w.u / DROP; }
    else {
      // Fast through the bottom turn, slow and sharp off the top.
      bend = Math.cos(a);
      // Up to just under the lip, never into it.
      w.d = 2.2 + 0.6 * bend;
      w.v = 2.4 + 0.8 * bend;
      spray = bend < -0.75 ? 1 : 0;
    }
    // Only finish from the bottom of a turn, so nobody straightens out halfway up the face.
    if (p.x > END && bend > 0.6) { w.k = 'glide'; w.u = 0; }
  } else {
    w.v = Math.max(0.5, w.v - dt * 1.6);
    w.d += dt * 1.3;
    bend = Math.max(0, 0.8 - w.u);
    if (w.d > 4.5) { w.k = 'back'; w.u = 0; }
  }
  p.x += w.v * dt;
  p.z = ridgeZ(p.x, t) + w.d;
  return { move: 'surf', yaw: dt ? Math.atan2(p.x - x, p.z - z) : Math.PI / 2, lean: bend * (w.k === 'ride' ? 0.42 : 0.1), bend, spray };
}
