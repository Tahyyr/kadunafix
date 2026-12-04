/**
 * db/initDb.js
 * ------------
 * Safely initializes the PostgreSQL database and applies db/schema.sql.
 * Never drops or overwrites an existing database or existing tables.
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { pool, buildPoolConfig } = require('../config/db');

async function ensureLocalDatabaseExists() {
  // When DATABASE_URL is used (e.g., Aiven), the target database already exists.
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0) {
    return;
  }

  const dbName = process.env.DB_NAME || 'community_complaints';

  // Validate identifier strictly before interpolating into CREATE DATABASE
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error('DB_NAME must contain only letters, numbers, and underscores.');
  }

  const adminPool = new Pool(buildPoolConfig('postgres'));

  try {
    const check = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );

    if (check.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Created database "${dbName}".`);
    } else {
      console.log(`Database "${dbName}" already exists (kept intact).`);
    }
  } finally {
    await adminPool.end();
  }
}

async function initSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  await pool.query(schemaSql);
  console.log('Schema applied successfully (tables, sequence, and indexes ready).');
}

async function main() {
  try {
    await ensureLocalDatabaseExists();
    await initSchema();
  } catch (err) {
    console.error('Database initialization failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
