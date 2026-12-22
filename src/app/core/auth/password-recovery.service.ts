import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { isRecord, normalizeApiPayload, readText } from '../api/api-normalizer';

@Injectable({ providedIn: 'root' })
export class PasswordRecoveryService {
  private readonly api = inject(ApiClientService);

  requestReset(email: string): Observable<unknown> {
    return this.api.authPost('/api/password/reset/request', { Email: email.trim() });
  }

  verifyCode(email: string, code: string): Observable<string> {
    return this.api.authPost<unknown>('/api/password/reset/verify', {
      Email: email.trim(),
      Code: code.trim(),
    }).pipe(map((response) => {
      const payload = normalizeApiPayload(response);
      const ticket = isRecord(payload) ? readText(payload, ['ResetTicket', 'resetTicket']) : undefined;
      if (!ticket) throw new Error('The verification response did not include a reset ticket.');
      return ticket;
    }));
  }
}
