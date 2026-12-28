import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeExam } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM exams WHERE deleted_at IS NULL ORDER BY date ASC')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeExam(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch exams' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.name || !data.class || !data.subject || !data.date) {
      return NextResponse.json({ message: 'name, class, subject, and date are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeExam> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO exams (
          id, name, session, class, subject, date, time, duration, total_marks, passing_marks, description,
          created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.name).trim(),
        data.session || '2024 - 2025',
        String(data.class).trim(),
        String(data.subject).trim(),
        new Date(data.date).toISOString(),
        data.time || '09:00 AM',
        Number(data.duration) || 180,
        Number(data.totalMarks) || 100,
        Number(data.passingMarks) || 33,
        data.description || null,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as Record<string, any>;
      created = serializeExam(row);
      enqueueSync(db, 'exams', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Exam scheduled successfully', exam: created }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create exam' },
      { status: 500 }
    );
  }
}
