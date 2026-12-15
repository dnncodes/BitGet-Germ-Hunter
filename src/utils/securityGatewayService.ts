/** Client-side status shim: local browser state is never accepted as authentication. */

const STORAGE_KEYS = {
  BIOMETRIC_ENROLLED: 'gg_sec_biometric_enrolled_v1',
  TWO_FACTOR_ENABLED: 'gg_sec_2fa_enabled_v1',
  TWO_FACTOR_SECRET: 'gg_sec_2fa_secret_v1',
  FALLBACK_PIN_HASH: 'gg_sec_fallback_pin_hash_v1',
  AUTH_SESSION_EXPIRY: 'gg_sec_auth_session_expiry_v1'
};

export interface SecurityGatewayStatus {
  isBiometricSupported: boolean;
  isBiometricEnrolled: boolean;
  is2FAEnabled: boolean;
  hasFallbackPin: boolean;
  isSessionUnlocked: boolean;
  sessionRemainingSeconds: number;
}

type SecurityCallback = (status: SecurityGatewayStatus) => void;

class SecurityGatewayService {
  private subscribers: SecurityCallback[] = [];
  constructor() {
    this.restoreSession();
  }

  private restoreSession() {
    if (typeof window === 'undefined') return;
    try {
      Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
    } catch (e) {}
  }

  public subscribe(cb: SecurityCallback): () => void {
    this.subscribers.push(cb);
    cb(this.getStatus());
    return () => {
      this.subscribers = this.subscribers.filter(s => s !== cb);
    };
  }

  private notify() {
    const status = this.getStatus();
    this.subscribers.forEach(cb => {
      try {
        cb(status);
      } catch (e) {}
    });
  }

  public getStatus(): SecurityGatewayStatus {
    return {
      isBiometricSupported: false,
      isBiometricEnrolled: false,
      is2FAEnabled: false,
      hasFallbackPin: false,
      isSessionUnlocked: false,
      sessionRemainingSeconds: 0
    };
  }


  public lockSession() {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION_EXPIRY);
      } catch (e) {}
    }
    this.notify();
  }

  /**
   * Enroll or verify via WebAuthn Platform Authenticator (Fingerprint, Touch ID, Face ID, Windows Hello)
   */
  public async verifyBiometrics(): Promise<{ success: boolean; error?: string; method: 'webauthn' }> {
    return {
      success: false,
      error: 'Biometric sign-in is unavailable until a server-verified WebAuthn challenge is configured.',
      method: 'webauthn',
    };
  }

  public verify2FACode(_code: string): boolean {
    return false;
  }

  public getSessionToken(): string {
    return '';
  }

  public async commitTamperProofParameters(_category: string, _parameters: unknown): Promise<{
    success: boolean;
    auditDigest?: string;
    error?: string;
    message?: string;
  }> {
    return {
      success: false,
      error: 'Durable server-side audit storage is not configured; no parameters were committed.',
    };
  }

  public verifyFallbackPin(_pin: string): boolean {
    return false;
  }
}

export const securityGateway = new SecurityGatewayService();
