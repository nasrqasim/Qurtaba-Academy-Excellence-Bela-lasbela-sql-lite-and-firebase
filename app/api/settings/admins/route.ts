import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeUser } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM users WHERE deleted_at IS NULL AND role IN ('Super Admin', 'Admin') ORDER BY created_at DESC`
      )
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeUser(r, false)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load admins' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();

    const email = String(body.email || '').trim().toLowerCase();
    const name = String(body.name || body.fullName || '').trim();
    const password = String(body.password || '');
    if (!email || !name || !password) {
      return NextResponse.json({ message: 'Name, email, and password are required' }, { status: 400 });
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL')
      .get(email);
    if (existing) {
      return NextResponse.json({ message: 'User with this email already exists' }, { status: 400 });
    }

    if (body.username) {
      const existingUsername = db
        .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND deleted_at IS NULL')
        .get(String(body.username).trim());
      if (existingUsername) {
        return NextResponse.json({ message: 'User with this username already exists' }, { status: 400 });
      }
    }

    const id = generateId();
    const ts = nowIso();
    const hashed = await bcrypt.hash(password, 10);
    const role = body.role === 'Super Admin' ? 'Super Admin' : 'Admin';
    const status = body.status === 'Inactive' ? 'Inactive' : 'Active';

    let created: ReturnType<typeof serializeUser> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, name, email, password, phone, username, role, profile_image, status, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        name,
        email,
        hashed,
        body.phone || null,
        body.username ? String(body.username).trim() : null,
        role,
        body.profileImage || null,
        status,
        ts,
        ts
      );
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, any>;
      created = serializeUser(row, false);
      enqueueSync(db, 'users', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    return NextResponse.json(created, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to create admin' },
      { status: 500 }
    );
  }
}
