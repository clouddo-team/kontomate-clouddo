/**
 * `npm run serve`: KontoMate without the desktop window, for running it from source or on a home server you
 * reach through an SSH tunnel. Open the printed link in a browser on the same computer.
 *
 *   KONTOMATE_DIR   where the data lives (default: ~/.kontomate)
 *   KONTOMATE_PORT  fixed port (default: 8765)
 *   KONTOMATE_DEV_ORIGIN  development only: the Vite dev server allowed to call the API (npm run dev)
 */
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startApp } from "./app";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = process.env.KONTOMATE_DIR || path.join(os.homedir(), ".kontomate");
const port = Number(process.env.KONTOMATE_PORT || 8765);

const app = await startApp({
  appDir,
  staticDir: path.resolve(here, "..", "dist"),
  version: process.env.npm_package_version || "dev",
  port,
  devOrigin: process.env.KONTOMATE_DEV_ORIGIN || undefined,
  mcp: { command: process.execPath, args: [path.join(here, "mcp.mjs"), "--data", appDir] },
});
console.log(`\nOpen KontoMate: ${app.server.openUrl}\n(data: ${appDir})\n`);

let quitting = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    if (quitting) return;
    quitting = true;
    await app.close();
    process.exit(0);
  });
}
