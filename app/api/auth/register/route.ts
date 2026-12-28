import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { requireAuth } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const auth = requireAuth(request, ['Super Admin']);
    if (auth.error) return auth.error;

    const db = getDb();
    const { name, email, password, role } = await request.json();

    if (!name || !email || !password) {
      return NextResponse.json({ message: 'Name, email, and password are required' }, { status: 400 });
    }

    const existingUser = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND deleted_at IS NULL')
      .get(String(email).trim());
    if (existingUser) {
      return NextResponse.json({ message: 'User already exists' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const hashed = await bcrypt.hash(String(password), 10);
    const validRole = ['Super Admin', 'Admin', 'Teacher', 'Student', 'Staff'].includes(role)
      ? role
      : 'Student';

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, name, email, password, role, status, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, 'Active', ?, ?, 1, 'pending')`
      ).run(id, String(name).trim(), String(email).trim().toLowerCase(), hashed, validRole, ts, ts);

      enqueueSync(db, 'users', id, 'upsert', { id, name, email, role: validRole, status: 'Active', updatedAt: ts }, 1);
    });
    tx();

    return NextResponse.json(
      { message: 'User registered successfully', user: { id, _id: id, name, email, role: validRole } },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Registration failed';
    return NextResponse.json({ message }, { status: 500 });
  }
}
