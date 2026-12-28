import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeStaff } from '@/lib/serializers';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const department = searchParams.get('department')?.trim();
    const search = searchParams.get('search')?.trim();

    const conditions: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];

    if (department) {
      conditions.push('department = ?');
      params.push(department);
    }
    if (search) {
      const like = `%${search}%`;
      conditions.push('(full_name LIKE ? OR email LIKE ? OR emp_id LIKE ? OR designation LIKE ?)');
      params.push(like, like, like, like);
    }

    const where = conditions.join(' AND ');
    const pagination = parsePagination(searchParams, 25, 100);

    if (pagination) {
      const rows = db
        .prepare(`SELECT * FROM staff WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, pagination.skip) as Record<string, any>[];
      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM staff WHERE ${where}`).get(...params) as { c: number }
      ).c;

      return NextResponse.json({
        data: rows.map((r) => serializeStaff(r)),
        pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
      });
    }

    const rows = db
      .prepare(`SELECT * FROM staff WHERE ${where} ORDER BY created_at DESC LIMIT 500`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeStaff(r)), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch staff';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();

    if (!data.fullName || !data.email || !data.department || !data.designation) {
      return NextResponse.json(
        { message: 'fullName, email, department, and designation are required' },
        { status: 400 }
      );
    }

    const id = generateId();
    const ts = nowIso();
    const empId =
      data.empId?.trim() ||
      `EMP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const salary = fromMinorUnits(toMinorUnits(data.salary || 0));
    const joiningDate = data.joiningDate ? new Date(data.joiningDate).toISOString() : ts;

    let hashedPassword: string | null = null;
    let loginEnabled = data.loginEnabled ? 1 : 0;
    if (data.password) {
      const alreadyHashed = /^\$2[aby]\$/.test(String(data.password));
      hashedPassword = alreadyHashed ? String(data.password) : await bcrypt.hash(String(data.password), 10);
      if (data.loginEnabled !== false) loginEnabled = 1;
    }

    let created: ReturnType<typeof serializeStaff> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO staff (
          id, full_name, cnic, email, phone, department, designation, joining_date,
          salary, status, emp_id, username, password, login_enabled,
          created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.fullName).trim(),
        data.cnic || null,
        String(data.email).trim().toLowerCase(),
        data.phone || null,
        String(data.department).trim(),
        String(data.designation).trim(),
        joiningDate,
        salary,
        data.status || 'Active',
        empId,
        data.username || null,
        hashedPassword,
        loginEnabled,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(id) as Record<string, any>;
      created = serializeStaff(row);
      enqueueSync(db, 'staff', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_STAFF',
      entityType: 'staff',
      entityId: id,
      details: { fullName: data.fullName, empId, department: data.department },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create staff';
    return NextResponse.json({ message }, { status: 500 });
  }
}
