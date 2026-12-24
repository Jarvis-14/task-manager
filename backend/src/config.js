// WHY this file exists: every setting is read from the environment in ONE place.
// The rest of the code imports `config` and never touches process.env, so it is
// obvious which knobs the app has (you'll need this list for Docker and K8s).

// In local development we load variables from a ".env" file if there is one.
// In containers there is no .env file (values are injected by Docker/K8s), so a
// missing file is normal and we ignore the error. Real env vars always win.
try {
  process.loadEnvFile();
} catch {
  /* no .env file: fine */
}

const env = process.env.NODE_ENV ?? 'development';

// WHY fail fast: a production container that silently falls back to a default
// password is a security hole. Crashing at startup makes the mistake obvious.
if (env === 'production' && !process.env.DB_PASSWORD) {
  throw new Error('DB_PASSWORD must be set when NODE_ENV=production');
}

export const config = {
  env,
  port: Number(process.env.PORT ?? 3000),
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    database: process.env.DB_NAME ?? 'taskmanager',
    user: process.env.DB_USER ?? 'taskuser',
    password: process.env.DB_PASSWORD ?? 'taskpass',
  },
  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
    ttlSeconds: Number(process.env.CACHE_TTL_SECONDS ?? 60),
  },
  corsOrigin: process.env.CORS_ORIGIN ?? '',
};
