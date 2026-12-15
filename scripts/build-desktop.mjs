#!/usr/bin/env node
// Bundles the desktop main process and the local server (TypeScript) into dist-electron/.
//   dist-electron/main.mjs   Electron main (electron/main.ts)
//   dist-electron/serve.mjs  `npm run serve`: the same app without a window (server/standalone.ts)
//   dist-electron/mcp.mjs    the MCP bridge for `npm run serve` setups (server/mcp/cli.ts)
// The SQL files are bundled as text. PGlite stays a normal dependency: it loads its own WebAssembly files.
// Run after `vite build` (the app itself → dist/): `npm run build:desktop` does both.
import { build } from "esbuild";

const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  loader: { ".sql": "text" },
  external: ["electron", "@electric-sql/pglite", "electron-updater"],
  sourcemap: "linked",
  logLevel: "info",
  // ESM output still meets the odd require() in dependencies.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
};

await build({ ...common, entryPoints: { main: "electron/main.ts", serve: "server/standalone.ts", mcp: "server/mcp/cli.ts" }, outdir: "dist-electron", outExtension: { ".js": ".mjs" } });
