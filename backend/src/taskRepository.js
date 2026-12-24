// WHY a repository: all SQL lives in this one file. Routes don't know SQL, and
// tests can swap this for an in-memory fake (so CI tests need no database).
//
// WHY $1, $2 placeholders: values are sent to PostgreSQL separately from the SQL
// text, which makes SQL injection impossible. NEVER build SQL by gluing strings.

// Column list reused in every query; "AS" renames snake_case columns to the
// camelCase names the JSON API uses.
const COLUMNS = `id, title, done, created_at AS "createdAt", updated_at AS "updatedAt"`;

export function createTaskRepository(pool) {
  return {
    async findAll() {
      const { rows } = await pool.query(
        `SELECT ${COLUMNS} FROM tasks ORDER BY created_at DESC, id DESC`,
      );
      return rows;
    },

    async create(title) {
      const { rows } = await pool.query(
        `INSERT INTO tasks (title) VALUES ($1) RETURNING ${COLUMNS}`,
        [title],
      );
      return rows[0];
    },

    // COALESCE($2, title) means "use the new value if given, otherwise keep the old one",
    // so one query supports partial updates (only title, only done, or both).
    async update(id, { title, done }) {
      const { rows } = await pool.query(
        `UPDATE tasks
            SET title = COALESCE($2, title),
                done = COALESCE($3, done),
                updated_at = now()
          WHERE id = $1
      RETURNING ${COLUMNS}`,
        [id, title ?? null, done ?? null],
      );
      return rows[0] ?? null; // null => no such task
    },

    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
      return rowCount > 0;
    },

    // Used by the readiness probe: proves we can actually reach the database.
    async ping() {
      await pool.query('SELECT 1');
    },
  };
}
