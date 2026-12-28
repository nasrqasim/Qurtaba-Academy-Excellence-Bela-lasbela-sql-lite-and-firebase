import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeUser } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const row = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!row) return NextResponse.json({ message: 'Admin not found' }, { status: 404 });
    return NextResponse.json(serializeUser(row, false), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load admin' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const body = await request.json();

    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Admin not found' }, { status: 404 });

    if (body.email) {
      const dup = db
        .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ? AND deleted_at IS NULL')
        .get(String(body.email).trim(), id);
      if (dup) return NextResponse.json({ message: 'Email already in use' }, { status: 400 });
    }
    if (body.username) {
      const dup = db
        .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ? AND deleted_at IS NULL')
        .get(String(body.username).trim(), id);
      if (dup) return NextResponse.json({ message: 'Username already in use' }, { status: 400 });
    }

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    let passwordHash = existing.password;
    if (body.password) {
      const alreadyHashed = /^\$2[aby]\$/.test(String(body.password));
      passwordHash = alreadyHashed ? String(body.password) : await bcrypt.hash(String(body.password), 10);
    }

    let updated: ReturnType<typeof serializeUser> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE users SET name = ?, email = ?, username = ?, phone = ?, role = ?, status = ?, profile_image = ?, password = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(
        body.name ?? existing.name,
        body.email ? String(body.email).trim().toLowerCase() : existing.email,
        body.username !== undefined ? body.username || null : existing.username,
        body.phone !== undefined ? body.phone : existing.phone,
        body.role ?? existing.role,
        body.status ?? existing.status,
        body.profileImage !== undefined ? body.profileImage : existing.profile_image,
        passwordHash,
        ts,
        nextVersion,
        id
      );
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, any>;
      updated = serializeUser(row, false);
      enqueueSync(db, 'users', id, 'upsert', updated as Record<string, unknown>, nextVersion);
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update admin' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = getDb();
    const { id } = await params;
    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(id) as
      | Record<string, any>
      | undefined;
    if (!existing) return NextResponse.json({ message: 'Admin not found' }, { status: 404 });

    const ts = nowIso();
    const nextVersion = (Number(existing.version) || 1) + 1;
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE users SET deleted_at = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
      ).run(ts, ts, nextVersion, id);
      enqueueSync(db, 'users', id, 'delete', { id, deletedAt: ts, version: nextVersion }, nextVersion);
    });
    tx();

    return NextResponse.json({ message: 'Admin deleted successfully' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to delete admin' },
      { status: 500 }
    );
  }
}
