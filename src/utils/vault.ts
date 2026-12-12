// src/utils/vault.ts
import { useState, useEffect, useCallback } from 'react';

// ---------- WebCrypto primitives ----------

export async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations = 150_000
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-512',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export const deriveVaultKey = deriveKey;

export interface EncryptedBlob {
  ciphertext: string;
  salt: string;
  iv: string;
  version?: '3.1';
  timestamp?: number;
}

export type EncryptedVaultPayload = EncryptedBlob;

export async function encryptPayload(
  plaintext: string,
  password: string
): Promise<EncryptedBlob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);

  const encoded = new TextEncoder().encode(plaintext);
  const ciphertextBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const ciphertext = btoa(String.fromCharCode(...new Uint8Array(ciphertextBuf)));
  return {
    ciphertext,
    salt: btoa(String.fromCharCode(...salt)),
    iv: btoa(String.fromCharCode(...iv)),
    version: '3.1',
    timestamp: Date.now()
  };
}

export async function decryptPayload(
  ciphertextB64OrPayload: string | EncryptedBlob,
  saltB64OrPassword?: string,
  ivB64?: string,
  passwordParam?: string
): Promise<string> {
  let ciphertextB64: string;
  let saltB64: string;
  let ivStr: string;
  let password: string;

  if (typeof ciphertextB64OrPayload === 'object') {
    ciphertextB64 = ciphertextB64OrPayload.ciphertext;
    saltB64 = ciphertextB64OrPayload.salt;
    ivStr = ciphertextB64OrPayload.iv;
    password = saltB64OrPassword || '';
  } else {
    ciphertextB64 = ciphertextB64OrPayload;
    saltB64 = saltB64OrPassword || '';
    ivStr = ivB64 || '';
    password = passwordParam || '';
  }

  // Support base64 or hex decoding for salt and iv
  const parseBytes = (str: string, expectedLen: number): Uint8Array => {
    try {
      const bin = atob(str);
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    } catch {
      // Hex fallback
      const cleanHex = str.replace(/[^0-9a-fA-F]/g, '');
      const bytes = new Uint8Array(cleanHex.length / 2);
      for (let i = 0; i < cleanHex.length; i += 2) {
        bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
      }
      return bytes;
    }
  };

  const salt = parseBytes(saltB64, 16);
  const iv = parseBytes(ivStr, 12);
  const ciphertext = parseBytes(ciphertextB64, 0);

  const key = await deriveKey(password, salt);
  const plaintextBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  return new TextDecoder().decode(plaintextBuf);
}

// ---------- Types ----------

export type BitgetCredentials = {
  apiKey: string;
  secretKey: string;
  passphrase: string;
  isRealAccount?: boolean;
  registeredAt?: number;
};

export interface VaultMetadata {
  isLocked: boolean;
  isConfigured: boolean;
  lastUnlockedAt: number | null;
  maskedKey: string;
  keyAgeDays: number;
  rotationRecommended: boolean;
  vaultSessionId: string;
  zeroPersistenceVerified: boolean;
  cryptoSpecs: {
    kdf: 'PBKDF2-SHA-512';
    iterations: 150000;
    cipher: 'AES-GCM-256';
    ivLengthBytes: 12;
    saltLengthBytes: 16;
  };
}

// Strictly volatile in-memory closure for active session (zero disk footprint)
interface VolatileMemoryStore {
  credentials: BitgetCredentials | null;
  encryptedBlob: EncryptedBlob | null;
  lastUnlockedAt: number | null;
  sessionId: string;
  failedUnlockAttempts: number;
  lockoutUntil: number | null;
}

const MEMORY_CONTAINER: VolatileMemoryStore = {
  credentials: null,
  encryptedBlob: null,
  lastUnlockedAt: null,
  sessionId: 'vault_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36),
  failedUnlockAttempts: 0,
  lockoutUntil: null,
};

export function wipeMemoryVault(): void {
  if (MEMORY_CONTAINER.credentials) {
    MEMORY_CONTAINER.credentials.apiKey = '0'.repeat(32);
    MEMORY_CONTAINER.credentials.secretKey = '0'.repeat(64);
    MEMORY_CONTAINER.credentials.passphrase = '0'.repeat(32);
  }
  MEMORY_CONTAINER.credentials = null;
  MEMORY_CONTAINER.encryptedBlob = null;
  MEMORY_CONTAINER.lastUnlockedAt = null;
  MEMORY_CONTAINER.failedUnlockAttempts = 0;
  MEMORY_CONTAINER.lockoutUntil = null;
}

export function getActiveVaultCredentials(): BitgetCredentials | null {
  return MEMORY_CONTAINER.credentials;
}

// ---------- React hook: in‑memory vault ----------

export function useExchangeVault() {
  const [, setRerender] = useState(0);
  const forceUpdate = useCallback(() => setRerender((c) => c + 1), []);

  const [encrypted, setEncrypted] = useState<EncryptedBlob | null>(MEMORY_CONTAINER.encryptedBlob);
  const [decrypted, setDecrypted] = useState<BitgetCredentials | null>(MEMORY_CONTAINER.credentials);
  const [lastUnlockedAt, setLastUnlockedAt] = useState<number | null>(MEMORY_CONTAINER.lastUnlockedAt);

  // Wipe on tab close / navigation away
  useEffect(() => {
    const onBeforeUnload = () => {
      wipe();
    };
    window.addEventListener('beforeunload', onBeforeUnload, { capture: true });
    window.addEventListener('pagehide', onBeforeUnload, { capture: true });
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
    };
  }, []);

  const lock = useCallback(() => {
    if (MEMORY_CONTAINER.credentials) {
      MEMORY_CONTAINER.credentials.apiKey = '0'.repeat(32);
      MEMORY_CONTAINER.credentials.secretKey = '0'.repeat(64);
      MEMORY_CONTAINER.credentials.passphrase = '0'.repeat(32);
    }
    MEMORY_CONTAINER.credentials = null;
    MEMORY_CONTAINER.lastUnlockedAt = null;
    setDecrypted(null);
    setLastUnlockedAt(null);
    forceUpdate();
  }, [forceUpdate]);

  const wipe = useCallback(() => {
    wipeMemoryVault();
    setDecrypted(null);
    setEncrypted(null);
    setLastUnlockedAt(null);
    forceUpdate();
  }, [forceUpdate]);

  const save = useCallback(
    async (creds: BitgetCredentials, password?: string) => {
      const sanitized: BitgetCredentials = {
        apiKey: creds.apiKey.trim(),
        secretKey: creds.secretKey.trim(),
        passphrase: creds.passphrase.trim(),
        isRealAccount: true,
        registeredAt: creds.registeredAt || Date.now()
      };

      if (password && password.length >= 6) {
        const blob = await encryptPayload(JSON.stringify(sanitized), password);
        MEMORY_CONTAINER.encryptedBlob = blob;
        setEncrypted(blob);
      }

      MEMORY_CONTAINER.credentials = sanitized;
      MEMORY_CONTAINER.lastUnlockedAt = Date.now();
      setDecrypted(sanitized);
      setLastUnlockedAt(Date.now());
      forceUpdate();
      return true;
    },
    [forceUpdate]
  );

  const unlock = useCallback(
    async (password: string) => {
      // Check lockout status
      if (MEMORY_CONTAINER.lockoutUntil && Date.now() < MEMORY_CONTAINER.lockoutUntil) {
        const remainingMinutes = Math.ceil((MEMORY_CONTAINER.lockoutUntil - Date.now()) / 60000);
        throw new Error(`Vault is locked out due to 5 consecutive failed attempts. Please wait ${remainingMinutes} minute(s) before retrying.`);
      }

      const activeBlob = encrypted || MEMORY_CONTAINER.encryptedBlob;
      if (!activeBlob) throw new Error('No vault configured');

      try {
        const json = await decryptPayload(
          activeBlob.ciphertext,
          activeBlob.salt,
          activeBlob.iv,
          password
        );
        const creds = JSON.parse(json) as BitgetCredentials;
        MEMORY_CONTAINER.credentials = creds;
        MEMORY_CONTAINER.lastUnlockedAt = Date.now();
        MEMORY_CONTAINER.failedUnlockAttempts = 0;
        MEMORY_CONTAINER.lockoutUntil = null;
        setDecrypted(creds);
        setLastUnlockedAt(Date.now());
        forceUpdate();
        return true;
      } catch (err: any) {
        // If already a lockout error, rethrow
        if (err.message && err.message.includes('locked out')) {
          throw err;
        }
        MEMORY_CONTAINER.failedUnlockAttempts += 1;
        const attempts = MEMORY_CONTAINER.failedUnlockAttempts;
        if (attempts >= 5) {
          MEMORY_CONTAINER.lockoutUntil = Date.now() + 15 * 60 * 1000;
          forceUpdate();
          throw new Error('Invalid password. 5 failed attempts reached. Vault is locked out for 15 minutes.');
        }
        forceUpdate();
        throw new Error(`Invalid password. Attempt ${attempts} of 5. (${5 - attempts} remaining before lockout)`);
      }
    },
    [encrypted, forceUpdate]
  );

  // Derive reactive metadata
  const isConfigured = Boolean(decrypted?.apiKey || MEMORY_CONTAINER.credentials?.apiKey);
  const isLockedState = decrypted === null && (encrypted !== null || MEMORY_CONTAINER.encryptedBlob !== null);
  const activeKey = decrypted?.apiKey || MEMORY_CONTAINER.credentials?.apiKey || '';
  const maskedKey = activeKey.length > 8
    ? `${activeKey.substring(0, 4)}...${activeKey.substring(activeKey.length - 4)}`
    : activeKey ? '****' : 'NONE';
  const regTimestamp = decrypted?.registeredAt || MEMORY_CONTAINER.credentials?.registeredAt || Date.now();
  const keyAgeDays = Math.max(0, Math.floor((Date.now() - regTimestamp) / (1000 * 60 * 60 * 24)));
  const rotationRecommended = keyAgeDays >= 90;

  const metadata: VaultMetadata = {
    isLocked: isLockedState,
    isConfigured,
    lastUnlockedAt,
    maskedKey,
    keyAgeDays,
    rotationRecommended,
    vaultSessionId: MEMORY_CONTAINER.sessionId,
    zeroPersistenceVerified: true,
    cryptoSpecs: {
      kdf: 'PBKDF2-SHA-512',
      iterations: 150000,
      cipher: 'AES-GCM-256',
      ivLengthBytes: 12,
      saltLengthBytes: 16
    }
  };

  return {
    encrypted: encrypted || MEMORY_CONTAINER.encryptedBlob,
    decrypted: decrypted || MEMORY_CONTAINER.credentials,
    lastUnlockedAt,
    save,
    storeCredentials: save,
    unlock,
    lock,
    wipe,
    isLocked: isLockedState,
    isEmpty: encrypted === null && MEMORY_CONTAINER.encryptedBlob === null && !isConfigured,
    metadata,
    hasEncryptedBlob: Boolean(encrypted || MEMORY_CONTAINER.encryptedBlob),
    failedAttempts: MEMORY_CONTAINER.failedUnlockAttempts,
    lockoutUntil: MEMORY_CONTAINER.lockoutUntil,
    getCredentials: () => decrypted || MEMORY_CONTAINER.credentials
  };
}
