import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SessionService } from './core/auth/session.service';
import { DashboardDataService } from './dashboard/dashboard-data.service';
import { DashboardViewModel, emptyDashboardView, mapDashboard } from './dashboard/dashboard.mapper';
import { AuthPortal } from './auth-portal/auth-portal';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AuthPortal],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly dashboardData = inject(DashboardDataService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly title = 'PHR Ultra';
  protected selectedBodyTab = 0;
  protected dashboard: DashboardViewModel = emptyDashboardView;
  protected dashboardLoading = false;
  protected dashboardHasError = false;
  protected showAuthPortal = this.session.get() === null;
  protected authPortalMode: 'login' | 'change' = 'login';

  protected readonly navItems = [
    { label: 'Dashboard', icon: 'grid', active: true },
    { label: 'Appointments', icon: 'calendar', active: false },
    { label: 'Messages', icon: 'chat', active: false },
    { label: 'My profile', icon: 'plus', active: false },
    { label: 'Health trends', icon: 'chart', active: false },
    { label: 'Records', icon: 'file', active: false },
  ];

  protected readonly bodyTabs = [
    { name: 'Pulmonology', title: 'Oxygen level', change: 'No verified reading', label: 'SpO2', value: '—' },
    { name: 'Skeletal system', title: 'Bone health', change: 'No verified reading', label: 'Bone mass', value: '—' },
    { name: 'Muscle system', title: 'Muscle health', change: 'No verified reading', label: 'Muscle mass', value: '—' },
    { name: 'Nervous system', title: 'Resting pulse', change: 'No verified reading', label: 'Heart rate', value: '—' },
  ];

  constructor() {
    this.refreshDashboard();
  }

  protected get appointments() {
    return this.dashboard.appointments;
  }

  protected get glucoseAreaPath(): string {
    return this.dashboard.glucosePath ? `${this.dashboard.glucosePath} L400 150 L0 150Z` : '';
  }

  protected refreshDashboard(): void {
    const patientId = this.session.get()?.patientId;
    if (!patientId || this.dashboardLoading) return;
    this.dashboardLoading = true;
    this.dashboardData.load(patientId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.dashboardLoading = false),
    ).subscribe((payload) => {
      this.dashboard = mapDashboard(payload);
      this.dashboardHasError = Object.values(payload).some((section) => section.error !== null);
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

  protected handleAuthenticated(): void {
    this.showAuthPortal = false;
    this.authPortalMode = 'login';
    this.refreshDashboard();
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
