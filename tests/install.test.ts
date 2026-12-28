// A brand new copy, the way someone installs it: free storage added, no keys typed in.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moving, setUp } from '../server/blob-store';
import { serve, type Service } from '../server/handler';
import { bringMessage, starMessage } from '../server/setup-message';
import { botLink, HELPERS, helperWords, type Helper } from '../src/helpers';
import { findRedis, redisStores } from '../server/redis-store';

const PASS = 'long board 77', T = Date.UTC(2027, 0, 5, 12);
/** The online storage, imitated: MGET, and the one save script. Counts what the free plan counts. */
function storage() {
  const data = new Map<string, string>(), sent: string[][] = [];
  const call = (async (_: string, o: { body: string; headers: Record<string, string> }) => {
    await new Promise((r) => setTimeout(r, 1));
    const c = (JSON.parse(o.body) as (string | number)[]).map(String);
    sent.push(c);
    if (o.headers.Authorization !== 'Bearer storage-password') return Response.json({ error: 'WRONGPASS' }, { status: 401 });
    if (c[0] === 'MGET') return Response.json({ result: c.slice(1).map((k) => data.get(k) ?? null) });
    const [k, t, was, text, now] = c.slice(3);
    if ((data.get(t) ?? '') !== was) return Response.json({ result: 0 });
    data.set(k, text).set(t, now);
    return Response.json({ result: 1 });
  }) as unknown as typeof fetch;
  return { data, sent, call };
}
function fresh() {
  const db = storage(), env = { KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 'storage-password' };
  const s: Service = { ...setUp(env), ...redisStores({ url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN }, db.call), now: () => T };
  const call = async (path: string, body?: unknown, h: Record<string, string> = {}) => {
    const r = await serve(new Request(`https://x.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), s);
    return { status: r.status, json: await r.json(), jar: { Cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] } };
  };
  const open = async () => { const r = await call('/api/door', { do: 'start', password: PASS }); return { me: r.jar, back: r.json.back as string }; };
  const say = (k: string, bot: string, more: object = { status: 'hello' }) => call('/api/checkin', { bot, ...more }, { Authorization: `Bearer ${k}` });
  const names = async (me: Record<string, string>) => (await call('/api/beach', undefined, me)).json.bots.map((b: { name: string }) => b.name);
  const keyFor = async (me: Record<string, string>, kind: string) => (await call(`/api/beach?setup=${kind}`, undefined, me)).json.key as string;
  return { db, s, call, open, say, names, keyFor };
}

describe('first open', () => {
  it('lets the first person choose the password, and nobody after that', async () => {
    const { call, names, db } = fresh();
    expect((await call('/api/door')).json).toEqual({ set: false, in: false, fresh: true });
    expect((await call('/api/beach')).status).toBe(401);
    expect((await call('/api/door', { do: 'start', password: 'short' })).status).toBe(400);
    const all = await Promise.all([1, 2, 3].map(() => call('/api/door', { do: 'start', password: PASS }))), won = all.filter((r) => r.status === 200);
    expect(won).toHaveLength(1);
    expect(all.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await names(won[0].jar)).toEqual([]);
    expect((await call('/api/door')).json).toEqual({ set: true, in: false });
    const kept = [...db.data.values()].join();
    for (const secret of [PASS, won[0].json.back, 'storage-password']) expect(kept).not.toContain(secret);
  });
  it('gets the owner back in with the private link, and only with that', async () => {
    const { call, open } = fresh(), { back, me } = await open(), choose = (k?: string) => call('/api/door', { do: 'choose', password: 'another wave 9' }, k ? { Authorization: `Bearer ${k}` } : {});
    for (const bad of [undefined, 'x'.repeat(32), `${back}x`]) expect((await choose(bad)).status).toBe(401);
    expect((await choose(back)).status).toBe(200);
    // Every browser that was signed in before is out.
    expect((await call('/api/beach', undefined, me)).status).toBe(401);
    expect((await call('/api/door', { do: 'enter', password: 'another wave 9' })).status).toBe(200);
  });
  it('never lets a link reset a beach that has not been opened yet', async () => {
    const { call } = fresh();
    for (const k of ['x'.repeat(32), 'undefined'.repeat(4)]) expect((await call('/api/door', { do: 'choose', password: PASS }, { Authorization: `Bearer ${k}` })).status).toBe(401);
  });
  it('never offers a first open on a beach that came with its own key', async () => {
    const s: Service = { ...fresh().s, ownerKey: 'o'.repeat(32), selfSetup: undefined };
    const r = await serve(new Request('https://x.test/api/door', { method: 'POST', body: JSON.stringify({ do: 'start', password: PASS }) }), s);
    expect(r.status).toBe(401);
  });
  it('says so when the storage was never added', async () => {
    const s = setUp({});
    expect(await (await serve(new Request('https://x.test/api/door'), s)).json()).toEqual({ set: false, in: false, storage: false });
    expect((await serve(new Request('https://x.test/api/door', { method: 'POST', body: '{"do":"start","password":"long board 77"}' }), s)).status).toBe(503);
  });
});

describe('a key for each bot', () => {
  it('belongs to the first bot that uses it', async () => {
    const { open, say, keyFor, names } = fresh(), { me } = await open(), one = await keyFor(me, 'add');
    expect(await keyFor(me, 'add')).toBe(one);
    // A check-in that doesn't work doesn't use it up.
    expect((await say(one, 'Ada', { status: 'dance' })).status).toBe(400);
    expect((await say(one, 'Ada')).status).toBe(200);
    expect((await say(one, 'Bo')).status).toBe(403);
    expect((await say(one, 'Ada', { status: 'started', job: 'Plan' })).status).toBe(200);
    const two = await keyFor(me, 'add');
    expect(two).not.toBe(one);
    expect((await say(two, 'Bo')).status).toBe(200);
    expect((await say(two, 'Ada', { status: 'finished', job: 'Plan' })).status).toBe(403);
    expect(await names(me)).toEqual(['Ada', 'Bo']);
  });
  it('goes to one bot only when two grab it at the same moment, and made-up ones never work', async () => {
    const { open, say, keyFor, names } = fresh(), { me } = await open(), one = await keyFor(me, 'add');
    expect((await Promise.all([say(one, 'Ada'), say(one, 'Bo')])).map((r) => r.status).sort()).toEqual([200, 403]);
    expect(await names(me)).toHaveLength(1);
    for (const bad of [one.slice(0, -1), `${one.slice(0, 16)}${'A'.repeat(32)}`, 'bb_000000000000_' + 'a'.repeat(32), 'bb___proto____' + 'a'.repeat(32)]) expect((await say(bad, 'Ada')).status).toBe(401);
  });
  it('cannot look, send, or bring others along', async () => {
    const { open, call, keyFor } = fresh(), { me } = await open(), one = { Authorization: `Bearer ${await keyFor(me, 'add')}` };
    expect((await call('/api/beach', undefined, one)).status).toBe(401);
    expect((await call('/api/beach', { do: 'rekey' }, one)).status).toBe(401);
    expect((await call('/api/checkin', { status: 'hello', bots: [{ bot: 'X' }] }, one)).status).toBe(403);
  });
});

describe('changing keys and removing bots', () => {
  it('shuts out the old shared key and lets the new one in', async () => {
    const { open, call, say, keyFor } = fresh(), { me } = await open(), old = await keyFor(me, 'all'), one = await keyFor(me, 'add');
    await say(old, 'Ada'); await say(one, 'Bo');
    expect((await call('/api/beach', { do: 'rekey' }, me)).status).toBe(200);
    expect((await say(old, 'Ada')).status).toBe(401);
    expect((await say(await keyFor(me, 'all'), 'Ada')).status).toBe(200);
    expect((await say(one, 'Bo')).status).toBe(200);
  });
  it('keeps a removed bot off, whichever key it tries, until it gets a new one', async () => {
    const { open, call, say, keyFor, names } = fresh(), { me } = await open(), crew = await keyFor(me, 'all'), one = await keyFor(me, 'add');
    await say(one, 'Ada'); await say(crew, 'Bo');
    expect((await call('/api/beach', { do: 'remove', id: 'ada' }, me)).status).toBe(200);
    expect(await names(me)).toEqual(['Bo']);
    expect((await say(one, 'Ada')).status).toBe(401);
    expect((await say(crew, 'Ada')).status).toBe(403);
    expect((await call('/api/checkin', { status: 'hello', bots: [{ bot: 'Ada' }, { bot: 'Cy' }, null] }, { Authorization: `Bearer ${crew}` })).json).toMatchObject({ added: ['Cy'], skipped: ['no name', expect.stringContaining('Ada')] });
    expect(await names(me)).toEqual(['Bo', 'Cy']);
    expect((await say(await keyFor(me, 'add'), 'Ada')).status).toBe(200);
    expect(await names(me)).toEqual(['Bo', 'Cy', 'Ada']);
    expect((await call('/api/beach', { do: 'remove', id: 'nobody' }, me)).status).toBe(400);
  });
});

describe('the free plan', () => {
  it('uses one small request per look, and sends nothing when nothing changed', async () => {
    const { open, call, say, keyFor, db } = fresh(), { me } = await open(), crew = await keyFor(me, 'all');
    await say(crew, 'Ada');
    const first = await call('/api/beach', undefined, me);
    db.sent.length = 0;
    expect((await call(`/api/beach?have=${first.json.tag}`, undefined, me)).json).toEqual({ now: T, same: true });
    expect(db.sent).toEqual([['MGET', 'door', 'door:tag', 'beach:tag']]);
    db.sent.length = 0;
    await say(crew, 'Ada', { status: 'started', job: 'Plan' });
    expect(db.sent.map((c) => c[0])).toEqual(['MGET', 'MGET', 'EVAL']);
    expect((await call(`/api/beach?have=${first.json.tag}`, undefined, me)).json.bots[0]).toMatchObject({ status: 'working', task: 'Plan' });
  });
  it('loses nothing when bots check in together', async () => {
    const { open, say, keyFor, names } = fresh(), { me } = await open(), crew = await keyFor(me, 'all');
    expect((await Promise.all(['A', 'B', 'C', 'D'].map((n) => say(crew, n)))).map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect((await names(me)).sort()).toEqual(['A', 'B', 'C', 'D']);
  });
  it('finds the storage under a name with a prefix', () => {
    expect(findRedis({ MY_KV_REST_API_URL: 'u', MY_KV_REST_API_TOKEN: 't' })).toEqual({ url: 'u', token: 't' });
    expect(findRedis({ KV_REST_API_URL: 'u', KV_REST_API_READ_ONLY_TOKEN: 'r' })).toBeNull();
  });
});

it('keeps everything when a beach moves to the new storage', async () => {
  let kept = { text: JSON.stringify({ v: 1, bots: [{ id: 'ada', name: 'Ada', role: 'x', status: 'free', done: [], lastSeen: T }] }), tag: '"old"' };
  const old = { read: async () => kept, write: async () => { throw new Error('the old place is only read'); } }, { db, s } = fresh();
  s.beach = moving(old, redisStores({ url: 'https://db.test', token: 'storage-password' }, db.call).beach);
  s.botKey = 'b'.repeat(32);
  const say = (bot: string) => serve(new Request('https://x.test/api/checkin', { method: 'POST', headers: { Authorization: `Bearer ${s.botKey}` }, body: JSON.stringify({ bot, status: 'hello' }) }), s);
  expect((await Promise.all([say('Bo'), say('Cy')])).map((r) => r.status)).toEqual([200, 200]);
  kept = { text: '{"v":1,"bots":[]}', tag: '"later"' };
  const now = JSON.parse((await s.beach.read())!.text) as { bots: { name: string }[] };
  expect(now.bots.map((b) => b.name).sort()).toEqual(['Ada', 'Bo', 'Cy']);
});

it('has a short message for bringing everyone in, with steps anyone may read because nothing private is in them', async () => {
  const { s } = fresh();
  Object.assign(s, { ownerKey: 'o'.repeat(32), site: 'mine.vercel.app' });
  const me = { Authorization: `Bearer ${'o'.repeat(32)}` }, ask = (path: string, init?: RequestInit) => serve(new Request(`https://mine-abc123-team.vercel.app${path}`, init), s);
  await ask('/api/beach', { method: 'POST', headers: { ...me, Origin: 'https://mine-abc123-team.vercel.app' }, body: JSON.stringify({ do: 'plan', ninety: [{ text: 'Chasing invoices' }], ten: ['Teaching'], why: 'Shop owners' }) });
  const { bring, key } = await (await ask('/api/beach?setup=all', { headers: me })).json() as { bring: string; key: string };
  for (const w of ['https://mine.vercel.app/api/checkin', 'secure secret card', 'Chasing invoices']) expect(bring).toContain(w);
  expect(bring).not.toContain(key);
  expect(botLink(bring)).not.toBe('');
  const got = await ask('/api/checkin'), steps = await got.text();
  expect(got.status).toBe(200);
  expect(got.headers.get('content-type')).toContain('text/plain');
  for (const w of ['https://mine.vercel.app/api/checkin', '"status":"hello","bots":[', 'secure secret card']) expect(steps).toContain(w);
  for (const w of [key, 'Chasing', 'Teaching', 'Shop owners', 'abc123']) expect(steps).not.toContain(w);
});

it('gives bots the open address, whichever one the owner used', async () => {
  const { s } = fresh();
  Object.assign(s, { ownerKey: 'o'.repeat(32), site: 'mine.vercel.app' });
  const text = async (host: string) => JSON.stringify(await (await serve(new Request(`https://${host}/api/beach?setup=all`, { headers: { Authorization: `Bearer ${'o'.repeat(32)}` } }), s)).json());
  const long = await text('mine-abc123-team.vercel.app');
  expect(long).toContain('https://mine.vercel.app/api/checkin');
  expect(long).not.toContain('abc123');
  expect(await text('beach.example.com')).toContain('https://beach.example.com/api/checkin');
});
it('only trusts the public address on the live copy', () => {
  const env = { KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 'x'.repeat(40), VERCEL_PROJECT_PRODUCTION_URL: 'mine.vercel.app' };
  expect(setUp({ ...env, VERCEL_ENV: 'production' }).site).toBe('mine.vercel.app');
  expect(setUp({ ...env, VERCEL_ENV: 'preview' }).site).toBeUndefined();
});

describe('the start page', () => {
  const steps = readFileSync('public/helper.txt', 'utf8'), readme = readFileSync('README.md', 'utf8');
  it('gives each helper a message that fits the app and leaves the private parts to the owner', () => {
    for (const who of Object.keys(HELPERS) as Helper[]) {
      const w = helperWords(who, 'https://a-rather-long-beach-address-for-this-test.vercel.app');
      const sent = opened(botLink(w));
      expect(sent.split(/\s+/)).toEqual(w.trim().split(/\s+/));
      for (const x of who === 'guide' ? ['/guide.txt', 'my own browser', 'Never ask me for a password', 'free plans', 'add a card'] : ['/helper.txt', 'sign in', 'accept terms', 'password', 'never add a card']) expect(w).toContain(x);
    }
  });
  it('sends everyone to the same install page', () => {
    const link = /https:\/\/vercel\.com\/new\/clone[^)\s]+/.exec(readme)![0];
    expect(steps).toContain(link);
    expect(readFileSync('src/start.ts', 'utf8')).toContain(link);
  });
  it('has the guide leave the clicking and the private parts to the owner', () => {
    const guide = readFileSync('public/guide.txt', 'utf8');
    expect(guide).toContain(/https:\/\/vercel\.com\/new\/clone[^)\s]+/.exec(readme)![0]);
    for (const x of ["don't open the setup page in your own browser", 'Never ask for a password', 'one step at a time', 'Free plans only', 'non-commercial', 'leave out passwords']) expect(guide.toLowerCase()).toContain(x.toLowerCase());
    expect(readFileSync('start.html', 'utf8')).toContain('2. Open the setup page');
    expect(readme).toContain('/public/guide.txt');
  });
  it('tells helpers to stop for sign-ins, terms and money, and to sign out after', () => {
    for (const x of ['accepting terms', 'Never ask for a password', 'Never add a card', 'non-commercial', 'sign out of Vercel and GitHub']) expect(steps).toContain(x);
  });
});

// Grok Bot 1.13.1 drops the whole message when a link breaks one of these rules, and opens with an empty box.
const opened = (link: string) => {
  expect(link.length).toBeLessThanOrEqual(2048);
  const text = new URL(link).searchParams.get('text')!;
  expect(text.length).toBeLessThanOrEqual(1000);
  expect(text).not.toMatch(/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/u);
  return text;
};
it('messages that open in Grok Bot hold nothing it refuses', () => {
  const bring = opened(botLink(bringMessage('https://bot-beach-example.vercel.app', ['Editing videos', 'Fix\u200b my 👩\u200d💻 site'])));
  expect(bring).toContain('from this list: "Editing videos" "Fix my 👩💻 site". If none of them fits');
  expect(bring).toContain('https://bot-beach-example.vercel.app/api/checkin to read');
  const star = opened(botLink(starMessage({ why: 'Busy owners', ten: ['Teaching'], ninety: [{ text: 'Email' }] as never })));
  expect(star).toContain('Who I help and why: Busy owners. What I love doing: Teaching. What I want off my plate: Email. Send it');
  expect(opened(botLink('Hi\r\n\tthere\ud83d'))).toBe('Hi. there');
});
it('a message too long for the link gives no link, so it is copied instead', () => {
  expect(botLink('a'.repeat(1000))).not.toBe('');
  expect(botLink('a'.repeat(1001))).toBe('');
  expect(botLink('é'.repeat(400))).toBe('');
  expect(botLink(' \n ')).toBe('');
});
