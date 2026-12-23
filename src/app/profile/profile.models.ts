import { normalizeApiRows } from '../core/api/api-normalizer';

export interface PatientProfile {
  id: string; name: string; initials: string; mrn: string; dob: string; age: string; gender: string;
  primaryPhone: string; homePhone: string; cellPhone: string; workPhone: string; email: string; address: string; imagePath?: string;
}
export interface InsurancePolicy { id: string; type: string; carrier: string; memberId: string; status: string; }

const canonical = (value: string) => value.replace(/[^a-z0-9]/gi, '').toLowerCase();

function records(value: unknown, depth = 5): Record<string, unknown>[] {
  const result: Record<string, unknown>[] = [];
  const queue: Array<[unknown, number]> = [[value, 0]];
  while (queue.length) {
    const [current, level] = queue.shift()!;
    if (level > depth) continue;
    if (Array.isArray(current)) { current.forEach((entry) => queue.push([entry, level + 1])); continue; }
    if (!current || typeof current !== 'object') continue;
    const record = current as Record<string, unknown>;
    result.push(record);
    Object.values(record).forEach((entry) => { if (entry && typeof entry === 'object') queue.push([entry, level + 1]); });
  }
  return result;
}

function value(rows: Record<string, unknown>[], aliases: string[]): string {
  const wanted = aliases.map(canonical);
  for (const row of rows) for (const [key, raw] of Object.entries(row)) {
    if (!wanted.includes(canonical(key))) continue;
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
    if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  }
  return '';
}

export function normalizePatientProfile(response: unknown, fallbackEmail = ''): PatientProfile | null {
  const rows = records(response);
  if (!rows.length) return null;
  const first = value(rows, ['firstName', 'first_name', 'patient_first_name']);
  const last = value(rows, ['lastName', 'last_name', 'patient_last_name']);
  const name = value(rows, ['name', 'patientName', 'patient_name', 'full_name']) || `${first} ${last}`.trim();
  const id = value(rows, ['id', 'patientId', 'patient_id']);
  if (!id && !name) return null;
  const dob = value(rows, ['dob', 'dateOfBirth', 'date_of_birth', 'birth_date']);
  const reportedAge = value(rows, ['age', 'patient_age']);
  const calculatedAge = dob ? calculateAge(dob) : '';
  return {
    id, name: name || 'Patient', initials: initials(name || 'Patient'),
    mrn: value(rows, ['mrn', 'medical_record_number', 'account_no']), dob, age: calculatedAge || reportedAge,
    gender: value(rows, ['gender', 'sex', 'gender_name', 'patient_gender']),
    primaryPhone: value(rows, ['primary_phone', 'primaryPhone', 'primary_contact_no']),
    homePhone: value(rows, ['home_phone', 'homePhone', 'patient_home_phone']),
    cellPhone: value(rows, ['cell_phone', 'cellPhone', 'mobile', 'mobile_number', 'patient_mobile_phone']),
    workPhone: value(rows, ['work_phone', 'workPhone', 'patient_work_phone']),
    email: value(rows, ['email', 'email_address', 'patient_email', 'primary_email', 'user_email']) || fallbackEmail,
    address: value(rows, ['address', 'full_address', 'address_line_1', 'patient_address']),
    imagePath: value(rows, ['patient_image', 'patientImage', 'patient_image_path', 'patientImagePath', 'patient_image_name', 'patientImageName', 'patient_photo', 'profile_image', 'photo', 'picture', 'image']) || undefined,
  };
}

export function normalizeInsurance(response: unknown): InsurancePolicy[] {
  const seen = new Set<string>();
  return normalizeApiRows(response).map((row, index) => {
    const rows = [row];
    const rawType = value(rows, ['type', 'insurance_type', 'priority']) || 'Primary';
    return {
      id: value(rows, ['id', 'insurance_id']) || `insurance-${index}`,
      type: /secondary/i.test(rawType) ? 'Secondary' : 'Primary',
      carrier: value(rows, ['carrier', 'payer_name', 'insurance_name']),
      memberId: value(rows, ['memberId', 'member_id', 'policy_number']),
      status: value(rows, ['status', 'insurance_status']) || 'Active',
    };
  }).filter((policy) => {
    const key = [policy.type, policy.carrier, policy.memberId].join('|').toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function initials(name: string) { return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'PT'; }
function calculateAge(dob: string): string {
  const date = new Date(dob);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  if (today.getMonth() < date.getMonth() || (today.getMonth() === date.getMonth() && today.getDate() < date.getDate())) age--;
  return age >= 0 ? String(age) : '';
}
