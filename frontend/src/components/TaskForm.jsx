import { useState } from 'react';

export default function TaskForm({ onAdd, disabled }) {
  const [title, setTitle] = useState('');

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    const trimmed = title.trim();
    if (!trimmed) return;
    await onAdd(trimmed);
    setTitle('');
  }

  return (
    <form className="task-form" onSubmit={handleSubmit}>
      <label htmlFor="new-task" className="visually-hidden">
        New task
      </label>
      <input
        id="new-task"
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What needs doing?"
        maxLength={200}
        autoComplete="off"
      />
      <button type="submit" disabled={disabled || !title.trim()}>
        Add task
      </button>
    </form>
  );
}
