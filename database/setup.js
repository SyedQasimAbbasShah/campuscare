// Optional helper: runs schema.sql and seed.sql using the credentials in .env
// Usage:  npm run db:reset
// (You can also run the two .sql files by hand in pgAdmin's Query Tool.)
const fs = require('fs');
const path = require('path');
const pool = require('../server/db');

(async () => {
  try {
    for (const file of ['schema.sql', 'seed.sql']) {
      const sql = fs.readFileSync(path.join(__dirname, file), 'utf8');
      await pool.query(sql);
      console.log(`Executed ${file}`);
    }
    console.log('Database is ready.');
  } catch (err) {
    console.error('Database setup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
