import { describe, expect, it, vi } from 'vitest';
import { checkIn, checkInAll, pack, setLook, unpack } from '../server/checkin';
import { countGuess, hide, hookAllowed, newDoor, reveal } from '../server/door';
import { everyoneMessage, setupMessage, skillsMessage } from '../server/setup-message';
import { serve, type Service, type Store } from '../server/handler';
import type { Beach, Message } from '../src/state';
import { WEEK, week } from '../src/ninety';
import { rounds } from '../src/huddle';
import { botLink } from '../src/helpers';
import { stateLine } from '../src/talk';

const BOT = 'b'.repeat(32), OWNER = 'o'.repeat(32), T = Date.UTC(2027, 0, 5, 12), PASS = 'long board 77';
const memory = (): Store & { saves: number; text: () => string } => {
  let saved: { text: string; tag: string } | null = null, n = 0;
  return {
    saves: 0, text: () => saved?.text ?? '',
    async read() { const s = saved; await new Promise((r) => setTimeout(r, 2)); return s; },
    async write(text, tag) { if ((saved?.tag ?? null) !== tag) return false; saved = { text, tag: String(++n) }; this.saves++; return true; },
  };
};
function place(more: Partial<Service> = {}) {
  const beach = memory(), door = memory(), s: Service = { beach, door, botKey: BOT, ownerKey: OWNER, now: () => T, ...more };
  const call = async (path: string, body?: unknown, h: Record<string, string> = {}) => {
    const r = await serve(new Request(`https://x.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), s);
    return { status: r.status, json: await r.json(), cookie: r.headers.get('set-cookie') ?? '' };
  };
  return { s, beach, door, call };
}
const key = (k: string) => ({ Authorization: `Bearer ${k}` });
const bot = key(BOT), owner = key(OWNER), jar = (c: string) => ({ Cookie: c.split(';')[0] });
const HOOK = { do: 'connect', id: 'a', url: 'https://api2.cursor.sh/automations/webhook/123', key: 'secret-hook-key-1' };

describe('check-ins', () => {
  it('follows a job from hello to finished, with a question and a plan', () => {
    const b: Beach = new Map();
    const say = (m: object, s: number) => expect(checkIn(b, { bot: 'Beach Test', ...m }, T + s * 1000)).toEqual({ ok: true });
    say({ status: 'hello', role: 'Test bot' }, 0);
    say({ status: 'started', job: 'Fact' }, 1);
    say({ status: 'needs_you', job: 'Which ocean?' }, 2);
    expect(b.get('beach-test')).toMatchObject({ status: 'needs', task: 'Which ocean?', role: 'Test bot' });
    say({ status: 'started', job: 'Fact' }, 3);
    say({ status: 'finished', job: 'Fact', next: 'Fact', next_at: '2027-01-05T13:00:00Z' }, 4);
    expect(b.get('beach-test')).toMatchObject({ status: 'free', next: { title: 'Fact', at: T + 3600_000 }, done: [{ title: 'Fact' }] });
    expect(unpack(pack(b))).toEqual(b);
  });
  it('gives a surfer to a bot that forgot hello, and one surfer per name', () => {
    const b: Beach = new Map();
    checkIn(b, { bot: 'Kai', status: 'started', job: 'x' }, T);
    checkIn(b, { bot: ' kai ', status: 'finished', job: 'x' }, T + 1);
    expect(b.size).toBe(1);
    expect(b.get('kai')).toMatchObject({ name: 'Kai', status: 'free' });
  });
  it('refuses bad messages, keeps nothing extra, and trims long text', () => {
    const b: Beach = new Map();
    for (const bad of [null, [], 'hi', {}, { bot: 'A' }, { bot: 'A', status: 'dance', job: 'x' }, { bot: 'A', status: 'started' }, { bot: '!!', status: 'hello' }, { bot: 'A', status: 'finished', job: 'x', next: 'y' }, { bot: 'A', status: 'finished', job: 'x', next: 'y', next_at: '2020-01-01T00:00:00Z' }])
      expect(checkIn(b, bad, T).ok).toBe(false);
    expect(b.size).toBe(0);
    checkIn(b, { bot: 'A', status: 'started', job: 'z'.repeat(999), secret: 'nope' }, T);
    expect(b.get('a')!.task).toHaveLength(120);
    expect(pack(b)).not.toContain('nope');
  });
});

describe('keys', () => {
  it('each key only opens its own door', async () => {
    const { call } = place(), hello = { bot: 'A', status: 'hello' };
    expect((await call('/api/checkin', hello, owner)).status).toBe(401);
    for (const p of ['/api/beach', '/api/beach?setup']) { expect((await call(p, undefined, bot)).status).toBe(401); expect((await call(p)).status).toBe(401); }
    expect((await call('/api/send', { id: 'a', msg: '12345678', text: 'x' }, bot)).status).toBe(401);
    expect((await call('/api/beach', HOOK, bot)).status).toBe(401);
    expect((await call('/api/door', { do: 'choose', password: PASS }, bot)).status).toBe(401);
    expect((await call('/api/checkin', hello, bot)).status).toBe(200);
    expect((await call('/api/beach', undefined, owner)).json).toMatchObject({ bots: [{ name: 'A', reachable: false }] });
  });
  it('stays locked when keys were never set up', async () => {
    for (const k of [{ botKey: undefined, ownerKey: undefined }, { botKey: '', ownerKey: '' }, { botKey: 'undefined', ownerKey: 'undefined' }]) {
      const { call } = place(k), h = key('undefined');
      expect((await call('/api/beach', undefined, h)).status).toBe(401);
      expect((await call('/api/door', { do: 'choose', password: PASS }, h)).status).toBe(401);
      expect((await call('/api/checkin', { bot: 'A', status: 'hello' }, h)).status).toBe(401);
    }
  });
  it('answers broken or huge messages politely', async () => {
    const { call } = place();
    expect((await call('/api/checkin', '{oops', bot)).status).toBe(400);
    expect((await call('/api/checkin', '[]', bot)).status).toBe(400);
    expect((await call('/api/checkin', 'x'.repeat(41_000), bot)).status).toBe(413);
    expect((await call('/api/nope')).status).toBe(404);
  });
});

it('keeps every check-in when several bots talk at once', async () => {
  const { call } = place();
  const got = await Promise.all(['A', 'B', 'C', 'D'].map((b) => call('/api/checkin', { bot: b, status: 'started', job: 'x' }, bot)));
  expect(got.map((r) => r.status)).toEqual([200, 200, 200, 200]);
  expect((await call('/api/beach', undefined, owner)).json.bots).toHaveLength(4);
});

describe('looks', () => {
  it('only the owner can change a look, and check-ins never undo it', async () => {
    const { call } = place(), black = { id: 'boss', shape: 'round', color: '#000000' };
    await call('/api/checkin', { bot: 'Boss', status: 'started', job: 'x' }, bot);
    expect((await call('/api/beach', black, bot)).status).toBe(401);
    expect((await call('/api/beach', black, owner)).status).toBe(200);
    await call('/api/checkin', { bot: 'Boss', status: 'hello', role: 'Planner' }, bot);
    expect((await call('/api/beach', undefined, owner)).json.bots[0]).toMatchObject({ color: '#000000', shape: 'round', status: 'working', role: 'Planner' });
  });
  it('refuses unknown bots, shapes and colors', () => {
    const b: Beach = new Map();
    checkIn(b, { bot: 'A', status: 'hello' }, T);
    for (const bad of [null, {}, { id: 'zz', shape: 'round', color: '#000000' }, { id: 'a', shape: 'blob', color: '#000000' }, { id: 'a', shape: 'round', color: 'url(x)' }]) expect(setLook(b, bad).ok).toBe(false);
  });
});

describe('sign-in', () => {
  it('lets the owner choose a password, sign in, and sign out', async () => {
    const { call, door } = place();
    expect((await call('/api/door')).json).toEqual({ set: false, in: false });
    expect((await call('/api/door', { do: 'enter', password: '' })).status).toBe(401);
    expect((await call('/api/door', { do: 'choose', password: PASS })).status).toBe(401);
    expect((await call('/api/door', { do: 'choose', password: 'short' }, owner)).status).toBe(400);
    const first = await call('/api/door', { do: 'choose', password: PASS }, owner);
    expect(first.cookie).toMatch(/^__Host-beach=.+; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Strict$/);
    expect(door.text()).not.toContain(PASS);
    expect((await call('/api/door', { do: 'enter', password: 'long board 78' })).status).toBe(401);
    const r = await call('/api/door', { do: 'enter', password: PASS });
    expect(r.status).toBe(200);
    expect((await call('/api/beach', undefined, jar(r.cookie))).status).toBe(200);
    expect((await call('/api/door', undefined, jar(r.cookie))).json).toEqual({ set: true, in: true });
    expect((await call('/api/door', { do: 'leave' }, jar(r.cookie))).cookie).toContain('Max-Age=0');
  });
  it('refuses tampered and expired sign-ins, and a new password signs everyone out', async () => {
    let now = T;
    const { call } = place({ now: () => now });
    const { cookie } = await call('/api/door', { do: 'choose', password: PASS }, owner), good = cookie.split(';')[0];
    const [until, epoch, sig] = good.slice(good.indexOf('=') + 1).split('.');
    for (const bad of [`${Number(until) + 1}.${epoch}.${sig}`, `${until}.${epoch}x.${sig}`, `${until}.${epoch}.`, `${until}.${epoch}.${sig}.x`, '', '..', `${until}.${epoch}`])
      expect((await call('/api/beach', undefined, { Cookie: `__Host-beach=${bad}` })).status).toBe(401);
    expect((await call('/api/beach', undefined, { Cookie: good })).status).toBe(200);
    now = T + 31 * 86_400_000;
    expect((await call('/api/beach', undefined, { Cookie: good })).status).toBe(401);
    now = T;
    await call('/api/door', { do: 'choose', password: 'another one 99' }, owner);
    expect((await call('/api/beach', undefined, { Cookie: good })).status).toBe(401);
    expect((await call('/api/door', { do: 'enter', password: PASS })).status).toBe(401);
  });
  it('stops guessing, even many at once, without locking out anyone else', async () => {
    let now = T;
    const { call, door } = place({ now: () => now }), from = (ip: string) => ({ 'x-vercel-forwarded-for': ip });
    await call('/api/door', { do: 'choose', password: PASS }, owner);
    const got = (await Promise.all(Array.from({ length: 16 }, () => call('/api/door', { do: 'enter', password: 'wrong guess' }, from('1'))))).map((r) => r.status);
    expect(got.filter((s) => s === 401).length).toBeLessThanOrEqual(8);
    for (let i = 0; i < 8; i++) await call('/api/door', { do: 'enter', password: 'wrong guess' }, from('1'));
    const saves = door.saves;
    expect((await call('/api/door', { do: 'enter', password: PASS }, from('1'))).status).toBe(429);
    expect(door.saves).toBe(saves);
    expect((await call('/api/door', { do: 'enter', password: PASS }, from('2'))).status).toBe(200);
    expect((await call('/api/door', { do: 'choose', password: PASS }, { ...owner, ...from('1') })).status).toBe(200);
    now += 16 * 60_000;
    expect((await call('/api/door', { do: 'enter', password: PASS }, from('1'))).status).toBe(200);
  });
  it('has a limit for everyone together', () => {
    const d = newDoor();
    let ok = 0;
    for (let i = 0; i < 400; i++) if (countGuess(d, `ip${i}`, T)) ok++;
    expect(ok).toBe(150);
  });
  it('refuses buttons pressed by other websites', async () => {
    const { call } = place();
    for (const Origin of ['https://evil.test', 'null']) for (const p of ['/api/door', '/api/beach', '/api/send']) expect((await call(p, {}, { ...owner, Origin })).status).toBe(403);
    expect((await call('/api/door', { do: 'choose', password: PASS }, { ...owner, Origin: 'https://x.test' })).status).toBe(200);
  });
});

describe('messages', () => {
  const ready = async (send: typeof fetch) => {
    const p = place({ send });
    await p.call('/api/checkin', { bot: 'A', status: 'hello' }, bot);
    expect((await p.call('/api/beach', HOOK, owner)).status).toBe(200);
    return p;
  };
  const chat = async (p: ReturnType<typeof place>) => (await p.call('/api/beach', undefined, owner)).json.bots[0].chat;
  it('sends once, and files the answer under the question', async () => {
    const send = vi.fn(async (_u: unknown, _i?: RequestInit) => new Response('{}')), p = await ready(send as typeof fetch), m = { id: 'a', msg: 'abcdef123456', text: ' Hi\nthere ' };
    await Promise.all([p.call('/api/send', m, owner), p.call('/api/send', m, owner)]);
    await p.call('/api/send', m, owner);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(HOOK.url);
    expect(init).toMatchObject({ redirect: 'manual', headers: { Authorization: 'Bearer secret-hook-key-1' } });
    expect(JSON.parse(init!.body as string)).toMatchObject({ message: 'Hi\nthere', message_id: m.msg });
    expect(await chat(p)).toMatchObject([{ from: 'me', state: 'sent' }]);
    const answer = { bot: 'A', status: 'reply', reply_to: m.msg, text: 'Hello <b>you</b>' };
    await p.call('/api/checkin', answer, bot);
    await p.call('/api/checkin', answer, bot);
    expect(await chat(p)).toMatchObject([{ state: 'answered' }, { from: 'bot', text: 'Hello <b>you</b>' }]);
    await p.call('/api/checkin', { bot: 'A', status: 'hello' }, bot);
    expect(await chat(p)).toHaveLength(2);
  });
  it('says honestly when a message failed or may not have arrived', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const [send, state] of [[async () => new Response('', { status: 401 }), 'badkey'], [async () => new Response('', { status: 400 }), 'failed'], [async () => new Response(null, { status: 302 }), 'failed'], [async () => { throw new Error('slow'); }, 'unsure']] as const) {
      const p = await ready(send as typeof fetch);
      expect((await p.call('/api/send', { id: 'a', msg: 'abcdef123456', text: 'x' }, owner)).json.state).toBe(state);
      // Older open pages don't know "badkey", so they are told "failed" plus the reason.
      expect((await chat(p))[0]).toMatchObject(state === 'badkey' ? { state: 'failed', why: 'key' } : { state });
      expect(stateLine((await chat(p))[0], 'A', 0)).not.toMatch(/^Delivered/);
    }
    quiet.mockRestore();
  });
  it('never shows or stores a messaging key in the open', async () => {
    const p = await ready(fetch);
    expect(p.door.text()).not.toContain('secret-hook-key-1');
    expect(p.door.text()).not.toContain('cursor.sh');
    expect(JSON.stringify((await p.call('/api/beach', undefined, owner)).json)).not.toMatch(/secret-hook|cursor\.sh/);
    const h = { url: 'u', key: 'k' }, box = hide(h, 'a', OWNER);
    expect(reveal(box, 'a', OWNER)).toEqual(h);
    expect(() => reveal(box, 'b', OWNER)).toThrow();
    expect(() => reveal(box, 'a', BOT)).toThrow();
  });
  it('catches a web address pasted into the key box, and lets it be fixed', async () => {
    const p = await ready(fetch), r = await p.call('/api/beach', { ...HOOK, key: HOOK.url }, owner);
    expect(r.status).toBe(400);
    expect(r.json.error).toContain('Key box');
    expect((await p.call('/api/beach', { ...HOOK, key: `Authorization: Bearer ${HOOK.key}` }, owner)).status).toBe(200);
  });
  it('needs a known bot, turned-on messages and some words', async () => {
    const send = vi.fn(), p = await ready(send as unknown as typeof fetch), msg = 'abcdef123456';
    for (const m of [{ id: 'zz', msg, text: 'x' }, { id: '__proto__', msg, text: 'x' }, { id: 'a', msg, text: '  ' }, { id: 'a', msg: 'x', text: 'x' }]) expect((await p.call('/api/send', m, owner)).status).toBe(400);
    expect((await p.call('/api/beach', { ...HOOK, id: 'zz' }, owner)).status).toBe(400);
    await p.call('/api/beach', { do: 'disconnect', id: 'a' }, owner);
    expect((await p.call('/api/send', { id: 'a', msg, text: 'x' }, owner)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it("only sends to Grokbot's own addresses", () => {
    expect(hookAllowed(HOOK.url)).toBe(true);
    for (const u of ['http://api2.cursor.sh/x', 'https://cursor.sh.evil.test/x', 'https://evilcursor.sh/x', 'https://a@cursor.sh/x', 'https://cursor.sh:8080/x', 'http://localhost/x', 'https://169.254.169.254/', 'x', '']) expect(hookAllowed(u)).toBe(false);
  });
  it('refuses answers from strangers and empty answers', () => {
    const b: Beach = new Map();
    expect(checkIn(b, { bot: 'A', status: 'reply', text: 'x' }, T).ok).toBe(false);
    checkIn(b, { bot: 'A', status: 'hello' }, T);
    expect(checkIn(b, { bot: 'A', status: 'reply', text: ' ' }, T).ok).toBe(false);
    for (let i = 0; i < 60; i++) checkIn(b, { bot: 'A', status: 'reply', text: `n${i}` }, T + i);
    expect(b.get('a')!.chat).toHaveLength(40);
    expect(b.get('a')!.status).toBe('free');
  });
});

it('only says Delivered when Grokbot accepted the message', () => {
  const line = (state?: string) => stateLine({ id: 'm', from: 'me', text: 'x', at: 0, state } as Message, 'A', 1000);
  expect(line('sent')).toBe('Delivered. A can take a few minutes to answer.');
  for (const x of ['failed', 'badkey', 'unsure', 'sending', 'something-new', undefined]) expect(line(x)).not.toMatch(/^Delivered/);
});

it('keeps a short, clean list of skills, and only from a hello', () => {
  const b: Beach = new Map();
  checkIn(b, { bot: 'A', status: 'hello', skills: ['Research', ' Research ', 7, '', 'x'.repeat(99), ...Array(20).fill(0).map((_, i) => `s${i}`)] }, 1);
  expect(b.get('a')!.skills).toHaveLength(8);
  expect(b.get('a')!.skills!.slice(0, 2)).toEqual(['Research', 'x'.repeat(32)]);
  for (const m of [{ status: 'hello' }, { status: 'hello', skills: 'nope' }, { status: 'finished', job: 'j', skills: ['Other'] }]) checkIn(b, { bot: 'A', ...m }, 2);
  expect(b.get('a')!.skills).toHaveLength(8);
});

describe('huddles', () => {
  const Q = 'abcdef123456';
  const table = async (send: typeof fetch, names = ['A', 'B', 'C']) => {
    const p = place({ send });
    for (const n of names) {
      await p.call('/api/checkin', { bot: n, status: 'hello' }, bot);
      await p.call('/api/beach', { ...HOOK, id: n.toLowerCase(), url: `${HOOK.url}${n}` }, owner);
    }
    const see = async () => rounds(new Map((await p.call('/api/beach', undefined, owner)).json.bots.map((b: { id: string }) => [b.id, b])));
    return { ...p, see };
  };
  it('asks each picked bot once, nobody else, and files every answer under the question', async () => {
    const send = vi.fn(async (_u: unknown, _i?: RequestInit) => new Response('{}')), p = await table(send as typeof fetch), m = { ids: ['a', 'b', 'a'], msg: Q, text: 'Best idea?' };
    const [first] = await Promise.all([p.call('/api/send', m, owner), p.call('/api/send', m, owner)]);
    expect(first.status).toBe(200);
    expect(send.mock.calls.map((c) => c[0]).sort()).toEqual([`${HOOK.url}A`, `${HOOK.url}B`]);
    for (const [, i] of send.mock.calls) expect(JSON.parse(i!.body as string)).toEqual({ source: 'my private beach page', message_id: Q, message: 'Best idea?' });
    await p.call('/api/checkin', { bot: 'B', status: 'reply', reply_to: Q, text: 'Mine' }, bot);
    const [r, ...rest] = await p.see();
    expect(rest).toEqual([]);
    expect(r.asks.map((a) => [a.bot.id, a.asked.state, a.answers.map((x) => x.text)])).toEqual([['a', 'sent', []], ['b', 'answered', ['Mine']]]);
  });
  it('keeps a refused bot from spoiling it for the others', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = await table((async (u: unknown) => new Response('', { status: String(u).endsWith('A') ? 401 : 200 })) as typeof fetch);
    expect((await p.call('/api/send', { ids: ['a', 'b'], msg: Q, text: 'x' }, owner)).json.states).toEqual({ a: 'badkey', b: 'sent' });
    quiet.mockRestore();
  });
  it('messages nobody when the table is wrong or the visitor is not the owner', async () => {
    const send = vi.fn(async () => new Response('{}')), p = await table(send as unknown as typeof fetch), m = { msg: Q, text: 'x' };
    for (const ids of [[], ['a'], ['a', 'a'], ['a', 'zz'], ['a', '__proto__'], ['a', 'b', 'c', 'd', 'e', 'f', 'g']]) expect((await p.call('/api/send', { ...m, ids }, owner)).status).toBe(400);
    expect((await p.call('/api/send', { ...m, ids: ['a', 'b'] }, bot)).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
    expect(await p.see()).toEqual([]);
  });
  it('counts the same words as an answer to each question, and places an answer that lost its number', async () => {
    const p = await table((async () => new Response('{}')) as typeof fetch), ids = ['a', 'b'];
    await p.call('/api/send', { ids, msg: Q, text: 'One?' }, owner);
    await p.call('/api/checkin', { bot: 'A', status: 'reply', reply_to: Q, text: 'Yes' }, bot);
    await p.call('/api/checkin', { bot: 'B', status: 'reply', text: 'No number' }, bot);
    await p.call('/api/send', { ids, msg: `${Q}2`, text: 'Two?' }, owner);
    await p.call('/api/checkin', { bot: 'A', status: 'reply', reply_to: `${Q}2`, text: 'Yes' }, bot);
    expect((await p.see()).map((r) => r.asks.map((a) => a.answers.map((x) => x.text)))).toEqual([[['Yes'], ['No number']], [['Yes'], []]]);
  });
});

describe('the 90/10', () => {
  const lists = { do: 'plan', ninety: [{ text: 'Editing  videos' }, { text: 'Bookkeeping' }, { text: '' }, { text: 'bookkeeping!' }], ten: ['Teaching', ' '] };
  const setup = async (now = () => T) => {
    const p = place({ now });
    const see = async () => { const d = (await p.call('/api/beach', undefined, owner)).json, b: Beach = new Map(d.bots.map((x: { id: string }) => [x.id, x])); b.plan = d.plan; return b; };
    const did = (job: string, extra: object = {}, who = 'Kai') => p.call('/api/checkin', { bot: who, status: 'finished', job, ...extra }, bot);
    expect((await p.call('/api/beach', lists, owner)).status).toBe(200);
    return { ...p, see, did };
  };
  const tally = (b: Beach, now = T) => { const w = week(b, now)!; return { helped: w.helped, items: w.items.map((x) => [x.text, x.times]), other: w.other.map((j) => j.title).sort(), unsorted: w.unsorted.map((j) => j.title).sort() }; };

  it('counts only jobs a bot named word for word, and leaves the rest to the owner', async () => {
    const p = await setup();
    await p.did('Cut the intro', { for: 'editing videos' });
    await p.did('Read about video editing');
    await p.did('Tidy up', { for: 'Something I made up' });
    expect(tally(await p.see())).toEqual({ helped: 1, items: [['Editing videos', 1], ['Bookkeeping', 0]], other: [], unsorted: ['Read about video editing', 'Tidy up'] });
  });
  it("puts same-named jobs where the owner said, past and future, over the bot's word", async () => {
    const p = await setup(), books = (await p.see()).plan!.ninety[1].id;
    await p.did('Match receipts', { for: 'Editing videos' });
    await p.call('/api/beach', { do: 'sort', job: 'Match receipts', to: books }, owner);
    await p.did('match receipts.', {}, 'Lani');
    expect(tally(await p.see()).items).toEqual([['Editing videos', 0], ['Bookkeeping', 2]]);
    await p.call('/api/beach', { do: 'sort', job: 'Match receipts', to: 'none' }, owner);
    expect(tally(await p.see())).toMatchObject({ helped: 0, other: [expect.stringMatching(/^match receipts/i)], unsorted: [] });
  });
  it('keeps jobs through a reword, and lets go of them when a line is removed', async () => {
    const p = await setup(), [video, books] = (await p.see()).plan!.ninety;
    await p.did('Cut', { for: 'Editing videos' });
    await p.did('Receipts');
    await p.call('/api/beach', { do: 'sort', job: 'Receipts', to: books.id }, owner);
    await p.call('/api/beach', { do: 'plan', ninety: [{ id: video.id, text: 'Video work' }, { id: 'made-up', text: 'New' }], ten: [] }, owner);
    const b = await p.see();
    expect(tally(b)).toEqual({ helped: 1, items: [['Video work', 1], ['New', 0]], other: [], unsorted: ['Receipts'] });
    expect(b.plan!.ninety[1].id).not.toBe('made-up');
  });
  it('keeps the why, and an older page saving its lists never wipes it or the North Star', async () => {
    const p = await setup();
    await p.call('/api/beach', { ...lists, why: ' Shop  owners.\nI grew up in one. ' }, owner);
    await p.call('/api/beach', { do: 'star', text: 'I help shops.' }, owner);
    await p.call('/api/beach', lists, owner);
    expect((await p.see()).plan).toMatchObject({ why: 'Shop owners. I grew up in one.', star: 'I help shops.' });
    await p.call('/api/beach', { ...lists, why: '' }, owner);
    expect((await p.see()).plan).not.toHaveProperty('why');
    expect((await p.see()).plan!.star).toBe('I help shops.');
  });
  it('lets a bot suggest a North Star, but only the owner can make it real', async () => {
    const p = await setup(), say = (text?: string, who = 'Kai') => p.call('/api/checkin', { bot: who, status: 'north_star', text }, bot);
    expect((await say('I help.')).status).toBe(400);
    await p.did('Hi');
    expect((await say('')).status).toBe(400);
    expect((await say('I help people. '.repeat(60))).status).toBe(200);
    let plan = (await p.see()).plan!;
    expect(plan).not.toHaveProperty('star');
    expect(plan.idea).toMatchObject({ bot: 'Kai' });
    expect(plan.idea!.text.length).toBeLessThanOrEqual(300);
    // A bot's key can't approve it.
    expect((await p.call('/api/beach', { do: 'star', text: 'x' }, bot)).status).toBe(401);
    await p.call('/api/beach', { do: 'star', text: 'Mine.' }, owner);
    plan = (await p.see()).plan!;
    expect(plan.star).toBe('Mine.');
    expect(plan).not.toHaveProperty('idea');
    await say('Theirs.');
    expect((await p.see()).plan).toMatchObject({ star: 'Mine.', idea: { text: 'Theirs.' } });
    await p.call('/api/beach', { do: 'star' }, owner);
    plan = (await p.see()).plan!;
    expect(plan.star).toBe('Mine.');
    expect(plan).not.toHaveProperty('idea');
    await p.call('/api/beach', { do: 'star', text: ' ' }, owner);
    expect((await p.see()).plan).not.toHaveProperty('star');
  });
  it('needs a 90/10 before a North Star', async () => {
    const p = place();
    expect((await p.call('/api/beach', { do: 'star', text: 'x' }, owner)).status).toBe(400);
    await p.call('/api/checkin', { bot: 'Kai', status: 'hello' }, bot);
    expect((await p.call('/api/checkin', { bot: 'Kai', status: 'north_star', text: 'x' }, bot)).status).toBe(400);
    expect((await p.call('/api/beach?setup', undefined, owner)).json.star).toBe('');
  });
  it("asks a bot with the owner's own answers, holds no key, and fits in the Grok Bot app", async () => {
    const p = await setup(), long = (c: string, n: number) => Array.from({ length: 8 }, (_, i) => `${c}${i} `.padEnd(n, c));
    await p.call('/api/beach', { ...lists, why: 'Shop owners' }, owner);
    const { star } = (await p.call('/api/beach?setup=star', undefined, owner)).json;
    for (const w of ['Shop owners', 'Teaching', 'Editing videos', '"status":"north_star"']) expect(star).toContain(w);
    expect(star).not.toContain(BOT);
    expect(botLink(star)).toMatch(/^grokbot:\/\/app\/v1\/prompt\?text=/);
    // Very long answers don't fit. Then there is only the copy button, never a cut-off message.
    await p.call('/api/beach', { do: 'plan', ninety: long('a', 80).map((text) => ({ text })), ten: long('b', 80), why: 'w'.repeat(300) }, owner);
    expect(botLink((await p.call('/api/beach?setup=star', undefined, owner)).json.star)).toBe('');
  });
  it('forgets a job after 7 days, but a busy routine never pushes out a rare one', async () => {
    const p = await setup();
    await p.did('Rare', { for: 'Bookkeeping' });
    const b = await p.see();
    for (let i = 0; i < 700; i++) checkIn(b, { bot: 'Kai', status: 'finished', job: 'Ping' }, T + i * 1000);
    expect(b.get('kai')!.done).toHaveLength(300);
    expect(tally(b).helped).toBe(1);
    expect(tally(b, T + WEEK).helped).toBe(0);
  });
  it('is only for the owner, and refuses nonsense without losing what is there', async () => {
    const p = await setup(), before = p.beach.text();
    for (const m of [lists, { do: 'sort', job: 'x', to: 'none' }, { do: 'felt', more: 'yes' }]) {
      expect((await p.call('/api/beach', m, bot)).status).toBe(401);
      expect((await p.call('/api/beach', m)).status).toBe(401);
      expect((await p.call('/api/beach', m, { ...owner, Origin: 'https://evil.test' })).status).toBe(403);
    }
    for (const m of [{ do: 'plan' }, { do: 'plan', ninety: [null, 4, {}], ten: 'x' }, { do: 'plan', ninety: Array.from({ length: 9 }, (_, i) => ({ text: `t${i}` })) }, { do: 'sort', job: 'x', to: 'zz' }, { do: 'sort', to: 'none' }, { do: 'felt', more: 'maybe' }])
      expect((await p.call('/api/beach', m, owner)).status).toBe(400);
    expect(p.beach.text()).toBe(before);
    expect((await p.call('/api/beach', { do: 'felt', more: 'yes' }, owner)).status).toBe(200);
  });
  it('keeps one answer a week', async () => {
    let now = T;
    const p = await setup(() => now), say = (more: string) => p.call('/api/beach', { do: 'felt', more }, owner);
    await say('no'); now += 3600_000; await say('yes'); now += WEEK; await say('same');
    expect((await p.see()).plan!.felt.map((f) => f.more)).toEqual(['yes', 'same']);
  });
  it('tells bots the list only once there is one, and never leaks a key into that message', async () => {
    const p = place(), get = async () => (await p.call('/api/beach?setup', undefined, owner)).json;
    expect((await get()).sorting).toBe('');
    expect((await get()).message).not.toContain('off my plate');
    await p.call('/api/beach', lists, owner);
    const m = await get();
    expect(m.sorting).toContain('- Editing videos\n- Bookkeeping');
    expect(m.sorting).not.toContain(BOT);
    expect(m.message).toContain('- Bookkeeping');
  });
});

it('takes a key that was pasted by hand a little messily, but never a wrong one', async () => {
  const p = place(), hi = { bot: 'Tilly', status: 'hello' };
  for (const k of [`Bearer ${BOT}`, `"${BOT}"`, `Bearer "${BOT}"`, `Authorization: Bearer ${BOT}`, `'${BOT}' `]) expect((await p.call('/api/checkin', hi, key(k))).status).toBe(200);
  for (const k of [OWNER, BOT.slice(1), `${BOT}b`, 'Bearer', '""', `x ${BOT}`]) expect((await p.call('/api/checkin', hi, key(k))).status).toBe(401);
  expect((await p.call('/api/checkin', hi)).status).toBe(401);
});

describe('skills with a story', () => {
  const story = { name: 'Research', does: 'Digs in.', how: ['Looks', 7, 'Checks'], ask: 'Research desks', extra: 'no' };
  it('keeps only the known parts, cut to size, next to the plain names', () => {
    const b: Beach = new Map();
    checkIn(b, { bot: 'A', status: 'hello', skills: [story, 'Captions', { name: 'Long', does: 'd'.repeat(999), how: 'h'.repeat(999), ask: 'a'.repeat(999) }, { does: 'nameless' }, { name: 'Bare' }, null, ['x']] }, 1);
    const a = b.get('a')!;
    expect(a.skills).toEqual(['Research', 'Captions', 'Long', 'Bare']);
    expect(a.skillInfo![0]).toEqual({ name: 'Research', does: 'Digs in.', how: 'Looks\nChecks', ask: 'Research desks' });
    expect(a.skillInfo).toHaveLength(2);
    expect([a.skillInfo![1].does.length, a.skillInfo![1].how!.length, a.skillInfo![1].ask!.length]).toEqual([240, 500, 160]);
  });
  it('keeps a story when the bot later sends only names, and drops it with the skill', () => {
    const b: Beach = new Map(), hi = (skills?: unknown) => checkIn(b, { bot: 'A', status: 'hello', skills }, 1);
    hi([story, 'Captions']);
    hi(['Research']);
    expect(b.get('a')!.skillInfo).toHaveLength(1);
    hi();
    expect(b.get('a')!.skillInfo).toHaveLength(1);
    hi(['Captions']);
    expect(b.get('a')!.skillInfo).toBeUndefined();
    expect(unpack(pack(b)).get('a')!.skills).toEqual(['Captions']);
  });
  it('stays at eight skills however they are sent', () => {
    const b: Beach = new Map();
    checkIn(b, { bot: 'A', status: 'hello', skills: Array(30).fill(0).map((_, i) => ({ name: `s${i}`, does: 'x' })) }, 1);
    expect([b.get('a')!.skills!.length, b.get('a')!.skillInfo!.length]).toEqual([8, 8]);
  });
  it('shows bots an example that is valid and really works, with nothing that breaks the command', () => {
    for (const msg of [skillsMessage(), setupMessage('https://x.test', 'k'.repeat(30)), everyoneMessage('https://x.test')]) {
      const example = /looks like (\{.*?\}): "name"/.exec(msg)![1], b: Beach = new Map();
      expect(example).not.toContain("'");
      checkIn(b, { bot: 'A', status: 'hello', skills: [JSON.parse(example)] }, 1);
      expect(b.get('a')!.skillInfo![0].how!.split('\n')).toHaveLength(3);
    }
    expect(skillsMessage()).not.toContain('Bearer');
  });
});

describe('bringing in every bot at once', () => {
  it('adds the whole crew in one save, and names the ones it could not', async () => {
    const beach = memory(), s: Service = { beach, door: memory(), botKey: BOT, ownerKey: OWNER, now: () => T };
    const hi = (bots: unknown, key = BOT) => serve(new Request('https://x.test/api/checkin', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ status: 'hello', bots }) }), s);
    expect((await hi([{ bot: 'Ada' }], 'w'.repeat(32))).status).toBe(401);
    expect(beach.saves).toBe(0);
    const r = await hi([{ bot: 'Ada', role: 'Planner' }, { bot: 'Bo' }, { role: 'nameless' }, null, { bot: 'Ada' }]);
    expect(await r.json()).toEqual({ ok: true, added: ['Ada', 'Bo'], skipped: ['no name', 'no name'] });
    expect(beach.saves).toBe(1);
    expect(unpack(beach.text()).get('ada')).toMatchObject({ name: 'Ada', role: 'Planner', status: 'free', brought: true });
  });
  it('says who has not checked in by itself, until it does, and never touches one that has', () => {
    const b: Beach = new Map();
    checkInAll(b, [{ bot: 'Ada', role: 'Planner' }, { bot: 'Bo' }], T);
    checkIn(b, { bot: 'Ada', status: 'started', job: 'Plan' }, T + 1);
    expect([b.get('ada')!.brought, b.get('bo')!.brought]).toEqual([undefined, true]);
    const before = JSON.stringify(b.get('ada'));
    expect(checkInAll(b, [{ bot: 'Ada', role: 'Someone else', skills: ['x'] }], T + 2).added).toEqual(['Ada']);
    expect(JSON.stringify(b.get('ada'))).toBe(before);
  });
  it('stops at a full beach and still refuses a single check-in that is too long', async () => {
    const b: Beach = new Map();
    checkIn(b, { bot: 'First', status: 'hello' }, T);
    const r = checkInAll(b, Array(90).fill(0).map((_, i) => ({ bot: `n${i}` })), T);
    expect([b.size, r.added.length, r.skipped.length]).toEqual([60, 59, 1]);
    const s: Service = { beach: memory(), door: memory(), botKey: BOT, ownerKey: OWNER, now: () => T };
    const long = await serve(new Request('https://x.test/api/checkin', { method: 'POST', headers: { Authorization: `Bearer ${BOT}` }, body: JSON.stringify({ bot: 'A', status: 'hello', role: 'r'.repeat(12_000) }) }), s);
    expect(long.status).toBe(413);
  });
  it('gives a message with no key in it, and a command that works as written', () => {
    const msg = everyoneMessage('https://x.test', ['Sorting email']), b: Beach = new Map();
    expect(msg).toContain('- Sorting email');
    const crew = JSON.parse(/-d '(\{"status":"hello","bots".*?\})'/.exec(msg)![1]) as { bots: unknown[] };
    expect(checkInAll(b, crew.bots, T).added).toEqual(['FIRST BOT', 'SECOND BOT']);
  });
});
