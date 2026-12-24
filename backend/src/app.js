import express from 'express';
import cors from 'cors';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/health.js';
import { createTasksRouter } from './routes/tasks.js';

// WHY app.js and server.js are separate: this file only BUILDS the app, it does not
// start listening or connect to anything. That lets tests create the app with
// fake dependencies, and keeps "start the server" logic in one small file.
export function createApp({ repo, cache, corsOrigin }) {
  const app = express();

  app.disable('x-powered-by'); // don't advertise the framework to attackers
  app.use(requestLogger);

  // CORS is only needed if the browser loads the frontend from a DIFFERENT origin
  // than the API. With the Vite proxy (dev) or an Ingress (K8s) both share one
  // origin, so this is normally off.
  if (corsOrigin) app.use(cors({ origin: corsOrigin }));

  app.use(express.json({ limit: '10kb' })); // small limit: tasks are tiny

  app.use('/health', createHealthRouter({ repo, cache }));
  app.use('/api/tasks', createTasksRouter({ repo, cache }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
