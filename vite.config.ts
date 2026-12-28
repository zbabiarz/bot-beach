import { defineConfig, type Plugin } from 'vite';
import { randomBytes } from 'node:crypto';
import type { Service, Store } from './server/handler';

/** Runs the private service on this computer, remembering only until it stops. */
function localService(): Plugin {
  const store = (): Store => {
    let saved: { text: string; tag: string } | null = null, n = 0;
    return {
      read: async () => saved,
      write: async (text, tag) => { if ((saved?.tag ?? null) !== tag) return false; saved = { text, tag: String(++n) }; return true; },
    };
  };
  // Practice bots on this computer may be messaged here, and only here.
  const service: Service = { beach: store(), door: store(), botKey: process.env.BEACH_BOT_KEY, ownerKey: process.env.BEACH_OWNER_KEY ?? randomBytes(24).toString('hex'), selfSetup: !process.env.BEACH_OWNER_KEY, hookAllowed: (u) => u.startsWith('http://localhost:') };
  return {
    name: 'local-service',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        const h = (await server.ssrLoadModule('/server/handler.ts')) as typeof import('./server/handler');
        const chunks: Buffer[] = [];
        // The page went away mid-request: nobody is left to answer.
        try { for await (const c of req) chunks.push(c as Buffer); } catch { return; }
        const r = new Request(`http://${req.headers.host}/api${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined });
        const out = await h.serve(r, service);
        res.statusCode = out.status;
        out.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await out.text());
      });
    },
  };
}
/** The demo file is just the beach. The website also has the start page. */
export default defineConfig(({ mode }) => ({ plugins: [localService()], build: { rollupOptions: { input: mode === 'single' ? ['index.html'] : ['index.html', 'start.html'] } } }));
