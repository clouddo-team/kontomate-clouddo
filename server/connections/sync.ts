/**
 * Sync the user's bank consents (Enable Banking) and platforms (their own read-only keys) into the database through
 * api.internal('sync.store'). Run by the Sync button (POST /api/connections) and by the scheduler (server/jobs.ts).
 * One failing bank or platform never stops the others: its connection is marked 'error' (or 'expired' for a dead
 * bank consent). Ported from the hosted app's functions/api/_sync.ts.
 */
import type { Db } from "../db";
import {
  BANK_RATE_LIMIT_HOURS, enableBankingConfigured, fetchBankAccount, isBankRateLimited, isDeadSession, isUnknownAccount,
  type DirectionStats, type PsuContext,
} from "./enablebanking";
import { binanceConfigured, fetchBinance } from "./platforms/binance";
import { trading212Configured, fetchTrading212 } from "./platforms/trading212";
import { ibkrConfigured, fetchIbkr } from "./platforms/ibkr";
import { krakenConfigured, fetchKraken } from "./platforms/kraken";
import { coinbaseConfigured, fetchCoinbase } from "./platforms/coinbase";
import { bybitConfigured, fetchBybit } from "./platforms/bybit";
import { etoroConfigured, fetchEtoro } from "./platforms/etoro";
import type { Env, SyncBatch } from "./types";

export type PlatformProvider = "binance" | "trading212" | "ibkr" | "kraken" | "coinbase" | "bybit" | "etoro";
export const PLATFORM_PROVIDERS: PlatformProvider[] = ["binance", "trading212", "ibkr", "kraken", "coinbase", "bybit", "etoro"];
export type Provider = "enable_banking" | "binance" | "trading212" | "ibkr" | "kraken" | "coinbase" | "bybit" | "etoro";
export const PROVIDERS: Provider[] = ["enable_banking", "binance", "trading212", "ibkr", "kraken", "coinbase", "bybit", "etoro"];

/** Which providers have the user's keys (Env from keys.ts). */
export function configuredProviders(env: Env): Record<Provider, boolean> {
  return {
    enable_banking: enableBankingConfigured(env),
    binance: binanceConfigured(env),
    trading212: trading212Configured(env),
    ibkr: ibkrConfigured(env),
    kraken: krakenConfigured(env),
    coinbase: coinbaseConfigured(env),
    bybit: bybitConfigured(env),
    etoro: etoroConfigured(env),
  };
}

/** Each platform's display name and reader; saving a key runs the same reader to check it. */
export const PLATFORM_READERS: Record<PlatformProvider, { name: string; fetch: (env: Env) => Promise<SyncBatch> }> = {
  binance: { name: "Binance", fetch: fetchBinance },
  trading212: { name: "Trading 212", fetch: fetchTrading212 },
  ibkr: { name: "Interactive Brokers", fetch: fetchIbkr },
  kraken: { name: "Kraken", fetch: fetchKraken },
  coinbase: { name: "Coinbase", fetch: fetchCoinbase },
  bybit: { name: "Bybit", fetch: fetchBybit },
  etoro: { name: "eToro", fetch: fetchEtoro },
};

export interface SyncResult {
  provider: Provider;
  name: string;
  ok: boolean;
  error?: string;
  /** Bank accounts the bank does not share with KontoMate: hidden and no longer fetched. */
  skipped?: string[];
  /** Per bank account: how money in / out was told apart (see _enablebanking.ts direction()). */
  directions?: Record<string, DirectionStats>;
  stored?: Record<string, unknown>;
}

export interface BankSession {
  id: number;
  session_id: string;
  name: string;
  institution: string | null;
  country: string | null;
  consent_expires_at: string | null;
  retry_after?: string | null; // the bank's limit for unattended reads was hit: background syncs wait until then
  accounts: { uid: string; name: string; currency: string; iban?: string | null; last_booked: string | null; synced_before?: boolean }[];
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

async function store(db: Db, batch: SyncBatch) {
  return (await db.internal("sync.store", batch as unknown as Record<string, unknown>)) as Record<string, unknown>;
}

async function markError(db: Db, provider: Provider, externalId: string, error: unknown, expired = false, retryAfterHours = 0) {
  const message = error instanceof Error ? error.message : String(error);
  try {
    await db.internal("sync.error", { provider, external_id: externalId, error: message, expired, retry_after_hours: retryAfterHours });
  } catch (e) {
    console.error("sync.error failed:", e instanceof Error ? e.message : e);
  }
  return message;
}

/** Legal names a bank puts as the "payee" of its own card lines and fees. */
const BANK_SELF_NAMES: Record<string, string[]> = {
  postbank: ["Eurobank Bulgaria AD", "Eurobank Bulgaria", "Юробанк България АД"],
};
const selfNames = (institution: string | null, name: string) =>
  [institution, name, ...(BANK_SELF_NAMES[(institution || name).toLowerCase()] ?? [])].filter((n): n is string => !!n);

/** Sync one bank consent (all its accounts). */
export async function syncBankSession(db: Db, env: Env, s: BankSession, daysBack: number, psu?: PsuContext): Promise<SyncResult> {
  const name = s.institution || s.name;
  if (s.consent_expires_at && new Date(s.consent_expires_at) < new Date()) {
    const error = await markError(db, "enable_banking", s.session_id, "bank_access_expired", true);
    return { provider: "enable_banking", name, ok: false, error };
  }
  // A background read after the bank's daily limit was hit: wait (Enable Banking: retry after 6 hours). With
  // the user present (PSU headers) the limit doesn't apply, so the Sync button always tries.
  if (!psu && s.retry_after && new Date(s.retry_after) > new Date()) {
    return { provider: "enable_banking", name, ok: false, error: "eb_bank_rate_limited" };
  }
  try {
    const accounts = [];
    const unknown: typeof s.accounts = [];
    // Read fine before, "unknown" now: the bank refused this time (Postbank answers so once its few reads a
    // day are used). Not hidden, data kept, retried at the next sync.
    const refused: typeof s.accounts = [];
    const directions: Record<string, DirectionStats> = {};
    let failure: { account: string; error: unknown } | null = null;
    const txRefused: string[] = [];
    // Every account hidden (by the user, or unshared): nothing to read, and nothing to report as "not shared".
    if (!s.accounts.length) throw new Error("eb_no_accounts");
    for (const a of s.accounts) {
      // Incremental: a few days before the last booked transaction (late bookings), else daysBack.
      const from = a.last_booked
        ? new Date(new Date(a.last_booked).getTime() - 5 * 864e5)
        : new Date(Date.now() - daysBack * 864e5);
      try {
        const { direction_stats, transactions_refused, ...fetched } = await fetchBankAccount(env, a, isoDate(from), psu);
        if (transactions_refused) txRefused.push(a.name + (a.iban ? ` …${a.iban.slice(-4)}` : ""));
        directions[a.name + (a.iban ? ` …${a.iban.slice(-4)}` : "")] = direction_stats;
        accounts.push(fetched);
      } catch (error) {
        const status = (error as { upstreamStatus?: number }).upstreamStatus;
        // The consent is gone, the bank's limit is reached, or the app itself was refused: stop for this bank.
        if (isDeadSession(error) || isBankRateLimited(error) || status === 401 || status === 403) throw error;
        if (isUnknownAccount(error)) (a.synced_before ? refused : unknown).push(a);
        else failure ??= { account: a.name, error };
      }
    }
    if (!accounts.length) {
      if (failure) throw failure.error;
      // Every account refused: temporary if they were read before; otherwise the bank doesn't share them.
      throw new Error(refused.length ? "eb_bank_unavailable" : "eb_accounts_not_shared");
    }
    const stored = await store(db, {
      provider: "enable_banking",
      connection: { external_id: s.session_id, name: s.name, institution: s.institution, country: s.country, consent_expires_at: s.consent_expires_at },
      accounts,
      hidden_accounts: unknown.map((a) => a.uid),
      ignore_counterparties: selfNames(s.institution, s.name),
    });
    const skipped = unknown.map((a) => a.name);
    if (txRefused.length && !refused.length && !failure) {
      const error = await markError(db, "enable_banking", s.session_id, `eb_transactions_not_shared:${txRefused.join(", ")}`);
      return { provider: "enable_banking", name, ok: false, error, stored, skipped, directions };
    }
    if (refused.length && !failure) {
      const error = await markError(db, "enable_banking", s.session_id, "eb_bank_unavailable");
      return { provider: "enable_banking", name, ok: false, error, stored, skipped, directions };
    }
    if (failure) {
      const message = failure.error instanceof Error ? failure.error.message : String(failure.error);
      const error = await markError(db, "enable_banking", s.session_id, `${failure.account}: ${message}`);
      return { provider: "enable_banking", name, ok: false, error, stored, skipped, directions };
    }
    return { provider: "enable_banking", name, ok: true, stored, skipped, directions };
  } catch (error) {
    if (isBankRateLimited(error)) {
      const msg = await markError(db, "enable_banking", s.session_id, "eb_bank_rate_limited", false, BANK_RATE_LIMIT_HOURS);
      return { provider: "enable_banking", name, ok: false, error: msg };
    }
    // Only Enable Banking's session codes mean the consent is over. Another 401/403 (for example a problem with
    // the app's own key) is an error to fix, not a reason to ask every user to reconnect their bank.
    const msg = await markError(db, "enable_banking", s.session_id, error, isDeadSession(error));
    return { provider: "enable_banking", name, ok: false, error: msg };
  }
}

/** connectionId: one bank only (its id in connections), e.g. the Sync button on a bank's card. */
export async function runSync(db: Db, userEnv: Env, only?: Provider | null, psu?: PsuContext, connectionId?: number | null): Promise<SyncResult[]> {
  const configured = configuredProviders(userEnv);
  const results: SyncResult[] = [];
  if (connectionId) only = "enable_banking";
  const want = (p: Provider) => configured[p] && (!only || only === p);

  if (want("enable_banking")) {
    const sessions = (await db.internal("connections.bank_sessions", connectionId ? { id: connectionId } : {})) as { items: BankSession[]; days_back?: number };
    for (const s of sessions.items ?? []) {
      results.push(await syncBankSession(db, userEnv, s, sessions.days_back ?? 90, psu));
    }
  }

  for (const [provider, { name, fetch: read }] of Object.entries(PLATFORM_READERS) as [PlatformProvider, (typeof PLATFORM_READERS)[PlatformProvider]][]) {
    if (!want(provider)) continue;
    try {
      const stored = await store(db, await read(userEnv));
      results.push({ provider, name, ok: true, stored });
    } catch (error) {
      results.push({ provider, name, ok: false, error: await markError(db, provider, "default", error) });
    }
  }
  return results;
}
