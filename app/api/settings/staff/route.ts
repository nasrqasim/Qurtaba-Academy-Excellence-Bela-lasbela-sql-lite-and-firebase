import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, full_name, emp_id, department, designation, username, login_enabled
         FROM staff WHERE department != 'Academic' AND deleted_at IS NULL ORDER BY created_at DESC`
      )
      .all() as Array<Record<string, any>>;

    const formatted = rows.map((s) => ({
      _id: s.id,
      id: s.id,
      fullName: s.full_name,
      empId: s.emp_id,
      department: s.department,
      designation: s.designation,
      username: s.username || '',
      loginEnabled: Boolean(s.login_enabled),
    }));

    return NextResponse.json(formatted, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load staff accounts' },
      { status: 500 }
    );
  }
}
