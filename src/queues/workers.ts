import { Worker } from 'bullmq';
import { connection, outgoingQueue, type IncomingJob, type OutgoingJob, type ReminderJob } from './queues';
import { runAgent } from '../agent/agent';
import { sendText } from '../whatsapp/client';
import { getUserById } from '../repos/users';
import { listFacts } from '../repos/facts';
import { insertAssistantMessage, recentMessages } from '../repos/messages';
import { getReminder, markSent } from '../repos/reminders';

const HISTORY_FETCH_LIMIT = 60;

export function startWorkers(): Worker[] {
  // 1. Run the agent for each inbound message, then hand the reply to the outgoing queue.
  const incoming = new Worker<IncomingJob>(
    'incoming',
    async (job) => {
      const user = await getUserById(job.data.userId);
      const [facts, history] = await Promise.all([listFacts(user.id), recentMessages(user.id, HISTORY_FETCH_LIMIT)]);
      const reply = await runAgent({ user, facts, history });
      const messageId = await insertAssistantMessage(user.id, reply);
      await outgoingQueue.add('send', { waId: user.wa_id, text: reply }, { jobId: `out-${messageId}` });
    },
    { connection, concurrency: 5 },
  );

  // 2. Send replies. Retrying here never re-runs the LLM.
  const outgoing = new Worker<OutgoingJob>(
    'outgoing',
    async (job) => {
      await sendText(job.data.waId, job.data.text);
    },
    { connection, concurrency: 10 },
  );

  // 3. Fire reminders when their delayed job becomes due.
  const reminders = new Worker<ReminderJob>(
    'reminders',
    async (job) => {
      const reminder = await getReminder(job.data.reminderId);
      if (!reminder || reminder.status !== 'scheduled') return; // cancelled or already sent
      const text = `\u23F0 Reminder: ${reminder.text}`;
      await insertAssistantMessage(reminder.user_id, text);
      await outgoingQueue.add('send', { waId: reminder.wa_id, text }, { jobId: `reminder-out-${reminder.id}` });
      await markSent(reminder.id);
    },
    { connection, concurrency: 5 },
  );

  const workers = [incoming, outgoing, reminders];
  for (const worker of workers) {
    worker.on('failed', (job, err) => {
      console.error(`[${worker.name}] job ${job?.id} failed: ${err.message}`);
    });
    worker.on('error', (err) => {
      console.error(`[${worker.name}] worker error: ${err.message}`);
    });
  }
  return workers;
}
