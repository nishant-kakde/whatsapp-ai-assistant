import { pool } from '../db/pool';
import { config } from '../config';

export interface UserRow {
  id: number;
  wa_id: string;
  timezone: string;
}

export async function upsertUser(waId: string): Promise<UserRow> {
  const { rows } = await pool.query<UserRow>(
    `INSERT INTO users (wa_id, timezone) VALUES ($1, $2)
     ON CONFLICT (wa_id) DO UPDATE SET wa_id = EXCLUDED.wa_id
     RETURNING id, wa_id, timezone`,
    [waId, config.DEFAULT_TIMEZONE],
  );
  return rows[0];
}

export async function getUserById(id: number): Promise<UserRow> {
  const { rows } = await pool.query<UserRow>('SELECT id, wa_id, timezone FROM users WHERE id = $1', [id]);
  if (!rows[0]) throw new Error(`User ${id} not found`);
  return rows[0];
}
