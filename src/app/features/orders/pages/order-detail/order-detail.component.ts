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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ADMIN_PERMISSIONS } from '../../../../core/auth/staff-auth.models';
import { StaffAuthService } from '../../../../core/auth/staff-auth.service';
import { ApiFailure, describeError } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ConfirmService } from '../../../../shared/confirm.service';
import { BadgeTone, StatusBadgeComponent } from '../../../../shared/status-badge.component';
import {
  InventoryApiService,
  WarehouseDto,
} from '../../../inventory/data-access/inventory-api.service';
import {
  AdminOrderDetail,
  OrderPaymentLedger,
  OrdersApiService,
} from '../../data-access/orders-api.service';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    ApiErrorComponent,
    StatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a routerLink="/orders">← Back to orders</a></p>

    @if (error(); as err) {
      <app-api-error [error]="err" (retry)="load()" />
    }
    @if (notice(); as msg) {
      <div class="notice-bar success" role="status">{{ msg }}</div>
    }

    @if (loading() && !order()) {
      <section class="panel"><p class="muted">Loading order details…</p></section>
    }
    @if (order(); as o) {
      <div class="split-header">
        <div>
          <h1>Order {{ o.orderNumber }}</h1>
          <div class="chip-row">
            <app-status-badge [label]="o.status" [tone]="statusTone(o.status)" />
            <app-status-badge
              [label]="'Payment: ' + o.paymentStatus"
              [tone]="isCaptured(o.paymentStatus) ? 'success' : 'warning'"
            />
            <app-status-badge
              [label]="paymentMethodLabel(o.paymentMethod)"
              [tone]="isCodMethod(o.paymentMethod) ? 'info' : 'neutral'"
            />
            @for (r of o.attentionReasons; track r) {
              <app-status-badge [label]="r.replaceAll('_', ' ')" tone="warning" />
            }
          </div>
        </div>
        <div class="actions">
          @if (canManage() && hasAction('process')) {
            <button type="button" class="button" [disabled]="busy()" (click)="processOrder()">
              Start processing
            </button>
          }
          @if (canManage() && hasAction('confirm_cod_payment')) {
            <button
              type="button"
              class="button"
              [disabled]="busy()"
              (click)="codConfirmOpen.set(!codConfirmOpen())"
            >
              Confirm cash collected
            </button>
          }
          @if (canRefund() && hasAction('refund')) {
            <button
              type="button"
              class="button danger"
              [disabled]="busy()"
              (click)="refundOpen.set(!refundOpen())"
            >
              Issue full refund
            </button>
          }
          @if (canManage() && hasAction('cancel')) {
            <button
              type="button"
              class="button danger secondary"
              [disabled]="busy()"
              (click)="cancelOpen.set(!cancelOpen())"
            >
              Cancel pending order
            </button>
          }
        </div>
      </div>

      <!-- Confirm COD Cash Collection panel -->
      @if (codConfirmOpen() && canManage() && hasAction('confirm_cod_payment')) {
        <section class="panel" aria-label="Confirm Cash on Delivery payment">
          <h2>Confirm Cash Collection (COD)</h2>
          <p class="muted">
            Confirm that <strong>{{ o.totalAmount | currency: o.currency }}</strong> in cash was
            collected from the customer upon delivery. This marks the order payment as Paid and
            records a capture transaction in the payment ledger.
          </p>
          <div class="inline-form">
            <div class="field">
              <label for="cod-notes">Collection notes / courier receipt (optional)</label>
              <input
                id="cod-notes"
                type="text"
                placeholder="e.g., Collected by courier #42, receipt #9012"
                [ngModel]="codNotes()"
                (ngModelChange)="codNotes.set($event)"
              />
            </div>
            <div class="actions">
              <button
                type="button"
                class="button"
                [disabled]="busy()"
                (click)="submitCodPaymentConfirmation()"
              >
                Confirm cash collected
              </button>
              <button type="button" class="button secondary" (click)="codConfirmOpen.set(false)">
                Close
              </button>
            </div>
          </div>
        </section>
      }

      <!-- Refund panel (fresh MFA + exact amount confirmation) -->
      @if (refundOpen() && canRefund() && hasAction('refund')) {
        <section class="panel" aria-label="Full refund form">
          <h2>Execute Full Refund</h2>
          <p class="muted">
            Refunding <strong>{{ o.totalAmount | currency: o.currency }}</strong> requires fresh
            authenticator verification (within 5 minutes) and an explicit business reason.
          </p>
          <div class="inline-form">
            <div class="field">
              <label for="refund-reason">Refund reason</label>
              <input
                id="refund-reason"
                type="text"
                placeholder="e.g., Returned items verified / customer request"
                [ngModel]="refundReason()"
                (ngModelChange)="refundReason.set($event)"
              />
            </div>
            <div class="field">
              <label for="refund-confirm-amt"
                >Type exact amount ({{ o.totalAmount.toFixed(2) }})</label
              >
              <input
                id="refund-confirm-amt"
                type="text"
                [placeholder]="o.totalAmount.toFixed(2)"
                [ngModel]="refundAmountConfirm()"
                (ngModelChange)="refundAmountConfirm.set($event)"
              />
            </div>
            <div class="actions">
              <button
                type="button"
                class="button danger"
                [disabled]="
                  busy() ||
                  !refundReason().trim() ||
                  refundAmountConfirm().trim() !== o.totalAmount.toFixed(2)
                "
                (click)="submitRefund()"
              >
                Confirm full refund
              </button>
              <button type="button" class="button secondary" (click)="refundOpen.set(false)">
                Close
              </button>
            </div>
          </div>
        </section>
      }

      <!-- Cancel pending panel -->
      @if (cancelOpen() && canManage() && hasAction('cancel')) {
        <section class="panel" aria-label="Cancel pending order">
          <h2>Cancel Pending Order</h2>
          <p class="muted">
            Cancels the unpaid order, releases inventory reservation, and expires checkout session.
          </p>
          <div class="inline-form">
            <div class="field">
              <label for="cancel-reason">Cancellation reason</label>
              <input
                id="cancel-reason"
                type="text"
                placeholder="e.g., Customer requested cancellation"
                [ngModel]="cancelReason()"
                (ngModelChange)="cancelReason.set($event)"
              />
            </div>
            <div class="actions">
              <button
                type="button"
                class="button danger"
                [disabled]="busy() || !cancelReason().trim()"
                (click)="submitCancel()"
              >
                Confirm cancel
              </button>
              <button type="button" class="button secondary" (click)="cancelOpen.set(false)">
                Close
              </button>
            </div>
          </div>
        </section>
      }

      <!-- Pending Follow-ups -->
      @if (o.pendingFollowUps.length) {
        <section class="panel">
          <h2>Pending Operational Follow-Ups</h2>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Kind</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Error</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (f of o.pendingFollowUps; track f.id) {
                  <tr>
                    <td>
                      <strong>{{ f.kind }}</strong>
                      <div class="muted">{{ f.targetReference }}</div>
                    </td>
                    <td>
                      <app-status-badge
                        [label]="f.status"
                        [tone]="f.status === 'Succeeded' ? 'success' : 'danger'"
                      />
                    </td>
                    <td>{{ f.attemptCount }}</td>
                    <td>{{ f.lastError || '—' }}</td>
                    <td>
                      @if (f.status !== 'Succeeded' && canManage()) {
                        <button
                          type="button"
                          class="button small"
                          [disabled]="busy()"
                          (click)="retryFollowUp(f.id)"
                        >
                          Retry
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }

      <!-- Summary & Addresses -->
      <div class="two-col-grid">
        <section class="panel">
          <h2>Order Summary & Customer</h2>
          <dl class="detail-dl">
            <div>
              <dt>Customer</dt>
              <dd>
                @if (canReadCustomers()) {
                  <a [routerLink]="['/customers', o.customerId]">{{
                    o.customerName || o.customerEmail || o.customerId
                  }}</a>
                } @else {
                  {{ o.customerName || o.customerEmail || o.customerId }}
                }
                @if (o.customerEmail) {
                  <div class="muted">{{ o.customerEmail }}</div>
                }
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{{ o.createdAt | date: 'medium' }}</dd>
            </div>
            <div>
              <dt>Payment Method</dt>
              <dd>{{ paymentMethodLabel(o.paymentMethod) }}</dd>
            </div>
            <div>
              <dt>Paid</dt>
              <dd>{{ o.paidAt ? (o.paidAt | date: 'medium') : '—' }}</dd>
            </div>
            <div>
              <dt>Shipping Method</dt>
              <dd>{{ o.shippingMethodName }} ({{ o.shippingMethodCode }})</dd>
            </div>
            <div>
              <dt>Subtotal</dt>
              <dd>{{ o.subtotal | currency: o.currency }}</dd>
            </div>
            <div>
              <dt>Discount {{ o.couponCode ? '(' + o.couponCode + ')' : '' }}</dt>
              <dd>-{{ o.discountAmount | currency: o.currency }}</dd>
            </div>
            <div>
              <dt>Shipping</dt>
              <dd>{{ o.shippingCost | currency: o.currency }}</dd>
            </div>
            <div>
              <dt>Tax</dt>
              <dd>{{ o.taxAmount | currency: o.currency }}</dd>
            </div>
            <div>
              <dt>Final Total</dt>
              <dd>
                <strong>{{ o.totalAmount | currency: o.currency }}</strong>
              </dd>
            </div>
          </dl>
        </section>

        <section class="panel">
          <h2>Shipping & Billing</h2>
          <div class="two-col-grid">
            <div class="card-subtle">
              <h3>Shipping Address</h3>
              <p>
                <strong>{{ o.shippingAddress.recipientName }}</strong><br />
                {{ o.shippingAddress.line1 }}<br />
                @if (o.shippingAddress.line2) {
                  {{ o.shippingAddress.line2 }}<br />
                }
                {{ o.shippingAddress.city }}
                @if (o.shippingAddress.stateOrProvince) {
                  , {{ o.shippingAddress.stateOrProvince }}
                }
                {{ o.shippingAddress.postalCode }}<br />
                {{ o.shippingAddress.country }}
                @if (o.shippingAddress.phone) {
                  <br />Tel: {{ o.shippingAddress.phone }}
                }
              </p>
            </div>
            <div class="card-subtle">
              <h3>Billing Address</h3>
              @if (o.billingAddress; as b) {
                <p>
                  <strong>{{ b.recipientName }}</strong><br />
                  {{ b.line1 }}<br />
                  {{ b.city }} {{ b.postalCode }}, {{ b.country }}
                </p>
              } @else {
                <p class="muted">Same as shipping address.</p>
              }
            </div>
          </div>
        </section>
      </div>

      <!-- Ordered Items -->
      <section class="panel">
        <div class="split-header">
          <h2>Ordered Items</h2>
          @if (canManage() && hasAction('record_return')) {
            <button type="button" class="button secondary small" (click)="openReturnForm()">
              Record physical return
            </button>
          }
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU / Variant</th>
                <th>Category Snapshot</th>
                <th class="numeric">Unit Price</th>
                <th class="numeric">Ordered</th>
                <th class="numeric">Returned</th>
                <th class="numeric">Line Total</th>
              </tr>
            </thead>
            <tbody>
              @for (item of o.items; track item.id) {
                <tr>
                  <td>
                    <strong>{{ item.productName }}</strong>
                  </td>
                  <td>
                    <code>{{ item.effectiveSku }}</code>
                    @if (item.size || item.color) {
                      <div class="muted">{{ item.size }} {{ item.color }}</div>
                    }
                  </td>
                  <td>{{ item.categoryName || 'Unknown' }}</td>
                  <td class="numeric">{{ item.unitPrice | currency: item.currency }}</td>
                  <td class="numeric">{{ item.quantity }}</td>
                  <td class="numeric">{{ item.returnedQuantity }}</td>
                  <td class="numeric">
                    <strong>{{ item.lineTotal | currency: item.currency }}</strong>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Physical return form -->
        @if (returnOpen() && canManage() && hasAction('record_return')) {
          <hr />
          <h3>Record Physical Return</h3>
          <p class="muted">
            Only items marked <strong>Sellable</strong> are restocked into the selected active
            warehouse.
          </p>
          <div class="stack">
            <div class="inline-form">
              <div class="field">
                <label for="ret-item">Order item</label>
                <select
                  id="ret-item"
                  [ngModel]="returnItemId()"
                  (ngModelChange)="returnItemId.set($event)"
                >
                  @for (item of returnableItems(); track item.id) {
                    <option [value]="item.id">
                      {{ item.productName }} (max {{ item.remainingReturnableQuantity }})
                    </option>
                  }
                </select>
              </div>
              <div class="field">
                <label for="ret-qty">Quantity</label>
                <input
                  id="ret-qty"
                  type="number"
                  min="1"
                  [ngModel]="returnQty()"
                  (ngModelChange)="returnQty.set(+$event)"
                />
              </div>
              <div class="field">
                <label for="ret-cond">Condition</label>
                <select
                  id="ret-cond"
                  [ngModel]="returnCondition()"
                  (ngModelChange)="returnCondition.set($event)"
                >
                  <option value="Sellable">Sellable (restocks inventory)</option>
                  <option value="Opened">Opened (no restock)</option>
                  <option value="Damaged">Damaged (no restock)</option>
                  <option value="Defective">Defective (no restock)</option>
                </select>
              </div>
              @if (returnCondition() === 'Sellable') {
                <div class="field">
                  <label for="ret-wh">Receiving warehouse</label>
                  <select
                    id="ret-wh"
                    [ngModel]="returnWarehouseId()"
                    (ngModelChange)="returnWarehouseId.set($event)"
                  >
                    <option value="">Select warehouse…</option>
                    @for (w of warehouses(); track w.id) {
                      <option [value]="w.id">{{ w.code }} — {{ w.name }}</option>
                    }
                  </select>
                </div>
              }
              <div class="field">
                <label for="ret-reason">Reason</label>
                <input
                  id="ret-reason"
                  type="text"
                  placeholder="Return reason"
                  [ngModel]="returnReason()"
                  (ngModelChange)="returnReason.set($event)"
                />
              </div>
            </div>
            <div class="actions">
              <button
                type="button"
                class="button small"
                [disabled]="busy() || !returnReason().trim() || !returnItemId()"
                (click)="submitReturn()"
              >
                Save return
              </button>
              <button type="button" class="button secondary small" (click)="returnOpen.set(false)">
                Cancel
              </button>
            </div>
          </div>
        }
      </section>

      <!-- Multi-warehouse Shipments -->
      <section class="panel">
        <h2>Fulfillment Shipments</h2>
        @if (o.shipments.length === 0) {
          <p class="muted">
            Shipments are generated per fulfillment warehouse when processing starts.
          </p>
        } @else {
          <div class="stack">
            @for (s of o.shipments; track s.id) {
              <div class="card-subtle">
                <div class="split-header">
                  <div>
                    <strong>Warehouse {{ s.warehouseCode }}</strong>
                    <app-status-badge
                      [label]="s.status"
                      [tone]="
                        s.status === 'Delivered'
                          ? 'success'
                          : s.status === 'Dispatched'
                            ? 'info'
                            : 'warning'
                      "
                    />
                    <div class="muted">
                      @if (s.carrier || s.trackingNumber) {
                        Carrier: {{ s.carrier }} · Tracking: <code>{{ s.trackingNumber }}</code>
                      } @else if (s.untrackedReason) {
                        Untracked: {{ s.untrackedReason }}
                      }
                    </div>
                  </div>
                  @if (canManage() && s.status === 'Dispatched') {
                    <button
                      type="button"
                      class="button small"
                      [disabled]="busy()"
                      (click)="deliverShipment(s.id, s.version)"
                    >
                      Mark delivered
                    </button>
                  }
                </div>

                @if (s.items.length) {
                  <ul>
                    @for (li of s.items; track li.productId + (li.productVariantId || '')) {
                      <li>
                        {{ li.quantity }} × {{ li.productName }} (<code>{{ li.effectiveSku }}</code
                        >)
                      </li>
                    }
                  </ul>
                }

                @if (canManage() && s.status === 'Pending' && o.status === 'Processing') {
                  <div class="inline-form">
                    <div class="field">
                      <label [for]="'car-' + s.id">Carrier</label>
                      <input
                        [id]="'car-' + s.id"
                        type="text"
                        placeholder="UPS / FedEx"
                        [ngModel]="dispatchDraft(s.id).carrier"
                        (ngModelChange)="updateDraft(s.id, 'carrier', $event)"
                      />
                    </div>
                    <div class="field">
                      <label [for]="'trk-' + s.id">Tracking number</label>
                      <input
                        [id]="'trk-' + s.id"
                        type="text"
                        placeholder="1Z999…"
                        [ngModel]="dispatchDraft(s.id).trackingNumber"
                        (ngModelChange)="updateDraft(s.id, 'trackingNumber', $event)"
                      />
                    </div>
                    <div class="field">
                      <label [for]="'untr-' + s.id">Or untracked reason</label>
                      <input
                        [id]="'untr-' + s.id"
                        type="text"
                        placeholder="Local courier / pickup"
                        [ngModel]="dispatchDraft(s.id).untrackedReason"
                        (ngModelChange)="updateDraft(s.id, 'untrackedReason', $event)"
                      />
                    </div>
                    <button
                      type="button"
                      class="button small"
                      [disabled]="busy()"
                      (click)="dispatchShipment(s.id, s.version)"
                    >
                      Dispatch shipment
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        }
      </section>

      <!-- Payment Ledger & Returns -->
      <div class="two-col-grid">
        <section class="panel">
          <h2>Payment Ledger & Refunds</h2>
          @if (ledger(); as l) {
            <dl class="detail-dl">
              <div>
                <dt>Provider</dt>
                <dd>{{ l.provider || '—' }}</dd>
              </div>
              <div>
                <dt>Payment Intent</dt>
                <dd>
                  <code>{{ l.externalPaymentIntentId || '—' }}</code>
                </dd>
              </div>
              <div>
                <dt>Captured</dt>
                <dd>{{ l.confirmedCapturedAmount | currency: l.currency || o.currency }}</dd>
              </div>
              <div>
                <dt>Refunded</dt>
                <dd>{{ l.confirmedRefundedAmount | currency: l.currency || o.currency }}</dd>
              </div>
              <div>
                <dt>Net Confirmed</dt>
                <dd>
                  <strong>{{ l.netConfirmedAmount | currency: l.currency || o.currency }}</strong>
                </dd>
              </div>
            </dl>
            @if (l.transactions.length) {
              <hr />
              <h3>Ledger Transactions</h3>
              <ul class="stack">
                @for (tx of l.transactions; track tx.id) {
                  <li>
                    <app-status-badge
                      [label]="tx.transactionType"
                      [tone]="tx.transactionType === 'Capture' ? 'success' : 'warning'"
                    />
                    <strong>{{ tx.amount | currency: tx.currency }}</strong>
                    @if (tx.isPartialRefund) {
                      <span class="muted">(Partial)</span>
                    }
                    @if (tx.isExternallyInitiated) {
                      <span class="muted">(External)</span>
                    }
                    <div class="muted">
                      <code>{{ tx.providerTransactionId }}</code> ·
                      {{ tx.providerOccurredAtUtc | date: 'short' }}
                    </div>
                  </li>
                }
              </ul>
            }
            @if (l.refundOperations.length) {
              <hr />
              <h3>Refund Operations</h3>
              <ul class="stack">
                @for (op of l.refundOperations; track op.id) {
                  <li>
                    <app-status-badge
                      [label]="op.status"
                      [tone]="
                        op.status === 'Succeeded'
                          ? 'success'
                          : op.status === 'Pending'
                            ? 'warning'
                            : 'danger'
                      "
                    />
                    {{ op.amount | currency: op.currency }} — {{ op.reason }}
                    @if (op.errorMessage) {
                      <div class="muted">{{ op.errorMessage }}</div>
                    }
                  </li>
                }
              </ul>
            }
          } @else {
            <p class="muted">No payment ledger entries recorded.</p>
          }
        </section>

        <section class="panel">
          <h2>Physical Returns</h2>
          @if (o.returns.length === 0) {
            <p class="muted">No physical returns recorded for this order.</p>
          } @else {
            <div class="stack">
              @for (r of o.returns; track r.id) {
                <div class="card-subtle">
                  <strong>{{ r.createdAtUtc | date: 'short' }}</strong> ·
                  {{ r.actorDisplayName || r.actorId }}
                  <p>{{ r.reason }}</p>
                  <ul>
                    @for (ri of r.items; track ri.id) {
                      <li>
                        {{ ri.quantity }} × {{ ri.productName }} —
                        <app-status-badge
                          [label]="ri.condition"
                          [tone]="ri.condition === 'Sellable' ? 'success' : 'warning'"
                        />
                        @if (ri.restocked) {
                          <span class="muted">Restocked ✓</span>
                        }
                        @if (ri.restockError) {
                          <span class="muted">Error: {{ ri.restockError }}</span>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
            </div>
          }
        </section>
      </div>

      <!-- Staff Internal Notes & Timeline -->
      <div class="two-col-grid">
        <section class="panel">
          <h2>Internal Staff Notes</h2>
          <p class="muted">
            Visible to authorized staff only — never exposed on customer order views.
          </p>
          @if (canManage()) {
            <form class="stack" (ngSubmit)="addNote()">
              <div class="field">
                <label for="staff-note">Add internal note</label>
                <textarea
                  id="staff-note"
                  name="noteBody"
                  rows="3"
                  placeholder="Record warehouse context, customer communication, or exception details…"
                  [ngModel]="noteBody()"
                  (ngModelChange)="noteBody.set($event)"
                ></textarea>
              </div>
              <div>
                <button
                  type="submit"
                  class="button small"
                  [disabled]="busy() || !noteBody().trim()"
                >
                  Save note
                </button>
              </div>
            </form>
            <hr />
          }
          @if (o.notes.length === 0) {
            <p class="muted">No internal notes yet.</p>
          } @else {
            <ul class="stack">
              @for (n of o.notes; track n.id) {
                <li class="card-subtle">
                  <strong>{{ n.authorDisplayName || n.authorActorId }}</strong>
                  <span class="muted"> · {{ n.createdAtUtc | date: 'short' }}</span>
                  <p>{{ n.body }}</p>
                </li>
              }
            </ul>
          }
        </section>

        <section class="panel">
          <h2>Order Timeline</h2>
          <ul class="timeline">
            @for (ev of o.timeline; track ev.id + ev.occurredAtUtc) {
              <li class="highlight">
                <strong>{{ ev.summary }}</strong>
                <div class="muted">
                  {{ ev.occurredAtUtc | date: 'medium' }}
                  @if (ev.actorDisplayName || ev.actorId) {
                    · {{ ev.actorDisplayName || ev.actorId }}
                  }
                  @if (ev.fromStatus || ev.toStatus) {
                    · {{ ev.fromStatus || '—' }} → {{ ev.toStatus || '—' }}
                  }
                </div>
              </li>
            }
          </ul>
        </section>
      </div>
    }
  `,
})
export class OrderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(OrdersApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly auth = inject(StaffAuthService);
  private readonly confirm = inject(ConfirmService);

  readonly orderId = signal('');
  readonly order = signal<AdminOrderDetail | null>(null);
  readonly ledger = signal<OrderPaymentLedger | null>(null);
  readonly warehouses = signal<readonly WarehouseDto[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<ApiFailure | null>(null);
  readonly notice = signal<string | null>(null);

  readonly noteBody = signal('');
  readonly codConfirmOpen = signal(false);
  readonly codNotes = signal('');
  readonly cancelOpen = signal(false);
  readonly cancelReason = signal('');
  readonly refundOpen = signal(false);
  readonly refundReason = signal('');
  readonly refundAmountConfirm = signal('');
  readonly returnOpen = signal(false);
  readonly returnItemId = signal('');
  readonly returnQty = signal(1);
  readonly returnCondition = signal('Sellable');
  readonly returnWarehouseId = signal('');
  readonly returnReason = signal('');

  private readonly shipmentDrafts = new Map<
    string,
    { carrier: string; trackingNumber: string; untrackedReason: string }
  >();

  readonly canManage = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.ordersManage));
  readonly canRefund = computed(() => this.auth.hasPermission(ADMIN_PERMISSIONS.ordersRefund));
  readonly canReadCustomers = computed(() =>
    this.auth.hasPermission(ADMIN_PERMISSIONS.customersRead),
  );
  readonly returnableItems = computed(() =>
    (this.order()?.items ?? []).filter((i) => i.remainingReturnableQuantity > 0),
  );

  ngOnInit(): void {
    this.orderId.set(this.route.snapshot.paramMap.get('orderId') ?? '');
    void this.load();
  }

  hasAction(action: string): boolean {
    return this.order()?.permittedActions.includes(action) ?? false;
  }

  dispatchDraft(shipmentId: string) {
    let draft = this.shipmentDrafts.get(shipmentId);
    if (!draft) {
      draft = { carrier: '', trackingNumber: '', untrackedReason: '' };
      this.shipmentDrafts.set(shipmentId, draft);
    }
    return draft;
  }

  updateDraft(
    shipmentId: string,
    field: 'carrier' | 'trackingNumber' | 'untrackedReason',
    value: string,
  ): void {
    this.dispatchDraft(shipmentId)[field] = value;
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [detail, ledger] = await Promise.all([
        this.api.getDetail(this.orderId()),
        this.api.getPaymentLedger(this.orderId()).catch(() => null),
      ]);
      this.order.set(detail);
      this.ledger.set(ledger);
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.loading.set(false);
    }
  }

  async openReturnForm(): Promise<void> {
    this.returnOpen.set(true);
    const items = this.returnableItems();
    if (items.length && !this.returnItemId()) {
      this.returnItemId.set(items[0].id);
    }
    if (!this.warehouses().length && this.auth.hasPermission(ADMIN_PERMISSIONS.inventoryRead)) {
      try {
        const res = await this.inventoryApi.listWarehouses(true);
        this.warehouses.set(res.items);
        if (res.items.length && !this.returnWarehouseId()) {
          this.returnWarehouseId.set(res.items[0].id);
        }
      } catch {
        // Keep form usable even if warehouse lookup is restricted.
      }
    }
  }

  async processOrder(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const ok = await this.confirm.ask(
      'Start processing order?',
      `Move order ${o.orderNumber} into Processing and prepare fulfillment shipments?`,
      'Start processing',
    );
    if (!ok) return;
    await this.runAction(async () => {
      this.order.set(await this.api.processOrder(o.id, o.version));
      this.notice.set('Order moved to Processing and shipments prepared.');
    });
  }

  async dispatchShipment(shipmentId: string, version: string): Promise<void> {
    const o = this.order();
    if (!o) return;
    const d = this.dispatchDraft(shipmentId);
    await this.runAction(async () => {
      this.order.set(
        await this.api.dispatchShipment(
          o.id,
          shipmentId,
          {
            carrier: d.carrier.trim() || null,
            trackingNumber: d.trackingNumber.trim() || null,
            untrackedReason: d.untrackedReason.trim() || null,
          },
          version,
        ),
      );
      this.notice.set('Shipment dispatched.');
    });
  }

  async deliverShipment(shipmentId: string, version: string): Promise<void> {
    const o = this.order();
    if (!o) return;
    const ok = await this.confirm.ask(
      'Confirm delivery?',
      'Mark this warehouse shipment as delivered?',
      'Mark delivered',
    );
    if (!ok) return;
    await this.runAction(async () => {
      this.order.set(await this.api.deliverShipment(o.id, shipmentId, version));
      this.notice.set('Shipment marked delivered.');
    });
  }

  async submitCancel(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const ok = await this.confirm.ask(
      'Cancel pending order?',
      `Cancel ${o.orderNumber} and release reserved stock?`,
      'Cancel order',
    );
    if (!ok) return;
    await this.runAction(async () => {
      this.order.set(await this.api.cancelOrder(o.id, this.cancelReason().trim(), o.version));
      this.cancelOpen.set(false);
      this.cancelReason.set('');
      this.notice.set('Pending order cancelled.');
    });
  }

  async retryFollowUp(followUpId: string): Promise<void> {
    const o = this.order();
    if (!o) return;
    await this.runAction(async () => {
      this.order.set(await this.api.retryFollowUp(o.id, followUpId));
      this.notice.set('Follow-up retry attempted.');
    });
  }

  async addNote(): Promise<void> {
    const o = this.order();
    if (!o || !this.noteBody().trim()) return;
    await this.runAction(async () => {
      await this.api.addNote(o.id, this.noteBody().trim());
      this.noteBody.set('');
      await this.load();
      this.notice.set('Internal note saved.');
    });
  }

  async submitReturn(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const idemKey = `ret-${o.id}-${Date.now()}`;
    await this.runAction(async () => {
      await this.api.recordReturn(
        o.id,
        {
          reason: this.returnReason().trim(),
          items: [
            {
              orderItemId: this.returnItemId(),
              quantity: Math.max(1, this.returnQty()),
              condition: this.returnCondition(),
              destinationWarehouseId:
                this.returnCondition() === 'Sellable' ? this.returnWarehouseId() || null : null,
            },
          ],
        },
        idemKey,
      );
      this.returnOpen.set(false);
      this.returnReason.set('');
      await this.load();
      this.notice.set('Physical return recorded.');
    });
  }

  async submitCodPaymentConfirmation(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const ok = await this.confirm.ask(
      'Confirm cash collected?',
      `Mark Cash on Delivery payment of ${o.totalAmount.toFixed(2)} ${o.currency} as Paid for order ${o.orderNumber}?`,
      'Confirm cash collected',
    );
    if (!ok) return;

    await this.runAction(async () => {
      this.order.set(
        await this.api.confirmCodPayment(o.id, this.codNotes().trim() || null, o.version),
      );
      this.ledger.set(await this.api.getPaymentLedger(o.id).catch(() => null));
      this.codConfirmOpen.set(false);
      this.codNotes.set('');
      this.notice.set('Cash on Delivery payment confirmed and recorded in ledger.');
    });
  }

  async submitRefund(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const verified = await this.auth.requestStepUp(
      'Verify identity to execute refund',
      `Enter a fresh 6-digit authenticator code to refund ${o.totalAmount.toFixed(2)} ${o.currency} for ${o.orderNumber}.`,
    );
    if (!verified) return;

    await this.runAction(async () => {
      this.order.set(await this.api.refundOrder(o.id, this.refundReason().trim()));
      this.ledger.set(await this.api.getPaymentLedger(o.id).catch(() => null));
      this.refundOpen.set(false);
      this.refundReason.set('');
      this.refundAmountConfirm.set('');
      this.notice.set('Full refund executed and recorded.');
    });
  }

  private async runAction(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await work();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }

  isCodMethod(method?: string | null): boolean {
    return (method ?? '').toLowerCase() === 'cashondelivery';
  }

  paymentMethodLabel(method?: string | null): string {
    return this.isCodMethod(method) ? 'Cash on Delivery' : 'Stripe';
  }

  isCaptured(status?: string | null): boolean {
    return (status ?? '').toLowerCase() === 'captured';
  }

  statusTone(status: string): BadgeTone {
    switch (status) {
      case 'Delivered':
        return 'success';
      case 'Paid':
      case 'Processing':
      case 'Shipped':
        return 'info';
      case 'PendingPayment':
        return 'warning';
      default:
        return 'danger';
    }
  }
}
