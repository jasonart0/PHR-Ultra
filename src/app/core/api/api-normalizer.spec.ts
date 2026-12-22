import { describe, expect, it } from 'vitest';
import { normalizeApiPayload, normalizeApiRows, readNumber, readText } from './api-normalizer';

describe('API response normalization', () => {
  it('unwraps nested verified envelopes', () => {
    expect(normalizeApiPayload({ response: { result: { data: [{ id: 1 }] } } })).toEqual([{ id: 1 }]);
  });

  it('supports Table and Table1 row collections', () => {
    expect(normalizeApiRows({ Table: [{ id: 1 }] })).toEqual([{ id: 1 }]);
    expect(normalizeApiRows({ Table1: [{ id: 2 }] })).toEqual([{ id: 2 }]);
  });

  it('handles malformed, null and partial values safely', () => {
    expect(normalizeApiRows(null)).toEqual([]);
    expect(normalizeApiRows({ Table: 'invalid' })).toEqual([{ Table: 'invalid' }]);
    expect(readText({ value: ' 98 ' }, ['value'])).toBe('98');
    expect(readNumber({ value: 'not-a-number' }, ['value'])).toBeUndefined();
  });
});
