import { COIN_USD_PRICES, type CoinId } from '../src/shared/coins.ts';

export interface LivePricesResult {
  prices: Record<CoinId, number>;
  updatedAt: number;
  live: boolean;
}

const CACHE_TTL_MS = 45_000;

let cachedResult: LivePricesResult | null = null;
let inflightPromise: Promise<LivePricesResult> | null = null;

async function fetchJson(url: string, timeoutMs = 5000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromBinance(): Promise<Partial<Record<CoinId, number>>> {
  const url =
    'https://data-api.binance.vision/api/v3/ticker/price?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22,%22LTCUSDT%22%5D';
  const data = (await fetchJson(url)) as Array<{ symbol?: string; price?: string }>;
  if (!Array.isArray(data)) throw new Error('Invalid Binance payload');

  const out: Partial<Record<CoinId, number>> = {};
  for (const row of data) {
    const val = Number(row?.price);
    if (!Number.isFinite(val) || val <= 0) continue;
    if (row.symbol === 'BTCUSDT') out.BTC = val;
    if (row.symbol === 'ETHUSDT') out.ETH = val;
    if (row.symbol === 'SOLUSDT') out.SOL = val;
    if (row.symbol === 'LTCUSDT') out.LTC = val;
  }
  if (!out.BTC || !out.ETH || !out.SOL || !out.LTC) {
    throw new Error('Incomplete Binance prices');
  }
  return out;
}

async function fetchFromCoinGecko(): Promise<Partial<Record<CoinId, number>>> {
  const url =
    'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,litecoin&vs_currencies=usd';
  const data = (await fetchJson(url)) as Record<string, { usd?: number }>;
  const out: Partial<Record<CoinId, number>> = {
    BTC: Number(data?.bitcoin?.usd),
    ETH: Number(data?.ethereum?.usd),
    SOL: Number(data?.solana?.usd),
    LTC: Number(data?.litecoin?.usd),
  };
  if (
    !Number.isFinite(out.BTC) ||
    !Number.isFinite(out.ETH) ||
    !Number.isFinite(out.SOL) ||
    !Number.isFinite(out.LTC)
  ) {
    throw new Error('Incomplete CoinGecko prices');
  }
  return out;
}

async function fetchFromCoinbase(): Promise<Partial<Record<CoinId, number>>> {
  const pairs: Array<{ coin: CoinId; pair: string }> = [
    { coin: 'BTC', pair: 'BTC-USD' },
    { coin: 'ETH', pair: 'ETH-USD' },
    { coin: 'SOL', pair: 'SOL-USD' },
    { coin: 'LTC', pair: 'LTC-USD' },
  ];
  const results = await Promise.all(
    pairs.map(async ({ coin, pair }) => {
      const data = (await fetchJson(
        `https://api.coinbase.com/v2/prices/${pair}/spot`
      )) as { data?: { amount?: string } };
      const val = Number(data?.data?.amount);
      if (!Number.isFinite(val) || val <= 0) {
        throw new Error(`Invalid Coinbase price for ${pair}`);
      }
      return [coin, val] as const;
    })
  );
  return Object.fromEntries(results) as Partial<Record<CoinId, number>>;
}

async function loadFreshPrices(): Promise<LivePricesResult> {
  const providers = [fetchFromBinance, fetchFromCoinGecko, fetchFromCoinbase];
  for (const fetchFn of providers) {
    try {
      const partial = await fetchFn();
      const base = cachedResult?.prices ?? COIN_USD_PRICES;
      const merged: Record<CoinId, number> = {
        BTC: partial.BTC ?? base.BTC,
        ETH: partial.ETH ?? base.ETH,
        SOL: partial.SOL ?? base.SOL,
        LTC: partial.LTC ?? base.LTC,
        USDT_BEP20: 1,
        USDT_POLYGON: 1,
      };
      const result: LivePricesResult = {
        prices: merged,
        updatedAt: Date.now(),
        live: true,
      };
      cachedResult = result;
      return result;
    } catch {
      // Try next live price provider
    }
  }

  if (cachedResult) {
    return { ...cachedResult, live: true };
  }

  return {
    prices: { ...COIN_USD_PRICES },
    updatedAt: Date.now(),
    live: false,
  };
}

export async function fetchLiveCoinPrices(force = false): Promise<LivePricesResult> {
  const now = Date.now();
  if (!force && cachedResult && now - cachedResult.updatedAt < CACHE_TTL_MS) {
    return cachedResult;
  }
  if (!inflightPromise) {
    inflightPromise = loadFreshPrices().finally(() => {
      inflightPromise = null;
    });
  }
  return inflightPromise;
}
