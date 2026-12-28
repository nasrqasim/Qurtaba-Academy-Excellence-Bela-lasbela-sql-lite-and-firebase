import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';
import { requireAuth } from '@/lib/auth-guard';
import { buildPaginationMeta, parsePagination } from '@/lib/pagination';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = requireAuth(request, ['Super Admin', 'Admin']);
    if (auth.error) return auth.error;

    const db = getDb();
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams, 50, 200) || { page: 1, limit: 50, skip: 0 };

    const rows = db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .all(pagination.limit, pagination.skip) as Array<Record<string, any>>;
    const total = (db.prepare('SELECT COUNT(*) as c FROM audit_logs').get() as { c: number }).c;

    return NextResponse.json({
      data: rows.map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorRole: r.actor_role,
        actorName: r.actor_name,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        details: r.details_json ? JSON.parse(r.details_json) : null,
        ipAddress: r.ip_address,
        createdAt: r.created_at,
      })),
      pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load audit logs' },
      { status: 500 }
    );
  }
}
