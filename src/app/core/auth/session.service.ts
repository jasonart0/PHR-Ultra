import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthSession } from '../api/api.types';

const SESSION_KEY = 'maxcare.phr.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly sessionChanges = new Subject<AuthSession | null>();
  readonly changes$ = this.sessionChanges.asObservable();
  get(): AuthSession | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (!parsed.accessToken || !parsed.tokenType || !parsed.userId) return null;
      return parsed as AuthSession;
    } catch {
      return null;
    }
  }

  set(session: AuthSession): void {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    this.sessionChanges.next(session);
  }

  clear(): void {
    sessionStorage.removeItem(SESSION_KEY);
    this.sessionChanges.next(null);
  }
}
