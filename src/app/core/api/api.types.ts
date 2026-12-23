export type ApiRecord = Record<string, unknown>;

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  userId: string;
  patientId?: string;
  practiceId?: string;
  providerId?: string;
  locationId?: string;
  logInId?: string;
  userName?: string;
  email?: string;
  expiresAt?: string;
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
  allergies?: SectionResult<unknown>;
  problems?: SectionResult<unknown>;
  medications?: SectionResult<unknown>;
  insurance?: SectionResult<unknown>;
  practice?: SectionResult<unknown>;
  documents?: SectionResult<unknown>;
}
