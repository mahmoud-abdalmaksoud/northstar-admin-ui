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
import { RouterLink } from '@angular/router';
import { ADMIN_PERMISSIONS } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { PaginationComponent } from '../../../../shared/pagination.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  AdministrationApiService,
  StaffInvitation,
  StaffPagedResult,
  StaffRoleDefinition,
} from '../../data-access/administration-api.service';

@Component({
  selector: 'app-staff-list',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    PaginationComponent,
    StatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Staff Users & Roles</h1>
        <p class="muted">
          Isolated administrative accounts with mandatory TOTP MFA, predefined least-privilege
          roles, and fresh-MFA governance.
        </p>
      </div>
      <div class="actions">
        <button
          type="button"
          class="button secondary small"
          (click)="showMatrix.set(!showMatrix())"
        >
          {{ showMatrix() ? 'Hide role matrix' : 'View role permissions matrix' }}
        </button>
        @if (canManage()) {
          <button type="button" class="button small" (click)="inviteOpen.set(!inviteOpen())">
            + Invite staff member
          </button>
        }
      </div>
    </div>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (createdInvite(); as inv) {
      <div class="notice-bar success" role="status">
        <strong>Invitation created for {{ inv.email }}.</strong>
        @if (inv.plainInviteToken) {
          <div>
            One-time invitation token (copy now — shown once):
            <code>{{ inv.plainInviteToken }}</code>
          </div>
          <div class="muted">
            Share securely with the invitee to complete setup at
            <code>/sign-in/accept-invite</code>.
          </div>
        }
      </div>
    }

    @if (inviteOpen() && canManage()) {
      <section class="panel" aria-label="Invite staff member">
        <h2>Invite New Staff Administrator</h2>
        <p class="muted">
          Requires fresh MFA (within 5 minutes). Invitees must enroll TOTP MFA on first sign-in.
        </p>
        <form class="stack" (ngSubmit)="createInvitation()">
          <div class="inline-form">
            <div class="field">
              <label for="inv-email">Work email</label>
              <input
                id="inv-email"
                name="email"
                type="email"
                required
                [ngModel]="inviteEmail()"
                (ngModelChange)="inviteEmail.set($event)"
              />
            </div>
            <div class="field">
              <label for="inv-name">Display name</label>
              <input
                id="inv-name"
                name="displayName"
                type="text"
                required
                [ngModel]="inviteName()"
                (ngModelChange)="inviteName.set($event)"
              />
            </div>
          </div>
          <div>
            <strong>Assign predefined roles</strong>
            <div class="chip-row">
              @for (r of roles(); track r.role) {
                <label class="card-subtle">
                  <input
                    type="checkbox"
                    [checked]="inviteRoles().has(r.role)"
                    (change)="toggleInviteRole(r.role)"
                  />
                  {{ r.role }}
                </label>
              }
            </div>
          </div>
          <div class="actions">
            <button
              type="submit"
              class="button small"
              [disabled]="busy() || !inviteEmail().trim() || inviteRoles().size === 0"
            >
              Create invitation
            </button>
            <button type="button" class="button secondary small" (click)="inviteOpen.set(false)">
              Cancel
            </button>
          </div>
        </form>
      </section>
    }

    @if (showMatrix() && roles().length) {
      <section class="panel">
        <h2>Predefined Staff Role Matrix</h2>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Granted Permissions</th>
              </tr>
            </thead>
            <tbody>
              @for (r of roles(); track r.role) {
                <tr>
                  <td>
                    <strong>{{ r.role }}</strong>
                  </td>
                  <td>
                    <div class="chip-row">
                      @for (p of r.permissions; track p) {
                        <code>{{ p }}</code>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }

    <section class="panel">
      <form class="filter-bar" (ngSubmit)="apply()">
        <div class="field">
          <label for="st-search">Search</label>
          <input
            id="st-search"
            name="search"
            type="search"
            placeholder="Name or email"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />
        </div>
        <div class="field">
          <label for="st-role">Role</label>
          <select
            id="st-role"
            name="role"
            [ngModel]="roleFilter()"
            (ngModelChange)="roleFilter.set($event)"
          >
            <option value="">All roles</option>
            @for (r of roles(); track r.role) {
              <option [value]="r.role">{{ r.role }}</option>
            }
          </select>
        </div>
        <div class="field">
          <label for="st-status">Status</label>
          <select
            id="st-status"
            name="status"
            [ngModel]="statusFilter()"
            (ngModelChange)="statusFilter.set($event)"
          >
            <option value="">All</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
        <button type="submit" class="button small" [disabled]="loading()">Filter</button>
      </form>

      @if (loading() && !result()) {
        <p class="muted">Loading staff directory…</p>
      }
      @if (result(); as res) {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Roles</th>
                <th>MFA</th>
                <th>Status</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (s of res.items; track s.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/administration/staff', s.id]"
                      ><strong>{{ s.displayName }}</strong></a
                    >
                    <div class="muted">{{ s.email }}</div>
                  </td>
                  <td>
                    <div class="chip-row">
                      @for (role of s.roles; track role) {
                        <app-status-badge [label]="role" tone="info" />
                      }
                    </div>
                  </td>
                  <td>
                    <app-status-badge
                      [label]="s.mfaEnrolled ? 'Enrolled' : 'Pending'"
                      [tone]="s.mfaEnrolled ? 'success' : 'warning'"
                    />
                  </td>
                  <td>
                    <app-status-badge
                      [label]="s.status"
                      [tone]="s.status === 'Active' ? 'success' : 'danger'"
                    />
                  </td>
                  <td>{{ s.createdAtUtc | date: 'mediumDate' }}</td>
                  <td>
                    <a [routerLink]="['/administration/staff', s.id]" class="button secondary small"
                      >Manage</a
                    >
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [page]="res.page"
          [pageSize]="res.pageSize"
          [totalCount]="res.totalCount"
          [disabled]="loading()"
          (pageChange)="goPage($event)"
        />

        @if (res.pendingInvitations.length) {
          <hr />
          <h2>Pending Invitations</h2>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Invitee</th>
                  <th>Roles</th>
                  <th>Expires</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (inv of res.pendingInvitations; track inv.id) {
                  <tr>
                    <td>
                      <strong>{{ inv.displayName }}</strong>
                      <div class="muted">{{ inv.email }}</div>
                    </td>
                    <td>{{ inv.roles.join(', ') }}</td>
                    <td>{{ inv.expiresAtUtc | date: 'short' }}</td>
                    <td>
                      @if (canManage()) {
                        <div class="actions">
                          <button
                            type="button"
                            class="button secondary small"
                            [disabled]="busy()"
                            (click)="resendInvite(inv.id)"
                          >
                            Resend
                          </button>
                          <button
                            type="button"
                            class="button danger secondary small"
                            [disabled]="busy()"
                            (click)="revokeInvite(inv.id)"
                          >
                            Revoke
                          </button>
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
})
export class StaffListComponent implements OnInit {
  private readonly api = inject(AdministrationApiService);
  private readonly auth = inject(StaffAuthService);

  readonly roles = signal<readonly StaffRoleDefinition[]>([]);
  readonly result = signal<StaffPagedResult | null>(null);
  readonly search = signal('');
  readonly roleFilter = signal('');
  readonly statusFilter = signal('');
  readonly page = signal(1);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly showMatrix = signal(false);
  readonly inviteOpen = signal(false);
  readonly inviteEmail = signal('');
  readonly inviteName = signal('');
  readonly inviteRoles = signal(new Set<string>(['OrderManager']));
  readonly createdInvite = signal<StaffInvitation | null>(null);

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.staffManage));

  ngOnInit(): void {
    void this.api
      .getRoles()
      .then((r) => this.roles.set(r))
      .catch(() => {});
    void this.load();
  }

  apply(): void {
    this.page.set(1);
    void this.load();
  }

  goPage(next: number): void {
    this.page.set(next);
    void this.load();
  }

  toggleInviteRole(role: string): void {
    const next = new Set(this.inviteRoles());
    if (next.has(role)) next.delete(role);
    else next.add(role);
    this.inviteRoles.set(next);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(
        await this.api.listStaff({
          search: this.search(),
          role: this.roleFilter() || undefined,
          status: this.statusFilter() || undefined,
          page: this.page(),
        }),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async createInvitation(): Promise<void> {
    const verified = await this.auth.requestStepUp('Authorize staff invitation');
    if (!verified) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const inv = await this.api.createInvitation({
        email: this.inviteEmail().trim(),
        displayName: this.inviteName().trim(),
        roles: [...this.inviteRoles()],
      });
      this.createdInvite.set(inv);
      this.inviteEmail.set('');
      this.inviteName.set('');
      this.inviteOpen.set(false);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async resendInvite(id: string): Promise<void> {
    const verified = await this.auth.requestStepUp('Authorize invitation resend');
    if (!verified) return;
    this.busy.set(true);
    try {
      this.createdInvite.set(await this.api.resendInvitation(id));
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async revokeInvite(id: string): Promise<void> {
    const verified = await this.auth.requestStepUp('Authorize invitation revocation');
    if (!verified) return;
    this.busy.set(true);
    try {
      await this.api.revokeInvitation(id, 'Revoked by administrator');
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
