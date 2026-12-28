import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync } from '@/lib/sqlite';
import { serializeSystemSettings } from '@/lib/serializers';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    let row = db.prepare('SELECT * FROM system_settings WHERE deleted_at IS NULL LIMIT 1').get() as
      | Record<string, any>
      | undefined;

    if (!row) {
      const id = generateId();
      const ts = nowIso();
      db.prepare(
        `INSERT INTO system_settings (id, school_name, school_logo, school_email, phone, address, footer_text, theme_color, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(
        id,
        'Qurtaba School of Excellence Bela',
        'logo.jpg',
        'info@qurtaba.edu.pk',
        '+923312493233',
        'Qurtaba Academy of excellence bela Near AC Office bela,Lasbela',
        '© 2026 Qurtaba School of Excellence Bela. All Rights Reserved.',
        '#3525cd',
        ts,
        ts
      );
      row = db.prepare('SELECT * FROM system_settings WHERE id = ?').get(id) as Record<string, any>;
    }

    return NextResponse.json(serializeSystemSettings(row), { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to load system settings' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const db = getDb();
    const body = await request.json();
    const existing = db.prepare('SELECT * FROM system_settings WHERE deleted_at IS NULL LIMIT 1').get() as
      | Record<string, any>
      | undefined;

    const ts = nowIso();
    let updated: ReturnType<typeof serializeSystemSettings> = null;

    const tx = db.transaction(() => {
      if (!existing) {
        const id = generateId();
        db.prepare(
          `INSERT INTO system_settings (id, school_name, school_logo, school_email, phone, address, footer_text, theme_color, created_at, updated_at, version, sync_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
        ).run(
          id,
          body.schoolName || 'Qurtaba School of Excellence Bela',
          body.schoolLogo || 'logo.jpg',
          body.schoolEmail || 'info@qurtaba.edu.pk',
          body.phone || '+923312493233',
          body.address || 'Qurtaba Academy of excellence bela Near AC Office bela,Lasbela',
          body.footerText || '© 2026 Qurtaba School of Excellence Bela. All Rights Reserved.',
          body.themeColor || '#3525cd',
          ts,
          ts
        );
        const row = db.prepare('SELECT * FROM system_settings WHERE id = ?').get(id) as Record<string, any>;
        updated = serializeSystemSettings(row);
        enqueueSync(db, 'system_settings', id, 'upsert', updated as Record<string, unknown>, 1);
      } else {
        const nextVersion = (Number(existing.version) || 1) + 1;
        db.prepare(
          `UPDATE system_settings SET
            school_name = ?, school_logo = ?, school_email = ?, phone = ?, address = ?, footer_text = ?, theme_color = ?,
            updated_at = ?, version = ?, sync_status = 'pending'
           WHERE id = ?`
        ).run(
          body.schoolName || existing.school_name,
          body.schoolLogo || existing.school_logo,
          body.schoolEmail || existing.school_email,
          body.phone || existing.phone,
          body.address || existing.address,
          body.footerText || existing.footer_text,
          body.themeColor || existing.theme_color,
          ts,
          nextVersion,
          existing.id
        );
        const row = db.prepare('SELECT * FROM system_settings WHERE id = ?').get(existing.id) as Record<string, any>;
        updated = serializeSystemSettings(row);
        enqueueSync(db, 'system_settings', existing.id, 'upsert', updated as Record<string, unknown>, nextVersion);
      }
    });
    tx();

    return NextResponse.json(updated, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to update system settings' },
      { status: 500 }
    );
  }
}
