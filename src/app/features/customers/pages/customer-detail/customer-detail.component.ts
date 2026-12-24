import { CurrencyPipe, DatePipe } from '@angular/common';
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
import { PaginationComponent } from '../../../../shared/pagination.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import { AdminCustomerDetail, CustomersApiService } from '../../data-access/customers-api.service';

@Component({
  selector: 'app-customer-detail',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    PaginationComponent,
    StatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a routerLink="/customers">← Back to customers</a></p>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (loading() && !customer()) {
      <section class="panel"><p class="muted">Loading customer profile…</p></section>
    }
    @if (customer(); as c) {
      <div class="split-header">
        <div>
          <h1>{{ c.fullName || c.email }}</h1>
          <div class="chip-row">
            <app-status-badge
              [label]="c.status"
              [tone]="c.status === 'Active' ? 'success' : 'danger'"
            />
            <span class="muted"
              >{{ c.email }} · ID: <code>{{ c.userId }}</code></span
            >
          </div>
        </div>
      </div>

      <section class="kpi-grid">
        <article class="kpi-card">
          <span class="kpi-label">Total Orders</span>
          <span class="kpi-value">{{ c.orderCount }}</span>
          <span class="kpi-meta">{{ c.paidOrderCount }} paid / fulfilled</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Confirmed Net Spend</span>
          <span class="kpi-value">{{ c.confirmedNetSpend | currency: 'USD' }}</span>
          <span class="kpi-meta"
            >Gross {{ c.confirmedGrossSpend | currency: 'USD' }} · Refunds
            {{ c.confirmedRefunds | currency: 'USD' }}</span
          >
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Registered</span>
          <span class="kpi-value">
            @if (c.isRegistrationDateUnknown || !c.registeredAtUtc) {
              Unknown
            } @else {
              {{ c.registeredAtUtc | date: 'mediumDate' }}
            }
          </span>
          <span class="kpi-meta">
            {{
              c.lastOrderAtUtc
                ? 'Last order ' + (c.lastOrderAtUtc | date: 'mediumDate')
                : 'No orders placed'
            }}
          </span>
        </article>
      </section>

      @if (canManage()) {
        <section class="panel">
          <h2>Account Status Management</h2>
          @if (c.status === 'Suspended' && c.suspensionReason) {
            <div class="notice-bar warning">
              Suspended on {{ c.suspendedAtUtc | date: 'medium' }} — Reason:
              <strong>{{ c.suspensionReason }}</strong>
            </div>
          }
          <div class="inline-form">
            <div class="field">
              <label for="cust-reason">Audit reason (required)</label>
              <input
                id="cust-reason"
                type="text"
                placeholder="Explain why the account is being suspended or reactivated…"
                [ngModel]="actionReason()"
                (ngModelChange)="actionReason.set($event)"
              />
            </div>
            <div class="actions">
              @if (c.status === 'Active') {
                <button
                  type="button"
                  class="button danger small"
                  [disabled]="busy() || !actionReason().trim()"
                  (click)="suspend()"
                >
                  Suspend customer
                </button>
              } @else {
                <button
                  type="button"
                  class="button small"
                  [disabled]="busy() || !actionReason().trim()"
                  (click)="reactivate()"
                >
                  Reactivate customer
                </button>
              }
            </div>
          </div>
        </section>
      }

      <div class="two-col-grid">
        <section class="panel">
          <h2>Order History</h2>
          @if (c.recentOrders.items.length === 0) {
            <p class="muted">No orders found for this customer.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th class="numeric">Total</th>
                  </tr>
                </thead>
                <tbody>
                  @for (o of c.recentOrders.items; track o.id) {
                    <tr>
                      <td>
                        @if (canReadOrders()) {
                          <a [routerLink]="['/orders', o.id]"
                            ><strong>{{ o.orderNumber }}</strong></a
                          >
                        } @else {
                          <strong>{{ o.orderNumber }}</strong>
                        }
                      </td>
                      <td>{{ o.createdAt | date: 'short' }}</td>
                      <td><app-status-badge [label]="o.status" tone="info" /></td>
                      <td class="numeric">{{ o.totalAmount | currency: o.currency }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <app-pagination
              [page]="c.recentOrders.page"
              [pageSize]="c.recentOrders.pageSize"
              [totalCount]="c.recentOrders.totalCount"
              [disabled]="loading()"
              (pageChange)="goOrdersPage($event)"
            />
          }
        </section>

        <section class="panel">
          <h2>Account Status History</h2>
          @if (c.statusHistory.length === 0) {
            <p class="muted">No account status transitions recorded.</p>
          } @else {
            <ul class="timeline">
              @for (h of c.statusHistory; track h.id) {
                <li class="highlight">
                  <strong>{{ h.previousStatus }} → {{ h.newStatus }}</strong>
                  <p>{{ h.reason }}</p>
                  <div class="muted">
                    {{ h.occurredAtUtc | date: 'medium' }} · Actor: <code>{{ h.actorId }}</code>
                  </div>
                </li>
              }
            </ul>
          }
        </section>
      </div>
    }
  `,
})
export class CustomerDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(CustomersApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly customerId = signal('');
  readonly ordersPage = signal(1);
  readonly customer = signal<AdminCustomerDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);
  readonly actionReason = signal('');

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.customersManage));
  readonly canReadOrders = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.ordersRead));

  ngOnInit(): void {
    this.customerId.set(this.route.snapshot.paramMap.get('id') ?? '');
    void this.load();
  }

  goOrdersPage(next: number): void {
    this.ordersPage.set(next);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.customer.set(await this.api.getDetail(this.customerId(), this.ordersPage(), 10));
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async suspend(): Promise<void> {
    const c = this.customer();
    if (!c) return;
    const ok = await this.confirm.ask(
      `Suspend ${c.email}?`,
      'Immediately revokes active customer sessions and blocks further sign-ins or authenticated requests.',
      'Suspend account',
    );
    if (!ok) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      this.customer.set(await this.api.suspend(c.userId, this.actionReason().trim()));
      this.actionReason.set('');
      this.notice.set('Customer suspended and active sessions revoked.');
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async reactivate(): Promise<void> {
    const c = this.customer();
    if (!c) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      this.customer.set(await this.api.reactivate(c.userId, this.actionReason().trim()));
      this.actionReason.set('');
      this.notice.set('Customer account reactivated.');
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
