import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeActivity } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM activities WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Activity not found' }, { status: 404 });
    return NextResponse.json(serializeActivity(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load activity' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM activities WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Activity not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeActivity> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE activities SET title = ?, description = ?, image = ?, category = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(
        data.title ?? existing.title,
        data.description ?? existing.description,
        data.image ?? existing.image,
        data.category ?? existing.category,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM activities WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeActivity(row);
      enqueueSync(db, 'activities', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update activity' },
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
    const existing = db.prepare('SELECT * FROM activities WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Activity not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE activities SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'activities', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Activity deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete activity' },
      { status: 500 }
    );
  }
}
