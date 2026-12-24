import { Router } from 'express';
import { HttpError } from '../errors.js';

const CACHE_KEY = 'tasks:all';
const MAX_TITLE_LENGTH = 200;
const MAX_INT4 = 2_147_483_647; // the largest value a PostgreSQL SERIAL column can hold

// WHY validate in the API: the frontend can be bypassed (curl, other clients), so
// the server is the only place where rules can really be enforced.
function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1 || id > MAX_INT4) {
    throw new HttpError(400, 'Task id must be a positive integer');
  }
  return id;
}

function parseTitle(raw) {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new HttpError(400, 'title must be a non-empty string');
  }
  const title = raw.trim();
  if (title.length > MAX_TITLE_LENGTH) {
    throw new HttpError(400, `title must be at most ${MAX_TITLE_LENGTH} characters`);
  }
  return title;
}

// WHY dependency injection ({ repo, cache } passed in): the router doesn't care
// whether the repo talks to real PostgreSQL or to a fake in a unit test.
export function createTasksRouter({ repo, cache }) {
  const router = Router();

  // LIST: cache-aside pattern.
  //   1. look in Redis  2. on a miss, ask PostgreSQL  3. store the answer in Redis
  // The X-Cache header makes this visible, so you can SEE the cache working.
  router.get('/', async (req, res) => {
    const cached = await cache.getJson(CACHE_KEY);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }
    const tasks = await repo.findAll();
    await cache.setJson(CACHE_KEY, tasks);
    res.set('X-Cache', 'MISS');
    res.json(tasks);
  });

  // CREATE
  router.post('/', async (req, res) => {
    const title = parseTitle(req.body?.title);
    const task = await repo.create(title);
    // WHY delete the cached list after every write: it is now out of date. The next
    // read rebuilds it from the database. ("There are only two hard things in
    // computer science: cache invalidation and naming things.")
    await cache.del(CACHE_KEY);
    res.status(201).json(task);
  });

  // UPDATE (PATCH = partial update: send only the fields you want to change)
  router.patch('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const { title, done } = req.body ?? {};

    if (title === undefined && done === undefined) {
      throw new HttpError(400, 'Provide title and/or done to update');
    }
    if (done !== undefined && typeof done !== 'boolean') {
      throw new HttpError(400, 'done must be true or false');
    }

    const task = await repo.update(id, {
      title: title === undefined ? undefined : parseTitle(title),
      done,
    });
    if (!task) throw new HttpError(404, 'Task not found');

    await cache.del(CACHE_KEY);
    res.json(task);
  });

  // DELETE
  router.delete('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const removed = await repo.remove(id);
    if (!removed) throw new HttpError(404, 'Task not found');

    await cache.del(CACHE_KEY);
    res.status(204).end();
  });

  return router;
}
