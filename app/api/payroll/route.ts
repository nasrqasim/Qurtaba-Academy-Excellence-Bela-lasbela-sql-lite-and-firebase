import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializePayroll } from '@/lib/serializers';
import { calculateNetPay, fromMinorUnits, toMinorUnits } from '@/lib/finance';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM payroll WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 500')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializePayroll(r)));
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch payroll' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const db = getDb();
    const body = await req.json();

    if (!body.employeeId || !body.employeeName || !body.month) {
      return NextResponse.json({ message: 'employeeId, employeeName, and month are required' }, { status: 400 });
    }

    const existing = db
      .prepare('SELECT id FROM payroll WHERE employee_id = ? AND month = ? AND deleted_at IS NULL')
      .get(body.employeeId, body.month);
    if (existing) {
      return NextResponse.json(
        { message: 'Payroll already generated for this employee and month' },
        { status: 400 }
      );
    }

    const id = generateId();
    const ts = nowIso();
    const basicSalary = fromMinorUnits(toMinorUnits(body.basicSalary || 0));
    const bonus = fromMinorUnits(toMinorUnits(body.bonus || 0));
    const deductions = fromMinorUnits(toMinorUnits(body.deductions || 0));
    const netPay =
      body.netPay !== undefined
        ? fromMinorUnits(toMinorUnits(body.netPay))
        : calculateNetPay(basicSalary, bonus, deductions);

    let created: ReturnType<typeof serializePayroll> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO payroll (
          id, employee_id, employee_name, month, basic_salary, bonus, deductions, net_pay,
          payment_date, status, created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        body.employeeId,
        body.employeeName,
        body.month,
        basicSalary,
        bonus,
        deductions,
        netPay,
        body.paymentDate ? new Date(body.paymentDate).toISOString() : null,
        body.status || 'Pending',
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM payroll WHERE id = ?').get(id) as Record<string, any>;
      created = serializePayroll(row);
      enqueueSync(db, 'payroll', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(req);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_PAYROLL',
      entityType: 'payroll',
      entityId: id,
      details: { employeeId: body.employeeId, month: body.month, netPay },
      ipAddress: getRequestIp(req),
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create payroll' },
      { status: 500 }
    );
  }
}
