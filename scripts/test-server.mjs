#!/usr/bin/env node
// npm run test:server: bundles each server/test/*.test.ts (as the desktop build does) and runs it with Node.
// No network, no AI key: the AI is a scripted fake.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outdir = path.join(root, "node_modules", ".cache", "kontomate-tests");
const tests = fs.readdirSync(path.join(root, "server", "test")).filter((f) => f.endsWith(".test.ts"));
let failed = 0;
for (const t of tests) {
  const out = path.join(outdir, t.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [path.join(root, "server", "test", t)], outfile: out, bundle: true, platform: "node", format: "esm", target: "node20",
    loader: { ".sql": "text" }, external: ["electron", "@electric-sql/pglite"], logLevel: "error",
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  });
  console.log(`\n# ${t}`);
  const r = spawnSync(process.execPath, [out], { stdio: "inherit", cwd: root });
  if (r.status !== 0) failed += 1;
}
process.exit(failed ? 1 : 0);
