export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface FactLike {
  key: string;
  value: string;
}

/** Cheap token estimate (about 4 characters per token). Good enough for budgeting. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4) + 4;
}

export function formatFacts(facts: FactLike[]): string {
  if (facts.length === 0) return '';
  return facts.map((f) => `- ${f.key}: ${f.value}`).join('\n');
}

/**
 * Keeps the newest messages that fit in the token budget, in chronological order.
 * The latest message is always kept, and the window never starts with an assistant message
 * (the model API expects a conversation to begin with the user).
 */
export function selectHistory(history: ChatMessage[], budget: number): ChatMessage[] {
  const picked: ChatMessage[] = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const cost = estimateTokens(history[i].content);
    if (picked.length > 0 && used + cost > budget) break;
    picked.push(history[i]);
    used += cost;
  }
  picked.reverse();
  while (picked.length > 0 && picked[0].role !== 'user') picked.shift();
  return picked;
}

export interface BuiltContext {
  factsBlock: string;
  messages: ChatMessage[];
}

/**
 * Combines persisted user facts with a window of recent messages inside one token budget.
 * Facts are always included first; the recent-message window gets whatever budget remains.
 */
export function buildContext(input: { facts: FactLike[]; history: ChatMessage[]; budget: number }): BuiltContext {
  const factsBlock = formatFacts(input.facts);
  const remaining = Math.max(input.budget - estimateTokens(factsBlock), 200);
  return { factsBlock, messages: selectHistory(input.history, remaining) };
}
