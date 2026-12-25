import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { derive } from './door.js';
import { serve, type Service, type Store } from './handler.js';
import { findRedis, redisStores } from './redis-store.js';

const blobStore = (PATH: string): Store => ({
  async read() {
    const r = await get(PATH, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return null;
    // Files big enough to be compressed come back with a "weak" tag, W/ in front. Saving only accepts it without.
    return { text: await new Response(r.stream).text(), tag: r.blob.etag.replace(/^W\//, '') };
  },
  async write(text, tag) {
    const base = { access: 'private', contentType: 'application/json', addRandomSuffix: false } as const;
    try {
      await put(PATH, text, tag ? { ...base, allowOverwrite: true, ifMatch: tag } : { ...base, allowOverwrite: false });
      return true;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false;
      // First ever save: someone else may have created the file a moment earlier.
      if (!tag && (await this.read())) return false;
      throw e;
    }
  },
});
/** A beach that changes storage keeps everything: until its first save in the new place, it reads the old one. */
export const moving = (from: Store, to: Store): Store => ({
  ...to,
  async read() {
    const now = await to.read();
    if (now) return now;
    const old = await from.read();
    return old && { text: old.text, tag: null };
  },
});

/** Picks the storage this copy has. A copy without keys of its own makes them from its storage password, which only the server knows. */
export function setUp(env: Record<string, string | undefined>): Service {
  const redis = findRedis(env), version = env.VERCEL_URL, site = env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  const old = { beach: blobStore('beach.json'), door: blobStore('door.json') }, to = redis && redisStores(redis);
  const stores = !to ? old : env.BLOB_READ_WRITE_TOKEN ? { beach: moving(old.beach, to.beach), door: moving(old.door, to.door) } : to;
  if (env.BEACH_OWNER_KEY || !redis) return { ...stores, version, site, botKey: env.BEACH_BOT_KEY, ownerKey: env.BEACH_OWNER_KEY, noStorage: !redis && !env.BEACH_OWNER_KEY && !env.BLOB_READ_WRITE_TOKEN };
  return { ...stores, version, site, ownerKey: derive(redis.token, 'owner'), selfSetup: true };
}
let service: Service | undefined;
export const online = (req: Request) => serve(req, (service ??= setUp(process.env)));
