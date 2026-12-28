import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { serializeStudent } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    if (!search) {
      return NextResponse.json({ verified: false, message: 'Search parameter is required' }, { status: 400 });
    }

    const row = db
      .prepare(
        `SELECT * FROM students
         WHERE deleted_at IS NULL AND (
           LOWER(admission_number) = LOWER(?) OR
           LOWER(cnic) = LOWER(?) OR
           LOWER(verification_id) = LOWER(?) OR
           LOWER(certificate_number) = LOWER(?)
         ) LIMIT 1`
      )
      .get(search, search, search, search) as Record<string, any> | undefined;

    if (!row) {
      return NextResponse.json({ verified: false, message: 'No student found' }, { status: 200 });
    }

    const student = serializeStudent(row)!;

    if (!student.isVerified) {
      return NextResponse.json({ verified: false, message: 'Student is not verified' }, { status: 200 });
    }

    const settings = db.prepare('SELECT school_name, school_logo FROM system_settings LIMIT 1').get() as
      | { school_name?: string; school_logo?: string }
      | undefined;

    const schoolName = settings?.school_name || 'Qurtaba Academy of Excellence Bela';
    const schoolLogo = settings?.school_logo || '';
    const isGraduated = student.verificationStatus === 'graduated';

    return NextResponse.json(
      {
        verified: true,
        student: {
          fullName: student.fullName,
          fatherName: student.fatherName,
          class: student.class,
          program: student.program,
          admissionNumber: student.admissionNumber,
          admissionDate: student.admissionDate,
          schoolName,
          schoolLogo,
          verificationId: student.verificationId,
          verificationDate: student.verificationDate,
          verificationStatus: student.verificationStatus || 'enrolled',
          passingYear: student.passingYear || '',
          certificateNumber: student.certificateNumber || '',
          verificationRemarks: student.verificationRemarks || '',
          verifiedBy: student.verifiedBy || '',
          isVerified: true,
          image: student.image,
          statusLabel: isGraduated ? 'VERIFIED GRADUATE' : 'VERIFIED STUDENT',
          enrollmentLabel: isGraduated ? 'Passed Out' : 'Currently Enrolled',
        },
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Verification failed';
    return NextResponse.json({ verified: false, message }, { status: 500 });
  }
}
