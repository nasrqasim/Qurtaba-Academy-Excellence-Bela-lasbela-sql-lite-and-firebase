import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { calculatePercentage, fromMinorUnits, toMinorUnits } from '@/lib/finance';

export const runtime = 'nodejs';

function monthKey(d: Date) {
  return d.toLocaleString('en-US', { month: 'short' });
}

function lastNMonths(n: number) {
  const labels: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(d.toLocaleString('en-US', { month: 'short' }));
  }
  return labels;
}

export async function GET() {
  try {
    const db = getDb();
    const now = new Date();
    const monthStartIso = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const monthEndIso = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
    const labels = lastNMonths(6);

    const students = db
      .prepare(`SELECT id, full_name, father_name, phone, class, status FROM students WHERE deleted_at IS NULL AND status != 'Inactive'`)
      .all() as Array<Record<string, any>>;
    const classes = db
      .prepare('SELECT id, name, section, teacher, capacity FROM classes WHERE deleted_at IS NULL')
      .all() as Array<Record<string, any>>;
    const subjects = db
      .prepare('SELECT id, class FROM subjects WHERE deleted_at IS NULL')
      .all() as Array<Record<string, any>>;
    const teachers = db
      .prepare(`SELECT id, full_name FROM staff WHERE department = 'Academic' AND deleted_at IS NULL`)
      .all() as Array<Record<string, any>>;
    const allStaffCount = (
      db.prepare('SELECT COUNT(*) as c FROM staff WHERE deleted_at IS NULL').get() as { c: number }
    ).c;

    const examsCount = (
      db.prepare('SELECT COUNT(*) as c FROM exams WHERE deleted_at IS NULL').get() as { c: number }
    ).c;
    const assignmentsCount = (
      db.prepare('SELECT COUNT(*) as c FROM assignments WHERE deleted_at IS NULL').get() as { c: number }
    ).c;
    const parentBroadcasts = (
      db
        .prepare('SELECT COUNT(*) as c FROM notifications WHERE deleted_at IS NULL AND created_at >= ?')
        .get(monthStartIso) as { c: number }
    ).c;

    // Aggregated fee totals via SQLite (fast even at 100k+ records)
    const feeAgg = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS totalExpected,
                COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0) AS totalPaid
         FROM fees WHERE deleted_at IS NULL`
      )
      .get() as { totalExpected: number; totalPaid: number };

    const totalExpected = fromMinorUnits(toMinorUnits(feeAgg.totalExpected));
    const totalPaid = fromMinorUnits(toMinorUnits(feeAgg.totalPaid));
    const pendingDues = fromMinorUnits(Math.max(0, toMinorUnits(totalExpected) - toMinorUnits(totalPaid)));
    const feeRecoveryRate = calculatePercentage(totalPaid, totalExpected);

    const feeByStudentRows = db
      .prepare(
        `SELECT COALESCE(student_id, student_name) AS skey,
                student_name AS name,
                student_class AS cls,
                COALESCE(SUM(amount), 0) AS expected,
                COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0) AS paid
         FROM fees WHERE deleted_at IS NULL
         GROUP BY skey`
      )
      .all() as Array<{ skey: string; name: string; cls: string; expected: number; paid: number }>;

    const feeRecoveryBoard = feeByStudentRows
      .map((b) => {
        const pending = Math.max(0, b.expected - b.paid);
        return { ...b, pending, pe: calculatePercentage(b.paid, b.expected) };
      })
      .filter((b) => b.pending > 0)
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 8);

    // Attendance aggregation by student & class
    const attByStudentRows = db
      .prepare(
        `SELECT student_id, COUNT(*) as total,
                SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present
         FROM attendance WHERE deleted_at IS NULL GROUP BY student_id`
      )
      .all() as Array<{ student_id: string; total: number; present: number }>;
    const attMap = new Map(attByStudentRows.map((r) => [r.student_id, r]));
    const feeMap = new Map(feeByStudentRows.map((r) => [r.skey, r]));

    const riskWatchlist = students
      .slice(0, 500)
      .map((s) => {
        const fb = feeMap.get(s.id) || feeMap.get(s.full_name) || { expected: 0, paid: 0 };
        const pending = Math.max(0, fb.expected - fb.paid);
        const att = attMap.get(s.id);
        const attPct = att ? calculatePercentage(att.present, att.total) : 0;
        let risk = 0;
        if (att && attPct < 75) risk += 3;
        if (pending > 5000) risk += 3;
        else if (pending > 0) risk += 2;
        const parts: string[] = [];
        if (att && attPct < 75) parts.push(`Low attendance ${attPct}%`);
        if (pending > 0) parts.push(`Pending dues Rs. ${pending.toLocaleString()}`);
        return { name: s.full_name, class: s.class || '-', parts: parts.join(' | '), risk, pending, attPct };
      })
      .filter((r) => r.risk >= 2)
      .sort((a, b) => b.risk - a.risk)
      .slice(0, 6);

    // Class-wise insights via SQL
    const classStudentCounts = db
      .prepare(`SELECT COALESCE(class, 'Unassigned') as cls, COUNT(*) as cnt FROM students WHERE deleted_at IS NULL AND status != 'Inactive' GROUP BY cls`)
      .all() as Array<{ cls: string; cnt: number }>;
    const classAttCounts = db
      .prepare(`SELECT COALESCE(class, 'Unassigned') as cls, COUNT(*) as total, SUM(CASE WHEN status='Present' THEN 1 ELSE 0 END) as present FROM attendance WHERE deleted_at IS NULL GROUP BY cls`)
      .all() as Array<{ cls: string; total: number; present: number }>;
    const classPendingFees = db
      .prepare(`SELECT COALESCE(student_class, 'Unassigned') as cls, COALESCE(SUM(CASE WHEN status != 'Paid' THEN amount ELSE 0 END), 0) as pending FROM fees WHERE deleted_at IS NULL GROUP BY cls`)
      .all() as Array<{ cls: string; pending: number }>;
    const classResults = db
      .prepare(
        `SELECT COALESCE(s.class, 'Unassigned') as cls, AVG(CASE WHEN r.total_marks > 0 THEN (r.marks * 100.0 / r.total_marks) ELSE 0 END) as avgPct
         FROM results r LEFT JOIN students s ON s.id = r.student_id
         WHERE r.deleted_at IS NULL GROUP BY cls`
      )
      .all() as Array<{ cls: string; avgPct: number }>;

    const clsSet = new Set<string>([
      ...classStudentCounts.map((r) => r.cls),
      ...classAttCounts.map((r) => r.cls),
      ...classPendingFees.map((r) => r.cls),
    ]);
    const stMap = new Map(classStudentCounts.map((r) => [r.cls, r.cnt]));
    const caMap = new Map(classAttCounts.map((r) => [r.cls, r]));
    const cpMap = new Map(classPendingFees.map((r) => [r.cls, r.pending]));
    const crMap = new Map(classResults.map((r) => [r.cls, Math.round((r.avgPct || 0) * 10) / 10]));

    const classInsights = Array.from(clsSet)
      .map((cls) => {
        const ca = caMap.get(cls);
        const attendance = ca && ca.total ? calculatePercentage(ca.present, ca.total) : 0;
        const pending = cpMap.get(cls) || 0;
        return {
          class: cls,
          students: stMap.get(cls) || 0,
          attendance,
          resultAvg: crMap.has(cls) ? crMap.get(cls)! : null,
          pendingDues: pending,
          insight:
            ca && attendance < 75
              ? 'Attendance improvement required'
              : pending > 10000
                ? 'Fee recovery focus needed'
                : 'Stable',
        };
      })
      .sort((a, b) => b.students - a.students);

    const bestAttClass = classInsights.reduce<(typeof classInsights)[0] | null>(
      (best, c) => (!best || c.attendance > best.attendance ? c : best),
      null
    );
    const strongestClass = classInsights.reduce<(typeof classInsights)[0] | null>(
      (best, c) => (!best || c.students > best.students ? c : best),
      null
    );

    const capacity = Math.max(students.length, classes.length * 30, 100);
    const currentStudents = students.length;
    const sectionCount = classes.filter((c) => c.section).length || classes.length;

    const classesMissingSections = classes.filter((c) => !c.section).length;
    const classesWithSubjects = new Set(subjects.map((s) => s.class).filter(Boolean));
    const classesMissingSubjects = classes.filter((c) => !classesWithSubjects.has(c.name)).length;
    const incompleteProfiles = students.filter((s) => !s.father_name || !s.phone || !s.class).length;
    const assignedTeachers = new Set(classes.map((c) => c.teacher).filter(Boolean));
    const unassignedTeachers = teachers.filter((t) => !assignedTeachers.has(t.full_name)).length;

    // 6-month chart series
    const sixMonthsAgoIso = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();
    const admissionsByMonth = labels.map(() => 0);
    const withdrawalsByMonth = labels.map(() => 0);
    const recentAdmissions = db
      .prepare('SELECT status, created_at FROM admissions WHERE deleted_at IS NULL AND created_at >= ?')
      .all(sixMonthsAgoIso) as Array<{ status: string; created_at: string }>;
    recentAdmissions.forEach((a) => {
      const idx = labels.indexOf(monthKey(new Date(a.created_at)));
      if (idx >= 0) {
        if (a.status === 'Rejected' || a.status === 'Withdrawn') withdrawalsByMonth[idx]++;
        else admissionsByMonth[idx]++;
      }
    });

    const feeByMonth = labels.map(() => 0);
    const recentFees = db
      .prepare(`SELECT amount, created_at FROM fees WHERE deleted_at IS NULL AND status = 'Paid' AND created_at >= ?`)
      .all(sixMonthsAgoIso) as Array<{ amount: number; created_at: string }>;
    recentFees.forEach((f) => {
      const idx = labels.indexOf(monthKey(new Date(f.created_at)));
      if (idx >= 0) feeByMonth[idx] += Number(f.amount) || 0;
    });

    const expenseByMonth = labels.map(() => 0);
    const recentExpenses = db
      .prepare('SELECT amount, date FROM expenses WHERE deleted_at IS NULL AND date >= ?')
      .all(sixMonthsAgoIso) as Array<{ amount: number; date: string }>;
    recentExpenses.forEach((e) => {
      const idx = labels.indexOf(monthKey(new Date(e.date)));
      if (idx >= 0) expenseByMonth[idx] += Number(e.amount) || 0;
    });

    const monthAttRow = db
      .prepare(
        `SELECT COUNT(*) as total, SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present
         FROM attendance WHERE deleted_at IS NULL AND date_key >= ? AND date_key <= ?`
      )
      .get(monthStartIso, monthEndIso) as { total: number; present: number };
    const studentAttPct = monthAttRow.total ? calculatePercentage(monthAttRow.present, monthAttRow.total) : 0;

    const avgExamRow = db
      .prepare(
        `SELECT AVG(CASE WHEN total_marks > 0 THEN (marks * 100.0 / total_marks) ELSE 0 END) as avgScore
         FROM results WHERE deleted_at IS NULL`
      )
      .get() as { avgScore: number | null };
    const examPerfAvg = avgExamRow.avgScore !== null ? Math.round(avgExamRow.avgScore) : null;

    const growthScore = Math.min(
      100,
      Math.round(feeRecoveryRate * 0.4 + studentAttPct * 0.3 + (Math.min(currentStudents, capacity) / capacity) * 30)
    );

    return NextResponse.json({
      admissionReadiness: {
        capacity,
        currentStudents,
        availableSeats: Math.max(0, capacity - currentStudents),
        classes: classes.length,
        sections: sectionCount,
        strongestClass: strongestClass?.class || '-',
      },
      feeRecoveryBoard,
      riskWatchlist,
      classInsights,
      bestAttClass: bestAttClass?.class || '-',
      smartBlocks: { exams: examsCount, assignments: assignmentsCount, parentBroadcasts },
      principalSummary: {
        growthScore,
        feeRecoveryRate,
        pendingDues,
        studentAttPct,
        examPerfAvg,
        projectedAdmissions: Math.max(0, Math.round(admissionsByMonth[admissionsByMonth.length - 1] * 1.1)),
        projectedFeeRecovery: Math.round(pendingDues * 0.15),
        topClass: bestAttClass?.class || strongestClass?.class || '-',
      },
      forecast: {
        admissions: Math.max(0, admissionsByMonth[admissionsByMonth.length - 1]),
        revenue: Math.round(pendingDues * 0.15),
        expenses: expenseByMonth[expenseByMonth.length - 1] || 0,
        retention: calculatePercentage(students.filter((s) => s.status === 'Active').length, students.length || 1),
        feeMomentum:
          feeByMonth.length >= 2 && feeByMonth[feeByMonth.length - 2]
            ? Math.round(
                ((feeByMonth[feeByMonth.length - 1] - feeByMonth[feeByMonth.length - 2]) /
                  (feeByMonth[feeByMonth.length - 2] || 1)) *
                  100
              )
            : 0,
      },
      snapshot: {
        teachers: teachers.length,
        supportStaff: Math.max(0, allStaffCount - teachers.length),
        totalExpected,
        totalPaid,
        parentEngagement: parentBroadcasts,
      },
      operationalHealth: {
        classesMissingSections,
        classesMissingSubjects,
        incompleteProfiles,
        unassignedTeachers,
        missingSectionMapping: classesMissingSections,
      },
      charts: { labels, admissions: admissionsByMonth, withdrawals: withdrawalsByMonth, fees: feeByMonth, expenses: expenseByMonth },
      teacherPerformance: {
        topTeacher: teachers[0]?.full_name || null,
        needsReview: teachers.length > 1 ? teachers[teachers.length - 1]?.full_name : null,
        assignments: assignmentsCount,
      },
      marketingIdeas: [
        bestAttClass
          ? `Share ${bestAttClass.class} highest attendance story on school notice board and social media.`
          : 'Highlight recent student achievements on social media.',
        'Run a parent referral drive offering fee concession for every successful new admission.',
        'Refresh admission messaging with parent testimonials and result highlights.',
      ],
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to compute growth analytics';
    return NextResponse.json({ message }, { status: 500 });
  }
}
