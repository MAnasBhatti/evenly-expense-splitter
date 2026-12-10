// Vercel serverless entry. On Render the app runs via src/index.js instead.
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { cleanupDemoData } from '../src/services/demo.js';

const app = createApp();
let ready = null;

export default async function handler(req, res) {
  ready ??= migrate()
    .then(() => cleanupDemoData())
    .catch((e) => { ready = null; console.error('startup failed', e.message); });
  await ready;
  return app(req, res);
}
