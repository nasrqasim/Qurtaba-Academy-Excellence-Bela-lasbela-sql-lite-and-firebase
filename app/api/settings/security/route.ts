import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, nowIso, writeAuditLog } from '@/lib/sqlite';
import { requireAuth, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function PUT(request: Request) {
  try {
    const auth = requireAuth(request);
    if (auth.error) return auth.error;

    const db = getDb();
    const { currentPassword, newPassword } = await request.json();
    if (!currentPassword || !newPassword) {
      return NextResponse.json({ message: 'Current password and new password are required' }, { status: 400 });
    }
    if (String(newPassword).length < 6) {
      return NextResponse.json({ message: 'New password must be at least 6 characters' }, { status: 400 });
    }

    let table = 'users';
    if (auth.user.role === 'Student') table = 'students';
    else if (auth.user.role === 'Teacher' || auth.user.role === 'Staff') table = 'staff';

    const account = db.prepare(`SELECT id, password FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(auth.user.id) as
      | { id: string; password: string | null }
      | undefined;

    if (!account || !account.password) {
      return NextResponse.json({ message: 'Account not found' }, { status: 404 });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), account.password);
    if (!isMatch) {
      return NextResponse.json({ message: 'Current password is incorrect' }, { status: 401 });
    }

    // Single bcrypt hash (fixes the original Mongoose pre-save double-hashing bug)
    const hashed = await bcrypt.hash(String(newPassword), 10);
    db.prepare(`UPDATE ${table} SET password = ?, updated_at = ?, version = version + 1, sync_status = 'pending' WHERE id = ?`).run(
      hashed,
      nowIso(),
      auth.user.id
    );

    writeAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      actorName: auth.user.name,
      action: 'CHANGE_PASSWORD',
      entityType: table,
      entityId: auth.user.id,
      ipAddress: getRequestIp(request),
    });

    return NextResponse.json({ message: 'Password updated successfully' }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update password' },
      { status: 500 }
    );
  }
}
