import { Router } from 'express';

// WHY two endpoints? Kubernetes asks two different questions:
//
//   liveness  - "Is the process alive, or stuck so it should be restarted?"
//               Must NOT depend on the database: if Postgres is down, restarting
//               the API wouldn't help and would only make things worse.
//
//   readiness - "Can this instance serve traffic right now?"
//               If not, K8s stops sending requests to it (without restarting it).
export function createHealthRouter({ repo, cache }) {
  const router = Router();

  router.get('/live', (req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    // Redis is only an optimisation (the API works without it), so it is reported
    // but does NOT make us "not ready". PostgreSQL is mandatory.
    const cacheStatus = cache.isReady ? 'up' : 'down';
    try {
      await repo.ping();
      res.json({ status: 'ready', checks: { database: 'up', cache: cacheStatus } });
    } catch {
      res.status(503).json({ status: 'not ready', checks: { database: 'down', cache: cacheStatus } });
    }
  });

  return router;
}
