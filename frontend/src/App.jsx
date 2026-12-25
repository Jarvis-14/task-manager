import { useCallback, useEffect, useState } from 'react';
import { createTask, deleteTask, listTasks, setTaskDone } from './api.js';
import TaskForm from './components/TaskForm.jsx';
import TaskItem from './components/TaskItem.jsx';

// Plain-language labels for the X-Cache header values.
const SOURCE_LABEL = {
  HIT: 'Redis cache',
  MISS: 'PostgreSQL',
};

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [source, setSource] = useState(null); // where the last list came from
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Fetch the list from the API. useCallback keeps the function identity stable
  // so useEffect below only runs once on page load.
  const refresh = useCallback(async () => {
    try {
      const result = await listTasks();
      setTasks(result.tasks);
      setSource(result.source);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // WHY one helper for all changes: do the action, then re-fetch the list so the
  // screen always shows what the server really has (the single source of truth).
  // Re-fetching right after a write also shows the cache being invalidated
  // (the indicator flips to PostgreSQL), then served from Redis on the next refresh.
  async function mutate(action) {
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  const remaining = tasks.filter((t) => !t.done).length;

  return (
    <main className="page">
      <header className="header">
        <h1>Today's tasks kanna</h1>
        <p className="summary" aria-live="polite">
          {loading
            ? 'Loading…'
            : tasks.length === 0
              ? 'Nothing here yet.'
              : `${remaining} of ${tasks.length} still to do`}
        </p>
      </header>

      <TaskForm onAdd={(title) => mutate(() => createTask(title))} disabled={loading} />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!loading && tasks.length === 0 && !error && (
        <p className="empty">Add your first task above to get started.</p>
      )}

      <ul className="task-list">
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            onToggle={(t) => mutate(() => setTaskDone(t.id, !t.done))}
            onDelete={(t) => mutate(() => deleteTask(t.id))}
          />
        ))}
      </ul>

      {/* The one memorable detail: shows which backend service answered. */}
      <footer className="source">
        <span className={`dot ${source === 'HIT' ? 'hit' : 'miss'}`} aria-hidden="true" />
        <span>
          {source ? `Last list loaded from ${SOURCE_LABEL[source] ?? 'the API'}` : 'Waiting for the API'}
        </span>
        <button type="button" className="link" onClick={refresh}>
          Reload list
        </button>
      </footer>
    </main>
  );
}
