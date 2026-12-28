import { NextResponse } from 'next/server';
import { getSyncStatus, runSync, resolveSyncConflict } from '@/lib/sync-engine';
import { requireAuth, getRequestIp } from '@/lib/auth-guard';
import { writeAuditLog } from '@/lib/sqlite';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const summary = getSyncStatus();
    return NextResponse.json(summary, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load sync status' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = requireAuth(request, ['Super Admin', 'Admin']);
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const action = body.action || 'sync';

    if (action === 'resolve') {
      const { queueId, resolution } = body;
      if (!queueId || !['keep_local', 'discard_local'].includes(resolution)) {
        return NextResponse.json(
          { message: 'queueId and valid resolution (keep_local | discard_local) required' },
          { status: 400 }
        );
      }
      const ok = resolveSyncConflict(queueId, resolution);
      if (!ok) {
        return NextResponse.json({ message: 'Conflict item not found' }, { status: 404 });
      }
      writeAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        actorName: auth.user.name,
        action: 'SYNC_RESOLVE_CONFLICT',
        entityType: 'sync_queue',
        entityId: queueId,
        details: { resolution },
        ipAddress: getRequestIp(request),
      });
      return NextResponse.json({ message: 'Conflict resolved', status: getSyncStatus() }, { status: 200 });
    }

    const result = await runSync({
      batchSize: Number(body.batchSize) || 50,
      forceRetry: action === 'retry',
    });

    writeAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      actorName: auth.user.name,
      action: action === 'retry' ? 'SYNC_RETRY' : 'SYNC_RUN',
      entityType: 'sync_queue',
      details: { status: result.status, recordsPushed: result.recordsPushed, conflicts: result.conflicts },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ ...result, summary: getSyncStatus() }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Sync execution failed' },
      { status: 500 }
    );
  }
}
