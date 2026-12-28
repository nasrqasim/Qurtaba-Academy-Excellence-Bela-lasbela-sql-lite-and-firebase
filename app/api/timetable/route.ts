import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeTimetable } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const className = searchParams.get('class')?.trim();
    const teacher = searchParams.get('teacher')?.trim();

    const conditions: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];
    if (className) {
      conditions.push('class = ?');
      params.push(className);
    }
    if (teacher) {
      conditions.push('teacher = ?');
      params.push(teacher);
    }

    const rows = db
      .prepare(`SELECT * FROM timetable WHERE ${conditions.join(' AND ')} ORDER BY start_time ASC`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeTimetable(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load timetable' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.class || !data.day || !data.subject || !data.teacher || !data.startTime || !data.endTime) {
      return NextResponse.json({ message: 'Missing required timetable fields' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeTimetable> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO timetable (id, class, day, subject, teacher, start_time, end_time, room, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, data.class, data.day, data.subject, data.teacher, data.startTime, data.endTime, data.room || null, ts, ts);
      const row = db.prepare('SELECT * FROM timetable WHERE id = ?').get(id) as Record<string, any>;
      created = serializeTimetable(row);
      enqueueSync(db, 'timetable', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Timetable entry saved successfully', routine: created }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to save timetable' },
      { status: 500 }
    );
  }
}
