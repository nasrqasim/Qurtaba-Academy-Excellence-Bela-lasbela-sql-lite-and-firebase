import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeResult } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM results WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Result not found' }, { status: 404 });
    return NextResponse.json(serializeResult(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load result' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM results WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Result not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE results SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'results', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Result deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete result' },
      { status: 500 }
    );
  }
}
