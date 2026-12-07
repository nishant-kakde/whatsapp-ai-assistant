import { pool } from '../db/pool';

export type Period = 'today' | 'week' | 'month';

const TRUNC: Record<Period, string> = { today: 'day', week: 'week', month: 'month' };

export async function insertExpense(input: {
  userId: number;
  amount: number;
  currency: string;
  category: string;
  description?: string;
  spentAt?: Date;
}): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO expenses (user_id, amount, currency, category, description, spent_at)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, now())) RETURNING id`,
    [input.userId, input.amount, input.currency.toUpperCase(), input.category.toLowerCase(), input.description ?? null, input.spentAt ?? null],
  );
  return rows[0].id;
}

export interface SummaryRow {
  currency: string;
  category: string;
  total: number;
  count: number;
}

/** Totals per currency and category since the start of the day, week or month in the user's timezone. */
export async function summarize(userId: number, timezone: string, period: Period): Promise<SummaryRow[]> {
  const { rows } = await pool.query(
    `SELECT currency, category, SUM(amount)::float AS total, COUNT(*)::int AS count
     FROM expenses
     WHERE user_id = $1
       AND spent_at >= (date_trunc($3, now() AT TIME ZONE $2) AT TIME ZONE $2)
     GROUP BY currency, category
     ORDER BY currency, total DESC`,
    [userId, timezone, TRUNC[period]],
  );
  return rows;
}
