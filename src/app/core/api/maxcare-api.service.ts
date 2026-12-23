import { inject, Injectable } from '@angular/core';
import { ApiClientService } from './api-client.service';
import { createAppointmentsPaginationRequest, createParamRequest } from './request-builders';

@Injectable({ providedIn: 'root' })
export class MaxCareApiService {
  private readonly api = inject(ApiClientService);

  patientInfo(patientId: string) { return this.api.get('/phr/getPatientInfo', { patient_id: patientId }); }
  patientVitals(patientId: string) { return this.api.get(`/general/getPatientVitalsPHR/${encodeURIComponent(patientId)}`); }
  assessmentSummary(patientId: string) { return this.api.get('/patient-summary/getassessmentsummary', { patient_id: patientId }); }
  medicationSummary(patientId: string) { return this.api.get('/patient-summary/getmedicationsummary', { patient_id: patientId }); }
  allergySummary(patientId: string) { return this.api.get('/patient-summary/getallergiesummary', { patient_id: patientId }); }
  immunizationSummary(patientId: string) { return this.api.get('/patient-summary/getimmunizationsummary', { patient_id: patientId }); }
  insurance(patientId: string) { return this.api.get(`/patient/getPatientInsuranceView/${encodeURIComponent(patientId)}`); }
  practiceInfo(practiceId: string) { return this.api.get('/general/getPracticeInfo', { practice_id: practiceId }); }
  documentPaths() { return this.api.get('/docs/getDocumentPaths'); }
  patientImage(link: string) { return this.api.postBlob('/docs/download', { link, document_category: 'PatientImages' }); }
  logoutAudit(userId: string, loginLogId: string) { return this.api.post('/phr/updatePHRLogout', createParamRequest({ user_id: userId, login_log_id: loginLogId }, 'logout', 'logout')); }
  vitalGraph(patientId: string) { return this.api.get('/patient-summary/getvitalgraph', { patient_id: patientId }); }
  bloodPressureGraph(patientId: string) { return this.api.get('/patient-summary/getvitalgraphBP', { patient_id: patientId }); }
  appointmentDates(patientId: string) { return this.api.get(`/encounter/getAppointmentDates/${encodeURIComponent(patientId)}`); }
  appointments(patientId: string, pageIndex = 1, pageSize = 20) { return this.api.post('/reports/getAppointmentsPagination/', createAppointmentsPaginationRequest(patientId, pageIndex, pageSize)); }
  saveAppointment(body: unknown) { return this.api.post('/scheduler/saveappointment', body); }
  encounters(patientId: string, practiceId?: string) { return this.api.post('/general/getPHREncounterSummary', {
    ...createParamRequest({ patient_id: patientId, practice_id: practiceId ?? '' }, 'summary', 'search'),
  }); }
  labSummary(patientId: string) { return this.api.post(`/phr/getPatientPHRLabOrderSummary/${encodeURIComponent(patientId)}`); }
  labResults(orderId: string) { return this.api.post(`/phr/getSelectedPHRLabOrderResult/${encodeURIComponent(orderId)}`); }
  labAttachments(orderId: string) { return this.api.post(`/phr/getLabAttachments/${encodeURIComponent(orderId)}`); }
  labHeader(orderId: string) { return this.api.get(`/phr/getLabResultRptHeader/${encodeURIComponent(orderId)}`); }
  labTests(orderId: string) { return this.api.get(`/phr/getLabRptOrderTest/${encodeURIComponent(orderId)}`); }
  labDirectors(orderId: string) { return this.api.get(`/phr/getLabRptOrderDir/${encodeURIComponent(orderId)}`); }
  labSourceVolume(orderId: string) { return this.api.get(`/phr/getLabRptOrderSourceVolume/${encodeURIComponent(orderId)}`); }
  messages(patientId: string, messageType = 'Inbox') { return this.api.get('/phr/getMessagesList', { patient_id: patientId, message_type: messageType }); }
  saveMessage(body: unknown) {
    const form = new FormData();
    form.append('data', JSON.stringify(body));
    form.append('attachments', 'null');
    return this.api.postForm('/phr/savePatientMessage', form);
  }
  messageDetail(patientId: string, messageId: string) { return this.api.post(`/phr/getPatientMessageDetail/${encodeURIComponent(patientId)}/${encodeURIComponent(messageId)}`); }
  messageAttachments(patientId: string, messageId: string) { return this.api.get(`/phr/getPatientMsgAttachments/${encodeURIComponent(patientId)}/${encodeURIComponent(messageId)}`); }
  chartSummary(patientId: string) { return this.api.get(`/encounter/getChartSummary/${encodeURIComponent(patientId)}`); }
  chartHpi(chartId: string) { return this.api.get('/encounter/getChartReasonForVisit_HPI', { chart_id: chartId, content_type: 'html' }); }
  chartVitals(chartId: string) { return this.api.get(`/encounter/getChartVital/${encodeURIComponent(chartId)}`); }
  chartBloodPressure(chartId: string) { return this.api.get(`/encounter/getChartBloodPressure/${encodeURIComponent(chartId)}`); }
  chartProblems(chartId: string, patientId: string) { return this.api.post('/encounter/getChartProblem', createParamRequest({ chart_id: chartId, patient_id: patientId }, 'problem', 'search')); }
  chartProcedures(chartId: string) { return this.api.get(`/encounter/getChartProcedures/${encodeURIComponent(chartId)}`); }
  chartAssessments(chartId: string) { return this.api.get(`/encounter/getChartAssessmentView/${encodeURIComponent(chartId)}`); }
  chartFollowup(chartId: string) { return this.api.get(`/encounter/getPatientFollowup/${encodeURIComponent(chartId)}`); }
  chartCarePlan(chartId: string) { return this.api.get('/encounter/getChartCarePlan', { chart_id: chartId, content_type: 'html' }); }
  authorizedApps(patientId: string) { return this.api.get('/smartFhir/GetPatientAuthorizedClientsUserDetail', { patient_id: patientId }); }
  activityLog(patientId: string) { return this.api.post('/phr/getPHRActivityLog', this.searchBody(patientId)); }
  loginLog(patientId: string) { return this.api.post('/phr/getPHRLoginLog', this.searchBody(patientId)); }
  locationProviders(practiceId: string) { return this.api.get(`/scheduler/getlocationproviders/${encodeURIComponent(practiceId)}`); }
  providers(practiceId: string) { return this.api.get('/lookup/getProviderList', { practice_id: practiceId }); }
  locations(practiceId: string) { return this.api.get('/lookup/getlocationList', { practice_id: practiceId }); }

  private searchBody(patientId: string) {
    return createParamRequest({ patient_id: patientId }, 'search', 'search');
  }
}
