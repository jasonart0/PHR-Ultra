import { ApiRecord } from './api.types';

const envelopes = ['data', 'result', 'response'] as const;

export function isRecord(value: unknown): value is ApiRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeApiPayload(value: unknown): unknown {
  let current = value;
  const visited = new Set<unknown>();

  while (isRecord(current) && !visited.has(current)) {
    visited.add(current);
    const record = current;
    const envelope = envelopes.find((key) => record[key] !== undefined && record[key] !== null);
    if (!envelope) break;
    current = record[envelope];
  }

  return current;
}

export function normalizeApiRows(value: unknown): ApiRecord[] {
  const normalized = normalizeApiPayload(value);
  if (Array.isArray(normalized)) return normalized.filter(isRecord);
  if (!isRecord(normalized)) return [];

  for (const key of ['Table', 'Table1'] as const) {
    const rows = normalized[key];
    if (Array.isArray(rows)) return rows.filter(isRecord);
  }

  return [normalized];
}

export function readText(record: ApiRecord | undefined, keys: readonly string[]): string | undefined {
  if (!record) return undefined;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return undefined;
}

export function readNumber(record: ApiRecord | undefined, keys: readonly string[]): number | undefined {
  const value = readText(record, keys);
  if (value === undefined) return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
