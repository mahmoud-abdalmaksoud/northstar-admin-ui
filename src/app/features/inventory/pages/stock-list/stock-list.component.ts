import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { PaginationComponent } from '../../../../shared/pagination.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  InventoryApiService,
  InventoryItemDto,
  InventoryPagedResult,
  WarehouseDto,
} from '../../data-access/inventory-api.service';

@Component({
  selector: 'app-stock-list',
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
        <h1>Inventory Stock Levels</h1>
        <p class="muted">
          Authoritative warehouse stock balances, active reservations, and available-to-sell counts.
        </p>
      </div>
      <div class="actions">
        <a routerLink="/inventory/alerts" class="button secondary small"
          >Stock alerts & reconciliation</a
        >
        <a routerLink="/inventory/warehouses" class="button secondary small">Warehouses</a>
        <a routerLink="/inventory/movements" class="button secondary small">Movements</a>
      </div>
    </div>

    <section class="panel">
      <form class="filter-bar" (ngSubmit)="apply()">
        <div class="field">
          <label for="inv-wh">Warehouse</label>
          <select
            id="inv-wh"
            name="wh"
            [ngModel]="warehouseId()"
            (ngModelChange)="warehouseId.set($event)"
          >
            <option value="">All warehouses</option>
            @for (w of warehouses(); track w.id) {
              <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
            }
          </select>
        </div>
        <div class="field">
          <label for="inv-pid">Product ID</label>
          <input
            id="inv-pid"
            name="pid"
            type="text"
            placeholder="Optional product GUID"
            [ngModel]="productId()"
            (ngModelChange)="productId.set($event)"
          />
        </div>
        <div class="field">
          <label for="inv-avail">Availability</label>
          <select
            id="inv-avail"
            name="avail"
            [ngModel]="availability()"
            (ngModelChange)="availability.set($event)"
          >
            <option value="all">All</option>
            <option value="in">In stock only</option>
            <option value="out">Out of stock only</option>
          </select>
        </div>
        <div class="field">
          <label for="inv-sort">Sort by</label>
          <select id="inv-sort" name="sort" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
            <option value="UpdatedAt">Recently updated</option>
            <option value="AvailableQuantity">Available quantity</option>
            <option value="OnHandQuantity">On hand quantity</option>
            <option value="ReservedQuantity">Reserved quantity</option>
          </select>
        </div>
        <button type="submit" class="button small" [disabled]="loading()">Filter</button>
      </form>
    </section>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }

    <section class="panel">
      @if (loading() && !result()) {
        <p class="muted">Loading inventory items…</p>
      } @else if (!result()?.items?.length) {
        <p class="muted">
          No inventory balances found. Use Stock Alerts → Reconciliation or open a product to
          receive opening stock.
        </p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Product / Variant</th>
                <th>Warehouse</th>
                <th class="numeric">On Hand</th>
                <th class="numeric">Reserved</th>
                <th class="numeric">Available</th>
                <th class="numeric">Threshold</th>
                <th>Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (item of result()!.items; track item.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/inventory/items', item.productId]"
                      ><code>{{ item.productId }}</code></a
                    >
                    @if (item.productVariantId) {
                      <div class="muted">
                        Variant: <code>{{ item.productVariantId }}</code>
                      </div>
                    }
                  </td>
                  <td>
                    <strong>{{ item.warehouseCode }}</strong>
                    <div class="muted">{{ item.warehouseName }}</div>
                  </td>
                  <td class="numeric">{{ item.onHandQuantity }}</td>
                  <td class="numeric">{{ item.reservedQuantity }}</td>
                  <td class="numeric">
                    <app-status-badge
                      [label]="String(item.availableQuantity)"
                      [tone]="
                        item.availableQuantity === 0
                          ? 'danger'
                          : item.availableQuantity <= (item.lowStockThreshold ?? 10)
                            ? 'warning'
                            : 'success'
                      "
                    />
                  </td>
                  <td class="numeric">{{ item.lowStockThreshold ?? 'Default' }}</td>
                  <td>{{ item.updatedAt || item.createdAt | date: 'short' }}</td>
                  <td>
                    <a
                      [routerLink]="['/inventory/items', item.productId]"
                      class="button secondary small"
                      >Manage</a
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
export class StockListComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  readonly String = String;

  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly warehouseId = signal('');
  readonly productId = signal('');
  readonly availability = signal<'all' | 'in' | 'out'>('all');
  readonly sort = signal('UpdatedAt');
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly result = signal<InventoryPagedResult<InventoryItemDto> | null>(null);

  ngOnInit(): void {
    void this.api
      .listWarehouses()
      .then((res) => this.warehouses.set(res.items))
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

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const inStockOnly =
        this.availability() === 'in' ? true : this.availability() === 'out' ? false : null;
      this.result.set(
        await this.api.listItems({
          page: this.page(),
          pageSize: 20,
          warehouseId: this.warehouseId() || undefined,
          productId: this.productId().trim() || undefined,
          inStockOnly,
          sort: this.sort(),
          descending: true,
        }),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }
}
