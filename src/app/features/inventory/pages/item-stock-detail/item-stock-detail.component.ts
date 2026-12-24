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
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  InventoryApiService,
  ProductInventoryDto,
  StockMovementDto,
  WarehouseDto,
} from '../../data-access/inventory-api.service';

@Component({
  selector: 'app-item-stock-detail',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a routerLink="/inventory">← Back to stock levels</a></p>

    <div class="split-header">
      <div>
        <h1>Product Stock Management</h1>
        <p class="muted">
          Product ID: <code>{{ productId() }}</code>
          @if (variantId()) {
            · Variant: <code>{{ variantId() }}</code>
          }
          · <a [routerLink]="['/products', productId()]">View in catalog →</a>
        </p>
      </div>
    </div>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (stock(); as s) {
      <section class="kpi-grid">
        <article class="kpi-card">
          <span class="kpi-label">Total On Hand</span>
          <span class="kpi-value">{{ s.totalOnHand }}</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Reserved</span>
          <span class="kpi-value">{{ s.totalReserved }}</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Total Available</span>
          <span class="kpi-value">{{ s.totalAvailable }}</span>
        </article>
      </section>

      <section class="panel">
        <h2>Balances by Warehouse</h2>
        @if (s.warehouseStocks.length === 0) {
          <p class="muted">
            No warehouse stock rows yet. Receive stock below to initialize this SKU in a warehouse.
          </p>
        } @else {
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Warehouse</th>
                  <th>Variant</th>
                  <th class="numeric">On Hand</th>
                  <th class="numeric">Reserved</th>
                  <th class="numeric">Available</th>
                  <th class="numeric">Threshold</th>
                </tr>
              </thead>
              <tbody>
                @for (row of s.warehouseStocks; track row.id) {
                  <tr>
                    <td>
                      <strong>{{ row.warehouseCode }}</strong> — {{ row.warehouseName }}
                    </td>
                    <td>
                      <code>{{ row.productVariantId || 'Base product' }}</code>
                    </td>
                    <td class="numeric">{{ row.onHandQuantity }}</td>
                    <td class="numeric">{{ row.reservedQuantity }}</td>
                    <td class="numeric">
                      <app-status-badge
                        [label]="String(row.availableQuantity)"
                        [tone]="row.availableQuantity === 0 ? 'danger' : 'success'"
                      />
                    </td>
                    <td class="numeric">{{ row.lowStockThreshold ?? 'Default' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }

    @if (canManage()) {
      <section class="panel">
        <h2>Stock Operations (Idempotent & Audited)</h2>
        <div class="tabs" role="tablist" aria-label="Stock operations">
          @for (op of ops; track op.id) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeOp() === op.id"
              class="tab-btn"
              [class.active]="activeOp() === op.id"
              (click)="activeOp.set(op.id)"
            >
              {{ op.label }}
            </button>
          }
        </div>

        <form class="stack" (ngSubmit)="submitOperation()">
          <div class="inline-form">
            <div class="field">
              <label for="op-var">Variant ID (optional)</label>
              <input
                id="op-var"
                name="variantId"
                type="text"
                placeholder="Leave blank for variant-less SKU"
                [ngModel]="opVariantId()"
                (ngModelChange)="opVariantId.set($event)"
              />
            </div>

            @if (activeOp() === 'transfer') {
              <div class="field">
                <label for="op-src">Source warehouse</label>
                <select
                  id="op-src"
                  name="srcWh"
                  required
                  [ngModel]="opWarehouseId()"
                  (ngModelChange)="opWarehouseId.set($event)"
                >
                  <option value="">Select source…</option>
                  @for (w of warehouses(); track w.id) {
                    <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
                  }
                </select>
              </div>
              <div class="field">
                <label for="op-dst">Destination warehouse</label>
                <select
                  id="op-dst"
                  name="dstWh"
                  required
                  [ngModel]="opDestWarehouseId()"
                  (ngModelChange)="opDestWarehouseId.set($event)"
                >
                  <option value="">Select destination…</option>
                  @for (w of warehouses(); track w.id) {
                    <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
                  }
                </select>
              </div>
            } @else {
              <div class="field">
                <label for="op-wh">Warehouse</label>
                <select
                  id="op-wh"
                  name="wh"
                  required
                  [ngModel]="opWarehouseId()"
                  (ngModelChange)="opWarehouseId.set($event)"
                >
                  <option value="">Select warehouse…</option>
                  @for (w of warehouses(); track w.id) {
                    <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
                  }
                </select>
              </div>
            }

            @if (activeOp() === 'threshold') {
              <div class="field">
                <label for="op-thr">Low-stock threshold (blank for default)</label>
                <input
                  id="op-thr"
                  name="thr"
                  type="number"
                  min="0"
                  [ngModel]="opThreshold()"
                  (ngModelChange)="opThreshold.set($event)"
                />
              </div>
            } @else if (activeOp() === 'adjust') {
              <div class="field">
                <label for="op-delta">Quantity delta (+/- non-zero)</label>
                <input
                  id="op-delta"
                  name="delta"
                  type="number"
                  required
                  [ngModel]="opQuantity()"
                  (ngModelChange)="opQuantity.set(+$event)"
                />
              </div>
            } @else {
              <div class="field">
                <label for="op-qty">Quantity</label>
                <input
                  id="op-qty"
                  name="qty"
                  type="number"
                  min="1"
                  required
                  [ngModel]="opQuantity()"
                  (ngModelChange)="opQuantity.set(+$event)"
                />
              </div>
            }

            @if (activeOp() === 'decrease') {
              <div class="field">
                <label for="op-dectype">Deduction type</label>
                <select
                  id="op-dectype"
                  name="decType"
                  [ngModel]="opDecreaseType()"
                  (ngModelChange)="opDecreaseType.set($event)"
                >
                  <option value="DamagedStock">Damaged stock</option>
                  <option value="StockOut">Manual stock out</option>
                </select>
              </div>
            }

            @if (activeOp() !== 'threshold') {
              <div class="field">
                <label for="op-reason">Audit reason (required)</label>
                <input
                  id="op-reason"
                  name="reason"
                  type="text"
                  required
                  placeholder="PO #, cycle count, transfer note…"
                  [ngModel]="opReason()"
                  (ngModelChange)="opReason.set($event)"
                />
              </div>
            }
          </div>

          <div class="actions">
            <button type="submit" class="button small" [disabled]="busy() || !opWarehouseId()">
              Apply {{ activeOp() }}
            </button>
          </div>
        </form>
      </section>
    }

    <section class="panel">
      <h2>Recent Stock Movements</h2>
      @if (movements().length === 0) {
        <p class="muted">No stock movements recorded for this product.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Occurred</th>
                <th>Type</th>
                <th>Warehouse</th>
                <th class="numeric">Delta</th>
                <th class="numeric">After (On Hand / Res)</th>
                <th>Reason</th>
                <th>Actor</th>
              </tr>
            </thead>
            <tbody>
              @for (m of movements(); track m.id) {
                <tr>
                  <td>{{ m.occurredAt | date: 'short' }}</td>
                  <td>
                    <app-status-badge
                      [label]="m.movementType"
                      [tone]="m.onHandDelta >= 0 ? 'success' : 'warning'"
                    />
                  </td>
                  <td>{{ m.warehouseCode }}</td>
                  <td class="numeric">
                    {{ m.onHandDelta >= 0 ? '+' + m.onHandDelta : m.onHandDelta }}
                  </td>
                  <td class="numeric">{{ m.onHandAfter }} / {{ m.reservedAfter }}</td>
                  <td>{{ m.reason }}</td>
                  <td>
                    <code>{{ m.actorId }}</code>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class ItemStockDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(InventoryApiService);
  private readonly auth = inject(StaffAuthService);
  readonly String = String;

  readonly ops = [
    { id: 'receive', label: 'Receive stock' },
    { id: 'adjust', label: 'Cycle-count adjust' },
    { id: 'decrease', label: 'Decrease / damage' },
    { id: 'transfer', label: 'Transfer warehouses' },
    { id: 'threshold', label: 'Low-stock threshold' },
  ] as const;

  readonly productId = signal('');
  readonly variantId = signal<string | null>(null);
  readonly stock = signal<ProductInventoryDto | null>(null);
  readonly movements = signal<readonly StockMovementDto[]>([]);
  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = signal(false);

  readonly activeOp = signal<'receive' | 'adjust' | 'decrease' | 'transfer' | 'threshold'>(
    'receive',
  );
  readonly opVariantId = signal('');
  readonly opWarehouseId = signal('');
  readonly opDestWarehouseId = signal('');
  readonly opQuantity = signal(1);
  readonly opDecreaseType = signal<'StockOut' | 'DamagedStock'>('DamagedStock');
  readonly opThreshold = signal<string | number>('');
  readonly opReason = signal('');

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.inventoryManage));

  ngOnInit(): void {
    this.productId.set(this.route.snapshot.paramMap.get('productId') ?? '');
    const v = this.route.snapshot.queryParamMap.get('variantId');
    this.variantId.set(v);
    if (v) this.opVariantId.set(v);
    void this.api.listWarehouses(true).then((r) => {
      this.warehouses.set(r.items);
      if (r.items.length) this.opWarehouseId.set(r.items[0].id);
    });
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [s, m] = await Promise.all([
        this.api.getByProduct(this.productId(), this.variantId()),
        this.api.listMovements({ productId: this.productId(), page: 1, pageSize: 25 }),
      ]);
      this.stock.set(s);
      this.movements.set(m.items);
    } catch (err) {
      this.error.set(describeError(err));
    }
  }

  async submitOperation(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    const pid = this.productId();
    const vid = this.opVariantId().trim() || null;
    try {
      switch (this.activeOp()) {
        case 'receive':
          await this.api.receiveStock({
            productId: pid,
            productVariantId: vid,
            warehouseId: this.opWarehouseId(),
            quantity: this.opQuantity(),
            reason: this.opReason().trim(),
          });
          this.notice.set('Stock received.');
          break;
        case 'adjust':
          await this.api.adjustStock({
            productId: pid,
            productVariantId: vid,
            warehouseId: this.opWarehouseId(),
            quantityDelta: this.opQuantity(),
            reason: this.opReason().trim(),
          });
          this.notice.set('Stock adjusted.');
          break;
        case 'decrease':
          await this.api.decreaseStock({
            productId: pid,
            productVariantId: vid,
            warehouseId: this.opWarehouseId(),
            quantity: this.opQuantity(),
            movementType: this.opDecreaseType(),
            reason: this.opReason().trim(),
          });
          this.notice.set('Stock deduction recorded.');
          break;
        case 'transfer':
          await this.api.transferStock({
            productId: pid,
            productVariantId: vid,
            sourceWarehouseId: this.opWarehouseId(),
            destinationWarehouseId: this.opDestWarehouseId(),
            quantity: this.opQuantity(),
            reason: this.opReason().trim(),
          });
          this.notice.set('Inter-warehouse stock transfer completed.');
          break;
        case 'threshold':
          await this.api.setThreshold({
            productId: pid,
            productVariantId: vid,
            warehouseId: this.opWarehouseId(),
            lowStockThreshold:
              this.opThreshold() === '' || this.opThreshold() === null
                ? null
                : Number(this.opThreshold()),
          });
          this.notice.set('Low-stock threshold updated.');
          break;
      }
      this.opReason.set('');
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
