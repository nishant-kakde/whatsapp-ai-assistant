import express from 'express';
import { config } from './config';
import { migrate } from './db/migrate';
import { pool } from './db/pool';
import { webhookRouter } from './whatsapp/webhook';
import { startWorkers } from './queues/workers';
import { connection, incomingQueue, outgoingQueue, reminderQueue } from './queues/queues';

async function main(): Promise<void> {
  await migrate();

  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(webhookRouter());

  const workers = startWorkers();
  const server = app.listen(config.PORT, () => {
    console.log(`WhatsApp assistant listening on port ${config.PORT}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);
    server.close();
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([incomingQueue.close(), outgoingQueue.close(), reminderQueue.close()]);
    await pool.end();
    connection.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal error during startup', err);
  process.exit(1);
});
