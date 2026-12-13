import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp, isTigrisConfigured } from './serverApi';

const PORT = 3000;
const ROOT_DIR = process.cwd();

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const storageMode = isTigrisConfigured() ? 'Tigris Object Storage' : 'Local Disk';
    console.log(
      `JEESTUDIO server listening on http://localhost:${PORT} (Storage: ${storageMode})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start JEESTUDIO server:', err);
  process.exit(1);
});
