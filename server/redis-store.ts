// Storage for a beach on free hosting: one small request per look, instead of downloading everything.
import type { Store } from './handler.js';

export interface Redis { url: string; token: string }
/** Vercel names these when the storage is added. Someone may have picked a prefix, so the ending is what counts. */
export function findRedis(env: Record<string, string | undefined>): Redis | null {
  for (const [u, t] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']]) {
    const name = Object.keys(env).find((k) => k.endsWith(u) && env[k]), token = name && env[name.slice(0, -u.length) + t];
    if (name && token) return { url: env[name]!, token };
  }
  return null;
}

// Saves only if nobody else saved since we looked. Runs as one step inside the storage.
export const SAVE = "if (redis.call('GET', KEYS[2]) or '') ~= ARGV[1] then return 0 end redis.call('MSET', KEYS[1], ARGV[2], KEYS[2], ARGV[3]) return 1";

export function redisStores(r: Redis, call: typeof fetch = fetch): { beach: Store; door: Store } {
  const run = async (cmd: (string | number)[]): Promise<unknown> => {
    const res = await call(r.url, { method: 'POST', headers: { Authorization: `Bearer ${r.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
    const d = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok || d.error) throw new Error(`Storage said ${res.status}: ${d.error ?? 'no reason'}`);
    return d.result;
  };
  // Everything asked for at the same moment goes out as one request.
  let keys: string[] = [], going: Promise<(string | null)[]> | null = null;
  const get = async (...want: string[]) => {
    const at = keys.length;
    keys.push(...want);
    going ??= Promise.resolve().then(() => { const all = keys; keys = []; going = null; return run(['MGET', ...all]) as Promise<(string | null)[]>; });
    return (await going).slice(at, at + want.length);
  };
  const store = (name: string): Store => ({
    async read() {
      const [text, tag] = await get(name, `${name}:tag`);
      return text === null || tag === null ? null : { text, tag };
    },
    tag: async () => (await get(`${name}:tag`))[0],
    write: async (text, tag) => (await run(['EVAL', SAVE, 2, name, `${name}:tag`, tag ?? '', text, crypto.randomUUID()])) === 1,
  });
  return { beach: store('beach'), door: store('door') };
}
