import { Queue } from 'bullmq';
import { createRedis } from '../redis';

export interface IncomingJob {
  userId: number;
  waId: string;
}
export interface OutgoingJob {
  waId: string;
  text: string;
}
export interface ReminderJob {
  reminderId: number;
}

export const connection = createRedis();

const keep = { age: 24 * 3600, count: 1000 };

/** Inbound messages waiting for the LLM agent. */
export const incomingQueue = new Queue<IncomingJob>('incoming', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: keep,
    removeOnFail: { age: 7 * 24 * 3600 },
  },
});

/** Replies waiting to be sent through the WhatsApp API (retried independently of the LLM call). */
export const outgoingQueue = new Queue<OutgoingJob>('outgoing', {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: keep,
    removeOnFail: { age: 7 * 24 * 3600 },
  },
});

/** Delayed jobs: one per scheduled reminder. */
export const reminderQueue = new Queue<ReminderJob>('reminders', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: keep,
    removeOnFail: { age: 7 * 24 * 3600 },
  },
});
