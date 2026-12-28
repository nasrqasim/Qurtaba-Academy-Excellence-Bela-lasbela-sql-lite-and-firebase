import { NextResponse } from 'next/server';
import { getDb, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeFee } from '@/lib/serializers';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM fees WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Fee record not found' }, { status: 404 });
    return NextResponse.json(serializeFee(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load fee' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();

    const existing = db.prepare('SELECT * FROM fees WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Fee record not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;

    const amount = data.amount !== undefined ? fromMinorUnits(toMinorUnits(data.amount)) : existing.amount;
    const discount = data.discount !== undefined ? fromMinorUnits(toMinorUnits(data.discount)) : existing.discount;

    let updated: ReturnType<typeof serializeFee> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE fees SET
          student_name = ?, student_class = ?, student_section = ?, amount = ?, discount = ?,
          month = ?, paid_date = ?, payment_method = ?, status = ?, collector = ?, fee_type = ?,
          updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        data.studentName ?? existing.student_name,
        data.studentClass ?? existing.student_class,
        data.studentSection ?? existing.student_section,
        amount,
        discount,
        data.month ?? existing.month,
        data.paidDate ?? existing.paid_date,
        data.paymentMethod ?? existing.payment_method,
        data.status ?? existing.status,
        data.collector ?? existing.collector,
        data.feeType ?? existing.fee_type,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM fees WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeFee(row);
      enqueueSync(db, 'fees', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'UPDATE_FEE',
      entityType: 'fees',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update fee' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return PUT(request, context);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM fees WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Fee record not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE fees SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'fees', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'DELETE_FEE',
      entityType: 'fees',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Fee record deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete fee' },
      { status: 500 }
    );
  }
}
