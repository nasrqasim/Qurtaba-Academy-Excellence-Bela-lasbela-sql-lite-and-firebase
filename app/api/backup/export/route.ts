import { NextResponse } from 'next/server';
import {
  generateExcelBackupBuffer,
  generatePdfBackupBuffer,
  type ExportFilters,
} from '@/lib/export-backup';
import { verifyToken } from '@/lib/auth';
import { writeAuditLog } from '@/lib/sqlite';
import { getRequestIp, type AuthUser } from '@/lib/auth-guard';

export const runtime = 'nodejs';

function authenticateExportRequest(request: Request): AuthUser | null {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  let token = '';
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const { searchParams } = new URL(request.url);
    token = searchParams.get('token')?.trim() || '';
  }
  if (!token) return null;
  const decoded = verifyToken(token) as AuthUser | null;
  if (!decoded || !['Super Admin', 'Admin'].includes(decoded.role)) return null;
  return decoded;
}

function safeSlug(val: string): string {
  return val.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
}

export async function GET(request: Request) {
  try {
    const user = authenticateExportRequest(request);
    if (!user) {
      return NextResponse.json(
        { message: 'Unauthorized: Super Admin or Admin login required to export data' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const format = (searchParams.get('format') || 'xlsx').toLowerCase();
    const moduleKey = (searchParams.get('module') || 'all').trim().toLowerCase();
    const from = searchParams.get('from')?.trim() || undefined;
    const to = searchParams.get('to')?.trim() || undefined;
    const className = searchParams.get('class')?.trim() || undefined;
    const studentId = searchParams.get('studentId')?.trim() || undefined;
    const rawInclude = (searchParams.get('include') || 'both').trim().toLowerCase();
    const include: 'both' | 'results' | 'fees' =
      rawInclude === 'results' || rawInclude === 'fees' ? rawInclude : 'both';
    const month = searchParams.get('month')?.trim() || undefined;
    const year = searchParams.get('year')?.trim() || undefined;
    const monthsRaw = searchParams.get('months')?.trim() || '';
    const months = monthsRaw
      ? monthsRaw.split(',').map((m) => m.trim()).filter(Boolean)
      : undefined;
    const rawPayStatus = (searchParams.get('paymentStatus') || 'all').trim().toLowerCase();
    const paymentStatus: 'all' | 'paid' | 'unpaid' =
      rawPayStatus === 'paid' || rawPayStatus === 'unpaid' ? rawPayStatus : 'all';

    const filters: ExportFilters = {
      module: moduleKey,
      from,
      to,
      className,
      studentId,
      include,
      month,
      months,
      year,
      paymentStatus,
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    const scopePart = moduleKey === 'all' ? 'whole-backup' : safeSlug(moduleKey);
    const classPart = className ? `-${safeSlug(className)}` : '';
    const datePart = from || to ? `-${from || 'start'}-to-${to || dateStamp}` : `-${dateStamp}`;

    if (format === 'xlsx' || format === 'excel') {
      const buffer = generateExcelBackupBuffer(filters);
      const filename = `qurtaba-${scopePart}${classPart}${datePart}.xlsx`;

      writeAuditLog({
        actorId: user.id,
        actorRole: user.role,
        actorName: user.name,
        action: 'EXPORT_BACKUP_EXCEL',
        entityType: moduleKey,
        details: { filename, filters, sizeBytes: buffer.length },
        ipAddress: getRequestIp(request),
      });

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'pdf') {
      const buffer = await generatePdfBackupBuffer(filters);
      const filename = `qurtaba-${scopePart}${classPart}${datePart}.pdf`;

      writeAuditLog({
        actorId: user.id,
        actorRole: user.role,
        actorName: user.name,
        action: 'EXPORT_BACKUP_PDF',
        entityType: moduleKey,
        details: { filename, filters, sizeBytes: buffer.length },
        ipAddress: getRequestIp(request),
      });

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(buffer.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json({ message: 'Invalid format. Use ?format=xlsx or ?format=pdf' }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to export backup' },
      { status: 500 }
    );
  }
}
