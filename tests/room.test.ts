import { describe, expect, it } from 'vitest';
import { BLOCKED, roomFor, SAND, sandSpot, SPOTS } from '../src/world/layout';
import { Nav } from '../src/world/nav';

const inView = (bots: number, aspect: number) => { const r = roomFor(bots, aspect); return SAND.filter((p) => p.z <= r.front && Math.abs(p.x) <= Math.min(r.side, r.view(p.z))); };

describe('room for a big crew', () => {
  it('leaves a small crew exactly as it was', () => {
    for (const shape of [0.46, 1.6, 2.1]) expect(roomFor(10, shape).back).toBe(1);
    expect(roomFor(11, 1.6).back).toBeGreaterThan(1);
  });
  it('keeps open places a good step apart, from each other and from everything else', () => {
    const seats = Object.values(SPOTS).flat().filter((s) => s.pose !== 'surf' && s.pose !== 'wave');
    for (const p of SAND) {
      for (const q of [...SAND.filter((o) => o !== p), ...seats]) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(2.3);
      for (const b of BLOCKED) expect(Math.abs(p.x - b.x) > b.w / 2 || Math.abs(p.z - b.z) > b.d / 2).toBe(true);
    }
  });
  it('can walk to every open place', () => {
    const nav = new Nav(BLOCKED);
    SAND.forEach((p) => { expect(nav.isFree(p)).toBe(true); expect(nav.clear(nav.path({ x: 0, z: 8.5 }, p).at(-2) ?? { x: 0, z: 8.5 }, p)).toBe(true); });
  });
  it('has enough open places in view, on a computer and on a phone', () => {
    for (const shape of [0.46, 1.4, 2.06]) { expect(inView(17, shape).length).toBeGreaterThanOrEqual(12); expect(inView(40, shape).length).toBeGreaterThanOrEqual(20); }
  });
  it('gives the same place the same name whatever is done there', () => {
    expect(sandSpot(3, 'nap').id).toBe(sandSpot(3, 'type').id);
  });
});
