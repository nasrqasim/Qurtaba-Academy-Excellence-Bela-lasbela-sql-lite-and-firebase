import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();

    const totalStudents = (
      db.prepare('SELECT COUNT(*) as c FROM students WHERE deleted_at IS NULL').get() as { c: number }
    ).c;
    const totalTeachers = (
      db
        .prepare(`SELECT COUNT(*) as c FROM staff WHERE department = 'Academic' AND deleted_at IS NULL`)
        .get() as { c: number }
    ).c;
    const totalStaff = (
      db.prepare('SELECT COUNT(*) as c FROM staff WHERE deleted_at IS NULL').get() as { c: number }
    ).c;
    const totalClasses = (
      db.prepare('SELECT COUNT(*) as c FROM classes WHERE deleted_at IS NULL').get() as { c: number }
    ).c;
    const pendingAdmissions = (
      db
        .prepare(`SELECT COUNT(*) as c FROM admissions WHERE status = 'Pending' AND deleted_at IS NULL`)
        .get() as { c: number }
    ).c;
    const notificationsCount = (
      db.prepare('SELECT COUNT(*) as c FROM notifications WHERE deleted_at IS NULL').get() as { c: number }
    ).c;

    const feeSumRow = db
      .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM fees WHERE status = 'Paid' AND deleted_at IS NULL`)
      .get() as { total: number };
    const expenseSumRow = db
      .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE deleted_at IS NULL`)
      .get() as { total: number };

    const feeCollections = fromMinorUnits(toMinorUnits(feeSumRow.total));
    const totalExpenses = fromMinorUnits(toMinorUnits(expenseSumRow.total));
    const totalRevenue = feeCollections;

    return NextResponse.json(
      {
        totalStudents,
        totalTeachers,
        totalStaff,
        totalClasses,
        pendingAdmissions,
        totalRevenue,
        feeCollections,
        totalExpenses,
        netBalance: fromMinorUnits(toMinorUnits(feeCollections) - toMinorUnits(totalExpenses)),
        notificationsCount,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load stats';
    return NextResponse.json({ message }, { status: 500 });
  }
}
