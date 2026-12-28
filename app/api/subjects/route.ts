import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeSubject } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const className = searchParams.get('class')?.trim();

    let rows: Record<string, any>[];
    if (className) {
      rows = db
        .prepare(
          `SELECT * FROM subjects WHERE deleted_at IS NULL AND (class = ? OR class = 'All Classes') ORDER BY created_at DESC`
        )
        .all(className) as Record<string, any>[];
    } else {
      rows = db
        .prepare('SELECT * FROM subjects WHERE deleted_at IS NULL ORDER BY created_at DESC')
        .all() as Record<string, any>[];
    }
    return NextResponse.json(rows.map((r) => serializeSubject(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to fetch subjects' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const data = await request.json();
    if (!data.name || !data.code) {
      return NextResponse.json({ message: 'Subject name and code are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const type = ['Compulsory', 'Elective', 'Vocational'].includes(data.type) ? data.type : 'Compulsory';
    let created: ReturnType<typeof serializeSubject> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO subjects (id, name, code, type, class, description, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(data.name).trim(),
        String(data.code).trim(),
        type,
        String(data.class || 'All Classes').trim(),
        data.description || null,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM subjects WHERE id = ?').get(id) as Record<string, any>;
      created = serializeSubject(row);
      enqueueSync(db, 'subjects', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Subject created successfully', subject: created, ...(created || {}) }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create subject' },
      { status: 500 }
    );
  }
}
