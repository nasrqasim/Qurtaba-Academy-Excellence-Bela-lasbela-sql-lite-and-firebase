import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeAssignment } from '@/lib/serializers';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const className = searchParams.get('class')?.trim();

    let rows: Record<string, any>[];
    if (className) {
      const withoutPrefix = className.replace(/^Class\s+/i, '');
      rows = db
        .prepare(
          `SELECT a.*, s.full_name AS teacher_full_name
           FROM assignments a
           LEFT JOIN staff s ON s.id = a.teacher_id
           WHERE a.deleted_at IS NULL AND (
             LOWER(a.class) = LOWER(?) OR LOWER(a.class) = LOWER(?) OR LOWER(a.class) LIKE LOWER(?)
           )
           ORDER BY a.created_at DESC`
        )
        .all(className, withoutPrefix, `%${withoutPrefix}%`) as Record<string, any>[];
    } else {
      rows = db
        .prepare(
          `SELECT a.*, s.full_name AS teacher_full_name
           FROM assignments a
           LEFT JOIN staff s ON s.id = a.teacher_id
           WHERE a.deleted_at IS NULL
           ORDER BY a.created_at DESC
           LIMIT 500`
        )
        .all() as Record<string, any>[];
    }

    return NextResponse.json(rows.map((r) => serializeAssignment(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load assignments' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = requireAuth(request, ['Teacher', 'Admin', 'Super Admin']);
    if (auth.error) return auth.error;

    const db = getDb();
    const body = await request.json();
    if (!body.title || !body.class || !body.subject || !body.dueDate) {
      return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });
    }

    let teacherId = auth.user.id;
    if (auth.user.role === 'Admin' || auth.user.role === 'Super Admin') {
      if (!body.teacherId) {
        return NextResponse.json(
          { message: 'Teacher is required for admin-created assignments' },
          { status: 400 }
        );
      }
      teacherId = body.teacherId;
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeAssignment> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO assignments (id, title, class, subject, due_date, description, file_url, teacher_id, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        String(body.title).trim(),
        String(body.class).trim(),
        String(body.subject).trim(),
        new Date(body.dueDate).toISOString(),
        body.description || '',
        body.fileUrl || '',
        teacherId,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id) as Record<string, any>;
      created = serializeAssignment(row);
      enqueueSync(db, 'assignments', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Assignment created successfully', assignment: created }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create assignment' },
      { status: 500 }
    );
  }
}
