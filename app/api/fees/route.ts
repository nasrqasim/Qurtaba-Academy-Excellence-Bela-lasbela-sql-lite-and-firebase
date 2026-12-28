import { NextResponse } from 'next/server';
import { getDb, generateId, getNextSequence, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeFee } from '@/lib/serializers';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get('studentId')?.trim();
    const studentName = searchParams.get('studentName')?.trim();
    const studentClass = searchParams.get('studentClass')?.trim();
    const status = searchParams.get('status')?.trim();
    const month = searchParams.get('month')?.trim();

    const conditions: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];

    if (studentId) {
      conditions.push('student_id = ?');
      params.push(studentId);
    }
    if (studentName) {
      conditions.push('student_name LIKE ?');
      params.push(`%${studentName}%`);
    }
    if (studentClass) {
      conditions.push('student_class = ?');
      params.push(studentClass);
    }
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (month) {
      conditions.push('month = ?');
      params.push(month);
    }

    const where = conditions.join(' AND ');
    const pagination = parsePagination(searchParams, 25, 100);

    if (pagination) {
      const rows = db
        .prepare(`SELECT * FROM fees WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, pagination.skip) as Record<string, any>[];
      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM fees WHERE ${where}`).get(...params) as { c: number }
      ).c;

      return NextResponse.json({
        data: rows.map((r) => serializeFee(r)),
        pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
      });
    }

    const rows = db
      .prepare(`SELECT * FROM fees WHERE ${where} ORDER BY created_at DESC LIMIT 500`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeFee(r)), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch fees';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();

    if (!data.studentName || !data.studentClass || !data.month || !data.paymentMethod) {
      return NextResponse.json(
        { message: 'studentName, studentClass, month, and paymentMethod are required' },
        { status: 400 }
      );
    }

    const amount = fromMinorUnits(toMinorUnits(data.amount));
    const discount = fromMinorUnits(toMinorUnits(data.discount || 0));
    const advanceAmount = fromMinorUnits(toMinorUnits(data.advanceAmount || 0));
    if (amount < 0) {
      return NextResponse.json({ message: 'Fee amount cannot be negative' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const transactionId =
      data.transactionId?.trim() || `RCP-${getNextSequence('receiptNumber', 1000)}`;
    const paidDate = data.paidDate || ts.split('T')[0];

    // Verify optional studentId exists to satisfy FK safely
    let validStudentId: string | null = null;
    if (data.studentId) {
      const exists = db
        .prepare('SELECT id FROM students WHERE id = ? AND deleted_at IS NULL')
        .get(String(data.studentId));
      if (exists) validStudentId = String(data.studentId);
    }

    let created: ReturnType<typeof serializeFee> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO fees (
          id, student_id, student_name, student_class, student_section, amount, discount, advance_amount,
          month, paid_date, payment_method, status, transaction_id, collector, fee_type,
          created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        validStudentId,
        String(data.studentName).trim(),
        String(data.studentClass).trim(),
        String(data.studentSection || '').trim(),
        amount,
        discount,
        advanceAmount,
        String(data.month).trim(),
        paidDate,
        String(data.paymentMethod).trim(),
        data.status || 'Paid',
        transactionId,
        String(data.collector || '').trim(),
        String(data.feeType || 'Monthly Fee').trim(),
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM fees WHERE id = ?').get(id) as Record<string, any>;
      created = serializeFee(row);
      enqueueSync(db, 'fees', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_FEE',
      entityType: 'fees',
      entityId: id,
      details: { studentName: data.studentName, amount, transactionId },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create fee';
    return NextResponse.json({ message }, { status: 500 });
  }
}
