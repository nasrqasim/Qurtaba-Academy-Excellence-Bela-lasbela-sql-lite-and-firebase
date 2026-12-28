import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeStaff } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const { username, password, loginEnabled } = await request.json();

    const existing = db.prepare('SELECT * FROM staff WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Teacher not found' }, { status: 404 });

    if (username) {
      const u = String(username).trim();
      const dupSt = db.prepare('SELECT id FROM staff WHERE LOWER(username) = LOWER(?) AND id != ? AND deleted_at IS NULL').get(u, id);
      const dupS = db.prepare('SELECT id FROM students WHERE LOWER(username) = LOWER(?) AND deleted_at IS NULL').get(u);
      const dupU = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND deleted_at IS NULL').get(u);
      if (dupSt || dupS || dupU) {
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
        `UPDATE staff SET username = ?, password = ?, login_enabled = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(nextUsername, nextPassword, nextLoginEnabled, ts, nextVersion, id);
      const row = db.prepare('SELECT * FROM staff WHERE id = ?').get(id) as Record<string, any>;
      enqueueSync(db, 'staff', id, 'upsert', serializeStaff(row) as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(
      {
        message: 'Teacher login updated successfully',
        teacher: { _id: id, id, username: nextUsername, loginEnabled: Boolean(nextLoginEnabled) },
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update teacher login' },
      { status: 500 }
    );
  }
}
