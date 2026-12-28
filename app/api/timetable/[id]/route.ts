import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeTimetable } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM timetable WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Timetable entry not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeTimetable> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE timetable SET class = ?, day = ?, subject = ?, teacher = ?, start_time = ?, end_time = ?, room = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(
        data.class ?? existing.class,
        data.day ?? existing.day,
        data.subject ?? existing.subject,
        data.teacher ?? existing.teacher,
        data.startTime ?? existing.start_time,
        data.endTime ?? existing.end_time,
        data.room ?? existing.room,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM timetable WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeTimetable(row);
      enqueueSync(db, 'timetable', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update timetable' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM timetable WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Timetable entry not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE timetable SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'timetable', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Timetable entry deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete timetable' },
      { status: 500 }
    );
  }
}
