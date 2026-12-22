export type ApiRecord = Record<string, unknown>;

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  userId: string;
  patientId?: string;
  practiceId?: string;
}

export interface ApiFailure {
  status: number;
  code: 'unauthorized' | 'timeout' | 'offline' | 'server' | 'invalid-response' | 'unknown';
  message: string;
}

export interface SectionResult<T> {
  data: T | null;
  error: ApiFailure | null;
}

export interface DashboardPayload {
  patient: SectionResult<unknown>;
  vitals: SectionResult<unknown>;
  vitalGraph: SectionResult<unknown>;
  appointments: SectionResult<unknown>;
}
