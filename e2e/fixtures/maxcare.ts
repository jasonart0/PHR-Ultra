import { expect, Page, Request } from '@playwright/test';

export const fictionalSession = {
  accessToken: 'fictional-access-token', tokenType: 'Bearer', userId: '9001', patientId: '101',
  practiceId: '201', providerId: '301', locationId: '401', chartId: '501', loginLogId: '601',
  userName: 'Avery Example', email: 'avery@example.test', expiresAt: '2099-01-01T00:00:00Z',
  patients: [
    { patientId: '101', name: 'Avery Example', initials: 'AE', practiceId: '201', providerId: '301', locationId: '401', chartId: '501' },
    { patientId: '102', name: 'Jordan Example', initials: 'JE', practiceId: '202', providerId: '302', locationId: '402', chartId: '502' },
  ],
};

export async function seedSession(page: Page) {
  await page.addInitScript((session) => sessionStorage.setItem('maxcare.phr.session', JSON.stringify(session)), fictionalSession);
}

export async function mockAuth(page: Page) {
  await page.route('https://apiauth.maximus.care/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders() });
    if (new URL(request.url()).pathname !== '/api/phr/login') return route.abort('blockedbyclient');
    await route.fulfill({ status: 200, headers: corsHeaders(), json: fictionalSession });
  });
}

export async function mockEhr(page: Page, observed: Request[] = []) {
  await page.route('https://ehr.maximus.care/maximuscare-ehr/**', async (route) => {
    const request = route.request();
    observed.push(request);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders() });
    const url = new URL(request.url());
    const path = url.pathname.replace('/maximuscare-ehr', '');
    const patientId = url.searchParams.get('patient_id') || '101';
    const patient = patientId === '102'
      ? { patient_id: '102', first_name: 'Jordan', last_name: 'Example', patient_email: 'jordan@example.test', gender: 'Female', age: 37, blood_type: 'O+' }
      : { patient_id: '101', first_name: 'Avery', last_name: 'Example', patient_email: 'avery@example.test', gender: 'Nonbinary', age: 42, blood_type: 'A+' };
    let body: unknown;
    if (/\/phr\/getPHRLogedInUserDetail\//.test(path)) body = fictionalSession.patients.map((entry) => ({ ...entry, email: fictionalSession.email, login_log_id: '601' }));
    else if (path === '/phr/getPatientInfo') body = { Table: [patient] };
    else if (/\/general\/getPatientVitalsPHR\//.test(path)) body = { Table: [{ name: 'Weight', value: patientId === '102' ? '135' : '172', unit: 'lb' }, { name: 'Height', value: '68', unit: 'in' }] };
    else if (path === '/patient-summary/getvitalgraph' || path === '/patient-summary/getvitalgraphBP') body = { Table: [{ name: 'Heart Rate', value: 72 }, { name: 'Oxygen', value: 98 }] };
    else if (/\/encounter\/getAppointmentDates\//.test(path)) body = { Table: [{ appointment_id: 701, AppointmentDate: '2027-03-14', ProviderName: 'Dr. Casey Fiction', Specialty: 'Cardiology', Status: 'Booked' }] };
    else if (path === '/patient-summary/getallergiesummary') body = { Table: [{ allergy: 'Fictional pollen' }] };
    else if (path === '/patient-summary/getassessmentsummary') body = { Table: [{ problem: 'Routine follow-up' }] };
    else if (path === '/patient-summary/getmedicationsummary') body = { Table: [{ medication: 'Example medication' }] };
    else if (/\/patient\/getPatientInsuranceView\//.test(path)) body = { Table: [{ insurance_id: 801, insurance_type: 'Primary', insurance_name: 'Example Health Plan', policy_number: 'TEST-100', active: true }] };
    else if (path === '/general/getPracticeInfo') body = { Table: [{ practice_name: 'Example Family Practice' }] };
    else if (path === '/docs/getDocumentPaths') body = { Table: [] };
    else if (path === '/reports/getAppointmentsPagination/') body = { Table: [{ appointment_id: 701, appointment_date: '2027-03-14', provider_name: 'Dr. Casey Fiction', status: 'Booked' }] };
    else if (path === '/lookup/getProviderList') body = { Table: [{ provider_id: 301, provider_name: 'Dr. Casey Fiction' }] };
    else if (path === '/lookup/getlocationList') body = { Table: [{ location_id: 401, location_name: 'Example Clinic' }] };
    else if (path === '/phr/getMessagesList') body = url.searchParams.get('message_type') === 'Sent'
      ? { Table: [{ message_id: 902, message_subject: 'Sent follow-up', sender: 'Avery Example', message_date: '2027-01-02' }] }
      : { Table: [{ message_id: 901, message_subject: 'Care team update', sender: 'Dr. Casey Fiction', message_date: '2027-01-01', is_read: false }] };
    else if (/\/phr\/getPatientMessageDetail\//.test(path)) body = { Table: [{ message_id: 901, message_subject: 'Care team update', message_body_text: 'This is fictional test data.' }] };
    else if (/\/phr\/getPatientMsgAttachments\//.test(path)) body = { Table: [] };
    else if (path === '/phr/savePatientMessage') body = { status: 'success' };
    else if (path === '/scheduler/saveappointment') body = { status: 'success' };
    else if (path === '/phr/updatePHRLogout') body = { status: 'success' };
    else if (path === '/general/getPHREncounterSummary' || /\/encounter\/getChartSummary\//.test(path)) body = { Table: [{ chart_id: 501, visit_date: '2026-12-01', provider_name: 'Dr. Casey Fiction' }] };
    else if (/\/phr\/getPatientPHRLabOrderSummary\//.test(path)) body = { Table: [{ lab_order_id: 1001, test_name: 'Example panel', order_date: '2026-12-02', has_result: true }] };
    else if (path === '/encounter/getChartReasonForVisit_HPI') body = { Table: [{ reason: '<img src=x onerror="window.__fictionalXss=1">Routine follow-up' }] };
    else if (/\/encounter\/getChartVital\//.test(path)) body = { Table: [{ pulse: 72 }] };
    else if (/\/encounter\/getChartBloodPressure\//.test(path)) body = { Table: [{ systolic: 120, diastolic: 80 }] };
    else if (path === '/encounter/getChartProblem') body = { Table: [{ problem: 'Example condition' }] };
    else if (/\/encounter\/getChartProcedures\//.test(path)) body = { Table: [{ procedure: 'Example procedure' }] };
    else if (/\/encounter\/getChartAssessmentView\//.test(path)) body = { Table: [{ assessment: 'Stable' }] };
    else if (/\/encounter\/getPatientFollowup\//.test(path)) body = { Table: [{ follow_up: 'Return as needed' }] };
    else if (path === '/encounter/getChartCarePlan') body = { Table: [{ plan: 'Continue fictional plan' }] };
    else if (/\/phr\/getSelectedPHRLabOrderResult\//.test(path)) body = { Table: [{ test_name: 'Example analyte', result: 'Normal' }] };
    else if (/\/phr\/getLabAttachments\//.test(path)) body = { Table: [{ attachment_id: 1101, file_name: 'fictional-result.pdf' }] };
    else if (/\/phr\/getLabResultRptHeader\//.test(path)) body = { Table: [{ laboratory: 'Example Laboratory' }] };
    else if (/\/phr\/getLabRptOrderTest\//.test(path)) body = { Table: [{ test: 'Example panel' }] };
    else if (/\/phr\/getLabRptOrderDir\//.test(path)) body = { Table: [{ director: 'Dr. Fiction' }] };
    else if (/\/phr\/getLabRptOrderSourceVolume\//.test(path)) body = { Table: [{ source: 'Blood', volume: '5 mL' }] };
    else if (path === '/smartFhir/GetPatientAuthorizedClientsUserDetail') body = { Table: [{ client_id: 'example-app', client_name: 'Example Wellness App' }] };
    else if (path === '/phr/getPHRActivityLog' || path === '/phr/getPHRLoginLog') body = { Table: [{ log_id: 1, activity: 'Signed in', activity_date: '2026-12-20' }] };
    else return route.abort('blockedbyclient');
    await route.fulfill({ status: 200, headers: corsHeaders(), json: body });
  });
}

export function expectAuthenticatedRequest(request: Request) {
  if (request.method() === 'OPTIONS') return;
  expect(request.headers()['authorization']).toBe(`Bearer ${fictionalSession.accessToken}`);
}

function corsHeaders() {
  return {
    'access-control-allow-origin': process.env['PLAYWRIGHT_BASE_URL'] || 'http://127.0.0.1:4300',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type, accept',
  };
}
