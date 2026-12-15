// A lazy route that survives a deploy: a tab opened before it asks for page files that no longer exist, so the
// import fails. Reload once by itself (the new index.html names the new files); see PageBoundary for the rest.
import { lazy, type ComponentType } from "react";

const RELOADED_AT = "kontomate-chunk-reload";

export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load();
      sessionStorage.removeItem(RELOADED_AT);
      return mod;
    } catch (error) {
      // One automatic reload per 30 s, so a real network failure ends on the error screen, not in a loop.
      const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
      if (Date.now() - last > 30_000) {
        sessionStorage.setItem(RELOADED_AT, String(Date.now()));
        window.location.reload();
        return new Promise<{ default: T }>(() => {}); // the reload replaces the page
      }
      throw error;
    }
  });
}
