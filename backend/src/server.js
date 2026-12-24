// The entry point: wires real dependencies together and starts listening.
import { config } from './config.js';
import { createApp } from './app.js';
import { createPool } from './db.js';
import { createCache } from './cache.js';
import { createTaskRepository } from './taskRepository.js';
import { log } from './logger.js';

const pool = createPool(config.db);
const cache = createCache(config.redis);
cache.connect();

const app = createApp({
  repo: createTaskRepository(pool),
  cache,
  corsOrigin: config.corsOrigin,
});

const server = app.listen(config.port, () => {
  log('info', 'API listening', { port: config.port, env: config.env });
});

// WHY graceful shutdown: when Kubernetes (or `docker stop`) wants to stop the app,
// it sends SIGTERM. We stop accepting new requests, let in-flight ones finish,
// close DB/Redis connections, then exit, so deployments don't drop requests.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('info', 'Shutting down', { signal });

  // Safety net: if something hangs, force-exit before the platform kills us.
  setTimeout(() => process.exit(1), 10_000).unref();

  server.close(async () => {
    await cache.close();
    await pool.end();
    log('info', 'Shutdown complete');
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
