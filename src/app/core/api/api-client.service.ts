import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, Observable, throwError, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SessionService } from '../auth/session.service';
import { ApiFailure } from './api.types';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  get<T>(path: string, query?: Record<string, string>): Observable<T> {
    return this.request<T>('GET', environment.ehrApiUrl, path, undefined, query);
  }

  post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.request<T>('POST', environment.ehrApiUrl, path, body);
  }

  postForm<T>(path: string, body: FormData): Observable<T> {
    return this.request<T>('POST', environment.ehrApiUrl, path, body);
  }

  authPost<T>(path: string, body: unknown): Observable<T> {
    return this.request<T>('POST', environment.authApiUrl, path, body, undefined, false);
  }

  postBlob(path: string, body: unknown): Observable<Blob> {
    const session = this.session.get();
    let headers = new HttpHeaders({ Accept: 'application/octet-stream, application/json' });
    if (session) headers = headers.set('Authorization', `${session.tokenType} ${session.accessToken}`);
    return this.http.post(joinUrl(environment.ehrApiUrl, path), body, { headers, responseType: 'blob' }).pipe(
      timeout(environment.requestTimeoutMs),
      catchError((error: unknown) => throwError(() => this.toFailure(error))),
    );
  }

  private request<T>(method: 'GET' | 'POST', baseUrl: string, path: string, body?: unknown, query?: Record<string, string>, authenticated = true): Observable<T> {
    const session = this.session.get();
    let headers = new HttpHeaders({ Accept: 'application/json' });
    if (authenticated && session) headers = headers.set('Authorization', `${session.tokenType} ${session.accessToken}`);

    return this.http.request<T>(method, joinUrl(baseUrl, path), {
      body,
      headers,
      params: query,
    }).pipe(
      timeout(environment.requestTimeoutMs),
      catchError((error: unknown) => throwError(() => this.toFailure(error))),
    );
  }

  private toFailure(error: unknown): ApiFailure {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return { status: 0, code: 'offline', message: 'The service is unreachable.' };
      const backendMessage = this.readErrorMessage(error.error);
      if (error.status === 401 || error.status === 403) {
        this.session.clear();
        return { status: error.status, code: 'unauthorized', message: backendMessage ?? 'Your session is no longer valid.' };
      }
      if (error.status === 429) {
        const retryAfter = Number(error.headers.get('Retry-After'));
        return {
          status: error.status,
          code: 'rate-limited',
          message: backendMessage ?? 'Too many requests. Please wait before trying again.',
          ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: Math.ceil(retryAfter) } : {}),
        };
      }
      if (error.status >= 500) return { status: error.status, code: 'server', message: backendMessage ?? 'The service could not complete the request.' };
      return { status: error.status, code: 'unknown', message: backendMessage ?? 'The request could not be completed.' };
    }
    if (error instanceof Error && error.name === 'TimeoutError') return { status: 0, code: 'timeout', message: 'The request timed out.' };
    return { status: 0, code: 'unknown', message: 'An unexpected request error occurred.' };
  }

  private readErrorMessage(body: unknown): string | undefined {
    if (typeof body === 'string' && body.trim()) return body.trim();
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined;
    const value = (body as Record<string, unknown>)['message'] ?? (body as Record<string, unknown>)['Message'];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
