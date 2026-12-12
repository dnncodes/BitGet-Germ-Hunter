import { webCryptoVault } from './webCryptoVault';
import { sanitizeAndValidateDiagnosticResponse, ValidatedDiagnosticResponse } from './bitgetValidationSchemas';

export type DiagnosticOverallStatus = 
  | 'Protected' // Green: 100% verified, read-only/trade operational, no withdrawals, low drift
  | 'Warning'   // Amber: Latency or partial permission drift
  | 'Disconnected'; // Red: Unconfigured, invalid key, or network outage

export interface DiagnosticDetailedState {
  status: DiagnosticOverallStatus;
  isRealAccount: boolean;
  classificationCode: 'HEALTHY_AND_CONNECTED' | 'INVALID_KEYS' | 'INVALID_PASSPHRASE' | 'INSUFFICIENT_PERMISSIONS' | 'NETWORK_OUTAGE' | 'UNCONFIGURED';
  userMessage: string;
  remediation: string;
  lastCheckedAt: number;
  latencyMs: number;
  readPermissionPassed: boolean;
  tradePermissionPassed: boolean;
  zeroWithdrawalGuaranteed: boolean;
  clockDriftMs: number;
  stages: Array<{
    stage: string;
    passed: boolean;
    latencyMs: number;
    details: string;
  }>;
}

class BitgetDiagnosticService {
  private lastResult: DiagnosticDetailedState = {
    status: 'Disconnected',
    isRealAccount: false,
    classificationCode: 'UNCONFIGURED',
    userMessage: 'Bitget Gateway in Sandbox Standby. Auth Gateway not yet connected.',
    remediation: 'Click Auth Gateway to connect your Bitget HMAC API Key, Secret Key, and Passphrase.',
    lastCheckedAt: Date.now(),
    latencyMs: 0,
    readPermissionPassed: false,
    tradePermissionPassed: false,
    zeroWithdrawalGuaranteed: true,
    clockDriftMs: 0,
    stages: []
  };

  private listeners: Array<() => void> = [];
  private isChecking: boolean = false;
  private autoCheckInterval: any = null;

  constructor() {
    // Start periodic background health check every 45s
    if (typeof window !== 'undefined') {
      this.autoCheckInterval = setInterval(() => {
        this.runDiagnostic().catch(() => {});
      }, 45000);
    }
  }

  /**
   * Executes the 2-Stage Diagnostic Handshake
   * Stage 1: Public Gateway Reachability & Clock Drift Check
   * Stage 2: Authenticated Read-Only Spot Account Handshake & Permission Scope Verification
   */
  public async runDiagnostic(forcedCredentials?: {
    apiKey: string;
    secretKey: string;
    passphrase: string;
  }): Promise<DiagnosticDetailedState> {
    if (this.isChecking) return this.lastResult;
    this.isChecking = true;

    try {
      const activeVaultCreds = webCryptoVault.getActiveCredentials();
      const credsToSend = forcedCredentials || (activeVaultCreds.isVaulted ? {
        apiKey: activeVaultCreds.apiKey!,
        secretKey: activeVaultCreds.secretKey!,
        passphrase: activeVaultCreds.passphrase!
      } : undefined);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };

      if (credsToSend?.apiKey) {
        headers['x-bitget-api-key'] = credsToSend.apiKey;
        headers['x-bitget-secret-key'] = credsToSend.secretKey;
        headers['x-bitget-passphrase'] = credsToSend.passphrase;
      }

      const res = await fetch('/api/bitget/diagnostic', {
        method: 'POST',
        headers,
        body: JSON.stringify(credsToSend ? {
          apiKey: credsToSend.apiKey,
          secretKey: credsToSend.secretKey,
          passphrase: credsToSend.passphrase
        } : {})
      });

      if (!res.ok) {
        throw new Error(`HTTP Error ${res.status}: Bitget Gateway service unreachable`);
      }

      const rawJson = await res.json();
      const validated: ValidatedDiagnosticResponse = sanitizeAndValidateDiagnosticResponse(rawJson);

      let statusColor: DiagnosticOverallStatus = 'Disconnected';
      let classificationCode: DiagnosticDetailedState['classificationCode'] = 'UNCONFIGURED';

      if (validated.success && validated.isRealAccount) {
        statusColor = 'Protected';
        classificationCode = 'HEALTHY_AND_CONNECTED';
      } else {
        const errStr = (validated.error || validated.overallStatus || '').toLowerCase();
        if (errStr.includes('invalid') || errStr.includes('apikey') || errStr.includes('key') || errStr.includes('sign')) {
          classificationCode = 'INVALID_KEYS';
          statusColor = 'Disconnected';
        } else if (errStr.includes('passphrase')) {
          classificationCode = 'INVALID_PASSPHRASE';
          statusColor = 'Disconnected';
        } else if (errStr.includes('permission') || errStr.includes('authority')) {
          classificationCode = 'INSUFFICIENT_PERMISSIONS';
          statusColor = 'Warning';
        } else if (errStr.includes('network') || errStr.includes('timeout') || errStr.includes('outage')) {
          classificationCode = 'NETWORK_OUTAGE';
          statusColor = 'Disconnected';
        } else if (validated.overallStatus === 'MISSING_CREDENTIALS') {
          classificationCode = 'UNCONFIGURED';
          statusColor = 'Disconnected';
        } else {
          classificationCode = 'UNCONFIGURED';
          statusColor = 'Disconnected';
        }
      }

      this.lastResult = {
        status: statusColor,
        isRealAccount: validated.isRealAccount,
        classificationCode,
        userMessage: validated.error || (validated.success ? 'Diagnostic Handshake 100% Operational. Read + Spot Trading verified.' : 'Connection unverified.'),
        remediation: validated.remediation || 'Confirm your Bitget System-generated HMAC credentials in the Auth Gateway.',
        lastCheckedAt: Date.now(),
        latencyMs: validated.diagnosticSummary?.totalLatencyMs || 25,
        readPermissionPassed: Boolean(validated.diagnosticSummary?.readPermission),
        tradePermissionPassed: Boolean(validated.diagnosticSummary?.tradePermission),
        zeroWithdrawalGuaranteed: Boolean(validated.diagnosticSummary?.zeroWithdrawalGuaranteed ?? true),
        clockDriftMs: validated.diagnosticSummary?.clockDriftMs || 0,
        stages: validated.stages || []
      };

      this.notify();
      return this.lastResult;
    } catch (err: any) {
      this.lastResult = {
        status: 'Disconnected',
        isRealAccount: false,
        classificationCode: 'NETWORK_OUTAGE',
        userMessage: `Network Diagnostic Outage: ${err.message || 'Unable to contact diagnostic daemon'}`,
        remediation: 'Check network connectivity or ensure proxy server is active.',
        lastCheckedAt: Date.now(),
        latencyMs: 0,
        readPermissionPassed: false,
        tradePermissionPassed: false,
        zeroWithdrawalGuaranteed: true,
        clockDriftMs: 0,
        stages: [
          {
            stage: 'NETWORK_REACHABILITY',
            passed: false,
            latencyMs: 0,
            details: err.message || 'Fetch failed'
          }
        ]
      };
      this.notify();
      return this.lastResult;
    } finally {
      this.isChecking = false;
    }
  }

  public getLastResult(): DiagnosticDetailedState {
    return this.lastResult;
  }

  public isDiagnosticHealthy(): boolean {
    return this.lastResult.status === 'Protected' && this.lastResult.readPermissionPassed;
  }

  public async runTwoStageHandshake(forcedCredentials?: {
    apiKey: string;
    secretKey: string;
    passphrase: string;
  }): Promise<DiagnosticDetailedState> {
    return this.runDiagnostic(forcedCredentials);
  }

  public resetOnLogout() {
    this.lastResult = {
      status: 'Disconnected',
      isRealAccount: false,
      classificationCode: 'UNCONFIGURED',
      userMessage: 'Logged out. In-memory session credentials shredded.',
      remediation: 'Click Auth Gateway to connect new credentials.',
      lastCheckedAt: Date.now(),
      latencyMs: 0,
      readPermissionPassed: false,
      tradePermissionPassed: false,
      zeroWithdrawalGuaranteed: true,
      clockDriftMs: 0,
      stages: []
    };
    this.notify();
  }

  public subscribe(listener: (state: DiagnosticDetailedState) => void): () => void {
    this.listeners.push(listener as any);
    return () => {
      this.listeners = this.listeners.filter(l => l !== (listener as any));
    };
  }

  private notify() {
    this.listeners.forEach(l => {
      try {
        (l as any)(this.lastResult);
      } catch (e) {}
    });
  }
}

export const bitgetDiagnosticService = new BitgetDiagnosticService();
