import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeStudent } from '@/lib/serializers';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';
import { generateAdmissionNumber } from '@/lib/admission';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const conditions: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];

    const search = searchParams.get('search')?.trim();
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        '(full_name LIKE ? OR admission_number LIKE ? OR phone LIKE ? OR father_name LIKE ? OR verification_id LIKE ? OR certificate_number LIKE ?)'
      );
      params.push(like, like, like, like, like, like);
    }

    const studentClass = searchParams.get('class')?.trim();
    if (studentClass) {
      conditions.push('class = ?');
      params.push(studentClass);
    }

    const section = searchParams.get('section')?.trim();
    if (section) {
      conditions.push('section = ?');
      params.push(section);
    }

    const status = searchParams.get('status')?.trim();
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }

    const where = conditions.join(' AND ');
    const pagination = parsePagination(searchParams, 25, 100);

    if (pagination) {
      const rows = db
        .prepare(`SELECT * FROM students WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, pagination.skip) as Record<string, any>[];
      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM students WHERE ${where}`).get(...params) as { c: number }
      ).c;

      return NextResponse.json({
        data: rows.map((r) => serializeStudent(r)),
        pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
      });
    }

    const rows = db
      .prepare(`SELECT * FROM students WHERE ${where} ORDER BY created_at DESC LIMIT 500`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeStudent(r)), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch students';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();

    if (!data.fullName || !String(data.fullName).trim()) {
      return NextResponse.json({ message: 'Full name is required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const admissionNumber = data.admissionNumber?.trim() || generateAdmissionNumber();

    let hashedPassword: string | null = null;
    let loginEnabled = data.loginEnabled ? 1 : 0;
    if (data.password) {
      const alreadyHashed = /^\$2[aby]\$/.test(String(data.password));
      hashedPassword = alreadyHashed ? String(data.password) : await bcrypt.hash(String(data.password), 10);
      if (data.loginEnabled !== false) loginEnabled = 1;
    }

    const docs = Array.isArray(data.documents) ? data.documents.filter(Boolean) : [];
    const dob = data.dob ? new Date(data.dob).toISOString() : null;
    const admissionDate = data.admissionDate ? new Date(data.admissionDate).toISOString() : ts;

    let serialized: ReturnType<typeof serializeStudent> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO students (
          id, admission_number, full_name, father_name, father_phone, father_occupation, mother_name,
          cnic, dob, gender, address, phone, email, program, class, section, status, image, documents_json,
          admission_date, previous_school, previous_class, previous_marks, username, password, login_enabled,
          is_verified, verification_status, created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'enrolled', ?, ?, 1, 'pending')`
      ).run(
        id,
        admissionNumber,
        String(data.fullName).trim(),
        data.fatherName || null,
        data.fatherPhone || null,
        data.fatherOccupation || null,
        data.motherName || null,
        data.cnic || null,
        dob,
        data.gender || null,
        data.address || null,
        data.phone || null,
        data.email || null,
        data.program || null,
        data.class || null,
        data.section || null,
        ['Active', 'Inactive', 'Graduated'].includes(data.status) ? data.status : 'Active',
        data.image || null,
        JSON.stringify(docs),
        admissionDate,
        data.previousSchool || null,
        data.previousClass || null,
        data.previousMarks || null,
        data.username || null,
        hashedPassword,
        loginEnabled,
        ts,
        ts
      );

      const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, any>;
      serialized = serializeStudent(row);
      enqueueSync(db, 'students', id, 'upsert', serialized as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_STUDENT',
      entityType: 'students',
      entityId: id,
      details: { fullName: data.fullName, class: data.class },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Student created successfully', student: serialized }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create student';
    return NextResponse.json({ message }, { status: 500 });
  }
}
