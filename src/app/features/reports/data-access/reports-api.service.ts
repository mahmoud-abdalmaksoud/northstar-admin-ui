import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import { AdminCustomerListItem } from '../../customers/data-access/customers-api.service';
import {
  CategorySalesMetric,
  ConfirmedRevenueAnalytics,
  CustomerMetrics,
  InventoryAlertsSummary,
  OrdersPeriodAnalytics,
  PaymentExceptionsSummary,
  ProductSalesMetric,
} from '../../dashboard/data-access/dashboard-api.service';
import { PaymentTransaction } from '../../orders/data-access/orders-api.service';

export interface ReportMetadata {
  reportKey: string;
  preset: string;
  currency: string;
  timeZoneId: string;
  fromLocalDate: string;
  toLocalDate: string;
  fromUtc: string;
  toUtc: string;
  generatedAtUtc: string;
  coverageNote: string | null;
}

export interface SalesReport {
  metadata: ReportMetadata;
  revenue: ConfirmedRevenueAnalytics;
  orders: OrdersPeriodAnalytics;
}

export interface OrdersReport {
  metadata: ReportMetadata;
  orders: OrdersPeriodAnalytics;
}

export interface ProductsReport {
  metadata: ReportMetadata;
  topProducts: readonly ProductSalesMetric[];
  decliningProducts: readonly ProductSalesMetric[];
  hasPreviousPeriodHistory: boolean;
}

export interface CategoriesReport {
  metadata: ReportMetadata;
  categories: readonly CategorySalesMetric[];
  unassignedCategoryLineCount: number;
}

export interface InventoryMovementSummary {
  movementType: string;
  movementCount: number;
  totalQuantity: number;
  netOnHandDelta: number;
}

export interface InventoryReport {
  metadata: ReportMetadata;
  summary: {
    activeWarehouseCount: number;
    trackedInventoryRows: number;
    totalOnHand: number;
    totalReserved: number;
    totalAvailable: number;
    outOfStockSkuCount: number;
    lowStockSkuCount: number;
    unmappedSkuCount: number;
    activeReservationCount: number;
    overdueReservationCount: number;
    movementSummary: readonly InventoryMovementSummary[];
  };
  alerts: InventoryAlertsSummary;
}

export interface CustomersReport {
  metadata: ReportMetadata;
  summary: CustomerMetrics;
  topCustomers: readonly AdminCustomerListItem[];
}

export interface RefundsReport {
  metadata: ReportMetadata;
  totalRefundedAmount: number;
  refundCount: number;
  partialRefundCount: number;
  externalRefundCount: number;
  transactions: readonly PaymentTransaction[];
  exceptions: PaymentExceptionsSummary;
}

export interface EnrichedWishlistProduct {
  productId: string;
  productName: string;
  sku: string;
  categoryName: string | null;
  currentPrice: number;
  isActive: boolean;
  currentSaveCount: number;
  periodAdds: number;
  periodRemoves: number;
  netPeriodDelta: number;
  previousPeriodAdds: number;
  periodUnitsSold: number;
}

export interface WishlistDailyActivity {
  localDate: string;
  adds: number;
  removes: number;
  netDelta: number;
}

export interface WishlistInsightsReport {
  metadata: ReportMetadata;
  activityTrackingStartedAtUtc: string | null;
  hasFullPeriodCoverage: boolean;
  totalActiveSaves: number;
  distinctWishlistedProducts: number;
  periodTotalAdds: number;
  periodTotalRemoves: number;
  mostWishlisted: readonly EnrichedWishlistProduct[];
  risingProducts: readonly EnrichedWishlistProduct[];
  highWishlistLowSalesOpportunities: readonly EnrichedWishlistProduct[];
  dailyTrend: readonly WishlistDailyActivity[];
}

@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private buildParams(preset: string, fromDate?: string, toDate?: string): HttpParams {
    let params = new HttpParams().set('preset', preset);
    if (preset === 'custom' && fromDate && toDate) {
      params = params.set('fromDate', fromDate).set('toDate', toDate);
    }
    return params;
  }

  getReport<T>(key: string, preset: string, fromDate?: string, toDate?: string): Promise<T> {
    return firstValueFrom(
      this.http.get<T>(`${this.config.apiBaseUrl}/admin/reports/${key}`, {
        params: this.buildParams(preset, fromDate, toDate),
      }),
    );
  }

  async downloadCsv(
    key: string,
    preset: string,
    fromDate?: string,
    toDate?: string,
  ): Promise<void> {
    const blob = await firstValueFrom(
      this.http.get(`${this.config.apiBaseUrl}/admin/reports/${key}/export`, {
        params: this.buildParams(preset, fromDate, toDate),
        responseType: 'blob',
      }),
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `northstar-${key}-${preset}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
