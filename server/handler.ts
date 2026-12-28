// The whole private service. Bots check in with one key. The owner comes in with a password.
import type { Beach, Message } from '../src/state.js';
import { botId, checkIn, checkInAll, nameOf, pack, setLook, tidy, unpack, type Result } from './checkin.js';
import { countGuess, crewKey, forgetGuesses, hide, hookAllowed, lockWith, newBack, newDoor, noCookie, oneKey, opens, reveal, same, sessionCookie, sha, signedIn, spareKey, whichKey, type Door } from './door.js';
import { PlanError, setFelt, setPlan, setStar, sortJob } from '../src/ninety.js';
import { bringMessage, everyoneMessage, messagingMessage, newKeyMessage, skillsMessage, sortingMessage, starMessage, setupMessage } from './setup-message.js';

export interface Store {
  /** No tag means it was found somewhere else and has never been saved here. */
  read(): Promise<{ text: string; tag: string | null } | null>;
  /** Resolves false when someone else saved first. */
  write(text: string, tag: string | null): Promise<boolean>;
  /** Just the version, where asking for it is cheaper than reading it all. */
  tag?(): Promise<string | null>;
}
export interface Service {
  beach: Store;
  door: Store;
  botKey?: string;
  ownerKey?: string;
  /** A fresh copy: whoever opens it first chooses the password. */
  selfSetup?: boolean;
  noStorage?: boolean;
  now?: () => number;
  send?: typeof fetch;
  hookAllowed?: (url: string) => boolean;
  /** The beach's public address, when the host says which one it is. */
  site?: string;
  /** Changes with every update of the page, so open pages know to refresh. */
  version?: string;
}

/** Pages opened before an update only know "failed", so a refused key is sent as that plus the reason. */
const plain = (m: Message): Message => (m.state === 'badkey' ? { ...m, state: 'failed', why: 'key' } : m);
const KEEP_CHAT = 40, MIN_PASSWORD = 10, MAX_TABLE = 6;
const reply = (status: number, body: unknown, more: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', ...more } });
const no = (status: number, error: string) => reply(status, { ok: false, error });
class Stop extends Error { constructor(readonly status: number, message: string) { super(message); } }

/** A key saved by hand often brings along a second "Bearer", quotes or a space. */
const sentKey = (req: Request) =>
  /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1].replace(/^[\s"'`]*(?:Authorization:\s*)?(?:Bearer\s+)?["'`]*|[\s"'`]+$/gi, '') ?? '';
function hasKey(req: Request, key: string | undefined): key is string {
  const sent = sentKey(req);
  // A missing or short key locks the door rather than opening it.
  return !!key && key.length >= 24 && !!sent && same(sent, key);
}
async function body(req: Request, most = 9000): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > most) throw new Stop(413, 'Too long.');
  let m: unknown;
  try { m = JSON.parse(raw); } catch { throw new Stop(400, 'That is not valid JSON.'); }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) throw new Stop(400, 'Send a JSON object.');
  return m as Record<string, unknown>;
}
/** Read, change, save. Starts over if someone else saved first. Throwing Stop saves nothing. */
async function change<T, R>(store: Store, open: (s: string | null) => T, close: (t: T) => string, edit: (t: T) => R): Promise<R> {
  for (let i = 0; i < 8; i++) {
    const had = await store.read(), it = open(had?.text ?? null), r = edit(it);
    if (await store.write(close(it), had?.tag ?? null)) return r;
    await new Promise((f) => setTimeout(f, 40 + Math.random() * 120 * (i + 1)));
  }
  throw new Stop(503, 'Busy, try again.');
}
const openBeach = (s: string | null): Beach => (s ? unpack(s) : new Map());
const openDoor = (s: string | null): Door => (s ? JSON.parse(s) : newDoor());
const changeBeach = <R>(s: Service, edit: (b: Beach) => R) => change(s.beach, openBeach, pack, edit);
const changeDoor = <R>(s: Service, edit: (d: Door) => R) => change(s.door, openDoor, JSON.stringify, edit);
const readDoor = async (s: Service) => openDoor((await s.door.read())?.text ?? null);
const orStop = (r: Result) => { if (!r.ok) throw new Stop(400, r.error); };

/** The owner's key is the master: it can always set a new password. Everyone else needs to be signed in. */
async function owner(req: Request, s: Service, now: number): Promise<{ door: Door; key: string; tag?: string | null }> {
  const key = s.ownerKey;
  if (!key || key.length < 24) throw new Stop(401, 'Please sign in.');
  const had = await s.door.read(), door = openDoor(had?.text ?? null);
  if (!hasKey(req, key) && !signedIn(req, door, key, now)) throw new Stop(401, 'Please sign in.');
  return { door, key, tag: had?.tag };
}
/** Other websites can't press buttons here, even in the owner's own browser. */
function sameSite(req: Request) {
  const from = req.headers.get('origin');
  let host = '';
  try { host = from ? new URL(from).host : ''; } catch { host = '?'; }
  if (from && host !== new URL(req.url).host) throw new Stop(403, 'Not from this page.');
}

async function door(req: Request, s: Service, now: number) {
  if (s.noStorage) {
    if (req.method === 'GET') return reply(200, { set: false, in: false, storage: false });
    throw new Stop(503, 'This beach has no storage yet.');
  }
  const key = s.ownerKey;
  if (!key || key.length < 24) throw new Stop(401, 'Not set up.');
  if (req.method === 'GET') {
    const d = await readDoor(s);
    return reply(200, { set: !!d.pass, in: signedIn(req, d, key, now), ...(s.selfSetup && !d.pass ? { fresh: true } : {}) });
  }
  sameSite(req);
  const m = await body(req), password = typeof m.password === 'string' ? m.password : '';
  if (m.do === 'leave') return reply(200, { ok: true }, { 'Set-Cookie': noCookie() });
  if (password.length > 200) throw new Stop(400, 'That password is too long.');
  if (m.do === 'start') {
    if (!s.selfSetup) throw new Stop(401, 'Open your private link first.');
    if (password.length < MIN_PASSWORD) throw new Stop(400, `Use at least ${MIN_PASSWORD} characters.`);
    const taken = () => new Stop(409, 'This beach already has a password. Refresh the page to sign in.');
    if ((await readDoor(s)).pass) throw taken();
    const pass = await lockWith(password), back = newBack();
    // Only the first one through ever gets to choose this way.
    const d = await changeDoor(s, (d) => { if (d.pass) throw taken(); d.pass = pass; d.back = sha(back).toString('base64url'); return d; });
    return reply(200, { ok: true, back }, { 'Set-Cookie': sessionCookie(d, key, now) });
  }
  if (m.do === 'choose') {
    const back = hasKey(req, key) ? null : (await readDoor(s)).back;
    if (back === undefined || (back && !same(sha(sentKey(req)).toString('base64url'), back))) throw new Stop(401, 'Open your private link first.');
    if (password.length < MIN_PASSWORD) throw new Stop(400, `Use at least ${MIN_PASSWORD} characters.`);
    const pass = await lockWith(password);
    const d = await changeDoor(s, (d) => { d.pass = pass; d.epoch = newDoor().epoch; d.tries = {}; return d; });
    return reply(200, { ok: true }, { 'Set-Cookie': sessionCookie(d, key, now) });
  }
  if (m.do !== 'enter') throw new Stop(400, 'Unknown request.');
  const who = req.headers.get('x-vercel-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'here';
  // Nothing is saved for a visitor who has already used up their guesses.
  const d = await changeDoor(s, (d) => { if (!countGuess(d, who, now)) throw new Stop(429, 'Too many tries. Wait 15 minutes, or open your private link.'); return d; });
  if (!(await opens(d, password))) throw new Stop(401, "That password isn't right.");
  const after = await changeDoor(s, (x) => { forgetGuesses(x, who); return x; });
  // The password was changed while this one was being checked.
  if (after.epoch !== d.epoch) throw new Stop(401, 'Please sign in again.');
  return reply(200, { ok: true }, { 'Set-Cookie': sessionCookie(after, key, now) });
}

// Vercel's longer addresses ask for a Vercel sign-in, which a bot can't do. Messages always carry the open one.
const openAt = (url: URL, s: Service) => (s.site && url.hostname.endsWith('.vercel.app') ? `https://${s.site}` : url.origin);

async function look(req: Request, s: Service, now: number) {
  const url = new URL(req.url), looking = req.method === 'GET' && !url.searchParams.has('setup');
  // Asked for together, so both come back in one trip.
  const [{ door, key, tag }, beachTag] = await Promise.all([owner(req, s, now), looking && s.beach.tag ? s.beach.tag() : undefined]);
  if (req.method === 'GET') {
    if (!looking) {
      const plan = openBeach((await s.beach.read())?.text ?? null).plan, items = plan?.ninety.map((x) => x.text) ?? [], crew = crewKey(door, key, s.botKey) ?? '';
      const one = url.searchParams.get('setup') === 'add' ? oneKey(Object.entries(door.keys ?? {}).find(([, k]) => !k.id)?.[0] ?? (await changeDoor(s, spareKey)), key) : crew;
      const at = openAt(url, s);
      return reply(200, { key: one, message: setupMessage(at, one, items), all: everyoneMessage(at, items), bring: bringMessage(at, items), rekey: newKeyMessage(), messaging: messagingMessage(at), skills: skillsMessage(), sorting: sortingMessage(items), star: starMessage(plan) });
    }
    const have = url.searchParams.get('have'), mark = (b: string | null | undefined) => sha(`${b ?? ''}|${tag ?? ''}`).toString('base64url').slice(0, 16);
    if (have && s.beach.tag && have === mark(beachTag)) return reply(200, { now, version: s.version, same: true });
    const had = await s.beach.read(), beach = openBeach(had?.text ?? null), as = mark(had?.tag);
    if (have === as) return reply(200, { now, version: s.version, same: true });
    return reply(200, { now, version: s.version, tag: as, plan: beach.plan, bots: [...beach.values()].filter((b) => !door.gone?.includes(b.id)).map((b) => ({ ...b, chat: b.chat?.map(plain), reachable: b.id in door.hooks })) });
  }
  sameSite(req);
  const m = await body(req);
  if (m.do === 'connect') {
    const id = String(m.id ?? ''), hook = { url: String(m.url ?? '').trim(), key: String(m.key ?? '').trim().replace(/^(Authorization:\s*)?Bearer\s+/i, '') };
    if (!openBeach((await s.beach.read())?.text ?? null).has(id)) throw new Stop(400, 'No such bot.');
    if (/^https?:/i.test(hook.key)) throw new Stop(400, "That's a web address in the Key box. The key is the other one in the routine's Webhook section.");
    if (!(s.hookAllowed ?? hookAllowed)(hook.url)) throw new Stop(400, "That web address doesn't look like one from Grokbot. Copy the URL from the routine's Webhook section.");
    if (!/^[\x21-\x7e]{12,400}$/.test(hook.key)) throw new Stop(400, "That key doesn't look right. Copy it from the routine's Webhook section.");
    await changeDoor(s, (d) => { d.hooks[id] = hide(hook, id, key); });
  } else if (m.do === 'disconnect') await changeDoor(s, (d) => { delete d.hooks[String(m.id ?? '')]; });
  else if (m.do === 'rekey') await changeDoor(s, (d) => { d.crew = (d.crew ?? 0) + 1; });
  else if (m.do === 'remove') {
    const id = String(m.id ?? '');
    if (!openBeach((await s.beach.read())?.text ?? null).has(id)) throw new Stop(400, 'No such bot.');
    // Its way in is closed first, so it can't walk straight back.
    await changeDoor(s, (d) => {
      d.gone = [...(d.gone ?? []).filter((x) => x !== id), id].slice(-300);
      delete d.hooks[id];
      for (const [n, k] of Object.entries(d.keys ?? {})) if (k.id === id) delete d.keys![n];
    });
    await changeBeach(s, (b) => { b.delete(id); });
  }
  else if (m.do === 'plan') await changeBeach(s, (b) => { b.plan = setPlan(b.plan, m, now); });
  else if (m.do === 'sort') await changeBeach(s, (b) => { b.plan = sortJob(b.plan, m); });
  else if (m.do === 'star') await changeBeach(s, (b) => { b.plan = setStar(b.plan, m); });
  else if (m.do === 'felt') await changeBeach(s, (b) => { b.plan = setFelt(b.plan, m, now); });
  else await changeBeach(s, (b) => orStop(setLook(b, m)));
  return reply(200, { ok: true });
}

/** One message to one bot, or the same question to a whole table of them. */
async function send(req: Request, s: Service, now: number) {
  sameSite(req);
  const { door, key } = await owner(req, s, now), m = await body(req);
  const huddle = Array.isArray(m.ids), ids = [...new Set((huddle ? (m.ids as unknown[]) : [m.id ?? '']).map(String))];
  const msg = String(m.msg ?? ''), text = tidy(m.text, 2000);
  if (!text) throw new Stop(400, 'Type a message first.');
  if (!/^[\w-]{8,40}$/.test(msg)) throw new Stop(400, 'Missing message number.');
  if (huddle && (ids.length < 2 || ids.length > MAX_TABLE)) throw new Stop(400, `Pick 2 to ${MAX_TABLE} bots.`);
  // Everyone is checked before anyone is messaged.
  const hooks = new Map(ids.map((id) => {
    const hidden = Object.hasOwn(door.hooks, id) ? door.hooks[id] : undefined;
    if (!hidden) throw new Stop(400, huddle ? "Messages aren't turned on for everyone you picked." : "Messages aren't turned on for this bot yet.");
    try { return [id, reveal(hidden, id, key)] as const; } catch { throw new Stop(400, 'Messages need turning on again for this bot. Press "Fix connection" in its chat.'); }
  }));
  const fresh = await changeBeach(s, (b) => ids.filter((id) => {
    const bot = b.get(id);
    if (!bot) throw new Stop(400, 'No such bot.');
    // The same message asked for twice is only ever sent once.
    if (bot.chat?.some((c) => c.id === msg)) return false;
    bot.chat = [...(bot.chat ?? []), { id: msg, from: 'me' as const, text, at: now, state: 'sending' as const, ...(huddle ? { huddle: true as const } : {}) }].slice(-KEEP_CHAT);
    return true;
  }));
  if (!fresh.length) return reply(200, { ok: true });
  const states = new Map(await Promise.all(fresh.map(async (id) => [id, await deliver(s, hooks.get(id)!, msg, text)] as const)));
  await changeBeach(s, (b) => { for (const [id, state] of states) { const c = b.get(id)?.chat?.find((x) => x.id === msg); if (c && c.state === 'sending') c.state = state; } });
  return reply(200, huddle ? { ok: true, states: Object.fromEntries(states) } : { ok: true, state: states.get(ids[0]) });
}
async function deliver(s: Service, hook: { url: string; key: string }, msg: string, text: string): Promise<Message['state']> {
  try {
    const r = await (s.send ?? fetch)(hook.url, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${hook.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'my private beach page', message_id: msg, message: text }),
    });
    if (!r.ok) console.warn(`Message refused with ${r.status}`);
    return r.ok ? 'sent' : r.status === 401 || r.status === 403 ? 'badkey' : 'failed';
  } catch {
    // It may or may not have arrived. Say so instead of sending it twice.
    return 'unsure';
  }
}

/** A bot checking in, with its own key or the shared one. */
async function arrive(req: Request, s: Service, now: number) {
  const sent = sentKey(req), wrong = () => new Stop(401, 'Wrong or missing key. Ask your owner to open "Add bots" on the beach page and press "Copy just the key".');
  if (sent.length < 24) throw wrong();
  const door = await readDoor(s), n = whichKey(door, sent, s.ownerKey), gone = new Set(door.gone);
  if (!n && !hasKey(req, crewKey(door, s.ownerKey, s.botKey))) throw wrong();
  const m = await body(req, 40_000), group = m.status === 'hello' && Array.isArray(m.bots);
  if (!group && JSON.stringify(m).length > 9000) throw new Stop(413, 'Too long.');
  const id = botId(nameOf(m.bot));
  if (n) {
    if (group) throw new Stop(403, 'This key is for one bot only. Ask your owner for the "All my bots" message.');
    const mine = (k?: { id?: string; name?: string }) => { if (!k) throw wrong(); if (k.id && k.id !== id) throw new Stop(403, `This key belongs to ${k.name}. If that is you, use exactly that name as "bot". If not, ask your owner for your own key.`); };
    mine(door.keys![n]);
    if (!door.keys![n].id) {
      // Only a check-in that would work gets to claim the key.
      orStop(checkIn(new Map(), m, now));
      await changeDoor(s, (d) => {
        mine(d.keys?.[n]);
        for (const [x, k] of Object.entries(d.keys!)) if (x !== n && k.id === id) delete d.keys![x];
        d.keys![n] = { id, name: nameOf(m.bot) };
        d.gone = d.gone?.filter((x) => x !== id);
      });
    }
  } else if (group) {
    const [off, on] = [true, false].map((w) => (m.bots as unknown[]).filter((b) => gone.has(botId(nameOf((b as { bot?: unknown } | null)?.bot))) === w));
    const r = await changeBeach(s, (b) => checkInAll(b, on, now));
    return reply(200, { ok: true, added: r.added, skipped: [...r.skipped, ...off.map((b) => `${nameOf((b as { bot: unknown }).bot)} (your owner took it off the beach)`)] });
  } else if (gone.has(id)) throw new Stop(403, 'Your owner took you off this beach. Please stop sending check-ins.');
  await changeBeach(s, (b) => orStop(checkIn(b, m, now)));
  return reply(200, { ok: true });
}

export async function serve(req: Request, s: Service): Promise<Response> {
  const now = (s.now ?? Date.now)(), path = new URL(req.url).pathname, at = `${req.method} ${path}`;
  try {
    // The steps for bringing everyone in. The same for every beach: no key, no names and nothing the owner wrote.
    if (at === 'GET /api/checkin') return new Response(everyoneMessage(openAt(new URL(req.url), s)), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' } });
    if (at === 'POST /api/checkin') {
      return await arrive(req, s, now);
    }
    if (at === 'GET /api/door' || at === 'POST /api/door') return await door(req, s, now);
    if (at === 'GET /api/beach' || at === 'POST /api/beach') return await look(req, s, now);
    if (at === 'POST /api/send') return await send(req, s, now);
    return no(404, 'Nothing here.');
  } catch (e) {
    if (e instanceof Stop) return no(e.status, e.message);
    if (e instanceof PlanError) return no(400, e.message);
    console.error(e);
    return no(500, 'Something went wrong. Try again.');
  }
}
