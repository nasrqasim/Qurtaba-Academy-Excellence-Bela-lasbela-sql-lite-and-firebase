import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializePayroll } from '@/lib/serializers';
import { calculateNetPay, fromMinorUnits, toMinorUnits } from '@/lib/finance';

export const runtime = 'nodejs';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const body = await req.json();

    const existing = db.prepare('SELECT * FROM payroll WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Payroll record not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const basicSalary =
      body.basicSalary !== undefined ? fromMinorUnits(toMinorUnits(body.basicSalary)) : existing.basic_salary;
    const bonus = body.bonus !== undefined ? fromMinorUnits(toMinorUnits(body.bonus)) : existing.bonus;
    const deductions =
      body.deductions !== undefined ? fromMinorUnits(toMinorUnits(body.deductions)) : existing.deductions;
    const netPay =
      body.netPay !== undefined
        ? fromMinorUnits(toMinorUnits(body.netPay))
        : calculateNetPay(basicSalary, bonus, deductions);

    let updated: ReturnType<typeof serializePayroll> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE payroll SET
          basic_salary = ?, bonus = ?, deductions = ?, net_pay = ?, payment_date = ?, status = ?,
          updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        basicSalary,
        bonus,
        deductions,
        netPay,
        body.paymentDate !== undefined
          ? body.paymentDate
            ? new Date(body.paymentDate).toISOString()
            : null
          : existing.payment_date,
        body.status ?? existing.status,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM payroll WHERE id = ?').get(id) as Record<string, any>;
      updated = serializePayroll(row);
      enqueueSync(db, 'payroll', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update payroll' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  return PUT(req, context);
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM payroll WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Payroll record not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE payroll SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'payroll', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Payroll record deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete payroll' },
      { status: 500 }
    );
  }
}
