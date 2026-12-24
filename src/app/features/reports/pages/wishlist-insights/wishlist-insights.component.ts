import { CurrencyPipe } from '@angular/common';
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
import { BarChartComponent, BarDatum } from '../../../../shared/bar-chart.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import { ReportsApiService, WishlistInsightsReport } from '../../data-access/reports-api.service';

@Component({
  selector: 'app-wishlist-insights',
  standalone: true,
  imports: [
    CurrencyPipe,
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
        <h1>Wishlist Insights</h1>
        <p class="muted">
          Aggregate product demand signals and high-interest conversion opportunities — zero private
          customer PII exposed.
        </p>
      </div>
      <div class="actions">
        @if (canExport()) {
          <button
            type="button"
            class="button secondary small"
            [disabled]="exporting()"
            (click)="exportCsv()"
          >
            {{ exporting() ? 'Exporting…' : 'Export CSV' }}
          </button>
        }
      </div>
    </div>

    <section class="panel">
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
      </div>
      @if (report()?.metadata?.coverageNote; as note) {
        <div class="notice-bar">{{ note }}</div>
      }
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }

    @if (loading() && !report()) {
      <section class="panel"><p class="muted">Loading wishlist insights…</p></section>
    }
    @if (report(); as r) {
      <section class="kpi-grid">
        <article class="kpi-card">
          <span class="kpi-label">Active Wishlist Saves</span>
          <span class="kpi-value">{{ r.totalActiveSaves }}</span>
          <span class="kpi-meta">Across {{ r.distinctWishlistedProducts }} distinct products</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Period Adds</span>
          <span class="kpi-value">+{{ r.periodTotalAdds }}</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Period Removes / Clears</span>
          <span class="kpi-value">-{{ r.periodTotalRemoves }}</span>
        </article>
        <article class="kpi-card attention">
          <span class="kpi-label">Conversion Opportunities</span>
          <span class="kpi-value">{{ r.highWishlistLowSalesOpportunities.length }}</span>
          <span class="kpi-meta">High wishlist saves with low period sales</span>
        </article>
      </section>

      <div class="two-col-grid">
        <section class="panel">
          <h2>Wishlist Activity Trend (Adds per Day)</h2>
          <app-bar-chart
            [items]="trendBars()"
            ariaLabel="Daily wishlist additions"
            emptyMessage="No wishlist activity recorded in this period."
          />
        </section>

        <section class="panel">
          <h2>High-Wishlist / Low-Sales Opportunities</h2>
          @if (r.highWishlistLowSalesOpportunities.length === 0) {
            <p class="muted">No products currently flagged as high-wishlist / low-sales.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th class="numeric">Saves</th>
                    <th class="numeric">Period Sales</th>
                    <th class="numeric">Price</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of r.highWishlistLowSalesOpportunities; track p.productId) {
                    <tr>
                      <td>
                        <a [routerLink]="['/products', p.productId]"
                          ><strong>{{ p.productName }}</strong></a
                        >
                        <div class="muted">{{ p.sku }} · {{ p.categoryName || 'Unassigned' }}</div>
                      </td>
                      <td class="numeric">
                        <app-status-badge [label]="String(p.currentSaveCount)" tone="info" />
                      </td>
                      <td class="numeric">{{ p.periodUnitsSold }}</td>
                      <td class="numeric">{{ p.currentPrice | currency: r.metadata.currency }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </div>

      <section class="panel">
        <h2>Most Wishlisted Products</h2>
        @if (r.mostWishlisted.length === 0) {
          <p class="muted">No products are currently saved to wishlists.</p>
        } @else {
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th class="numeric">Current Saves</th>
                  <th class="numeric">Period Adds</th>
                  <th class="numeric">Period Removes</th>
                  <th class="numeric">Net Δ</th>
                  <th class="numeric">Units Sold</th>
                </tr>
              </thead>
              <tbody>
                @for (p of r.mostWishlisted; track p.productId) {
                  <tr>
                    <td>
                      <strong>{{ p.productName }}</strong>
                      <div class="muted">
                        <code>{{ p.sku }}</code>
                      </div>
                    </td>
                    <td>{{ p.categoryName || 'Unassigned' }}</td>
                    <td class="numeric">
                      <strong>{{ p.currentSaveCount }}</strong>
                    </td>
                    <td class="numeric">+{{ p.periodAdds }}</td>
                    <td class="numeric">-{{ p.periodRemoves }}</td>
                    <td class="numeric">{{ p.netPeriodDelta }}</td>
                    <td class="numeric">{{ p.periodUnitsSold }}</td>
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
export class WishlistInsightsComponent implements OnInit {
  private readonly api = inject(ReportsApiService);
  private readonly auth = inject(StaffAuthService);
  readonly String = String;

  readonly presets = [
    { id: '7d', label: 'Last 7 days' },
    { id: '30d', label: 'Last 30 days' },
    { id: '90d', label: 'Last 90 days' },
  ] as const;

  readonly preset = signal('30d');
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly report = signal<WishlistInsightsReport | null>(null);

  readonly canExport = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.reportsExport));

  readonly trendBars = computed<readonly BarDatum[]>(() => {
    const r = this.report();
    if (!r) return [];
    return r.dailyTrend.slice(-14).map((d) => ({
      label: d.localDate,
      value: d.adds,
      displayValue: `+${d.adds} / -${d.removes}`,
    }));
  });

  ngOnInit(): void {
    void this.load();
  }

  selectPreset(next: string): void {
    this.preset.set(next);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.report.set(await this.api.getReport<WishlistInsightsReport>('wishlist', this.preset()));
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async exportCsv(): Promise<void> {
    this.exporting.set(true);
    try {
      await this.api.downloadCsv('wishlist', this.preset());
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.exporting.set(false);
    }
  }
}
