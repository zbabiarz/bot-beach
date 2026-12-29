import type { Object3D } from 'three';

export interface Rider {
  board: Object3D;
  body: Object3D;
  /** All 0 to 1, except `lean` (which way the turn tips) and `t` (seconds). */
  pose(crouch: number, armsUp: number, grab: number, lean: number, t: number, flail: boolean): void;
}
export interface SurfOptions { rider: Rider; best: number; muted: boolean; onMute(off: boolean): void; onScore(best: number): void; onLeave(): void }
export function surfGame(root: ShadowRoot, o: SurfOptions): { stop(): void; readonly state: string; readonly score: number };
