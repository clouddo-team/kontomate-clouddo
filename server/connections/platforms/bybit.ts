import type { Env } from "../types";
/**
 * Bybit (read-only API key). Unified Trading + Funding wallets; Bybit's own USD value per coin is kept as the
 * provider value, so a coin without a CoinGecko id still has a value. A key that is not read-only is refused.
 * Docs: https://bybit-exchange.github.io/docs/v5/guide (auth), /v5/user/apikey-info (readOnly).
 */
import { ApiError } from "../errors";
import { hmacSha256Hex } from "../crypto";
import type { SyncBatch, SyncHolding } from "../types";
import { num } from "../types";

const BASE = "https://api.bybit.com";
const RECV = "10000";
const FIAT = new Set(["EUR", "USD", "GBP", "PLN", "TRY", "BRL"]);

export function bybitConfigured(env: Env): boolean {
  return !!(env.BYBIT_API_KEY && env.BYBIT_API_SECRET);
}

async function get<T>(env: Env, path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const ts = String(Date.now());
  const sign = await hmacSha256Hex(env.BYBIT_API_SECRET as string, ts + (env.BYBIT_API_KEY as string) + RECV + query);
  const res = await fetch(`${BASE}${path}${query ? `?${query}` : ""}`, {
    headers: { "User-Agent": "KontoMate (+https://kontomate.com)", Accept: "application/json",
      "X-BAPI-API-KEY": env.BYBIT_API_KEY as string, "X-BAPI-SIGN": sign, "X-BAPI-TIMESTAMP": ts, "X-BAPI-RECV-WINDOW": RECV },
  });
  if (res.status === 429 || res.status === 403) throw new ApiError(res.status === 429 ? "exchange_rate_limited" : `Bybit: HTTP 403 (${path})`, 502);
  const data = (await res.json().catch(() => null)) as { retCode?: number; retMsg?: string; result?: T } | null;
  if (!data) throw new ApiError(`Bybit: HTTP ${res.status} (${path})`, 502);
  if (data.retCode !== 0) throw new ApiError(`Bybit: ${data.retMsg || data.retCode}`, data.retCode === 10003 || data.retCode === 10004 ? 400 : 502);
  return data.result as T;
}

interface Coin { coin: string; walletBalance?: string; equity?: string; usdValue?: string; transferBalance?: string }

export async function fetchBybit(env: Env): Promise<SyncBatch> {
  const info = await get<{ readOnly?: number }>(env, "/v5/user/query-api");
  if (info.readOnly !== 1) throw new ApiError("exchange_key_rights:Bybit", 400);

  const qty = new Map<string, { amount: number; usd: number | null }>();
  const add = (coin: string, amount: number, usd: number | null) => {
    if (!amount) return;
    const cur = qty.get(coin.toUpperCase()) ?? { amount: 0, usd: 0 };
    qty.set(coin.toUpperCase(), { amount: cur.amount + amount, usd: usd === null || cur.usd === null ? null : cur.usd + usd });
  };
  const unified = await get<{ list?: { coin?: Coin[] }[] }>(env, "/v5/account/wallet-balance", { accountType: "UNIFIED" });
  for (const c of unified.list?.[0]?.coin ?? []) add(c.coin, num(c.walletBalance ?? c.equity), c.usdValue ? num(c.usdValue) : null);
  // Funding wallet: optional (some keys / regions have none).
  try {
    const fund = await get<{ balance?: Coin[] }>(env, "/v5/asset/transfer/query-account-coins-balance", { accountType: "FUND" });
    for (const c of fund.balance ?? []) add(c.coin, num(c.walletBalance), null);
  } catch (e) {
    console.warn("Bybit funding wallet:", e);
  }

  const holdings: SyncHolding[] = [];
  for (const [coin, { amount, usd }] of qty) {
    if (amount <= 0 || (usd !== null && usd < 0.5)) continue; // dust
    const fiat = FIAT.has(coin);
    holdings.push({
      asset: { symbol: coin, name: coin, asset_class: fiat ? "cash" : "crypto", currency: fiat ? coin : "USD", price_source: fiat ? "provider" : "coingecko" },
      quantity: amount,
      provider_price: fiat ? 1 : usd !== null ? usd / amount : null,
      provider_price_currency: fiat ? coin : usd !== null ? "USD" : null,
      provider_value: fiat ? amount : usd,
      provider_value_currency: fiat ? coin : usd !== null ? "USD" : null,
    });
  }
  return {
    provider: "bybit",
    connection: { external_id: "default", name: "Bybit", institution: "Bybit" },
    accounts: [{ external_id: "wallet", name: "Bybit", kind: "exchange", currency: "USD", holdings, replace_holdings: true }],
  };
}
