import Ajv from 'ajv';
import addFormats from 'ajv-formats';

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties: false;
  };
}

/**
 * Tool contracts. The same JSON Schema is sent to the model and used to validate
 * the model's arguments before any handler runs.
 */
export const toolDefinitions: ToolDefinition[] = [
  {
    name: 'create_reminder',
    description: 'Schedule a WhatsApp reminder for the user at a specific time.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', minLength: 1, maxLength: 500, description: 'What to remind the user about.' },
        remind_at: {
          type: 'string',
          format: 'date-time',
          description: 'When to send it, ISO 8601 with a UTC offset, e.g. 2026-01-15T09:00:00+05:30.',
        },
      },
      required: ['text', 'remind_at'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_reminders',
    description: "List the user's upcoming reminders with their ids.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'cancel_reminder',
    description: 'Cancel an upcoming reminder by its id (use list_reminders to find the id).',
    input_schema: {
      type: 'object',
      properties: { reminder_id: { type: 'integer', minimum: 1 } },
      required: ['reminder_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'log_expense',
    description: 'Record an expense the user has made.',
    input_schema: {
      type: 'object',
      properties: {
        amount: { type: 'number', exclusiveMinimum: 0, maximum: 10000000 },
        currency: { type: 'string', pattern: '^[A-Za-z]{3}$', default: 'INR', description: 'ISO 4217 code, default INR.' },
        category: { type: 'string', minLength: 1, maxLength: 50, description: 'Short category such as food, travel, rent.' },
        description: { type: 'string', maxLength: 200 },
        spent_at: {
          type: 'string',
          format: 'date-time',
          description: 'When it was spent (ISO 8601 with offset). Omit for now.',
        },
      },
      required: ['amount', 'category'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_expense_summary',
    description: 'Total spending grouped by category for today, this week or this month.',
    input_schema: {
      type: 'object',
      properties: { period: { type: 'string', enum: ['today', 'week', 'month'] } },
      required: ['period'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_user_fact',
    description: 'Remember a stable fact about the user for future conversations (e.g. name, preferred language).',
    input_schema: {
      type: 'object',
      properties: {
        key: { type: 'string', minLength: 1, maxLength: 50 },
        value: { type: 'string', minLength: 1, maxLength: 200 },
      },
      required: ['key', 'value'],
      additionalProperties: false,
    },
  },
];

const ajv = new Ajv({ allErrors: true, useDefaults: true });
addFormats(ajv);
const validators = new Map(toolDefinitions.map((t) => [t.name, ajv.compile(t.input_schema)]));

export type ValidationResult = { ok: true; value: Record<string, unknown> } | { ok: false; error: string };

export function validateToolInput(name: string, input: unknown): ValidationResult {
  const validate = validators.get(name);
  if (!validate) return { ok: false, error: `Unknown tool: ${name}` };
  const value = (input ?? {}) as Record<string, unknown>;
  if (!validate(value)) return { ok: false, error: ajv.errorsText(validate.errors, { dataVar: 'input' }) };
  return { ok: true, value };
}
