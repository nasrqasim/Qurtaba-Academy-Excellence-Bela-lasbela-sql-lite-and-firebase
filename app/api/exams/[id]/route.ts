import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeExam } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Exam not found' }, { status: 404 });
    return NextResponse.json(serializeExam(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch exam' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();
    const existing = db.prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Exam not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let updated: ReturnType<typeof serializeExam> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE exams SET
          name = ?, session = ?, class = ?, subject = ?, date = ?, time = ?, duration = ?,
          total_marks = ?, passing_marks = ?, description = ?, updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        data.name ?? existing.name,
        data.session ?? existing.session,
        data.class ?? existing.class,
        data.subject ?? existing.subject,
        data.date ? new Date(data.date).toISOString() : existing.date,
        data.time ?? existing.time,
        data.duration !== undefined ? Number(data.duration) : existing.duration,
        data.totalMarks !== undefined ? Number(data.totalMarks) : existing.total_marks,
        data.passingMarks !== undefined ? Number(data.passingMarks) : existing.passing_marks,
        data.description ?? existing.description,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeExam(row);
      enqueueSync(db, 'exams', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update exam' },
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
    const existing = db.prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Exam not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE exams SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'exams', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Exam deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete exam' },
      { status: 500 }
    );
  }
}
