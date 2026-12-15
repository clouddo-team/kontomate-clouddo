/**
 * Demo build only: answers the app's own /api/* fetches in the browser (./backend.ts) instead of the network.
 * Anything else (the app's own assets, PGlite's WebAssembly files) goes through the real fetch.
 */
import { demoDb, handleDemoApi } from "./backend";

type Body = Record<string, unknown>;

async function readBody(body: BodyInit | null | undefined): Promise<Body> {
  if (typeof body === "string") {
    try { return JSON.parse(body) as Body; } catch { return {}; }
  }
  if (body instanceof FormData) {
    // Uploads: the fields, and a file's name only (the demo never reads files).
    return Object.fromEntries([...body.entries()].map(([k, v]) => [k, typeof v === "string" ? v : { name: v.name }]));
  }
  return {};
}

export function installDemoApi() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const [status, data] = await handleDemoApi(method, url.pathname, await readBody(init?.body));
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
  // Start Postgres right away, so it is ready by the time someone presses Log in.
  demoDb().catch((e) => console.error("Demo database failed to start:", e));
}
