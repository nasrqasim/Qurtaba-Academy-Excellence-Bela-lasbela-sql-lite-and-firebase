import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeNotification } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM notifications WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 500')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeNotification(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load notifications' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.title || !data.message) {
      return NextResponse.json({ message: 'Title and message are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeNotification> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO notifications (id, title, message, type, target_group, date, priority, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.title).trim(),
        String(data.message).trim(),
        data.type || 'General',
        data.targetGroup || 'All',
        data.date || ts.split('T')[0],
        data.priority ? 1 : 0,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) as Record<string, any>;
      created = serializeNotification(row);
      enqueueSync(db, 'notifications', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Notification created', notification: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create notification' },
      { status: 500 }
    );
  }
}
