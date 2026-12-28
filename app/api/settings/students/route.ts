import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, full_name, admission_number, class, username, login_enabled
         FROM students WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 500`
      )
      .all() as Array<Record<string, any>>;

    const formatted = rows.map((s) => ({
      _id: s.id,
      id: s.id,
      fullName: s.full_name,
      admissionNumber: s.admission_number || String(s.id).slice(-6).toUpperCase(),
      class: s.class || '',
      username: s.username || '',
      loginEnabled: Boolean(s.login_enabled),
    }));

    return NextResponse.json(formatted, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load student accounts' },
      { status: 500 }
    );
  }
}
