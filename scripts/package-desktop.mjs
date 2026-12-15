#!/usr/bin/env node
// npm run package [-- <electron-builder args>]: builds the app, fills release/app with what the installed app needs,
// and runs electron-builder (electron-builder.config.cjs). Installers land in release/out.
//   npm run package                       this computer's system, no upload
//   npm run package -- --publish always   CI: uploads to a draft GitHub release (needs GH_TOKEN)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const RUNTIME = ["@electric-sql/pglite", "electron-updater"];

run("npm", ["run", "build:desktop"]);

const stage = path.join(root, "release", "app");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const d of ["dist", "dist-electron"]) fs.cpSync(path.join(root, d), path.join(stage, d), { recursive: true });
const all = { ...pkg.dependencies, ...pkg.devDependencies };
fs.writeFileSync(path.join(stage, "package.json"), JSON.stringify({
  name: "kontomate",
  productName: "KontoMate",
  version: pkg.version,
  description: pkg.description,
  author: "HadesFlow",
  license: "MIT",
  homepage: "https://kontomate.com",
  type: pkg.type,
  main: pkg.main,
  dependencies: Object.fromEntries(RUNTIME.map((n) => [n, all[n]])),
}, null, 2));
run("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", "--no-package-lock"], stage);

run("npx", ["electron-builder", "--config", "electron-builder.config.cjs", ...process.argv.slice(2)]);
