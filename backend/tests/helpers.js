// Fakes used by the tests. WHY: unit tests must be fast and need no PostgreSQL or
// Redis. That is exactly what makes them easy to run in a CI pipeline later.
import { createApp } from '../src/app.js';

// Silences the JSON logger during tests (it checks this at call time).
process.env.NODE_ENV = 'test';

export function createFakeRepo() {
  let nextId = 1;
  let rows = [];
  return {
    shouldFailPing: false,
    async findAll() {
      return [...rows].reverse().map((r) => ({ ...r }));
    },
    async create(title) {
      const now = new Date().toISOString();
      const row = { id: nextId++, title, done: false, createdAt: now, updatedAt: now };
      rows.push(row);
      return { ...row };
    },
    async update(id, { title, done }) {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      if (title !== undefined) row.title = title;
      if (done !== undefined) row.done = done;
      row.updatedAt = new Date().toISOString();
      return { ...row };
    },
    async remove(id) {
      const before = rows.length;
      rows = rows.filter((r) => r.id !== id);
      return rows.length < before;
    },
    async ping() {
      if (this.shouldFailPing) throw new Error('db down');
    },
  };
}

export function createFakeCache() {
  const store = new Map();
  return {
    isReady: true,
    async getJson(key) {
      return store.has(key) ? JSON.parse(store.get(key)) : null;
    },
    async setJson(key, value) {
      store.set(key, JSON.stringify(value));
    },
    async del(key) {
      store.delete(key);
    },
  };
}

// Starts the real Express app on a random free port (port 0) and returns helpers.
export async function startTestServer() {
  const repo = createFakeRepo();
  const cache = createFakeCache();
  const server = createApp({ repo, cache }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { repo, cache, baseUrl, close: () => new Promise((resolve) => server.close(resolve)) };
}

export const json = (body) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
