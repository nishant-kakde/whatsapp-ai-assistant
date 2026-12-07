import { pool } from '../db/pool';

export interface ReminderRow {
  id: number;
  user_id: number;
  wa_id: string;
  text: string;
  remind_at: Date;
  status: 'scheduled' | 'sent' | 'cancelled';
}

export async function createReminder(userId: number, text: string, remindAt: Date): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO reminders (user_id, text, remind_at) VALUES ($1, $2, $3) RETURNING id`,
    [userId, text, remindAt],
  );
  return rows[0].id;
}

export async function listUpcoming(userId: number): Promise<Array<{ id: number; text: string; remind_at: Date }>> {
  const { rows } = await pool.query(
    `SELECT id, text, remind_at FROM reminders
     WHERE user_id = $1 AND status = 'scheduled'
     ORDER BY remind_at ASC LIMIT 50`,
    [userId],
  );
  return rows;
}

/** Returns true if a scheduled reminder owned by this user was cancelled. */
export async function cancelReminder(userId: number, id: number): Promise<boolean> {
  const result = await pool.query(
    `UPDATE reminders SET status = 'cancelled'
     WHERE id = $1 AND user_id = $2 AND status = 'scheduled'`,
    [id, userId],
  );
  return result.rowCount === 1;
}

export async function discardReminder(id: number): Promise<void> {
  await pool.query('DELETE FROM reminders WHERE id = $1', [id]);
}

export async function getReminder(id: number): Promise<ReminderRow | null> {
  const { rows } = await pool.query<ReminderRow>(
    `SELECT r.id, r.user_id, u.wa_id, r.text, r.remind_at, r.status
     FROM reminders r JOIN users u ON u.id = r.user_id WHERE r.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function markSent(id: number): Promise<void> {
  await pool.query(`UPDATE reminders SET status = 'sent' WHERE id = $1 AND status = 'scheduled'`, [id]);
}
