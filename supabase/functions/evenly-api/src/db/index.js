// Edge database adapter: postgres.js behind the same tiny query()/withTransaction() API as the Node build.
import postgres from 'postgres';
import { getEnv } from '../config.js';

let sql;
function client() {
  sql ??= postgres(getEnv('DATABASE_URL'), {
    prepare: false,           // safe behind Supabase's pooler
    max: 3,
    idle_timeout: 20,
    onnotice: () => {},
    types: {
      bigint: { to: 20, from: [20], serialize: (x) => String(x), parse: (x) => parseInt(x, 10) },
    },
  });
  return sql;
}

const wrap = (runner) => ({
  async query(text, params = []) {
    const rows = await runner.unsafe(text, params);
    return { rows: [...rows] };
  },
});

export const pool = { query: (text, params) => wrap(client()).query(text, params) };
export const query = (text, params) => wrap(client()).query(text, params);
export async function withTransaction(fn) {
  return client().begin((tx) => fn(wrap(tx)));
}
