// Turns one check-in message from a bot into beach events. Pure and strict:
// only the fields below are ever kept, cut to a short length.
import { namedItem, PlanError, suggestStar } from '../src/ninety.js';
import { applyEvent, SHAPES, type Beach, type Bot, type BeachEvent, type SkillInfo } from '../src/state.js';

const COLORS = ['#ff7a1a', '#7b45e0', '#10ab9c', '#f02c86', '#2f7df2', '#35b34a', '#ee3345', '#e5a713'];
const MAX_BOTS = 60, DAY = 86_400_000;
export const STATUSES = ['hello', 'started', 'finished', 'needs_you', 'reply', 'north_star'] as const;

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
/** Longer writing: keeps line breaks, drops other control characters. */
export const tidy = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
export const nameOf = (v: unknown) => text(v, 40);
export const botId = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** Up to eight skills, each once: a short name, or a name with its story. Nothing usable leaves the old list alone. */
function skillsOf(v: unknown, old: SkillInfo[] = []): { skills?: string[]; skillInfo?: SkillInfo[] } {
  const told = new Map<string, SkillInfo | undefined>();
  for (const x of Array.isArray(v) ? v.slice(0, 40) : []) {
    const m = (typeof x === 'object' && x !== null ? x : { name: x }) as Record<string, unknown>, name = text(m.name, 32);
    if (!name || told.get(name) || (!told.has(name) && told.size >= 8)) continue;
    const does = text(m.does, 240), how = tidy(Array.isArray(m.how) ? m.how.filter((s) => typeof s === 'string').join('\n') : m.how, 500), ask = text(m.ask, 160);
    // A bare name later on doesn't wipe a story it told before.
    told.set(name, does ? { name, does, ...(how ? { how } : {}), ...(ask ? { ask } : {}) } : old.find((o) => o.name === name));
  }
  const info = [...told.values()].filter((i) => !!i);
  return told.size ? { skills: [...told.keys()], ...(info.length ? { skillInfo: info } : {}) } : {};
}

export type Result = { ok: true } | { ok: false; error: string };

export function checkIn(beach: Beach, raw: unknown, now: number): Result {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'Send a JSON object.' };
  const m = raw as Record<string, unknown>;
  const name = text(m.bot, 40), id = botId(name), status = text(m.status, 20), job = text(m.job, 120);
  if (!id) return { ok: false, error: 'Missing "bot": your name.' };
  if (!(STATUSES as readonly string[]).includes(status)) return { ok: false, error: `"status" must be one of: ${STATUSES.join(', ')}.` };
  if (status === 'reply') {
    const bot = beach.get(id), said = tidy(m.text, 4000), to = text(m.reply_to, 40);
    if (!bot) return { ok: false, error: 'Say hello first.' };
    if (!said) return { ok: false, error: 'Missing "text": your reply.' };
    bot.lastSeen = Math.max(bot.lastSeen, now);
    // A bot that retries shouldn't say everything twice.
    const asked = bot.chat?.find((c) => c.from === 'me' && c.id === to);
    // The same words can still be a real answer to a different question.
    if (bot.chat?.some((c) => c.from === 'bot' && c.text === said && c.to === asked?.id && now - c.at < 10 * 60_000)) return { ok: true };
    if (asked) asked.state = 'answered';
    bot.chat = [...(bot.chat ?? []), { id: `r${now}-${bot.chat?.length ?? 0}`, from: 'bot' as const, text: said, at: now, ...(asked ? { to: asked.id } : {}) }].slice(-40);
    return { ok: true };
  }
  if (status === 'north_star') {
    const bot = beach.get(id);
    if (!bot) return { ok: false, error: 'Say hello first.' };
    try { beach.plan = suggestStar(beach.plan, bot.name, m.text); } catch (e) { if (e instanceof PlanError) return { ok: false, error: e.message }; throw e; }
    bot.lastSeen = Math.max(bot.lastSeen, now);
    return { ok: true };
  }
  if (status !== 'hello' && !job) return { ok: false, error: 'Missing "job": a few plain words.' };

  const events: BeachEvent[] = [], next = text(m.next, 120);
  if (next) {
    const when = Date.parse(text(m.next_at, 40));
    if (!(when > now - 10 * 60_000 && when < now + 366 * DAY)) return { ok: false, error: '"next" needs "next_at": a future time like 2027-01-31T15:00:00Z.' };
    events.push({ type: 'next', botId: id, at: now, title: next, when });
  }
  const known = beach.get(id);
  if (!known && beach.size >= MAX_BOTS) return { ok: false, error: 'This beach is full.' };
  const n = beach.size;
  // Bots that forget to say hello still get a surfer.
  const hello: BeachEvent = {
    type: 'hello', botId: id, at: now, name: known && status !== 'hello' ? known.name : name, role: text(m.role, 60) || known?.role || 'Bot',
    ...(status === 'hello' ? skillsOf(m.skills, known?.skillInfo) : {}),
    shape: known?.shape ?? SHAPES[(n * 5) % SHAPES.length], color: known?.color ?? COLORS[n % COLORS.length],
  };
  if (!known || status === 'hello') applyEvent(beach, hello);
  delete beach.get(id)!.brought;
  // The job first: starting one clears it from "coming up", then any new plan is added.
  if (status === 'finished') applyEvent(beach, { type: status, botId: id, at: now, task: job, for: namedItem(beach.plan, m.for) });
  else if (status === 'started' || status === 'needs_you') applyEvent(beach, { type: status, botId: id, at: now, task: job });
  events.forEach((e) => applyEvent(beach, e));
  return { ok: true };
}

/** One bot saying hello for the whole crew. A bad line is left out and named, and doesn't stop the others. */
export function checkInAll(beach: Beach, list: unknown[], now: number): { added: string[]; skipped: string[] } {
  const added: string[] = [], skipped: string[] = [];
  for (const raw of list.slice(0, MAX_BOTS)) {
    const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>, id = botId(text(m.bot, 40)), old = beach.get(id);
    // A bot that already speaks for itself is left exactly as it is.
    if (old && !old.brought) { added.push(old.name); continue; }
    if (!checkIn(beach, { bot: m.bot, status: 'hello', role: m.role, skills: m.skills }, now).ok) { skipped.push(text(m.bot, 40) || 'no name'); continue; }
    beach.get(id)!.brought = true;
    added.push(beach.get(id)!.name);
  }
  return { added: [...new Set(added)], skipped };
}

/** The owner picks how a bot looks. Its history is untouched. */
export function setLook(beach: Beach, raw: unknown): Result {
  const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bot = typeof m.id === 'string' ? beach.get(m.id) : undefined, shape = SHAPES.find((s) => s === m.shape);
  if (!bot) return { ok: false, error: 'No such bot.' };
  if (!shape || typeof m.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(m.color)) return { ok: false, error: 'Pick a shape and a color.' };
  bot.shape = shape;
  bot.color = m.color.toLowerCase();
  return { ok: true };
}

export const pack = (beach: Beach) => JSON.stringify({ v: 1, bots: [...beach.values()], plan: beach.plan });
export function unpack(s: string): Beach {
  const d = JSON.parse(s) as { bots: Bot[]; plan?: Beach['plan'] }, beach: Beach = new Map(d.bots.map((b) => [b.id, b]));
  if (d.plan) beach.plan = d.plan;
  return beach;
}
