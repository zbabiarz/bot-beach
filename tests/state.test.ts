import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activityOf, applyEvent, aroundTime, CELEBRATE_MS, doneToday, MIN_WORK_MS, QUIET_MS, score, type Beach, type BeachEvent, isResearch } from '../src/state';
import { startDemo } from '../src/demo';

const T = new Date(2026, 11, 24, 12).getTime();
const make = (...events: BeachEvent[]) => {
  const b: Beach = new Map();
  applyEvent(b, { type: 'hello', botId: 'a', at: T, name: 'A', role: 'r', shape: 'star', color: '#fff' });
  events.forEach((e) => applyEvent(b, e));
  return b;
};
const ev = (type: 'started' | 'finished' | 'needs_you', s: number, task = 'job'): BeachEvent => ({ type, botId: 'a', at: T + s * 1000, task });

describe('beach rules', () => {
  it('keeps a quick job at the laptop, then celebrates, then plays', () => {
    const b = make(ev('started', 0), ev('finished', 3)).get('a')!;
    expect(activityOf(b, T + 4000)).toBe('working');
    expect(activityOf(b, T + MIN_WORK_MS + 1)).toBe('celebrating');
    expect(activityOf(b, T + MIN_WORK_MS + CELEBRATE_MS + 1)).toBe('free');
  });
  it('scoreboard shows the truth while the surfer lingers', () => {
    expect(score(make(ev('started', 0), ev('finished', 3)), T + 4000)).toEqual({ working: 0, needs: 0, done: 1 });
  });
  it('a bot waiting on you keeps waving, even after a long silence', () => {
    const b = make(ev('started', 0), ev('needs_you', 5));
    expect(activityOf(b.get('a')!, T + QUIET_MS * 3)).toBe('needs');
    expect(score(b, T + QUIET_MS * 3).needs).toBe(1);
  });
  it('a bot that started and went silent naps and is not counted as working', () => {
    const b = make(ev('started', 0));
    expect(activityOf(b.get('a')!, T + QUIET_MS + 1)).toBe('napping');
    expect(score(b, T + QUIET_MS + 1).working).toBe(0);
  });
  it('late messages count the work but do not change what is happening now', () => {
    const b = make(ev('started', 60, 'new'), ev('finished', 30, 'old')).get('a')!;
    expect(b.status).toBe('working');
    expect(b.task).toBe('new');
    expect(b.done.map((d) => d.title)).toEqual(['old']);
  });
  it('ignores unknown bots, and saying hello twice keeps history', () => {
    const b = make(ev('started', 0), ev('finished', 1), { ...ev('started', 2), botId: 'ghost' });
    applyEvent(b, { type: 'hello', botId: 'a', at: T + 5000, name: 'New', role: 'r', shape: 'hex', color: '#000' });
    expect(b.size).toBe(1);
    expect(b.get('a')).toMatchObject({ name: 'New', done: [{ title: 'job' }] });
  });
  it('finished today resets at midnight, and next times are approximate', () => {
    const b = make(ev('started', 0), ev('finished', 1)).get('a')!;
    expect(doneToday(b, T + 13 * 3600_000)).toHaveLength(0);
    expect(aroundTime(T + 3 * 3600_000, T)).toMatch(/^around 3/);
    expect(aroundTime(T + 60_000, T)).toBe('any minute now');
  });
});

describe('demo day', () => {
  beforeEach(() => void vi.useFakeTimers({ now: T }));
  afterEach(() => void vi.useRealTimers());
  it('runs for an hour with every activity seen, at most one bot asking, and stops cleanly', () => {
    const b: Beach = new Map();
    const stop = startDemo((e) => applyEvent(b, e));
    const seen = new Set<string>();
    for (let s = 0; s < 3600; s++) {
      vi.advanceTimersByTime(1000);
      const now = Date.now();
      b.forEach((x) => seen.add(activityOf(x, now)));
      expect(score(b, now).needs).toBeLessThanOrEqual(1);
    }
    expect([...seen].sort()).toEqual(['celebrating', 'free', 'napping', 'needs', 'working']);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('works seconds after midnight without inventing future wins', () => {
    vi.setSystemTime(new Date(2026, 11, 24, 0, 0, 5));
    const b: Beach = new Map();
    startDemo((e) => applyEvent(b, e))();
    b.forEach((x) => x.done.forEach((d) => expect(d.at).toBeLessThanOrEqual(Date.now())));
  });
});

it('knows research from plain work', () => {
  for (const x of ['Research 3 venues', 'Daily AI news digest from X', 'AI Surfer Connect tag alerts', 'Looking into refunds']) expect(isResearch(x)).toBe(true);
  for (const x of ['Write the newsletter', 'Set up Beach messages routine', '', undefined]) expect(isResearch(x)).toBe(false);
});
