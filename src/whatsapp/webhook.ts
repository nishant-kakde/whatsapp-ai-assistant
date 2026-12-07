import express, { Router } from 'express';
import { config } from '../config';
import { verifySignature } from './signature';
import { extractMessages, type IncomingMessage } from './payload';
import { upsertUser } from '../repos/users';
import { deleteByWaMessageId, insertIncomingMessage } from '../repos/messages';
import { incomingQueue, outgoingQueue } from '../queues/queues';

async function handleIncoming(message: IncomingMessage): Promise<void> {
  if (config.ALLOWED_WA_IDS.length > 0 && !config.ALLOWED_WA_IDS.includes(message.from)) {
    console.warn(`Ignoring message from number that is not allowed: ${message.from}`);
    return;
  }

  const user = await upsertUser(message.from);
  const isText = message.type === 'text' && !!message.text;
  const content = isText ? (message.text as string) : `[${message.type} message]`;

  // Idempotency: WhatsApp retries deliveries, so the same message id can arrive several times.
  const isNew = await insertIncomingMessage(user.id, message.id, content);
  if (!isNew) return;

  try {
    if (isText) {
      await incomingQueue.add('process', { userId: user.id, waId: message.from }, { jobId: `in-${message.id}` });
    } else {
      await outgoingQueue.add(
        'send',
        { waId: message.from, text: 'I can only read text messages for now. Please type your request.' },
        { jobId: `unsupported-${message.id}` },
      );
    }
  } catch (err) {
    // Could not enqueue: forget the message so Meta's retry is treated as new, not as a duplicate.
    await deleteByWaMessageId(message.id);
    throw err;
  }
}

export function webhookRouter(): Router {
  const router = Router();

  // Meta calls this once when you register the webhook URL.
  router.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === config.WHATSAPP_VERIFY_TOKEN && typeof challenge === 'string') {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  // The raw body is needed to verify the signature, so no JSON parser runs before this route.
  router.post('/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
    const raw = req.body as unknown;
    if (!Buffer.isBuffer(raw) || !verifySignature(raw, req.header('x-hub-signature-256'), config.WHATSAPP_APP_SECRET)) {
      res.sendStatus(401);
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(raw.toString('utf8'));
    } catch {
      res.sendStatus(400);
      return;
    }

    try {
      for (const message of extractMessages(payload)) {
        await handleIncoming(message);
      }
      res.sendStatus(200);
    } catch (err) {
      console.error('Webhook processing failed', err);
      res.sendStatus(500); // Meta will retry; idempotency makes that safe
    }
  });

  return router;
}
