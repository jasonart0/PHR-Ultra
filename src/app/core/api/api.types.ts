export type ApiRecord = Record<string, unknown>;

export interface PatientOption {
  patientId: string; practiceId?: string; providerId?: string; locationId?: string; chartId?: string;
  name: string; initials: string; mrn?: string; dob?: string; relationship?: string;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  userId: string;
  patientId?: string;
  practiceId?: string;
  providerId?: string;
  locationId?: string;
  chartId?: string;
  logInId?: string;
  loginLogId?: string;
  userName?: string;
  email?: string;
  expiresAt?: string;
  patients?: PatientOption[];
}

export interface ApiFailure {
  status: number;
  code: 'unauthorized' | 'timeout' | 'offline' | 'server' | 'invalid-response' | 'rate-limited' | 'unknown';
  message: string;
  retryAfterSeconds?: number;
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
