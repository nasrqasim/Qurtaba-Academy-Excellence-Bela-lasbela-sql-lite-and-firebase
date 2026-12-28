import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeActivity } from '@/lib/serializers';

export const runtime = 'nodejs';

const VALID_CATEGORIES = new Set([
  'School Houses',
  'Sports',
  'Events',
  'Extra Curricular Activities',
]);

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category')?.trim();

    let rows: Record<string, any>[];
    if (category && category !== 'All') {
      rows = db
        .prepare('SELECT * FROM activities WHERE deleted_at IS NULL AND category = ? ORDER BY created_at DESC')
        .all(category) as Record<string, any>[];
    } else {
      rows = db
        .prepare('SELECT * FROM activities WHERE deleted_at IS NULL ORDER BY created_at DESC')
        .all() as Record<string, any>[];
    }
    return NextResponse.json(rows.map((r) => serializeActivity(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load activities' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.title || !data.category || !VALID_CATEGORIES.has(data.category)) {
      return NextResponse.json({ message: 'Valid title and category are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeActivity> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO activities (id, title, description, image, category, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, String(data.title).trim(), data.description || null, data.image || null, data.category, ts, ts);
      const row = db.prepare('SELECT * FROM activities WHERE id = ?').get(id) as Record<string, any>;
      created = serializeActivity(row);
      enqueueSync(db, 'activities', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Activity created', activity: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create activity' },
      { status: 500 }
    );
  }
}
