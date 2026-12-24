// Run with: npm run migrate
//
// WHY a separate script (not part of server startup): when Kubernetes runs 3 API
// replicas, you don't want all 3 changing the schema at once. Migrations are a
// one-off job: run it before the app starts (later: a K8s Job or init container).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createPool } from './db.js';
import { log } from './logger.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const LOCK_ID = 727274; // any constant number; identifies "the migration lock"

const pool = createPool(config.db);
// A single dedicated connection, because advisory locks belong to a connection.
const client = await pool.connect();

try {
  // WHY a lock: if two migration runs start at the same time, the second waits
  // here instead of racing the first.
  await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

  // This table remembers which files already ran.
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);

  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.filename));

  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) {
      log('info', 'Migration already applied, skipping', { file });
      continue;
    }
    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');

    // WHY a transaction: a migration either fully applies or not at all, so a
    // failure never leaves the database half-changed.
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      log('info', 'Migration applied', { file });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  }
  log('info', 'Migrations complete');
} catch (err) {
  log('error', 'Migration failed', { error: err.message });
  process.exitCode = 1; // non-zero exit => a K8s Job / CI step is marked as failed
} finally {
  await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
  client.release();
  await pool.end();
}
