// src/server/goPlusService.ts
// Server-side GoPlus Security API v1 client implementing official API Key + Secret Key
// SHA-1 Bearer token exchange, EVM + Solana (case-preserving Base58) batch token audits,
// exact decimal-to-percent tax normalization, and strict fail-closed verdicts.

import crypto from 'node:crypto';
import { normalizeTaxToPercent } from '../engine/quantEngine';
import type { SecurityAuditStatus } from '../engine/scanTypes';

const GOPLUS_BASE_URL = 'https://api.gopluslabs.io/api/v1';

export const GOPLUS_CHAIN_MAP: Record<string, string> = {
  '1': '1',
  ethereum: '1',
  eth: '1',
  '56': '56',
  bsc: '56',
  binance: '56',
  '8453': '8453',
  base: '8453',
  '42161': '42161',
  arbitrum: '42161',
  '137': '137',
  polygon: '137',
  '10': '10',
  optimism: '10',
  solana: 'solana',
  sol: 'solana',
};

export interface GoPlusAuditResult {
  contractAddress: string;
  chainId: string;
  auditStatus: SecurityAuditStatus;
  authMode: 'BEARER_TOKEN' | 'PUBLIC_UNAUTHENTICATED';
  isHoneypot: boolean | null;
  buyTaxPct: number | null;
  sellTaxPct: number | null;
  isMintable: boolean | null;
  isOpenSource: boolean | null;
  isProxy: boolean | null;
  cannotSellAll: boolean | null;
  slippageModifiable: boolean | null;
  isBlacklisted: boolean | null;
  ownerAddress: string;
  isRenounced: boolean | null;
  top10HolderPct: number | null;
  securityRiskScore: number; // 0 (safest) to 100 (critical risk / fail-closed)
  safetyScore: number; // 100 - securityRiskScore
  passed: boolean;
  findings: string[];
  httpStatus: number;
  auditedAt: string;
  errorMessage?: string;
}

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
}

let cachedToken: CachedAccessToken | null = null;
let inFlightTokenPromise: Promise<string | null> | null = null;
const AUDIT_CACHE_TTL_MS = 5 * 60_000;
const auditCache = new Map<string, { result: GoPlusAuditResult; expiresAtMs: number }>();

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getGoPlusCredentials(): {
  appKey: string | null;
  appSecret: string | null;
  isConfigured: boolean;
} {
  const appKey = (process.env.GOPLUS_API_KEY || process.env.GOPLUS_APP_KEY || '').trim();
  const appSecret = (process.env.GOPLUS_SECRET_KEY || process.env.GOPLUS_APP_SECRET || '').trim();
  const validKey = appKey.length >= 6 && !appKey.startsWith('MY_GOPLUS');
  const validSecret = appSecret.length >= 6 && !appSecret.startsWith('MY_GOPLUS');
  return {
    appKey: validKey ? appKey : null,
    appSecret: validSecret ? appSecret : null,
    isConfigured: validKey && validSecret,
  };
}

/**
 * Computes the official GoPlus v1 token exchange signature:
 *   sign = sha1(app_key + time + app_secret)
 */
export function buildGoPlusTokenSign(
  appKey: string,
  appSecret: string,
  unixTimeSec: number
): string {
  return crypto
    .createHash('sha1')
    .update(`${appKey}${unixTimeSec}${appSecret}`)
    .digest('hex');
}

export function normalizeContractAddressForChain(
  address: string,
  goPlusChainId: string
): string | null {
  const trimmed = String(address || '').trim();
  if (!trimmed) return null;
  if (goPlusChainId === 'solana') {
    // Solana Base58 mint addresses are strictly case-sensitive!
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) return null;
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(lower)) return null;
  return lower;
}

export function resolveGoPlusChainId(chain: string): string | null {
  const key = String(chain || '').trim().toLowerCase();
  return GOPLUS_CHAIN_MAP[key] || null;
}

/**
 * Exchanges GOPLUS_API_KEY + GOPLUS_SECRET_KEY for a short-lived GoPlus Bearer access_token.
 * Cached in memory until 60 seconds prior to expiry.
 */
export async function getGoPlusBearerToken(): Promise<string | null> {
  const { appKey, appSecret, isConfigured } = getGoPlusCredentials();
  if (!isConfigured || !appKey || !appSecret) return null;

  if (cachedToken && Date.now() < cachedToken.expiresAtMs) {
    return cachedToken.token;
  }

  if (inFlightTokenPromise) return inFlightTokenPromise;

  inFlightTokenPromise = (async () => {
    try {
      const timeSec = Math.floor(Date.now() / 1000);
      const sign = buildGoPlusTokenSign(appKey, appSecret, timeSec);
      const res = await fetch(`${GOPLUS_BASE_URL}/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'GoldenGermHunter-SecurityEngine/3.3',
        },
        body: JSON.stringify({
          app_key: appKey,
          time: timeSec,
          sign,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        return null;
      }

      const json = (await res.json()) as {
        code?: number;
        result?: { access_token?: string; expires_in?: number };
      };

      const accessToken = json?.result?.access_token;
      const expiresInSec = Number(json?.result?.expires_in || 7200);
      if (json?.code === 1 && typeof accessToken === 'string' && accessToken.length > 10) {
        const safeTtlMs = Math.max(60_000, (expiresInSec - 60) * 1000);
        cachedToken = {
          token: accessToken,
          expiresAtMs: Date.now() + safeTtlMs,
        };
        return accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightTokenPromise = null;
    }
  })();

  return inFlightTokenPromise;
}

function parseBoolFlag(val: unknown): boolean | null {
  if (val === true || val === 1 || val === '1' || val === 'true') return true;
  if (val === false || val === 0 || val === '0' || val === 'false') return false;
  return null;
}

function buildFailedAudit(
  contractAddress: string,
  chainId: string,
  authMode: GoPlusAuditResult['authMode'],
  status: 'UNVERIFIED' | 'FAILED',
  httpStatus: number,
  reason: string
): GoPlusAuditResult {
  return {
    contractAddress,
    chainId,
    auditStatus: status,
    authMode,
    isHoneypot: null,
    buyTaxPct: null,
    sellTaxPct: null,
    isMintable: null,
    isOpenSource: null,
    isProxy: null,
    cannotSellAll: null,
    slippageModifiable: null,
    isBlacklisted: null,
    ownerAddress: '',
    isRenounced: null,
    top10HolderPct: null,
    securityRiskScore: 100,
    safetyScore: 0,
    passed: false,
    findings: [`FAIL_CLOSED (${status}): ${reason}`],
    httpStatus,
    auditedAt: new Date().toISOString(),
    errorMessage: reason,
  };
}

/**
 * Pure parser for a single GoPlus EVM or Solana token_security record.
 * Strictly fails closed when critical verification fields are missing.
 */
export function parseGoPlusSecurityEntry(
  rawEntry: Record<string, any> | null | undefined,
  contractAddress: string,
  chainId: string,
  authMode: GoPlusAuditResult['authMode'],
  httpStatus = 200
): GoPlusAuditResult {
  if (!rawEntry || typeof rawEntry !== 'object' || Object.keys(rawEntry).length === 0) {
    return buildFailedAudit(
      contractAddress,
      chainId,
      authMode,
      'UNVERIFIED',
      httpStatus,
      'Token contract not indexed or returned empty record from GoPlus Security API.'
    );
  }

  const findings: string[] = [];
  let risk = 5;

  if (chainId === 'solana') {
    // GoPlus Solana token_security schema uses nested status objects:
    // closable.status, mintable.status, freezable.status, non_transferable, balance_mutable_authority.status, transfer_fee
    const closable = parseBoolFlag(rawEntry?.closable?.status) === true;
    const mintable = parseBoolFlag(rawEntry?.mintable?.status) === true;
    const freezable = parseBoolFlag(rawEntry?.freezable?.status) === true;
    const nonTransferable = parseBoolFlag(rawEntry?.non_transferable) === true;
    const balanceMutable = parseBoolFlag(rawEntry?.balance_mutable_authority?.status) === true;
    const transferHook = Array.isArray(rawEntry?.transfer_hook) && rawEntry.transfer_hook.length > 0;
    const rawFee = rawEntry?.transfer_fee?.current_fee_rate ?? rawEntry?.transfer_fee?.maximum_fee;
    const feePct = normalizeTaxToPercent(rawFee, true) ?? 0;

    // Require at least one recognized Solana security field to consider the record verified
    const hasRecognizedField =
      rawEntry.closable !== undefined ||
      rawEntry.mintable !== undefined ||
      rawEntry.freezable !== undefined ||
      rawEntry.non_transferable !== undefined ||
      rawEntry.holders !== undefined;

    if (!hasRecognizedField) {
      return buildFailedAudit(
        contractAddress,
        chainId,
        authMode,
        'UNVERIFIED',
        httpStatus,
        'GoPlus Solana response lacked verifiable authority/transferability fields.'
      );
    }

    const isHoneypot = nonTransferable || closable || balanceMutable;
    if (nonTransferable) {
      risk += 85;
      findings.push('CRITICAL: Solana SPL token marked non-transferable.');
    }
    if (closable) {
      risk += 60;
      findings.push('CRITICAL: Mint authority can close token accounts.');
    }
    if (balanceMutable) {
      risk += 60;
      findings.push('CRITICAL: Authority can mutate holder balances.');
    }
    if (freezable) {
      risk += 25;
      findings.push('FREEZE RISK: Freeze authority is still active.');
    }
    if (mintable) {
      risk += 20;
      findings.push('MINT RISK: Mint authority is not revoked.');
    }
    if (transferHook) {
      risk += 20;
      findings.push('HOOK RISK: Custom Token-2022 transfer hook attached.');
    }
    if (feePct > 5) {
      risk += 30;
      findings.push(`HIGH TRANSFER FEE: ${feePct.toFixed(1)}% (> 5% ceiling).`);
    }

    let top10HolderPct: number | null = null;
    if (Array.isArray(rawEntry.holders) && rawEntry.holders.length > 0) {
      const sum = rawEntry.holders
        .slice(0, 10)
        .reduce((acc: number, h: any) => acc + (parseFloat(String(h?.percent || '0')) * 100 || 0), 0);
      if (Number.isFinite(sum) && sum > 0) {
        top10HolderPct = Number(Math.min(100, sum).toFixed(2));
      }
    }

    const securityRiskScore = Math.min(100, Math.max(0, Math.round(risk)));
    const safetyScore = 100 - securityRiskScore;
    const passed = !isHoneypot && feePct <= 5 && securityRiskScore < 60;

    return {
      contractAddress,
      chainId,
      auditStatus: 'VERIFIED',
      authMode,
      isHoneypot,
      buyTaxPct: feePct,
      sellTaxPct: feePct,
      isMintable: mintable,
      isOpenSource: true, // SPL standard program
      isProxy: transferHook,
      cannotSellAll: nonTransferable,
      slippageModifiable: false,
      isBlacklisted: freezable,
      ownerAddress: '',
      isRenounced: !mintable && !freezable && !closable,
      top10HolderPct,
      securityRiskScore,
      safetyScore,
      passed,
      findings,
      httpStatus,
      auditedAt: new Date().toISOString(),
    };
  }

  // EVM token_security parsing
  const isHoneypot = parseBoolFlag(rawEntry.is_honeypot);
  const buyTaxPct = normalizeTaxToPercent(rawEntry.buy_tax, true);
  const sellTaxPct = normalizeTaxToPercent(rawEntry.sell_tax, true);
  const isMintable = parseBoolFlag(rawEntry.is_mintable);
  const isOpenSource = parseBoolFlag(rawEntry.is_open_source);
  const isProxy = parseBoolFlag(rawEntry.is_proxy);
  const cannotSellAll = parseBoolFlag(rawEntry.cannot_sell_all);
  const slippageModifiable = parseBoolFlag(rawEntry.slippage_modifiable);
  const isBlacklisted = parseBoolFlag(rawEntry.is_blacklisted);
  const ownerAddress = typeof rawEntry.owner_address === 'string' ? rawEntry.owner_address.trim() : '';
  const isRenounced =
    ownerAddress === '' ||
    ownerAddress === '0x0000000000000000000000000000000000000000' ||
    ownerAddress.toLowerCase() === '0x000000000000000000000000000000000000dead';

  // Fail closed if honeypot status itself was not returned by GoPlus
  if (isHoneypot === null) {
    return buildFailedAudit(
      contractAddress,
      chainId,
      authMode,
      'UNVERIFIED',
      httpStatus,
      'GoPlus EVM response omitted is_honeypot verification field (fail-closed).'
    );
  }

  if (isHoneypot) {
    risk += 85;
    findings.push('CRITICAL: Confirmed honeypot bytecode flagged by GoPlus.');
  }
  if (cannotSellAll === true) {
    risk += 55;
    findings.push('SELL RESTRICTION: Holders cannot sell 100% of balance.');
  }
  if (buyTaxPct === null || sellTaxPct === null) {
    risk += 25;
    findings.push('INCOMPLETE TAX DATA: Buy or sell tax missing from GoPlus feed.');
  } else {
    if (buyTaxPct > 10) {
      risk += 35;
      findings.push(`CRITICAL BUY TAX: ${buyTaxPct.toFixed(1)}% (> 10%).`);
    } else if (buyTaxPct > 5) {
      risk += 18;
      findings.push(`EXCESSIVE BUY TAX: ${buyTaxPct.toFixed(1)}% (> 5% sniper gate).`);
    }
    if (sellTaxPct > 10) {
      risk += 35;
      findings.push(`CRITICAL SELL TAX: ${sellTaxPct.toFixed(1)}% (> 10%).`);
    } else if (sellTaxPct > 5) {
      risk += 18;
      findings.push(`EXCESSIVE SELL TAX: ${sellTaxPct.toFixed(1)}% (> 5% sniper gate).`);
    }
  }
  if (isOpenSource === false) {
    risk += 25;
    findings.push('UNVERIFIED SOURCE: Contract source code not verified on explorer.');
  }
  if (isMintable === true) {
    risk += 18;
    findings.push('MINTABLE SUPPLY: Contract exposes mint capability.');
  }
  if (isProxy === true) {
    risk += 15;
    findings.push('UPGRADEABLE PROXY: Implementation logic can be altered.');
  }
  if (slippageModifiable === true) {
    risk += 18;
    findings.push('DYNAMIC TAX VECTOR: Owner can modify transfer taxes/slippage.');
  }
  if (isBlacklisted === true) {
    risk += 18;
    findings.push('BLACKLIST CAPABILITY: Contract supports address blacklisting.');
  }
  if (!isRenounced) {
    risk += 8;
    findings.push(`ACTIVE OWNER: Ownership not renounced (${ownerAddress.slice(0, 10)}...).`);
  }

  let top10HolderPct: number | null = null;
  if (Array.isArray(rawEntry.holders) && rawEntry.holders.length > 0) {
    const sum = rawEntry.holders
      .slice(0, 10)
      .reduce((acc: number, h: any) => acc + (parseFloat(String(h?.percent || '0')) * 100 || 0), 0);
    if (Number.isFinite(sum) && sum > 0) {
      top10HolderPct = Number(Math.min(100, sum).toFixed(2));
    }
  }

  const securityRiskScore = Math.min(100, Math.max(0, Math.round(risk)));
  const safetyScore = 100 - securityRiskScore;
  const passed =
    !isHoneypot &&
    cannotSellAll !== true &&
    buyTaxPct !== null &&
    sellTaxPct !== null &&
    buyTaxPct <= 5 &&
    sellTaxPct <= 5 &&
    securityRiskScore < 60;

  return {
    contractAddress,
    chainId,
    auditStatus: 'VERIFIED',
    authMode,
    isHoneypot,
    buyTaxPct,
    sellTaxPct,
    isMintable,
    isOpenSource,
    isProxy,
    cannotSellAll,
    slippageModifiable,
    isBlacklisted,
    ownerAddress,
    isRenounced,
    top10HolderPct,
    securityRiskScore,
    safetyScore,
    passed,
    findings,
    httpStatus,
    auditedAt: new Date().toISOString(),
  };
}

/**
 * Audits a batch of contract addresses on one chain (EVM or Solana) using GoPlus API Key + Secret Bearer auth.
 * Preserves case for Solana Base58 addresses and chunks requests to avoid skipping any token.
 */
export async function fetchGoPlusTokenSecurityBatch(
  chain: string,
  rawAddresses: string[]
): Promise<{
  results: Map<string, GoPlusAuditResult>;
  httpStatus: number;
  authMode: GoPlusAuditResult['authMode'];
  errorCount: number;
}> {
  const results = new Map<string, GoPlusAuditResult>();
  const chainId = resolveGoPlusChainId(chain);
  const token = await getGoPlusBearerToken();
  const authMode: GoPlusAuditResult['authMode'] = token ? 'BEARER_TOKEN' : 'PUBLIC_UNAUTHENTICATED';

  if (!chainId) {
    for (const addr of rawAddresses) {
      const key = String(addr || '').trim().toLowerCase();
      results.set(
        key,
        buildFailedAudit(addr, 'unsupported', authMode, 'UNVERIFIED', 400, `Unsupported GoPlus chain: ${chain}`)
      );
    }
    return { results, httpStatus: 400, authMode, errorCount: rawAddresses.length };
  }

  const validPairs: Array<{ lookupKey: string; queryAddr: string }> = [];
  const nowMs = Date.now();
  for (const raw of rawAddresses) {
    const normalized = normalizeContractAddressForChain(raw, chainId);
    const lookupKey = String(raw || '').trim().toLowerCase();
    if (!normalized) {
      results.set(
        lookupKey,
        buildFailedAudit(raw, chainId, authMode, 'FAILED', 400, 'Invalid contract address format.')
      );
      continue;
    }
    const cacheKey = `${chainId}_${lookupKey}`;
    const cached = auditCache.get(cacheKey);
    if (cached && cached.expiresAtMs > nowMs) {
      results.set(lookupKey, cached.result);
      continue;
    }
    if (!validPairs.some((p) => p.lookupKey === lookupKey)) {
      validPairs.push({ lookupKey, queryAddr: normalized });
    }
  }

  let lastStatus = 200;
  let errorCount = 0;
  // Solana endpoint is stricter on multi-address batch sizes than EVM
  const CHUNK_SIZE = chainId === 'solana' ? 5 : 10;

  for (let i = 0; i < validPairs.length; i += CHUNK_SIZE) {
    const chunk = validPairs.slice(i, i + CHUNK_SIZE);
    const queryParam = encodeURIComponent(chunk.map((c) => c.queryAddr).join(','));
    const targetUrl =
      chainId === 'solana'
        ? `${GOPLUS_BASE_URL}/solana/token_security?contract_addresses=${queryParam}`
        : `${GOPLUS_BASE_URL}/token_security/${encodeURIComponent(chainId)}?contract_addresses=${queryParam}`;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'GoldenGermHunter-SecurityEngine/3.3',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      let res = await fetch(targetUrl, {
        headers,
        signal: AbortSignal.timeout(6500),
      });
      let json: {
        code?: number;
        message?: string;
        result?: Record<string, Record<string, any>>;
      } | null = null;

      if (res.status === 429) {
        await sleepMs(400);
        res = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(6500) });
      }
      lastStatus = res.status;

      if (!res.ok) {
        errorCount += chunk.length;
        for (const item of chunk) {
          results.set(
            item.lookupKey,
            buildFailedAudit(
              item.queryAddr,
              chainId,
              authMode,
              'FAILED',
              res.status,
              `GoPlus upstream returned HTTP ${res.status}`
            )
          );
        }
        continue;
      }

      json = (await res.json()) as {
        code?: number;
        message?: string;
        result?: Record<string, Record<string, any>>;
      };

      // Retry once if GoPlus returns soft rate-limit code 4029
      if (json?.code === 4029) {
        await sleepMs(450);
        const retryRes = await fetch(targetUrl, { headers, signal: AbortSignal.timeout(6500) });
        lastStatus = retryRes.status;
        if (retryRes.ok) {
          json = (await retryRes.json()) as {
            code?: number;
            message?: string;
            result?: Record<string, Record<string, any>>;
          };
        }
      }

      if (json?.code !== 1 || !json.result || typeof json.result !== 'object') {
        errorCount += chunk.length;
        for (const item of chunk) {
          results.set(
            item.lookupKey,
            buildFailedAudit(
              item.queryAddr,
              chainId,
              authMode,
              'FAILED',
              res.status,
              `GoPlus returned error code ${json?.code ?? 'unknown'}: ${json?.message || 'Empty result'}`
            )
          );
        }
        continue;
      }

      // Build case-insensitive index of returned result keys while preferring exact match (important for Solana)
      const lowerMap = new Map<string, Record<string, any>>();
      for (const [k, v] of Object.entries(json.result)) {
        lowerMap.set(k.toLowerCase(), v);
      }

      for (const item of chunk) {
        const entry = json.result[item.queryAddr] || lowerMap.get(item.lookupKey) || null;
        const parsed = parseGoPlusSecurityEntry(entry, item.queryAddr, chainId, authMode, res.status);
        if (parsed.auditStatus === 'VERIFIED') {
          auditCache.set(`${chainId}_${item.lookupKey}`, {
            result: parsed,
            expiresAtMs: Date.now() + AUDIT_CACHE_TTL_MS,
          });
        } else {
          errorCount += 1;
        }
        results.set(item.lookupKey, parsed);
      }
    } catch (err: any) {
      errorCount += chunk.length;
      lastStatus = 502;
      const msg = err?.name === 'TimeoutError' ? 'GoPlus request timed out' : String(err?.message || err);
      for (const item of chunk) {
        results.set(
          item.lookupKey,
          buildFailedAudit(item.queryAddr, chainId, authMode, 'FAILED', 502, msg)
        );
      }
    }
  }

  return { results, httpStatus: lastStatus, authMode, errorCount };
}

export async function auditSingleContractGoPlus(
  chain: string,
  address: string
): Promise<GoPlusAuditResult> {
  const lookupKey = String(address || '').trim().toLowerCase();
  const batch = await fetchGoPlusTokenSecurityBatch(chain, [address]);
  return (
    batch.results.get(lookupKey) ||
    buildFailedAudit(
      address,
      resolveGoPlusChainId(chain) || 'unknown',
      batch.authMode,
      'FAILED',
      batch.httpStatus || 502,
      'No GoPlus audit record returned.'
    )
  );
}
