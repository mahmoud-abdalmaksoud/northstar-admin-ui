import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import { PaymentExceptionsSummary } from '../../dashboard/data-access/dashboard-api.service';

export interface OrdersPagedResult<T> {
  items: readonly T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface AdminOrderListItem {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string | null;
  customerEmail: string | null;
  status: string;
  paymentStatus: string;
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  processingStartedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  shipmentCount: number;
  dispatchedShipmentCount: number;
  deliveredShipmentCount: number;
  hasPendingFollowUp: boolean;
  requiresAttention: boolean;
  attentionReasons: readonly string[];
  version: string;
  paymentMethod?: string;
}

export interface OrderAddress {
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  stateOrProvince: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
}

export interface AdminOrderItemDetail {
  id: string;
  productId: string;
  productVariantId: string | null;
  productName: string;
  productSku: string;
  variantSku: string | null;
  effectiveSku: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  unitPrice: number;
  quantity: number;
  returnedQuantity: number;
  remainingReturnableQuantity: number;
  lineTotal: number;
  currency: string;
}

export interface ShipmentLineItem {
  productId: string;
  productVariantId: string | null;
  productName: string;
  effectiveSku: string;
  quantity: number;
}

export interface AdminOrderShipment {
  id: string;
  orderId: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  status: string;
  carrier: string | null;
  trackingNumber: string | null;
  untrackedReason: string | null;
  dispatchedAtUtc: string | null;
  dispatchedByActorId: string | null;
  deliveredAtUtc: string | null;
  deliveredByActorId: string | null;
  items: readonly ShipmentLineItem[];
  version: string;
}

export interface AdminOrderNote {
  id: string;
  orderId: string;
  body: string;
  authorActorId: string;
  authorDisplayName: string | null;
  createdAtUtc: string;
}

export interface AdminOrderTimelineEvent {
  id: string;
  orderId: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  summary: string;
  actorId: string | null;
  actorDisplayName: string | null;
  occurredAtUtc: string;
}

export interface AdminOrderReturnItem {
  id: string;
  orderItemId: string;
  productId: string;
  productVariantId: string | null;
  productName: string;
  effectiveSku: string;
  quantity: number;
  condition: string;
  destinationWarehouseId: string | null;
  restocked: boolean;
  restockMovementId: string | null;
  restockError: string | null;
}

export interface AdminOrderReturn {
  id: string;
  orderId: string;
  reason: string;
  idempotencyKey: string;
  actorId: string;
  actorDisplayName: string | null;
  createdAtUtc: string;
  items: readonly AdminOrderReturnItem[];
}

export interface AdminOrderFollowUp {
  id: string;
  orderId: string;
  kind: string;
  status: string;
  targetReference: string | null;
  lastError: string | null;
  attemptCount: number;
  createdAtUtc: string;
  lastAttemptedAtUtc: string | null;
  resolvedAtUtc: string | null;
}

export interface AdminOrderDetail {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string | null;
  customerEmail: string | null;
  status: string;
  paymentStatus: string;
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress | null;
  shippingMethodCode: string;
  shippingMethodName: string;
  couponCode: string | null;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  reservationId: string | null;
  reservationExpiresAt: string | null;
  paymentProvider: string | null;
  paymentIntentId: string | null;
  paymentFailureReason: string | null;
  cancellationReason: string | null;
  refundReason: string | null;
  shippingCarrier: string | null;
  shippingTrackingNumber: string | null;
  createdAt: string;
  updatedAt: string | null;
  paidAt: string | null;
  processingStartedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  version: string;
  requiresAttention: boolean;
  attentionReasons: readonly string[];
  permittedActions: readonly string[];
  items: readonly AdminOrderItemDetail[];
  shipments: readonly AdminOrderShipment[];
  notes: readonly AdminOrderNote[];
  timeline: readonly AdminOrderTimelineEvent[];
  returns: readonly AdminOrderReturn[];
  pendingFollowUps: readonly AdminOrderFollowUp[];
  paymentMethod?: string;
}

export interface PaymentTransaction {
  id: string;
  transactionType: string;
  isPrimaryPayment: boolean;
  provider: string;
  providerTransactionId: string;
  amount: number;
  currency: string;
  isPartialRefund: boolean;
  isExternallyInitiated: boolean;
  reason: string | null;
  providerOccurredAtUtc: string;
}

export interface RefundOperation {
  id: string;
  idempotencyKey: string;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  providerRefundId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface OrderPaymentLedger {
  orderId: string;
  primaryPaymentId: string | null;
  provider: string | null;
  status: string | null;
  externalPaymentIntentId: string | null;
  primaryAmount: number | null;
  currency: string | null;
  confirmedCapturedAmount: number;
  confirmedRefundedAmount: number;
  netConfirmedAmount: number;
  hasExceptions: boolean;
  transactions: readonly PaymentTransaction[];
  refundOperations: readonly RefundOperation[];
  paymentMethod?: string | null;
}

export interface AdminOrderSearchPayload {
  page: number;
  pageSize: number;
  search?: string | null;
  customerQuery?: string | null;
  customerId?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  minTotal?: number | null;
  maxTotal?: number | null;
  attentionOnly?: boolean;
  attentionReason?: string | null;
  sortBy?: string;
  sortDesc?: boolean;
  paymentMethod?: string | null;
}

@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private get baseUrl(): string {
    return `${this.config.apiBaseUrl}/admin/orders`;
  }

  search(payload: AdminOrderSearchPayload): Promise<OrdersPagedResult<AdminOrderListItem>> {
    return firstValueFrom(
      this.http.post<OrdersPagedResult<AdminOrderListItem>>(`${this.baseUrl}/search`, payload),
    );
  }

  getDetail(orderId: string): Promise<AdminOrderDetail> {
    return firstValueFrom(this.http.get<AdminOrderDetail>(`${this.baseUrl}/${orderId}`));
  }

  getPaymentLedger(orderId: string): Promise<OrderPaymentLedger> {
    return firstValueFrom(
      this.http.get<OrderPaymentLedger>(
        `${this.config.apiBaseUrl}/admin/payments/orders/${orderId}`,
      ),
    );
  }

  getPaymentExceptions(): Promise<PaymentExceptionsSummary> {
    return firstValueFrom(
      this.http.get<PaymentExceptionsSummary>(
        `${this.config.apiBaseUrl}/admin/payments/exceptions`,
      ),
    );
  }

  processOrder(orderId: string, version: string): Promise<AdminOrderDetail> {
    const headers = version ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(`${this.baseUrl}/${orderId}/process`, {}, { headers }),
    );
  }

  dispatchShipment(
    orderId: string,
    shipmentId: string,
    body: {
      carrier?: string | null;
      trackingNumber?: string | null;
      untrackedReason?: string | null;
    },
    version: string,
  ): Promise<AdminOrderDetail> {
    const headers = version ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(
        `${this.baseUrl}/${orderId}/shipments/${shipmentId}/dispatch`,
        body,
        { headers },
      ),
    );
  }

  deliverShipment(orderId: string, shipmentId: string, version: string): Promise<AdminOrderDetail> {
    const headers = version ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(
        `${this.baseUrl}/${orderId}/shipments/${shipmentId}/deliver`,
        {},
        { headers },
      ),
    );
  }

  cancelOrder(orderId: string, reason: string, version: string): Promise<AdminOrderDetail> {
    const headers = version ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(
        `${this.baseUrl}/${orderId}/cancel`,
        { reason },
        { headers },
      ),
    );
  }

  retryFollowUp(orderId: string, followUpId: string): Promise<AdminOrderDetail> {
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(
        `${this.baseUrl}/${orderId}/follow-ups/${followUpId}/retry`,
        {},
      ),
    );
  }

  addNote(orderId: string, body: string): Promise<AdminOrderNote> {
    return firstValueFrom(
      this.http.post<AdminOrderNote>(`${this.baseUrl}/${orderId}/notes`, { body }),
    );
  }

  recordReturn(
    orderId: string,
    payload: {
      reason: string;
      items: readonly {
        orderItemId: string;
        quantity: number;
        condition: string;
        destinationWarehouseId?: string | null;
      }[];
    },
    idempotencyKey: string,
  ): Promise<AdminOrderReturn> {
    const headers = new HttpHeaders({ 'Idempotency-Key': idempotencyKey });
    return firstValueFrom(
      this.http.post<AdminOrderReturn>(`${this.baseUrl}/${orderId}/returns`, payload, { headers }),
    );
  }

  refundOrder(orderId: string, reason: string): Promise<AdminOrderDetail> {
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(`${this.baseUrl}/${orderId}/refund`, { reason }),
    );
  }

  confirmCodPayment(
    orderId: string,
    notes: string | null,
    version: string,
  ): Promise<AdminOrderDetail> {
    const headers = version ? new HttpHeaders({ 'If-Match': `"${version}"` }) : undefined;
    return firstValueFrom(
      this.http.post<AdminOrderDetail>(
        `${this.baseUrl}/${orderId}/confirm-cod-payment`,
        { notes: notes?.trim() || null },
        { headers },
      ),
    );
  }
}
