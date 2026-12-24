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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ADMIN_PERMISSIONS, AdminPermission } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { BarChartComponent, BarDatum } from '../../../../shared/bar-chart.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  CategoriesReport,
  CustomersReport,
  InventoryReport,
  OrdersReport,
  ProductsReport,
  RefundsReport,
  ReportMetadata,
  ReportsApiService,
  SalesReport,
} from '../../data-access/reports-api.service';

interface ReportTab {
  key: 'sales' | 'orders' | 'products' | 'categories' | 'inventory' | 'customers' | 'refunds';
  label: string;
  permission: AdminPermission;
}

const REPORT_TABS: readonly ReportTab[] = [
  { key: 'sales', label: 'Sales & Revenue', permission: ADMIN_PERMISSIONS.reportsSalesRead },
  { key: 'orders', label: 'Orders', permission: ADMIN_PERMISSIONS.reportsOrdersRead },
  {
    key: 'products',
    label: 'Product Performance',
    permission: ADMIN_PERMISSIONS.reportsCatalogRead,
  },
  {
    key: 'categories',
    label: 'Category Performance',
    permission: ADMIN_PERMISSIONS.reportsCatalogRead,
  },
  { key: 'inventory', label: 'Inventory', permission: ADMIN_PERMISSIONS.reportsInventoryRead },
  {
    key: 'customers',
    label: 'Customer Purchasing',
    permission: ADMIN_PERMISSIONS.reportsCustomersRead,
  },
  {
    key: 'refunds',
    label: 'Refunds & Exceptions',
    permission: ADMIN_PERMISSIONS.reportsRefundsRead,
  },
];

@Component({
  selector: 'app-reports-hub',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    BarChartComponent,
    StatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Business Reports & Analytics</h1>
        <p class="muted">
          Permission-scoped financial, operational, catalog, and customer reports backed by real SQL
          aggregations.
        </p>
      </div>
      <div class="actions">
        @if (canExport() && activeTab()) {
          <button
            type="button"
            class="button secondary small"
            [disabled]="exporting()"
            (click)="exportCsv()"
          >
            {{ exporting() ? 'Exporting…' : 'Export CSV' }}
          </button>
        }
        @if (canWishlist()) {
          <a routerLink="/reports/wishlist" class="button secondary small">Wishlist insights →</a>
        }
      </div>
    </div>

    <section class="panel">
      <div class="tabs" role="tablist" aria-label="Business report views">
        @for (t of visibleTabs(); track t.key) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === t.key"
            class="tab-btn"
            [class.active]="activeTab() === t.key"
            (click)="selectTab(t.key)"
          >
            {{ t.label }}
          </button>
        }
      </div>

      <div class="filter-bar">
        <div class="preset-group">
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
            <label for="rep-from">From</label>
            <input
              id="rep-from"
              type="date"
              [ngModel]="fromDate()"
              (ngModelChange)="fromDate.set($event)"
            />
          </div>
          <div class="field">
            <label for="rep-to">To</label>
            <input
              id="rep-to"
              type="date"
              [ngModel]="toDate()"
              (ngModelChange)="toDate.set($event)"
            />
          </div>
          <button
            type="button"
            class="button small"
            [disabled]="!fromDate() || !toDate()"
            (click)="load()"
          >
            Apply
          </button>
        }
      </div>

      @if (activeMeta(); as m) {
        <div class="notice-bar">
          Window: <strong>{{ m.fromLocalDate }}</strong> → <strong>{{ m.toLocalDate }}</strong> ({{
            m.timeZoneId
          }}
          · {{ m.currency }}).
          @if (m.coverageNote) {
            {{ m.coverageNote }}
          }
        </div>
      }
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }

    @if (loading()) {
      <section class="panel"><p class="muted">Calculating report…</p></section>
    } @else {
      <!-- SALES -->
      @if (activeTab() === 'sales' && salesReport(); as r) {
        <section class="kpi-grid">
          <article class="kpi-card">
            <span class="kpi-label">Confirmed Gross Receipts</span>
            <span class="kpi-value">{{
              r.revenue.confirmedGrossReceipts | currency: r.metadata.currency
            }}</span>
            <span class="kpi-meta">{{ r.revenue.confirmedCaptureCount }} captures</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Confirmed Refunds</span>
            <span class="kpi-value">{{
              r.revenue.confirmedRefunds | currency: r.metadata.currency
            }}</span>
            <span class="kpi-meta">{{ r.revenue.confirmedRefundCount }} refund(s)</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Confirmed Net Receipts</span>
            <span class="kpi-value">{{
              r.revenue.confirmedNetReceipts | currency: r.metadata.currency
            }}</span>
            <span class="kpi-meta"
              >Prior period:
              {{ r.revenue.previousNetReceipts | currency: r.metadata.currency }}</span
            >
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Average Order Value</span>
            <span class="kpi-value">{{
              r.revenue.confirmedAov | currency: r.metadata.currency
            }}</span>
          </article>
        </section>
        <section class="panel">
          <h2>Daily Confirmed Net Revenue</h2>
          <app-bar-chart [items]="salesBars()" ariaLabel="Sales daily net revenue" />
        </section>
      }

      <!-- ORDERS -->
      @if (activeTab() === 'orders' && ordersReport(); as r) {
        <section class="kpi-grid">
          <article class="kpi-card">
            <span class="kpi-label">Total Orders</span
            ><span class="kpi-value">{{ r.orders.totalOrders }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Paid / Fulfilled</span
            ><span class="kpi-value">{{ r.orders.paidOrFulfilledOrders }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Pending</span
            ><span class="kpi-value">{{ r.orders.pendingOrders }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Cancelled / Refunded</span
            ><span class="kpi-value"
              >{{ r.orders.cancelledOrders }} / {{ r.orders.refundedOrders }}</span
            >
          </article>
        </section>
        <section class="panel">
          <h2>Daily Order Volume</h2>
          <app-bar-chart
            [items]="ordersBars()"
            [secondaryTone]="true"
            ariaLabel="Daily order counts"
          />
        </section>
      }

      <!-- PRODUCTS -->
      @if (activeTab() === 'products' && productsReport(); as r) {
        <section class="panel">
          <h2>Top Performing Products</h2>
          @if (r.topProducts.length === 0) {
            <p class="muted">No paid product sales in this window.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Category</th>
                    <th class="numeric">Units Sold</th>
                    <th class="numeric">Orders</th>
                    <th class="numeric">Booked Revenue</th>
                    <th class="numeric">Prior Period Units</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of r.topProducts; track p.productId) {
                    <tr>
                      <td>
                        <strong>{{ p.productName }}</strong>
                      </td>
                      <td>
                        <code>{{ p.sku }}</code>
                      </td>
                      <td>{{ p.categoryName }}</td>
                      <td class="numeric">{{ p.unitsSold }}</td>
                      <td class="numeric">{{ p.orderCount }}</td>
                      <td class="numeric">
                        <strong>{{ p.bookedRevenue | currency: r.metadata.currency }}</strong>
                      </td>
                      <td class="numeric">{{ p.previousUnitsSold }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }

      <!-- CATEGORIES -->
      @if (activeTab() === 'categories' && categoriesReport(); as r) {
        <section class="panel">
          <h2>Category Performance (Checkout-Time Snapshots)</h2>
          @if (r.categories.length === 0) {
            <p class="muted">No paid category sales in this window.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th class="numeric">Units Sold</th>
                    <th class="numeric">Orders</th>
                    <th class="numeric">Booked Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of r.categories; track c.categoryName + (c.categoryId || '')) {
                    <tr>
                      <td>
                        <strong>{{ c.categoryName }}</strong>
                        @if (c.isUnknownCategory) {
                          <app-status-badge label="Fallback" tone="warning" />
                        }
                      </td>
                      <td class="numeric">{{ c.unitsSold }}</td>
                      <td class="numeric">{{ c.orderCount }}</td>
                      <td class="numeric">
                        <strong>{{ c.bookedRevenue | currency: r.metadata.currency }}</strong>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }

      <!-- INVENTORY -->
      @if (activeTab() === 'inventory' && inventoryReport(); as r) {
        <section class="kpi-grid">
          <article class="kpi-card">
            <span class="kpi-label">Active Warehouses</span
            ><span class="kpi-value">{{ r.summary.activeWarehouseCount }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Total On Hand</span
            ><span class="kpi-value">{{ r.summary.totalOnHand }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Reserved / Available</span
            ><span class="kpi-value"
              >{{ r.summary.totalReserved }} / {{ r.summary.totalAvailable }}</span
            >
          </article>
          <article class="kpi-card">
            <span class="kpi-label">OOS / Low / Unmapped</span
            ><span class="kpi-value"
              >{{ r.summary.outOfStockSkuCount }} / {{ r.summary.lowStockSkuCount }} /
              {{ r.summary.unmappedSkuCount }}</span
            >
          </article>
        </section>
        <section class="panel">
          <h2>Inventory Movement Summary (Window)</h2>
          @if (r.summary.movementSummary.length === 0) {
            <p class="muted">No inventory movements in this reporting period.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Movement Type</th>
                    <th class="numeric">Count</th>
                    <th class="numeric">Total Qty</th>
                    <th class="numeric">Net On-Hand Δ</th>
                  </tr>
                </thead>
                <tbody>
                  @for (m of r.summary.movementSummary; track m.movementType) {
                    <tr>
                      <td>
                        <strong>{{ m.movementType }}</strong>
                      </td>
                      <td class="numeric">{{ m.movementCount }}</td>
                      <td class="numeric">{{ m.totalQuantity }}</td>
                      <td class="numeric">{{ m.netOnHandDelta }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }

      <!-- CUSTOMERS -->
      @if (activeTab() === 'customers' && customersReport(); as r) {
        <section class="kpi-grid">
          <article class="kpi-card">
            <span class="kpi-label">Total Customers</span
            ><span class="kpi-value">{{ r.summary.totalCustomers }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">New in Period</span
            ><span class="kpi-value">{{ r.summary.registeredInPeriod }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Active / Suspended</span
            ><span class="kpi-value"
              >{{ r.summary.activeCustomers }} / {{ r.summary.suspendedCustomers }}</span
            >
          </article>
        </section>
        <section class="panel">
          <h2>Top Purchasing Customers</h2>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Status</th>
                  <th class="numeric">Orders</th>
                  <th class="numeric">Confirmed Net Spend</th>
                </tr>
              </thead>
              <tbody>
                @for (c of r.topCustomers; track c.userId) {
                  <tr>
                    <td>
                      <strong>{{ c.fullName || c.email }}</strong>
                      <div class="muted">{{ c.email }}</div>
                    </td>
                    <td>
                      <app-status-badge
                        [label]="c.status"
                        [tone]="c.status === 'Active' ? 'success' : 'danger'"
                      />
                    </td>
                    <td class="numeric">{{ c.orderCount }}</td>
                    <td class="numeric">
                      <strong>{{ c.confirmedNetSpend | currency: r.metadata.currency }}</strong>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      <!-- REFUNDS -->
      @if (activeTab() === 'refunds' && refundsReport(); as r) {
        <section class="kpi-grid">
          <article class="kpi-card">
            <span class="kpi-label">Total Refunded</span
            ><span class="kpi-value">{{
              r.totalRefundedAmount | currency: r.metadata.currency
            }}</span>
          </article>
          <article class="kpi-card">
            <span class="kpi-label">Refund Transactions</span
            ><span class="kpi-value">{{ r.refundCount }}</span
            ><span class="kpi-meta"
              >{{ r.partialRefundCount }} partial · {{ r.externalRefundCount }} external</span
            >
          </article>
          <article class="kpi-card" [class.critical]="r.exceptions.totalExceptions > 0">
            <span class="kpi-label">Payment Exceptions</span
            ><span class="kpi-value">{{ r.exceptions.totalExceptions }}</span
            ><span class="kpi-meta">{{ r.exceptions.reconciliationStatus }}</span>
          </article>
        </section>
        <div class="two-col-grid">
          <section class="panel">
            <h2>Confirmed Refunds Ledger</h2>
            @if (r.transactions.length === 0) {
              <p class="muted">No confirmed refunds in this window.</p>
            } @else {
              <div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Occurred</th>
                      <th>Reference</th>
                      <th>Flags</th>
                      <th class="numeric">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (tx of r.transactions; track tx.id) {
                      <tr>
                        <td>{{ tx.providerOccurredAtUtc | date: 'short' }}</td>
                        <td>
                          <code>{{ tx.providerTransactionId }}</code>
                          <div class="muted">{{ tx.reason || '—' }}</div>
                        </td>
                        <td>
                          <div class="chip-row">
                            @if (tx.isPartialRefund) {
                              <app-status-badge label="Partial" tone="warning" />
                            }
                            @if (tx.isExternallyInitiated) {
                              <app-status-badge label="External" tone="info" />
                            }
                          </div>
                        </td>
                        <td class="numeric">
                          <strong>{{ tx.amount | currency: tx.currency }}</strong>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
          <section class="panel">
            <h2>Payment Exceptions</h2>
            @if (r.exceptions.items.length === 0) {
              <p class="muted">No open payment or reconciliation exceptions.</p>
            } @else {
              <ul class="stack">
                @for (ex of r.exceptions.items; track ex.referenceId + ex.occurredAtUtc) {
                  <li class="card-subtle">
                    <app-status-badge [label]="ex.kind" tone="danger" />
                    <strong>{{ ex.summary }}</strong>
                    <div class="muted">
                      <code>{{ ex.referenceId }}</code> · {{ ex.occurredAtUtc | date: 'short' }}
                    </div>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    }
  `,
})
export class ReportsHubComponent implements OnInit {
  private readonly api = inject(ReportsApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly presets = [
    { id: 'today', label: 'Today' },
    { id: '7d', label: 'Last 7 days' },
    { id: '30d', label: 'Last 30 days' },
    { id: '90d', label: 'Last 90 days' },
    { id: 'custom', label: 'Custom' },
  ] as const;

  readonly visibleTabs = computed(() =>
    REPORT_TABS.filter((t) => this.auth.hasPermission(t.permission)),
  );
  readonly canExport = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.reportsExport));
  readonly canWishlist = computed(() =>
    this.auth.hasPermission(ADMIN_PERMISSIONS.reportsWishlistRead),
  );

  readonly activeTab = signal<ReportTab['key'] | null>(null);
  readonly preset = signal('30d');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<ApiFailure | null>(null);

  readonly salesReport = signal<SalesReport | null>(null);
  readonly ordersReport = signal<OrdersReport | null>(null);
  readonly productsReport = signal<ProductsReport | null>(null);
  readonly categoriesReport = signal<CategoriesReport | null>(null);
  readonly inventoryReport = signal<InventoryReport | null>(null);
  readonly customersReport = signal<CustomersReport | null>(null);
  readonly refundsReport = signal<RefundsReport | null>(null);

  readonly activeMeta = computed<ReportMetadata | null>(() => {
    switch (this.activeTab()) {
      case 'sales':
        return this.salesReport()?.metadata ?? null;
      case 'orders':
        return this.ordersReport()?.metadata ?? null;
      case 'products':
        return this.productsReport()?.metadata ?? null;
      case 'categories':
        return this.categoriesReport()?.metadata ?? null;
      case 'inventory':
        return this.inventoryReport()?.metadata ?? null;
      case 'customers':
        return this.customersReport()?.metadata ?? null;
      case 'refunds':
        return this.refundsReport()?.metadata ?? null;
      default:
        return null;
    }
  });

  readonly salesBars = computed<readonly BarDatum[]>(() => {
    const r = this.salesReport();
    if (!r) return [];
    return r.revenue.dailySeries.slice(-14).map((d) => ({
      label: d.localDate,
      value: Math.max(0, d.netReceipts),
      displayValue: `${r.metadata.currency} ${d.netReceipts.toFixed(2)}`,
    }));
  });

  readonly ordersBars = computed<readonly BarDatum[]>(() => {
    const r = this.ordersReport();
    if (!r) return [];
    return r.orders.dailySeries.slice(-14).map((d) => ({
      label: d.localDate,
      value: d.orderCount,
      displayValue: `${d.orderCount} (${d.paidOrderCount} paid)`,
    }));
  });

  ngOnInit(): void {
    const tabs = this.visibleTabs();
    const param = this.route.snapshot.paramMap.get('report');
    const requested = tabs.find((t) => t.key === param);
    this.activeTab.set(requested?.key ?? tabs[0]?.key ?? null);
    if (this.activeTab()) {
      void this.load();
    }
  }

  selectTab(key: ReportTab['key']): void {
    this.activeTab.set(key);
    void this.router.navigate(['/reports', key], { replaceUrl: true });
    void this.load();
  }

  selectPreset(next: string): void {
    this.preset.set(next);
    if (next !== 'custom') {
      void this.load();
    }
  }

  async load(): Promise<void> {
    const key = this.activeTab();
    if (!key) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await this.api.getReport<unknown>(
        key,
        this.preset(),
        this.fromDate(),
        this.toDate(),
      );
      switch (key) {
        case 'sales':
          this.salesReport.set(data as SalesReport);
          break;
        case 'orders':
          this.ordersReport.set(data as OrdersReport);
          break;
        case 'products':
          this.productsReport.set(data as ProductsReport);
          break;
        case 'categories':
          this.categoriesReport.set(data as CategoriesReport);
          break;
        case 'inventory':
          this.inventoryReport.set(data as InventoryReport);
          break;
        case 'customers':
          this.customersReport.set(data as CustomersReport);
          break;
        case 'refunds':
          this.refundsReport.set(data as RefundsReport);
          break;
      }
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async exportCsv(): Promise<void> {
    const key = this.activeTab();
    if (!key) return;
    this.exporting.set(true);
    this.error.set(null);
    try {
      await this.api.downloadCsv(key, this.preset(), this.fromDate(), this.toDate());
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.exporting.set(false);
    }
  }
}
