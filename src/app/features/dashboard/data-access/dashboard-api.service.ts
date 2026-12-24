import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';

export interface DashboardOrderListItem {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string | null;
  customerEmail: string | null;
  status: string;
  paymentStatus: string;
  itemCount: number;
  totalAmount: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  requiresAttention: boolean;
  attentionReasons: readonly string[];
}

export interface OrderAttentionSummary {
  asOfUtc: string;
  totalOrders: number;
  pendingPaymentOrders: number;
  totalRequiringAttention: number;
  paidReadyToProcessCount: number;
  paidOverdueCount: number;
  processingOverdueCount: number;
  shippedOverdueCount: number;
  pendingFollowUpsCount: number;
  recentPaymentFailedCount: number;
  attentionOrders: readonly DashboardOrderListItem[];
  recentOrders: readonly DashboardOrderListItem[];
}

export interface PaymentExceptionItem {
  kind: string;
  orderId: string | null;
  paymentId: string | null;
  referenceId: string;
  amount: number | null;
  currency: string | null;
  summary: string;
  occurredAtUtc: string;
}

export interface PaymentExceptionsSummary {
  asOfUtc: string;
  totalExceptions: number;
  ambiguousRefundCount: number;
  failedRefundCount: number;
  lateOrDuplicateCaptureCount: number;
  unmatchedWebhookCount: number;
  lastReconciledAtUtc: string | null;
  reconciliationStatus: string;
  items: readonly PaymentExceptionItem[];
}

export interface RecentCatalogProduct {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  isActive: boolean;
  categoryName: string | null;
  createdAtUtc: string;
}

export interface CatalogMetrics {
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  deletedProducts: number;
  activeCategories: number;
  hiddenCategories: number;
  archivedCategories: number;
  recentlyAddedProducts: readonly RecentCatalogProduct[];
}

export interface SkuStockAlert {
  productId: string;
  productVariantId: string | null;
  productName: string;
  sku: string;
  variantLabel: string | null;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  maxSingleWarehouseAvailable: number;
  effectiveThreshold: number;
  alertType: string;
}

export interface InventoryAlertsSummary {
  asOfUtc: string;
  defaultLowStockThreshold: number;
  outOfStockSkuCount: number;
  lowStockSkuCount: number;
  unmappedSkuCount: number;
  expiredActiveReservationCount: number;
  outOfStockSkus: readonly SkuStockAlert[];
  lowStockSkus: readonly SkuStockAlert[];
  unmappedSkus: readonly SkuStockAlert[];
}

export interface CustomerDirectoryItem {
  userId: string;
  email: string;
  fullName: string | null;
  registeredAtUtc: string | null;
  isRegistrationDateUnknown: boolean;
  status: string;
}

export interface CustomerMetrics {
  totalCustomers: number;
  activeCustomers: number;
  suspendedCustomers: number;
  registeredInPeriod: number;
  unknownRegistrationDateCount: number;
  recentlyRegistered: readonly CustomerDirectoryItem[];
}

export interface DashboardOperations {
  asOfUtc: string;
  storeCurrency: string;
  storeTimeZoneId: string;
  orders: OrderAttentionSummary | null;
  paymentExceptions: PaymentExceptionsSummary | null;
  catalog: CatalogMetrics | null;
  inventoryAlerts: InventoryAlertsSummary | null;
  customers: CustomerMetrics | null;
  sectionErrors: Record<string, string>;
}

export interface RevenueDailyPoint {
  localDate: string;
  grossReceipts: number;
  refunds: number;
  netReceipts: number;
  captureCount: number;
  refundCount: number;
}

export interface ConfirmedRevenueAnalytics {
  currency: string;
  confirmedGrossReceipts: number;
  confirmedRefunds: number;
  confirmedNetReceipts: number;
  confirmedCaptureCount: number;
  confirmedRefundCount: number;
  partialRefundCount: number;
  externalRefundCount: number;
  lateOrDuplicateCaptureCount: number;
  confirmedAov: number;
  previousGrossReceipts: number;
  previousNetReceipts: number;
  dailySeries: readonly RevenueDailyPoint[];
  openExceptionCount: number;
  lastReconciledAtUtc: string | null;
  reconciliationStatus: string;
}

export interface OrdersDailyPoint {
  localDate: string;
  orderCount: number;
  paidOrderCount: number;
  bookedGrossRevenue: number;
}

export interface ProductSalesMetric {
  productId: string;
  productName: string;
  sku: string;
  categoryId: string | null;
  categoryName: string;
  unitsSold: number;
  orderCount: number;
  bookedRevenue: number;
  previousUnitsSold: number;
  previousBookedRevenue: number;
}

export interface CategorySalesMetric {
  categoryId: string | null;
  categoryName: string;
  isUnknownCategory: boolean;
  unitsSold: number;
  orderCount: number;
  bookedRevenue: number;
}

export interface OrdersPeriodAnalytics {
  totalOrders: number;
  paidOrFulfilledOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  refundedOrders: number;
  paymentFailedOrders: number;
  bookedGrossRevenue: number;
  statusBreakdown: Record<string, number>;
  dailySeries: readonly OrdersDailyPoint[];
  topProducts: readonly ProductSalesMetric[];
  decliningProducts: readonly ProductSalesMetric[];
  topCategories: readonly CategorySalesMetric[];
  unassignedCategoryLineCount: number;
  hasPreviousPeriodHistory: boolean;
}

export interface DashboardAnalytics {
  preset: string;
  storeCurrency: string;
  storeTimeZoneId: string;
  fromLocalDate: string;
  toLocalDate: string;
  fromUtc: string;
  toUtc: string;
  revenue: ConfirmedRevenueAnalytics | null;
  orders: OrdersPeriodAnalytics | null;
  catalog: CatalogMetrics | null;
  customers: CustomerMetrics | null;
  sectionErrors: Record<string, string>;
}

@Injectable({ providedIn: 'root' })
export class DashboardApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  getOperations(): Promise<DashboardOperations> {
    return firstValueFrom(
      this.http.get<DashboardOperations>(`${this.config.apiBaseUrl}/admin/dashboard/operations`),
    );
  }

  getAnalytics(preset: string, fromDate?: string, toDate?: string): Promise<DashboardAnalytics> {
    let params = new HttpParams().set('preset', preset);
    if (preset === 'custom' && fromDate && toDate) {
      params = params.set('fromDate', fromDate).set('toDate', toDate);
    }
    return firstValueFrom(
      this.http.get<DashboardAnalytics>(`${this.config.apiBaseUrl}/admin/dashboard/analytics`, {
        params,
      }),
    );
  }
}
