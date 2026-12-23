import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { isRecord, normalizeApiPayload, normalizeApiRows, readText } from '../api/api-normalizer';

@Injectable({ providedIn: 'root' })
export class PasswordRecoveryService {
  private readonly api = inject(ApiClientService);

  requestReset(email: string): Observable<unknown> {
    return this.api.authPost('/api/password/reset/request', { Email: email.trim() });
  }

  verifyCode(email: string, code: string): Observable<string | null> {
    return this.api.authPost<unknown>('/api/password/reset/verify', {
      Email: email.trim(),
      Code: code.trim(),
    }).pipe(map((response) => {
      const payload = normalizeApiPayload(response);
      if (isRecord(payload)) {
        const success = readText(payload, ['Success', 'success', 'IsSuccess', 'isSuccess']);
        if (success?.toLowerCase() === 'false') throw new Error('The verification code was rejected.');
      }
      const ticket = extractResetTicket(response);
      if (!ticket) throw new Error('The verification response did not include a reset ticket.');
      return ticket;
    }));
  }

  completeReset(email: string, resetTicket: string, password: string): Observable<unknown> {
    return this.api.authPost('/api/password/reset/complete', {
      Email: email.trim(),
      ResetTicket: resetTicket,
      NewPassword: encodePasswordForApi(password),
    });
  }
}

export function encodePasswordForApi(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((byte) => binary += String.fromCharCode(byte));
  return globalThis.btoa(binary);
}

export function extractResetTicket(response: unknown): string | null {
  const payload = normalizeApiPayload(response);
  if (typeof payload === 'string' && payload.trim()) return payload.trim();

  const candidates = [
    ...(isRecord(response) ? [response] : []),
    ...(isRecord(payload) ? [payload] : []),
    ...normalizeApiRows(response),
    ...normalizeApiRows(payload),
  ];

  for (const candidate of candidates) {
    const ticket = readText(candidate, ['ResetTicket', 'resetTicket']);
    if (ticket) return ticket;
  }
  return null;
}
