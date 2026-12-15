// The server answers errors with a code ("asset_not_found", or "missing_field:name" with a detail) from
// api.fail() in SQL or jsonError()/ApiError in the Pages Functions. The UI shows the translation
// "error.<code>" with {param} = the detail; anything else (e.g. a provider's own message) is shown as-is.
import { tMaybe } from "@/i18n";

export function translateApiError(message: string | null | undefined): string | undefined {
  if (!message) return undefined;
  const m = /^([a-z0-9_]+)(?::(.*))?$/s.exec(message.trim());
  if (!m) return message;
  return tMaybe(`error.${m[1]}`, { param: m[2] ?? "" }) ?? message;
}
