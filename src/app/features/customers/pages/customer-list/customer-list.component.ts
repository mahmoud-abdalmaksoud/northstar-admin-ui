import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { PaginationComponent } from '../../../../shared/pagination.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import { AdminCustomerPage, CustomersApiService } from '../../data-access/customers-api.service';

@Component({
  selector: 'app-customer-list',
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
    <div class="split-header">
      <div>
        <h1>Customers</h1>
        <p class="muted">
          Customer directory (staff accounts excluded) with order counts, confirmed net spending,
          and account status.
        </p>
      </div>
    </div>

    <section class="panel">
      <form class="filter-bar" (ngSubmit)="apply()">
        <div class="field">
          <label for="cust-search">Search name or email</label>
          <input
            id="cust-search"
            name="search"
            type="search"
            placeholder="Sent via POST body"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />
        </div>
        <div class="field">
          <label for="cust-status">Account status</label>
          <select
            id="cust-status"
            name="status"
            [ngModel]="status()"
            (ngModelChange)="status.set($event)"
          >
            <option value="">All accounts</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
        <button type="submit" class="button small" [disabled]="loading()">Search</button>
        <button type="button" class="button secondary small" (click)="reset()">Reset</button>
      </form>
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }

    <section class="panel">
      @if (loading() && !result()) {
        <p class="muted">Loading customers…</p>
      } @else if (!result()?.items?.length) {
        <p class="muted">No customers match your search.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Status</th>
                <th>Registered</th>
                <th class="numeric">Orders</th>
                <th class="numeric">Confirmed Net Spend</th>
                <th>Last Order</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (c of result()!.items; track c.userId) {
                <tr>
                  <td>
                    <a [routerLink]="['/customers', c.userId]"
                      ><strong>{{ c.fullName || c.email }}</strong></a
                    >
                    <div class="muted">{{ c.email }}</div>
                  </td>
                  <td>
                    <app-status-badge
                      [label]="c.status"
                      [tone]="c.status === 'Active' ? 'success' : 'danger'"
                    />
                  </td>
                  <td>
                    @if (c.isRegistrationDateUnknown || !c.registeredAtUtc) {
                      <app-status-badge label="Unknown (legacy)" tone="neutral" />
                    } @else {
                      {{ c.registeredAtUtc | date: 'mediumDate' }}
                    }
                  </td>
                  <td class="numeric">{{ c.orderCount }} ({{ c.paidOrderCount }} paid)</td>
                  <td class="numeric">
                    <strong>{{ c.confirmedNetSpend | currency: 'USD' }}</strong>
                  </td>
                  <td>{{ c.lastOrderAtUtc ? (c.lastOrderAtUtc | date: 'short') : '—' }}</td>
                  <td>
                    <a [routerLink]="['/customers', c.userId]" class="button secondary small"
                      >View profile</a
                    >
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-pagination
          [page]="result()!.page"
          [pageSize]="result()!.pageSize"
          [totalCount]="result()!.totalCount"
          [disabled]="loading()"
          (pageChange)="goPage($event)"
        />
      }
    </section>
  `,
})
export class CustomerListComponent implements OnInit {
  private readonly api = inject(CustomersApiService);

  readonly search = signal('');
  readonly status = signal('');
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly result = signal<AdminCustomerPage | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  apply(): void {
    this.page.set(1);
    void this.load();
  }

  reset(): void {
    this.search.set('');
    this.status.set('');
    this.page.set(1);
    void this.load();
  }

  goPage(next: number): void {
    this.page.set(next);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(
        await this.api.search({
          search: this.search().trim() || null,
          status: this.status() || null,
          page: this.page(),
          pageSize: 20,
        }),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }
}
