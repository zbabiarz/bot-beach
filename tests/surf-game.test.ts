import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (f: string) => readFileSync(new URL(`../src/surf-game/${f}`, import.meta.url), 'utf8');
const game = read('game.js'), stage = read('stage.html'), all = game + stage + read('index.ts') + read('game.css');

test('every part of the screen the game reaches for is there', () => {
  const ids = [...new Set([...game.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]))];
  expect(ids.length).toBeGreaterThan(20);
  for (const id of ids) expect(stage, id).toContain(`id="${id}"`);
});
test('the game keeps to itself: nothing is sent or loaded', () => {
  expect(all).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\/|url\(|@import/);
});
test('everything it listens to on the page stops when it closes', () => {
  const listens = game.split('\n').filter((l) => /(window|document)\.addEventListener/.test(l));
  expect(listens.length).toBeGreaterThan(2);
  expect(game.match(/(window|document)\.addEventListener/g)!.length).toBe(game.match(/\{signal\}\)/g)!.length);
  for (const s of ['off.abort()', 'cancelAnimationFrame(next)', 'clearInterval(A.beat8)', 'A.ctx.close()', 'watch.disconnect()']) expect(game).toContain(s);
});
