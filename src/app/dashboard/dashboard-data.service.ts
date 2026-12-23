import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { ApiFailure, DashboardPayload, SectionResult } from '../core/api/api.types';
import { MaxCareApiService } from '../core/api/maxcare-api.service';

@Injectable({ providedIn: 'root' })
export class DashboardDataService {
  private readonly api = inject(MaxCareApiService);

  load(patientId: string, practiceId?: string): Observable<DashboardPayload> {
    return forkJoin({
      patient: this.section(this.api.patientInfo(patientId)),
      vitals: this.section(this.api.patientVitals(patientId)),
      vitalGraph: this.section(this.api.vitalGraph(patientId)),
      appointments: this.section(this.api.appointmentDates(patientId)),
      allergies: this.section(this.api.allergySummary(patientId)),
      problems: this.section(this.api.assessmentSummary(patientId)),
      medications: this.section(this.api.medicationSummary(patientId)),
      insurance: this.section(this.api.insurance(patientId)),
      practice: practiceId ? this.section(this.api.practiceInfo(practiceId)) : of({ data: null, error: null }),
      documents: this.section(this.api.documentPaths()),
    });
  }

  private section<T>(request: Observable<T>): Observable<SectionResult<T>> {
    return request.pipe(
      map((data) => ({ data, error: null })),
      catchError((error: ApiFailure) => of({ data: null, error })),
    );
  }
}
