import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ADMIN_PERMISSIONS } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ConfirmService } from '../../../../shared/confirm.service';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  AdministrationApiService,
  StaffDetail,
  StaffRoleDefinition,
} from '../../data-access/administration-api.service';

@Component({
  selector: 'app-staff-detail',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a routerLink="/administration/staff">← Back to staff & roles</a></p>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (loading() && !staff()) {
      <section class="panel"><p class="muted">Loading staff profile…</p></section>
    }
    @if (staff(); as s) {
      <div class="split-header">
        <div>
          <h1>{{ s.displayName }}</h1>
          <div class="chip-row">
            <app-status-badge
              [label]="s.status"
              [tone]="s.status === 'Active' ? 'success' : 'danger'"
            />
            <app-status-badge
              [label]="s.mfaEnrolled ? 'MFA Enrolled' : 'MFA Pending'"
              [tone]="s.mfaEnrolled ? 'success' : 'warning'"
            />
            <span class="muted">{{ s.email }} · Permission v{{ s.permissionVersion }}</span>
          </div>
        </div>
      </div>

      @if (canManage()) {
        <div class="two-col-grid">
          <section class="panel">
            <h2>Assigned Roles</h2>
            <p class="muted">
              Role updates immediately increment permission version and require fresh MFA. Removing
              the last active SuperAdmin is blocked by the backend.
            </p>
            <div class="chip-row">
              @for (r of roleDefs(); track r.role) {
                <label class="card-subtle">
                  <input
                    type="checkbox"
                    [checked]="selectedRoles().has(r.role)"
                    (change)="toggleRole(r.role)"
                  />
                  {{ r.role }}
                </label>
              }
            </div>
            <div class="field">
              <label for="role-reason">Reason for role change</label>
              <input
                id="role-reason"
                type="text"
                placeholder="Audit reason…"
                [ngModel]="roleReason()"
                (ngModelChange)="roleReason.set($event)"
              />
            </div>
            <button
              type="button"
              class="button small"
              [disabled]="busy() || selectedRoles().size === 0 || !roleReason().trim()"
              (click)="saveRoles()"
            >
              Update roles
            </button>
          </section>

          <section class="panel">
            <h2>Account Governance</h2>
            <div class="field">
              <label for="gov-reason">Audit reason (required)</label>
              <input
                id="gov-reason"
                type="text"
                placeholder="Reason for suspension, reactivation, or session revocation…"
                [ngModel]="govReason()"
                (ngModelChange)="govReason.set($event)"
              />
            </div>
            <div class="actions">
              @if (s.status === 'Active') {
                <button
                  type="button"
                  class="button danger small"
                  [disabled]="busy() || !govReason().trim()"
                  (click)="suspend()"
                >
                  Suspend staff
                </button>
              } @else {
                <button
                  type="button"
                  class="button small"
                  [disabled]="busy() || !govReason().trim()"
                  (click)="reactivate()"
                >
                  Reactivate staff
                </button>
              }
              <button
                type="button"
                class="button secondary small"
                [disabled]="busy() || !govReason().trim()"
                (click)="revokeSessions()"
              >
                Revoke all sessions
              </button>
            </div>
          </section>
        </div>
      }

      <section class="panel">
        <h2>Effective Permissions</h2>
        <div class="chip-row">
          @for (p of s.permissions; track p) {
            <code>{{ p }}</code>
          }
        </div>
      </section>

      <section class="panel">
        <h2>Recent Staff Sessions</h2>
        @if (s.sessions.length === 0) {
          <p class="muted">No staff sessions recorded.</p>
        } @else {
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Last Activity</th>
                  <th>MFA Verified</th>
                  <th>Status</th>
                  <th>Client</th>
                </tr>
              </thead>
              <tbody>
                @for (sess of s.sessions; track sess.id) {
                  <tr>
                    <td>{{ sess.createdAtUtc | date: 'short' }}</td>
                    <td>{{ sess.lastActivityAtUtc | date: 'short' }}</td>
                    <td>{{ sess.mfaVerifiedAtUtc | date: 'short' }}</td>
                    <td>
                      <app-status-badge
                        [label]="sess.revokedAtUtc ? 'Revoked' : 'Active'"
                        [tone]="sess.revokedAtUtc ? 'neutral' : 'success'"
                      />
                      @if (sess.revocationReason) {
                        <div class="muted">{{ sess.revocationReason }}</div>
                      }
                    </td>
                    <td>{{ sess.ipAddress || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }
  `,
})
export class StaffDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AdministrationApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly staffId = signal('');
  readonly staff = signal<StaffDetail | null>(null);
  readonly roleDefs = signal<readonly StaffRoleDefinition[]>([]);
  readonly selectedRoles = signal(new Set<string>());
  readonly roleReason = signal('');
  readonly govReason = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.staffManage));

  ngOnInit(): void {
    this.staffId.set(this.route.snapshot.paramMap.get('id') ?? '');
    void this.api
      .getRoles()
      .then((r) => this.roleDefs.set(r))
      .catch(() => {});
    void this.load();
  }

  toggleRole(role: string): void {
    const next = new Set(this.selectedRoles());
    if (next.has(role)) next.delete(role);
    else next.add(role);
    this.selectedRoles.set(next);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const detail = await this.api.getStaffById(this.staffId());
      this.staff.set(detail);
      this.selectedRoles.set(new Set(detail.roles));
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async saveRoles(): Promise<void> {
    if (!(await this.auth.requestStepUp('Confirm staff role update'))) return;
    await this.run(async () => {
      this.staff.set(
        await this.api.updateRoles(
          this.staffId(),
          [...this.selectedRoles()],
          this.roleReason().trim(),
        ),
      );
      this.roleReason.set('');
      this.notice.set('Staff roles updated.');
    });
  }

  async suspend(): Promise<void> {
    const ok = await this.confirm.ask(
      'Suspend staff account?',
      'Immediately revokes all active sessions.',
      'Suspend',
    );
    if (!ok || !(await this.auth.requestStepUp('Confirm staff suspension'))) return;
    await this.run(async () => {
      this.staff.set(await this.api.suspendStaff(this.staffId(), this.govReason().trim()));
      this.govReason.set('');
      this.notice.set('Staff member suspended.');
    });
  }

  async reactivate(): Promise<void> {
    if (!(await this.auth.requestStepUp('Confirm staff reactivation'))) return;
    await this.run(async () => {
      this.staff.set(await this.api.reactivateStaff(this.staffId(), this.govReason().trim()));
      this.govReason.set('');
      this.notice.set('Staff member reactivated.');
    });
  }

  async revokeSessions(): Promise<void> {
    if (!(await this.auth.requestStepUp('Confirm session revocation'))) return;
    await this.run(async () => {
      await this.api.revokeAllSessions(this.staffId(), this.govReason().trim());
      this.govReason.set('');
      await this.load();
      this.notice.set('All active staff sessions revoked.');
    });
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await work();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
