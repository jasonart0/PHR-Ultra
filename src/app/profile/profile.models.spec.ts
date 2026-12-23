import { describe, expect, it } from 'vitest';
import { normalizeInsurance, normalizePatientProfile } from './profile.models';

describe('profile normalizers', () => {
  it('normalizes nested patient contact data without undefined output', () => {
    const profile = normalizePatientProfile({ data: { Table: [{ patient_id: 7, first_name: 'Amina', last_name: 'Shah', mobile: '555-0100' }] } }, 'fallback@example.com');
    expect(profile).toMatchObject({ id: '7', name: 'Amina Shah', cellPhone: '555-0100', email: 'fallback@example.com' });
  });
  it('deduplicates insurance policies', () => {
    const policies = normalizeInsurance({ Table: [{ insurance_type: 'Primary', payer_name: 'Care', member_id: 'M1' }, { insurance_type: 'Primary', payer_name: 'Care', member_id: 'M1' }] });
    expect(policies).toHaveLength(1);
  });
});
