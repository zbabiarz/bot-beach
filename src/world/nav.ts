// Finds a walkable path around the furniture. Pure math on a small grid.
export interface P { x: number; z: number }
export interface Box { x: number; z: number; w: number; d: number }

const CELL = 0.5, X0 = -29, Z0 = -5.5, COLS = 117, ROWS = 77;
const at = (c: number, r: number): P => ({ x: X0 + c * CELL, z: Z0 + r * CELL });
const clampI = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(v)));

export class Nav {
  private blocked = new Uint8Array(COLS * ROWS);
  constructor(boxes: Box[]) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = at(c, r);
      if (boxes.some((b) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2)) this.blocked[r * COLS + c] = 1;
    }
  }
  private cell(p: P) { return clampI((p.z - Z0) / CELL, ROWS) * COLS + clampI((p.x - X0) / CELL, COLS); }
  isFree(p: P) { return !this.blocked[this.cell(p)]; }

  private nearestFree(p: P): number {
    const s = this.cell(p);
    if (!this.blocked[s]) return s;
    let best = s, bd = Infinity;
    for (let i = 0; i < this.blocked.length; i++) {
      if (this.blocked[i]) continue;
      const q = at(i % COLS, Math.floor(i / COLS)), d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  clear(a: P, b: P): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      if (!this.isFree({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }
  /** Points to walk through, ending at `to`. Ends may sit inside furniture (a seat). */
  path(from: P, to: P): P[] {
    if (this.clear(from, to)) return [to];
    const s = this.nearestFree(from), g = this.nearestFree(to);
    const N = COLS * ROWS, cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), shut = new Uint8Array(N);
    const h = (i: number) => Math.hypot((i % COLS) - (g % COLS), Math.floor(i / COLS) - Math.floor(g / COLS));
    const open = [s];
    cost[s] = 0;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]] + h(open[i]) < cost[open[bi]] + h(open[bi])) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === g) break;
      if (shut[cur]) continue;
      shut[cur] = 1;
      const cc = cur % COLS, cr = Math.floor(cur / COLS);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const c = cc + dc, r = cr + dr;
        if ((!dr && !dc) || c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        const n = r * COLS + c;
        if (this.blocked[n] || shut[n]) continue;
        if (dr && dc && (this.blocked[cr * COLS + c] || this.blocked[r * COLS + cc])) continue;
        const k = cost[cur] + Math.hypot(dr, dc);
        if (k < cost[n]) { cost[n] = k; prev[n] = cur; open.push(n); }
      }
    }
    if (g !== s && prev[g] < 0) return [to];
    const pts: P[] = [];
    for (let i = g; i >= 0; i = prev[i]) pts.unshift(at(i % COLS, Math.floor(i / COLS)));
    // Straighten: skip points we can already see past.
    const out: P[] = [];
    let here = pts[0];
    out.push(here);
    for (let i = 1; i < pts.length;) {
      let j = pts.length - 1;
      while (j > i && !this.clear(here, pts[j])) j--;
      here = pts[j];
      out.push(here);
      i = j + 1;
    }
    out.push(to);
    return out;
  }
}
