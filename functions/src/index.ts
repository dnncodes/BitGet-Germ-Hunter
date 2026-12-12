// functions/src/index.ts
// Exportable Firebase Functions v2 worker bundle for standalone GCP / Cloud Scheduler deployment.
// Reuses the exact deterministic quantitative engine and grounded narrative validator from src/engine/.

import crypto from 'node:crypto';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const ADMIN_EMAILS = new Set(['dnncodes@gmail.com', 'thengigidavid@gmail.com']);
import {
  dispatchTelegramAlert,
  runLiveScan,
} from '../../src/server/liveScanWorker';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const FINNHUB_API_KEY = defineSecret('FINNHUB_API_KEY');
const GOPLUS_API_KEY = defineSecret('GOPLUS_API_KEY');
const GOPLUS_SECRET_KEY = defineSecret('GOPLUS_SECRET_KEY');
const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');
const TELEGRAM_CHAT_ID = defineSecret('TELEGRAM_CHAT_ID');

const ALL_WORKER_SECRETS = [
  GEMINI_API_KEY,
  FINNHUB_API_KEY,
  GOPLUS_API_KEY,
  GOPLUS_SECRET_KEY,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_ID,
];

function hydrateWorkerSecrets() {
  process.env.GEMINI_API_KEY = GEMINI_API_KEY.value();
  process.env.FINNHUB_API_KEY = FINNHUB_API_KEY.value();
  process.env.GOPLUS_API_KEY = GOPLUS_API_KEY.value();
  process.env.GOPLUS_SECRET_KEY = GOPLUS_SECRET_KEY.value();
  process.env.TELEGRAM_BOT_TOKEN = TELEGRAM_BOT_TOKEN.value();
  process.env.TELEGRAM_CHAT_ID = TELEGRAM_CHAT_ID.value();
}

function timingSafeBearerMatch(providedHeader: string, expectedSecret: string): boolean {
  if (!expectedSecret) return false;
  const expectedHeader = `Bearer ${expectedSecret}`;
  const a = Buffer.from(providedHeader, 'utf8');
  const b = Buffer.from(expectedHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

if (getApps().length === 0) {
  initializeApp();
}

async function persistRunBatchToFirestore() {
  const db = getFirestore(process.env.FIRESTORE_DATABASE_ID || '(default)');
  const { run, snapshots } = await runLiveScan({ trigger: 'SCHEDULED' });

  const batch = db.batch();
  const runRef = db.collection('scan_runs').doc(run.runId);
  batch.set(runRef, {
    ...run,
    createdAt: Timestamp.now(),
  });

  for (const snap of snapshots) {
    const snapRef = db.collection('germ_snapshots').doc(snap.id);
    batch.set(snapRef, {
      ...snap,
      createdAt: Timestamp.now(),
    });
  }

  await batch.commit();

  // Dispatch deduplicated Rank #1 Telegram alert when a qualified top snapshot exists
  const topQualified = snapshots.find((s) => s.status === 'QUALIFIED');
  if (topQualified) {
    const dedupDocId = `${run.runId}_${topQualified.tokenId}_RANK_1`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const existingAlert = await db.collection('alert_deliveries').doc(dedupDocId).get();
    if (!existingAlert.exists) {
      const delivery = await dispatchTelegramAlert({
        snapshotId: topQualified.id,
        tier: 'RANK_1',
        channel: 'TELEGRAM',
      });
      await db.collection('alert_deliveries').doc(dedupDocId).set({
        ...delivery,
        alertId: dedupDocId,
        createdAt: Timestamp.now(),
      });
    }
  }

  return { run, snapshotCount: snapshots.length };
}

export const scheduledGoldenGermScan = onSchedule(
  {
    schedule: 'every 15 minutes',
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '512MiB',
    secrets: ALL_WORKER_SECRETS,
  },
  async () => {
    hydrateWorkerSecrets();
    await persistRunBatchToFirestore();
  }
);

export const manualGoldenGermScan = onRequest(
  {
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '512MiB',
    secrets: ALL_WORKER_SECRETS,
  },
  async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const expectedSecret = String(process.env.SCAN_TRIGGER_TOKEN || '');
    let authorized = expectedSecret ? timingSafeBearerMatch(authHeader, expectedSecret) : false;

    if (!authorized && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      if (idToken.length > 20) {
        try {
          const decoded = await getAuth().verifyIdToken(idToken);
          const email = String(decoded.email || '').toLowerCase();
          if (decoded.email_verified && ADMIN_EMAILS.has(email)) {
            authorized = true;
          }
        } catch {
          authorized = false;
        }
      }
    }

    if (!authorized) {
      res.status(401).json({ error: 'Unauthorized scan trigger. Provide a verified Admin Firebase ID token.' });
      return;
    }

    hydrateWorkerSecrets();
    const result = await persistRunBatchToFirestore();
    res.status(200).json({ ok: true, ...result });
  }
);
