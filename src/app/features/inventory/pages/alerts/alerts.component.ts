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
import { ConfirmService } from '../../../../shared/confirm.service';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import { InventoryAlertsSummary } from '../../../dashboard/data-access/dashboard-api.service';
import {
  InventoryApiService,
  ReconciliationPreview,
  WarehouseDto,
} from '../../data-access/inventory-api.service';

@Component({
  selector: 'app-inventory-alerts',
  standalone: true,
  imports: [FormsModule, RouterLink, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Stock Alerts & Catalog Reconciliation</h1>
        <p class="muted">
          Distinct SKU-level out-of-stock, low-stock, and unmapped alerts plus idempotent
          Catalog-to-Inventory reconciliation.
        </p>
      </div>
      <button
        type="button"
        class="button secondary small"
        [disabled]="loading()"
        (click)="loadAll()"
      >
        Refresh
      </button>
    </div>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="loadAll()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (alerts(); as a) {
      <section class="kpi-grid">
        <article class="kpi-card" [class.critical]="a.outOfStockSkuCount > 0">
          <span class="kpi-label">Out of Stock SKUs</span>
          <span class="kpi-value">{{ a.outOfStockSkuCount }}</span>
        </article>
        <article class="kpi-card" [class.attention]="a.lowStockSkuCount > 0">
          <span class="kpi-label">Low Stock SKUs</span>
          <span class="kpi-value">{{ a.lowStockSkuCount }}</span>
          <span class="kpi-meta">Default threshold: {{ a.defaultLowStockThreshold }}</span>
        </article>
        <article class="kpi-card" [class.attention]="a.unmappedSkuCount > 0">
          <span class="kpi-label">Unmapped Sellable SKUs</span>
          <span class="kpi-value">{{ a.unmappedSkuCount }}</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Expired Active Reservations</span>
          <span class="kpi-value">{{ a.expiredActiveReservationCount }}</span>
        </article>
      </section>

      <section class="panel">
        <div class="tabs" role="tablist" aria-label="Alert views">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === 'oos'"
            class="tab-btn"
            [class.active]="tab() === 'oos'"
            (click)="tab.set('oos')"
          >
            Out of stock ({{ a.outOfStockSkuCount }})
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === 'low'"
            class="tab-btn"
            [class.active]="tab() === 'low'"
            (click)="tab.set('low')"
          >
            Low stock ({{ a.lowStockSkuCount }})
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === 'unmapped'"
            class="tab-btn"
            [class.active]="tab() === 'unmapped'"
            (click)="tab.set('unmapped')"
          >
            Unmapped ({{ a.unmappedSkuCount }})
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === 'reconcile'"
            class="tab-btn"
            [class.active]="tab() === 'reconcile'"
            (click)="tab.set('reconcile')"
          >
            Catalog reconciliation
          </button>
        </div>

        @if (tab() !== 'reconcile') {
          @if (activeAlerts().length === 0) {
            <p class="muted">No SKUs currently in this alert category.</p>
          } @else {
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU / Variant</th>
                    <th class="numeric">On Hand</th>
                    <th class="numeric">Reserved</th>
                    <th class="numeric">Fulfillable Avail</th>
                    <th class="numeric">Threshold</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of activeAlerts(); track row.productId + (row.productVariantId || '')) {
                    <tr>
                      <td>
                        <strong>{{ row.productName }}</strong>
                      </td>
                      <td>
                        <code>{{ row.sku }}</code>
                        {{ row.variantLabel ? '· ' + row.variantLabel : '' }}
                      </td>
                      <td class="numeric">{{ row.totalOnHand }}</td>
                      <td class="numeric">{{ row.totalReserved }}</td>
                      <td class="numeric">{{ row.maxSingleWarehouseAvailable }}</td>
                      <td class="numeric">{{ row.effectiveThreshold }}</td>
                      <td>
                        <a
                          [routerLink]="['/inventory/items', row.productId]"
                          [queryParams]="
                            row.productVariantId ? { variantId: row.productVariantId } : {}
                          "
                          class="button secondary small"
                        >
                          Replenish
                        </a>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        } @else {
          @if (reconciliation(); as rec) {
            <div class="filter-bar">
              <div class="field">
                <label for="rec-wh">Target active warehouse for opening stock</label>
                <select
                  id="rec-wh"
                  [ngModel]="targetWarehouseId()"
                  (ngModelChange)="targetWarehouseId.set($event); loadReconciliation()"
                >
                  <option value="">Select warehouse…</option>
                  @for (w of warehouses(); track w.id) {
                    <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
                  }
                </select>
              </div>
              @if (canManage()) {
                <button
                  type="button"
                  class="button small"
                  [disabled]="
                    busy() ||
                    !targetWarehouseId() ||
                    (rec.unmappedCount === 0 && rec.discrepancyCount === 0)
                  "
                  (click)="applyReconciliation()"
                >
                  Apply opening reconciliation
                </button>
              }
            </div>
            <p class="muted">
              {{ rec.totalSellableOffers }} active catalog offers · {{ rec.unmappedCount }} unmapped
              · {{ rec.discrepancyCount }} with discrepancies.
            </p>
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product / SKU</th>
                    <th>Status</th>
                    <th class="numeric">Legacy Catalog</th>
                    <th class="numeric">Inventory Avail</th>
                    <th class="numeric">Proposed Opening Δ</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rec.rows; track row.productId + (row.productVariantId || '')) {
                    <tr>
                      <td>
                        <strong>{{ row.productName }}</strong>
                        <div class="muted">
                          <code>{{ row.sku }}</code>
                        </div>
                      </td>
                      <td>
                        <app-status-badge
                          [label]="row.status"
                          [tone]="
                            row.status === 'Aligned'
                              ? 'success'
                              : row.status === 'Unmapped'
                                ? 'danger'
                                : 'warning'
                          "
                        />
                      </td>
                      <td class="numeric">{{ row.legacyCatalogStock }}</td>
                      <td class="numeric">{{ row.inventoryAvailable }}</td>
                      <td class="numeric">
                        <strong>+{{ row.proposedOpeningAdjustment }}</strong>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      </section>
    }
  `,
})
export class AlertsComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly tab = signal<'oos' | 'low' | 'unmapped' | 'reconcile'>('oos');
  readonly alerts = signal<InventoryAlertsSummary | null>(null);
  readonly reconciliation = signal<ReconciliationPreview | null>(null);
  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly targetWarehouseId = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.inventoryManage));
  readonly activeAlerts = computed(() => {
    const a = this.alerts();
    if (!a) return [];
    if (this.tab() === 'oos') return a.outOfStockSkus;
    if (this.tab() === 'low') return a.lowStockSkus;
    return a.unmappedSkus;
  });

  ngOnInit(): void {
    void this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [whRes, alertsRes, recRes] = await Promise.all([
        this.api.listWarehouses(true),
        this.api.getAlertsSummary(),
        this.api.previewReconciliation(),
      ]);
      this.warehouses.set(whRes.items);
      this.alerts.set(alertsRes);
      this.reconciliation.set(recRes);
      if (!this.targetWarehouseId() && (recRes.defaultTargetWarehouseId || whRes.items[0]?.id)) {
        this.targetWarehouseId.set(recRes.defaultTargetWarehouseId ?? whRes.items[0].id);
      }
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async loadReconciliation(): Promise<void> {
    try {
      this.reconciliation.set(
        await this.api.previewReconciliation(this.targetWarehouseId() || undefined),
      );
    } catch (err) {
      this.error.set(describeError(err));
    }
  }

  async applyReconciliation(): Promise<void> {
    const whId = this.targetWarehouseId();
    if (!whId) return;
    const ok = await this.confirm.ask(
      'Apply Catalog-to-Inventory reconciliation?',
      'Creates missing inventory rows and posts idempotent opening stock receipts in the selected warehouse.',
      'Apply reconciliation',
    );
    if (!ok) return;

    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const batchId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : '00000000-0000-4000-8000-000000000001';
      const res = await this.api.applyReconciliation(batchId, whId);
      this.notice.set(
        `Reconciliation applied: ${res.appliedCount} SKU(s) updated, ${res.skippedAlreadyAppliedCount} skipped.`,
      );
      await this.loadAll();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
