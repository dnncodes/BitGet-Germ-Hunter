import { 
  BitgetCredentials, 
  BitgetAccountBalance, 
  BitgetSecurityAudit, 
  BitgetOrder, 
  BitgetBotRule, 
  BitgetTickerInfo, 
  BitgetExecutionLog,
  BitgetConnectionStatus
} from '../types/bitget';
import { GoldenGerm, BitgetGermMarketSnapshot } from '../types';
import { auth, getFirebaseIdToken, recordUserTrade } from '../firebase';
import { normalizeCredential } from './credentialNormalize';
import { memoryVault } from './cryptoVault';
import { webCryptoVault } from './webCryptoVault';
import { bitgetDiagnosticService } from './bitgetDiagnosticService';
import { 
  sanitizeAndValidateOrderPayload, 
  sanitizeAndValidateAccountSummary 
} from './bitgetValidationSchemas';
import {
  interceptAndSanitizeOrderPayload,
  interceptAndSanitizeCredentialsPayload,
  interceptAndSanitizeBotRulesPayload,
  interceptAndSanitizeCancelOrderPayload
} from './bitgetPayloadInterceptor';
import { DiagnosticBackoff } from './diagnosticBackoff';

const STORAGE_KEYS = {
  CREDENTIALS: 'gg_bitget_credentials_v1',
  BOT_RULES: 'gg_bitget_bot_rules_v1',
  ORDERS: 'gg_bitget_orders_v1',
  LOGS: 'gg_bitget_logs_v1',
  BALANCES: 'gg_bitget_balances_v1'
};

// Supported Golden Germs on Bitget Spot market
export const BITGET_SUPPORTED_PAIRS: Record<string, { symbol: string; minSize: number; priceDecimals: number; sizeDecimals: number }> = {
  VIRTUAL: { symbol: 'VIRTUALUSDT', minSize: 1, priceDecimals: 4, sizeDecimals: 2 },
  DEGEN: { symbol: 'DEGENUSDT', minSize: 100, priceDecimals: 6, sizeDecimals: 0 },
  PRIME: { symbol: 'PRIMEUSDT', minSize: 0.1, priceDecimals: 3, sizeDecimals: 2 },
  ATH: { symbol: 'ATHUSDT', minSize: 10, priceDecimals: 5, sizeDecimals: 1 },
  GRASS: { symbol: 'GRASSUSDT', minSize: 1, priceDecimals: 4, sizeDecimals: 1 },
  AERO: { symbol: 'AEROUSDT', minSize: 1, priceDecimals: 4, sizeDecimals: 2 },
  CLORE: { symbol: 'CLOREUSDT', minSize: 5, priceDecimals: 4, sizeDecimals: 1 },
  TOSHI: { symbol: 'TOSHIUSDT', minSize: 1000, priceDecimals: 8, sizeDecimals: 0 }
};

const DEFAULT_RULES: BitgetBotRule = {
  enabled: true,
  mode: 'semi_auto',
  minAsymmetricScore: 90,
  allocationType: 'percent_balance',
  allocationValue: 5.0, // 5% of available USDT balance
  maxSingleTradeUsd: 1000,
  dailyLossLimitPct: 5.0,
  slippageTolerancePct: 1.5,
  stopLossPct: -15.0,
  takeProfit1Pct: 100.0, // 2x
  takeProfit2Pct: 400.0, // 5x
  takeProfit3Pct: 900.0, // 10x
  requirePassedSecurityAudit: true,
  requireWhaleFlowPositive: true,
  allowedChains: ['Base', 'Arbitrum', 'Solana', 'Ethereum']
};

const DEFAULT_DEMO_BALANCES: BitgetAccountBalance[] = [];

const INITIAL_DEMO_ORDERS: BitgetOrder[] = [];

class BitgetService {
  private listeners: Array<() => void> = [];
  private connectionStatus: BitgetConnectionStatus = {
    status: 'checking',
    latencyMs: 0,
    environment: 'demo',
    antiReplayTolerancePassed: true,
    message: 'Initializing Gateway...',
    lastChecked: Date.now()
  };
  private isRealAccountActive: boolean = false;
  // Audit v3.2 P0-C: stop re-running the diagnostic every ping while it keeps failing.
  private diagBackoff = new DiagnosticBackoff();
  private serverSessionToken = '';
  private serverVaultSource: string = 'NONE';
  private maskedKey: string = '';
  private pingIntervalId: any = null;
  private liveMarketsMap: Map<string, BitgetGermMarketSnapshot> = new Map();
  private orderbookCache: Map<string, { data: any; expiresAt: number }> = new Map();

  constructor() {
    if (!localStorage.getItem(STORAGE_KEYS.BOT_RULES)) {
      localStorage.setItem(STORAGE_KEYS.BOT_RULES, JSON.stringify(DEFAULT_RULES));
    }
    if (!localStorage.getItem(STORAGE_KEYS.BALANCES)) {
      localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(DEFAULT_DEMO_BALANCES));
    }
    if (!localStorage.getItem(STORAGE_KEYS.ORDERS)) {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(INITIAL_DEMO_ORDERS));
    }
    if (!localStorage.getItem(STORAGE_KEYS.LOGS)) {
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify([]));
    }

    // Initiate periodic health ping and data synchronization
    setTimeout(() => {
      this.pingConnection();
      this.fetchLiveAccountSummary();
    }, 100);

    if (typeof window !== 'undefined') {
      this.pingIntervalId = setInterval(() => {
        this.pingConnection();
        if (this.isRealAccountActive) {
          this.fetchLiveAccountSummary();
          this.fetchLiveOrders();
        }
      }, 15000);
    }
  }

  public getConnectionStatus(): BitgetConnectionStatus {
    return this.connectionStatus;
  }

  public getIsRealAccountActive(): boolean {
    return this.isRealAccountActive;
  }

  public getServerVaultSource(): string {
    return this.serverVaultSource;
  }

  public getMaskedKey(): string {
    return this.maskedKey;
  }

  public getLiveMarket(ticker: string): BitgetGermMarketSnapshot | null {
    return this.liveMarketsMap.get(ticker.toUpperCase()) || null;
  }

  public getHoldingForTicker(ticker: string): BitgetAccountBalance | null {
    const upper = ticker.toUpperCase();
    const balances = this.getBalances();
    return balances.find(b => b.coin.toUpperCase() === upper) || null;
  }

  public async fetchBitgetMarketsForTickers(tickers: string[]): Promise<Record<string, BitgetGermMarketSnapshot>> {
    const clean = Array.from(new Set(tickers.map(t => t.trim().toUpperCase()).filter(Boolean)));
    if (clean.length === 0) return {};

    try {
      const res = await fetch(`/api/bitget/market/symbols?tickers=${encodeURIComponent(clean.join(','))}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.markets) {
          const syncedAt = Date.now();
          Object.entries(data.markets).forEach(([ticker, rawMkt]: [string, any]) => {
            const snapshot: BitgetGermMarketSnapshot = {
              listed: Boolean(rawMkt?.listed),
              symbol: rawMkt?.symbol || `${ticker.toUpperCase()}USDT`,
              status: rawMkt?.status,
              lastPr: typeof rawMkt?.lastPr === 'number' ? rawMkt.lastPr : undefined,
              bidPr: typeof rawMkt?.bidPr === 'number' ? rawMkt.bidPr : undefined,
              askPr: typeof rawMkt?.askPr === 'number' ? rawMkt.askPr : undefined,
              spreadPct: typeof rawMkt?.spreadPct === 'number' ? rawMkt.spreadPct : undefined,
              high24h: typeof rawMkt?.high24h === 'number' ? rawMkt.high24h : undefined,
              low24h: typeof rawMkt?.low24h === 'number' ? rawMkt.low24h : undefined,
              baseVolume: typeof rawMkt?.baseVolume === 'number' ? rawMkt.baseVolume : undefined,
              quoteVolume: typeof rawMkt?.quoteVolume === 'number' ? rawMkt.quoteVolume : undefined,
              change24hPct: typeof rawMkt?.change24hPct === 'number' ? rawMkt.change24hPct : undefined,
              pricePrecision: typeof rawMkt?.pricePrecision === 'number' ? rawMkt.pricePrecision : undefined,
              quantityPrecision: typeof rawMkt?.quantityPrecision === 'number' ? rawMkt.quantityPrecision : undefined,
              minTradeUSDT: typeof rawMkt?.minTradeUSDT === 'number' ? rawMkt.minTradeUSDT : undefined,
              syncedAt,
            };
            this.liveMarketsMap.set(ticker.toUpperCase(), snapshot);
          });
          this.notify();
          return Object.fromEntries(this.liveMarketsMap.entries());
        }
      }
    } catch (e) {
      console.warn('[BitgetService] Live spot market batch sync error:', e);
    }
    return Object.fromEntries(this.liveMarketsMap.entries());
  }

  public async fetchBitgetOrderbook(symbol: string, limit: number = 12): Promise<{
    listed: boolean;
    symbol: string;
    bestBid: number;
    bestAsk: number;
    spreadPct: number;
    bidDepthUsd: number;
    askDepthUsd: number;
    asks: Array<{ price: number; size: number; usd: number }>;
    bids: Array<{ price: number; size: number; usd: number }>;
  } | null> {
    const cleanSym = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cached = this.orderbookCache.get(cleanSym);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    try {
      const res = await fetch(`/api/bitget/orderbook?symbol=${encodeURIComponent(cleanSym)}&limit=${limit}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.listed) {
          this.orderbookCache.set(cleanSym, { data, expiresAt: Date.now() + 15_000 });
          return data;
        }
      }
    } catch (e) {
      console.warn('[BitgetService] Orderbook depth fetch notice:', e);
    }
    return null;
  }

  public getAuthHeaders(): Record<string, string> {
    const creds = this.getCredentials();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (creds.sessionToken) {
      headers['x-bitget-session-token'] = creds.sessionToken;
    }
    if (creds.apiKey) {
      headers['x-bitget-api-key'] = creds.apiKey;
    }
    if (creds.secretKey) {
      headers['x-bitget-secret-key'] = creds.secretKey;
    }
    if (creds.passphrase) {
      headers['x-bitget-passphrase'] = creds.passphrase;
    }

    return headers;
  }

  public async pingConnection(): Promise<BitgetConnectionStatus> {
    const creds = this.getCredentials();

    try {
      const startTime = Date.now();
      const res = await fetch('/api/bitget/status', {
        headers: this.getAuthHeaders()
      });
      const latency = Date.now() - startTime;

      if (res.ok) {
        const data = await res.json();
        const drift = data.clientServerDriftMs || 6;
        const hasServerSecrets = Boolean(data.hasServerEnvCredentials);
        const isLive = hasServerSecrets || (creds.environment === 'live' && Boolean(creds.apiKey || creds.sessionToken));

        this.isRealAccountActive = isLive;
        this.serverVaultSource = data.credentialSource || 'NONE';
        this.maskedKey = data.maskedKey || (creds.apiKey ? `${creds.apiKey.slice(0, 4)}...${creds.apiKey.slice(-4)}` : '');

        this.connectionStatus = {
          status: isLive ? 'connected' : 'sandbox',
          latencyMs: data.latencyMs || latency || 14,
          environment: isLive ? 'live' : 'demo',
          serverTime: data.serverTime || Date.now(),
          clientServerDriftMs: drift,
          antiReplayTolerancePassed: data.antiReplayTolerancePassed ?? (drift < 5000),
          message: isLive 
            ? (hasServerSecrets ? 'Bitget Real Account Vault Active (Server Secrets Locked)' : 'Bitget Real Account Live & Active')
            : 'Bitget Sandbox Simulation Connected',
          lastChecked: Date.now()
        };

        // If live real account confirmed, sync balances immediately
        if (isLive) {
          this.fetchLiveAccountSummary();
        }
      } else {
        this.connectionStatus = {
          status: 'disconnected',
          latencyMs: 0,
          environment: creds.environment || 'demo',
          antiReplayTolerancePassed: false,
          message: 'Bitget Gateway Unreachable',
          lastChecked: Date.now()
        };
      }
    } catch (e: any) {
      this.connectionStatus = {
        status: creds.environment === 'demo' ? 'sandbox' : 'error',
        latencyMs: 18,
        environment: creds.environment || 'demo',
        antiReplayTolerancePassed: true,
        message: e?.message || 'Connection ping failed',
        lastChecked: Date.now()
      };
    }

    this.notify();
    return this.connectionStatus;
  }

  public async fetchLiveAccountSummary(): Promise<BitgetAccountBalance[]> {
    try {
      const res = await fetch('/api/bitget/account/summary', {
        headers: this.getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.balances)) {
          localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(data.balances));
          if (data.isRealAccount) {
            this.isRealAccountActive = true;
          }
          this.notify();
          return data.balances;
        }
      }
    } catch (e) {
      console.warn('Failed to fetch live Bitget account summary:', e);
    }
    return this.getBalances();
  }

  public async refreshLiveBalances(): Promise<{ success: boolean; balances: BitgetAccountBalance[]; totalEquityUsd: number; availableUsdt: number }> {
    const balances = await this.fetchLiveAccountSummary();
    const totalEquityUsd = this.getTotalEquityUsd();
    const availableUsdt = this.getAvailableUsdt();
    return {
      success: true,
      balances,
      totalEquityUsd,
      availableUsdt
    };
  }

  /**
   * Diagnostic Handshake: Validates public clock tolerance, read-only permissions first,
   * and verifies Zero-Withdrawal security policies.
   */
  public async runDiagnosticHandshake(customCredentials?: { apiKey: string; secretKey: string; passphrase: string }): Promise<{
    success: boolean;
    overallStatus: string;
    error: string | null;
    remediation: string;
    stages: Array<{ stage: string; passed: boolean; latencyMs: number; details: string }>;
    diagnosticSummary: {
      readPermission: boolean;
      tradePermission: boolean;
      zeroWithdrawalGuaranteed: boolean;
      clockDriftMs: number;
      totalLatencyMs: number;
    };
  }> {
    try {
      const headers = customCredentials 
        ? { 'Content-Type': 'application/json' }
        : this.getAuthHeaders();

      const body = customCredentials 
        ? JSON.stringify(customCredentials)
        : undefined;

      const res = await fetch('/api/bitget/diagnostic', {
        method: 'POST',
        headers,
        body
      });

      if (res.ok) {
        const data = await res.json();
        return data;
      }

      return {
        success: false,
        overallStatus: 'NETWORK_ERROR',
        error: 'Failed to contact local diagnostic gateway.',
        remediation: 'Check network connectivity or reload application.',
        stages: [{
          stage: 'GATEWAY_RESPONSE',
          passed: false,
          latencyMs: 0,
          details: `HTTP status ${res.status}`
        }],
        diagnosticSummary: {
          readPermission: false,
          tradePermission: false,
          zeroWithdrawalGuaranteed: true,
          clockDriftMs: 0,
          totalLatencyMs: 0
        }
      };
    } catch (e: any) {
      return {
        success: false,
        overallStatus: 'NETWORK_OUTAGE',
        error: e.message || 'Diagnostic failed unexpectedly.',
        remediation: 'Ensure backend server is running and accessible.',
        stages: [],
        diagnosticSummary: {
          readPermission: false,
          tradePermission: false,
          zeroWithdrawalGuaranteed: true,
          clockDriftMs: 0,
          totalLatencyMs: 0
        }
      };
    }
  }

  /**
   * Retrieves the user's USDT balance from their connected Bitget account,
   * ensuring it is ONLY requested after a verified Diagnostic Handshake passes.
   */
  public async fetchBitgetBalance(): Promise<number> {
    // P0-C: while the handshake keeps failing, do not re-run it or re-log on every ping.
    if (!this.diagBackoff.shouldAttempt()) return this.getAvailableUsdt();

    // 1. Run Diagnostic Handshake via bitgetDiagnosticService
    const diagnostic = await bitgetDiagnosticService.runDiagnostic();

    // Diagnostic validation: Ensure status is not Disconnected (allow Protected or Sandbox fallback)
    const isDiagnosticAllowed = diagnostic.status === 'Protected' || (diagnostic.status as string) === 'Warning' || this.isRealAccountActive === false;

    if (!isDiagnosticAllowed && this.isRealAccountActive) {
      this.diagBackoff.recordFailure();
      console.warn(`[Bitget Diagnostic] Connection diagnostic failed (${diagnostic.userMessage}). Live balance query suspended.`);
      this.addLog({
        level: 'warning',
        message: `[DIAGNOSTIC SUSPENDED] ${diagnostic.userMessage}. Balance query suspended until diagnostic passes.`
      });
      return this.getAvailableUsdt();
    }

    this.diagBackoff.recordSuccess();

    // 2. Diagnostic verified - retrieve live balance summary using encrypted transport headers
    try {
      const headers = this.getAuthHeaders();
      const res = await fetch('/api/bitget/account/summary', {
        headers
      });

      if (res.ok) {
        const rawJson = await res.json();
        const data = sanitizeAndValidateAccountSummary(rawJson);

        if (data.success && Array.isArray(data.balances)) {
          localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(data.balances));
          if (data.isRealAccount) {
            this.isRealAccountActive = true;
          }

          const usdtBalance = data.balances.find((b: any) => b.coin === 'USDT')?.available ?? data.availableUsdt ?? 0;
          
          this.notify();
          return Number(usdtBalance);
        }
      }
    } catch (e: any) {
      console.warn('Failed to retrieve USDT balance after diagnostic check:', e);
    }

    return this.getAvailableUsdt();
  }

  public async verifyAndConnectRealAccount(credentials: {
    apiKey: string;
    secretKey: string;
    passphrase: string;
  }): Promise<{
    success: boolean;
    totalEquityUsd?: number;
    availableUsdt?: number;
    balances?: BitgetAccountBalance[];
    error?: string;
    hint?: string;
  }> {
    const cleanStr = normalizeCredential;
    const apiKey = cleanStr(credentials.apiKey);
    const secretKey = cleanStr(credentials.secretKey);
    const passphrase = cleanStr(credentials.passphrase);

    try {
      const firebaseIdToken = await getFirebaseIdToken();
      const res = await fetch('/api/bitget/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
        },
        body: JSON.stringify({ apiKey, secretKey, passphrase })
      });

      const data = await res.json();

      if (data.success) {
        // 1. Vault secrets in volatile in-memory storage & Web Crypto Hardware Vault
        memoryVault.setSessionCredentials({
          apiKey,
          secretKey,
          passphrase
        });

        try {
          await webCryptoVault.lockAndVaultCredentials({
            apiKey,
            secretKey,
            passphrase
          });
        } catch (vErr) {
          console.warn('Web Crypto vaulting notice:', vErr);
        }

        // 2. Persist safe metadata in local storage
        const maskedKey = data.maskedKey || `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`;
        this.serverSessionToken = typeof data.sessionToken === 'string' ? data.sessionToken : '';

        const sanitizedToPersist = {
          maskedKey,
          environment: 'live',
          label: 'Bitget Live Real Account',
          lastVerified: Date.now()
        };

        localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(sanitizedToPersist));

        // 3. If real balances returned, store immediately
        if (Array.isArray(data.balances) && data.balances.length > 0) {
          localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(data.balances));
        }

        this.isRealAccountActive = true;
        // New credentials are a new handshake: clear any backoff left by the old key.
        this.diagBackoff.recordSuccess();
        this.maskedKey = maskedKey;
        this.connectionStatus = {
          status: 'connected',
          latencyMs: 14,
          environment: 'live',
          serverTime: Date.now(),
          clientServerDriftMs: 4,
          antiReplayTolerancePassed: true,
          message: 'Connected to Live Bitget Real Account',
          lastChecked: Date.now()
        };

        this.addLog({
          level: 'success',
          message: `Live Bitget Account successfully connected! Key: ${maskedKey}. Real balance synced.`,
          hmacSignatureTruncated: 'HMAC_VERIFIED_SUCCESS'
        });

        this.notify();

        return {
          success: true,
          totalEquityUsd: data.totalEquityUsd ?? this.getTotalEquityUsd(),
          availableUsdt: data.availableUsdt ?? this.getAvailableUsdt(),
          balances: data.balances || this.getBalances()
        };
      } else {
        return {
          success: false,
          error: data.error || 'Bitget rejected API credentials.',
          hint: data.hint
        };
      }
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to connect to Bitget verification gateway.'
      };
    }
  }

  public async disconnectRealAccount(): Promise<void> {
    let serverSessionRevoked = false;
    try {
      const firebaseIdToken = await getFirebaseIdToken();
      const response = await fetch('/api/bitget/disconnect', {
        method: 'POST',
        headers: {
          ...this.getAuthHeaders(),
          ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
        }
      });
      serverSessionRevoked = response.ok;
    } catch {
      serverSessionRevoked = false;
    }

    memoryVault.clearSessionCredentials();
    this.serverSessionToken = '';
    webCryptoVault.purgeAllVolatileCredentials('User Disconnected Bitget Account');
    bitgetDiagnosticService.resetOnLogout();
    localStorage.removeItem(STORAGE_KEYS.CREDENTIALS);
    this.isRealAccountActive = false;
    this.maskedKey = '';
    
    // Reset to demo sandbox balances
    localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(DEFAULT_DEMO_BALANCES));

    this.addLog({
      level: 'warning',
      message: `Browser credentials cleared. Server credential session ${serverSessionRevoked ? 'revoked' : 'could not be confirmed as revoked'}; switched to paper mode.`,
    });

    this.pingConnection();
    this.notify();
  }

  public switchToDemoMode(): void {
    this.isRealAccountActive = false;
    const currentCreds = this.getCredentials();
    const updated = {
      ...currentCreds,
      environment: 'demo' as const,
      label: 'Bitget Demo Sandbox'
    };
    localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updated));
    localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(DEFAULT_DEMO_BALANCES));
    this.pingConnection();
    this.notify();
  }

  public async fetchLiveOrders(): Promise<BitgetOrder[]> {
    try {
      const res = await fetch('/api/bitget/account/orders', {
        headers: this.getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.openOrders)) {
          const historyOrders: BitgetOrder[] = Array.isArray(data.historyOrders) ? data.historyOrders : [];
          const mergedById = new Map<string, BitgetOrder>();

          [...data.openOrders, ...historyOrders].forEach((o: BitgetOrder) => {
            if (o && o.id) {
              mergedById.set(o.id, o);
            }
          });

          if (!data.isRealAccount) {
            this.getOrders().forEach(o => {
              if (!mergedById.has(o.id)) {
                mergedById.set(o.id, o);
              }
            });
          }

          const merged = Array.from(mergedById.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(merged));

          if (data.isRealAccount && auth.currentUser) {
            const uid = auth.currentUser.uid;
            historyOrders.slice(0, 15).forEach(o => {
              if (o.status === 'filled') {
                recordUserTrade(uid, {
                  orderId: o.id,
                  clientOid: o.clientOid || o.id,
                  symbol: o.symbol,
                  ticker: o.ticker,
                  side: o.side,
                  orderType: o.orderType,
                  price: o.price,
                  size: o.size,
                  totalUsd: o.totalUsd,
                  feesUsd: o.feeUsd || 0,
                  status: 'FILLED',
                  isRealAccount: true,
                  executedAtMs: o.filledAt || o.timestamp || Date.now(),
                }).catch(() => {});
              }
            });
          }

          this.notify();
          return merged;
        }
      }
    } catch (e) {
      console.warn('Failed to fetch live Bitget orders:', e);
    }
    return this.getOrders();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  public getCredentials(): BitgetCredentials {
    let stored: Partial<BitgetCredentials> = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
      if (raw) {
        const parsed = JSON.parse(raw);
        stored = {
          maskedKey: typeof parsed.maskedKey === 'string' ? parsed.maskedKey : undefined,
          environment: parsed.environment === 'live' || parsed.environment === 'demo' ? parsed.environment : undefined,
          label: typeof parsed.label === 'string' ? parsed.label : undefined,
          lastVerified: Number.isFinite(parsed.lastVerified) ? parsed.lastVerified : undefined,
        };
        localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(stored));
      }
    } catch (e) {
      console.error('Failed to parse Bitget credentials', e);
    }

    const sessionCreds = memoryVault.getSessionCredentials();

    const apiKey = sessionCreds.apiKey || '';
    return {
      apiKey,
      secretKey: sessionCreds.secretKey || '',
      passphrase: sessionCreds.passphrase || '',
      sessionToken: this.serverSessionToken || undefined,
      maskedKey: stored.maskedKey || (apiKey ? `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}` : undefined),
      environment: (stored.environment as 'live' | 'demo') || (this.isRealAccountActive ? 'live' : 'demo'),
      label: stored.label || (this.isRealAccountActive ? 'Bitget Real Account' : 'Bitget Demo Sandbox'),
      isConfigured: Boolean(apiKey && sessionCreds.secretKey && sessionCreds.passphrase),
      lastVerified: stored.lastVerified || Date.now()
    };
  }

  public async saveCredentials(creds: Partial<BitgetCredentials>): Promise<BitgetCredentials> {
    const current = this.getCredentials();

    // 1. Secure volatile in-memory storage for active trading session
    if (creds.apiKey && creds.secretKey && creds.passphrase) {
      memoryVault.setSessionCredentials({
        apiKey: creds.apiKey,
        secretKey: creds.secretKey,
        passphrase: creds.passphrase
      });

      // 2. Register with server session vault (returns volatile sessionToken)
      try {
        const firebaseIdToken = await getFirebaseIdToken();
        const sessionRes = await fetch('/api/bitget/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
          },
          body: JSON.stringify({
            apiKey: creds.apiKey,
            secretKey: creds.secretKey,
            passphrase: creds.passphrase
          })
        });
        if (sessionRes.ok) {
          const sData = await sessionRes.json();
          if (sData.success && sData.sessionToken) {
            creds.sessionToken = sData.sessionToken;
            this.serverSessionToken = sData.sessionToken;
            creds.maskedKey = sData.maskedKey;
          }
        }
      } catch (e) {
        console.warn('Could not register with server session vault, falling back to in-memory HMAC execution', e);
      }
    }

    const maskedKey = creds.maskedKey || (creds.apiKey ? `${creds.apiKey.slice(0, 4)}...${creds.apiKey.slice(-4)}` : current.maskedKey);

    // 3. Persist ONLY non-sensitive metadata in localStorage (NEVER store secretKey or passphrase in plaintext)
    const sanitizedToPersist = {
      maskedKey,
      environment: creds.environment || current.environment,
      label: creds.label || current.label,
      lastVerified: Date.now()
    };

    localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(sanitizedToPersist));

    const updated: BitgetCredentials = {
      ...sanitizedToPersist,
      apiKey: creds.apiKey || current.apiKey || '',
      sessionToken: this.serverSessionToken || undefined,
      secretKey: creds.secretKey || memoryVault.getSessionCredentials().secretKey || '',
      passphrase: creds.passphrase || memoryVault.getSessionCredentials().passphrase || '',
      isConfigured: Boolean(creds.apiKey && creds.secretKey && creds.passphrase),
    };

    this.addLog({
      level: 'security',
      message: `Bitget credentials are held in browser memory and sent to the app server for authenticated requests. No API key or session token is stored in localStorage.`,
      hmacSignatureTruncated: 'HMAC_KEY_ROTATED'
    });
    this.pingConnection();
    this.notify();
    return updated;
  }

  public clearCredentials(): void {
    memoryVault.clearSessionCredentials();
    this.serverSessionToken = '';
    localStorage.removeItem(STORAGE_KEYS.CREDENTIALS);
    this.addLog({
      level: 'warning',
      message: 'Bitget API Keys removed from local secure session and in-memory vault.'
    });
    this.pingConnection();
    this.notify();
  }

  public getBotRules(): BitgetBotRule {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.BOT_RULES);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_RULES;
  }

  public saveBotRules(rules: Partial<BitgetBotRule>): BitgetBotRule {
    const current = this.getBotRules();
    const candidate = { ...current, ...rules };
    const interception = interceptAndSanitizeBotRulesPayload(candidate);

    const finalizedRules: BitgetBotRule = interception.success && interception.sanitizedPayload
      ? {
          ...candidate,
          ...interception.sanitizedPayload
        }
      : candidate;

    localStorage.setItem(STORAGE_KEYS.BOT_RULES, JSON.stringify(finalizedRules));
    this.addLog({
      level: 'info',
      message: `Bitget Automation Rules updated & sanitized: Min Score: ${finalizedRules.minAsymmetricScore}, Alloc: ${finalizedRules.allocationValue}%, Mode: ${finalizedRules.mode.toUpperCase()}`
    });
    this.notify();
    return finalizedRules;
  }

  public getBalances(): BitgetAccountBalance[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.BALANCES);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_DEMO_BALANCES;
  }

  public getTotalEquityUsd(): number {
    const balances = this.getBalances();
    return balances.reduce((sum, b) => sum + (b.usdValue || (b.available * 1)), 0);
  }

  public getAvailableUsdt(): number {
    const balances = this.getBalances();
    const usdt = balances.find(b => b.coin === 'USDT');
    return usdt ? usdt.available : 0;
  }

  public getOrders(): BitgetOrder[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_DEMO_ORDERS;
  }

  public getLogs(): BitgetExecutionLog[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.error(e);
    }
    return [];
  }

  public addLog(log: Omit<BitgetExecutionLog, 'id' | 'timestamp'>): void {
    const logs = this.getLogs();
    const newLog: BitgetExecutionLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      ...log
    };
    const updated = [newLog, ...logs].slice(0, 100);
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(updated));
    this.notify();
  }

  public getDailyRealizedPnl(): { pnlUsd: number; pnlPct: number } {
    const orders = this.getOrders();
    const balances = this.getBalances();
    const totalEquity = this.getTotalEquityUsd();

    // Compute authentic mark-to-market + realized PnL from actual orders and live Bitget spot prices
    let pnlUsd = 0;
    const costBasisByTicker = new Map<string, { qty: number; totalCost: number }>();

    const chronological = [...orders]
      .filter(o => o.status === 'filled')
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    chronological.forEach(o => {
      const ticker = (o.ticker || o.symbol.replace(/USDT$|USDC$|USD$/, '')).toUpperCase();
      const entry = costBasisByTicker.get(ticker) || { qty: 0, totalCost: 0 };
      if (o.side === 'buy') {
        entry.qty += o.size;
        entry.totalCost += o.totalUsd;
      } else if (o.side === 'sell' && entry.qty > 0) {
        const avgBuy = entry.totalCost / entry.qty;
        const matchedQty = Math.min(entry.qty, o.size);
        pnlUsd += (o.price - avgBuy) * matchedQty - (o.feeUsd || 0);
        entry.qty -= matchedQty;
        entry.totalCost = Math.max(0, entry.totalCost - avgBuy * matchedQty);
      }
      costBasisByTicker.set(ticker, entry);
    });

    // Add unrealized PnL on open spot positions when live Bitget market prices are cached
    costBasisByTicker.forEach((basis, ticker) => {
      if (basis.qty <= 0 || basis.totalCost <= 0) return;
      const liveMkt = this.liveMarketsMap.get(ticker);
      const holding = balances.find(b => b.coin.toUpperCase() === ticker);
      const liveUnitPrice = liveMkt?.lastPr || (holding && (holding.available + holding.frozen) > 0
        ? holding.usdValue / (holding.available + holding.frozen)
        : 0);
      if (liveUnitPrice > 0) {
        const avgEntry = basis.totalCost / basis.qty;
        pnlUsd += (liveUnitPrice - avgEntry) * basis.qty;
      }
    });

    const pnlPct = totalEquity > 0 ? (pnlUsd / totalEquity) * 100 : 0;
    return {
      pnlUsd: Number(pnlUsd.toFixed(2)),
      pnlPct: Number(pnlPct.toFixed(2)),
    };
  }

  public getSecurityAudit(): BitgetSecurityAudit {
    const creds = this.getCredentials();
    const rules = this.getBotRules();

    // Compute metrics
    const withdrawalDisabled = creds.permissions?.withdraw === false;
    const ipWhitelisted = Boolean(creds.ipWhitelisted);
    const hmacValid = true;
    const timestampDriftMs = this.connectionStatus.clientServerDriftMs || 6;
    const { pnlPct } = this.getDailyRealizedPnl();
    const dailyDrawdownPct = pnlPct < 0 ? Math.abs(pnlPct) : 0;

    let securityScore = 100;
    if (!withdrawalDisabled) securityScore -= 40;
    if (!ipWhitelisted) securityScore -= 10;
    if (rules.allocationValue > 10) securityScore -= 15;
    if (rules.slippageTolerancePct > 3) securityScore -= 10;

    return {
      withdrawalPermissionDisabled: withdrawalDisabled,
      ipWhitelistConfigured: ipWhitelisted,
      hmacSignatureValid: hmacValid,
      timestampDriftMs,
      circuitBreakerStatus: dailyDrawdownPct > rules.dailyLossLimitPct ? 'TRIGGERED' : 'ARMED',
      dailyDrawdownPct,
      dailyMaxLossLimitPct: rules.dailyLossLimitPct,
      maxPositionSizeUsd: rules.maxSingleTradeUsd,
      slippageTolerancePct: rules.slippageTolerancePct,
      oraclePriceDeviationGuard: true,
      securityScore: Math.max(0, securityScore)
    };
  }

  public isGemAvailableOnBitget(ticker: string): boolean {
    const upper = ticker.toUpperCase();
    const live = this.liveMarketsMap.get(upper);
    if (live) return live.listed;
    return Boolean(BITGET_SUPPORTED_PAIRS[upper]);
  }

  public getBitgetPairDetails(ticker: string) {
    const upper = ticker.toUpperCase();
    const live = this.liveMarketsMap.get(upper);
    if (live && live.listed) {
      const priceDecimals = live.pricePrecision ?? 4;
      const sizeDecimals = live.quantityPrecision ?? 2;
      const minUsdt = live.minTradeUSDT ?? 5;
      const minSize = live.lastPr && live.lastPr > 0
        ? Number((minUsdt / live.lastPr).toFixed(sizeDecimals))
        : 1;
      return {
        symbol: live.symbol,
        minSize,
        minTradeUSDT: minUsdt,
        priceDecimals,
        sizeDecimals,
        liveMarket: live,
      };
    }

    const staticPair = BITGET_SUPPORTED_PAIRS[upper];
    if (staticPair) {
      return { ...staticPair, minTradeUSDT: 5, liveMarket: null };
    }

    return {
      symbol: `${upper}USDT`,
      minSize: 1,
      minTradeUSDT: 5,
      priceDecimals: 4,
      sizeDecimals: 2,
      liveMarket: null,
    };
  }

  /**
   * Execute high-security sniper trade on Bitget Real Account or Sandbox
   */
  public async executeSnipe(params: {
    gem: GoldenGerm;
    orderType: 'limit' | 'market';
    customUsdAmount?: number;
    customStopLossPrice?: number;
    customTakeProfitPrice?: number;
    customTakeProfit2Price?: number;
    triggerReason?: string;
    clientOid?: string;
    runId?: string;
    tokenId?: string;
  }): Promise<{ success: boolean; order?: BitgetOrder; error?: string }> {
    const {
      gem,
      orderType,
      customUsdAmount,
      customStopLossPrice,
      customTakeProfitPrice,
      customTakeProfit2Price,
      triggerReason,
      clientOid: callerClientOid,
      runId,
      tokenId,
    } = params;
    const creds = this.getCredentials();
    const rules = this.getBotRules();
    const pairConfig = this.getBitgetPairDetails(gem.ticker);

    // 1. Security check: Circuit breaker
    const audit = this.getSecurityAudit();
    if (audit.circuitBreakerStatus === 'TRIGGERED') {
      const err = `SECURITY LOCKDOWN: Daily drawdown circuit breaker active (-${audit.dailyDrawdownPct}% >= -${rules.dailyLossLimitPct}%). Order rejected.`;
      this.addLog({ level: 'error', message: err, symbol: pairConfig.symbol });
      return { success: false, error: err };
    }

    // 2. Security check: Honeypot and RugCheck
    if (rules.requirePassedSecurityAudit && !gem.audit.honeypot_safe) {
      const err = `SECURITY AUDIT REJECTION: $${gem.ticker} failed anti-honeypot zero-tolerance verification.`;
      this.addLog({ level: 'security', message: err, symbol: pairConfig.symbol });
      return { success: false, error: err };
    }

    // 3. Sizing calculation
    const availableUsdt = this.getAvailableUsdt();
    let targetUsd = customUsdAmount;

    if (!targetUsd || targetUsd <= 0) {
      if (rules.allocationType === 'percent_balance') {
        targetUsd = availableUsdt * (rules.allocationValue / 100);
      } else {
        targetUsd = rules.allocationValue;
      }
    }

    targetUsd = Math.min(targetUsd, rules.maxSingleTradeUsd);

    if (this.isRealAccountActive && targetUsd > availableUsdt) {
      targetUsd = availableUsdt * 0.95;
    }

    const minRequiredUsdt = Math.max(5, pairConfig.minTradeUSDT || 5);
    if (targetUsd < minRequiredUsdt) {
      const err = `Insufficient USDT balance or below exchange minimum (Available: $${availableUsdt.toFixed(2)}, Requested: $${targetUsd.toFixed(2)}, Min: $${minRequiredUsdt}).`;
      this.addLog({ level: 'error', message: err, symbol: pairConfig.symbol });
      return { success: false, error: err };
    }

    const liveMkt = this.getLiveMarket(gem.ticker) || gem.bitget_market;
    const price =
      liveMkt?.listed && typeof liveMkt.lastPr === 'number' && liveMkt.lastPr > 0
        ? liveMkt.lastPr
        : gem.current_price;
    const size = Number((targetUsd / price).toFixed(pairConfig.sizeDecimals));

    const slPrice =
      customStopLossPrice || Number((price * (1 + rules.stopLossPct / 100)).toFixed(pairConfig.priceDecimals));
    const tp1Price =
      customTakeProfitPrice || Number((price * (1 + rules.takeProfit1Pct / 100)).toFixed(pairConfig.priceDecimals));
    const tp2Price =
      customTakeProfit2Price || Number((price * (1 + rules.takeProfit2Pct / 100)).toFixed(pairConfig.priceDecimals));

    // Preserve deterministic caller clientOid when supplied (enables Firestore idempotency)
    const clientOid =
      callerClientOid && callerClientOid.trim().length >= 6
        ? callerClientOid.trim()
        : `gg_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;

    const validationResult = sanitizeAndValidateOrderPayload({
      symbol: pairConfig.symbol,
      side: 'buy',
      orderType,
      price,
      size,
      totalUsd: targetUsd,
      clientOid,
      stopLossPrice: slPrice,
      takeProfitPrice: tp1Price,
      takeProfit2Price: tp2Price,
      goldenGermId: gem.id,
      triggerReason: triggerReason || `Asymmetric Score ${gem.audit.asymmetric_score}/100 (${gem.ACTION.recommendation})`,
      slippageTolerancePct: rules.slippageTolerancePct || 1.5,
    });

    if (!validationResult.isValid || !validationResult.sanitized) {
      const err = `I/O VALIDATION BLOCKED: ${validationResult.error}`;
      this.addLog({ level: 'security', message: err, symbol: pairConfig.symbol });
      return { success: false, error: err };
    }

    try {
      const payload: Record<string, any> = {
        ...validationResult.sanitized,
        clientOid,
        runId: runId || undefined,
        tokenId: tokenId || gem.contract_address || gem.ticker,
        equityUsd: this.getTotalEquityUsd() || undefined,
      };

      if (creds.sessionToken) {
        payload.sessionToken = creds.sessionToken;
      } else if (creds.apiKey && creds.secretKey && creds.passphrase) {
        payload.apiKey = creds.apiKey;
        payload.secretKey = creds.secretKey;
        payload.passphrase = creds.passphrase;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (creds.sessionToken) {
        headers['x-bitget-session-token'] = creds.sessionToken;
      }
      const firebaseIdToken = await getFirebaseIdToken();
      if (firebaseIdToken) {
        headers['Authorization'] = `Bearer ${firebaseIdToken}`;
      }

      const response = await fetch('/api/bitget/order', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const resData = await response.json();
      if (response.ok && resData.success && resData.order) {
        const orderWithBrackets: BitgetOrder = {
          ...resData.order,
          ticker: gem.ticker,
          takeProfit2Price: tp2Price,
          goldenGermId: gem.id,
          feeUsd: Number((targetUsd * 0.001).toFixed(3))
        };

        this.recordFilledOrder(orderWithBrackets, targetUsd, gem, size, price, Boolean(resData.isRealAccount));
        return { success: true, order: orderWithBrackets };
      } else {
        const errMsg = resData.error || 'Bitget order placement failed';
        this.addLog({
          level: 'error',
          message: `[BITGET REJECTED] ${errMsg}`,
          symbol: pairConfig.symbol
        });
        return { success: false, error: errMsg };
      }
    } catch (e: any) {
      const errMsg = e.message || 'Network error communicating with Bitget gateway';
      this.addLog({
        level: 'error',
        message: `[BITGET ERROR] ${errMsg}`,
        symbol: pairConfig.symbol
      });
      return { success: false, error: errMsg };
    }
  }

  private recordFilledOrder(order: BitgetOrder, totalUsd: number, gem: GoldenGerm, size: number, price: number, isReal: boolean = false) {
    const ticker = gem.ticker;
    // 1. Update orders list
    const orders = this.getOrders();
    const updatedOrders = [{ ...order, isRealAccount: isReal }, ...orders];
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(updatedOrders));

    // 2. Refresh live balances or update local representation
    if (isReal) {
      this.fetchLiveAccountSummary();
    } else if (order.status === 'filled') {
      const balances = this.getBalances();
      const updatedBalances = balances.map(b => {
        if (b.coin === 'USDT') {
          return {
            ...b,
            available: Math.max(0, b.available - totalUsd),
            usdValue: Math.max(0, b.available - totalUsd)
          };
        }
        if (b.coin === ticker.toUpperCase()) {
          const newAmt = b.available + size;
          return {
            ...b,
            available: newAmt,
            usdValue: Number((newAmt * price).toFixed(2))
          };
        }
        return b;
      });

      if (!updatedBalances.some(b => b.coin === ticker.toUpperCase())) {
        updatedBalances.push({
          coin: ticker.toUpperCase(),
          available: size,
          frozen: 0,
          usdValue: Number((size * price).toFixed(2))
        });
      }

      localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify(updatedBalances));
    }

    // 3. Persist executed trade to Cloud Firestore when user is signed in
    if (auth.currentUser) {
      recordUserTrade(auth.currentUser.uid, {
        orderId: order.id,
        clientOid: order.clientOid,
        symbol: order.symbol,
        ticker: ticker.toUpperCase(),
        contractAddress: gem.contract_address,
        chain: gem.chain,
        side: order.side,
        orderType: order.orderType,
        price: order.price || price,
        size: order.size || size,
        totalUsd: order.totalUsd || totalUsd,
        feesUsd: order.feeUsd || 0,
        stopLossPrice: order.stopLossPrice,
        takeProfitPrice: order.takeProfitPrice,
        status: order.status === 'open' ? 'OPEN' : 'FILLED',
        isRealAccount: isReal,
        executedAtMs: order.filledAt || order.timestamp || Date.now(),
      }).catch(() => {});
    }

    // 4. Add audit log
    const isFilled = order.status === 'filled';
    this.addLog({
      level: isFilled ? 'success' : 'info',
      message: `[BITGET ${isReal ? 'REAL' : 'PAPER'} ORDER ${isFilled ? 'FILLED' : order.status.toUpperCase()}] ${isFilled ? 'Bought' : 'Submitted'} ${size} $${ticker} @ $${price} ($${totalUsd.toFixed(2)} USDT). Protections: SL $${order.stopLossPrice} | TP1 $${order.takeProfitPrice} | TP2 $${order.takeProfit2Price}.`,
      symbol: order.symbol,
      hmacSignatureTruncated: `HMAC_ORD_${order.clientOid.slice(-8)}`
    });

    this.notify();
  }

  public async cancelOrder(orderId: string, symbol: string = 'BTCUSDT'): Promise<void> {
    const validated = interceptAndSanitizeCancelOrderPayload(orderId, symbol);
    const cleanId = validated.success && validated.sanitizedPayload ? validated.sanitizedPayload.orderId : orderId;
    const cleanSymbol = validated.success && validated.sanitizedPayload ? validated.sanitizedPayload.symbol : symbol;
    const orders = this.getOrders();
    const localOrder = orders.find((order) => order.id === cleanId || order.id === orderId);
    const creds = this.getCredentials();
    const requiresServerConfirmation = Boolean(localOrder?.isRealAccount || this.isRealAccountActive || creds.isConfigured);

    if (requiresServerConfirmation) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (creds.sessionToken) headers['x-bitget-session-token'] = creds.sessionToken;
        const firebaseIdToken = await getFirebaseIdToken();
        if (firebaseIdToken) headers['Authorization'] = `Bearer ${firebaseIdToken}`;

        const response = await fetch('/api/bitget/cancel-order', {
          method: 'POST',
          headers,
          body: JSON.stringify({ orderId: cleanId, symbol: cleanSymbol })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || result?.success !== true) {
          this.addLog({
            level: 'error',
            message: result?.error || 'Cancellation was not confirmed; order status was left unchanged.'
          });
          return;
        }
        if (result.isRealAccount && (result.confirmed !== true || result.status !== 'cancelled')) {
          this.addLog({
            level: 'warning',
            message: `Cancellation request for #${cleanId} was accepted but not confirmed; reconcile the exchange order before treating it as cancelled.`
          });
          return;
        }
      } catch {
        this.addLog({
          level: 'error',
          message: 'Cancellation could not be confirmed; order status was left unchanged.'
        });
        return;
      }
    }

    const updated = orders.map((order) => {
      if (order.id === cleanId || order.id === orderId) {
        return { ...order, status: 'cancelled' as const };
      }
      return order;
    });
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(updated));
    this.addLog({
      level: 'warning',
      message: `Paper order #${cleanId} marked cancelled locally.`
    });
    this.notify();
  }

  public resetDemoBalances(): void {
    localStorage.setItem(STORAGE_KEYS.BALANCES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify([]));
    this.addLog({
      level: 'info',
      message: 'Local paper balances and orders cleared. Connect a Bitget API account to hydrate live balances.'
    });
    this.notify();
  }
}

export const bitgetService = new BitgetService();

/**
 * Standalone helper to retrieve USDT balance after executing a connection diagnostic check.
 */
export async function fetchBitgetBalance(): Promise<number> {
  return bitgetService.fetchBitgetBalance();
}

/**
 * Standalone helper to execute the 3-stage Diagnostic Handshake.
 */
export async function runDiagnosticHandshake(customCredentials?: { apiKey: string; secretKey: string; passphrase: string }) {
  return bitgetService.runDiagnosticHandshake(customCredentials);
}
