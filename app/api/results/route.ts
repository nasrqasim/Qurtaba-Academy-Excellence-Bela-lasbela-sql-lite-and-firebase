import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeResult } from '@/lib/serializers';
import { calculateLetterGrade, calculatePercentage } from '@/lib/finance';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const db = getDb();
    const url = new URL(req.url);
    const examId = url.searchParams.get('examId')?.trim();
    const studentId = url.searchParams.get('studentId')?.trim();

    const conditions: string[] = ['r.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (examId) {
      conditions.push('r.exam_id = ?');
      params.push(examId);
    }
    if (studentId) {
      conditions.push('r.student_id = ?');
      params.push(studentId);
    }

    const rows = db
      .prepare(
        `SELECT r.*,
                s.full_name AS student_full_name, s.admission_number AS student_admission_number,
                s.class AS student_class, s.section AS student_section, s.father_name AS student_father_name,
                e.name AS exam_name, e.session AS exam_session, e.class AS exam_class,
                e.subject AS exam_subject, e.date AS exam_date, e.total_marks AS exam_total_marks
         FROM results r
         LEFT JOIN students s ON s.id = r.student_id
         LEFT JOIN exams e ON e.id = r.exam_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY r.created_at ASC
         LIMIT 1000`
      )
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeResult(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch results' },
      { status: 500 }
    );
  }
}

function upsertSingleResult(db: ReturnType<typeof getDb>, record: Record<string, any>, ts: string) {
  const { studentId, examId, subject, totalMarks, obtainedMarks, remarks } = record;
  const existing = db
    .prepare('SELECT * FROM results WHERE student_id = ? AND exam_id = ? AND deleted_at IS NULL')
    .get(studentId, examId) as Record<string, any> | undefined;

  if (subject) {
    const obtained = Number(obtainedMarks) || 0;
    const total = Number(totalMarks) || 100;
    const subGrade = calculateLetterGrade(Math.round(calculatePercentage(obtained, total, 0)));
    const entry = { name: String(subject), obtained, total, grade: subGrade };

    if (existing) {
      let subjects: Array<{ name: string; obtained: number; total: number; grade: string }> = [];
      try {
        subjects = JSON.parse(existing.subjects_json || '[]');
      } catch {
        subjects = [];
      }
      const idx = subjects.findIndex((s) => s.name.toLowerCase() === String(subject).toLowerCase());
      if (idx > -1) subjects[idx] = entry;
      else subjects.push(entry);

      const sumObtained = subjects.reduce((acc, s) => acc + (Number(s.obtained) || 0), 0);
      const sumTotal = subjects.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
      const overallGrade = calculateLetterGrade(Math.round(calculatePercentage(sumObtained, sumTotal, 0)));
      const nextVersion = (Number(existing.version) || 1) + 1;

      db.prepare(
        `UPDATE results SET subjects_json = ?, marks = ?, total_marks = ?, grade = ?, remarks = ?, updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        JSON.stringify(subjects),
        sumObtained,
        sumTotal,
        overallGrade,
        remarks !== undefined ? remarks : existing.remarks,
        ts,
        nextVersion,
        existing.id
      );
      const row = db.prepare('SELECT * FROM results WHERE id = ?').get(existing.id) as Record<string, any>;
      const ser = serializeResult(row);
      enqueueSync(db, 'results', existing.id, 'upsert', ser as Record<string, unknown>, nextVersion);
      return ser;
    } else {
      const id = generateId();
      db.prepare(
        `INSERT INTO results (id, student_id, exam_id, subjects_json, marks, practical_marks, total_marks, grade, remarks, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, studentId, examId, JSON.stringify([entry]), obtained, total, subGrade, remarks || '', ts, ts);
      const row = db.prepare('SELECT * FROM results WHERE id = ?').get(id) as Record<string, any>;
      const ser = serializeResult(row);
      enqueueSync(db, 'results', id, 'upsert', ser as Record<string, unknown>, 1);
      return ser;
    }
  } else {
    const subjects = Array.isArray(record.subjects) ? record.subjects : [];
    const marks = Number(record.marks) || 0;
    const practicalMarks = Number(record.practicalMarks) || 0;
    const total = Number(record.totalMarks) || 100;
    const grade = record.grade || calculateLetterGrade(Math.round(calculatePercentage(marks + practicalMarks, total, 0)));

    if (existing) {
      const nextVersion = (Number(existing.version) || 1) + 1;
      db.prepare(
        `UPDATE results SET subjects_json = ?, marks = ?, practical_marks = ?, total_marks = ?, grade = ?, remarks = ?, updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(JSON.stringify(subjects), marks, practicalMarks, total, grade, remarks || '', ts, nextVersion, existing.id);
      const row = db.prepare('SELECT * FROM results WHERE id = ?').get(existing.id) as Record<string, any>;
      const ser = serializeResult(row);
      enqueueSync(db, 'results', existing.id, 'upsert', ser as Record<string, unknown>, nextVersion);
      return ser;
    } else {
      const id = generateId();
      db.prepare(
        `INSERT INTO results (id, student_id, exam_id, subjects_json, marks, practical_marks, total_marks, grade, remarks, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, studentId, examId, JSON.stringify(subjects), marks, practicalMarks, total, grade, remarks || '', ts, ts);
      const row = db.prepare('SELECT * FROM results WHERE id = ?').get(id) as Record<string, any>;
      const ser = serializeResult(row);
      enqueueSync(db, 'results', id, 'upsert', ser as Record<string, unknown>, 1);
      return ser;
    }
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();
    const ts = nowIso();

    if (Array.isArray(body)) {
      let saved: Array<ReturnType<typeof serializeResult>> = [];
      const tx = db.transaction(() => {
        saved = body.map((rec) => upsertSingleResult(db, rec, ts));
      });
      tx();
      return NextResponse.json({ message: 'Results saved successfully', count: saved.length }, { status: 201 });
    } else {
      let saved: ReturnType<typeof serializeResult> = null;
      const tx = db.transaction(() => {
        saved = upsertSingleResult(db, body, ts);
      });
      tx();
      return NextResponse.json({ message: 'Result saved successfully', result: saved }, { status: 201 });
    }
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to save result' },
      { status: 500 }
    );
  }
}
