/**
 * User-adjustable unit-price filter. It is a filter the user switches on and tunes,
 * not a selection criterion baked into scoring. Off by default.
 *
 * Settings are validated on load and on save. Invalid stored values fall back to the default
 * rather than silently applying an unexpected bound.
 */

export interface PriceFilterSettings {
  enabled: boolean;
  /** Upper bound on token unit price, USD. Applied only when enabled. */
  maxPriceUsd: number;
}

export const DEFAULT_PRICE_FILTER: PriceFilterSettings = { enabled: false, maxPriceUsd: 1 };

export const PRICE_FILTER_BOUNDS = { min: 0.000001, max: 1000 } as const;

export const PRICE_FILTER_STORAGE_KEY = 'germ.priceFilter.v1';

export type ValidationResult =
  | { ok: true; value: PriceFilterSettings }
  | { ok: false; reason: string };

export function validatePriceFilter(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, reason: 'settings must be an object' };
  }
  const o = input as Record<string, unknown>;
  if (typeof o.enabled !== 'boolean') {
    return { ok: false, reason: 'enabled must be a boolean' };
  }
  if (typeof o.maxPriceUsd !== 'number' || !Number.isFinite(o.maxPriceUsd)) {
    return { ok: false, reason: 'maxPriceUsd must be a finite number' };
  }
  if (o.maxPriceUsd < PRICE_FILTER_BOUNDS.min || o.maxPriceUsd > PRICE_FILTER_BOUNDS.max) {
    return {
      ok: false,
      reason: `maxPriceUsd must be between ${PRICE_FILTER_BOUNDS.min} and ${PRICE_FILTER_BOUNDS.max}`,
    };
  }
  return { ok: true, value: { enabled: o.enabled, maxPriceUsd: o.maxPriceUsd } };
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Loads settings. Any missing or invalid stored value yields the default. */
export function loadPriceFilter(store: KeyValueStore): PriceFilterSettings {
  const raw = store.getItem(PRICE_FILTER_STORAGE_KEY);
  if (raw === null) return { ...DEFAULT_PRICE_FILTER };
  try {
    const parsed = JSON.parse(raw) as unknown;
    const v = validatePriceFilter(parsed);
    return v.ok ? v.value : { ...DEFAULT_PRICE_FILTER };
  } catch {
    return { ...DEFAULT_PRICE_FILTER };
  }
}

/** Validates then saves. Invalid input is rejected and nothing is written. */
export function savePriceFilter(store: KeyValueStore, input: unknown): ValidationResult {
  const v = validatePriceFilter(input);
  if (v.ok) store.setItem(PRICE_FILTER_STORAGE_KEY, JSON.stringify(v.value));
  return v;
}

export interface PriceFilterDecision {
  pass: boolean;
  reason: string;
}

/**
 * Applies the filter to a unit price. A non-positive or non-finite price always fails,
 * regardless of the filter, because such a price cannot be evaluated.
 */
export function applyPriceFilter(priceUsd: number | null, settings: PriceFilterSettings): PriceFilterDecision {
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    return { pass: false, reason: 'INVALID_PRICE' };
  }
  if (!settings.enabled) return { pass: true, reason: 'FILTER_OFF' };
  if (priceUsd > settings.maxPriceUsd) {
    return { pass: false, reason: `PRICE_ABOVE_FILTER_${settings.maxPriceUsd}` };
  }
  return { pass: true, reason: 'WITHIN_FILTER' };
}
