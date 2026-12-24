import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, json } from './helpers.js';

let ctx;
before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx.close();
});

const api = (path, init) => fetch(`${ctx.baseUrl}${path}`, init);

test('GET /api/tasks: first read is a cache MISS, second is a HIT', async () => {
  const first = await api('/api/tasks');
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('x-cache'), 'MISS');
  assert.deepEqual(await first.json(), []);

  const second = await api('/api/tasks');
  assert.equal(second.headers.get('x-cache'), 'HIT');
});

test('POST /api/tasks creates a task and invalidates the cache', async () => {
  const res = await api('/api/tasks', { method: 'POST', ...json({ title: '  Learn Docker  ' }) });
  assert.equal(res.status, 201);
  const task = await res.json();
  assert.equal(task.title, 'Learn Docker'); // trimmed
  assert.equal(task.done, false);

  // The write must have cleared the cache, so this read goes to the "database".
  const list = await api('/api/tasks');
  assert.equal(list.headers.get('x-cache'), 'MISS');
  const tasks = await list.json();
  assert.ok(tasks.some((t) => t.id === task.id));
});

test('POST /api/tasks rejects an empty or invalid title', async () => {
  for (const body of [{}, { title: '   ' }, { title: 42 }, { title: 'x'.repeat(201) }]) {
    const res = await api('/api/tasks', { method: 'POST', ...json(body) });
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body).slice(0, 30)}`);
  }
});

test('POST /api/tasks rejects malformed JSON with 400', async () => {
  const res = await api('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assert.equal(res.status, 400);
});

test('PATCH /api/tasks/:id toggles done', async () => {
  const created = await (await api('/api/tasks', { method: 'POST', ...json({ title: 'Write K8s manifests' }) })).json();
  const res = await api(`/api/tasks/${created.id}`, { method: 'PATCH', ...json({ done: true }) });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).done, true);
});

test('PATCH validates input and returns 404 for unknown tasks', async () => {
  assert.equal((await api('/api/tasks/1', { method: 'PATCH', ...json({}) })).status, 400);
  assert.equal((await api('/api/tasks/1', { method: 'PATCH', ...json({ done: 'yes' }) })).status, 400);
  assert.equal((await api('/api/tasks/99999', { method: 'PATCH', ...json({ done: true }) })).status, 404);
});

test('DELETE /api/tasks/:id removes a task, then returns 404', async () => {
  const created = await (await api('/api/tasks', { method: 'POST', ...json({ title: 'Temporary' }) })).json();
  assert.equal((await api(`/api/tasks/${created.id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await api(`/api/tasks/${created.id}`, { method: 'DELETE' })).status, 404);
});

test('invalid ids are rejected with 400', async () => {
  for (const id of ['abc', '0', '-5', '1.5', '99999999999']) {
    assert.equal((await api(`/api/tasks/${id}`, { method: 'DELETE' })).status, 400, `id=${id}`);
  }
});

test('unknown routes return a JSON 404', async () => {
  const res = await api('/nope');
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('GET /health/live is always ok', async () => {
  const res = await api('/health/live');
  assert.equal(res.status, 200);
});

test('GET /health/ready is 200 when the database is up and 503 when it is down', async () => {
  const ok = await api('/health/ready');
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).checks.database, 'up');

  ctx.repo.shouldFailPing = true;
  const down = await api('/health/ready');
  assert.equal(down.status, 503);
  ctx.repo.shouldFailPing = false;
});
