import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeAttendance } from '@/lib/serializers';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const dateQuery = searchParams.get('date')?.trim();
    const classQuery = searchParams.get('class')?.trim();
    const studentIdQuery = searchParams.get('studentId')?.trim();
    const fromDate = searchParams.get('from')?.trim();
    const toDate = searchParams.get('to')?.trim();

    const conditions: string[] = ['a.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (studentIdQuery) {
      conditions.push('a.student_id = ?');
      params.push(studentIdQuery);
    }
    if (dateQuery) {
      conditions.push('a.date_key = ?');
      params.push(dateQuery.slice(0, 10));
    }
    if (fromDate) {
      conditions.push('a.date_key >= ?');
      params.push(fromDate.slice(0, 10));
    }
    if (toDate) {
      conditions.push('a.date_key <= ?');
      params.push(toDate.slice(0, 10));
    }
    if (classQuery) {
      conditions.push('a.class = ?');
      params.push(classQuery);
    }

    const where = conditions.join(' AND ');
    const baseSelect = `
      SELECT a.*, s.full_name AS student_full_name, s.admission_number AS student_admission_number,
             s.class AS student_class, s.section AS student_section
      FROM attendance a
      LEFT JOIN students s ON s.id = a.student_id
      WHERE ${where}
      ORDER BY a.date DESC
    `;

    const pagination = parsePagination(searchParams, 50, 200);
    if (pagination) {
      const rows = db
        .prepare(`${baseSelect} LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, pagination.skip) as Record<string, any>[];
      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM attendance a WHERE ${where}`).get(...params) as { c: number }
      ).c;

      return NextResponse.json({
        data: rows.map((r) => serializeAttendance(r)),
        pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
      });
    }

    const rows = db.prepare(`${baseSelect} LIMIT 1000`).all(...params) as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeAttendance(r)));
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch attendance' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const db = getDb();
    const body = await req.json();
    const records = Array.isArray(body) ? body : [body];
    const ts = nowIso();

    const saved: Array<ReturnType<typeof serializeAttendance>> = [];

    const tx = db.transaction(() => {
      for (const rec of records) {
        if (!rec.studentId || !rec.class || !rec.date || !rec.status) continue;
        const dateIso = new Date(rec.date).toISOString();
        const dateKey = dateIso.slice(0, 10);

        const existing = db
          .prepare('SELECT * FROM attendance WHERE student_id = ? AND date_key = ? AND deleted_at IS NULL')
          .get(rec.studentId, dateKey) as Record<string, any> | undefined;

        if (existing) {
          const nextVersion = (Number(existing.version) || 1) + 1;
          db.prepare(
            `UPDATE attendance SET class = ?, date = ?, status = ?, remarks = ?, updated_at = ?, version = ?, sync_status = 'pending'
             WHERE id = ?`
          ).run(rec.class, dateIso, rec.status, rec.remarks || null, ts, nextVersion, existing.id);
          const row = db.prepare('SELECT * FROM attendance WHERE id = ?').get(existing.id) as Record<string, any>;
          const ser = serializeAttendance(row);
          saved.push(ser);
          enqueueSync(db, 'attendance', existing.id, 'upsert', ser as Record<string, unknown>, nextVersion);
        } else {
          const id = generateId();
          db.prepare(
            `INSERT INTO attendance (id, student_id, class, date, date_key, status, remarks, created_at, updated_at, version, sync_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
          ).run(id, rec.studentId, rec.class, dateIso, dateKey, rec.status, rec.remarks || null, ts, ts);
          const row = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id) as Record<string, any>;
          const ser = serializeAttendance(row);
          saved.push(ser);
          enqueueSync(db, 'attendance', id, 'upsert', ser as Record<string, unknown>, 1);
        }
      }
    });
    tx();

    return NextResponse.json(Array.isArray(body) ? saved : saved[0]);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save attendance' },
      { status: 500 }
    );
  }
}
