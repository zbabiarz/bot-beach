// Click a bot on the bench, then spot it yourself. It happens right there at the gym, on the real beach.
import { bestAt, setBest } from '../records';
import { clank, thud } from '../sound';
import type { Bot } from '../state';
import { Lift, SECONDS, weightAt, type Key } from './rules';

export interface Bench {
  /** Moves the game on. The beach calls this every frame. */
  tick(dt: number): void;
  /** How far up the bar is, 0 to 1. */
  readonly bar: number;
  readonly discs: number;
  readonly lift: Lift;
  close(): void;
}

export function benchPress(bot: Bot, on: { record(): void; done(): void }): Bench {
  const box = document.createElement('dialog');
  box.id = 'lift';
  box.setAttribute('aria-label', `Bench press with ${bot.name}`);
  // Only our own words here. The bot's name goes in as plain text.
  box.innerHTML = `
    <button id="lift-out" type="button">‹ Beach</button>
    <div id="lift-top"><b id="lift-lb"></b><span id="lift-say" role="status"></span></div>
    <div id="lift-start" class="lift-card"><h2></h2>
      <p>Press <kbd>X</kbd> <kbd>Y</kbd> <kbd>X</kbd> <kbd>Y</kbd> as fast as you can to push the bar up.</p>
      <p>Every lift adds 20 lb.</p></div>
    <div id="lift-over" class="lift-card" hidden><small></small><h2></h2><p></p>
      <button type="button" class="again">Lift again</button><button type="button" class="home">Back to the beach</button></div>
    <div id="lift-pad"><div id="lift-time"><i></i></div>
      <button type="button" tabindex="-1" data-k="x">X</button><button type="button" tabindex="-1" data-k="y">Y</button></div>`;
  const $ = <T extends HTMLElement>(s: string) => box.querySelector<T>(s)!;
  const lb = $('#lift-lb'), say = $('#lift-say'), start = $('#lift-start'), over = $('#lift-over'), pad = $('#lift-pad'), time = $('#lift-time i');
  const keys = [...box.querySelectorAll<HTMLButtonElement>('[data-k]')], off = new AbortController();
  $('#lift-start h2').textContent = `Spot ${bot.name}`;
  let lift = new Lift(), was = lift.phase;

  /** A record counts even if you leave before your arms give out. */
  const keep = () => { if (lift.best <= bestAt('bench', bot.id)) return false; setBest('bench', bot.id, lift.best); return true; };
  let record = false;
  const draw = () => {
    const p = lift.phase, n = p === 'lower' ? lift.n - 1 : lift.n;
    lb.textContent = p === 'done' ? '' : `${weightAt(n)} lb`;
    time.style.transform = `scaleX(${p === 'push' ? lift.left / SECONDS : p === 'done' ? 0 : 1})`;
    time.classList.toggle('low', p === 'push' && lift.left < 1.6);
    keys.forEach((b) => b.classList.toggle('next', (p === 'ready' || p === 'push') && b.dataset.k === lift.next));
    if (p === was) return;
    was = p;
    start.hidden = p !== 'ready';
    pad.hidden = p === 'done';
    if (p === 'lower') { clank(); say.textContent = 'Up!'; if (keep()) { if (!record) on.record(); record = true; } }
    if (p === 'push') say.textContent = lift.n ? '20 lb more' : '';
    if (p === 'done') {
      thud();
      say.textContent = '';
      $('#lift-over small').textContent = record ? 'New record' : 'Heaviest lift';
      $('#lift-over h2').textContent = lift.best ? `${lift.best} lb` : 'Not this time';
      const best = bestAt('bench', bot.id);
      $('#lift-over p').textContent = record ? `${bot.name} is stronger than ever.` : best ? `${bot.name}'s record is ${best} lb.` : 'Keep X and Y taking turns.';
      over.hidden = false;
      // Someone still tapping fast shouldn't start again by accident.
      over.classList.add('wait');
      setTimeout(() => { over.classList.remove('wait'); if (box.open && !over.hidden) $('.again').focus(); }, 700);
    }
  };
  const push = (k: Key) => {
    const b = keys.find((o) => o.dataset.k === k)!, counted = lift.press(k);
    b.classList.remove('hit', 'miss');
    void b.offsetWidth;
    if (lift.phase !== 'done') b.classList.add(counted ? 'hit' : 'miss');
    draw();
  };
  keys.forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); push(b.dataset.k as Key); }));
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const letter = e.key.toLowerCase(), k = letter === 'x' || e.key === 'ArrowLeft' ? 'x' : letter === 'y' || e.key === 'ArrowRight' ? 'y' : null;
    if (k) { e.preventDefault(); push(k); }
  }, { signal: off.signal });
  $('.again').onclick = () => { lift = new Lift(); was = 'done'; record = false; over.hidden = true; draw(); };
  $('.home').onclick = $('#lift-out').onclick = () => box.close();
  box.addEventListener('close', () => { off.abort(); keep(); box.remove(); on.done(); }, { once: true });
  document.body.append(box);
  draw();
  box.showModal();
  $('#lift-out').blur();
  return {
    tick(dt) { lift.tick(dt); draw(); },
    get bar() { return lift.bar; },
    get discs() { return 1 + Math.floor((lift.phase === 'lower' ? lift.n - 1 : lift.n) / 2); },
    get lift() { return lift; },
    close: () => box.close(),
  };
}
