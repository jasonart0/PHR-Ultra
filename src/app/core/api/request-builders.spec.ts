import { describe, expect, it } from 'vitest';
import { createAppointmentSaveRequest, createAppointmentsPaginationRequest, createMessageData, createParamRequest } from './request-builders';

describe('verified API request builders', () => {
  it('creates the EHR param_list envelope', () => {
    expect(createParamRequest({ patient_id: 7, practice_id: 3 }, 'summary', 'search')).toEqual({
      param_list: [{ name: 'patient_id', value: '7', option: '' }, { name: 'practice_id', value: '3', option: '' }],
      criteria: 'summary', option: 'search',
    });
  });

  it('creates the verified appointment pagination body', () => {
    expect(createAppointmentsPaginationRequest('12', 2, 25)).toEqual({
      pageIndex: 2,
      pageSize: 25,
      param_list: [
        { name: 'patient_id', value: 12, option: '' },
        { name: 'pageIndex', value: 2, option: '' },
        { name: 'pageSize', value: 25, option: '' },
      ],
    });
  });

  it('escapes message HTML while preserving the plain-text body', () => {
    const result = createMessageData(1, 2, 3, 4, 'Hello', '<script>x</script>', 'patient', new Date(2026, 0, 2, 3, 4, 5));
    expect(result.patient_message.message_body_text).toBe('<script>x</script>');
    expect(result.patient_message.message_body_html).toBe('<p>&lt;script&gt;x&lt;/script&gt;</p>');
  });

  it('uses verified IDs in an appointment save request', () => {
    const result = createAppointmentSaveRequest(
      { patientId: '7', practiceId: '8', userName: 'Patient' }, undefined,
      { providerId: '9', locationId: '10', preferredDate: '2027-01-02', preferredTime: '10:30', visitType: 'Televisit', reason: 'Follow up' },
      new Date(2027, 0, 1, 9, 0, 0),
    );
    expect(result.ormSave).toMatchObject({ patient_id: 7, practice_id: 8, provider_id: 9, location_id: 10, is_televisit: true });
  });
});
