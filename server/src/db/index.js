import pg from 'pg';

// BIGINT (int8) comes back as a string by default — amounts fit safely in JS numbers.
pg.types.setTypeParser(20, (v) => parseInt(v, 10));
// NUMERIC -> float (only used for the user's typed split input)
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

function sslConfig(url) {
  if (process.env.PGSSL === 'false') return false;
  if (process.env.PGSSL === 'true') return { rejectUnauthorized: false };
  // Render *external* URLs (…render.com) require SSL; internal URLs do not.
  return url && /render\.com|supabase|neon\.tech/.test(url) ? { rejectUnauthorized: false } : false;
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig(process.env.DATABASE_URL),
  max: process.env.VERCEL ? 3 : 10,
});

export const query = (text, params) => pool.query(text, params);

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
