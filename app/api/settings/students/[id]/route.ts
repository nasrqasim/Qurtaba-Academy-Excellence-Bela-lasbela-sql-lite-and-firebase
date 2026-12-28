import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeStudent } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const { username, password, loginEnabled } = await request.json();

    const existing = db.prepare('SELECT * FROM students WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

    if (username) {
      const u = String(username).trim();
      const dupS = db.prepare('SELECT id FROM students WHERE LOWER(username) = LOWER(?) AND id != ? AND deleted_at IS NULL').get(u, id);
      const dupU = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND deleted_at IS NULL').get(u);
      const dupSt = db.prepare('SELECT id FROM staff WHERE LOWER(username) = LOWER(?) AND deleted_at IS NULL').get(u);
      if (dupS || dupU || dupSt) {
        return NextResponse.json({ message: 'Username is already taken' }, { status: 400 });
      }
    }

    let nextPassword = existing.password;
    let nextLoginEnabled = existing.login_enabled;
    if (password) {
      nextPassword = await bcrypt.hash(String(password), 10);
      if (loginEnabled !== false) nextLoginEnabled = 1;
    }
    if (loginEnabled !== undefined) {
      nextLoginEnabled = loginEnabled ? 1 : 0;
    }

    const nextUsername = username ? String(username).trim() : existing.username;
    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE students SET username = ?, password = ?, login_enabled = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(nextUsername, nextPassword, nextLoginEnabled, ts, nextVersion, id);
      const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, any>;
      enqueueSync(db, 'students', id, 'upsert', serializeStudent(row) as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(
      {
        message: 'Student login updated successfully',
        student: { _id: id, id, username: nextUsername, loginEnabled: Boolean(nextLoginEnabled) },
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update student login' },
      { status: 500 }
    );
  }
}
