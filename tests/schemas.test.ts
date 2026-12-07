import { describe, expect, it } from 'vitest';
import { validateToolInput } from '../src/tools/schemas';

describe('validateToolInput', () => {
  it('accepts a valid reminder', () => {
    const r = validateToolInput('create_reminder', { text: 'Call mom', remind_at: '2026-12-08T09:00:00+05:30' });
    expect(r.ok).toBe(true);
  });

  it('rejects a reminder time without a UTC offset', () => {
    const r = validateToolInput('create_reminder', { text: 'Call mom', remind_at: '2026-12-08T09:00:00' });
    expect(r.ok).toBe(false);
  });

  it('rejects missing required fields', () => {
    expect(validateToolInput('create_reminder', { text: 'Call mom' }).ok).toBe(false);
  });

  it('rejects unexpected properties', () => {
    const r = validateToolInput('save_user_fact', { key: 'name', value: 'Nishant', extra: true });
    expect(r.ok).toBe(false);
  });

  it('applies the INR default currency for expenses', () => {
    const r = validateToolInput('log_expense', { amount: 250, category: 'food' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.currency).toBe('INR');
  });

  it('rejects zero, negative and non-numeric amounts', () => {
    expect(validateToolInput('log_expense', { amount: 0, category: 'food' }).ok).toBe(false);
    expect(validateToolInput('log_expense', { amount: -5, category: 'food' }).ok).toBe(false);
    expect(validateToolInput('log_expense', { amount: '250', category: 'food' }).ok).toBe(false);
  });

  it('only allows known summary periods', () => {
    expect(validateToolInput('get_expense_summary', { period: 'week' }).ok).toBe(true);
    expect(validateToolInput('get_expense_summary', { period: 'year' }).ok).toBe(false);
  });

  it('reports unknown tools', () => {
    const r = validateToolInput('delete_everything', {});
    expect(r.ok).toBe(false);
  });
});
