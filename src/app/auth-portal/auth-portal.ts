import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { PasswordRecoveryService } from '../core/auth/password-recovery.service';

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

  @Input() mode: AuthMode = 'login';
  @Input() closable = false;
  @Output() authenticated = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  protected busy = false;
  protected error = '';
  protected notice = '';
  protected resetTicket = '';

  protected readonly loginForm = this.forms.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly emailForm = this.forms.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly otpForm = this.forms.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{4,8}$/)]],
  });

  protected readonly passwordForm = this.forms.nonNullable.group({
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
      return;
    }
    this.startRequest();
    const { email, password } = this.loginForm.getRawValue();
    this.auth.login(email, password).pipe(finalize(() => this.busy = false)).subscribe({
      next: () => this.authenticated.emit(),
      error: () => this.error = 'Email or password is incorrect, or the service is unavailable.',
    });
  }

  protected requestOtp(): void {
    if (this.emailForm.invalid || this.busy) {
      this.emailForm.markAllAsTouched();
      return;
    }
    this.startRequest();
    this.recovery.requestReset(this.emailForm.controls.email.value).pipe(finalize(() => this.busy = false)).subscribe({
      next: () => {
        this.notice = 'If this email is registered, a verification code has been sent.';
        this.mode = 'otp';
      },
      error: () => this.error = 'The reset request could not be completed. Please try again.',
    });
  }

  protected verifyOtp(): void {
    if (this.otpForm.invalid || this.busy) {
      this.otpForm.markAllAsTouched();
      return;
    }
    this.startRequest();
    this.recovery.verifyCode(this.emailForm.controls.email.value, this.otpForm.controls.code.value)
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: (ticket) => {
          this.resetTicket = ticket;
          this.mode = 'reset';
          this.notice = 'Code verified. Choose a new password.';
        },
        error: () => this.error = 'The verification code is invalid or expired.',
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
    return true;
  }

  protected unavailablePasswordSubmit(): void {
    if (!this.validatePasswordPair()) return;
    this.error = this.mode === 'change'
      ? 'Change-password request fields are not available in the supplied backend contract.'
      : 'Password encoding contract is required before the new password can be submitted safely.';
  }

  private startRequest(): void {
    this.busy = true;
    this.error = '';
    this.notice = '';
  }
}
