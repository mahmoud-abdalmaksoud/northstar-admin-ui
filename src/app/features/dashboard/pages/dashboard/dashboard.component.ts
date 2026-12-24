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
import { RouterLink } from '@angular/router';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { BarChartComponent, BarDatum } from '../../../../shared/bar-chart.component';
import { BadgeTone, StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  DashboardAnalytics,
  DashboardApiService,
  DashboardOperations,
} from '../../data-access/dashboard-api.service';

const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'custom', label: 'Custom range' },
] as const;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    StatusBadgeComponent,
    BarChartComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Operations & Business Dashboard</h1>
        <p class="muted">
          Live business telemetry scoped to your permissions.
          @if (analytics(); as a) {
            Reporting window: <strong>{{ a.fromLocalDate }}</strong> to
            <strong>{{ a.toLocalDate }}</strong> ({{ a.storeTimeZoneId }} · {{ a.storeCurrency }}).
          }
        </p>
      </div>
      <div class="actions">
        <button
          type="button"
          class="button secondary small"
          [disabled]="loading()"
          (click)="reloadAll()"
        >
          Refresh now
        </button>
      </div>
    </div>

    <section class="panel" aria-label="Reporting date filter">
      <div class="filter-bar">
        <div class="preset-group" role="group" aria-label="Date range presets">
          @for (p of presets; track p.id) {
            <button
              type="button"
              class="button secondary small"
              [class.active-preset]="preset() === p.id"
              (click)="selectPreset(p.id)"
            >
              {{ p.label }}
            </button>
          }
        </div>
        @if (preset() === 'custom') {
          <div class="field">
            <label for="dash-from">From</label>
            <input
              id="dash-from"
              type="date"
              [ngModel]="fromDate()"
              (ngModelChange)="fromDate.set($event)"
            />
          </div>
          <div class="field">
            <label for="dash-to">To</label>
            <input
              id="dash-to"
              type="date"
              [ngModel]="toDate()"
              (ngModelChange)="toDate.set($event)"
            />
          </div>
          <button
            type="button"
            class="button small"
            [disabled]="!fromDate() || !toDate() || loading()"
            (click)="loadAnalytics()"
          >
            Apply range
          </button>
        }
      </div>
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="reloadAll()" />
    }

    @if (sectionErrorList().length) {
      <div class="notice-bar warning" role="status">
        <strong>Partial data warning:</strong> Some sections could not be loaded:
        {{ sectionErrorList().join(' · ') }}
      </div>
    }

    @if (loading() && !operations() && !analytics()) {
      <section class="panel"><p class="muted">Loading dashboard metrics…</p></section>
    } @else {
      <!-- KPI Row -->
      <section class="kpi-grid" aria-label="Key business metrics">
        @if (analytics()?.revenue; as rev) {
          <article class="kpi-card">
            <span class="kpi-label">Confirmed Net Revenue</span>
            <span class="kpi-value">{{ rev.confirmedNetReceipts | currency: rev.currency }}</span>
            <span class="kpi-meta">
              Gross {{ rev.confirmedGrossReceipts | currency: rev.currency }} · Refunds
              {{ rev.confirmedRefunds | currency: rev.currency }}
              @if (revenueDeltaText(); as delta) {
                · {{ delta }}
              }
            </span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Average Order Value</span>
            <span class="kpi-value">{{ rev.confirmedAov | currency: rev.currency }}</span>
            <span class="kpi-meta">{{ rev.confirmedCaptureCount }} confirmed capture(s)</span>
          </article>
        }
        @if (analytics()?.orders; as ord) {
          <article class="kpi-card">
            <span class="kpi-label">Orders in Period</span>
            <span class="kpi-value">{{ ord.totalOrders }}</span>
            <span class="kpi-meta">
              {{ ord.paidOrFulfilledOrders }} paid/fulfilled · {{ ord.pendingOrders }} pending
            </span>
          </article>
        }
        @if (operations()?.orders; as opsOrders) {
          <article class="kpi-card" [class.attention]="opsOrders.totalRequiringAttention > 0">
            <span class="kpi-label">Orders Requiring Attention</span>
            <span class="kpi-value">{{ opsOrders.totalRequiringAttention }}</span>
            <span class="kpi-meta">
              {{ opsOrders.paidReadyToProcessCount }} ready ·
              {{
                opsOrders.paidOverdueCount +
                  opsOrders.processingOverdueCount +
                  opsOrders.shippedOverdueCount
              }}
              overdue ·
              <a routerLink="/orders" [queryParams]="{ attentionOnly: true }">Open queue</a>
            </span>
          </article>
        }
        @if (operations()?.paymentExceptions; as payExc) {
          <article class="kpi-card" [class.critical]="payExc.totalExceptions > 0">
            <span class="kpi-label">Payment Exceptions</span>
            <span class="kpi-value">{{ payExc.totalExceptions }}</span>
            <span class="kpi-meta">
              Status: {{ payExc.reconciliationStatus }} ·
              <a routerLink="/reports/refunds">Review ledger</a>
            </span>
          </article>
        }
        @if (operations()?.inventoryAlerts; as inv) {
          <article
            class="kpi-card"
            [class.critical]="inv.outOfStockSkuCount > 0"
            [class.attention]="
              inv.outOfStockSkuCount === 0 && (inv.lowStockSkuCount > 0 || inv.unmappedSkuCount > 0)
            "
          >
            <span class="kpi-label">Inventory Alerts</span>
            <span class="kpi-value"
              >{{ inv.outOfStockSkuCount }} OOS / {{ inv.lowStockSkuCount }} Low</span
            >
            <span class="kpi-meta">
              {{ inv.unmappedSkuCount }} unmapped SKUs ·
              <a routerLink="/inventory/alerts">Inspect alerts</a>
            </span>
          </article>
        }
        @if (operations()?.catalog; as cat) {
          <article class="kpi-card">
            <span class="kpi-label">Catalog Products</span>
            <span class="kpi-value">{{ cat.activeProducts }} / {{ cat.totalProducts }}</span>
            <span class="kpi-meta">
              {{ cat.activeCategories }} active categories · {{ cat.deletedProducts }} deleted ·
              <a routerLink="/products">Manage</a>
            </span>
          </article>
        }
        @if (operations()?.customers; as cust) {
          <article class="kpi-card">
            <span class="kpi-label">Registered Customers</span>
            <span class="kpi-value">{{ cust.totalCustomers }}</span>
            <span class="kpi-meta">
              +{{ analytics()?.customers?.registeredInPeriod ?? cust.registeredInPeriod }} in period
              · {{ cust.suspendedCustomers }} suspended ·
              <a routerLink="/customers">Directory</a>
            </span>
          </article>
        }
      </section>

      <!-- Analytics Charts -->
      @if (analytics()?.revenue || analytics()?.orders) {
        <div class="two-col-grid">
          @if (analytics()?.revenue; as rev) {
            <section class="panel">
              <div class="split-header">
                <div>
                  <h2>Revenue Over Time</h2>
                  <p class="muted">Confirmed net receipts per store local day</p>
                </div>
                <a routerLink="/reports/sales" class="small">Full sales report →</a>
              </div>
              <app-bar-chart
                [items]="revenueSeriesBars()"
                ariaLabel="Daily confirmed net revenue"
                emptyMessage="No confirmed receipts recorded in this window."
              />
            </section>
          }

          @if (analytics()?.orders; as ord) {
            <section class="panel">
              <div class="split-header">
                <div>
                  <h2>Orders Over Time</h2>
                  <p class="muted">Total orders placed per store local day</p>
                </div>
                <a routerLink="/reports/orders" class="small">Full orders report →</a>
              </div>
              <app-bar-chart
                [items]="ordersSeriesBars()"
                [secondaryTone]="true"
                ariaLabel="Daily order volume"
                emptyMessage="No orders placed in this window."
              />
            </section>
          }
        </div>
      }

      <!-- Top Products & Top Categories -->
      @if (analytics()?.orders; as ord) {
        <div class="two-col-grid">
          <section class="panel">
            <div class="split-header">
              <h2>Best-Selling Products</h2>
              <a routerLink="/reports/products" class="small">View all →</a>
            </div>
            @if (ord.topProducts.length === 0) {
              <p class="muted">No paid product sales in this reporting period.</p>
            } @else {
              <div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th class="numeric">Units</th>
                      <th class="numeric">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of ord.topProducts.slice(0, 6); track p.productId) {
                      <tr>
                        <td>
                          <strong>{{ p.productName }}</strong>
                          <div class="muted">{{ p.sku }} · {{ p.categoryName }}</div>
                        </td>
                        <td class="numeric">{{ p.unitsSold }}</td>
                        <td class="numeric">
                          {{ p.bookedRevenue | currency: storeCurrency() }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>

          <section class="panel">
            <div class="split-header">
              <h2>Top Categories</h2>
              <a routerLink="/reports/categories" class="small">View all →</a>
            </div>
            @if (ord.topCategories.length === 0) {
              <p class="muted">No paid category sales in this reporting period.</p>
            } @else {
              <app-bar-chart
                [items]="categoryBars()"
                ariaLabel="Top categories by booked revenue"
              />
              @if (ord.decliningProducts.length > 0) {
                <hr />
                <h3>Declining Products vs Prior Period</h3>
                <ul class="stack">
                  @for (d of ord.decliningProducts.slice(0, 4); track d.productId) {
                    <li>
                      <strong>{{ d.productName }}</strong>: {{ d.unitsSold }} units (down from
                      {{ d.previousUnitsSold }})
                    </li>
                  }
                </ul>
              }
            }
          </section>
        </div>
      }

      <!-- Operational Queues -->
      <div class="two-col-grid">
        @if (operations()?.orders; as opsOrders) {
          <section class="panel">
            <div class="split-header">
              <div>
                <h2>Orders Requiring Action</h2>
                <p class="muted">
                  Paid ready to process, overdue fulfillment, or pending follow-ups
                </p>
              </div>
              <a routerLink="/orders" [queryParams]="{ attentionOnly: true }" class="small"
                >All queued →</a
              >
            </div>
            @if (opsOrders.attentionOrders.length === 0) {
              <p class="muted">No orders currently require immediate intervention.</p>
            } @else {
              <div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Status</th>
                      <th>Reasons</th>
                      <th class="numeric">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (o of opsOrders.attentionOrders.slice(0, 6); track o.id) {
                      <tr>
                        <td>
                          <a [routerLink]="['/orders', o.id]"
                            ><strong>{{ o.orderNumber }}</strong></a
                          >
                          <div class="muted">
                            {{ o.customerName || o.customerEmail || o.customerId }}
                          </div>
                        </td>
                        <td>
                          <app-status-badge [label]="o.status" [tone]="orderTone(o.status)" />
                        </td>
                        <td>
                          <div class="chip-row">
                            @for (r of o.attentionReasons; track r) {
                              <app-status-badge [label]="formatReason(r)" tone="warning" />
                            }
                          </div>
                        </td>
                        <td class="numeric">{{ o.totalAmount | currency: o.currency }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }

        @if (operations()?.inventoryAlerts; as inv) {
          <section class="panel">
            <div class="split-header">
              <div>
                <h2>Low & Out-of-Stock Alerts</h2>
                <p class="muted">Distinct sellable SKUs across active warehouses</p>
              </div>
              <a routerLink="/inventory/alerts" class="small">Open inventory alerts →</a>
            </div>
            @if (
              inv.outOfStockSkus.length === 0 &&
              inv.lowStockSkus.length === 0 &&
              inv.unmappedSkus.length === 0
            ) {
              <p class="muted">All active sellable SKUs have healthy stock levels.</p>
            } @else {
              <div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>SKU / Product</th>
                      <th>Alert</th>
                      <th class="numeric">Available</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (
                      s of combinedStockAlerts();
                      track s.productId + (s.productVariantId || '')
                    ) {
                      <tr>
                        <td>
                          <a [routerLink]="['/inventory/items', s.productId]"
                            ><strong>{{ s.productName }}</strong></a
                          >
                          <div class="muted">
                            {{ s.sku }} {{ s.variantLabel ? '· ' + s.variantLabel : '' }}
                          </div>
                        </td>
                        <td>
                          <app-status-badge
                            [label]="s.alertType"
                            [tone]="s.alertType === 'OutOfStock' ? 'danger' : 'warning'"
                          />
                        </td>
                        <td class="numeric">{{ s.maxSingleWarehouseAvailable }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      </div>

      <!-- Recent Activity Row -->
      <div class="two-col-grid">
        @if (operations()?.orders; as opsOrders) {
          <section class="panel">
            <div class="split-header">
              <h2>Recent Orders</h2>
              <a routerLink="/orders" class="small">All orders →</a>
            </div>
            @if (opsOrders.recentOrders.length === 0) {
              <p class="muted">No orders placed yet.</p>
            } @else {
              <div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th class="numeric">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (o of opsOrders.recentOrders.slice(0, 6); track o.id) {
                      <tr>
                        <td>
                          <a [routerLink]="['/orders', o.id]">{{ o.orderNumber }}</a>
                        </td>
                        <td>{{ o.createdAt | date: 'short' }}</td>
                        <td>
                          <app-status-badge [label]="o.status" [tone]="orderTone(o.status)" />
                        </td>
                        <td class="numeric">{{ o.totalAmount | currency: o.currency }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }

        @if (operations()?.catalog || operations()?.customers) {
          <section class="panel">
            @if (operations()?.catalog; as cat) {
              <div class="split-header">
                <h2>Recently Added Products</h2>
                <a routerLink="/products" class="small">Catalog →</a>
              </div>
              @if (cat.recentlyAddedProducts.length === 0) {
                <p class="muted">No products created yet.</p>
              } @else {
                <div class="table-scroll">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th class="numeric">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (p of cat.recentlyAddedProducts.slice(0, 5); track p.id) {
                        <tr>
                          <td>
                            <a [routerLink]="['/products', p.id]"
                              ><strong>{{ p.name }}</strong></a
                            >
                            <div class="muted">{{ p.sku }}</div>
                          </td>
                          <td>{{ p.categoryName || 'Unassigned' }}</td>
                          <td class="numeric">
                            {{ p.discountPrice ?? p.basePrice | currency: storeCurrency() }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
            @if (operations()?.customers; as cust) {
              <hr />
              <div class="split-header">
                <h2>Recently Registered Customers</h2>
                <a routerLink="/customers" class="small">Customers →</a>
              </div>
              @if (cust.recentlyRegistered.length === 0) {
                <p class="muted">No registered customers yet.</p>
              } @else {
                <ul class="stack">
                  @for (c of cust.recentlyRegistered.slice(0, 5); track c.userId) {
                    <li>
                      <a [routerLink]="['/customers', c.userId]"
                        ><strong>{{ c.fullName || c.email }}</strong></a
                      >
                      <span class="muted">
                        · {{ c.email }} ·
                        @if (c.isRegistrationDateUnknown || !c.registeredAtUtc) {
                          Registration date unknown
                        } @else {
                          {{ c.registeredAtUtc | date: 'mediumDate' }}
                        }
                      </span>
                    </li>
                  }
                </ul>
              }
            }
          </section>
        }
      </div>
    }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(DashboardApiService);
  readonly auth = inject(StaffAuthService);

  readonly presets = PRESETS;
  readonly preset = signal<string>('30d');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly loading = signal(true);
  readonly error = signal<ApiFailure | null>(null);
  readonly operations = signal<DashboardOperations | null>(null);
  readonly analytics = signal<DashboardAnalytics | null>(null);

  readonly storeCurrency = computed(
    () => this.analytics()?.storeCurrency ?? this.operations()?.storeCurrency ?? 'USD',
  );

  readonly sectionErrorList = computed(() => {
    const opsErrs = Object.entries(this.operations()?.sectionErrors ?? {}).map(
      ([k, v]) => `${k}: ${v}`,
    );
    const anErrs = Object.entries(this.analytics()?.sectionErrors ?? {}).map(
      ([k, v]) => `${k}: ${v}`,
    );
    return [...opsErrs, ...anErrs];
  });

  readonly revenueDeltaText = computed(() => {
    const rev = this.analytics()?.revenue;
    if (!rev || rev.previousNetReceipts <= 0) return null;
    const pct =
      ((rev.confirmedNetReceipts - rev.previousNetReceipts) / rev.previousNetReceipts) * 100;
    const sign = pct >= 0 ? '+' : '';
    return `${sign}${pct.toFixed(1)}% vs prior period`;
  });

  readonly revenueSeriesBars = computed<readonly BarDatum[]>(() => {
    const series = this.analytics()?.revenue?.dailySeries ?? [];
    const cur = this.storeCurrency();
    return series.slice(-14).map((p) => ({
      label: p.localDate,
      value: Math.max(0, p.netReceipts),
      displayValue: `${cur} ${p.netReceipts.toFixed(2)}`,
    }));
  });

  readonly ordersSeriesBars = computed<readonly BarDatum[]>(() => {
    const series = this.analytics()?.orders?.dailySeries ?? [];
    return series.slice(-14).map((p) => ({
      label: p.localDate,
      value: p.orderCount,
      displayValue: `${p.orderCount} (${p.paidOrderCount} paid)`,
    }));
  });

  readonly categoryBars = computed<readonly BarDatum[]>(() => {
    const cats = this.analytics()?.orders?.topCategories ?? [];
    const cur = this.storeCurrency();
    return cats.slice(0, 6).map((c) => ({
      label: c.categoryName,
      value: c.bookedRevenue,
      displayValue: `${cur} ${c.bookedRevenue.toFixed(2)}`,
    }));
  });

  readonly combinedStockAlerts = computed(() => {
    const inv = this.operations()?.inventoryAlerts;
    if (!inv) return [];
    return [...inv.outOfStockSkus, ...inv.lowStockSkus, ...inv.unmappedSkus].slice(0, 6);
  });

  ngOnInit(): void {
    void this.reloadAll();
  }

  selectPreset(next: string): void {
    this.preset.set(next);
    if (next !== 'custom') {
      void this.loadAnalytics();
    }
  }

  async reloadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [ops, an] = await Promise.all([
        this.api.getOperations(),
        this.api.getAnalytics(this.preset(), this.fromDate(), this.toDate()),
      ]);
      this.operations.set(ops);
      this.analytics.set(an);
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async loadAnalytics(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.analytics.set(
        await this.api.getAnalytics(this.preset(), this.fromDate(), this.toDate()),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  orderTone(status: string): BadgeTone {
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

  formatReason(code: string): string {
    return code.replaceAll('_', ' ');
  }
}
