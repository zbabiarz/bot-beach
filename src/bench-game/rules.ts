// The bench press: X and Y take turns pushing the bar up, and gravity pulls it back. Every lift adds weight.
export type Key = 'x' | 'y';
export const SECONDS = 5;
const LOWER = 0.75;
/** What's on the bar for the nth lift, counting from 0, in pounds. */
export const weightAt = (n: number) => 45 + n * 20;

export class Lift {
  phase: 'ready' | 'push' | 'lower' | 'done' = 'ready';
  /** Lifts finished so far, which is also the one being tried now. */
  n = 0;
  /** 0 on the chest, 1 locked out. */
  bar = 0;
  left = SECONDS;
  private last: Key | null = null;
  /** The heaviest one that went all the way up. */
  get best() { return this.n ? weightAt(this.n - 1) : 0; }
  get next(): Key { return this.last === 'x' ? 'y' : 'x'; }

  /** Says whether the push counted. The same key twice in a row doesn't. */
  press(k: Key): boolean {
    if (this.phase === 'ready') this.phase = 'push';
    if (this.phase !== 'push' || k === this.last) return false;
    this.last = k;
    this.bar = Math.min(1, this.bar + 1 / (6 + this.n * 1.6));
    if (this.bar >= 0.999) { this.bar = 1; this.n++; this.phase = 'lower'; this.left = LOWER; }
    return true;
  }
  tick(dt: number) {
    if (this.phase === 'push') {
      this.left -= dt;
      this.bar = Math.max(0, this.bar - (dt * (0.8 + this.n * 0.12)) / (6 + this.n * 1.6));
      if (this.left <= 0) { this.left = 0; this.phase = 'done'; }
    } else if (this.phase === 'lower') {
      this.left -= dt;
      this.bar = Math.max(0, Math.min(1, this.left / (LOWER * 0.7)));
      if (this.left <= 0) { this.bar = 0; this.last = null; this.left = SECONDS; this.phase = 'push'; }
    } else if (this.phase === 'done') this.bar = Math.max(0, this.bar - dt * 2.5);
  }
}
