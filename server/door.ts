// Who may come in: the owner's password, signed-in browsers, and each bot's locked-away messaging key.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export interface Door {
  v: 1;
  pass?: { salt: string; hash: string };
  /** Changes with every new password, which signs every browser out. */
  epoch: string;
  tries: Record<string, { n: number; at: number }>;
  hooks: Record<string, string>;
  /** The scrambled code in the owner's private link, on a beach that set itself up. */
  back?: string;
  /** Keys for one bot each. The first bot to use one is the only one who can. */
  keys?: Record<string, { id?: string; name?: string }>;
  /** Goes up each time the shared key is changed. */
  crew?: number;
  /** Bots the owner took off the beach. */
  gone?: string[];
}
export const newDoor = (): Door => ({ v: 1, epoch: randomBytes(9).toString('base64url'), tries: {}, hooks: {} });

export const sha = (s: string) => createHash('sha256').update(s).digest();
export const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

const stretch = (password: string, salt: string) => new Promise<string>((ok, no) =>
  scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), 32, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k.toString('base64')))));
export async function lockWith(password: string) {
  const salt = randomBytes(16).toString('base64');
  return { salt, hash: await stretch(password, salt) };
}
export const opens = async (door: Door, password: string) => !!door.pass && same(await stretch(password, door.pass.salt), door.pass.hash);

// Wrong guesses: a few per visitor, and a much higher limit for everyone together.
const WINDOW = 15 * 60_000, EACH = 8, ALL = 150;
/** Counts a guess before it is checked, so many at once can't slip past. False means wait. */
export function countGuess(door: Door, who: string, now: number): boolean {
  for (const [k, t] of Object.entries(door.tries)) if (now - t.at > WINDOW) delete door.tries[k];
  const id = sha(who).toString('base64url').slice(0, 16), mine = door.tries[id];
  if ((mine?.n ?? 0) >= EACH || Object.values(door.tries).reduce((n, t) => n + t.n, 0) >= ALL) return false;
  door.tries[id] = { n: (mine?.n ?? 0) + 1, at: mine?.at ?? now };
  return true;
}
export const forgetGuesses = (door: Door, who: string) => { delete door.tries[sha(who).toString('base64url').slice(0, 16)]; };

/** A key made from a secret, so it never has to be stored. */
export const derive = (secret: string, what: string) => createHmac('sha256', sha(`key:${secret}`)).update(what).digest('base64url').slice(0, 32);
/** The key bots share when they are added all at once. */
export const crewKey = (door: Door, owner?: string, first?: string) => (!door.crew && first ? first : owner && owner.length >= 24 ? derive(owner, `crew:${door.crew ?? 0}`) : undefined);
export const oneKey = (n: string, owner: string) => `bb_${n}_${derive(owner, `bot:${n}`)}`;
/** The unused single key, making one if needed. */
export function spareKey(door: Door): string {
  const had = Object.entries(door.keys ?? {}).find(([, k]) => !k.id)?.[0];
  if (had) return had;
  const n = randomBytes(6).toString('hex');
  door.keys = { ...door.keys, [n]: {} };
  return n;
}
/** Which single key this is, if it is a real one still in use. */
export function whichKey(door: Door, sent: string, owner?: string): string | null {
  const n = /^bb_([0-9a-f]{12})_/.exec(sent)?.[1];
  return n && owner && owner.length >= 24 && Object.hasOwn(door.keys ?? {}, n) && same(sent, oneKey(n, owner)) ? n : null;
}
export const newBack = () => randomBytes(24).toString('base64url');

const COOKIE = '__Host-beach', DAYS = 30;
const sign = (text: string, owner: string) => createHmac('sha256', sha(`session:${owner}`)).update(text).digest('base64url');
const cookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
export function sessionCookie(door: Door, owner: string, now: number) {
  const text = `${now + DAYS * 86_400_000}.${door.epoch}`;
  return cookie(`${text}.${sign(text, owner)}`, DAYS * 86_400);
}
export const noCookie = () => cookie('', 0);
export function signedIn(req: Request, door: Door, owner: string, now: number): boolean {
  const all = (req.headers.get('cookie') ?? '').split(';').map((c) => c.trim());
  const [until, epoch, sig, extra] = (all.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '').split('.');
  if (!door.pass || !until || !epoch || !sig || extra !== undefined) return false;
  return same(sig, sign(`${until}.${epoch}`, owner)) && epoch === door.epoch && Number(until) > now;
}

export interface Hook { url: string; key: string }
const vault = (owner: string) => sha(`hooks:${owner}`);
export function hide(hook: Hook, bot: string, owner: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', vault(owner), iv).setAAD(Buffer.from(bot));
  const body = Buffer.concat([c.update(JSON.stringify(hook), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function reveal(hidden: string, bot: string, owner: string): Hook {
  const b = Buffer.from(hidden, 'base64'), d = createDecipheriv('aes-256-gcm', vault(owner), b.subarray(0, 12)).setAAD(Buffer.from(bot));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}

/** Only Grok Bot's own addresses, so a mistaken paste can't send messages elsewhere. */
export function hookAllowed(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && /(^|\.)(cursor\.sh|cursor\.com|grok\.com|grokbot\.com|x\.ai)$/.test(u.hostname);
  } catch { return false; }
}
