import { Injectable } from '@angular/core';
import { AuthSession } from '../api/api.types';

const SESSION_KEY = 'maxcare.phr.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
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
  }

  clear(): void {
    sessionStorage.removeItem(SESSION_KEY);
  }
}
