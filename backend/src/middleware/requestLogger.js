import { log } from '../logger.js';

// Logs one line per finished request: method, path, status and how long it took.
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    // WHY skip /health: Kubernetes probes call it every few seconds, which would
    // drown the real traffic in noise.
    if (req.originalUrl.startsWith('/health')) return;
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    log('info', 'request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(ms),
    });
  });
  next();
}
