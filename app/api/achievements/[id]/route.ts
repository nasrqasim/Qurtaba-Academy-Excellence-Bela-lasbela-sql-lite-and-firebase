import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeAchievement } from '@/lib/serializers';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM achievements WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Achievement not found' }, { status: 404 });
    return NextResponse.json(serializeAchievement(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load achievement' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM achievements WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Achievement not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeAchievement> = null;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE achievements
         SET title = ?, student_name = ?, category = ?, date = ?, description = ?, image = ?, show_on_public = ?,
             updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        data.title ?? existing.title,
        data.studentName !== undefined ? data.studentName : existing.student_name,
        data.category ?? existing.category,
        data.date !== undefined ? data.date : existing.date,
        data.description !== undefined ? data.description : existing.description,
        data.image !== undefined ? data.image : existing.image,
        data.showOnPublic !== undefined ? (data.showOnPublic ? 1 : 0) : existing.show_on_public,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM achievements WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeAchievement(row);
      enqueueSync(db, 'achievements', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'UPDATE_ACHIEVEMENT',
      entityType: 'achievements',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update achievement' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return PUT(request, context);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM achievements WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Achievement not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE achievements SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'achievements', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'DELETE_ACHIEVEMENT',
      entityType: 'achievements',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Achievement deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete achievement' },
      { status: 500 }
    );
  }
}
