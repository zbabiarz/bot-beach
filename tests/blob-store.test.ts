// The online storage, imitated: once a file is big enough to be compressed, reading it gives a "weak" tag (W/ in front),
// but saving only accepts the plain one. This once blocked every save on the live page.
import { beforeEach, expect, it, vi } from 'vitest';

const files = vi.hoisted(() => new Map<string, { text: string; n: number }>());
vi.mock('@vercel/blob', () => {
  class BlobPreconditionFailedError extends Error {}
  return {
    BlobPreconditionFailedError,
    get: async (p: string) => { const f = files.get(p); return f ? { statusCode: 200, stream: new Response(f.text).body, blob: { etag: `${f.text.length > 1000 ? 'W/' : ''}"v${f.n}"` } } : null; },
    put: async (p: string, text: string, o: { ifMatch?: string }) => {
      const f = files.get(p);
      if (f && o.ifMatch !== `"v${f.n}"`) throw new BlobPreconditionFailedError();
      files.set(p, { text, n: (f?.n ?? 0) + 1 });
    },
  };
});
import { online } from '../server/blob-store';

const KEY = 'b'.repeat(32);
beforeEach(() => { files.clear(); vi.stubEnv('BEACH_BOT_KEY', KEY); });
const say = (i: number) => online(new Request('https://x.test/api/checkin', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ bot: 'Kai', status: 'finished', job: `Job number ${i}` }) }));

it('keeps saving after the file grows big enough to be compressed', async () => {
  for (let i = 0; i < 40; i++) expect((await say(i)).status).toBe(200);
  expect(files.get('beach.json')!.text.length).toBeGreaterThan(1000);
  expect(files.get('beach.json')!.n).toBe(40);
});
it('still loses nothing when bots check in at the same moment', async () => {
  for (let i = 0; i < 30; i++) await say(i);
  expect((await Promise.all([say(100), say(101), say(102)])).map((r) => r.status)).toEqual([200, 200, 200]);
  for (const i of [100, 101, 102]) expect(files.get('beach.json')!.text).toContain(`Job number ${i}`);
});
