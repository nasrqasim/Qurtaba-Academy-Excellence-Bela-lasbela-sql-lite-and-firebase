import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { serializeFee } from '@/lib/serializers';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Student']);
    if (auth.error) return auth.error;

    const db = getDb();
    const student = db
      .prepare('SELECT id, full_name FROM students WHERE id = ? AND deleted_at IS NULL')
      .get(auth.user.id) as { id: string; full_name: string } | undefined;

    if (!student) {
      return NextResponse.json({ message: 'Student profile not found' }, { status: 404 });
    }

    const rows = db
      .prepare(
        `SELECT * FROM fees
         WHERE deleted_at IS NULL AND (student_id = ? OR LOWER(student_name) = LOWER(?))
         ORDER BY created_at DESC`
      )
      .all(student.id, student.full_name) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeFee(r)), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch student fees';
    return NextResponse.json({ message }, { status: 500 });
  }
}
