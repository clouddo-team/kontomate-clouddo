/**
 * Demo build only (vite.config.ts aliases node:fs, node:path, node:crypto and node:zlib here). The shared server routes
 * import them for backups, the app lock and keys, which the demo never gives the routes: calling one is a bug.
 */
const fail = () => { throw new Error("not_available"); };
const stub: Record<string, unknown> = new Proxy({}, { get: (_t, k) => (k === "default" ? stub : k === "__esModule" ? true : fail) });
export default stub;
export const createPrivateKey = fail;
