import { createClient } from 'redis';
import { log } from './logger.js';

// WHY the cache must never take the API down: Redis only makes reads faster, the
// real data lives in PostgreSQL. So every cache method here swallows errors and
// the API simply falls back to the database. This is called "graceful
// degradation" and it is how you keep a service up when a dependency is not.
export function createCache({ url, ttlSeconds }) {
  const client = createClient({
    url,
    // WHY disableOfflineQueue: by default, commands sent while Redis is down are
    // queued and wait forever. We want them to fail immediately so we can fall
    // back to PostgreSQL.
    disableOfflineQueue: true,
    socket: {
      // Keep retrying in the background: 100ms, 200ms ... capped at 3s.
      // WHY: in Kubernetes the Redis pod may start AFTER the API pod.
      reconnectStrategy: (retries) => Math.min(retries * 100, 3_000),
    },
  });

  client.on('error', (err) => log('warn', 'Redis error', { error: err.message }));
  client.on('ready', () => log('info', 'Redis connected'));

  return {
    // Not awaited on purpose: the API should start even if Redis isn't up yet.
    connect() {
      client.connect().catch((err) => log('warn', 'Redis initial connect failed', { error: err.message }));
    },

    get isReady() {
      return client.isReady;
    },

    async getJson(key) {
      try {
        const raw = await client.get(key);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        log('warn', 'Cache read failed, using database', { error: err.message });
        return null;
      }
    },

    async setJson(key, value) {
      try {
        // EX = expire after N seconds. WHY a TTL: even if we forget to invalidate
        // somewhere, stale data fixes itself within `ttlSeconds`.
        await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
      } catch (err) {
        log('warn', 'Cache write failed', { error: err.message });
      }
    },

    async del(key) {
      try {
        await client.del(key);
      } catch (err) {
        log('warn', 'Cache delete failed', { error: err.message });
      }
    },

    async close() {
      try {
        await client.quit();
      } catch {
        // quit() fails if Redis is unreachable; force the connection closed instead.
        await client.disconnect().catch(() => {});
      }
    },
  };
}
