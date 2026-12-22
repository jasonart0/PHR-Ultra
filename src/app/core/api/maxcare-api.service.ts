import { inject, Injectable } from '@angular/core';
import { ApiClientService } from './api-client.service';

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
  vitalGraph(patientId: string) { return this.api.get('/patient-summary/getvitalgraph', { patient_id: patientId }); }
  bloodPressureGraph(patientId: string) { return this.api.get('/patient-summary/getvitalgraphBP', { patient_id: patientId }); }
  appointmentDates(patientId: string) { return this.api.get(`/encounter/getAppointmentDates/${encodeURIComponent(patientId)}`); }
  locationProviders(practiceId: string) { return this.api.get(`/scheduler/getlocationproviders/${encodeURIComponent(practiceId)}`); }
  locations(practiceId: string) { return this.api.get('/lookup/getlocationList', { practice_id: practiceId }); }
}
