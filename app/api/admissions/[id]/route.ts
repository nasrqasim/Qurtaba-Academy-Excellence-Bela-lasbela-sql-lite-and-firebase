import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeAdmission, serializeStudent } from '@/lib/serializers';
import { generateAdmissionNumber } from '@/lib/admission';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM admissions WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) {
      return NextResponse.json({ message: 'Application not found' }, { status: 404 });
    }
    return NextResponse.json(serializeAdmission(row), { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load application';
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
    const body = await request.json();
    const { status, image, documents } = body as {
      status?: string;
      image?: string | null;
      documents?: string[];
    };

    const existing = db.prepare('SELECT * FROM admissions WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) {
      return NextResponse.json({ message: 'Application not found' }, { status: 404 });
    }

    if (status && !['Pending', 'Approved', 'Rejected'].includes(status)) {
      return NextResponse.json({ message: 'Invalid status' }, { status: 400 });
    }

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const nextStatus = status || existing.status;
    const nextImage = image !== undefined ? image || null : existing.image;
    const nextDocs =
      documents !== undefined
        ? JSON.stringify(Array.isArray(documents) ? documents.filter(Boolean) : [])
        : existing.documents_json;

    let admission: ReturnType<typeof serializeAdmission> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE admissions SET status = ?, image = ?, documents_json = ?, updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(nextStatus, nextImage, nextDocs, ts, nextVersion, id);

      const updatedRow = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id) as Record<string, any>;
      admission = serializeAdmission(updatedRow);
      enqueueSync(db, 'admissions', id, 'upsert', admission as Record<string, unknown>, nextVersion);

      if (status === 'Approved') {
        const existingStudent = db
          .prepare(
            `SELECT id FROM students WHERE deleted_at IS NULL AND (phone = ? OR (email IS NOT NULL AND email = ?)) LIMIT 1`
          )
          .get(updatedRow.phone || '__none__', updatedRow.email || '__none__');

        if (!existingStudent) {
          const studentId = generateId();
          db.prepare(
            `INSERT INTO students (
              id, admission_number, full_name, father_name, mother_name, cnic, dob, gender, address, phone, email,
              program, class, image, documents_json, previous_school, status, admission_date,
              created_at, updated_at, version, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, 1, 'pending')`
          ).run(
            studentId,
            generateAdmissionNumber(),
            updatedRow.full_name,
            updatedRow.father_name,
            updatedRow.mother_name,
            updatedRow.cnic,
            updatedRow.dob,
            updatedRow.gender,
            updatedRow.address,
            updatedRow.phone,
            updatedRow.email,
            updatedRow.applied_program,
            updatedRow.applied_class,
            updatedRow.image,
            updatedRow.documents_json,
            updatedRow.previous_school,
            updatedRow.applied_date || ts,
            ts,
            ts
          );
          const studentRow = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, any>;
          enqueueSync(db, 'students', studentId, 'upsert', serializeStudent(studentRow) as Record<string, unknown>, 1);
        }
      }
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: status ? `ADMISSION_${status.toUpperCase()}` : 'UPDATE_ADMISSION',
      entityType: 'admissions',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    const message = status ? `Application ${status.toLowerCase()}` : 'Application updated';
    return NextResponse.json({ message, admission }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update application';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM admissions WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) {
      return NextResponse.json({ message: 'Application not found' }, { status: 404 });
    }

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE admissions SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'admissions', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Application deleted' }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete application';
    return NextResponse.json({ message }, { status: 500 });
  }
}
