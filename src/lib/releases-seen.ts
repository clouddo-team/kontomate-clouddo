/** Whether this browser has seen the latest release notes (a dot on "What's new" until then). Per browser only. */
import { LATEST_VERSION } from "@/content/releases";

const KEY = "kontomate-release-seen";

export function releasesUnseen(): boolean {
  try {
    return localStorage.getItem(KEY) !== LATEST_VERSION;
  } catch {
    return false;
  }
}

export function markReleasesSeen() {
  try {
    localStorage.setItem(KEY, LATEST_VERSION);
    window.dispatchEvent(new Event("releases-seen"));
  } catch {
    /* storage blocked: the dot just stays */
  }
}
