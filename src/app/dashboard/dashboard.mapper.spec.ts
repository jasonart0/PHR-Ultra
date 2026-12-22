import { describe, expect, it } from 'vitest';
import { DashboardPayload } from '../core/api/api.types';
import { mapDashboard } from './dashboard.mapper';

const ok = (data: unknown) => ({ data, error: null });
const failed = { data: null, error: { status: 503, code: 'server' as const, message: 'Unavailable' } };

describe('dashboard mapping', () => {
  it('maps authenticated API data without changing the view structure', () => {
    const payload: DashboardPayload = {
      patient: ok({ data: { FirstName: 'Ayesha', LastName: 'Khan', Gender: 'Female', Age: 42, BloodType: 'O+' } }),
      vitals: ok({ Table: [{ VitalName: 'Weight', Value: 68, Unit: 'kg' }] }),
      vitalGraph: ok({ Table: [
        { VitalName: 'SpO2', Value: 97 },
        { VitalName: 'SpO2', Value: 99 },
        { VitalName: 'Heart Rate', Value: 72 },
        { VitalName: 'Heart Rate', Value: 78 },
      ] }),
      appointments: ok({ Table: [{ ProviderName: 'Dr Ahmed', AppointmentDate: '2026-12-24', Specialty: 'Cardiology', Status: 'Booked' }] }),
    };

    const view = mapDashboard(payload);
    expect(view.patientName).toBe('Ayesha Khan');
    expect(view.weight).toBe('68 kg');
    expect(view.oxygenAverage).toBe('98 %');
    expect(view.heartRatePath).not.toBe('');
    expect(view.appointments[0]).toMatchObject({ doctor: 'Dr Ahmed', type: 'heart' });
  });

  it('preserves safe empty states when independent sections fail', () => {
    const payload: DashboardPayload = {
      patient: ok({ PatientName: 'Verified Patient' }),
      vitals: failed,
      vitalGraph: failed,
      appointments: failed,
    };

    const view = mapDashboard(payload);
    expect(view.patientName).toBe('Verified Patient');
    expect(view.weight).toBe('—');
    expect(view.glucosePath).toBe('');
    expect(view.appointments).toEqual([]);
  });
});
