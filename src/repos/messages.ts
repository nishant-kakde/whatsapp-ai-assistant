import { pool } from '../db/pool';
import type { ChatMessage } from '../agent/context';

/**
 * Stores an inbound message. Returns false if this WhatsApp message id was already stored,
 * which is how duplicate webhook deliveries are detected.
 */
export async function insertIncomingMessage(userId: number, waMessageId: string, content: string): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO messages (user_id, wa_message_id, role, content)
     VALUES ($1, $2, 'user', $3)
     ON CONFLICT (wa_message_id) DO NOTHING`,
    [userId, waMessageId, content],
  );
  return result.rowCount === 1;
}

export async function deleteByWaMessageId(waMessageId: string): Promise<void> {
  await pool.query('DELETE FROM messages WHERE wa_message_id = $1', [waMessageId]);
}

export async function insertAssistantMessage(userId: number, content: string): Promise<number> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO messages (user_id, role, content) VALUES ($1, 'assistant', $2) RETURNING id`,
    [userId, content],
  );
  return Number(rows[0].id);
}

/** Most recent messages for a user, oldest first. */
export async function recentMessages(userId: number, limit: number): Promise<ChatMessage[]> {
  const { rows } = await pool.query<ChatMessage>(
    `SELECT role, content FROM messages WHERE user_id = $1 ORDER BY id DESC LIMIT $2`,
    [userId, limit],
  );
  return rows.reverse();
}
