import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeStudent } from '@/lib/serializers';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) {
      return NextResponse.json({ message: 'Student not found' }, { status: 404 });
    }
    return NextResponse.json(serializeStudent(row), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch student';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const data = await request.json();

    const existing = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) {
      return NextResponse.json({ message: 'Student not found' }, { status: 404 });
    }

    const fieldMap: Record<string, string> = {
      admissionNumber: 'admission_number',
      fullName: 'full_name',
      fatherName: 'father_name',
      fatherPhone: 'father_phone',
      fatherOccupation: 'father_occupation',
      motherName: 'mother_name',
      cnic: 'cnic',
      dob: 'dob',
      gender: 'gender',
      address: 'address',
      phone: 'phone',
      email: 'email',
      program: 'program',
      class: 'class',
      section: 'section',
      status: 'status',
      image: 'image',
      admissionDate: 'admission_date',
      previousSchool: 'previous_school',
      previousClass: 'previous_class',
      previousMarks: 'previous_marks',
      username: 'username',
      verificationStatus: 'verification_status',
      passingYear: 'passing_year',
      certificateNumber: 'certificate_number',
      verificationRemarks: 'verification_remarks',
      verifiedBy: 'verified_by',
    };

    const sets: string[] = [];
    const values: unknown[] = [];

    for (const [key, col] of Object.entries(fieldMap)) {
      if (data[key] !== undefined) {
        sets.push(`${col} = ?`);
        values.push(data[key]);
      }
    }

    if (data.documents !== undefined) {
      sets.push('documents_json = ?');
      values.push(JSON.stringify(Array.isArray(data.documents) ? data.documents.filter(Boolean) : []));
    }

    if (data.loginEnabled !== undefined) {
      sets.push('login_enabled = ?');
      values.push(data.loginEnabled ? 1 : 0);
    }

    if (data.password) {
      const alreadyHashed = /^\$2[aby]\$/.test(String(data.password));
      const hashed = alreadyHashed ? String(data.password) : await bcrypt.hash(String(data.password), 10);
      sets.push('password = ?');
      values.push(hashed);
    }

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    sets.push('updated_at = ?', 'version = ?', "sync_status = 'pending'");
    values.push(ts, nextVersion, id);

    let updated: ReturnType<typeof serializeStudent> = null;
    const tx = db.transaction(() => {
      db.prepare(`UPDATE students SET ${sets.join(', ')} WHERE id = ?`).run(...values);
      const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeStudent(row);
      enqueueSync(db, 'students', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'UPDATE_STUDENT',
      entityType: 'students',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Student updated successfully', student: updated }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update student';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return PATCH(request, context);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;

    const existing = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) {
      return NextResponse.json({ message: 'Student not found' }, { status: 404 });
    }

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE students SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'students', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'DELETE_STUDENT',
      entityType: 'students',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Student deleted' }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete student';
    return NextResponse.json({ message }, { status: 500 });
  }
}
