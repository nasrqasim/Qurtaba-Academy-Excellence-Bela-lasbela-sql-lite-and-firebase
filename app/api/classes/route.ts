import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeClass } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM classes WHERE deleted_at IS NULL ORDER BY created_at DESC')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeClass(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch classes' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.name) {
      return NextResponse.json({ message: 'Class name is required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeClass> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO classes (id, name, section, teacher, capacity, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.name).trim(),
        data.section || null,
        data.teacher || null,
        data.capacity !== undefined && data.capacity !== '' ? Number(data.capacity) : null,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM classes WHERE id = ?').get(id) as Record<string, any>;
      created = serializeClass(row);
      enqueueSync(db, 'classes', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Class created successfully', class: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create class' },
      { status: 500 }
    );
  }
}
