import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config';
import { buildContext, type ChatMessage, type FactLike } from './context';
import { buildSystemPrompt } from './prompt';
import { toolDefinitions } from '../tools/schemas';
import { executeTool } from '../tools/handlers';
import type { UserRow } from '../repos/users';

const MAX_STEPS = 6;
const FALLBACK = "Sorry, I couldn't complete that. Could you try again?";

const client = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });

const tools = toolDefinitions.map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: t.input_schema,
})) as Anthropic.Tool[];

export interface AgentInput {
  user: UserRow;
  facts: FactLike[];
  history: ChatMessage[];
}

/** Runs the tool-calling loop and returns the final text reply for the user. */
export async function runAgent({ user, facts, history }: AgentInput): Promise<string> {
  const { factsBlock, messages } = buildContext({ facts, history, budget: config.CONTEXT_TOKEN_BUDGET });
  if (messages.length === 0) return FALLBACK;

  const system = buildSystemPrompt({ factsBlock, timezone: user.timezone, now: new Date() });
  const conversation: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));

  for (let step = 0; step < MAX_STEPS; step++) {
    const response = await client.messages.create({
      model: config.LLM_MODEL,
      max_tokens: 1024,
      system,
      tools,
      messages: conversation,
    });

    conversation.push({ role: 'assistant', content: response.content });

    if (response.stop_reason !== 'tool_use') {
      const text = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();
      return text || FALLBACK;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== 'tool_use') continue;
      const output = await executeTool(block.name, block.input, { user });
      results.push({ type: 'tool_result', tool_use_id: block.id, content: output.content, is_error: output.isError });
    }
    conversation.push({ role: 'user', content: results });
  }

  return FALLBACK;
}
