import EmbeddedPostgres from 'embedded-postgres';
import { rmSync } from 'node:fs';

const dir = '/tmp/evenly-test-pg';
let pg;

export async function setup() {
  rmSync(dir, { recursive: true, force: true });
  pg = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port: 54329, persistent: false, onLog: () => {} });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('evenly_test');
}

export async function teardown() {
  await pg?.stop();
}
