import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BehaviorSubject, forkJoin, switchMap } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import { ApiFailure, describeError } from '../../../core/http/api-error';
import { ApiErrorComponent } from '../../../shared/api-error.component';
import { loadState } from '../../../shared/load-state';
import { StatusBadgeComponent } from '../../../shared/status-badge.component';
import {
  AdministrationApiService,
  AdminSystemReadiness,
} from '../../administration/data-access/administration-api.service';
import { CatalogApiService } from '../data-access/catalog-api.service';

@Component({
  standalone: true,
  imports: [DatePipe, ApiErrorComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="page-heading">
      <div>
        <h1>System Health & Readiness</h1>
        <p>Live API process probes and per-module operational readiness across NorthStar.</p>
      </div>
      <button class="button secondary" type="button" (click)="reload()">Check again</button>
    </div>

    @if (readinessError(); as rErr) {
      <app-api-error [error]="rErr" retryLabel="Retry readiness" (retry)="reload()" />
    }

    @if (readiness(); as r) {
      <section class="kpi-grid">
        <article class="kpi-card">
          <span class="kpi-label">Overall Platform Status</span>
          <span class="kpi-value">{{ r.overallStatus }}</span>
          <span class="kpi-meta">Checked {{ r.checkedAtUtc | date: 'short' }}</span>
        </article>
        <article class="kpi-card">
          <span class="kpi-label">Store Reporting Config</span>
          <span class="kpi-value">{{ r.storeCurrency }} · {{ r.storeTimeZoneId }}</span>
          <span class="kpi-meta">
            Authoritative Inventory Mode:
            {{ r.authoritativeInventoryAvailabilityEnabled ? 'Enabled' : 'Legacy compat' }}
          </span>
        </article>
        <article class="kpi-card" [class.attention]="r.openPaymentExceptions > 0">
          <span class="kpi-label">Payment Reconciliation</span>
          <span class="kpi-value">{{ r.paymentReconciliationStatus }}</span>
          <span class="kpi-meta">{{ r.openPaymentExceptions }} open exception(s)</span>
        </article>
        <article
          class="kpi-card"
          [class.attention]="r.unmappedInventorySkus > 0 || r.pendingOrderFollowUps > 0"
        >
          <span class="kpi-label">Operational Debt</span>
          <span class="kpi-value"
            >{{ r.unmappedInventorySkus }} SKUs · {{ r.pendingOrderFollowUps }} follow-ups</span
          >
        </article>
      </section>

      <section class="panel">
        <div class="panel-body">
          <h2>Module Readiness</h2>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Status</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                @for (m of r.modules; track m.module) {
                  <tr>
                    <td>
                      <strong>{{ m.module }}</strong>
                    </td>
                    <td>
                      <app-status-badge
                        [label]="m.status"
                        [tone]="
                          m.status === 'Healthy'
                            ? 'success'
                            : m.status === 'Degraded'
                              ? 'warning'
                              : 'danger'
                        "
                      />
                    </td>
                    <td>{{ m.summary }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>
    }

    <section class="panel">
      <div class="panel-body">
        <h2>Core Host Health Probes</h2>
        <p>
          API base address: <code>{{ config.apiBaseUrl }}</code>
        </p>
        @if (state(); as result) {
          @if (result.status === 'loading') {
            <div class="loading" role="status">Checking services…</div>
          } @else if (result.status === 'success') {
            @for (probe of [result.data.live, result.data.ready]; track $index) {
              <h3>{{ $index === 0 ? 'API process' : 'Database readiness' }}</h3>
              @if (probe.status === 'success') {
                <p class="notice" role="status">{{ probe.data }}</p>
              } @else if (probe.status === 'error') {
                <app-api-error [error]="probe.error" retryLabel="Check again" (retry)="reload()" />
              }
            }
          }
        }
      </div>
    </section>`,
})
export class ConnectionComponent implements OnInit {
  readonly config = inject(API_CONFIG);
  private readonly api = inject(CatalogApiService);
  private readonly adminApi = inject(AdministrationApiService);
  private readonly refresh = new BehaviorSubject(0);

  readonly readiness = signal<AdminSystemReadiness | null>(null);
  readonly readinessError = signal<ApiFailure | null>(null);

  readonly state = toSignal(
    this.refresh.pipe(
      switchMap(() =>
        loadState(
          forkJoin({
            live: loadState(this.api.health('live')),
            ready: loadState(this.api.health('ready')),
          }),
        ),
      ),
    ),
  );

  ngOnInit(): void {
    void this.loadReadiness();
  }

  reload(): void {
    this.refresh.next(this.refresh.value + 1);
    void this.loadReadiness();
  }

  private async loadReadiness(): Promise<void> {
    this.readinessError.set(null);
    try {
      this.readiness.set(await this.adminApi.getSystemReadiness());
    } catch (err) {
      this.readinessError.set(describeError(err));
    }
  }
}
