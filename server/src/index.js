import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { cleanupDemoData } from './services/demo.js';

const port = process.env.PORT || 4000;

await migrate();
console.log('✓ database schema ready');

const app = createApp();
app.listen(port, () => console.log(`Evenly API listening on :${port}`));

// Housekeeping: purge day-old demo sandboxes hourly
const sweep = () => cleanupDemoData().catch((e) => console.error('demo cleanup failed', e.message));
sweep();
setInterval(sweep, 60 * 60 * 1000).unref();
