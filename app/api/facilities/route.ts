import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeFacility } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM facilities WHERE deleted_at IS NULL ORDER BY created_at DESC')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeFacility(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch facilities' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.title) {
      return NextResponse.json({ message: 'Facility title is required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeFacility> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO facilities (id, title, description, image, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, String(data.title).trim(), data.description || null, data.image || null, ts, ts);
      const row = db.prepare('SELECT * FROM facilities WHERE id = ?').get(id) as Record<string, any>;
      created = serializeFacility(row);
      enqueueSync(db, 'facilities', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Facility created', facility: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create facility' },
      { status: 500 }
    );
  }
}
