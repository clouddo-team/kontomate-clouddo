import type { Env } from "./types";
/**
 * Enable Banking (PSD2 account information) — https://enablebanking.com/docs/api/reference/
 *
 * Every call carries a short-lived RS256 JWT signed with the application's private key
 * (kid = application id). Flow:
 *   1. POST /auth      → URL where the user approves access in their bank
 *   2. bank redirects  → <redirect_url>?code=…&state=…
 *   3. POST /sessions  → session_id + the accounts the user shared
 *   4. GET  /accounts/{uid}/balances | /transactions  (until the consent expires)
 */
import { ApiError } from "./errors";
import { signJwtRs256 } from "./crypto";
import type { SyncAccount, SyncTransaction } from "./types";
import { num } from "./types";

const BASE = "https://api.enablebanking.com";

export function enableBankingConfigured(env: Env): boolean {
  return !!(env.ENABLE_BANKING_APP_ID && env.ENABLE_BANKING_PRIVATE_KEY);
}

async function token(env: Env): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signJwtRs256(
    env.ENABLE_BANKING_PRIVATE_KEY as string,
    { kid: env.ENABLE_BANKING_APP_ID },
    { iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 },
  );
}

/**
 * PSU headers mark the user as present: real-time data and no 4-per-day PSD2 limit. Enable Banking wants all
 * of them (a read the user started) or none (a background read); a partial set is refused
 * (PSU_HEADER_NOT_PROVIDED), so without both values none is sent.
 */
export interface PsuContext {
  ip?: string | null;
  userAgent?: string | null;
}

/** An Enable Banking error: the HTTP status and the text error code (`error` in their ErrorResponse). */
type EbError = ApiError & { upstreamStatus?: number; upstreamCode?: string };

const upstreamCode = (error: unknown) => (error as EbError | null)?.upstreamCode ?? "";

/** The consent itself is over: expired, revoked by the user at the bank, closed, or unknown to Enable Banking. */
const DEAD_SESSION = new Set(["EXPIRED_SESSION", "REVOKED_SESSION", "CLOSED_SESSION", "SESSION_DOES_NOT_EXIST"]);
export function isDeadSession(error: unknown): boolean {
  return DEAD_SESSION.has(upstreamCode(error));
}

/**
 * The bank's limit for reads without the user present (usually 4 a day) is used up. It can't be avoided;
 * Enable Banking advises trying again after 6 hours.
 */
export const BANK_RATE_LIMIT_HOURS = 6;
export function isBankRateLimited(error: unknown): boolean {
  return upstreamCode(error) === "ASPSP_RATE_LIMIT_EXCEEDED" || (error as EbError | null)?.upstreamStatus === 429;
}

async function eb<T>(env: Env, path: string, init: RequestInit = {}, psu?: PsuContext): Promise<T> {
  if (!enableBankingConfigured(env)) throw new ApiError("eb_not_configured", 503);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await token(env)}`);
  if (init.body) headers.set("Content-Type", "application/json");
  if (psu?.ip && psu.userAgent) {
    headers.set("Psu-Ip-Address", psu.ip);
    headers.set("Psu-User-Agent", psu.userAgent.slice(0, 200));
  }
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text for the error
  }
  if (!res.ok) {
    const d = data as { message?: string; error?: string; detail?: unknown } | null;
    const msg = d?.message || d?.error || text.slice(0, 200) || `HTTP ${res.status}`;
    const err = new ApiError(`Enable Banking: ${msg}`, 502) as EbError;
    err.upstreamStatus = res.status;
    if (typeof d?.error === "string" && /^[A-Z_]{3,60}$/.test(d.error)) err.upstreamCode = d.error;
    throw err;
  }
  return data as T;
}

/**
 * The bank does not serve this account through the consent: PSD2 RESOURCE_UNKNOWN ("The addressed
 * resource is unknown relative to the TPP"). Typical for an account the bank lists but that was not
 * linked to the application (restricted mode), or a card/deposit account without AIS.
 */
export function isUnknownAccount(error: unknown): boolean {
  if (isDeadSession(error)) return false; // SESSION_DOES_NOT_EXIST is a 404 too, but the whole consent is gone
  const status = (error as EbError).upstreamStatus;
  const message = error instanceof Error ? error.message : String(error);
  return status === 404 || ["ASPSP_ACCOUNT_NOT_ACCESSIBLE", "ACCOUNT_DOES_NOT_EXIST"].includes(upstreamCode(error))
    || /RESOURCE_UNKNOWN|ACCOUNT_NOT_ACCESSIBLE|unknown relative to the TPP/i.test(message);
}

export interface Aspsp {
  name: string;
  country: string;
  logo?: string;
  bic?: string;
  beta?: boolean;
  maximum_consent_validity?: number; // seconds
  psu_types?: string[];
}

export async function listAspsps(env: Env, country: string): Promise<Aspsp[]> {
  const data = await eb<{ aspsps: Aspsp[] }>(env, `/aspsps?country=${encodeURIComponent(country)}&psu_type=personal&service=AIS`);
  return data.aspsps ?? [];
}

export async function startAuth(
  env: Env,
  opts: { aspspName: string; country: string; redirectUrl: string; state: string; validUntil: Date; language?: string },
): Promise<{ url: string }> {
  return eb<{ url: string }>(env, "/auth", {
    method: "POST",
    body: JSON.stringify({
      access: { valid_until: opts.validUntil.toISOString() },
      aspsp: { name: opts.aspspName, country: opts.country },
      state: opts.state,
      redirect_url: opts.redirectUrl,
      psu_type: "personal",
      language: opts.language || "en",
    }),
  });
}

export interface EbAccount {
  uid: string;
  name?: string | null;
  product?: string | null;
  details?: string | null;
  currency?: string | null;
  cash_account_type?: string | null;
  account_id?: { iban?: string | null } | null;
}

export interface EbSession {
  session_id: string;
  accounts: EbAccount[];
  aspsp: { name: string; country: string };
  access: { valid_until: string };
}

export function createSession(env: Env, code: string): Promise<EbSession> {
  return eb<EbSession>(env, "/sessions", { method: "POST", body: JSON.stringify({ code }) });
}

/**
 * Closes a consent at Enable Banking (the bank stops sharing data). True when it is closed now or was already
 * over (expired, revoked, closed, unknown); false when closing failed (network, Enable Banking or the bank
 * down), so the caller can say so instead of claiming the bank access is gone (security audit, 04.11.2026).
 */
export async function deleteSession(env: Env, sessionId: string): Promise<boolean> {
  try {
    await eb(env, `/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    return true;
  } catch (error) {
    if (isDeadSession(error) || (error as EbError).upstreamStatus === 404) return true;
    console.warn("Enable Banking delete session failed:", error);
    return false;
  }
}

/** Closes every consent in the list; the ones that failed (empty when all are closed). */
export async function closeSessions(env: Env, sessionIds: string[]): Promise<string[]> {
  const failed: string[] = [];
  for (const id of sessionIds) if (!(await deleteSession(env, id))) failed.push(id);
  return failed;
}

interface EbBalance {
  balance_amount: { amount: string; currency: string };
  balance_type: string;
  reference_date?: string | null;
}

// Preferred balance types: interim available → closing available → interim booked → closing booked → expected.
const BALANCE_ORDER = ["ITAV", "CLAV", "ITBD", "CLBD", "XPCD", "OPAV", "OPBD"];

async function balance(env: Env, uid: string, psu?: PsuContext): Promise<SyncAccount["balance"]> {
  const data = await eb<{ balances: EbBalance[] }>(env, `/accounts/${encodeURIComponent(uid)}/balances`, {}, psu);
  const list = data.balances ?? [];
  if (!list.length) return null;
  const pick = [...list].sort((a, b) => {
    const ia = BALANCE_ORDER.indexOf(a.balance_type), ib = BALANCE_ORDER.indexOf(b.balance_type);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  })[0];
  return { amount: num(pick.balance_amount.amount), currency: pick.balance_amount.currency };
}

interface EbTransaction {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator?: "CRDT" | "DBIT" | string;
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  creditor_account?: { iban?: string | null } | null;
  debtor_account?: { iban?: string | null } | null;
  remittance_information?: string[] | null;
  note?: string | null;
}

async function stableId(parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return "h-" + Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** How each transaction's direction was decided, and the debit/credit flags the bank sent (no personal data). */
export interface DirectionStats { by_iban: number; by_sign: number; by_indicator: number; unknown: number; indicators: Record<string, number> }

const normIban = (s?: string | null) => (s ?? "").replace(/\s/g, "").toUpperCase();

/**
 * Money out or in. Some banks (Postbank BG) send every amount positive and no usable debit/credit flag, so:
 * our IBAN as payer or payee first, then a negative amount, then the flag in any spelling; else money in.
 */
export function direction(t: EbTransaction, ownIban: string | null | undefined, stats: DirectionStats): "debit" | "credit" {
  const own = normIban(ownIban);
  const flag = (t.credit_debit_indicator ?? "").toString().trim().toUpperCase();
  stats.indicators[flag || "(none)"] = (stats.indicators[flag || "(none)"] ?? 0) + 1;
  if (own && normIban(t.debtor_account?.iban) === own) { stats.by_iban++; return "debit"; }
  if (own && normIban(t.creditor_account?.iban) === own) { stats.by_iban++; return "credit"; }
  if (num(t.transaction_amount.amount) < 0) { stats.by_sign++; return "debit"; }
  if (["DBIT", "DEBIT", "DBT", "D"].includes(flag)) { stats.by_indicator++; return "debit"; }
  if (["CRDT", "CREDIT", "CRD", "C"].includes(flag)) { stats.by_indicator++; return "credit"; }
  stats.unknown++;
  return "credit";
}

async function transactions(env: Env, uid: string, dateFrom: string, psu?: PsuContext, ownIban?: string | null, stats?: DirectionStats): Promise<SyncTransaction[]> {
  const st = stats ?? { by_iban: 0, by_sign: 0, by_indicator: 0, unknown: 0, indicators: {} };
  const out: SyncTransaction[] = [];
  let key: string | null = null;
  for (let page = 0; page < 20; page++) {
    const qs = new URLSearchParams({ date_from: dateFrom });
    if (key) qs.set("continuation_key", key);
    const data: { transactions: EbTransaction[]; continuation_key?: string | null } = await eb(
      env, `/accounts/${encodeURIComponent(uid)}/transactions?${qs}`, {}, psu,
    );
    for (const t of data.transactions ?? []) {
      const debit = direction(t, ownIban, st) === "debit";
      const amount = Math.abs(num(t.transaction_amount.amount)) * (debit ? -1 : 1);
      const date = t.booking_date || t.value_date || t.transaction_date;
      if (!date) continue;
      const description = (t.remittance_information ?? []).filter(Boolean).join(" ").trim() || t.note || null;
      const counterparty = (debit ? t.creditor?.name : t.debtor?.name) || null;
      const pending = t.status === "PDNG";
      // Banks without ids get a content hash, so re-fetching doesn't duplicate rows.
      const id = t.transaction_id || t.entry_reference ||
        (await stableId([date, String(amount), description ?? "", counterparty ?? "", pending ? "p" : "b"]));
      out.push({
        external_id: id,
        booked_at: date.slice(0, 10),
        amount,
        currency: t.transaction_amount.currency,
        description: description?.slice(0, 500) ?? null,
        counterparty: counterparty?.slice(0, 200) ?? null,
        is_pending: pending,
      });
    }
    key = data.continuation_key || null;
    if (!key) break;
  }
  return uniqueIds(out);
}

/**
 * One id per transaction within a fetch (the DB stores a batch in one statement and refuses a repeated id):
 * an exact repeat (page overlap) is dropped, a pending and a booked row with the same id keep the booked one,
 * and a different transaction under a reused id — or a second identical one without a bank id (two equal
 * payments on one day) — gets "#2", "#3"… in the bank's order, so a re-fetch gives the same ids.
 */
export function uniqueIds(list: SyncTransaction[]): SyncTransaction[] {
  const byId = new Map<string, SyncTransaction[]>();
  const out: SyncTransaction[] = [];
  const sig = (t: SyncTransaction) => [t.booked_at, t.amount, t.description ?? "", t.counterparty ?? ""].join("|");
  for (const t of list) {
    const same = byId.get(t.external_id);
    if (!same) { byId.set(t.external_id, [t]); out.push(t); continue; }
    const twin = same.find((s) => sig(s) === sig(t));
    if (twin && twin.is_pending === t.is_pending && !t.external_id.startsWith("h-")) continue; // page overlap
    if (twin && twin.is_pending !== t.is_pending) {
      if (twin.is_pending && !t.is_pending) out[out.indexOf(twin)] = { ...t };
      continue;
    }
    same.push(t);
    out.push({ ...t, external_id: `${t.external_id}#${same.length}` });
  }
  return out;
}

export function accountName(a: EbAccount): string {
  return a.name || a.product || a.details || a.account_id?.iban || "Account";
}

/** Balance + transactions for one bank account, shaped for sync.store. */
export async function fetchBankAccount(
  env: Env,
  account: { uid: string; name: string; currency: string; iban?: string | null },
  dateFrom: string,
  psu?: PsuContext,
): Promise<SyncAccount & { direction_stats: DirectionStats; transactions_refused: boolean }> {
  const stats: DirectionStats = { by_iban: 0, by_sign: 0, by_indicator: 0, unknown: 0, indicators: {} };
  // The balance and the transactions are separate permissions at some banks (Postbank: "Наличност" and
  // "Трансакции" per account on the consent screen). Balance shared, transactions not: keep the balance.
  let refused = false;
  const [bal, txs] = await Promise.all([
    balance(env, account.uid, psu),
    transactions(env, account.uid, dateFrom, psu, account.iban, stats).catch((error) => {
      if (!isUnknownAccount(error)) throw error;
      refused = true;
      return undefined;
    }),
  ]);
  return {
    external_id: account.uid,
    name: account.name,
    kind: "bank",
    currency: bal?.currency || account.currency || "EUR",
    iban: account.iban ?? null,
    balance: bal,
    transactions: txs,
    direction_stats: stats,
    transactions_refused: refused,
  };
}
