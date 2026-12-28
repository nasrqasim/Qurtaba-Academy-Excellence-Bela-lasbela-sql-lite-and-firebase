import { NextResponse } from 'next/server';
import { getDb } from '@/lib/sqlite';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') || '100', 10) || 100));

    const fees = db
      .prepare('SELECT id, student_name, transaction_id, amount, paid_date, created_at FROM fees WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, any>>;
    const expenses = db
      .prepare('SELECT id, title, amount, date, category, created_at FROM expenses WHERE deleted_at IS NULL ORDER BY date DESC LIMIT ?')
      .all(limit) as Array<Record<string, any>>;

    const transactions = [
      ...fees.map((f) => ({
        _id: f.id,
        id: f.id,
        ref: f.transaction_id || 'FEE-' + String(f.id).substring(0, 4).toUpperCase(),
        title: `Fee Collection — ${f.student_name}`,
        date: f.paid_date || f.created_at,
        amount: Number(f.amount) || 0,
        type: 'Income',
      })),
      ...expenses.map((e) => ({
        _id: e.id,
        id: e.id,
        ref: 'EXP-' + String(e.id).substring(0, 4).toUpperCase(),
        title: e.title,
        date: e.date,
        amount: Number(e.amount) || 0,
        type: 'Expense',
        category: e.category,
      })),
    ];

    transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json(transactions.slice(0, limit));
  } catch {
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 });
  }
}
