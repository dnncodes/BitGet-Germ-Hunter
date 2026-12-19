// src/server/firebaseAuthGuard.ts
// Cryptographic Firebase Auth ID Token verifier using Google's official x509 public certs.
// Requires ZERO service-account keys or Admin IAM permissions; works on Starter Tier & Cloud Run.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

// Admin accounts come from the ADMIN_EMAILS environment variable (comma-separated), never from source code.
export function getAdminEmails(): Set<string> {
  return new Set(
    String(process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseRuntimeConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    cachedConfig = {
      projectId: String(parsed.projectId || process.env.GOOGLE_CLOUD_PROJECT || '').trim(),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)').trim(),
    };
    return cachedConfig;
  } catch {
    cachedConfig = {
      projectId: String(process.env.GOOGLE_CLOUD_PROJECT || '').trim(),
      firestoreDatabaseId: String(process.env.FIRESTORE_DATABASE_ID || '(default)').trim(),
    };
    return cachedConfig;
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Firebase public certs (HTTP ${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(3600, Math.max(60, parseInt(maxAgeMatch[1], 10))) : 1800;

  certCache = {
    certs,
    expiresAtMs: Date.now() + maxAgeSec * 1000,
  };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  rawToken: string;
}

export async function verifyFirebaseIdToken(rawToken: string): Promise<VerifiedFirebaseUser | null> {
  const token = String(rawToken || '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;

    const { projectId } = getFirebaseRuntimeConfig();
    if (!projectId) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    const certs = await fetchGooglePublicCerts();
    const pemCert = certs[header.kid];
    if (!pemCert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signatureBuf = base64UrlDecode(parts[2]);
    if (!verifier.verify(pemCert, signatureBuf)) return null;

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    const emailVerified = payload.email_verified === true;
    const isAdmin = Boolean(email && emailVerified && getAdminEmails().has(String(email).toLowerCase()));

    return {
      uid: payload.sub,
      email,
      emailVerified,
      isAdmin,
      rawToken: token,
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const tok = authHeader.slice(7).trim();
    return tok.length > 20 ? tok : null;
  }
  const alt = String(req.headers['x-firebase-id-token'] || '').trim();
  return alt.length > 20 ? alt : null;
}

export async function authenticateExpressRequest(req: Request): Promise<VerifiedFirebaseUser | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifyFirebaseIdToken(token);
}
