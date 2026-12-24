import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StaffAuthService } from '../core/auth/staff-auth.service';

@Component({
  selector: 'app-unauthorized',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel">
      <div class="empty-state">
        <span class="empty-symbol" aria-hidden="true">⊘</span>
        <h1>Access restricted</h1>
        <p>
          Your current role{{ auth.roles().length === 1 ? '' : 's' }}
          @if (auth.roles().length) {
            (<strong>{{ auth.roles().join(', ') }}</strong
            >)
          }
          do not include permission for this area. Contact a SuperAdmin if your duties require
          access.
        </p>
        <div class="actions centered-actions">
          <a class="button primary" routerLink="/dashboard">Return to dashboard</a>
        </div>
      </div>
    </section>
  `,
})
export class UnauthorizedComponent {
  readonly auth = inject(StaffAuthService);
}
