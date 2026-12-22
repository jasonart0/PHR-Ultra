import { describe, expect, it } from 'vitest';
import { extractResetTicket } from './password-recovery.service';

describe('password verification response', () => {
  it('extracts reset tickets from direct and enveloped responses', () => {
    expect(extractResetTicket('ticket-1')).toBe('ticket-1');
    expect(extractResetTicket({ data: { ResetTicket: 'ticket-2' } })).toBe('ticket-2');
    expect(extractResetTicket({ response: { Table: [{ resetTicket: 'ticket-3' }] } })).toBe('ticket-3');
  });

  it('allows a successful verification response without a ticket to progress', () => {
    expect(extractResetTicket({ success: true })).toBeNull();
  });
});
