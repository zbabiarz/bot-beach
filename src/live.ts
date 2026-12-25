// Real bots: signs the owner in and asks their private page for the latest every few seconds.
import type { Plan } from './ninety';
import type { Beach, Bot } from './state';

const SAVED = 'beach-owner-key';
/** The private link carries the key after #, which browsers never send to a server. It is only needed to set a password. */
export function linkKey(): string | null {
  const k = /^#key=([\w-]+)$/.exec(location.hash)?.[1];
  if (k) {
    localStorage.setItem(SAVED, k);
    history.replaceState(null, '', location.pathname);
  }
  return localStorage.getItem(SAVED);
}
export const forgetKey = () => localStorage.removeItem(SAVED);

/** Resolves with the answer, or throws an Error whose message is fit to show. */
export async function ask<T = { ok: true }>(path: string, send?: object, key?: string | null, wait = 12_000): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: send ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(wait), body: send && JSON.stringify(send),
      headers: { ...(send ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    });
  } catch { throw new Error("Can't reach your beach right now. Check your internet and try again."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error ?? 'Something went wrong. Try again.'), { status: r.status });
  return d;
}

export type LiveStatus = 'ok' | 'lost' | 'locked';
export interface Live { stop(): void; soon(): void; /** Resolves once a look that started after this call has come back. */ fresh(): Promise<void> }
export function startLive(beach: Beach, on: (s: LiveStatus, skew: number, version?: string) => void): Live {
  let timer: ReturnType<typeof setTimeout>, stopped = false, busy = false, again = false, fails = 0, waiting: (() => void)[] = [];
  // Looks often while things are happening, and half as often once it has been still for a while.
  let tag = '', moved = Date.now();
  const poll = async () => {
    if (stopped) return;
    if (busy) { again = true; return; }
    clearTimeout(timer);
    busy = true;
    const told = waiting;
    waiting = [];
    try {
      const d = await ask<{ now: number; version?: string; same?: true; tag?: string; plan?: Plan; bots: Bot[] }>(`/api/beach${tag ? `?have=${tag}` : ''}`);
      if (!d.same) {
        if (tag) moved = Date.now();
        tag = d.tag ?? '';
        const ids = new Set(d.bots.map((b) => b.id));
        for (const id of beach.keys()) if (!ids.has(id)) beach.delete(id);
        d.bots.forEach((b) => beach.set(b.id, b));
        beach.plan = d.plan;
      }
      fails = 0;
      on('ok', d.now - Date.now(), d.version);
    } catch (e) {
      if ((e as { status?: number }).status === 401) { stopped = true; return on('locked', 0); }
      // One blip is normal. Say so only when it keeps happening.
      if (++fails >= 2) on('lost', NaN);
    } finally {
      told.forEach((f) => f());
      busy = false;
      if (!stopped && !document.hidden) timer = setTimeout(poll, again ? 0 : Math.min(60_000, (Date.now() - moved > 120_000 ? 10_000 : 5_000) * 2 ** Math.max(0, fails - 1)));
      again = false;
    }
  };
  // Rest while nobody is looking, catch up the moment they are.
  /** Asks for everything again, in case the screen shows something that was never saved. */
  const whole = () => { tag = ''; moved = Date.now(); void poll(); };
  const wake = () => { if (document.hidden) clearTimeout(timer); else { moved = Date.now(); void poll(); } };
  document.addEventListener('visibilitychange', wake);
  void poll();
  return { stop: () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); }, soon: whole, fresh: () => new Promise((f) => { waiting.push(f); whole(); }) };
}
