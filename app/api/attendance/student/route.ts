import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { serializeAttendance } from '@/lib/serializers';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Student']);
    if (auth.error) return auth.error;

    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM attendance WHERE student_id = ? AND deleted_at IS NULL ORDER BY date DESC')
      .all(auth.user.id) as Record<string, any>[];

    const records = rows.map((r) => serializeAttendance(r)!);
    const total = records.length;
    const present = records.filter((r) => r.status === 'Present').length;
    const absent = records.filter((r) => r.status === 'Absent').length;
    const leave = records.filter((r) => r.status === 'Leave').length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 100;

    return NextResponse.json(
      {
        stats: { total, present, absent, leave, percentage },
        history: records,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load attendance' },
      { status: 500 }
    );
  }
}
