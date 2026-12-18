// Database connection. Credentials come from the .env file, never from code.
require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

// Either use one DATABASE_URL, or the separate DB_* values from .env
const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, max: 10 }
    : {
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        max: 10
      }
);

// Runs several queries as ONE unit: either all succeed or none are saved.
// Usage: await withTransaction(async (client) => { await client.query(...); });
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = pool;
module.exports.withTransaction = withTransaction;
