import { inject, Injectable } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, switchMap, tap } from 'rxjs';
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
        const accessToken = readText(payload, ['accessToken', 'AccessToken', 'token', 'Token']);
        const tokenType = readText(payload, ['tokenType', 'TokenType']) ?? 'Bearer';
        const claims = accessToken ? decodeJwtClaims(accessToken) : undefined;
        const userId = readText(payload, ['userId', 'user_id', 'UserId', 'userID', 'UserID'])
          ?? readText(claims, ['userId', 'user_id', 'UserId', 'userID', 'UserID', 'sub']);
        if (!accessToken || !userId) throw new Error('Authentication response is missing required identifiers.');
        return {
          accessToken,
          tokenType,
          userId,
          patientId: readText(payload, ['patientId', 'patient_id', 'PatientId', 'patientID', 'PatientID'])
            ?? readText(claims, ['patientId', 'patient_id', 'PatientId', 'patientID', 'PatientID']),
          practiceId: readText(payload, ['practiceId', 'practice_id', 'PracticeId', 'practiceID', 'PracticeID'])
            ?? readText(claims, ['practiceId', 'practice_id', 'PracticeId', 'practiceID', 'PracticeID']),
        };
      }),
      tap((session) => this.sessions.set(session)),
      switchMap((session) => this.getLoggedInUser(session.userId).pipe(
        map((response) => {
          const detail = normalizeApiPayload(response);
          if (!isRecord(detail)) return session;
          return {
            ...session,
            patientId: session.patientId ?? readText(detail, ['patientId', 'PatientId', 'patientID', 'PatientID']),
            practiceId: session.practiceId ?? readText(detail, ['practiceId', 'PracticeId', 'practiceID', 'PracticeID']),
          };
        }),
        catchError(() => of(session)),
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

export function decodeJwtClaims(token: string): Record<string, unknown> | undefined {
  const encoded = token.split('.')[1];
  if (!encoded) return undefined;
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    const decoded: unknown = JSON.parse(globalThis.atob(normalized));
    return isRecord(decoded) ? decoded : undefined;
  } catch {
    return undefined;
  }
}
