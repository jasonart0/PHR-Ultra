import { ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, take, timeout, TimeoutError } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { PasswordRecoveryService } from '../core/auth/password-recovery.service';
import { ApiFailure } from '../core/api/api.types';

type AuthMode = 'login' | 'forgot' | 'otp' | 'reset' | 'change';

@Component({
  selector: 'app-auth-portal',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './auth-portal.html',
  styleUrl: './auth-portal.scss',
})
export class AuthPortal {
  private readonly forms = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly recovery = inject(PasswordRecoveryService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private retryTimer?: ReturnType<typeof setInterval>;

  @Input() mode: AuthMode = 'login';
  @Input() closable = false;
  @Output() authenticated = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  protected busy = false;
  protected error = '';
  protected notice = '';
  protected resetTicket = '';
  protected showLoginPassword = false;
  protected retryAfterSeconds = 0;

  constructor() {
    this.destroyRef.onDestroy(() => { if (this.retryTimer) clearInterval(this.retryTimer); });
  }

  protected readonly loginForm = this.forms.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly emailForm = this.forms.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly otpForm = this.forms.nonNullable.group({
    code: ['', Validators.required],
  });

  protected readonly passwordForm = this.forms.nonNullable.group({
    currentPassword: [''],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required],
  });

  protected setMode(mode: AuthMode): void {
    if (this.busy) return;
    this.mode = mode;
    this.error = '';
    this.notice = '';
  }

  protected submitLogin(): void {
    if (this.loginForm.invalid || this.busy) {
      this.loginForm.markAllAsTouched();
      this.error = 'Enter a valid email address and password.';
      return;
    }
    this.startRequest();
    const { email, password } = this.loginForm.getRawValue();
    this.auth.login(email, password).pipe(finalize(() => { this.busy = false; this.changeDetector.markForCheck(); })).subscribe({
      next: () => this.authenticated.emit(),
      error: (failure: ApiFailure) => this.error = failure.message || 'Login could not be completed.',
    });
  }

  protected requestOtp(): void {
    if (this.emailForm.invalid || this.busy || this.retryAfterSeconds > 0) {
      this.emailForm.markAllAsTouched();
      return;
    }
    this.startRequest();
    this.recovery.requestReset(this.emailForm.controls.email.value).pipe(finalize(() => { this.busy = false; this.changeDetector.markForCheck(); })).subscribe({
      next: () => {
        this.notice = 'If this email is registered, a verification code has been sent.';
        this.mode = 'otp';
      },
      error: (failure: ApiFailure) => {
        if (failure.code === 'rate-limited') this.startRetryCountdown(failure.retryAfterSeconds ?? 60);
        this.error = failure.code === 'rate-limited'
          ? failure.message
          : 'The reset request could not be completed. Please try again.';
      },
    });
  }

  protected verifyOtp(): void {
    const code = this.otpForm.controls.code.value.trim();
    if (!code || this.busy) {
      this.otpForm.markAllAsTouched();
      this.error = 'Enter the verification code from your email.';
      return;
    }
    this.startRequest();
    this.recovery.verifyCode(this.emailForm.controls.email.value, code)
      .pipe(
        timeout({ first: 15_000 }),
        take(1),
        finalize(() => { this.busy = false; this.changeDetector.markForCheck(); }),
      ).subscribe({
        next: (ticket) => {
          this.resetTicket = ticket ?? '';
          this.mode = 'reset';
          this.notice = ticket
            ? 'Code verified. Choose a new password.'
            : 'Code verified. The backend did not return a reset ticket.';
        },
        error: (error: unknown) => {
          this.error = error instanceof TimeoutError
            ? 'The verification service did not respond. Please check your connection and try again.'
            : 'The verification code is invalid, expired, or could not be verified.';
        },
      });
  }

  protected validatePasswordPair(): boolean {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return false;
    }
    if (this.passwordForm.controls.password.value !== this.passwordForm.controls.confirmPassword.value) {
      this.error = 'The passwords do not match.';
      return false;
    }
    const password = this.passwordForm.controls.password.value;
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      this.error = 'Password must include uppercase, lowercase, and a number.';
      return false;
    }
    return true;
  }

  protected unavailablePasswordSubmit(): void {
    if (!this.validatePasswordPair()) return;
    const { currentPassword, password } = this.passwordForm.getRawValue();
    if (this.mode === 'change' && !currentPassword) {
      this.error = 'Enter your current password.';
      return;
    }
    if (this.mode === 'reset' && !this.resetTicket) {
      this.error = 'Your reset session has expired. Request a new verification code.';
      this.mode = 'forgot';
      return;
    }
    this.startRequest();
    const request = this.mode === 'change'
      ? this.auth.changePassword(currentPassword, password)
      : this.recovery.completeReset(this.emailForm.controls.email.value, this.resetTicket, password);
    request.pipe(finalize(() => { this.busy = false; this.changeDetector.markForCheck(); })).subscribe({
      next: () => {
        this.passwordForm.reset();
        this.resetTicket = '';
        if (this.mode === 'reset') this.mode = 'login';
        this.notice = 'Your password has been updated successfully.';
      },
      error: (failure: { message?: string }) => this.error = failure?.message || 'Unable to update your password. Please try again.',
    });
  }

  private startRequest(): void {
    this.busy = true;
    this.error = '';
    this.notice = '';
  }

  private startRetryCountdown(seconds: number): void {
    if (this.retryTimer) clearInterval(this.retryTimer);
    this.retryAfterSeconds = Math.max(1, Math.ceil(seconds));
    this.retryTimer = setInterval(() => {
      this.retryAfterSeconds = Math.max(0, this.retryAfterSeconds - 1);
      if (this.retryAfterSeconds === 0 && this.retryTimer) {
        clearInterval(this.retryTimer);
        this.retryTimer = undefined;
      }
      this.changeDetector.markForCheck();
    }, 1_000);
  }
}
