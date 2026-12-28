import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeNotification } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM notifications WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Notification not found' }, { status: 404 });
    return NextResponse.json(serializeNotification(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load notification' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM notifications WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Notification not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeNotification> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE notifications SET title = ?, message = ?, type = ?, target_group = ?, date = ?, priority = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(
        data.title ?? existing.title,
        data.message ?? existing.message,
        data.type ?? existing.type,
        data.targetGroup ?? existing.target_group,
        data.date ?? existing.date,
        data.priority !== undefined ? (data.priority ? 1 : 0) : existing.priority,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeNotification(row);
      enqueueSync(db, 'notifications', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update notification' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM notifications WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Notification not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE notifications SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'notifications', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Notification deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete notification' },
      { status: 500 }
    );
  }
}
