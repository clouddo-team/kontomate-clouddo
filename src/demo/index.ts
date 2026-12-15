// Demo build only (__DEMO__, vite --mode demo): loaded by src/main.tsx through a dynamic import that the
// normal build drops, so none of this (nor PGlite and the SQL) ends up in the real app.
export { installDemoApi } from "./install";
export { DemoBanner } from "./DemoBanner";
