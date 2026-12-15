import type { Env } from "../types";
/**
 * Binance (read-only API key). Spot + Simple Earn + Funding wallets, valued with
 * Binance's own USDT prices. A key that can trade, withdraw or transfer is refused.
 */
import { ApiError } from "../errors";
import { hmacSha256Hex } from "../crypto";
import type { SyncBatch, SyncHolding } from "../types";
import { num } from "../types";

// Binance answers 403 when its firewall (WAF) blocks a request, usually for ~5 minutes and per IP. Cloudflare
// sends from shared IPs, so a signed call tries Binance's other API hosts before giving up; public market data
// comes from data-api.binance.vision, which doesn't count against the account.
const HOSTS = ["https://api.binance.com", "https://api-gcp.binance.com", "https://api1.binance.com", "https://api2.binance.com", "https://api3.binance.com", "https://api4.binance.com"];
const MARKET_HOSTS = ["https://data-api.binance.vision", ...HOSTS];
const HEADERS = { "User-Agent": "KontoMate (+https://kontomate.com)", Accept: "application/json" };
const STABLE = new Set(["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "DAI", "USDP"]);
const FIAT = new Set(["EUR", "USD", "GBP", "BGN", "TRY", "PLN", "RON"]);

export function binanceConfigured(env: Env): boolean {
  return !!(env.BINANCE_API_KEY && env.BINANCE_API_SECRET);
}

/**
 * One Binance call over its hosts: a firewall block (403), a server error or a network failure moves on to the
 * next host; too many requests (429 / 418) stops at once; Binance's own error (JSON "msg") is returned as is.
 */
async function call<T>(hosts: string[], path: string, init: () => Promise<RequestInit & { query?: string }>): Promise<T> {
  let last = "";
  for (const host of hosts) {
    const { query, ...req } = await init(); // signed calls need a fresh timestamp and signature per try
    let res: Response;
    try {
      res = await fetch(`${host}${path}${query ? `?${query}` : ""}`, req);
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
      continue;
    }
    if (res.status === 429 || res.status === 418) throw new ApiError("binance_rate_limited", 502);
    const data = (await res.json().catch(() => null)) as (T & { msg?: string; code?: number }) | null;
    if (res.ok && data !== null) return data;
    if (data?.msg) throw new ApiError(`Binance: ${data.msg}`, 502);
    last = `HTTP ${res.status}`;
    if (res.status === 403 || res.status >= 500) continue;
    break;
  }
  console.warn(`Binance ${path}: ${last}`);
  throw new ApiError(last.startsWith("HTTP 403") ? `binance_blocked:${path}` : `Binance: ${last} (${path})`, 502);
}

async function signed<T>(env: Env, path: string, method: "GET" | "POST" = "GET", params: Record<string, string> = {}): Promise<T> {
  return call<T>(HOSTS, path, async () => {
    const qs = new URLSearchParams({ ...params, recvWindow: "10000", timestamp: String(Date.now()) });
    qs.set("signature", await hmacSha256Hex(env.BINANCE_API_SECRET as string, qs.toString()));
    return { method, query: qs.toString(), headers: { ...HEADERS, "X-MBX-APIKEY": env.BINANCE_API_KEY as string } };
  });
}

async function publicGet<T>(path: string): Promise<T> {
  const [p, q] = path.split("?");
  return call<T>(MARKET_HOSTS, p, async () => ({ query: q, headers: HEADERS }));
}

interface Restrictions {
  enableReading?: boolean;
  enableWithdrawals?: boolean;
  enableInternalTransfer?: boolean;
  enableSpotAndMarginTrading?: boolean;
  enableMargin?: boolean;
  enableFutures?: boolean;
  enableVanillaOptions?: boolean;
  permitsUniversalTransfer?: boolean;
}

/** Throws unless the key is read-only. */
export async function assertReadOnlyKey(env: Env): Promise<void> {
  const r = await signed<Restrictions>(env, "/sapi/v1/account/apiRestrictions");
  const risky = (["enableWithdrawals", "enableInternalTransfer", "enableSpotAndMarginTrading", "enableMargin", "enableFutures",
    "enableVanillaOptions", "permitsUniversalTransfer"] as const).filter((k) => r[k]);
  if (risky.length) {
    throw new ApiError(`binance_key_rights:${risky.join(", ")}`, 400);
  }
}

const clean = (asset: string) => (asset.startsWith("LD") && asset.length > 3 ? asset.slice(2) : asset);

export async function fetchBinance(env: Env): Promise<SyncBatch> {
  await assertReadOnlyKey(env);

  const qty = new Map<string, number>();
  const add = (asset: string, amount: number) => {
    if (!amount) return;
    const a = clean(asset.toUpperCase());
    qty.set(a, (qty.get(a) ?? 0) + amount);
  };

  const account = await signed<{ balances: { asset: string; free: string; locked: string }[] }>(env, "/api/v3/account", "GET", { omitZeroBalances: "true" });
  for (const b of account.balances ?? []) add(b.asset, num(b.free) + num(b.locked));

  // Earn / funding are optional: a key without those permissions still syncs spot.
  const optional = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); } catch (e) { console.warn("Binance optional endpoint:", e); return null; }
  };
  const flexible = await optional(() => signed<{ rows: { asset: string; totalAmount: string }[] }>(env, "/sapi/v1/simple-earn/flexible/position", "GET", { size: "100" }));
  for (const r of flexible?.rows ?? []) add(r.asset, num(r.totalAmount));
  const locked = await optional(() => signed<{ rows: { asset: string; amount: string }[] }>(env, "/sapi/v1/simple-earn/locked/position", "GET", { size: "100" }));
  for (const r of locked?.rows ?? []) add(r.asset, num(r.amount));
  const funding = await optional(() => signed<{ asset: string; free: string; locked: string; freeze: string }[]>(env, "/sapi/v1/asset/get-funding-asset", "POST"));
  for (const f of funding ?? []) add(f.asset, num(f.free) + num(f.locked) + num(f.freeze));

  // Prices in USDT (≈ USD) for every held coin that has a USDT pair.
  const all = await publicGet<{ symbol: string; price: string }[]>("/api/v3/ticker/price");
  const priceMap = new Map(all.map((p) => [p.symbol, num(p.price)]));
  const pairs = [...qty.keys()].map((a) => `${a}USDT`).filter((s) => priceMap.has(s));
  const change = new Map<string, number>();
  if (pairs.length) {
    // Only symbols known to exist are requested — one unknown symbol fails the whole call.
    const stats = await publicGet<{ symbol: string; priceChangePercent: string }[]>(
      `/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`,
    ).catch(() => [] as { symbol: string; priceChangePercent: string }[]);
    for (const s of stats) change.set(s.symbol, num(s.priceChangePercent));
  }

  const holdings: SyncHolding[] = [];
  const prices: NonNullable<SyncBatch["prices"]> = [];
  for (const [asset, amount] of qty) {
    if (amount <= 0) continue;
    let price: number | null = null;
    let currency = "USD";
    if (STABLE.has(asset)) price = 1;
    else if (FIAT.has(asset)) { price = 1; currency = asset; }
    else if (priceMap.has(`${asset}USDT`)) price = priceMap.get(`${asset}USDT`)!;
    const value = price === null ? null : amount * price;
    if (value !== null && value < 0.5) continue; // dust
    holdings.push({
      asset: { symbol: asset, name: asset, asset_class: FIAT.has(asset) ? "cash" : "crypto", currency, price_source: "binance" },
      quantity: amount,
      provider_price: price,
      provider_price_currency: price === null ? null : currency,
    });
    if (price !== null && !FIAT.has(asset)) {
      prices.push({ symbol: asset, asset_class: "crypto", price, currency, change_24h_pct: change.get(`${asset}USDT`) ?? null });
    }
  }

  return {
    provider: "binance",
    connection: { external_id: "default", name: "Binance", institution: "Binance" },
    accounts: [{ external_id: "wallet", name: "Binance", kind: "exchange", currency: "USD", holdings, replace_holdings: true }],
    prices,
  };
}
