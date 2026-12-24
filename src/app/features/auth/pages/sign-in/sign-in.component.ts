import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  StaffLoginChallenge,
  StaffMfaEnrollment,
  sanitizeReturnUrl,
} from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, apiFailure } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';

type AuthStep = 'login' | 'verify' | 'enroll' | 'recovery-codes' | 'accept-invite';

@Component({
  selector: 'app-sign-in',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ApiErrorComponent],
  templateUrl: './sign-in.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInComponent implements OnInit {
  private readonly auth = inject(StaffAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly step = signal<AuthStep>('login');
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);
  readonly challenge = signal<StaffLoginChallenge | null>(null);
  readonly enrollment = signal<StaffMfaEnrollment | null>(null);
  readonly recoveryCodes = signal<string[]>([]);
  readonly returnUrl = signal('/dashboard');

  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly codeForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  readonly inviteForm = new FormGroup({
    token: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    displayName: new FormControl('', { nonNullable: true }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(12)],
    }),
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.returnUrl.set(sanitizeReturnUrl(query.get('returnUrl')));
    if (query.get('reason') === 'expired') {
      this.notice.set('Your administrative session ended. Sign in again to continue.');
    }

    const mode = this.route.snapshot.data['mode'] as string | undefined;
    if (mode === 'accept-invite') {
      this.step.set('accept-invite');
      const token = query.get('token');
      if (token) this.inviteForm.controls.token.setValue(token);
      return;
    }

    const existing = this.auth.pendingChallenge();
    if (existing && (mode === 'verify' || mode === 'enroll')) {
      this.challenge.set(existing);
      if (existing.purpose === 'MfaEnroll') {
        void this.startEnrollment(existing.challengeId);
      } else {
        this.step.set('verify');
      }
    }
  }

  async submitLogin(): Promise<void> {
    if (this.loginForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const { email, password } = this.loginForm.getRawValue();
      const challenge = await this.auth.login(email.trim(), password);
      if (challenge.auth || challenge.purpose === 'Completed') {
        await this.router.navigateByUrl(this.returnUrl());
        return;
      }
      this.challenge.set(challenge);
      this.codeForm.reset({ code: '' });
      if (challenge.purpose === 'MfaEnroll') {
        await this.startEnrollment(challenge.challengeId);
      } else {
        this.step.set('verify');
      }
    } catch (err) {
      this.error.set(apiFailure(err));
    } finally {
      this.busy.set(false);
    }
  }

  async submitInvite(): Promise<void> {
    if (this.inviteForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const { token, password, displayName } = this.inviteForm.getRawValue();
      const challenge = await this.auth.acceptInvitation(
        token.trim(),
        password,
        displayName.trim() || undefined,
      );
      this.challenge.set(challenge);
      await this.startEnrollment(challenge.challengeId);
    } catch (err) {
      this.error.set(apiFailure(err));
    } finally {
      this.busy.set(false);
    }
  }

  async submitMfaVerify(): Promise<void> {
    const ch = this.challenge();
    if (!ch || this.codeForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.verifyMfa(ch.challengeId, this.codeForm.controls.code.value.trim());
      await this.router.navigateByUrl(this.returnUrl());
    } catch (err) {
      this.error.set(apiFailure(err));
    } finally {
      this.busy.set(false);
    }
  }

  async submitMfaEnrollConfirm(): Promise<void> {
    const ch = this.challenge();
    if (!ch || this.codeForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const response = await this.auth.confirmMfaEnrollment(
        ch.challengeId,
        this.codeForm.controls.code.value.trim(),
      );
      if (response.recoveryCodes && response.recoveryCodes.length > 0) {
        this.recoveryCodes.set(response.recoveryCodes);
        this.step.set('recovery-codes');
      } else {
        await this.router.navigateByUrl(this.returnUrl());
      }
    } catch (err) {
      this.error.set(apiFailure(err));
    } finally {
      this.busy.set(false);
    }
  }

  async finishEnrollment(): Promise<void> {
    this.recoveryCodes.set([]);
    await this.router.navigateByUrl(this.returnUrl());
  }

  resetToLogin(): void {
    this.challenge.set(null);
    this.enrollment.set(null);
    this.error.set(null);
    this.codeForm.reset({ code: '' });
    this.step.set('login');
  }

  private async startEnrollment(challengeId: string): Promise<void> {
    const data = await this.auth.beginMfaEnrollment(challengeId);
    this.enrollment.set(data);
    this.step.set('enroll');
  }
}
