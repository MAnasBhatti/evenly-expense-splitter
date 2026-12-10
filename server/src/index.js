import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { cleanupDemoData } from './services/demo.js';

const port = process.env.PORT || 4000;

// Start serving immediately; connect to the database in the background and
// keep retrying, so a missing/late DATABASE_URL never crash-loops the service.
const app = createApp();
app.listen(port, () => console.log(`Evenly API listening on :${port}`));

async function connect(attempt = 1) {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set — add it in the service environment settings.');
    return;
  }
  try {
    await migrate();
    console.log('✓ database schema ready');
    const sweep = () => cleanupDemoData().catch((e) => console.error('demo cleanup failed', e.message));
    sweep();
    setInterval(sweep, 60 * 60 * 1000).unref();
  } catch (e) {
    const wait = Math.min(60, attempt * 5);
    console.error(`database not reachable (${e.message}); retrying in ${wait}s`);
    setTimeout(() => connect(attempt + 1), wait * 1000);
  }
}
connect();
