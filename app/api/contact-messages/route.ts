import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeContactMessage } from '@/lib/serializers';
import { getSuperAdminFromRequest } from '@/lib/contact-message-auth';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const auth = getSuperAdminFromRequest(request);
    if ('error' in auth) {
      return NextResponse.json({ message: auth.error }, { status: auth.status });
    }

    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM contact_messages WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 500')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeContactMessage(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load messages' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();
    const fullName = String(body.fullName || body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();

    if (!fullName || !email || !subject || !message) {
      return NextResponse.json({ message: 'All contact form fields are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    let created: ReturnType<typeof serializeContactMessage> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO contact_messages (id, full_name, email, subject, message, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, fullName, email, subject, message, ts, ts);
      const row = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id) as Record<string, any>;
      created = serializeContactMessage(row);
      enqueueSync(db, 'contact_messages', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json({ message: 'Message sent successfully', contactMessage: created }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to send message' },
      { status: 500 }
    );
  }
}
