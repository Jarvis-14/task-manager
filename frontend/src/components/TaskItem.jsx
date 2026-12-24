export default function TaskItem({ task, onToggle, onDelete }) {
  return (
    <li className={task.done ? 'task done' : 'task'}>
      {/* A real checkbox: keyboard accessible and announced by screen readers. */}
      <label className="task-main">
        <input
          type="checkbox"
          checked={task.done}
          onChange={() => onToggle(task)}
        />
        <span className="task-title">{task.title}</span>
      </label>
      <button
        type="button"
        className="delete"
        onClick={() => onDelete(task)}
        aria-label={`Delete task: ${task.title}`}
      >
        Delete
      </button>
    </li>
  );
}
