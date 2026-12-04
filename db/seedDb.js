/**
 * db/seedDb.js
 * ------------
 * Executes db/seed.sql against the configured PostgreSQL database.
 * Loads sample complaints only (never creates sample user accounts with known passwords).
 */

const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

async function main() {
  const client = await pool.connect();

  // Print PostgreSQL RAISE NOTICE messages from seed.sql cleanly
  client.on('notice', (msg) => {
    console.log('Notice:', msg.message);
  });

  try {
    const seedPath = path.join(__dirname, 'seed.sql');
    const seedSql = fs.readFileSync(seedPath, 'utf8');
    await client.query(seedSql);

    const countResult = await client.query('SELECT COUNT(*)::int AS total FROM complaints');
    console.log(`Sample data check complete. Total complaints in database: ${countResult.rows[0].total}`);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
