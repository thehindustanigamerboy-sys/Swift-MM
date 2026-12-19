import { useEffect, useState } from 'react';
import {
  COIN_USD_PRICES,
  subscribeLiveCoinPrices,
  updateLiveCoinPrices,
  type CoinId,
} from '../shared/coins';

const REFRESH_INTERVAL_MS = 45_000;
let lastFetchedAt = 0;
let inflight: Promise<Record<CoinId, number>> | null = null;

export async function refreshLiveCoinPrices(
  force = false
): Promise<Record<CoinId, number>> {
  const now = Date.now();
  if (!force && lastFetchedAt > 0 && now - lastFetchedAt < REFRESH_INTERVAL_MS) {
    return { ...COIN_USD_PRICES };
  }
  if (!inflight) {
    inflight = (async () => {
      try {
        const res = await fetch('/api/prices', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            prices?: Partial<Record<CoinId, number>>;
            live?: boolean;
          };
          if (data?.prices) {
            updateLiveCoinPrices(data.prices);
            if (data.live) {
              lastFetchedAt = Date.now();
            }
          }
        }
      } catch {
        // Keep current prices on transient network errors
      }
      return { ...COIN_USD_PRICES };
    })().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

export async function ensureLiveCoinPrices(): Promise<Record<CoinId, number>> {
  return refreshLiveCoinPrices(lastFetchedAt === 0);
}

export function useLiveCoinPrices(): Record<CoinId, number> {
  const [prices, setPrices] = useState<Record<CoinId, number>>(() => ({
    ...COIN_USD_PRICES,
  }));

  useEffect(() => {
    const sync = () => setPrices({ ...COIN_USD_PRICES });
    const unsub = subscribeLiveCoinPrices(sync);
    void refreshLiveCoinPrices();
    const timer = window.setInterval(() => {
      void refreshLiveCoinPrices(true);
    }, REFRESH_INTERVAL_MS);

    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  return prices;
}
