import { pool } from '../db/pool';

export interface Fact {
  key: string;
  value: string;
}

export async function upsertFact(userId: number, key: string, value: string): Promise<void> {
  await pool.query(
    `INSERT INTO user_facts (user_id, key, value) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [userId, key.trim().toLowerCase(), value.trim()],
  );
}

export async function listFacts(userId: number, limit = 30): Promise<Fact[]> {
  const { rows } = await pool.query<Fact>(
    `SELECT key, value FROM user_facts WHERE user_id = $1 ORDER BY updated_at DESC LIMIT $2`,
    [userId, limit],
  );
  return rows;
}
