/**
 * Starts KontoMate on this computer: database, backups, background jobs and the local web server.
 * Used by the desktop app (electron/main.ts) and by `npm run serve` (server/standalone.ts).
 *
 * Everything lives in one folder (appDir):
 *   data/        the database (PGlite)
 *   backups/     daily backups and pre-upgrade copies (backup.ts)
 *   logs/        kontomate.log (errors only; never amounts or file contents)
 *   token        the local API token (http.ts; the MCP bridge reads it too)
 *   server.json  the running app's port and process id, for the MCP bridge (removed on close)
 *   version      the app version that last opened the data
 *   jobs.json    when each background job last ran (jobs.ts)
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { openDb, type Db } from "./db";
import { createRoutes } from "./routes";
import { createLock } from "./lock";
import { createAiSettings, type KeyCodec } from "./ai/config";
import { createAi } from "./ai/client";
import { createKeyStore } from "./connections/keys";
import { createConnections, REDIRECT_URL } from "./connections/service";
import { startServer, type LocalServer } from "./http";
import { startJobs } from "./jobs";
import { applyPendingRestore, dailyBackup, preUpgradeCopy } from "./backup";
import { finishMove, type DesktopHooks, type StartNote } from "./datadir";
export type { DesktopHooks, StartNote };
import type { UpdateHooks } from "./update";
import baseSchema from "../db/base-schema.sql";
import kontomateSchema from "../db/kontomate-schema.sql";
import kontomateApi from "../db/kontomate-api.sql";

export const SCHEMA = [baseSchema, kontomateSchema, kontomateApi];

export interface AppOptions {
  appDir: string;
  /** The built app (dist/). */
  staticDir: string;
  version: string;
  port?: number;
  devOrigin?: string;
  /** Opens a folder in the file manager (desktop app only). */
  reveal?: (path: string) => void;
  onNotify?: (items: { id: number; title: string; body: string; link: string | null }[]) => void;
  /** Encrypts the AI key at rest (the desktop app passes the OS key store); plain text without it. */
  keyCodec?: KeyCodec;
  /** How AI apps start the MCP bridge on this install (shown in Settings → Connect to AI apps). */
  mcp?: { command: string; args: string[]; env?: Record<string, string> };
  /** Desktop app only: restart (for Restore and Move) and the system's file pickers. */
  desktop?: DesktopHooks;
  /** Updates (desktop app): filled in by the caller once the updater is made; absent = Settings shows no updates. */
  update?: { current: UpdateHooks | null };
}

export interface RunningApp {
  db: Db;
  server: LocalServer;
  appDir: string;
  log: (msg: string) => void;
  close(): Promise<void>;
}

export function makeLogger(appDir: string) {
  const dir = path.join(appDir, "logs");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "kontomate.log");
  try { if (fs.statSync(file).size > 2_000_000) fs.renameSync(file, `${file}.1`); } catch { /* none yet */ }
  return (msg: string) => {
    const line = `${new Date().toISOString()} ${msg}`;
    console.log(line);
    try { fs.appendFileSync(file, `${line}\n`); } catch { /* never fail on logging */ }
  };
}

/** The local API token: made once per install, readable only by this user. */
export function localToken(appDir: string): string {
  const file = path.join(appDir, "token");
  try {
    const t = fs.readFileSync(file, "utf8").trim();
    if (t.length >= 32) return t;
  } catch { /* first start */ }
  const t = crypto.randomBytes(32).toString("base64url");
  fs.writeFileSync(file, t, { mode: 0o600 });
  return t;
}

export async function startApp({ appDir, staticDir, version, port, devOrigin, reveal, onNotify, keyCodec, mcp, desktop, update }: AppOptions): Promise<RunningApp> {
  fs.mkdirSync(appDir, { recursive: true });
  const log = makeLogger(appDir);
  const dataDir = path.join(appDir, "data");
  const backups = path.join(appDir, "backups");
  const versionFile = path.join(appDir, "version");

  // A restore asked for before the restart (Settings → Your data), or a move that failed while the app was closed.
  const note: StartNote = await applyPendingRestore(appDir, dataDir, backups, async (dir, tarball) => {
    const probe = await openDb({ dataDir: dir, loadDataDir: tarball, schema: SCHEMA });
    await probe.close();
  }, log);
  const moveError = path.join(appDir, "move-error");
  if (fs.existsSync(moveError)) { note.failed = fs.readFileSync(moveError, "utf8").trim() || "move_copy_failed"; fs.rmSync(moveError, { force: true }); }

  // A new app version: copy the data as it is before the new schema touches it.
  const lastVersion = fs.existsSync(versionFile) ? fs.readFileSync(versionFile, "utf8").trim() : "";
  if (lastVersion && lastVersion !== version) {
    const copy = preUpgradeCopy(dataDir, backups, lastVersion);
    if (copy) log(`upgrade ${lastVersion} → ${version}: data copied to ${copy}`);
  }

  const db = await openDb({ dataDir, schema: SCHEMA, log });
  fs.writeFileSync(versionFile, version);

  const ai = createAiSettings(path.join(appDir, "ai.json"), keyCodec);
  const connections = createConnections({ db, log, keys: createKeyStore(path.join(appDir, "connections.json"), keyCodec, REDIRECT_URL) });
  const routes = createRoutes({ db, log, files: { appDir, backupDir: backups, reveal, desktop, note }, lock: createLock(path.join(appDir, "lock.json")), ai, connections, mcp, update });
  const server = await startServer({ routes, staticDir, token: localToken(appDir), port, devOrigin, log });
  const serverFile = path.join(appDir, "server.json");
  fs.writeFileSync(serverFile, JSON.stringify({ port: server.port, pid: process.pid }), { mode: 0o600 });
  const jobs = startJobs({ db, stateFile: path.join(appDir, "jobs.json"), onNotify, log, getAi: () => { const c = ai.get(); return c ? createAi(c) : null; },
    syncConnections: () => connections.sync(null, null, false) });

  if (desktop) finishMove(desktop.baseDir, log); // started from a moved folder: the old copy can go

  const backup = () => dailyBackup(db, backups, log).catch((e) => log(`backup failed: ${(e as Error).message}`));
  const firstBackup = setTimeout(backup, 10_000);
  const backupTimer = setInterval(backup, 60 * 60_000);

  let closing: Promise<void> | null = null;
  return {
    db, server, appDir, log,
    close: () => (closing ??= (async () => {
      clearTimeout(firstBackup);
      clearInterval(backupTimer);
      await jobs.stop();
      connections.stop();
      await server.close();
      try { fs.rmSync(serverFile, { force: true }); } catch { /* already gone */ }
      await db.close(); // flushes everything to disk
      log("closed");
    })()),
  };
}
