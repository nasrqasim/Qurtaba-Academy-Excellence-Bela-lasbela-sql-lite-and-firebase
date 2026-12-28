import { NextResponse } from 'next/server';
import { getDb, checkDatabaseIntegrity } from '@/lib/sqlite';

export const runtime = 'nodejs';

const TABLES = [
  'users',
  'students',
  'staff',
  'admissions',
  'classes',
  'subjects',
  'fees',
  'payroll',
  'notifications',
  'contact_messages',
  'programs',
  'assignments',
  'expenses',
  'facilities',
  'activities',
  'exams',
  'results',
  'attendance',
  'timetable',
  'role_permissions',
  'system_settings',
  'sync_queue',
  'audit_logs',
];

export async function GET() {
  try {
    const db = getDb();
    const integrity = checkDatabaseIntegrity();

    const collections: Record<string, { exists: boolean; count: number }> = {};
    let totalRecords = 0;

    for (const table of TABLES) {
      const hasDeletedAt = !['sync_queue', 'audit_logs'].includes(table);
      const sql = hasDeletedAt
        ? `SELECT COUNT(*) as c FROM ${table} WHERE deleted_at IS NULL`
        : `SELECT COUNT(*) as c FROM ${table}`;
      const row = db.prepare(sql).get() as { c: number };
      collections[table] = { exists: true, count: row.c };
      if (hasDeletedAt) totalRecords += row.c;
    }

    const teachersCount = (
      db.prepare(`SELECT COUNT(*) as c FROM staff WHERE department = 'Academic' AND deleted_at IS NULL`).get() as {
        c: number;
      }
    ).c;

    const pendingSync = (
      db.prepare(`SELECT COUNT(*) as c FROM sync_queue WHERE status = 'pending'`).get() as { c: number }
    ).c;

    const firebaseConfigured = Boolean(
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    );

    return NextResponse.json({
      ok: integrity.ok,
      provider: 'SQLite (Local Primary)',
      database: integrity.dbPath,
      sizeBytes: integrity.sizeBytes,
      integrity: integrity.result,
      totalRecords,
      teachersInStaffCollection: teachersCount,
      pendingSyncCount: pendingSync,
      firebaseConfigured,
      collections,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Health check failed';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
