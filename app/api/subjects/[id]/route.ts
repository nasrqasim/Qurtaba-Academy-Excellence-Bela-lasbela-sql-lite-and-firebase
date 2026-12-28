import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeSubject } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM subjects WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Subject not found' }, { status: 404 });
    return NextResponse.json(serializeSubject(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load subject' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM subjects WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Subject not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeSubject> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE subjects SET name = ?, code = ?, type = ?, class = ?, description = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(
        data.name ?? existing.name,
        data.code ?? existing.code,
        data.type ?? existing.type,
        data.class ?? existing.class,
        data.description ?? existing.description,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM subjects WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeSubject(row);
      enqueueSync(db, 'subjects', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update subject' },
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
    const existing = db.prepare('SELECT * FROM subjects WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Subject not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE subjects SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'subjects', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Subject deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete subject' },
      { status: 500 }
    );
  }
}
