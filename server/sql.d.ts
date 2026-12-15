// SQL files are bundled as text (esbuild loader "text", scripts/build-desktop.mjs).
declare module "*.sql" {
  const text: string;
  export default text;
}
