import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeStaff } from '@/lib/serializers';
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
    const row = db.prepare('SELECT * FROM staff WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Staff member not found' }, { status: 404 });
    return NextResponse.json(serializeStaff(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch staff' },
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

    const existing = db.prepare('SELECT * FROM staff WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Staff member not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;

    let hashedPassword = existing.password;
    if (data.password) {
      const alreadyHashed = /^\$2[aby]\$/.test(String(data.password));
      hashedPassword = alreadyHashed ? String(data.password) : await bcrypt.hash(String(data.password), 10);
    }

    const salary = data.salary !== undefined ? fromMinorUnits(toMinorUnits(data.salary)) : existing.salary;
    const loginEnabled =
      data.loginEnabled !== undefined ? (data.loginEnabled ? 1 : 0) : existing.login_enabled;

    let updated: ReturnType<typeof serializeStaff> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE staff SET
          full_name = ?, cnic = ?, email = ?, phone = ?, department = ?, designation = ?,
          joining_date = ?, salary = ?, status = ?, username = ?, password = ?, login_enabled = ?,
          updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        data.fullName ?? existing.full_name,
        data.cnic ?? existing.cnic,
        data.email ? String(data.email).trim().toLowerCase() : existing.email,
        data.phone ?? existing.phone,
        data.department ?? existing.department,
        data.designation ?? existing.designation,
        data.joiningDate ? new Date(data.joiningDate).toISOString() : existing.joining_date,
        salary,
        data.status ?? existing.status,
        data.username !== undefined ? data.username || null : existing.username,
        hashedPassword,
        loginEnabled,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeStaff(row);
      enqueueSync(db, 'staff', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'UPDATE_STAFF',
      entityType: 'staff',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update staff' },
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
    const existing = db.prepare('SELECT * FROM staff WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Staff member not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE staff SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'staff', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'DELETE_STAFF',
      entityType: 'staff',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Staff deleted' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete staff' },
      { status: 500 }
    );
  }
}
