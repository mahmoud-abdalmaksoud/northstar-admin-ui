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
import { PaginationComponent } from '../../../../shared/pagination.component';
import { StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  AdministrationApiService,
  AuditEventDto,
  AuditPagedResult,
} from '../../data-access/administration-api.service';

@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [DatePipe, FormsModule, ApiErrorComponent, PaginationComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="split-header">
      <div>
        <h1>Administrative Audit Log</h1>
        <p class="muted">
          Append-only durable record of administrative actions with sanitized before/after diffs.
        </p>
      </div>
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

    <section class="panel">
      <form class="filter-bar" (ngSubmit)="apply()">
        <div class="field">
          <label for="aud-action">Action</label>
          <input
            id="aud-action"
            name="action"
            type="text"
            placeholder="e.g. orders.refunded"
            [ngModel]="action()"
            (ngModelChange)="action.set($event)"
          />
        </div>
        <div class="field">
          <label for="aud-entity">Entity type</label>
          <input
            id="aud-entity"
            name="entityType"
            type="text"
            placeholder="Order, Category, Staff…"
            [ngModel]="entityType()"
            (ngModelChange)="entityType.set($event)"
          />
        </div>
        <div class="field">
          <label for="aud-actor">Actor ID</label>
          <input
            id="aud-actor"
            name="actorId"
            type="text"
            [ngModel]="actorId()"
            (ngModelChange)="actorId.set($event)"
          />
        </div>
        <div class="field">
          <label for="aud-result">Result</label>
          <select
            id="aud-result"
            name="result"
            [ngModel]="resultFilter()"
            (ngModelChange)="resultFilter.set($event)"
          >
            <option value="">All</option>
            <option value="Succeeded">Succeeded</option>
            <option value="Failed">Failed</option>
            <option value="Denied">Denied</option>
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
        <p class="muted">Loading audit events…</p>
      } @else if (!result()?.items?.length) {
        <p class="muted">No audit events match the selected filters.</p>
      } @else {
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Occurred (UTC)</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Actor</th>
                <th>Result</th>
                <th>Reason / Details</th>
              </tr>
            </thead>
            <tbody>
              @for (ev of result()!.items; track ev.id) {
                <tr>
                  <td>{{ ev.occurredAtUtc | date: 'short' }}</td>
                  <td>
                    <code>{{ ev.action }}</code>
                  </td>
                  <td>
                    <strong>{{ ev.entityType }}</strong>
                    <div class="muted">
                      <code>{{ ev.entityId }}</code>
                    </div>
                  </td>
                  <td>
                    <div>{{ ev.actorDisplayName || ev.actorId }}</div>
                    <div class="muted">
                      <code>{{ ev.actorId }}</code>
                    </div>
                  </td>
                  <td>
                    <app-status-badge
                      [label]="ev.result"
                      [tone]="
                        ev.result === 'Succeeded'
                          ? 'success'
                          : ev.result === 'Failed' || ev.result === 'Denied'
                            ? 'danger'
                            : 'warning'
                      "
                    />
                  </td>
                  <td>
                    <div>{{ ev.reason || '—' }}</div>
                    @if (ev.beforeJson || ev.afterJson) {
                      <button
                        type="button"
                        class="button secondary small"
                        (click)="toggleDetail(ev)"
                      >
                        {{ selected()?.id === ev.id ? 'Hide diff' : 'Inspect diff' }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (selected(); as sel) {
          <hr />
          <div class="two-col-grid">
            <div>
              <h3>Before</h3>
              <pre class="json-box">{{ sel.beforeJson || '{}' }}</pre>
            </div>
            <div>
              <h3>After</h3>
              <pre class="json-box">{{ sel.afterJson || '{}' }}</pre>
            </div>
          </div>
        }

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
export class AuditLogComponent implements OnInit {
  private readonly api = inject(AdministrationApiService);
  private readonly auth = inject(StaffAuthService);

  readonly action = signal('');
  readonly entityType = signal('');
  readonly actorId = signal('');
  readonly resultFilter = signal('');
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly result = signal<AuditPagedResult | null>(null);
  readonly selected = signal<AuditEventDto | null>(null);

  readonly canExport = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.auditExport));

  ngOnInit(): void {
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

  toggleDetail(ev: AuditEventDto): void {
    this.selected.set(this.selected()?.id === ev.id ? null : ev);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(
        await this.api.searchAudit({
          action: this.action(),
          entityType: this.entityType(),
          actorId: this.actorId(),
          result: this.resultFilter(),
          page: this.page(),
        }),
      );
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async exportCsv(): Promise<void> {
    this.exporting.set(true);
    try {
      await this.api.exportAuditCsv({
        action: this.action(),
        entityType: this.entityType(),
        actorId: this.actorId(),
        result: this.resultFilter(),
      });
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.exporting.set(false);
    }
  }
}
