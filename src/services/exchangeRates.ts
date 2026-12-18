import { getDatabase } from '../db/client';
import { getDefaultRatesPerEur, RatesPerEurMap } from '../domain/currency';
import { CurrencyCode, isCurrencyCode } from '../domain/types';

const CACHE_SETTING_KEY = 'exchange_rates_cache_v1';
const REFRESH_TTL_MS = 24 * 60 * 60 * 1000;
const NETWORK_TIMEOUT_MS = 4000;
const FRANKFURTER_URL = 'https://api.frankfurter.app/latest?from=EUR';

export interface ExchangeRatesCache {
  updatedAt: number;
  source: 'bundled' | 'frankfurter';
  rates: Record<CurrencyCode, number>;
}

let memoryCache: ExchangeRatesCache | null = null;
let inflightRefresh: Promise<ExchangeRatesCache> | null = null;

function mergeWithFallback(partial: RatesPerEurMap): Record<CurrencyCode, number> {
  const merged = getDefaultRatesPerEur();
  for (const [code, rate] of Object.entries(partial)) {
    if (isCurrencyCode(code) && typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
      merged[code] = rate;
    }
  }
  merged.EUR = 1;
  return merged;
}

function parseCachedPayload(raw: string | null): ExchangeRatesCache | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.updatedAt !== 'number' || typeof obj.rates !== 'object' || obj.rates === null) {
      return null;
    }
    const cleanRates: RatesPerEurMap = {};
    for (const [k, v] of Object.entries(obj.rates as Record<string, unknown>)) {
      if (isCurrencyCode(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        cleanRates[k] = v;
      }
    }
    return {
      updatedAt: obj.updatedAt,
      source: obj.source === 'frankfurter' ? 'frankfurter' : 'bundled',
      rates: mergeWithFallback(cleanRates),
    };
  } catch {
    return null;
  }
}

/**
 * Loads the locally cached exchange rates (falling back instantaneously to bundled offline rates).
 */
export async function getExchangeRatesSnapshot(): Promise<ExchangeRatesCache> {
  if (memoryCache) {
    return memoryCache;
  }
  try {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?;',
      [CACHE_SETTING_KEY],
    );
    const parsed = parseCachedPayload(row?.value ?? null);
    if (parsed) {
      memoryCache = parsed;
      return parsed;
    }
  } catch {
    // Fallback cleanly to bundled rates if DB is unavailable
  }

  const fallback: ExchangeRatesCache = {
    updatedAt: 0,
    source: 'bundled',
    rates: getDefaultRatesPerEur(),
  };
  memoryCache = fallback;
  return fallback;
}

/**
 * Silently refreshes EUR-based rates from Frankfurter (ECB) when stale (>24h).
 * Never throws: returns the best available local rates if offline or timed out.
 */
export async function refreshExchangeRatesIfStale(force = false): Promise<ExchangeRatesCache> {
  const current = await getExchangeRatesSnapshot();
  const isFresh =
    !force &&
    current.source === 'frankfurter' &&
    Date.now() - current.updatedAt < REFRESH_TTL_MS;

  if (isFresh) {
    return current;
  }

  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);

    try {
      const response = await fetch(FRANKFURTER_URL, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) {
        return current;
      }
      const data = (await response.json()) as unknown;
      if (
        typeof data !== 'object' ||
        data === null ||
        typeof (data as Record<string, unknown>).rates !== 'object' ||
        (data as Record<string, unknown>).rates === null
      ) {
        return current;
      }

      const rawRates = (data as { rates: Record<string, unknown> }).rates;
      const incoming: RatesPerEurMap = {};
      for (const [k, v] of Object.entries(rawRates)) {
        if (isCurrencyCode(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
          incoming[k] = v;
        }
      }

      const updated: ExchangeRatesCache = {
        updatedAt: Date.now(),
        source: 'frankfurter',
        rates: mergeWithFallback(incoming),
      };
      memoryCache = updated;

      try {
        const db = await getDatabase();
        await db.runAsync(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;',
          [CACHE_SETTING_KEY, JSON.stringify(updated)],
        );
      } catch {
        // Ignore persistence error; memory cache is updated
      }

      return updated;
    } catch {
      return current;
    } finally {
      clearTimeout(timer);
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}
