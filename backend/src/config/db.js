/**
 * Doer OS Database Connection Configuration
 * Establishes and manages connection pooling for PostgreSQL.
 */
import pg from 'pg';
import { env } from './env.js';

// Setup connection pooling configuration
const poolConfig = {
  connectionString: env.databaseUrl,
  max: 20, // Max active clients inside the pool
  idleTimeoutMillis: 30000, // Duration client can stay idle before closing
  connectionTimeoutMillis: 5000, // Timeout window for establishing connections
};

export const pool = new pg.Pool(poolConfig);

export let isDbConnected = false;

try {
  const client = await pool.connect();
  await client.query('SELECT 1');
  client.release();
  isDbConnected = true;
} catch (err) {
  console.warn('PostgreSQL connection failed. Falling back to file-system/in-memory data layer.');
  isDbConnected = false;
}

pool.on('error', (err) => {
  console.error('Unexpected database client error in pool:', err.message);
});

/**
 * Validates the database pool status by running a test query
 * @returns {Promise<boolean>}
 */
export async function checkDatabaseHealth() {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch (err) {
    console.error('Database connection health check failed:', err.message);
    return false;
  }
}
