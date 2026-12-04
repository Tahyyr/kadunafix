/**
 * config/db.js
 * ------------
 * Configures and exports the PostgreSQL connection pool.
 * Supports two modes without code changes:
 *   1. Local PostgreSQL (localhost:5432) using DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD.
 *   2. Cloud PostgreSQL (e.g., Aiven on Render) using DATABASE_URL and SSL options.
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

/**
 * Builds SSL configuration when connecting to cloud databases like Aiven PostgreSQL.
 * Returns false for local non-SSL development.
 */
function buildSslConfig() {
  const useSsl =
    process.env.DB_SSL === 'true' ||
    (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('sslmode=require'));

  if (!useSsl) {
    return false;
  }

  // Option 1: CA certificate pasted into an env var (recommended for Render)
  if (process.env.DB_CA_CERT && process.env.DB_CA_CERT.trim().length > 0) {
    return {
      rejectUnauthorized: true,
      // Support either multi-line PEM or escaped "\n" sequences in env vars
      ca: process.env.DB_CA_CERT.replace(/\\n/g, '\n'),
    };
  }

  // Option 2: CA certificate stored in a local file (e.g., certs/aiven-ca.pem)
  if (process.env.DB_CA_CERT_PATH && process.env.DB_CA_CERT_PATH.trim().length > 0) {
    const resolvedPath = path.resolve(process.cwd(), process.env.DB_CA_CERT_PATH);
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(resolvedPath, 'utf8'),
    };
  }

  // Fallback when sslmode=require is used without a custom CA file
  return {
    rejectUnauthorized: false,
  };
}

/**
 * Builds the pg.Pool configuration object from environment variables.
 */
function buildPoolConfig(overrideDatabase) {
  const ssl = buildSslConfig();

  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0 && !overrideDatabase) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: overrideDatabase || process.env.DB_NAME || 'community_complaints',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };
}

const pool = new Pool(buildPoolConfig());

// Log unexpected idle client errors without leaking secrets
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Runs a parameterised SQL query using the shared connection pool.
 * Always pass values in the params array ($1, $2, ...) to prevent SQL injection.
 */
async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Borrows a dedicated client from the pool for multi-step SQL transactions.
 */
async function getClient() {
  return pool.connect();
}

/**
 * Verifies database connectivity without exposing credentials.
 */
async function testConnection() {
  const result = await pool.query('SELECT current_database() AS db_name, version() AS pg_version');
  return result.rows[0];
}

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
  buildPoolConfig,
};
