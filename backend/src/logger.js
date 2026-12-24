// WHY JSON logs on stdout: containers should write logs to stdout/stderr and let
// the platform collect them (`docker logs`, `kubectl logs`, later Loki/ELK).
// One JSON object per line is easy for those tools to search and filter.
export function log(level, message, extra = {}) {
  if (process.env.NODE_ENV === 'test') return; // keep test output readable
  console.log(
    JSON.stringify({ time: new Date().toISOString(), level, message, ...extra }),
  );
}
