import { describe, expect, it } from 'vitest';
import { formatLocal, utcOffset } from '../src/utils/time';

describe('utcOffset', () => {
  const winter = new Date('2026-12-07T00:00:00Z');

  it('handles half-hour offsets', () => {
    expect(utcOffset(winter, 'Asia/Kolkata')).toBe('+05:30');
  });

  it('handles UTC', () => {
    expect(utcOffset(winter, 'UTC')).toBe('+00:00');
  });

  it('handles negative offsets', () => {
    expect(utcOffset(winter, 'America/New_York')).toBe('-05:00');
  });
});

describe('formatLocal', () => {
  it('formats in the requested timezone', () => {
    const text = formatLocal(new Date('2026-12-07T08:30:00Z'), 'Asia/Kolkata');
    expect(text).toContain('2026');
    expect(text).toContain('December');
  });
});
