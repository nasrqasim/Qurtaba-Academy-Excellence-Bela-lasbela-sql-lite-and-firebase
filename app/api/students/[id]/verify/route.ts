import { NextResponse } from 'next/server';
import { getDb, getNextSequence, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeStudent } from '@/lib/serializers';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const { id } = await params;
    const body = await request.json();
    const { action } = body;

    const existing = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) {
      return NextResponse.json({ message: 'Student not found' }, { status: 404 });
    }

    const actor = getAuthUser(request);
    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;

    let isVerified = existing.is_verified;
    let verificationId = existing.verification_id;
    let verificationDate = existing.verification_date;
    let verificationStatus = existing.verification_status;
    let passingYear = existing.passing_year;
    let certificateNumber = existing.certificate_number;
    let verificationRemarks = existing.verification_remarks;
    let verifiedBy = existing.verified_by;

    if (action === 'verify') {
      isVerified = 1;
      if (!verificationId) {
        const seq = getNextSequence('verificationId', 10001);
        verificationId = `STU-Qurtaba-${seq}`;
      }
      verificationDate = ts;
      verificationStatus = body.verificationStatus === 'graduated' ? 'graduated' : 'enrolled';
      passingYear = body.passingYear ? String(body.passingYear).trim() : null;
      verificationRemarks = body.verificationRemarks ? String(body.verificationRemarks).trim() : null;
      verifiedBy = body.verifiedBy?.trim() || actor?.name || actor?.email || actor?.role || 'School Administration';

      if (body.certificateNumber?.trim()) {
        certificateNumber = String(body.certificateNumber).trim();
      } else if (!certificateNumber) {
        const year = body.passingYear || new Date().getFullYear();
        const certSeq = getNextSequence('certificateNumber', 1001);
        certificateNumber = `CERT-${year}-${certSeq}`;
      }
    } else if (action === 'remove') {
      isVerified = 0;
      verificationId = null;
      verificationDate = null;
      verificationStatus = null;
      passingYear = null;
      certificateNumber = null;
      verificationRemarks = null;
      verifiedBy = null;
    } else if (action === 'update') {
      if (!existing.is_verified) {
        return NextResponse.json({ message: 'Student is not verified' }, { status: 400 });
      }
      if (body.verificationStatus) {
        verificationStatus = body.verificationStatus === 'graduated' ? 'graduated' : 'enrolled';
      }
      if (body.passingYear !== undefined) {
        passingYear = body.passingYear ? String(body.passingYear).trim() : null;
      }
      if (body.certificateNumber !== undefined) {
        certificateNumber = body.certificateNumber ? String(body.certificateNumber).trim() : null;
      }
      if (body.verificationRemarks !== undefined) {
        verificationRemarks = body.verificationRemarks ? String(body.verificationRemarks).trim() : null;
      }
    } else {
      return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
    }

    let updated: ReturnType<typeof serializeStudent> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE students
         SET is_verified = ?, verification_id = ?, verification_date = ?, verification_status = ?,
             passing_year = ?, certificate_number = ?, verification_remarks = ?, verified_by = ?,
             updated_at = ?, version = ?, sync_status = 'pending'
         WHERE id = ?`
      ).run(
        isVerified,
        verificationId,
        verificationDate,
        verificationStatus,
        passingYear,
        certificateNumber,
        verificationRemarks,
        verifiedBy,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeStudent(row);
      enqueueSync(db, 'students', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: `VERIFY_STUDENT_${String(action).toUpperCase()}`,
      entityType: 'students',
      entityId: id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(
      { message: 'Student verification updated successfully', student: updated },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Update failed';
    return NextResponse.json({ message }, { status: 500 });
  }
}
