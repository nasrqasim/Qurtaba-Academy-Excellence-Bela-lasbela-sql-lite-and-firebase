import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeAdmission } from '@/lib/serializers';
import { normalizeAdmissionBody } from '@/lib/admission';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();
    const { data, error } = normalizeAdmissionBody(body);

    if (error) {
      return NextResponse.json({ message: error }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const dob = data.dob ? new Date(data.dob).toISOString() : null;

    let admission: ReturnType<typeof serializeAdmission> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO admissions (
          id, full_name, father_name, mother_name, cnic, dob, gender, address, phone, email,
          previous_school, applied_program, applied_class, image, documents_json, status, applied_date,
          created_at, updated_at, version, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        data.fullName,
        data.fatherName || null,
        data.motherName || null,
        data.cnic || null,
        dob,
        data.gender || null,
        data.address || null,
        data.phone || null,
        data.email || null,
        data.previousSchool || null,
        data.appliedProgram || null,
        data.appliedClass || null,
        data.image || null,
        JSON.stringify(data.documents || []),
        ts,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id) as Record<string, any>;
      admission = serializeAdmission(row);
      enqueueSync(db, 'admissions', id, 'upsert', admission as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Application submitted successfully', admission }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to submit admission';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim();

    const conditions: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];
    if (status && status !== 'All') {
      conditions.push('status = ?');
      params.push(status);
    }

    const where = conditions.join(' AND ');
    const pagination = parsePagination(searchParams, 25, 100);

    if (pagination) {
      const rows = db
        .prepare(`SELECT * FROM admissions WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, pagination.limit, pagination.skip) as Record<string, any>[];
      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM admissions WHERE ${where}`).get(...params) as { c: number }
      ).c;
      return NextResponse.json({
        data: rows.map((r) => serializeAdmission(r)),
        pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
      });
    }

    const rows = db
      .prepare(`SELECT * FROM admissions WHERE ${where} ORDER BY created_at DESC LIMIT 500`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeAdmission(r)), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch admissions';
    return NextResponse.json({ message }, { status: 500 });
  }
}
