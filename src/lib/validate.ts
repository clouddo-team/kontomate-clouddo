// Inline checks for form fields. Each returns the translated error text, or
// undefined when the value is fine; an empty field is fine here (a required field keeps Save disabled
// on its own). The same limits are enforced on the server by api.check_* in db/kontomate-api.sql,
// with the same error codes.
import { tMaybe } from "@/i18n";

export const MAX_AMOUNT = 1e12;
export const MIN_DATE = "1900-01-01";
export const MAX_DATE = "2100-12-31";
export const MAX_ODOMETER = 9_999_999;

const msg = (code: string, param?: string | number) => tMaybe(`error.${code}`, { param: String(param ?? "") }) ?? code;

/** A number typed by the user ("12,5" or "12.5"); NaN when it isn't one. */
export function parseNum(v: string): number {
  const s = v.trim().replace(",", ".");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
  return Number(s);
}

/** An amount: a number up to 1e12 either way; negative only with `negative`, zero not with `positive`. */
export function amountError(v: string, opts: { negative?: boolean; positive?: boolean } = {}): string | undefined {
  if (!v.trim()) return undefined;
  const n = parseNum(v);
  if (!Number.isFinite(n) || Math.abs(n) > MAX_AMOUNT) return msg("invalid_amount");
  if (n < 0 && !opts.negative) return msg("negative_amount");
  if (n === 0 && opts.positive) return msg("positive_number");
  return undefined;
}

/** A quantity (units, grams): more than 0 and at most 1e12. */
export function quantityError(v: string): string | undefined {
  if (!v.trim()) return undefined;
  const n = parseNum(v);
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT ? undefined : msg("invalid_quantity");
}

/** A percentage: more than 0 and at most `max`. */
export function percentError(v: string, max = 100): string | undefined {
  if (!v.trim()) return undefined;
  const n = parseNum(v);
  return Number.isFinite(n) && n > 0 && n <= max ? undefined : msg("invalid_percent", max);
}

/** A YYYY-MM-DD date (what <input type="date"> gives) between 1900 and 2100, or narrower with min/max. */
export function dateError(v: string, opts: { min?: string; max?: string } = {}): string | undefined {
  if (!v) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  const real = /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  return real && v >= (opts.min ?? MIN_DATE) && v <= (opts.max ?? MAX_DATE) ? undefined : msg("invalid_date");
}

/** A whole number between min and max (a day of the month, an odometer), with the error code to show. */
export function intError(v: string, min: number, max: number, code: string): string | undefined {
  if (!v.trim()) return undefined;
  const n = Number(v.trim());
  return /^\d+$/.test(v.trim()) && n >= min && n <= max ? undefined : msg(code);
}

/** aria props that tie an input to the error <Field> renders under it (id-error). */
export const invalidProps = (id: string, error: string | undefined) => ({
  "aria-invalid": !!error,
  "aria-describedby": error ? `${id}-error` : undefined,
});
