// The rules of the beach. Pure: no drawing, no network, no clock of its own.
import type { Plan } from './ninety';

export const SHAPES = ['round', 'cloud', 'square', 'sparkle', 'clover', 'heart', 'flower', 'drop', 'pill', 'wedge', 'pentagon', 'star', 'hex', 'snowflake'] as const;
export type Shape = (typeof SHAPES)[number];

/** One line of the chat between the owner and a bot. */
export interface Message { id: string; from: 'me' | 'bot'; text: string; at: number; state?: 'sending' | 'sent' | 'failed' | 'badkey' | 'unsure' | 'answered'; /** Why it failed, when known. */ why?: 'key'; /** Asked of several bots at once. */ huddle?: true; /** The question a bot is answering. */ to?: string }

/** What a skill does, how the bot goes about it, and something to say to use it. In the bot's own words. */
export interface SkillInfo { name: string; does: string; how?: string; ask?: string }

export interface Bot {
  id: string;
  name: string;
  role: string;
  shape: Shape;
  color: string;
  status: 'free' | 'working' | 'needs';
  task?: string;
  startedAt?: number;
  finishedAt?: number;
  lastSeen: number;
  /** `for` is the line of the owner's 90% list it helped with, when the bot said. */
  done: { title: string; at: number; for?: string }[];
  next?: { title: string; at: number };
  chat?: Message[];
  /** What it says it's good at, in its own few words. */
  skills?: string[];
  /** The longer story of a skill, for those it has explained. */
  skillInfo?: SkillInfo[];
  /** Another bot put it on the beach, and it hasn't checked in by itself yet. */
  brought?: true;
  /** True once the owner has turned on messages for it. */
  reachable?: boolean;
}

export type BeachEvent = { botId: string; at: number } & (
  | { type: 'hello'; name: string; role: string; shape: Shape; color: string; skills?: string[]; skillInfo?: SkillInfo[] }
  | { type: 'started'; task: string }
  | { type: 'finished'; task: string; for?: string }
  | { type: 'needs_you'; task: string }
  | { type: 'next'; title: string; when: number }
);

export type Activity = 'working' | 'celebrating' | 'free' | 'needs' | 'napping';

/** Jobs can take seconds. Keep the surfer at the laptop long enough to be seen. */
export const MIN_WORK_MS = 20_000;
export const CELEBRATE_MS = 5_000;
export const QUIET_MS = 26 * 60 * 60 * 1000;
/** Enough for a bot that runs every five minutes, all day. */
const KEEP_DONE = 300;

export type Beach = Map<string, Bot> & { /** The owner's 90/10, once they've set it up. */ plan?: Plan };

export function applyEvent(beach: Beach, e: BeachEvent): void {
  if (e.type === 'hello') {
    const old = beach.get(e.botId);
    const looks = { name: e.name, role: e.role, shape: e.shape, color: e.color, ...(e.skills ? { skills: e.skills, skillInfo: e.skillInfo } : {}) };
    beach.set(e.botId, old
      ? { ...old, ...looks, lastSeen: Math.max(old.lastSeen, e.at) }
      : { id: e.botId, ...looks, status: 'free', lastSeen: e.at, done: [] });
    return;
  }
  const bot = beach.get(e.botId);
  if (!bot) return;
  const late = e.at < bot.lastSeen;
  bot.lastSeen = Math.max(bot.lastSeen, e.at);
  if (e.type === 'next') {
    bot.next = { title: e.title, at: e.when };
    return;
  }
  if (e.type === 'finished') {
    // A finished job always counts, even if its message arrived out of order.
    bot.done.unshift({ title: e.task, at: e.at, ...(e.for ? { for: e.for } : {}) });
    bot.done.sort((a, b) => b.at - a.at);
    // Too many to keep: drop the oldest one that has a newer twin, so a busy routine can't push out a rare job.
    while (bot.done.length > KEEP_DONE) {
      const twin = (d: Bot['done'][number]) => JSON.stringify([d.title, d.for]), seen = new Set<string>();
      let drop = bot.done.length - 1;
      bot.done.forEach((d, i) => { if (seen.has(twin(d))) drop = i; else seen.add(twin(d)); });
      bot.done.splice(drop, 1);
    }
    if (late) return;
    bot.status = 'free';
    bot.task = undefined;
    bot.finishedAt = e.at;
    return;
  }
  if (late) return;
  if (e.type === 'started') {
    bot.status = 'working';
    bot.startedAt = e.at;
    bot.finishedAt = undefined;
    if (bot.next?.title === e.task) bot.next = undefined;
  } else {
    bot.status = 'needs';
  }
  bot.task = e.task;
}

/** Looking things up gets its own sign. Everything else is plain work. */
export const isResearch = (task = '') => /\b(research\w*|search\w*|look(ing)? (up|for|into)|investigat\w*|find(ing)?|scan\w*|digest|news|compar\w*|analy[sz]\w*|monitor\w*|alerts?)\b/i.test(task);

/** True when the bot has gone silent, whatever it last claimed to be doing. */
export const isQuiet = (b: Bot, now: number) => now - b.lastSeen > QUIET_MS;

/** What the surfer should be acting out right now. */
export function activityOf(b: Bot, now: number): Activity {
  if (b.status === 'needs') return 'needs';
  if (isQuiet(b, now)) return 'napping';
  if (b.status === 'working') return 'working';
  if (b.finishedAt !== undefined) {
    const party = Math.max(b.finishedAt, (b.startedAt ?? b.finishedAt - MIN_WORK_MS) + MIN_WORK_MS);
    if (now < party) return 'working';
    if (now < party + CELEBRATE_MS) return 'celebrating';
  }
  return 'free';
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
export const doneToday = (b: Bot, now: number) => b.done.filter((d) => sameDay(d.at, now));

/** The scoreboard uses real status, never the lingering one. */
export function score(beach: Beach, now: number) {
  let working = 0, needs = 0, done = 0;
  for (const b of beach.values()) {
    if (b.status === 'needs') needs++;
    else if (b.status === 'working' && !isQuiet(b, now)) working++;
    done += doneToday(b, now).length;
  }
  return { working, needs, done };
}

export function aroundTime(at: number, now: number): string {
  const mins = Math.round((at - now) / 60_000);
  if (mins <= 2) return 'any minute now';
  if (mins < 60) return `in about ${mins} min`;
  const d = new Date(at);
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
  return sameDay(at, now) ? `around ${t}` : `${d.toLocaleDateString([], { weekday: 'long' })} around ${t}`;
}

export function ago(at: number, now: number): string {
  const m = Math.floor((now - at) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} hr ago`;
  return `${Math.floor(h / 24)} days ago`;
}
