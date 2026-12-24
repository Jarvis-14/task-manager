-- WHY migrations: the database structure is versioned like code. Each numbered
-- file runs exactly once, in order, on every environment (dev, staging, prod).
CREATE TABLE tasks (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  done       BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
