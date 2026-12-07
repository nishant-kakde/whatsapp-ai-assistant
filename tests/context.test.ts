import { describe, expect, it } from 'vitest';
import { buildContext, estimateTokens, selectHistory, type ChatMessage } from '../src/agent/context';

const msg = (role: 'user' | 'assistant', content: string): ChatMessage => ({ role, content });

describe('selectHistory', () => {
  it('keeps everything when it fits the budget', () => {
    const history = [msg('user', 'hi'), msg('assistant', 'hello'), msg('user', 'remind me')];
    expect(selectHistory(history, 1000)).toEqual(history);
  });

  it('drops the oldest messages first when over budget', () => {
    const old = msg('user', 'a'.repeat(400));
    const mid = msg('assistant', 'b'.repeat(40));
    const latest = msg('user', 'c'.repeat(40));
    const budget = estimateTokens(mid.content) + estimateTokens(latest.content);
    expect(selectHistory([old, mid, latest], budget)).toEqual([latest]); // mid is an assistant message, so it is trimmed from the front
  });

  it('never starts with an assistant message', () => {
    const result = selectHistory([msg('assistant', 'x'), msg('user', 'y')], 1000);
    expect(result[0].role).toBe('user');
  });

  it('always keeps the latest message even if it exceeds the budget', () => {
    const latest = msg('user', 'z'.repeat(10_000));
    expect(selectHistory([msg('user', 'old'), latest], 10)).toEqual([latest]);
  });
});

describe('buildContext', () => {
  it('formats facts and spends part of the budget on them', () => {
    const facts = [{ key: 'name', value: 'Nishant' }];
    const history = [msg('user', 'x'.repeat(2000)), msg('assistant', 'ok'), msg('user', 'latest')];
    const ctx = buildContext({ facts, history, budget: 300 });
    expect(ctx.factsBlock).toBe('- name: Nishant');
    expect(ctx.messages.at(-1)?.content).toBe('latest');
  });

  it('returns an empty facts block when there are no facts', () => {
    expect(buildContext({ facts: [], history: [msg('user', 'hi')], budget: 100 }).factsBlock).toBe('');
  });
});
