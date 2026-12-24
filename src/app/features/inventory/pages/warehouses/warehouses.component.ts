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
import { ADMIN_PERMISSIONS } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ConfirmService } from '../../../../shared/confirm.service';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import { InventoryApiService, WarehouseDto } from '../../data-access/inventory-api.service';

@Component({
  selector: 'app-warehouses',
  standalone: true,
  imports: [DatePipe, FormsModule, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Warehouses</h1>
        <p class="muted">
          Fulfillment locations that hold sellable inventory and fulfill customer orders.
        </p>
      </div>
      @if (canManage()) {
        <button type="button" class="button small" (click)="startCreate()">+ New warehouse</button>
      }
    </div>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (editorOpen() && canManage()) {
      <section class="panel">
        <h2>{{ editingId() ? 'Edit Warehouse' : 'Create Warehouse' }}</h2>
        <form class="stack" (ngSubmit)="save()">
          <div class="inline-form">
            @if (!editingId()) {
              <div class="field">
                <label for="wh-code">Code</label>
                <input
                  id="wh-code"
                  name="code"
                  type="text"
                  required
                  placeholder="WH-EAST"
                  [ngModel]="code()"
                  (ngModelChange)="code.set($event)"
                />
              </div>
            }
            <div class="field">
              <label for="wh-name">Name</label>
              <input
                id="wh-name"
                name="name"
                type="text"
                required
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
              />
            </div>
            <div class="field">
              <label for="wh-addr">Address line</label>
              <input
                id="wh-addr"
                name="addr"
                type="text"
                required
                [ngModel]="addressLine()"
                (ngModelChange)="addressLine.set($event)"
              />
            </div>
            <div class="field">
              <label for="wh-city">City</label>
              <input
                id="wh-city"
                name="city"
                type="text"
                required
                [ngModel]="city()"
                (ngModelChange)="city.set($event)"
              />
            </div>
            <div class="field">
              <label for="wh-state">State / Province</label>
              <input
                id="wh-state"
                name="state"
                type="text"
                [ngModel]="stateOrProvince()"
                (ngModelChange)="stateOrProvince.set($event)"
              />
            </div>
            <div class="field">
              <label for="wh-zip">Postal code</label>
              <input
                id="wh-zip"
                name="zip"
                type="text"
                [ngModel]="postalCode()"
                (ngModelChange)="postalCode.set($event)"
              />
            </div>
            <div class="field">
              <label for="wh-country">Country (ISO-2)</label>
              <input
                id="wh-country"
                name="country"
                type="text"
                required
                maxlength="2"
                placeholder="US"
                [ngModel]="country()"
                (ngModelChange)="country.set($event)"
              />
            </div>
          </div>
          <div class="actions">
            <button type="submit" class="button small" [disabled]="busy()">Save warehouse</button>
            <button type="button" class="button secondary small" (click)="editorOpen.set(false)">
              Cancel
            </button>
          </div>
        </form>
      </section>
    }

    <section class="panel">
      @if (loading() && warehouses().length === 0) {
        <p class="muted">Loading warehouses…</p>
      } @else if (warehouses().length === 0) {
        <p class="muted">No warehouses configured yet.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Location</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (w of warehouses(); track w.id) {
                <tr>
                  <td>
                    <strong
                      ><code>{{ w.code }}</code></strong
                    >
                  </td>
                  <td>{{ w.name }}</td>
                  <td>
                    {{ w.location.addressLine }}, {{ w.location.city }} {{ w.location.country }}
                  </td>
                  <td>
                    <app-status-badge
                      [label]="w.isActive ? 'Active' : 'Inactive'"
                      [tone]="w.isActive ? 'success' : 'neutral'"
                    />
                  </td>
                  <td>{{ w.createdAt | date: 'mediumDate' }}</td>
                  <td>
                    @if (canManage()) {
                      <div class="actions">
                        <button type="button" class="button secondary small" (click)="startEdit(w)">
                          Edit
                        </button>
                        <button
                          type="button"
                          class="button secondary small"
                          [disabled]="busy()"
                          (click)="toggleStatus(w)"
                        >
                          {{ w.isActive ? 'Deactivate' : 'Activate' }}
                        </button>
                      </div>
                    }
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
export class WarehousesComponent implements OnInit {
  private readonly api = inject(InventoryApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);

  readonly editorOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly code = signal('');
  readonly name = signal('');
  readonly addressLine = signal('');
  readonly city = signal('');
  readonly stateOrProvince = signal('');
  readonly postalCode = signal('');
  readonly country = signal('US');

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.inventoryManage));

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.api.listWarehouses(null, 1, 100);
      this.warehouses.set(res.items);
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  startCreate(): void {
    this.editingId.set(null);
    this.code.set('');
    this.name.set('');
    this.addressLine.set('');
    this.city.set('');
    this.stateOrProvince.set('');
    this.postalCode.set('');
    this.country.set('US');
    this.editorOpen.set(true);
  }

  startEdit(w: WarehouseDto): void {
    this.editingId.set(w.id);
    this.code.set(w.code);
    this.name.set(w.name);
    this.addressLine.set(w.location.addressLine);
    this.city.set(w.location.city);
    this.stateOrProvince.set(w.location.stateOrProvince ?? '');
    this.postalCode.set(w.location.postalCode ?? '');
    this.country.set(w.location.country);
    this.editorOpen.set(true);
  }

  async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const base = {
        name: this.name().trim(),
        addressLine: this.addressLine().trim(),
        city: this.city().trim(),
        stateOrProvince: this.stateOrProvince().trim() || null,
        postalCode: this.postalCode().trim() || null,
        country: this.country().trim().toUpperCase(),
      };
      if (this.editingId()) {
        await this.api.updateWarehouse(this.editingId()!, base);
        this.notice.set('Warehouse updated.');
      } else {
        await this.api.createWarehouse({ code: this.code().trim().toUpperCase(), ...base });
        this.notice.set('Warehouse created.');
      }
      this.editorOpen.set(false);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async toggleStatus(w: WarehouseDto): Promise<void> {
    const verb = w.isActive ? 'Deactivate' : 'Activate';
    const ok = await this.confirm.ask(
      `${verb} warehouse ${w.code}?`,
      w.isActive
        ? 'Deactivated warehouses are excluded from storefront sellable stock availability.'
        : 'Reactivated warehouses contribute stock to storefront fulfillment again.',
      verb,
    );
    if (!ok) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.api.setWarehouseStatus(w.id, !w.isActive);
      this.notice.set(`Warehouse ${w.code} ${w.isActive ? 'deactivated' : 'activated'}.`);
      await this.load();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}
