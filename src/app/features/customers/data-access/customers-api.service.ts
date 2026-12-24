import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import { AdminOrderListItem, OrdersPagedResult } from '../../orders/data-access/orders-api.service';

export interface AdminCustomerListItem {
  userId: string;
  email: string;
  fullName: string | null;
  registeredAtUtc: string | null;
  isRegistrationDateUnknown: boolean;
  status: string;
  suspendedAtUtc: string | null;
  suspensionReason: string | null;
  orderCount: number;
  paidOrderCount: number;
  confirmedGrossSpend: number;
  confirmedRefunds: number;
  confirmedNetSpend: number;
  lastOrderAtUtc: string | null;
}

export interface AdminCustomerPage {
  items: readonly AdminCustomerListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface CustomerStatusHistory {
  id: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  actorId: string;
  occurredAtUtc: string;
}

export interface AdminCustomerDetail extends AdminCustomerListItem {
  statusHistory: readonly CustomerStatusHistory[];
  recentOrders: OrdersPagedResult<AdminOrderListItem>;
}

@Injectable({ providedIn: 'root' })
export class CustomersApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private get baseUrl(): string {
    return `${this.config.apiBaseUrl}/admin/customers`;
  }

  search(payload: {
    search?: string | null;
    status?: string | null;
    registeredFromUtc?: string | null;
    registeredToUtc?: string | null;
    page: number;
    pageSize: number;
  }): Promise<AdminCustomerPage> {
    return firstValueFrom(this.http.post<AdminCustomerPage>(`${this.baseUrl}/search`, payload));
  }

  getDetail(customerId: string, ordersPage = 1, ordersPageSize = 10): Promise<AdminCustomerDetail> {
    const params = new HttpParams()
      .set('ordersPage', String(ordersPage))
      .set('ordersPageSize', String(ordersPageSize));
    return firstValueFrom(
      this.http.get<AdminCustomerDetail>(`${this.baseUrl}/${encodeURIComponent(customerId)}`, {
        params,
      }),
    );
  }

  suspend(customerId: string, reason: string): Promise<AdminCustomerDetail> {
    return firstValueFrom(
      this.http.post<AdminCustomerDetail>(
        `${this.baseUrl}/${encodeURIComponent(customerId)}/suspend`,
        {
          reason,
        },
      ),
    );
  }

  reactivate(customerId: string, reason: string): Promise<AdminCustomerDetail> {
    return firstValueFrom(
      this.http.post<AdminCustomerDetail>(
        `${this.baseUrl}/${encodeURIComponent(customerId)}/reactivate`,
        {
          reason,
        },
      ),
    );
  }
}
