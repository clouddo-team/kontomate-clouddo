-- base-schema.sql: the users table. KontoMate runs on your own computer for one person (user id 1, made by
-- the app at start, server/db.ts); the table stays so every per-user table keeps its user_id and row-level
-- security. Idempotent: the app runs it at every start.

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,  -- unused in the local app ('-')
  role TEXT NOT NULL,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,           -- unused in the local app ('-')
  CONSTRAINT users_role_check CHECK (role IN ('owner', 'admin'))
);
