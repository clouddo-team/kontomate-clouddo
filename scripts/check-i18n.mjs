// Checks src/i18n/locales/*.ts against en.ts: same keys (TypeScript also checks this), the same
// {placeholders} and plural variables, valid plural blocks with an "other" form, and no key left
// identical to English in a language where that is suspicious (long texts only).
// Usage: npm run test:i18n
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n/locales");
const load = async (l) => (await import(pathToFileURL(path.join(dir, `${l}.ts`)).href)).default;
const en = await load("en");
const langs = fs.readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "en.ts").map((f) => f.slice(0, -3));

const vars = (s) => [...new Set([...s.matchAll(/\{(\w+)(?:, plural,|\})/g)].map((m) => m[1]))].sort().join(",");
const pluralOk = (s) => [...s.matchAll(/\{(\w+), plural,((?:[^{}]|\{[^{}]*\})*)\}/g)].every((m) => /(^|\s)other\s*\{/.test(m[2]));
const opened = (s) => (s.match(/\{/g) || []).length === (s.match(/\}/g) || []).length;

let problems = 0;
const report = (msg) => { problems++; console.log("✗", msg); };
for (const l of langs) {
  const dict = await load(l);
  for (const k of Object.keys(en)) {
    const v = dict[k];
    if (typeof v !== "string") { report(`${l}: missing ${k}`); continue; }
    if (vars(v) !== vars(en[k])) report(`${l} ${k}: placeholders ${vars(v)} ≠ ${vars(en[k])}`);
    if (!opened(v)) report(`${l} ${k}: unbalanced braces`);
    if (v.includes(", plural,") && !pluralOk(v)) report(`${l} ${k}: plural without an "other" form`);
    if (l !== "bg" && v === en[k] && en[k].length > 30 && !en[k].includes(", plural,") && !/[A-Z_]{6,}|→/.test(en[k])) report(`${l} ${k}: same as English`);
  }
  for (const k of Object.keys(dict)) if (!(k in en)) report(`${l}: unknown key ${k}`);
}
console.log(problems ? `\n${problems} problem(s)` : `i18n OK: ${langs.length + 1} languages × ${Object.keys(en).length} keys`);
process.exit(problems ? 1 : 0);
