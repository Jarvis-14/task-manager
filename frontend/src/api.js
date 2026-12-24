// All network code lives here, so components only deal with plain functions.
//
// WHY a relative base URL: see vite.config.js. "/api" works in dev (Vite proxy),
// and later behind an Ingress or nginx, with no per-environment rebuild.
const BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    // The API always answers errors as { error: "message" }, so show that message.
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export async function listTasks() {
  // We read the X-Cache header (HIT = served from Redis, MISS = from PostgreSQL)
  // so the UI can show where the data came from.
  const res = await fetch(`${BASE}/tasks`);
  if (!res.ok) throw new Error(`Could not load tasks (${res.status})`);
  return { tasks: await res.json(), source: res.headers.get('X-Cache') };
}

export const createTask = (title) =>
  request('/tasks', { method: 'POST', body: JSON.stringify({ title }) });

export const setTaskDone = (id, done) =>
  request(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ done }) });

export const deleteTask = (id) => request(`/tasks/${id}`, { method: 'DELETE' });
