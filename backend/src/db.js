import pg from 'pg';
import { log } from './logger.js';

// WHY a pool: opening a new database connection per request is slow. A pool keeps
// a handful of connections open and lends them out, which is what production
// services do.
export function createPool(dbConfig) {
  const pool = new pg.Pool({
    ...dbConfig,
    max: 10, // at most 10 connections per API instance (watch this when you scale replicas!)
    idleTimeoutMillis: 30_000,
    // WHY a timeout: if Postgres is down we want a quick error (so the readiness
    // probe can fail), not a request that hangs forever.
    connectionTimeoutMillis: 5_000,
  });

  // An idle connection can break (DB restart, network blip). Without this
  // listener that error would crash the whole process.
  pool.on('error', (err) => log('error', 'Unexpected PostgreSQL error', { error: err.message }));

  return pool;
}
