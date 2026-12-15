# Database

KontoMate keeps everything in **PGlite**: real Postgres compiled to WebAssembly, stored in the app's data folder. There is no database server to install.

| File | What |
|---|---|
| [`base-schema.sql`](base-schema.sql) | `users` and a few shared base tables |
| [`kontomate-schema.sql`](kontomate-schema.sql) | Tables, views and seed data: categories (stored in Bulgarian, translated in the UI by `displayName()`), gold, silver, BTC, ETH, default alerts, the manual cash accounts |
| [`kontomate-api.sql`](kontomate-api.sql) | Schema `api`: `api.finance(method, params)` → `api.f_*` (what the app calls), `api.internal(...)` → `api.i_*` (only the local server), `api.job_*()` (the scheduler), helpers |
| [`messages.json`](messages.json) | Texts the database writes (notifications, reports), in 8 languages |
| [`help-articles.json`](help-articles.json) | The in-app help, in 8 languages |

All three SQL files are **idempotent**. `server/db.ts` runs them at every start, so a new version of the app upgrades the database at its next start. Before that, the app takes a backup.

## Rules

- **Never add a destructive change** (drop or rename a column, change a type) without a guard that makes it a no-op the second time. The files run at every start.
- **Validate every input** with `api.fail('<code>')` or `api.fail('<code>:' || param)`. The app translates the code (`error.<code>` in `src/i18n/locales/*.ts`), so add that key in every locale.
- **Text the database writes** (notifications, report titles) uses `api.tpl(key, params)` in the user's `language` setting. Templates are in `messages.json`. After editing it, or the `seed.*` / `error.*` keys in the locales, run `npm run i18n:sql`.
- **A new per-user table** goes into `api.user_tables()` (it gets `user_id` and row-level security). `npm run test:sql` fails otherwise.
- **Run `npm run test:sql`** after every SQL change. It loads every file twice into an in-memory PGlite and calls the API.
