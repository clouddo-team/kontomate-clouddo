/**
 * Backups of the local database, so a crash, a bad upgrade or a broken disk sector never costs the user their data.
 *
 * - A daily backup (PGlite's own data-dir dump, gzipped tar) in <appDir>/backups: the newest 7, plus one a week
 *   for the 4 weeks before.
 * - Before a new app version first opens the data (schema upgrade), the closed data folder is copied as is.
 * - "Back up now" and "Restore" (Settings → Your data) use the same files. A restore can't swap the database while it
 *   is open: requestRestore() notes the file in restore.json and the app restarts; at the start applyPendingRestore()
 *   sets the current data folder aside (backups/before-restore-…, the last 2 kept) and loads the backup. If the backup
 *   can't be opened, the old folder goes back and the error is remembered for Settings.
 */
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import type { Db } from "./db";

const DAILY_KEEP = 7;
const WEEKLY_KEEP = 4;
/** kontomate-<day>[-<time>][-before-delete].tar.gz */
const FILE = /^kontomate-(\d{4}-\d{2}-\d{2})(?:-\d{6})?(-before-delete)?\.tar\.gz$/;
/** Backups made by "Delete all data" are kept apart from the daily rotation: the newest few. */
const BEFORE_DELETE_KEEP = 3;

const stamp = (d = new Date()) => d.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export interface BackupInfo { file: string; name: string; size: number; created: string }

export function listBackups(dir: string): BackupInfo[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((n) => FILE.test(n))
    .map((name) => {
      const file = path.join(dir, name);
      const st = fs.statSync(file);
      return { file, name, size: st.size, created: st.mtime.toISOString() };
    })
    .sort((a, b) => b.created.localeCompare(a.created));
}

/** Writes a backup now; returns its path. label: "" or "-before-delete". */
export async function backupNow(db: Db, dir: string, label: "" | "-before-delete" = ""): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const blob = await db.pg.dumpDataDir("gzip");
  const file = path.join(dir, `kontomate-${day()}-${stamp().slice(9)}${label}.tar.gz`);
  const tmp = `${file}.part`;
  fs.writeFileSync(tmp, Buffer.from(await blob.arrayBuffer()));
  fs.renameSync(tmp, file); // never leave a half-written backup under the real name
  return file;
}

/** The daily backup, if today has none yet (a before-delete backup doesn't count); then drops old ones. */
export async function dailyBackup(db: Db, dir: string, log: (m: string) => void = console.log): Promise<void> {
  const today = day();
  if (listBackups(dir).some((b) => b.name.startsWith(`kontomate-${today}`) && !FILE.exec(b.name)![2])) return;
  const file = await backupNow(db, dir);
  log(`backup written: ${file}`);
  prune(dir);
}

function prune(dir: string) {
  const every = listBackups(dir); // newest first
  const beforeDelete = every.filter((b) => FILE.exec(b.name)![2]);
  const all = every.filter((b) => !FILE.exec(b.name)![2]);
  const keep = new Set<string>();
  // The newest backup of each of the newest 7 days…
  const days = new Set<string>();
  for (const b of all) {
    const d = FILE.exec(b.name)![1];
    if (days.has(d) || days.size >= DAILY_KEEP) continue;
    days.add(d);
    keep.add(b.name);
  }
  // …then the newest of each of the 4 weeks before.
  const weeks = new Set<number>();
  for (const b of all) {
    const d = FILE.exec(b.name)![1];
    if (days.has(d)) continue;
    const week = Math.floor(Date.parse(d) / (7 * 864e5));
    if (weeks.has(week) || weeks.size >= WEEKLY_KEEP) continue;
    weeks.add(week);
    keep.add(b.name);
  }
  for (const b of all) if (!keep.has(b.name)) fs.rmSync(b.file, { force: true });
  for (const b of beforeDelete.slice(BEFORE_DELETE_KEEP)) fs.rmSync(b.file, { force: true });
}

/**
 * Copies the (closed) data folder before a new app version opens it. Keeps the last 3 such copies.
 * Called only when the app version changed since the last start.
 */
export function preUpgradeCopy(dataDir: string, dir: string, fromVersion: string): string | null {
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) return null; // first start: nothing to keep
  const target = path.join(dir, `pre-upgrade-${fromVersion}-${stamp()}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(dataDir, target, { recursive: true });
  const old = fs.readdirSync(dir).filter((n) => n.startsWith("pre-upgrade-")).sort().reverse().slice(3);
  for (const n of old) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
  return target;
}

const RESTORE = "restore.json";

/** Notes a backup file to load at the next start. Throws `restore_invalid_file` for anything but a gzip file. */
export function requestRestore(appDir: string, file: string): void {
  let head = Buffer.alloc(0);
  try {
    const fd = fs.openSync(file, "r");
    head = Buffer.alloc(2);
    fs.readSync(fd, head, 0, 2, 0);
    fs.closeSync(fd);
  } catch {
    throw new Error("restore_invalid_file");
  }
  if (head[0] !== 0x1f || head[1] !== 0x8b || !isDataDirTarball(fs.readFileSync(file))) throw new Error("restore_invalid_file");
  fs.writeFileSync(path.join(appDir, RESTORE), JSON.stringify({ file: path.resolve(file) }));
}

/**
 * A PGlite data-dir dump: a gzipped tar whose entries include PG_VERSION. (PGlite itself quietly starts an empty
 * database from a tarball it can't read, so this is checked before anything is replaced.)
 */
export function isDataDirTarball(gz: Buffer): boolean {
  let tar: Buffer;
  try { tar = zlib.gunzipSync(gz); } catch { return false; }
  for (let off = 0; off + 512 <= tar.length; ) {
    const name = tar.subarray(off, off + 100).toString("utf8").replace(/\0.*$/s, "");
    if (!name) break;
    if (/(^|\/)PG_VERSION$/.test(name)) return true;
    const size = parseInt(tar.subarray(off + 124, off + 136).toString("utf8").replace(/\0.*$/s, "").trim() || "0", 8);
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return false;
}

export interface RestoreResult { restored?: string; failed?: string }

/**
 * At the start, before the database opens: loads a requested backup into a fresh data folder.
 * `open` opens (and closes again) a database from the tarball into dataDir, so a broken file is found here.
 */
export async function applyPendingRestore(
  appDir: string, dataDir: string, backupDir: string,
  open: (dataDir: string, tarball: Blob) => Promise<void>, log: (m: string) => void,
): Promise<RestoreResult> {
  const req = path.join(appDir, RESTORE);
  if (!fs.existsSync(req)) return {};
  let file = "";
  try { file = (JSON.parse(fs.readFileSync(req, "utf8")) as { file: string }).file; } catch { /* broken note */ }
  fs.rmSync(req, { force: true }); // first, so a crash here never loops
  if (!file || !fs.existsSync(file)) return { failed: "restore_file_missing" };
  const gz = fs.readFileSync(file);
  if (!isDataDirTarball(gz)) return { failed: "restore_failed" };

  fs.mkdirSync(backupDir, { recursive: true });
  const aside = path.join(backupDir, `before-restore-${stamp()}`);
  const had = fs.existsSync(dataDir);
  if (had) fs.renameSync(dataDir, aside);
  try {
    await open(dataDir, new Blob([gz]));
    log(`restored ${file}; the previous data is in ${had ? aside : "(none)"}`);
    const old = fs.readdirSync(backupDir).filter((n) => n.startsWith("before-restore-")).sort().reverse().slice(2);
    for (const n of old) fs.rmSync(path.join(backupDir, n), { recursive: true, force: true });
    return { restored: path.basename(file) };
  } catch (e) {
    log(`restore of ${file} failed: ${e instanceof Error ? e.message : e}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (had) fs.renameSync(aside, dataDir);
    return { failed: "restore_failed" };
  }
}
