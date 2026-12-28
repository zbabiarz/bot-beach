// The rules of the 90/10. Pure: the owner says what's in it, bots or the owner say which job helped with what.
// Nothing here guesses. A job nobody has sorted stays "not sorted".
import type { Beach } from './state';

export interface Item { id: string; text: string }
export type Felt = 'yes' | 'same' | 'no';
export interface Plan {
  /** What the owner wants off their plate. */
  ninety: Item[];
  /** What they love doing. */
  ten: string[];
  /** Where the owner put a job, by its name. Beats what the bot said. */
  sorted: [string, string][];
  /** Weekly answers to "did you get more time for your 10%?" */
  felt: { at: number; more: Felt }[];
  /** Who they help, and why it matters to them. */
  why?: string;
  /** Their North Star, in words they approved. */
  star?: string;
  /** A North Star a bot suggested. It only counts once the owner takes it. */
  idea?: { text: string; bot: string };
}
export const NONE = 'none', MOST_ITEMS = 8, MAX_TEXT = 80, MAX_LONG = 300, WEEK = 7 * 86_400_000;

export const plainKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const line = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]+/g, '').trim().slice(0, max).trim() : '');
function lines<T>(v: unknown, text: (x: T) => unknown): { raw: T; text: string }[] {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v.slice(0, 40) as T[] : []).map((raw) => ({ raw, text: line(text(raw)) }))
    .filter((x) => { const k = plainKey(x.text); return !!k && !seen.has(k) && !!seen.add(k); });
}

export class PlanError extends Error {}

/** Saves the lists. A line that keeps its id keeps its jobs, even when reworded. */
export function setPlan(old: Plan | undefined, raw: Record<string, unknown>, now: number): Plan {
  const items = lines<{ id?: unknown; text?: unknown } | null>(raw.ninety, (x) => x?.text), ten = lines<unknown>(raw.ten, (x) => x).map((x) => x.text);
  if (!items.length) throw new PlanError('Add at least one thing you want off your plate.');
  if (items.length > MOST_ITEMS || ten.length > MOST_ITEMS) throw new PlanError(`Keep each list to ${MOST_ITEMS} or fewer.`);
  const known = new Set(old?.ninety.map((x) => x.id)), used = new Set<string>();
  const fresh = (i: number): string => { const id = `n${now.toString(36)}-${i}`; return known.has(id) || used.has(id) ? fresh(i + MOST_ITEMS) : id; };
  const ninety = items.map(({ raw: x, text }, i) => {
    const id = typeof x?.id === 'string' && known.has(x.id) && !used.has(x.id) ? x.id : fresh(i);
    used.add(id);
    return { id, text };
  });
  // A page from before this question existed doesn't send it, and mustn't wipe it.
  const why = 'why' in raw ? line(raw.why, MAX_LONG) : old?.why;
  return { ninety, ten, sorted: (old?.sorted ?? []).filter(([, to]) => to === NONE || used.has(to)), felt: old?.felt ?? [], ...(why ? { why } : {}), ...(old?.star ? { star: old.star } : {}), ...(old?.idea ? { idea: old.idea } : {}) };
}

/** The owner's own word on their North Star. Empty words take it down. Either way, a bot's suggestion has been dealt with. */
export function setStar(plan: Plan | undefined, raw: Record<string, unknown>): Plan {
  if (!plan) throw new PlanError('Set up your 90/10 first.');
  const { star: _s, idea: _i, ...rest } = plan, star = 'text' in raw ? line(raw.text, MAX_LONG) : plan.star;
  return { ...rest, ...(star ? { star } : {}) };
}
/** A bot suggests one. The owner's own North Star is never touched. */
export function suggestStar(plan: Plan | undefined, bot: string, said: unknown): Plan {
  const text = line(said, MAX_LONG);
  if (!plan) throw new PlanError("Your owner hasn't set up their 90/10 yet.");
  if (!text) throw new PlanError('Missing "text": the North Star.');
  return { ...plan, idea: { text, bot } };
}

/** Puts every job with this name, past and future, in one place. */
export function sortJob(plan: Plan | undefined, raw: Record<string, unknown>): Plan {
  const job = typeof raw.job === 'string' ? plainKey(raw.job.slice(0, 200)) : '', to = String(raw.to ?? '');
  if (!plan) throw new PlanError('Set up your 90/10 first.');
  if (!job) throw new PlanError('Which job?');
  if (to !== NONE && !plan.ninety.some((x) => x.id === to)) throw new PlanError("That's not on your list any more.");
  return { ...plan, sorted: [...plan.sorted.filter(([k]) => k !== job), [job, to] as [string, string]].slice(-300) };
}

/** One answer a week. Answering again changes it. */
export function setFelt(plan: Plan | undefined, raw: Record<string, unknown>, now: number): Plan {
  if (!plan) throw new PlanError('Set up your 90/10 first.');
  const more = (['yes', 'same', 'no'] as const).find((x) => x === raw.more);
  if (!more) throw new PlanError('Pick an answer.');
  const last = plan.felt.at(-1), again = !!last && now - last.at < WEEK;
  return { ...plan, felt: [...(again ? plan.felt.slice(0, -1) : plan.felt), { at: again ? last.at : now, more }].slice(-52) };
}

/** The list line a bot named, word for word. Anything else is left for the owner to sort. */
export const namedItem = (plan: Plan | undefined, said: unknown): string | undefined => {
  const k = typeof said === 'string' ? plainKey(said.slice(0, 200)) : '';
  return k ? plan?.ninety.find((x) => plainKey(x.text) === k)?.id : undefined;
};

export interface Job { title: string; bots: string[]; times: number; at: number }
export interface Week { items: (Item & { jobs: Job[]; times: number })[]; other: Job[]; unsorted: Job[]; helped: number }
/** The last 7 days: which jobs helped with what. */
export function week(beach: Beach, now: number): Week | null {
  const plan = beach.plan;
  if (!plan) return null;
  const sorted = new Map(plan.sorted), ids = new Set(plan.ninety.map((x) => x.id)), places = new Map<string, Map<string, Job>>();
  for (const b of beach.values()) for (const d of b.done) {
    if (now - d.at >= WEEK) continue;
    const k = plainKey(d.title), to = sorted.get(k) ?? (d.for && ids.has(d.for) ? d.for : '');
    const jobs = places.get(to) ?? new Map<string, Job>(), j = jobs.get(k) ?? { title: d.title, bots: [], times: 0, at: 0 };
    places.set(to, jobs.set(k, j));
    j.times++;
    if (d.at > j.at) { j.at = d.at; j.title = d.title; }
    if (!j.bots.includes(b.name)) j.bots.push(b.name);
  }
  const at = (id: string) => [...(places.get(id)?.values() ?? [])].sort((a, b) => b.at - a.at);
  const items = plan.ninety.map((x) => { const jobs = at(x.id); return { ...x, jobs, times: jobs.reduce((n, j) => n + j.times, 0) }; });
  return { items, other: at(NONE), unsorted: at(''), helped: items.filter((x) => x.times).length };
}
