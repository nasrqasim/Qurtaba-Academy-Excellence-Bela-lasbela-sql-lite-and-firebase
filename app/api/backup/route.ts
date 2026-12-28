import { NextResponse } from 'next/server';
import {
  checkDatabaseIntegrity,
  createBackup,
  listBackups,
  restoreBackup,
  writeAuditLog,
} from '@/lib/sqlite';
import { requireAuth, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Super Admin', 'Admin']);
    if (auth.error) return auth.error;

    const integrity = checkDatabaseIntegrity();
    const backups = listBackups();
    return NextResponse.json({ integrity, backups }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to list backups' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = requireAuth(request, ['Super Admin']);
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const action = body.action || 'create';

    if (action === 'restore') {
      if (!body.filename) {
        return NextResponse.json({ message: 'Backup filename is required' }, { status: 400 });
      }
      const result = await restoreBackup(String(body.filename));
      writeAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        actorName: auth.user.name,
        action: 'DB_RESTORE',
        entityType: 'database',
        details: result,
        ipAddress: getRequestIp(request),
      });
      return NextResponse.json(
        { message: 'Database restored successfully', ...result, backups: listBackups() },
        { status: 200 }
      );
    }

    const backup = await createBackup(body.label ? String(body.label) : undefined);
    writeAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      actorName: auth.user.name,
      action: 'DB_BACKUP',
      entityType: 'database',
      details: { filename: backup.filename, sizeBytes: backup.sizeBytes },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(
      { message: 'Backup created successfully', backup, backups: listBackups() },
      { status: 201 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Backup operation failed' },
      { status: 500 }
    );
  }
}
