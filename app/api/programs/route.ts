import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeProgram } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get('public') === 'true';

    const where = publicOnly ? 'deleted_at IS NULL AND show_on_public = 1' : 'deleted_at IS NULL';
    const rows = db
      .prepare(`SELECT * FROM programs WHERE ${where} ORDER BY created_at DESC`)
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeProgram(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load programs' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.name) {
      return NextResponse.json({ message: 'Program name is required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeProgram> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO programs (id, name, description, duration, fee, image, status, show_on_public, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.name).trim(),
        data.description || null,
        data.duration || null,
        data.fee !== undefined && data.fee !== '' ? Number(data.fee) : null,
        data.image || null,
        data.status || 'Active',
        data.showOnPublic === false ? 0 : 1,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM programs WHERE id = ?').get(id) as Record<string, any>;
      created = serializeProgram(row);
      enqueueSync(db, 'programs', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Program created', program: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create program' },
      { status: 500 }
    );
  }
}
