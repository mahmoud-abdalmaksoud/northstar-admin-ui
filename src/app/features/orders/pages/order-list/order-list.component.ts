import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { PaginationComponent } from '../../../../shared/pagination.component';
import { BadgeTone, StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  AdminOrderListItem,
  OrdersApiService,
  OrdersPagedResult,
} from '../../data-access/orders-api.service';

@Component({
  selector: 'app-order-list',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    StatusBadgeComponent,
    PaginationComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Orders</h1>
        <p class="muted">
          Search orders, prioritize attention queues, manage multi-warehouse shipments, returns, and
          refunds.
        </p>
      </div>
      <div class="actions">
        <button
          type="button"
          class="button secondary small"
          [class.active-preset]="attentionOnly()"
          (click)="toggleAttentionOnly()"
        >
          {{ attentionOnly() ? 'Showing attention queue' : 'Attention queue only' }}
        </button>
      </div>
    </div>

    <section class="panel" aria-label="Order filters">
      <form class="filter-bar" (ngSubmit)="applyFilters()">
        <div class="field">
          <label for="ord-search">Order number</label>
          <input
            id="ord-search"
            name="search"
            type="search"
            placeholder="NS-2026-…"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />
        </div>
        <div class="field">
          <label for="ord-customer">Customer name or email</label>
          <input
            id="ord-customer"
            name="customerQuery"
            type="search"
            placeholder="Sent via POST body"
            [ngModel]="customerQuery()"
            (ngModelChange)="customerQuery.set($event)"
          />
        </div>
        <div class="field">
          <label for="ord-status">Order status</label>
          <select
            id="ord-status"
            name="status"
            [ngModel]="status()"
            (ngModelChange)="status.set($event)"
          >
            <option value="">All statuses</option>
            <option value="PendingPayment">PendingPayment</option>
            <option value="Paid">Paid</option>
            <option value="Processing">Processing</option>
            <option value="Shipped">Shipped</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Refunded">Refunded</option>
            <option value="PaymentFailed">PaymentFailed</option>
          </select>
        </div>
        <div class="field">
          <label for="ord-pay">Payment status</label>
          <select
            id="ord-pay"
            name="paymentStatus"
            [ngModel]="paymentStatus()"
            (ngModelChange)="paymentStatus.set($event)"
          >
            <option value="">All payments</option>
            <option value="Pending">Pending</option>
            <option value="Captured">Captured</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Refunded">Refunded</option>
          </select>
        </div>
        <div class="field">
          <label for="ord-from">From date</label>
          <input
            id="ord-from"
            name="fromDate"
            type="date"
            [ngModel]="fromDate()"
            (ngModelChange)="fromDate.set($event)"
          />
        </div>
        <div class="field">
          <label for="ord-to">To date</label>
          <input
            id="ord-to"
            name="toDate"
            type="date"
            [ngModel]="toDate()"
            (ngModelChange)="toDate.set($event)"
          />
        </div>
        <div class="field">
          <label for="ord-min">Min total</label>
          <input
            id="ord-min"
            name="minTotal"
            type="number"
            step="0.01"
            min="0"
            [ngModel]="minTotal()"
            (ngModelChange)="minTotal.set($event)"
          />
        </div>
        <div class="field">
          <label for="ord-sort">Sort by</label>
          <select
            id="ord-sort"
            name="sortBy"
            [ngModel]="sortBy()"
            (ngModelChange)="sortBy.set($event)"
          >
            <option value="createdAt">Newest first</option>
            <option value="totalAmount">Highest total</option>
            <option value="paidAt">Paid date</option>
            <option value="status">Status</option>
          </select>
        </div>
        <div class="actions">
          <button type="submit" class="button small" [disabled]="loading()">Filter</button>
          <button type="button" class="button secondary small" (click)="resetFilters()">
            Reset
          </button>
        </div>
      </form>
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }

    <section class="panel">
      @if (loading() && !result()) {
        <p class="muted">Loading orders…</p>
      } @else if (!result()?.items?.length) {
        <p class="muted">No orders match the current filters.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Order Status</th>
                <th>Payment</th>
                <th>Fulfillment</th>
                <th>Attention</th>
                <th class="numeric">Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (o of result()!.items; track o.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/orders', o.id]"
                      ><strong>{{ o.orderNumber }}</strong></a
                    >
                    <div class="muted">{{ o.itemCount }} item(s)</div>
                  </td>
                  <td>
                    <div>{{ o.customerName || 'Customer' }}</div>
                    <div class="muted">{{ o.customerEmail || o.customerId }}</div>
                  </td>
                  <td>{{ o.createdAt | date: 'short' }}</td>
                  <td><app-status-badge [label]="o.status" [tone]="statusTone(o.status)" /></td>
                  <td>
                    <app-status-badge
                      [label]="o.paymentStatus"
                      [tone]="paymentTone(o.paymentStatus)"
                    />
                    <div class="muted">{{ paymentMethodLabel(o.paymentMethod) }}</div>
                  </td>
                  <td>
                    @if (o.shipmentCount > 0) {
                      <span>{{ o.deliveredShipmentCount }}/{{ o.shipmentCount }} delivered</span>
                      <div class="muted">{{ o.dispatchedShipmentCount }} dispatched</div>
                    } @else {
                      <span class="muted">—</span>
                    }
                  </td>
                  <td>
                    @if (o.attentionReasons.length) {
                      <div class="chip-row">
                        @for (r of o.attentionReasons; track r) {
                          <app-status-badge [label]="r.replaceAll('_', ' ')" tone="warning" />
                        }
                      </div>
                    } @else {
                      <span class="muted">Clear</span>
                    }
                  </td>
                  <td class="numeric">
                    <strong>{{ o.totalAmount | currency: o.currency }}</strong>
                  </td>
                  <td>
                    <a [routerLink]="['/orders', o.id]" class="button secondary small">Inspect</a>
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
export class OrderListComponent implements OnInit {
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);

  readonly page = signal(1);
  readonly pageSize = 20;
  readonly search = signal('');
  readonly customerQuery = signal('');
  readonly status = signal('');
  readonly paymentStatus = signal('');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly minTotal = signal<string | number>('');
  readonly attentionOnly = signal(false);
  readonly sortBy = signal('createdAt');
  readonly loading = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly result = signal<OrdersPagedResult<AdminOrderListItem> | null>(null);

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('attentionOnly') === 'true') {
      this.attentionOnly.set(true);
    }
    if (qp.get('status')) {
      this.status.set(qp.get('status')!);
    }
    void this.load();
  }

  toggleAttentionOnly(): void {
    this.attentionOnly.update((v) => !v);
    this.page.set(1);
    void this.load();
  }

  applyFilters(): void {
    this.page.set(1);
    void this.load();
  }

  resetFilters(): void {
    this.search.set('');
    this.customerQuery.set('');
    this.status.set('');
    this.paymentStatus.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.minTotal.set('');
    this.attentionOnly.set(false);
    this.sortBy.set('createdAt');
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
      const minVal =
        this.minTotal() === '' || this.minTotal() === null ? null : Number(this.minTotal());
      const res = await this.api.search({
        page: this.page(),
        pageSize: this.pageSize,
        search: this.search().trim() || null,
        customerQuery: this.customerQuery().trim() || null,
        status: this.status() || null,
        paymentStatus: this.paymentStatus() || null,
        fromUtc: this.fromDate() ? `${this.fromDate()}T00:00:00Z` : null,
        toUtc: this.toDate() ? `${this.toDate()}T23:59:59Z` : null,
        minTotal: Number.isFinite(minVal) ? minVal : null,
        attentionOnly: this.attentionOnly(),
        sortBy: this.sortBy(),
        sortDesc: true,
      });
      this.result.set(res);
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  statusTone(status: string): BadgeTone {
    switch (status) {
      case 'Delivered':
        return 'success';
      case 'Paid':
      case 'Processing':
      case 'Shipped':
        return 'info';
      case 'PendingPayment':
        return 'warning';
      case 'Cancelled':
      case 'Refunded':
      case 'PaymentFailed':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  paymentMethodLabel(method?: string | null): string {
    return (method ?? '').toLowerCase() === 'cashondelivery' ? 'Cash on Delivery' : 'Stripe';
  }

  paymentTone(status: string): BadgeTone {
    switch (status) {
      case 'Captured':
        return 'success';
      case 'Pending':
        return 'warning';
      case 'Failed':
      case 'Cancelled':
      case 'Refunded':
        return 'danger';
      default:
        return 'neutral';
    }
  }
}
