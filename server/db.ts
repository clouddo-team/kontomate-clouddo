/**
 * The local database: PGlite (Postgres compiled to WebAssembly) running the same db/*.sql as the old hosted
 * server, with its data in a folder on this computer.
 *
 * - The schema files are idempotent, so every start runs them all: a newer app version upgrades the data in place
 *   (a backup is taken first, see backup.ts).
 * - One user: id 1, always. Row-level security stays on (the SQL expects it), so every query runs as the restricted
 *   role kontomate_app with app.user_id = 1, exactly as the hosted API did.
 * - Business logic stays in SQL: api.finance(method, params, user) for the app, api.internal() for the server side.
 */
import { PGlite } from "@electric-sql/pglite";

export const USER_ID = 1;

/** The SQL files, in order. Passed in by the caller (bundled as text), so this module needs no file paths. */
export type SchemaSql = string[];

export interface Db {
  pg: PGlite;
  /** First row of a query (or undefined). */
  one<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  finance(method: string, params?: Record<string, unknown>): Promise<unknown>;
  internal(method: string, params?: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export interface OpenOptions {
  /** Folder for the data; undefined = in memory (demo, tests). */
  dataDir?: string;
  /** A backup tarball to start from (restore). */
  loadDataDir?: Blob | File;
  schema: SchemaSql;
  log?: (msg: string) => void;
}

export async function openDb({ dataDir, loadDataDir, schema, log = () => {} }: OpenOptions): Promise<Db> {
  const t0 = Date.now();
  const pg = loadDataDir ? new PGlite(dataDir, { loadDataDir }) : new PGlite(dataDir);
  await pg.waitReady;
  for (const sql of schema) await pg.exec(sql);
  // The one local user. The password columns are unused (no login); the app lock has its own setting.
  await pg.query(
    `INSERT INTO users (id, username, password_hash, role, name, salt)
     VALUES ($1, 'me', '-', 'owner', 'Me', '-') ON CONFLICT (id) DO NOTHING`,
    [USER_ID],
  );
  await pg.query("SELECT setval(pg_get_serial_sequence('users', 'id'), GREATEST((SELECT max(id) FROM users), 1))");
  await pg.exec("SET ROLE kontomate_app");
  await pg.query("SELECT set_config('app.user_id', $1, false)", [String(USER_ID)]);
  log(`database ready in ${Date.now() - t0} ms${dataDir ? ` (${dataDir})` : " (in memory)"}`);

  const all = async <T>(sql: string, params: unknown[] = []) => (await pg.query<T>(sql, params)).rows;
  const one = async <T>(sql: string, params: unknown[] = []) => (await all<T>(sql, params))[0];
  return {
    pg,
    all,
    one,
    finance: async (method, params = {}) =>
      (await one<{ r: unknown }>("SELECT api.finance($1, $2::jsonb, $3) AS r", [method, JSON.stringify(params), USER_ID]))?.r,
    internal: async (method, params = {}) =>
      (await one<{ r: unknown }>("SELECT api.internal($1, $2::jsonb, $3) AS r", [method, JSON.stringify(params), USER_ID]))?.r,
    close: () => pg.close(),
  };
}

/** An error the app can show: api.fail('<code>') raises P0001 with the code as its message. */
export function apiErrorCode(e: unknown): string | null {
  const err = e as { code?: string; message?: string };
  return err?.code === "P0001" && err.message ? err.message : null;
}
