# WhatsApp AI Assistant

A WhatsApp assistant powered by an LLM with tool calling. Chat with it like a person: it sets reminders, logs expenses, summarises your spending and remembers facts about you. It is built on the WhatsApp Cloud API with Node.js, TypeScript, PostgreSQL, BullMQ and Redis.

> Status: in progress. Core flow (webhook, agent, reminders, expenses, memory) works end to end.

## What it can do

| You say | What happens |
| --- | --- |
| "Remind me to call mom tomorrow at 9am" | Creates a reminder and schedules a delayed BullMQ job. At the time, you get a WhatsApp message. |
| "What reminders do I have?" / "Cancel reminder 3" | Lists or cancels upcoming reminders. |
| "Spent 250 on lunch" | Logs an expense (amount, category, optional date). |
| "How much did I spend this week?" | Returns totals grouped by category, in your timezone. |
| "My name is Nishant, reply in short sentences" | Saves a long-term fact used in future conversations. |

## Architecture

```mermaid
flowchart LR
    WA[WhatsApp Cloud API] -->|POST /webhook| W[Express webhook]
    W -->|verify signature, dedupe by message id| DB[(PostgreSQL)]
    W -->|enqueue| QI[[incoming queue]]
    QI --> AG[Agent worker]
    AG <-->|tool calls, validated with JSON Schema| T[Tools: reminders, expenses, facts]
    T --> DB
    T -->|delayed job| QR[[reminders queue]]
    AG -->|reply| QO[[outgoing queue]]
    QR -->|when due| QO
    QO --> S[Sender worker]
    S -->|Graph API| WA
    Redis[(Redis)] --- QI
    Redis --- QO
    Redis --- QR
```

### Design decisions

- **Signature verification.** Every webhook POST is checked against `X-Hub-Signature-256` (HMAC-SHA256 over the raw body, constant-time comparison). Unsigned or tampered requests get a 401.
- **Idempotent webhook.** WhatsApp retries deliveries. Each inbound message is stored with a unique `wa_message_id`; a duplicate insert is a no-op, so a message is processed once. If enqueueing fails, the row is removed so Meta's retry is treated as new.
- **Queues decouple everything.** The webhook only validates, stores and enqueues, so it answers Meta quickly. The LLM call, the WhatsApp send and reminders each run in their own BullMQ worker with retries and backoff. A failed send never re-runs the LLM.
- **Validated tool calls.** Each tool has one JSON Schema that is sent to the model and also used (via Ajv) to validate the model's arguments before any code runs. Invalid calls return an error to the model so it can correct itself.
- **Reminders as delayed jobs.** Each reminder is a row in PostgreSQL plus a delayed BullMQ job. The worker re-checks the row's status before sending, so cancelled reminders never fire.
- **Context within a token budget.** The prompt contains persisted user facts plus the most recent messages that fit in `CONTEXT_TOKEN_BUDGET` (newest kept first, latest message always kept).

## Tech stack

Node.js 20+, TypeScript, Express, PostgreSQL (`pg`), BullMQ, Redis (`ioredis`), Ajv (JSON Schema validation), Zod (config), Anthropic SDK, Vitest.

## Getting started

### 1. Prerequisites

- Node.js 20 or newer and Docker
- A Meta developer account with a WhatsApp Business app ([Cloud API getting started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started))
- An Anthropic API key
- A public HTTPS URL for the webhook while developing (for example [ngrok](https://ngrok.com): `ngrok http 3000`)

### 2. Install and configure

```bash
git clone https://github.com/nishant-kakde/whatsapp-ai-assistant.git
cd whatsapp-ai-assistant
npm install
cp .env.example .env      # then fill in the values
docker compose up -d      # PostgreSQL and Redis
```

| Variable | Where to find it |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Meta app dashboard, WhatsApp, API setup (temporary token for testing) |
| `WHATSAPP_PHONE_NUMBER_ID` | Same page, under the test phone number |
| `WHATSAPP_APP_SECRET` | App settings, Basic, App secret |
| `WHATSAPP_VERIFY_TOKEN` | Any random string you choose; you enter the same one in Meta |
| `ANTHROPIC_API_KEY` | Anthropic Console |
| `ALLOWED_WA_IDS` | Optional allowlist of numbers (country code, no `+`). Recommended in development. |

### 3. Run

```bash
npm run dev
```

The database schema is created automatically on startup (or run `npm run db:migrate`).

### 4. Connect WhatsApp

1. In your Meta app, open WhatsApp, Configuration, and set the callback URL to `https://<your-public-url>/webhook` with your `WHATSAPP_VERIFY_TOKEN`.
2. Subscribe to the `messages` webhook field.
3. Add your phone number as a test recipient and send "Hi" to the test number.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start with auto-reload |
| `npm run build` / `npm start` | Compile to `dist/` and run |
| `npm test` | Run unit tests |
| `npm run typecheck` | Type-check without emitting |
| `npm run db:migrate` | Apply `sql/schema.sql` |

## Project structure

```
src/
  index.ts              app bootstrap and graceful shutdown
  config.ts             env validation (Zod)
  whatsapp/             webhook, signature check, payload parsing, send client
  queues/               BullMQ queues and workers (incoming, outgoing, reminders)
  agent/                tool-calling loop, system prompt, context budgeting
  tools/                tool JSON Schemas and handlers
  repos/                PostgreSQL queries (users, messages, facts, reminders, expenses)
  db/                   pool and migration
  utils/                timezone helpers
sql/schema.sql          database schema
tests/                  unit tests
```

## Testing

```bash
npm test
```

Unit tests cover webhook signature verification, payload parsing, tool argument validation, context budgeting and timezone handling.

## Known limitations and next steps

- **24-hour window.** WhatsApp only allows free-form messages within 24 hours of the user's last message. Reminders due later need an approved message template.
- **Message ordering.** Two messages from the same user sent very quickly may be processed in parallel. Per-user serialisation would fix this.
- **Token estimate.** Context budgeting uses a rough 4-characters-per-token estimate, not the model's tokenizer.
- **Text only.** Images, voice notes and documents get a polite "text only" reply.
- Ideas: recurring reminders, expense edit and delete, CSV export, integration tests with Testcontainers, message templates for reminders.

## License

MIT
