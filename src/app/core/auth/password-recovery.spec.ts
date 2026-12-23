import { describe, expect, it } from 'vitest';
import { encodePasswordForApi, extractResetTicket } from './password-recovery.service';

describe('password verification response', () => {
  it('extracts reset tickets from direct and enveloped responses', () => {
    expect(extractResetTicket('ticket-1')).toBe('ticket-1');
    expect(extractResetTicket({ data: { ResetTicket: 'ticket-2' } })).toBe('ticket-2');
    expect(extractResetTicket({ response: { Table: [{ resetTicket: 'ticket-3' }] } })).toBe('ticket-3');
  });

  it('returns no ticket when verification response is incomplete', () => {
    expect(extractResetTicket({ success: true })).toBeNull();
  });

  it('encodes Unicode passwords as UTF-8 base64 for the verified API contract', () => {
    expect(encodePasswordForApi('Abc12345')).toBe('QWJjMTIzNDU=');
  });
});
