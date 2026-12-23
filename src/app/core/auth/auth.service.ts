import { inject, Injectable } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, switchMap, tap } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { isRecord } from '../api/api-normalizer';
import { AuthSession, PatientOption } from '../api/api.types';
import { SessionService } from './session.service';
import { encodePasswordForApi } from './password-recovery.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClientService);
  private readonly sessions = inject(SessionService);
  private loginRequest: Observable<AuthSession> | null = null;

  login(email: string, password: string): Observable<AuthSession> {
    if (this.loginRequest) return this.loginRequest;
    this.loginRequest = this.api.authPost<unknown>('/api/phr/login', { email: email.trim(), password }).pipe(
      map((response) => {
        const records = collectRecords(response);
        const accessToken = findText(records, ['accessToken', 'access_token', 'token', 'bearerToken', 'jwtToken']);
        const idToken = findText(records, ['idToken', 'id_token']);
        const tokenType = findText(records, ['tokenType', 'token_type']) ?? 'Bearer';
        const claims = idToken ? decodeJwtClaims(idToken) : accessToken ? decodeJwtClaims(accessToken) : undefined;
        if (claims) records.push(claims);
        const userId = findText(records, ['userId', 'user_id', 'UserID', 'login_user_id', 'sub']);
        if (!accessToken || !userId) throw new Error('Authentication response is missing required identifiers.');
        return {
          accessToken,
          tokenType,
          userId,
          patientId: findText(records, ['patientId', 'patient_id', 'PatientID']),
          practiceId: findText(records, ['practiceId', 'practice_id', 'PracticeID']),
          providerId: findText(records, ['providerId', 'provider_id', 'ProviderID']),
          locationId: findText(records, ['locationId', 'location_id', 'LocationID']),
          chartId: findText(records, ['chartId', 'chart_id', 'ChartID']),
          logInId: findText(records, ['logInId', 'login_id', 'LoginID']),
          loginLogId: findText(records, ['loginLogId', 'login_log_id', 'LoginLogID', 'logInId']),
          userName: findText(records, ['userName', 'user_name', 'full_name', 'name']),
          email: findText(records, ['email', 'email_address', 'user_email']),
          expiresAt: findText(records, ['expiresAt', 'expires_at', 'expiration']),
          patients: extractPatientOptions(records),
        };
      }),
      tap((session) => this.sessions.set(session)),
      switchMap((session) => this.getLoggedInUser(session.userId).pipe(
        map((response) => this.enrichSessionFromDetail(session, response)),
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

  enrichSessionFromDetail(session: AuthSession, response: unknown): AuthSession {
    const records = collectRecords(response);
    const options = extractPatientOptions(records);
    return {
      ...session,
      patientId: session.patientId ?? findText(records, ['patientId', 'patient_id', 'PatientID']),
      practiceId: session.practiceId ?? findText(records, ['practiceId', 'practice_id', 'PracticeID']),
      providerId: session.providerId ?? findText(records, ['providerId', 'provider_id', 'default_provider_id']),
      locationId: session.locationId ?? findText(records, ['locationId', 'location_id']), chartId: session.chartId ?? findText(records, ['chartId', 'chart_id']),
      loginLogId: session.loginLogId ?? findText(records, ['loginLogId', 'login_log_id', 'logInId']),
      userName: session.userName ?? findText(records, ['userName', 'user_name', 'full_name', 'name']),
      email: session.email ?? findText(records, ['email', 'email_address', 'patient_email', 'user_email']),
      patients: options.length ? options : session.patients,
    };
  }

  changePassword(currentPassword: string, newPassword: string): Observable<unknown> {
    const session = this.sessions.get();
    if (!session?.userId) throw new Error('Your session has expired. Please sign in again.');
    return this.api.post('/phr/changePassword', {
      IsFirstChangePassword: false,
      NewPassword: encodePasswordForApi(newPassword),
      OldPassword: encodePasswordForApi(currentPassword),
      UserId: session.userId,
    });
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

function collectRecords(value: unknown, maxDepth = 4): Record<string, unknown>[] {
  const records: Record<string, unknown>[] = [];
  const queue: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  while (queue.length && records.length < 100) {
    const item = queue.shift();
    if (!item || item.depth > maxDepth) continue;
    if (Array.isArray(item.value)) {
      item.value.slice(0, 50).forEach((nested) => queue.push({ value: nested, depth: item.depth + 1 }));
      continue;
    }
    if (!isRecord(item.value)) continue;
    records.push(item.value);
    Object.values(item.value).forEach((nested) => {
      if (isRecord(nested) || Array.isArray(nested)) queue.push({ value: nested, depth: item.depth + 1 });
    });
  }
  return records;
}

function findText(records: Record<string, unknown>[], keys: string[]): string | undefined {
  const canonical = (value: string) => value.replace(/[^a-z0-9]/gi, '').toLowerCase();
  for (const key of keys) {
    const wanted = canonical(key);
    for (const record of records) {
      const value = Object.entries(record).find(([candidate]) => canonical(candidate) === wanted)?.[1];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    }
  }
  return undefined;
}

function extractPatientOptions(records: Record<string, unknown>[]): PatientOption[] {
  const seen = new Set<string>();
  const options: PatientOption[] = [];
  for (const record of records) {
    const patientId = findText([record], ['patientId', 'patient_id', 'PatientID']);
    if (!patientId || seen.has(patientId)) continue;
    seen.add(patientId);
    const first = findText([record], ['patient_first_name', 'first_name', 'firstName']);
    const last = findText([record], ['patient_last_name', 'last_name', 'lastName']);
    const name = findText([record], ['patient_name', 'patientName', 'full_name', 'name']) ?? ([first, last].filter(Boolean).join(' ') || 'Patient');
    options.push({
      patientId, name, initials: name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'PT',
      practiceId: findText([record], ['practiceId', 'practice_id', 'PracticeID']),
      providerId: findText([record], ['providerId', 'provider_id', 'default_provider_id']),
      locationId: findText([record], ['locationId', 'location_id']), chartId: findText([record], ['chartId', 'chart_id']),
      mrn: findText([record], ['mrn', 'medical_record_number', 'account_no']), dob: findText([record], ['dob', 'date_of_birth']),
      relationship: findText([record], ['relationship', 'relation', 'relationship_name']),
    });
  }
  return options;
}
