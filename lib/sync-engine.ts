import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getDb, generateId, nowIso } from '@/lib/sqlite';
import {
  FIRESTORE_COLLECTIONS,
  getFirebaseConfigStatus,
  getFirestoreClient,
} from '@/lib/firebase';

export interface SyncStatusSummary {
  firebase: ReturnType<typeof getFirebaseConfigStatus>;
  counts: {
    pending: number;
    processing: number;
    synced: number;
    failed: number;
    conflict: number;
  };
  lastSyncAt: string | null;
  recentHistory: Array<Record<string, any>>;
  pendingItems: Array<Record<string, any>>;
  conflictItems: Array<Record<string, any>>;
}

const VALID_ENTITY_TABLES = new Set(Object.keys(FIRESTORE_COLLECTIONS));

export function getSyncStatus(): SyncStatusSummary {
  const db = getDb();
  const firebase = getFirebaseConfigStatus();

  const statusRows = db
    .prepare('SELECT status, COUNT(*) as cnt FROM sync_queue GROUP BY status')
    .all() as Array<{ status: string; cnt: number }>;

  const counts = {
    pending: 0,
    processing: 0,
    synced: 0,
    failed: 0,
    conflict: 0,
  };
  for (const r of statusRows) {
    if (r.status in counts) {
      counts[r.status as keyof typeof counts] = r.cnt;
    }
  }

  const lastRow = db
    .prepare(
      `SELECT completed_at FROM sync_history WHERE status IN ('success', 'partial') ORDER BY completed_at DESC LIMIT 1`
    )
    .get() as { completed_at: string } | undefined;

  const recentHistory = db
    .prepare('SELECT * FROM sync_history ORDER BY started_at DESC LIMIT 15')
    .all() as Array<Record<string, any>>;

  const pendingItems = db
    .prepare(
      `SELECT id, entity_type, entity_id, operation, version, status, retry_count, next_retry_at, last_error, updated_at
       FROM sync_queue WHERE status IN ('pending', 'failed') ORDER BY updated_at ASC LIMIT 50`
    )
    .all() as Array<Record<string, any>>;

  const conflictItems = db
    .prepare(
      `SELECT id, entity_type, entity_id, operation, version, last_error, updated_at
       FROM sync_queue WHERE status = 'conflict' ORDER BY updated_at DESC LIMIT 50`
    )
    .all() as Array<Record<string, any>>;

  return {
    firebase,
    counts,
    lastSyncAt: lastRow?.completed_at || null,
    recentHistory,
    pendingItems,
    conflictItems,
  };
}

function computeNextRetryIso(retryCount: number): string {
  const delaySec = Math.min(60 * Math.pow(2, retryCount), 3600);
  return new Date(Date.now() + delaySec * 1000).toISOString();
}

export async function runSync(options?: {
  batchSize?: number;
  forceRetry?: boolean;
}): Promise<{
  status: 'success' | 'partial' | 'failed' | 'skipped';
  message: string;
  recordsPushed: number;
  conflicts: number;
  errors: string[];
}> {
  const db = getDb();
  const startedAt = nowIso();
  const historyId = generateId();
  const batchSize = Math.min(200, Math.max(1, options?.batchSize || 50));

  const firestore = getFirestoreClient();
  if (!firestore) {
    const msg =
      'Firebase credentials not configured yet. All records remain safely stored in local SQLite and queued for synchronization.';
    db.prepare(
      `INSERT INTO sync_history (id, direction, status, records_pushed, records_pulled, conflicts, errors_json, started_at, completed_at)
       VALUES (?, 'push', 'skipped', 0, 0, 0, ?, ?, ?)`
    ).run(historyId, JSON.stringify([msg]), startedAt, nowIso());
    return { status: 'skipped', message: msg, recordsPushed: 0, conflicts: 0, errors: [msg] };
  }

  const now = nowIso();
  const whereRetry = options?.forceRetry
    ? `status IN ('pending', 'failed')`
    : `(status = 'pending' OR (status = 'failed' AND (next_retry_at IS NULL OR next_retry_at <= ?)))`;

  const queueItems = (
    options?.forceRetry
      ? db.prepare(`SELECT * FROM sync_queue WHERE ${whereRetry} ORDER BY created_at ASC LIMIT ?`).all(batchSize)
      : db.prepare(`SELECT * FROM sync_queue WHERE ${whereRetry} ORDER BY created_at ASC LIMIT ?`).all(now, batchSize)
  ) as Array<Record<string, any>>;

  if (queueItems.length === 0) {
    db.prepare(
      `INSERT INTO sync_history (id, direction, status, records_pushed, records_pulled, conflicts, errors_json, started_at, completed_at)
       VALUES (?, 'push', 'success', 0, 0, 0, '[]', ?, ?)`
    ).run(historyId, startedAt, nowIso());
    return {
      status: 'success',
      message: 'Local database is already up to date with Firebase.',
      recordsPushed: 0,
      conflicts: 0,
      errors: [],
    };
  }

  let recordsPushed = 0;
  let conflicts = 0;
  const errors: string[] = [];

  for (const item of queueItems) {
    const collectionName = FIRESTORE_COLLECTIONS[item.entity_type];
    if (!collectionName || !VALID_ENTITY_TABLES.has(item.entity_type)) {
      db.prepare(`UPDATE sync_queue SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?`).run(
        `Unknown entity type: ${item.entity_type}`,
        nowIso(),
        item.id
      );
      continue;
    }

    try {
      db.prepare(`UPDATE sync_queue SET status = 'processing', updated_at = ? WHERE id = ?`).run(nowIso(), item.id);

      const ref = doc(firestore, collectionName, String(item.entity_id));
      const existingSnap = await getDoc(ref);

      if (existingSnap.exists()) {
        const remoteData = existingSnap.data();
        const remoteVersion = Number(remoteData?.version || 0);
        const localVersion = Number(item.version || 1);
        if (remoteVersion > localVersion) {
          conflicts++;
          db.prepare(
            `UPDATE sync_queue SET status = 'conflict', last_error = ?, updated_at = ? WHERE id = ?`
          ).run(
            `Conflict detected: remote version (${remoteVersion}) is newer than local version (${localVersion})`,
            nowIso(),
            item.id
          );
          continue;
        }
      }

      const payload = JSON.parse(item.payload_json || '{}');
      const syncTimestamp = nowIso();

      if (item.operation === 'delete') {
        await setDoc(
          ref,
          {
            id: item.entity_id,
            deleted: true,
            deletedAt: payload.deletedAt || syncTimestamp,
            version: Number(item.version || 1),
            syncedAt: syncTimestamp,
          },
          { merge: true }
        );
      } else {
        await setDoc(
          ref,
          {
            ...payload,
            id: item.entity_id,
            deleted: false,
            version: Number(item.version || 1),
            syncedAt: syncTimestamp,
          },
          { merge: true }
        );
      }

      // Mark synced in SQLite atomically
      const tx = db.transaction(() => {
        db.prepare(
          `UPDATE sync_queue SET status = 'synced', synced_at = ?, updated_at = ?, last_error = NULL WHERE id = ?`
        ).run(syncTimestamp, syncTimestamp, item.id);
        db.prepare(
          `UPDATE ${item.entity_type} SET sync_status = 'synced', synced_at = ? WHERE id = ?`
        ).run(syncTimestamp, item.entity_id);
      });
      tx();
      recordsPushed++;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unknown Firestore sync error';
      errors.push(`${item.entity_type}/${item.entity_id}: ${errMsg}`);
      const nextRetryCount = (Number(item.retry_count) || 0) + 1;
      db.prepare(
        `UPDATE sync_queue SET status = 'failed', retry_count = ?, next_retry_at = ?, last_error = ?, updated_at = ? WHERE id = ?`
      ).run(nextRetryCount, computeNextRetryIso(nextRetryCount), errMsg, nowIso(), item.id);
    }
  }

  const finalStatus: 'success' | 'partial' | 'failed' =
    errors.length === 0 && conflicts === 0
      ? 'success'
      : recordsPushed > 0
        ? 'partial'
        : 'failed';

  db.prepare(
    `INSERT INTO sync_history (id, direction, status, records_pushed, records_pulled, conflicts, errors_json, started_at, completed_at)
     VALUES (?, 'push', ?, ?, 0, ?, ?, ?, ?)`
  ).run(historyId, finalStatus, recordsPushed, conflicts, JSON.stringify(errors), startedAt, nowIso());

  return {
    status: finalStatus,
    message:
      finalStatus === 'success'
        ? `Synchronized ${recordsPushed} record(s) to Firebase.`
        : `Sync completed with status=${finalStatus} (pushed=${recordsPushed}, conflicts=${conflicts}, errors=${errors.length}).`,
    recordsPushed,
    conflicts,
    errors,
  };
}

export function resolveSyncConflict(queueId: string, resolution: 'keep_local' | 'discard_local'): boolean {
  const db = getDb();
  const item = db.prepare(`SELECT * FROM sync_queue WHERE id = ? AND status = 'conflict'`).get(queueId) as
    | Record<string, any>
    | undefined;
  if (!item) return false;

  const ts = nowIso();
  if (resolution === 'keep_local') {
    const bumpedVersion = (Number(item.version) || 1) + 10;
    db.prepare(
      `UPDATE sync_queue SET status = 'pending', version = ?, last_error = NULL, updated_at = ? WHERE id = ?`
    ).run(bumpedVersion, ts, queueId);
  } else {
    db.prepare(`UPDATE sync_queue SET status = 'synced', synced_at = ?, last_error = 'Resolved: discarded local', updated_at = ? WHERE id = ?`).run(
      ts,
      ts,
      queueId
    );
  }
  return true;
}
