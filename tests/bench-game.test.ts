import { expect, test } from 'vitest';
import { Lift, SECONDS, weightAt } from '../src/bench-game/rules';

/** Plays a whole go at this many good presses a second. */
function play(speed: number, keys: ('x' | 'y')[] = ['x', 'y']) {
  const l = new Lift();
  let i = 0, wait = 0;
  for (let t = 0; t < 600 && l.phase !== 'done'; t += 1 / 60) {
    if ((wait -= 1 / 60) <= 0) { wait += 1 / speed; if (l.phase !== 'lower') l.press(keys[i++ % keys.length]); }
    l.tick(1 / 60);
  }
  return l;
}
test('faster hands lift more, and everyone runs out in the end', () => {
  const [slow, good, quick] = [4, 7, 11].map((s) => play(s));
  for (const l of [slow, good, quick]) expect(l.phase).toBe('done');
  expect(slow.best).toBeGreaterThanOrEqual(65);
  expect(good.best).toBeGreaterThan(slow.best);
  expect(quick.best).toBeGreaterThan(good.best);
});
test('the same key over and over gets nowhere', () => { expect(play(20, ['x']).best).toBe(0); });
test('the clock waits for the first press', () => {
  const l = new Lift();
  l.tick(60);
  expect(l.phase).toBe('ready');
  l.press('y');
  l.tick(SECONDS + 0.1);
  expect(l.phase).toBe('done');
  expect(l.press('x')).toBe(false);
});
test('each lift that goes up adds weight and a fresh clock', () => {
  const l = new Lift();
  for (let i = 0; l.phase !== 'lower'; i++) l.press(i % 2 ? 'y' : 'x');
  expect(l.best).toBe(weightAt(0));
  expect(l.press('x')).toBe(false);
  l.tick(1);
  expect([l.phase, l.left, l.bar]).toEqual(['push', SECONDS, 0]);
  expect(weightAt(l.n)).toBe(weightAt(0) + 20);
});
