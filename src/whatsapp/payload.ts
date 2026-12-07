export interface IncomingMessage {
  id: string;
  from: string;
  type: string;
  text?: string;
}

type Loose = Record<string, unknown>;

const asArray = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);

/** Pulls user messages out of a WhatsApp Cloud API webhook payload. Status updates are ignored. */
export function extractMessages(payload: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of asArray((payload as Loose | null)?.entry)) {
    for (const change of asArray(entry.changes)) {
      const value = change.value as Loose | undefined;
      for (const m of asArray(value?.messages)) {
        const id = typeof m.id === 'string' ? m.id : undefined;
        const from = typeof m.from === 'string' ? m.from : undefined;
        if (!id || !from) continue;
        const type = typeof m.type === 'string' ? m.type : 'unknown';
        const body = (m.text as Loose | undefined)?.body;
        out.push({ id, from, type, text: type === 'text' && typeof body === 'string' ? body : undefined });
      }
    }
  }
  return out;
}
