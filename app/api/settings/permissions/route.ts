import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeRolePermission } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM role_permissions WHERE deleted_at IS NULL ORDER BY role ASC')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeRolePermission(r)), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load permissions' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const db = getDb();
    const { role, permissions } = await request.json();

    if (!role) {
      return NextResponse.json({ message: 'Role is required' }, { status: 400 });
    }

    const permsJson = JSON.stringify(Array.isArray(permissions) ? permissions : []);
    const existing = db.prepare('SELECT * FROM role_permissions WHERE role = ?').get(role) as
      | Record<string, any>
      | undefined;

    const ts = nowIso();
    let saved: ReturnType<typeof serializeRolePermission> = null;

    const tx = db.transaction(() => {
      if (!existing) {
        const id = generateId();
        db.prepare(
          `INSERT INTO role_permissions (id, role, permissions_json, created_at, updated_at, version, sync_status)
           VALUES (?, ?, ?, ?, ?, 1, 'pending')`
        ).run(id, role, permsJson, ts, ts);
        const row = db.prepare('SELECT * FROM role_permissions WHERE id = ?').get(id) as Record<string, any>;
        saved = serializeRolePermission(row);
        enqueueSync(db, 'role_permissions', id, 'upsert', saved as Record<string, unknown>, 1);
      } else {
        const nextVersion = (Number(existing.version) || 1) + 1;
        db.prepare(
          `UPDATE role_permissions SET permissions_json = ?, updated_at = ?, version = ?, sync_status = 'pending' WHERE id = ?`
        ).run(permsJson, ts, nextVersion, existing.id);
        const row = db.prepare('SELECT * FROM role_permissions WHERE id = ?').get(existing.id) as Record<string, any>;
        saved = serializeRolePermission(row);
        enqueueSync(db, 'role_permissions', existing.id, 'upsert', saved as Record<string, unknown>, nextVersion);
      }
    });
    tx();

    return NextResponse.json({ message: 'Permissions updated successfully', rolePerm: saved }, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update permissions' },
      { status: 500 }
    );
  }
}
