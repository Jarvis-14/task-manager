import { HttpError } from '../errors.js';
import { log } from '../logger.js';

// Unknown URL => 404 JSON (instead of Express's default HTML page).
export function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
}

// Express recognises an error handler by its 4 arguments. Express 5 forwards
// errors from async route handlers here automatically (Express 4 did not).
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Errors we threw on purpose (HttpError) or that Express raised for bad input
  // (e.g. malformed JSON has status 400) are safe to show to the client.
  const status = err instanceof HttpError || (err.status >= 400 && err.status < 500) ? err.status : 500;

  if (status >= 500) {
    // WHY hide details: stack traces and SQL errors help attackers, not users.
    // They go to the logs instead, where only you can see them.
    log('error', 'Unhandled error', { error: err.message, stack: err.stack });
    return res.status(500).json({ error: 'Internal server error' });
  }
  res.status(status).json({ error: err.message });
}
