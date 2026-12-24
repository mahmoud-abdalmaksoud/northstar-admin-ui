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
  InventoryPagedResult,
  StockMovementDto,
  WarehouseDto,
} from '../../data-access/inventory-api.service';

@Component({
  selector: 'app-inventory-movements',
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
        <h1>Inventory Movement Ledger</h1>
        <p class="muted">
          Immutable audit trail of receipts, reservations, fulfillments, adjustments, transfers, and
          returns.
        </p>
      </div>
    </div>

    <section class="panel">
      <form class="filter-bar" (ngSubmit)="apply()">
        <div class="field">
          <label for="mv-wh">Warehouse</label>
          <select
            id="mv-wh"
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
          <label for="mv-type">Movement type</label>
          <select
            id="mv-type"
            name="type"
            [ngModel]="movementType()"
            (ngModelChange)="movementType.set($event)"
          >
            <option value="">All types</option>
            <option value="StockIn">StockIn</option>
            <option value="StockOut">StockOut</option>
            <option value="Adjustment">Adjustment</option>
            <option value="Reservation">Reservation</option>
            <option value="ReservationRelease">ReservationRelease</option>
            <option value="ReservationFulfillment">ReservationFulfillment</option>
            <option value="TransferIn">TransferIn</option>
            <option value="TransferOut">TransferOut</option>
            <option value="Return">Return</option>
            <option value="DamagedStock">DamagedStock</option>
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
        <p class="muted">Loading movements…</p>
      } @else if (!result()?.items?.length) {
        <p class="muted">No inventory movements match these filters.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Occurred</th>
                <th>Product</th>
                <th>Warehouse</th>
                <th>Type</th>
                <th class="numeric">On-Hand Δ</th>
                <th class="numeric">After</th>
                <th>Reason</th>
                <th>Actor</th>
              </tr>
            </thead>
            <tbody>
              @for (m of result()!.items; track m.id) {
                <tr>
                  <td>{{ m.occurredAt | date: 'short' }}</td>
                  <td>
                    <a [routerLink]="['/inventory/items', m.productId]"
                      ><code>{{ m.productId }}</code></a
                    >
                  </td>
                  <td>{{ m.warehouseCode }}</td>
                  <td>
                    <app-status-badge
                      [label]="m.movementType"
                      [tone]="
                        m.onHandDelta > 0 ? 'success' : m.onHandDelta < 0 ? 'warning' : 'info'
                      "
                    />
                  </td>
                  <td class="numeric">
                    {{ m.onHandDelta > 0 ? '+' + m.onHandDelta : m.onHandDelta }}
                  </td>
                  <td class="numeric">{{ m.onHandAfter }} ({{ m.reservedAfter }} res)</td>
                  <td>{{ m.reason }}</td>
                  <td>
                    <code>{{ m.actorId }}</code>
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
export class MovementsComponent implements OnInit {
  private readonly api = inject(InventoryApiService);

  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly warehouseId = signal('');
  readonly movementType = signal('');
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly result = signal<InventoryPagedResult<StockMovementDto> | null>(null);

  ngOnInit(): void {
    void this.api
      .listWarehouses()
      .then((r) => this.warehouses.set(r.items))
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
      this.result.set(
        await this.api.listMovements({
          page: this.page(),
          pageSize: 25,
          warehouseId: this.warehouseId() || undefined,
          movementType: this.movementType() || undefined,
        }),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }
}
