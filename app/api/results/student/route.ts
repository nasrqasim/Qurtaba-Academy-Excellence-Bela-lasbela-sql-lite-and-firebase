import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { serializeResult } from '@/lib/serializers';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Student']);
    if (auth.error) return auth.error;

    const db = getDb();
    const rows = db
      .prepare(
        `SELECT r.*, e.name AS exam_name, e.session AS exam_session, e.class AS exam_class,
                e.subject AS exam_subject, e.date AS exam_date, e.total_marks AS exam_total_marks
         FROM results r
         LEFT JOIN exams e ON e.id = r.exam_id
         WHERE r.student_id = ? AND r.deleted_at IS NULL
         ORDER BY r.created_at DESC`
      )
      .all(auth.user.id) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeResult(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load student results' },
      { status: 500 }
    );
  }
}
