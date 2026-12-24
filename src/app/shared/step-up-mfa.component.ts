import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffAuthService } from '../core/auth/staff-auth.service';
import { ApiFailure, apiFailure } from '../core/http/api-error';
import { ApiErrorComponent } from './api-error.component';

@Component({
  selector: 'app-step-up-mfa',
  standalone: true,
  imports: [ReactiveFormsModule, ApiErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.pendingStepUp(); as req) {
      <dialog #dialog (cancel)="$event.preventDefault(); cancel()">
        <h2 id="stepup-title">{{ req.title }}</h2>
        <p>{{ req.description }}</p>
        @if (error()) {
          <app-api-error [error]="error()!" />
        }
        <form (ngSubmit)="submit()">
          <div class="field">
            <label for="stepup-code">6-digit authenticator code</label>
            <input
              id="stepup-code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              [formControl]="codeControl"
              placeholder="123456"
              maxlength="12"
            />
          </div>
          <div class="actions">
            <button type="button" class="button secondary" [disabled]="busy()" (click)="cancel()">
              Cancel
            </button>
            <button type="submit" class="button primary" [disabled]="busy() || codeControl.invalid">
              {{ busy() ? 'Verifying…' : 'Verify and continue' }}
            </button>
          </div>
        </form>
      </dialog>
    }
  `,
})
export class StepUpMfaComponent implements AfterViewInit, OnDestroy {
  readonly auth = inject(StaffAuthService);
  readonly codeControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(6)],
  });
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;
  private readonly opener = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    const el = this.dialog?.nativeElement;
    if (el && !el.open) el.showModal();
  }

  ngOnDestroy(): void {
    this.opener?.focus();
  }

  async submit(): Promise<void> {
    if (this.codeControl.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.stepUpMfa(this.codeControl.value.trim());
      this.auth.completeStepUp(true);
    } catch (err) {
      this.error.set(apiFailure(err));
    } finally {
      this.busy.set(false);
    }
  }

  cancel(): void {
    if (!this.busy()) {
      this.auth.completeStepUp(false);
    }
  }
}
