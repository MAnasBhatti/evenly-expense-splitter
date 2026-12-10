import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { requireAuth } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import groupRoutes from './routes/groups.js';
import ledgerRoutes from './routes/ledger.js';
import { query } from './db/index.js';
import { getEnv } from './config.js';

export function createApp() {
  const app = express();

  // CORS: allow the Vercel frontend (comma-separated list) + local dev
  const allowed = (getEnv('CORS_ORIGIN') || 'http://localhost:5173')
    .split(',').map((s) => s.trim()).filter(Boolean);
  // Optional regex for Vercel preview URLs, e.g. ^https://evenly-[a-z0-9-]+\.vercel\.app$
  const allowedRegex = getEnv('CORS_ORIGIN_REGEX') ? new RegExp(getEnv('CORS_ORIGIN_REGEX')) : null;
  app.use(cors({
    origin(origin, cb) {
      const ok = !origin || allowed.includes('*') || allowed.includes(origin) || (allowedRegex && allowedRegex.test(origin));
      cb(null, Boolean(ok));
    },
  }));
  app.use(helmet());
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => res.json({ name: 'Evenly API', status: 'ok', docs: '/api/health' }));
  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', database: 'connected', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'unreachable' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/groups', requireAuth, groupRoutes);
  app.use('/api/groups/:groupId', requireAuth, ledgerRoutes);

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  // Express 5 forwards rejected promises from async handlers here.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side' : err.message });
  });

  return app;
}
