import { NextResponse } from 'next/server';
import { getDb, generateId, nowIso, enqueueSync, writeAuditLog } from '@/lib/sqlite';
import { serializeExpense } from '@/lib/serializers';
import { fromMinorUnits, toMinorUnits } from '@/lib/finance';
import { getAuthUser, getRequestIp } from '@/lib/auth-guard';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM expenses WHERE deleted_at IS NULL ORDER BY date DESC LIMIT 500')
      .all() as Record<string, any>[];
    return NextResponse.json(rows.map((r) => serializeExpense(r)));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch expenses' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const db = getDb();
    const body = await req.json();

    if (!body.title || body.amount === undefined || !body.category) {
      return NextResponse.json({ error: 'title, amount, and category are required' }, { status: 400 });
    }

    const id = generateId();
    const ts = nowIso();
    const amount = fromMinorUnits(toMinorUnits(body.amount));
    const dateIso = body.date ? new Date(body.date).toISOString() : ts;

    let created: ReturnType<typeof serializeExpense> = null;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO expenses (id, title, amount, date, category, notes, created_at, updated_at, version, sync_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')`
      ).run(id, String(body.title).trim(), amount, dateIso, String(body.category).trim(), body.notes || null, ts, ts);
      const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id) as Record<string, any>;
      created = serializeExpense(row);
      enqueueSync(db, 'expenses', id, 'upsert', created as Record<string, unknown>, 1);
    });
    tx();

    const actor = getAuthUser(req);
    writeAuditLog({
      actorId: actor?.id,
      actorRole: actor?.role,
      actorName: actor?.name,
      action: 'CREATE_EXPENSE',
      entityType: 'expenses',
      entityId: id,
      details: { title: body.title, amount, category: body.category },
      ipAddress: getRequestIp(req),
    });

    return NextResponse.json(created, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create expense' }, { status: 500 });
  }
}
