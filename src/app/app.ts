import { ChangeDetectorRef, Component, DestroyRef, HostListener, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, Observable, of, timeout } from 'rxjs';
import { SessionService } from './core/auth/session.service';
import { DashboardDataService } from './dashboard/dashboard-data.service';
import { DashboardViewModel, emptyDashboardView, mapDashboard } from './dashboard/dashboard.mapper';
import { AuthPortal } from './auth-portal/auth-portal';
import { AuthService } from './core/auth/auth.service';
import { MaxCareApiService } from './core/api/maxcare-api.service';
import { normalizeApiRows } from './core/api/api-normalizer';
import { createAppointmentSaveRequest, createMessageData, ExistingAppointment } from './core/api/request-builders';
import { InsurancePolicy, normalizeInsurance, normalizePatientProfile, PatientProfile } from './profile/profile.models';

type MainTab = 'Home' | 'Appointments' | 'Visits' | 'Lab Summary' | 'Messages' | 'Notifications' | 'Profile' | 'Settings' | 'Connected Apps' | 'Log';
interface FeatureCard { title: string; id?: string; record?: Record<string, unknown>; fields: Array<{ label: string; value: string }>; }
interface SelectionOption { id: string; label: string; }

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AuthPortal, DatePipe, ReactiveFormsModule],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly dashboardData = inject(DashboardDataService);
  private readonly api = inject(MaxCareApiService);
  private readonly auth = inject(AuthService);
  private readonly forms = inject(FormBuilder);
  protected readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected readonly title = 'PHR Ultra';
  protected selectedBodyTab = 0;
  protected dashboard: DashboardViewModel = emptyDashboardView;
  protected dashboardLoading = false;
  protected dashboardHasError = false;
  protected appointmentSearch = '';
  protected lastUpdated: Date | null = null;
  protected showAuthPortal = this.session.get() === null;
  protected sessionInitializing = false;
  protected sessionRestoreError = '';
  protected authPortalMode: 'login' | 'change' = 'login';
  protected activeTab: MainTab = 'Home';
  protected featureCards: FeatureCard[] = [];
  protected featureLoading = false;
  protected featureError = '';
  protected featureDetailCards: FeatureCard[] = [];
  protected featureDetailTitle = '';
  protected featureNotice = '';
  protected profileMenuOpen = false;
  protected profile: PatientProfile | null = null;
  protected insurancePolicies: InsurancePolicy[] = [];
  protected profileError = '';
  protected insuranceError = '';
  protected profileImageUrl = '';
  protected logView: 'activity' | 'login' = 'activity';
  protected messageView: 'Inbox' | 'Sent' = 'Inbox';
  protected messageComposerOpen = false;
  protected messageSubmitting = false;
  private notificationReadIds = new Set<string>();
  protected appointmentRequestOpen = false;
  protected appointmentReview = false;
  protected appointmentSubmitting = false;
  protected appointmentOptionsLoading = false;
  protected appointmentProviders: SelectionOption[] = [];
  protected appointmentLocations: SelectionOption[] = [];
  protected reschedulingAppointment?: ExistingAppointment;
  protected readonly appointmentForm = this.forms.nonNullable.group({
    providerId: ['', Validators.required], locationId: ['', Validators.required], preferredDate: ['', Validators.required],
    preferredTime: ['', Validators.required], visitType: ['In-person' as 'In-person' | 'Televisit', Validators.required],
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });
  protected readonly messageForm = this.forms.nonNullable.group({
    subject: ['', [Validators.required, Validators.maxLength(200)]],
    body: ['', [Validators.required, Validators.maxLength(5000)]],
  });
  protected homeSummaries: Array<{ label: string; value: string }> = [];

  protected readonly navItems = [
    { label: 'Home' as MainTab, icon: 'grid' },
    { label: 'Appointments' as MainTab, icon: 'calendar' },
    { label: 'Visits' as MainTab, icon: 'calendar' },
    { label: 'Lab Summary' as MainTab, icon: 'chart' },
    { label: 'Messages' as MainTab, icon: 'chat' },
    { label: 'Profile' as MainTab, icon: 'plus' },
    { label: 'Connected Apps' as MainTab, icon: 'file' },
    { label: 'Log' as MainTab, icon: 'file' },
  ];

  protected readonly bodyTabs = [
    { name: 'Pulmonology', title: 'Oxygen level', change: 'No verified reading', label: 'SpO2', value: '—' },
    { name: 'Skeletal system', title: 'Bone health', change: 'No verified reading', label: 'Bone mass', value: '—' },
    { name: 'Muscle system', title: 'Muscle health', change: 'No verified reading', label: 'Muscle mass', value: '—' },
    { name: 'Nervous system', title: 'Resting pulse', change: 'No verified reading', label: 'Heart rate', value: '—' },
  ];

  constructor() {
    this.session.changes$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((session) => {
      if (session) return;
      this.featureCards = [];
      this.homeSummaries = [];
      this.dashboard = emptyDashboardView;
      this.activeTab = 'Home';
      this.showAuthPortal = true;
      this.sessionInitializing = false;
      this.sessionRestoreError = '';
    });
    if (this.session.get()) this.restoreSession();
  }

  protected restoreSession(): void {
    const restored = this.session.get();
    if (!restored) {
      this.sessionInitializing = false;
      this.showAuthPortal = true;
      return;
    }
    this.sessionInitializing = false;
    this.sessionRestoreError = '';
    this.showAuthPortal = false;
    this.refreshDashboard();
    this.auth.getLoggedInUser(restored.userId).pipe(
      timeout({ first: 10_000 }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        const latest = this.session.get();
        if (latest) this.session.set(this.auth.enrichSessionFromDetail(latest, response));
        this.changeDetector.markForCheck();
      },
      error: (failure: { code?: string }) => {
        if (failure?.code === 'unauthorized') return;
        this.dashboardHasError = true;
        this.changeDetector.markForCheck();
      },
    });
  }

  protected discardRestoredSession(): void {
    this.session.clear();
  }

  protected get appointments() {
    const query = this.appointmentSearch.trim().toLowerCase();
    if (!query) return this.dashboard.appointments;
    return this.dashboard.appointments.filter((appointment) =>
      [appointment.doctor, appointment.specialty, appointment.time].some((value) => value.toLowerCase().includes(query)),
    );
  }

  protected get visibleFeatureCards(): FeatureCard[] {
    if (this.activeTab !== 'Log') return this.featureDetailTitle ? this.featureDetailCards : this.featureCards;
    const wanted = this.logView === 'login' ? 'Login history' : 'Activity';
    return this.featureCards.filter((card) => card.fields.some((field) => field.label.toLowerCase() === 'source' && field.value === wanted));
  }

  protected get notificationUnreadCount(): number {
    return this.buildNotificationCards().filter((card) => card.id && !this.notificationReadIds.has(card.id)).length;
  }

  protected get greeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  }

  protected get todayLabel(): string {
    return new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  }

  protected get glucoseAreaPath(): string {
    return this.dashboard.glucosePath ? `${this.dashboard.glucosePath} L400 150 L0 150Z` : '';
  }

  protected refreshDashboard(): void {
    const currentSession = this.session.get();
    const patientId = currentSession?.patientId;
    if (!patientId || this.dashboardLoading) return;
    this.dashboardLoading = true;
    this.dashboardData.load(patientId, currentSession?.practiceId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => { this.dashboardLoading = false; this.changeDetector.markForCheck(); }),
    ).subscribe((payload) => {
      this.dashboard = mapDashboard(payload);
      this.dashboardHasError = Object.values(payload).some((section) => section.error !== null);
      this.lastUpdated = new Date();
      this.homeSummaries = [
        ['Allergies', payload.allergies], ['Problems', payload.problems], ['Medications', payload.medications],
        ['Insurance', payload.insurance], ['Practice', payload.practice], ['Documents', payload.documents],
      ].map(([label, section]) => {
        const result = section as { data: unknown; error: unknown } | undefined;
        const count = result?.data ? normalizeApiRows(result.data).length : 0;
        return { label: String(label), value: result?.error ? 'Unavailable' : count ? String(count) : 'None' };
      });
      if (this.dashboard.oxygenAverage !== '—') {
        this.bodyTabs[0].change = 'Latest verified average';
        this.bodyTabs[0].value = this.dashboard.oxygenAverage;
      }
      if (this.dashboard.heartRateAverage !== '—') {
        this.bodyTabs[3].change = 'Latest verified average';
        this.bodyTabs[3].value = this.dashboard.heartRateAverage;
      }
    });
  }

  protected updateAppointmentSearch(event: Event): void {
    this.appointmentSearch = (event.target as HTMLInputElement).value;
  }

  protected submitSearch(event: Event): void {
    event.preventDefault();
    this.selectMainTab('Appointments');
  }

  protected openProfile(): void { this.selectMainTab('Profile'); }
  protected openMessages(): void { this.selectMainTab('Messages'); }
  protected openNotifications(): void { this.selectMainTab('Notifications'); }

  protected toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.profileMenuOpen = !this.profileMenuOpen;
    if (this.profileMenuOpen) this.loadProfileSummary();
  }

  protected chooseProfileAction(action: 'profile' | 'security' | 'apps' | 'password' | 'activity' | 'login' | 'notifications' | 'logout'): void {
    this.profileMenuOpen = false;
    if (action === 'profile') this.selectMainTab('Profile');
    else if (action === 'security') this.selectMainTab('Settings');
    else if (action === 'apps') this.selectMainTab('Connected Apps');
    else if (action === 'password') this.openChangePassword();
    else if (action === 'activity' || action === 'login') { this.logView = action; this.selectMainTab('Log'); }
    else if (action === 'notifications') this.openNotifications();
    else this.logout();
  }

  protected handleProfileMenuKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.profileMenuOpen = false;
      (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.profile-menu')?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.profile-dropdown button:not(:disabled)')];
    const current = buttons.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? (current + 1) % buttons.length : (current - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  @HostListener('document:click', ['$event'])
  protected closeProfileMenuOutside(event: Event): void {
    if (!(event.target as HTMLElement).closest('.profile-menu-wrap')) this.profileMenuOpen = false;
  }

  protected useFallbackImage(event: Event): void {
    (event.target as HTMLImageElement).hidden = true;
    this.dashboard = { ...this.dashboard, patientImage: '' };
  }

  protected selectMainTab(tab: MainTab): void {
    this.activeTab = tab;
    if (tab === 'Home') {
      this.refreshDashboard();
      return;
    }
    this.loadFeatureTab(tab);
  }

  protected logout(): void {
    const current = this.session.get();
    const finish = () => {
      this.revokeProfileImage();
      this.session.clear();
      this.dashboard = emptyDashboardView;
      this.activeTab = 'Home';
      this.showAuthPortal = true;
      this.changeDetector.markForCheck();
    };
    if (!current?.userId || !current.loginLogId) { finish(); return; }
    this.api.logoutAudit(current.userId, current.loginLogId).pipe(timeout({ first: 3_000 }), catchError(() => of(null))).subscribe({ complete: finish });
  }

  private loadFeatureTab(tab: Exclude<MainTab, 'Home'>): void {
    const session = this.session.get();
    if (!session?.patientId) {
      this.featureCards = [];
      this.featureError = 'Patient information is not available for this session.';
      return;
    }
    let request: Observable<unknown>;
    switch (tab) {
      case 'Appointments': request = forkJoin({ detailed: this.api.appointments(session.patientId), dates: this.api.appointmentDates(session.patientId) }); break;
      case 'Visits': request = this.api.encounters(session.patientId, session.practiceId).pipe(catchError(() => this.api.chartSummary(session.patientId!))); break;
      case 'Lab Summary': request = this.api.labSummary(session.patientId); break;
      case 'Messages': request = this.api.messages(session.patientId, this.messageView); break;
      case 'Notifications':
        this.featureCards = this.buildNotificationCards();
        this.featureError = '';
        this.featureLoading = false;
        return;
      case 'Profile': request = forkJoin({
        patient: this.api.patientInfo(session.patientId),
        insurance: this.api.insurance(session.patientId).pipe(catchError((error) => { this.insuranceError = error?.message || 'Insurance information is unavailable.'; return of(null); })),
      }); break;
      case 'Settings': request = this.api.authorizedApps(session.patientId); break;
      case 'Connected Apps': request = this.api.authorizedApps(session.patientId); break;
      case 'Log': request = forkJoin({ activity: this.api.activityLog(session.patientId), login: this.api.loginLog(session.patientId) }); break;
    }
    this.featureLoading = true;
    this.featureError = '';
    this.featureNotice = '';
    this.featureCards = [];
    this.featureDetailCards = [];
    this.featureDetailTitle = '';
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((error: { message?: string }) => {
        this.featureError = error?.message || `Unable to load ${tab.toLowerCase()}.`;
        return of(null);
      }),
      finalize(() => { this.featureLoading = false; this.changeDetector.markForCheck(); }),
    ).subscribe((response) => {
      if (tab === 'Profile' && response && typeof response === 'object') {
        const data = response as { patient: unknown; insurance: unknown };
        this.profile = normalizePatientProfile(data.patient, session.email) ?? null;
        this.insurancePolicies = normalizeInsurance(data.insurance);
        this.profileError = this.profile ? '' : 'Patient profile information is unavailable.';
        this.loadPatientImage(this.profile?.imagePath);
        this.featureCards = [];
        return;
      }
      const rows = tab === 'Log' && response && typeof response === 'object'
        ? Object.entries(response).flatMap(([source, value]) => normalizeApiRows(value).map((row) => ({ Source: source === 'login' ? 'Login history' : 'Activity', ...row })))
        : tab === 'Appointments' && response && typeof response === 'object'
          ? this.mergeAppointmentRows(response as Record<string, unknown>)
          : normalizeApiRows(response);
      this.featureCards = rows.map((row, index) => this.toFeatureCard(row, index));
    });
  }

  private mergeAppointmentRows(response: Record<string, unknown>): Record<string, unknown>[] {
    const dated = normalizeApiRows(response['dates']);
    const detailed = normalizeApiRows(response['detailed']);
    const key = (row: Record<string, unknown>) => {
      const read = (pattern: RegExp) => Object.entries(row).find(([name]) => pattern.test(name))?.[1];
      return String(read(/appointment_?id/i) ?? `${read(/appointment_?date|\bdate\b/i) ?? ''}|${read(/provider|doctor/i) ?? ''}`);
    };
    const merged = new Map(dated.map((row) => [key(row), row]));
    detailed.forEach((row) => merged.set(key(row), row));
    return [...merged.values()].sort((left, right) => {
      const date = (row: Record<string, unknown>) => String(Object.entries(row).find(([name]) => /appointment_?date|\bdate\b/i.test(name))?.[1] ?? '');
      return date(right).localeCompare(date(left));
    });
  }

  private toFeatureCard(row: Record<string, unknown>, index: number): FeatureCard {
    const entries = Object.entries(row).filter(([, value]) => value !== null && value !== undefined && typeof value !== 'object');
    const titleEntry = entries.find(([key]) => /name|subject|title|provider|test|date/i.test(key));
    return {
      title: titleEntry ? String(titleEntry[1]) : `${this.activeTab} ${index + 1}`,
      id: this.activeTab === 'Appointments' ? this.findRowId(row, /appointment_?id|\bid\b/i)
        : this.activeTab === 'Lab Summary' ? this.findRowId(row, /lab_?order_?id|order_?id|\bid\b/i)
        : this.activeTab === 'Messages' ? this.findRowId(row, /message_?id|\bid\b/i)
          : this.activeTab === 'Visits' ? this.findRowId(row, /chart_?id|\bid\b/i) : undefined,
      record: row,
      fields: entries.slice(0, 8).map(([key, value]) => ({
        label: key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'),
        value: String(value),
      })),
    };
  }

  protected loadFeatureDetail(card: FeatureCard): void {
    const session = this.session.get();
    if (!card.id || !session?.patientId) return;
    let requests: Record<string, Observable<unknown>>;
    if (this.activeTab === 'Lab Summary') {
      requests = {
        Results: this.api.labResults(card.id), Attachments: this.api.labAttachments(card.id), Report: this.api.labHeader(card.id),
        Tests: this.api.labTests(card.id), Directors: this.api.labDirectors(card.id), Specimen: this.api.labSourceVolume(card.id),
      };
    } else if (this.activeTab === 'Messages') {
      requests = { Conversation: this.api.messageDetail(session.patientId, card.id), Attachments: this.api.messageAttachments(session.patientId, card.id) };
    } else if (this.activeTab === 'Visits') {
      requests = {
        Reason: this.api.chartHpi(card.id), Vitals: this.api.chartVitals(card.id), BloodPressure: this.api.chartBloodPressure(card.id),
        Problems: this.api.chartProblems(card.id, session.patientId), Procedures: this.api.chartProcedures(card.id),
        Assessments: this.api.chartAssessments(card.id), Followup: this.api.chartFollowup(card.id), CarePlan: this.api.chartCarePlan(card.id),
      };
    } else return;
    this.featureLoading = true;
    const settled = Object.fromEntries(Object.entries(requests).map(([key, request]) => [key, request.pipe(catchError(() => of(null)))]));
    forkJoin(settled).pipe(finalize(() => { this.featureLoading = false; this.changeDetector.markForCheck(); }), takeUntilDestroyed(this.destroyRef)).subscribe((sections) => {
      this.featureDetailTitle = card.title;
      this.featureDetailCards = Object.entries(sections).flatMap(([section, value]) => normalizeApiRows(value).map((row, index) => ({ ...this.toFeatureCard(row, index), id: undefined, title: section })));
      if (!this.featureDetailCards.length) this.featureError = 'No detail information is available for this record.';
    });
  }

  protected closeFeatureDetail(): void {
    this.featureDetailCards = [];
    this.featureDetailTitle = '';
    this.featureError = '';
  }

  protected beginAppointmentRequest(card?: FeatureCard): void {
    const session = this.session.get();
    if (!session?.practiceId) {
      this.featureError = 'Practice information is required before requesting an appointment.';
      return;
    }
    this.reschedulingAppointment = card?.id ? {
      id: card.id,
      duration: this.recordText(card.record, /duration/i),
      dateCreated: this.recordText(card.record, /date_?created/i),
      createdUser: this.recordText(card.record, /created_?user/i),
      clientDateCreated: this.recordText(card.record, /client_?date_?created/i),
    } : undefined;
    this.appointmentForm.reset({ providerId: '', locationId: '', preferredDate: '', preferredTime: '', visitType: 'In-person', reason: '' });
    this.appointmentRequestOpen = true;
    this.appointmentReview = false;
    this.appointmentOptionsLoading = true;
    forkJoin({ providers: this.api.providers(session.practiceId), locations: this.api.locations(session.practiceId) }).pipe(
      finalize(() => { this.appointmentOptionsLoading = false; this.changeDetector.markForCheck(); }), takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ providers, locations }) => {
        this.appointmentProviders = this.toOptions(providers, /provider_?id|\bid\b/i, /provider_?name|name/i);
        this.appointmentLocations = this.toOptions(locations, /location_?id|\bid\b/i, /location_?name|name/i);
      },
      error: (failure: { message?: string }) => this.featureError = failure?.message || 'Unable to load providers and locations.',
    });
  }

  protected reviewAppointment(): void {
    if (this.appointmentForm.invalid) {
      this.appointmentForm.markAllAsTouched();
      this.featureError = 'Complete all appointment fields before review.';
      return;
    }
    this.featureError = '';
    this.appointmentReview = true;
  }

  protected submitAppointment(): void {
    const session = this.session.get();
    if (!session?.patientId || !session.practiceId || this.appointmentSubmitting || this.appointmentForm.invalid) return;
    const value = this.appointmentForm.getRawValue();
    const body = createAppointmentSaveRequest(
      { patientId: session.patientId, practiceId: session.practiceId, userName: session.userName, email: session.email },
      this.reschedulingAppointment,
      { ...value, requestType: this.reschedulingAppointment ? 'reschedule' : 'new' },
    );
    this.appointmentSubmitting = true;
    this.api.saveAppointment(body).pipe(finalize(() => { this.appointmentSubmitting = false; this.changeDetector.markForCheck(); }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.appointmentRequestOpen = false;
        this.appointmentReview = false;
        const notice = this.reschedulingAppointment ? 'Appointment reschedule request submitted.' : 'Appointment request submitted.';
        this.loadFeatureTab('Appointments');
        this.featureNotice = notice;
        this.refreshDashboard();
      },
      error: (failure: { message?: string }) => this.featureError = failure?.message || 'The appointment request could not be submitted.',
    });
  }

  protected cancelAppointmentRequest(): void {
    if (this.appointmentSubmitting) return;
    this.appointmentRequestOpen = false;
    this.appointmentReview = false;
  }

  protected switchMessageView(view: 'Inbox' | 'Sent'): void {
    if (this.messageView === view && !this.featureError) return;
    this.messageView = view;
    this.messageComposerOpen = false;
    this.loadFeatureTab('Messages');
  }

  protected openMessageComposer(): void {
    const current = this.session.get();
    if (!current?.providerId || !current.practiceId) {
      this.featureError = 'A provider and practice are required before sending a message.';
      return;
    }
    this.featureError = '';
    this.featureNotice = '';
    this.messageForm.reset({ subject: '', body: '' });
    this.messageComposerOpen = true;
  }

  protected cancelMessageComposer(): void {
    if (!this.messageSubmitting) this.messageComposerOpen = false;
  }

  protected submitMessage(): void {
    const current = this.session.get();
    if (this.messageForm.invalid) {
      this.messageForm.markAllAsTouched();
      this.featureError = 'Enter a subject and message before sending.';
      return;
    }
    if (!current?.patientId || !current.userId || !current.providerId || !current.practiceId || this.messageSubmitting) return;
    const value = this.messageForm.getRawValue();
    const request = createMessageData(
      current.patientId, current.userId, current.providerId, current.practiceId,
      value.subject.trim(), value.body.trim(), current.userName || current.email || 'PHR user',
    );
    this.messageSubmitting = true;
    this.featureError = '';
    this.api.saveMessage(request).pipe(
      finalize(() => { this.messageSubmitting = false; this.changeDetector.markForCheck(); }), takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.messageComposerOpen = false;
        this.messageView = 'Sent';
        this.loadFeatureTab('Messages');
        this.featureNotice = 'Your message was sent successfully.';
      },
      error: (failure: { message?: string }) => this.featureError = failure?.message || 'Your message could not be sent.',
    });
  }

  private toOptions(response: unknown, idPattern: RegExp, labelPattern: RegExp): SelectionOption[] {
    return normalizeApiRows(response).flatMap((row) => {
      const id = this.recordText(row, idPattern);
      const label = this.recordText(row, labelPattern);
      return id && label ? [{ id, label }] : [];
    });
  }

  private recordText(row: Record<string, unknown> | undefined, pattern: RegExp): string | undefined {
    const value = row ? Object.entries(row).find(([key]) => pattern.test(key))?.[1] : undefined;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
  }

  private findRowId(row: Record<string, unknown>, pattern: RegExp): string | undefined {
    const value = Object.entries(row).find(([key]) => pattern.test(key))?.[1];
    return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
  }

  protected switchPatient(patientId: string): void {
    const current = this.session.get();
    const selected = current?.patients?.find((patient) => patient.patientId === patientId);
    if (!current || !selected || selected.patientId === current.patientId) { this.profileMenuOpen = false; return; }
    this.revokeProfileImage();
    this.dashboard = emptyDashboardView;
    this.featureCards = [];
    this.homeSummaries = [];
    this.profile = null;
    this.insurancePolicies = [];
    this.session.set({ ...current, patientId: selected.patientId, practiceId: selected.practiceId ?? current.practiceId, providerId: selected.providerId, locationId: selected.locationId, chartId: selected.chartId });
    this.profileMenuOpen = false;
    this.activeTab = 'Home';
    this.refreshDashboard();
  }

  private loadProfileSummary(): void {
    const current = this.session.get();
    if (!current?.patientId || this.profile?.id === current.patientId) return;
    this.api.patientInfo(current.patientId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => { this.profile = normalizePatientProfile(response, current.email) ?? null; this.loadPatientImage(this.profile?.imagePath); this.changeDetector.markForCheck(); },
    });
  }

  private loadPatientImage(path?: string): void {
    this.revokeProfileImage();
    if (!path) return;
    this.api.patientImage(path).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        if (!blob.size || (!blob.type.startsWith('image/') && blob.type !== 'application/octet-stream')) return;
        this.profileImageUrl = URL.createObjectURL(blob);
        this.dashboard = { ...this.dashboard, patientImage: this.profileImageUrl };
        this.changeDetector.markForCheck();
      },
    });
  }

  private revokeProfileImage(): void {
    if (this.profileImageUrl) URL.revokeObjectURL(this.profileImageUrl);
    this.profileImageUrl = '';
  }

  protected notificationIsUnread(card: FeatureCard): boolean { return Boolean(card.id && !this.notificationReadIds.has(card.id)); }

  protected markNotificationRead(card: FeatureCard): void {
    if (!card.id) return;
    this.notificationReadIds.add(card.id);
    this.persistNotificationState();
  }

  protected markAllNotificationsRead(): void {
    this.buildNotificationCards().forEach((card) => { if (card.id) this.notificationReadIds.add(card.id); });
    this.persistNotificationState();
  }

  protected openNotification(card: FeatureCard): void {
    this.markNotificationRead(card);
    const target = card.record?.['target'];
    if (typeof target === 'string' && ['Home', 'Appointments', 'Visits', 'Lab Summary', 'Messages'].includes(target)) this.selectMainTab(target as MainTab);
  }

  private buildNotificationCards(): FeatureCard[] {
    const cards: FeatureCard[] = this.dashboard.appointments.map((appointment, index) => ({
      id: `appointment-${index}-${appointment.time}`,
      title: appointment.specialty,
      record: { target: 'Appointments' },
      fields: [{ label: 'Provider', value: appointment.doctor }, { label: 'Schedule', value: appointment.time }],
    }));
    this.homeSummaries.forEach((summary) => {
      if (!/^\d+$/.test(summary.value) || Number(summary.value) < 1) return;
      cards.push({ id: `summary-${summary.label}-${summary.value}`, title: summary.label, record: { target: 'Home' }, fields: [{ label: 'Records available', value: summary.value }] });
    });
    return cards;
  }

  private persistNotificationState(): void {
    sessionStorage.setItem('maxcare.phr.notifications.read', JSON.stringify([...this.notificationReadIds]));
  }

  protected handleAuthenticated(): void {
    this.showAuthPortal = false;
    this.authPortalMode = 'login';
    this.refreshDashboard();
    this.changeDetector.markForCheck();
  }

  protected openChangePassword(): void {
    this.authPortalMode = 'change';
    this.showAuthPortal = true;
  }

  protected closeAuthPortal(): void {
    if (this.session.get()) this.showAuthPortal = false;
  }

  protected selectBodyTab(index: number): void {
    this.selectedBodyTab = (index + this.bodyTabs.length) % this.bodyTabs.length;
  }

  protected handleBodyTabKey(event: KeyboardEvent, index: number): void {
    const nextIndex = event.key === 'ArrowRight' ? index + 1
      : event.key === 'ArrowLeft' ? index - 1
      : event.key === 'Home' ? 0
      : event.key === 'End' ? this.bodyTabs.length - 1
      : null;

    if (nextIndex === null) return;
    event.preventDefault();
    this.selectBodyTab(nextIndex);
    queueMicrotask(() => document.getElementById(`body-tab-${this.selectedBodyTab}`)?.focus());
  }
}
