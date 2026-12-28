import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeAchievement } from '@/lib/serializers';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category')?.trim();
    const publicOnly = searchParams.get('public') === 'true';

    const conds: string[] = ['deleted_at IS NULL'];
    const params: unknown[] = [];

    if (publicOnly) {
      conds.push('show_on_public = 1');
    }
    if (category && category !== 'All') {
      conds.push('category = ?');
      params.push(category);
    }

    const rows = db
      .prepare(`SELECT * FROM achievements WHERE ${conds.join(' AND ')} ORDER BY COALESCE(NULLIF(date, ''), created_at) DESC, created_at DESC`)
      .all(...params) as Record<string, any>[];

    return NextResponse.json(rows.map((r) => serializeAchievement(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load achievements' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();

    if (!data.title || !String(data.title).trim()) {
      return NextResponse.json({ message: 'Achievement title is required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeAchievement> = null;

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO achievements (id, title, student_name, category, date, description, image, show_on_public, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.title).trim(),
        data.studentName ? String(data.studentName).trim() : null,
        String(data.category || 'Academic').trim(),
        data.date ? String(data.date).trim() : ts.slice(0, 10),
        data.description ? String(data.description).trim() : null,
        data.image ? String(data.image).trim() : null,
        data.showOnPublic === false ? 0 : 1,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM achievements WHERE id = ?').get(id) as Record<string, any>;
      created = serializeAchievement(row);
      enqueueSync(db, 'achievements', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(request);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_ACHIEVEMENT',
      entityType: 'achievements',
      entityId: id,
      details: { title: data.title, category: data.category || 'Academic' },
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json(
      { message: 'Achievement added successfully', achievement: created, ...(created || {}) },
      { status: 201 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create achievement' },
      { status: 500 }
    );
  }
}
