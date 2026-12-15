// Regenerates api.messages() in db/kontomate-api.sql — the templates SQL uses for notifications,
// the report title and Telegram replies, in every UI language — and api.help_articles() from db/help-articles.json.
//   db/messages.json              server-only templates { key: { en, bg, de, … } }
//   src/i18n/locales/*.ts         reused: seeded names ("seed.*" → "seed:<Bulgarian DB name>")
//                                 and error codes ("error.*" → "error:<code>", for connection errors)
// Usage: npm run i18n:sql   (then re-run db/kontomate-api.sql on the DB)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LANGS = ["en", "bg", "de", "es", "fr", "it", "pl", "ro"];

const locales = {};
for (const l of LANGS) locales[l] = (await import(pathToFileURL(path.join(root, "src/i18n/locales", `${l}.ts`)).href)).default;

const out = JSON.parse(fs.readFileSync(path.join(root, "db/messages.json"), "utf8"));
for (const [key, byLang] of Object.entries(out)) {
  const missing = LANGS.filter((l) => !byLang[l]);
  if (missing.length) throw new Error(`db/messages.json: "${key}" has no ${missing.join(", ")}`);
}
for (const key of Object.keys(locales.en)) {
  const pick = () => Object.fromEntries(LANGS.map((l) => [l, locales[l][key]]));
  if (key.startsWith("seed.")) out[`seed:${locales.bg[key]}`] = pick();
  else if (key.startsWith("error.")) out[`error:${key.slice(6)}`] = pick();
}

const json = JSON.stringify(out);
if (json.includes("$msg$")) throw new Error("text contains the dollar-quote tag");
const block = `-- BEGIN GENERATED api.messages (scripts/gen-sql-messages.mjs from db/messages.json + src/i18n/locales) --
CREATE OR REPLACE FUNCTION api.messages() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT $msg$${json}$msg$::jsonb $$;
-- END GENERATED api.messages --`;

const file = path.join(root, "db/kontomate-api.sql");
const sql = fs.readFileSync(file, "utf8");
const re = /-- BEGIN GENERATED api\.messages[\s\S]*?-- END GENERATED api\.messages --/;
if (!re.test(sql)) throw new Error("markers not found in db/kontomate-api.sql");
fs.writeFileSync(file, sql.replace(re, () => block)); // function: "$$" in a replacement string would collapse
console.log(`api.messages(): ${Object.keys(out).length} templates × ${LANGS.length} languages`);

// Help articles: [{ slug, tags, text: { en: { title, body }, bg: …, … } }]; English is required, the others fall back to it.
const articles = JSON.parse(fs.readFileSync(path.join(root, "db/help-articles.json"), "utf8"));
for (const a of articles) {
  if (!a.slug || !a.tags || !a.text?.en?.title || !a.text?.en?.body) throw new Error(`db/help-articles.json: "${a.slug}" needs slug, tags and English`);
  for (const l of Object.keys(a.text)) if (!LANGS.includes(l)) throw new Error(`db/help-articles.json: "${a.slug}" has unknown language ${l}`);
}
const missingHelp = articles.flatMap((a) => LANGS.filter((l) => !a.text[l]).map((l) => `${a.slug}/${l}`));
if (missingHelp.length) console.log(`help articles without a translation (English shown): ${missingHelp.join(", ")}`);
const helpJson = JSON.stringify(articles);
if (helpJson.includes("$help$")) throw new Error("help text contains the dollar-quote tag");
const helpBlock = `-- BEGIN GENERATED api.help_articles (scripts/gen-sql-messages.mjs from db/help-articles.json) --
CREATE OR REPLACE FUNCTION api.help_articles() RETURNS TABLE (slug text, lang text, title text, tags text, body text, ord int)
LANGUAGE sql IMMUTABLE AS $$
  SELECT a->>'slug', t.key, t.value->>'title', a->>'tags', t.value->>'body', o::int
  FROM jsonb_array_elements($help$${helpJson}$help$::jsonb) WITH ORDINALITY x(a, o), jsonb_each(a->'text') t
$$;
-- END GENERATED api.help_articles --`;
const sql2 = fs.readFileSync(file, "utf8");
const reHelp = /-- BEGIN GENERATED api\.help_articles[\s\S]*?-- END GENERATED api\.help_articles --/;
if (!reHelp.test(sql2)) throw new Error("help_articles markers not found in db/kontomate-api.sql");
fs.writeFileSync(file, sql2.replace(reHelp, () => helpBlock));
console.log(`api.help_articles(): ${articles.length} articles × ${LANGS.length} languages`);
