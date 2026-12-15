import type { Env } from "../types";
/**
 * Kraken (read-only API key: "Query Funds"). Balances of every wallet; prices come from CoinGecko through the
 * Price Updater (the coins are priced like any other), so no Kraken pair mapping is needed.
 * Kraken has no endpoint that lists a key's permissions, so the read-only check validates an empty order:
 * a key allowed to trade is refused. Docs: https://docs.kraken.com/api/docs/guides/spot-rest-auth
 */
import { ApiError } from "../errors";
import type { SyncBatch, SyncHolding } from "../types";
import { num } from "../types";

const BASE = "https://api.kraken.com";
const HEADERS = { "User-Agent": "KontoMate (+https://kontomate.com)", Accept: "application/json" };
const FIAT = new Set(["EUR", "USD", "GBP", "CHF", "CAD", "AUD", "JPY", "PLN"]);
// Kraken's legacy asset codes; staked / earn balances carry a suffix (DOT.S, ETH2.S, USD.HOLD, SOL.F…).
const CODES: Record<string, string> = {
  XXBT: "BTC", XBT: "BTC", XETH: "ETH", ETH2: "ETH", XXRP: "XRP", XXLM: "XLM", XLTC: "LTC", XETC: "ETC", XXMR: "XMR",
  XZEC: "ZEC", XXDG: "DOGE", XDG: "DOGE", XMLN: "MLN", XREP: "REP", ZEUR: "EUR", ZUSD: "USD", ZGBP: "GBP", ZCAD: "CAD",
  ZJPY: "JPY", ZAUD: "AUD", ZCHF: "CHF",
};

export function krakenConfigured(env: Env): boolean {
  return !!(env.KRAKEN_API_KEY && env.KRAKEN_API_SECRET);
}

/** "XXBT", "XBT.F", "ETH2.S", "USD.HOLD" → BTC, BTC, ETH, USD */
export function krakenAsset(code: string): string {
  const base = code.toUpperCase().split(".")[0];
  return CODES[base] ?? base;
}

const b64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function krakenSign(secret: string, path: string, nonce: string, body: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce + body));
  const msg = new Uint8Array([...new TextEncoder().encode(path), ...new Uint8Array(hash)]);
  const key = await crypto.subtle.importKey("raw", unb64(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, msg));
}

let lastNonce = 0;

async function priv<T>(env: Env, method: string, params: Record<string, string> = {}): Promise<{ result?: T; error: string[] }> {
  const path = `/0/private/${method}`;
  // Strictly increasing, also for two calls in the same millisecond.
  lastNonce = Math.max(lastNonce + 1, Date.now() * 1000);
  const nonce = String(lastNonce);
  const body = new URLSearchParams({ nonce, ...params }).toString();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded", "API-Key": env.KRAKEN_API_KEY as string,
      "API-Sign": await krakenSign(env.KRAKEN_API_SECRET as string, path, nonce, body) },
    body,
  });
  if (res.status === 429) throw new ApiError("exchange_rate_limited", 502);
  const data = (await res.json().catch(() => null)) as { result?: T; error?: string[] } | null;
  if (!data) throw new ApiError(`Kraken: HTTP ${res.status}`, 502);
  return { result: data.result, error: data.error ?? [] };
}

/**
 * Throws unless the key is read-only. Two probes, each must be refused for lack of permission:
 *   - validating an empty order (AddOrder validate=true): no trading rights;
 *   - fee information for a withdrawal (WithdrawInfo, which needs "Withdraw Funds"): no withdrawal rights.
 *     It only returns fee information and moves nothing; the withdrawal key name can't exist on any account.
 * Any other answer (success or a different error) means the key has the right, so it is refused.
 */
async function assertReadOnlyKey(env: Env): Promise<void> {
  const denied = (r: { error: string[] }) => r.error.some((e) => /Permission denied/i.test(e));
  const order = await priv(env, "AddOrder", { validate: "true" });
  if (!denied(order)) throw new ApiError("exchange_key_rights:Kraken", 400);
  const withdraw = await priv(env, "WithdrawInfo", { asset: "XBT", key: "kontomate-read-only-check", amount: "0.0001" });
  if (!denied(withdraw)) throw new ApiError("exchange_key_rights:Kraken", 400);
}

export async function fetchKraken(env: Env): Promise<SyncBatch> {
  const bal = await priv<Record<string, string>>(env, "Balance");
  if (bal.error.length) throw new ApiError(`Kraken: ${bal.error.join(", ")}`, /Invalid key|Invalid signature|nonce/i.test(bal.error.join()) ? 400 : 502);
  await assertReadOnlyKey(env);

  const qty = new Map<string, number>();
  for (const [code, amount] of Object.entries(bal.result ?? {})) {
    const a = krakenAsset(code);
    qty.set(a, (qty.get(a) ?? 0) + num(amount));
  }
  const holdings: SyncHolding[] = [];
  for (const [asset, amount] of qty) {
    if (amount <= 0) continue;
    const fiat = FIAT.has(asset);
    holdings.push({
      asset: { symbol: asset, name: asset, asset_class: fiat ? "cash" : "crypto", currency: fiat ? asset : "USD", price_source: fiat ? "provider" : "coingecko" },
      quantity: amount,
      provider_price: fiat ? 1 : null,
      provider_price_currency: fiat ? asset : null,
    });
  }
  return {
    provider: "kraken",
    connection: { external_id: "default", name: "Kraken", institution: "Kraken" },
    accounts: [{ external_id: "wallet", name: "Kraken", kind: "exchange", currency: "USD", holdings, replace_holdings: true }],
  };
}
