import { defineConfig, type Plugin } from 'vite';

// In `npm run dev`, serve /api/check from api/check.ts (Vercel serves it in production).
const localApi = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api/check', async (req, res) => {
      const mod = await server.ssrLoadModule('/api/check.ts');
      const r: Response = await mod.GET(new Request(`http://localhost${req.originalUrl}`, { headers: { 'x-forwarded-for': '127.0.0.1' } }));
      res.statusCode = r.status;
      r.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(await r.text());
    });
  },
});

export default defineConfig({ plugins: [localApi()] });
