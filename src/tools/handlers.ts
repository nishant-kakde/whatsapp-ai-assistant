import { validateToolInput } from './schemas';
import type { UserRow } from '../repos/users';
import { upsertFact } from '../repos/facts';
import { cancelReminder, createReminder, discardReminder, listUpcoming } from '../repos/reminders';
import { insertExpense, summarize, type Period } from '../repos/expenses';
import { reminderQueue } from '../queues/queues';
import { formatLocal } from '../utils/time';

export interface ToolContext {
  user: UserRow;
}

export interface ToolOutput {
  content: string;
  isError: boolean;
}

const ok = (data: unknown): ToolOutput => ({ content: JSON.stringify(data), isError: false });
const fail = (message: string): ToolOutput => ({ content: JSON.stringify({ error: message }), isError: true });

/** Validates the model's arguments against the tool's JSON Schema, then runs the handler. */
export async function executeTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolOutput> {
  const validation = validateToolInput(name, input);
  if (!validation.ok) return fail(validation.error);
  const args = validation.value;
  const { user } = ctx;

  try {
    switch (name) {
      case 'create_reminder': {
        const remindAt = new Date(args.remind_at as string);
        const delay = remindAt.getTime() - Date.now();
        if (Number.isNaN(delay) || delay < 10_000) return fail('remind_at must be a valid time at least 10 seconds in the future.');
        const id = await createReminder(user.id, args.text as string, remindAt);
        try {
          await reminderQueue.add('send', { reminderId: id }, { jobId: `reminder-${id}`, delay });
        } catch (err) {
          await discardReminder(id);
          throw err;
        }
        return ok({ reminder_id: id, scheduled_for: formatLocal(remindAt, user.timezone) });
      }

      case 'list_reminders': {
        const rows = await listUpcoming(user.id);
        return ok(rows.map((r) => ({ id: r.id, text: r.text, at: formatLocal(new Date(r.remind_at), user.timezone) })));
      }

      case 'cancel_reminder': {
        const id = args.reminder_id as number;
        const cancelled = await cancelReminder(user.id, id);
        if (!cancelled) return fail(`No upcoming reminder with id ${id}.`);
        try {
          const job = await reminderQueue.getJob(`reminder-${id}`);
          await job?.remove();
        } catch {
          // The reminder worker also checks the status, so a leftover job is harmless.
        }
        return ok({ cancelled: id });
      }

      case 'log_expense': {
        const id = await insertExpense({
          userId: user.id,
          amount: args.amount as number,
          currency: (args.currency as string | undefined) ?? 'INR',
          category: args.category as string,
          description: args.description as string | undefined,
          spentAt: args.spent_at ? new Date(args.spent_at as string) : undefined,
        });
        return ok({ expense_id: id, saved: true });
      }

      case 'get_expense_summary': {
        const rows = await summarize(user.id, user.timezone, args.period as Period);
        return ok({ period: args.period, breakdown: rows });
      }

      case 'save_user_fact': {
        await upsertFact(user.id, args.key as string, args.value as string);
        return ok({ saved: true });
      }

      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (err) {
    console.error(`Tool ${name} failed`, err);
    return fail('Internal error while running the tool.');
  }
}
