import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { serializePayroll } from '@/lib/serializers';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Staff', 'Teacher']);
    if (auth.error) return auth.error;

    const db = getDb();
    const staffMember = db
      .prepare('SELECT id, emp_id, salary, status FROM staff WHERE id = ? AND deleted_at IS NULL')
      .get(auth.user.id) as { id: string; emp_id: string; salary: number; status: string } | undefined;

    if (!staffMember) {
      return NextResponse.json({ message: 'Staff profile not found' }, { status: 404 });
    }

    const rows = db
      .prepare('SELECT * FROM payroll WHERE employee_id = ? AND deleted_at IS NULL ORDER BY created_at DESC')
      .all(staffMember.emp_id) as Record<string, any>[];

    return NextResponse.json(
      {
        salary: Number(staffMember.salary) || 0,
        status: staffMember.status,
        history: rows.map((r) => serializePayroll(r)),
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch staff payroll' },
      { status: 500 }
    );
  }
}
