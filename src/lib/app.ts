// App identity: the only place to rename when you create a client app from this template.
// (index.html has its own <title> — rename it there too.)
export const APP_NAME = "KontoMate";
// Subtitle and tagline are translated: t("app.subtitle"), t("app.tagline").

// Public places (the app has no server of its own: feedback and help happen there).
export const WEBSITE_URL = "https://kontomate.com";
export const REPO_URL = "https://github.com/hadesflow-ai/kontomate";
export const ISSUES_URL = `${REPO_URL}/issues`;
/** The website's download page (installers for Windows, macOS and Linux). */
export const DOWNLOAD_URL = `${WEBSITE_URL}/download/`;

/** The website's feedback form, filled in with the app version and OS only (nothing else leaves the app). */
export function feedbackUrl(): string {
  const ua = navigator.userAgent;
  const os = /Windows/i.test(ua) ? "win" : /Mac OS X|Macintosh/i.test(ua) ? "mac" : /Linux/i.test(ua) ? "linux" : "";
  return `${WEBSITE_URL}/feedback/?v=${encodeURIComponent(__APP_VERSION__)}${os ? `&os=${os}` : ""}`;
}
