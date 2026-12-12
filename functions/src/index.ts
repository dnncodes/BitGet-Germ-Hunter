// functions/src/index.ts
// Exportable Firebase Functions v2 worker bundle for standalone GCP / Cloud Scheduler deployment.
// Reuses the exact deterministic quantitative engine and grounded narrative validator from src/engine/.

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import {
  dispatchTelegramAlert,
  runLiveScan,
} from '../../src/server/liveScanWorker';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');
const TELEGRAM_CHAT_ID = defineSecret('TELEGRAM_CHAT_ID');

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
    const delivery = await dispatchTelegramAlert({
      snapshotId: topQualified.id,
      tier: 'RANK_1',
      channel: 'TELEGRAM',
    });
    await db.collection('alert_deliveries').doc(delivery.alertId).set({
      ...delivery,
      createdAt: Timestamp.now(),
    });
  }

  return { run, snapshotCount: snapshots.length };
}

export const scheduledGoldenGermScan = onSchedule(
  {
    schedule: 'every 15 minutes',
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '512MiB',
    secrets: [GEMINI_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID],
  },
  async () => {
    process.env.GEMINI_API_KEY = GEMINI_API_KEY.value();
    process.env.TELEGRAM_BOT_TOKEN = TELEGRAM_BOT_TOKEN.value();
    process.env.TELEGRAM_CHAT_ID = TELEGRAM_CHAT_ID.value();
    await persistRunBatchToFirestore();
  }
);

export const manualGoldenGermScan = onRequest(
  {
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '512MiB',
    secrets: [GEMINI_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID],
  },
  async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const expectedSecret = process.env.SCAN_TRIGGER_TOKEN;
    if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
      res.status(401).json({ error: 'Unauthorized scan trigger.' });
      return;
    }

    process.env.GEMINI_API_KEY = GEMINI_API_KEY.value();
    process.env.TELEGRAM_BOT_TOKEN = TELEGRAM_BOT_TOKEN.value();
    process.env.TELEGRAM_CHAT_ID = TELEGRAM_CHAT_ID.value();

    const result = await persistRunBatchToFirestore();
    res.status(200).json({ ok: true, ...result });
  }
);
