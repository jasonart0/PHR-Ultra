import { inject, Injectable } from '@angular/core';
import { finalize, map, Observable, shareReplay, switchMap, tap } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { normalizeApiPayload, readText, isRecord } from '../api/api-normalizer';
import { AuthSession } from '../api/api.types';
import { SessionService } from './session.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClientService);
  private readonly sessions = inject(SessionService);
  private loginRequest: Observable<AuthSession> | null = null;

  login(email: string, password: string): Observable<AuthSession> {
    if (this.loginRequest) return this.loginRequest;
    this.loginRequest = this.api.authPost<unknown>('/api/phr/login', { email: email.trim(), password }).pipe(
      map((response) => {
        const payload = normalizeApiPayload(response);
        if (!isRecord(payload)) throw new Error('Invalid authentication response.');
        const accessToken = readText(payload, ['accessToken']);
        const tokenType = readText(payload, ['tokenType']) ?? 'Bearer';
        const userId = readText(payload, ['userId']);
        if (!accessToken || !userId) throw new Error('Authentication response is missing required identifiers.');
        return {
          accessToken,
          tokenType,
          userId,
          patientId: readText(payload, ['patientId']),
          practiceId: readText(payload, ['practiceId']),
        };
      }),
      tap((session) => this.sessions.set(session)),
      switchMap((session) => this.getLoggedInUser(session.userId).pipe(
        map((response) => {
          const detail = normalizeApiPayload(response);
          if (!isRecord(detail)) return session;
          return {
            ...session,
            patientId: session.patientId ?? readText(detail, ['patientId', 'PatientId']),
            practiceId: session.practiceId ?? readText(detail, ['practiceId', 'PracticeId']),
          };
        }),
      )),
      tap((session) => this.sessions.set(session)),
      finalize(() => this.loginRequest = null),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.loginRequest;
  }

  getLoggedInUser(userId: string): Observable<unknown> {
    return this.api.post(`/phr/getPHRLogedInUserDetail/${encodeURIComponent(userId)}`);
  }
}
