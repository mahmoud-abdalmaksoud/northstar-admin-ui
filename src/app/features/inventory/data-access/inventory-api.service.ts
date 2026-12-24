import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import { InventoryAlertsSummary } from '../../dashboard/data-access/dashboard-api.service';

export interface InventoryPagedResult<T> {
  items: readonly T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface WarehouseLocation {
  addressLine: string;
  city: string;
  stateOrProvince: string | null;
  postalCode: string | null;
  country: string;
}

export interface WarehouseDto {
  id: string;
  code: string;
  name: string;
  location: WarehouseLocation;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
}

export interface InventoryItemDto {
  id: string;
  productId: string;
  productVariantId: string | null;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseIsActive: boolean;
  onHandQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface ProductInventoryDto {
  productId: string;
  productVariantId: string | null;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  warehouseStocks: readonly InventoryItemDto[];
}

export interface StockMovementDto {
  id: string;
  inventoryItemId: string;
  productId: string;
  productVariantId: string | null;
  warehouseId: string;
  warehouseCode: string;
  movementType: string;
  quantity: number;
  onHandDelta: number;
  reservedDelta: number;
  onHandAfter: number;
  reservedAfter: number;
  referenceId: string | null;
  referenceType: string;
  reason: string;
  occurredAt: string;
  actorId: string;
}

export interface ReconciliationRow {
  productId: string;
  productVariantId: string | null;
  productName: string;
  sku: string;
  variantLabel: string | null;
  legacyCatalogStock: number;
  inventoryOnHand: number;
  inventoryReserved: number;
  inventoryAvailable: number;
  proposedOpeningAdjustment: number;
  status: string;
}

export interface ReconciliationPreview {
  generatedAtUtc: string;
  defaultTargetWarehouseId: string | null;
  defaultTargetWarehouseCode: string | null;
  totalSellableOffers: number;
  unmappedCount: number;
  discrepancyCount: number;
  rows: readonly ReconciliationRow[];
}

export interface ReconciliationApplyResult {
  batchId: string;
  warehouseId: string;
  appliedCount: number;
  skippedAlreadyAppliedCount: number;
  appliedAtUtc: string;
}

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private get invUrl(): string {
    return `${this.config.apiBaseUrl}/inventory`;
  }

  private get whUrl(): string {
    return `${this.config.apiBaseUrl}/warehouses`;
  }

  private nextKey(prefix: string): HttpHeaders {
    const token =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return new HttpHeaders({ 'Idempotency-Key': `${prefix}-${token}` });
  }

  listItems(query: {
    page?: number;
    pageSize?: number;
    productId?: string;
    warehouseId?: string;
    inStockOnly?: boolean | null;
    sort?: string;
    descending?: boolean;
  }): Promise<InventoryPagedResult<InventoryItemDto>> {
    let params = new HttpParams()
      .set('page', String(query.page ?? 1))
      .set('pageSize', String(query.pageSize ?? 20))
      .set('descending', String(query.descending ?? true));
    if (query.productId) params = params.set('productId', query.productId);
    if (query.warehouseId) params = params.set('warehouseId', query.warehouseId);
    if (query.inStockOnly !== null && query.inStockOnly !== undefined) {
      params = params.set('inStockOnly', String(query.inStockOnly));
    }
    if (query.sort) params = params.set('sort', query.sort);
    return firstValueFrom(
      this.http.get<InventoryPagedResult<InventoryItemDto>>(this.invUrl, { params }),
    );
  }

  getByProduct(productId: string, productVariantId?: string | null): Promise<ProductInventoryDto> {
    let params = new HttpParams();
    if (productVariantId) params = params.set('productVariantId', productVariantId);
    return firstValueFrom(
      this.http.get<ProductInventoryDto>(`${this.invUrl}/${productId}`, { params }),
    );
  }

  listMovements(query: {
    page?: number;
    pageSize?: number;
    productId?: string;
    warehouseId?: string;
    movementType?: string;
  }): Promise<InventoryPagedResult<StockMovementDto>> {
    let params = new HttpParams()
      .set('page', String(query.page ?? 1))
      .set('pageSize', String(query.pageSize ?? 20));
    if (query.warehouseId) params = params.set('warehouseId', query.warehouseId);
    if (query.movementType) params = params.set('movementType', query.movementType);
    const url = query.productId
      ? `${this.invUrl}/${query.productId}/movements`
      : `${this.invUrl}/movements`;
    return firstValueFrom(this.http.get<InventoryPagedResult<StockMovementDto>>(url, { params }));
  }

  getAlertsSummary(warehouseId?: string): Promise<InventoryAlertsSummary> {
    let params = new HttpParams();
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return firstValueFrom(
      this.http.get<InventoryAlertsSummary>(`${this.invUrl}/alerts/summary`, { params }),
    );
  }

  previewReconciliation(targetWarehouseId?: string): Promise<ReconciliationPreview> {
    let params = new HttpParams();
    if (targetWarehouseId) params = params.set('targetWarehouseId', targetWarehouseId);
    return firstValueFrom(
      this.http.get<ReconciliationPreview>(`${this.invUrl}/reconciliation/preview`, { params }),
    );
  }

  applyReconciliation(
    batchId: string,
    targetWarehouseId: string,
  ): Promise<ReconciliationApplyResult> {
    return firstValueFrom(
      this.http.post<ReconciliationApplyResult>(`${this.invUrl}/reconciliation/apply`, {
        batchId,
        targetWarehouseId,
      }),
    );
  }

  receiveStock(payload: {
    productId: string;
    productVariantId?: string | null;
    warehouseId: string;
    quantity: number;
    reason: string;
    lowStockThreshold?: number | null;
  }): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`${this.invUrl}/receive`, payload, { headers: this.nextKey('rcv') }),
    );
  }

  adjustStock(payload: {
    productId: string;
    productVariantId?: string | null;
    warehouseId: string;
    quantityDelta: number;
    reason: string;
  }): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`${this.invUrl}/adjust`, payload, { headers: this.nextKey('adj') }),
    );
  }

  decreaseStock(payload: {
    productId: string;
    productVariantId?: string | null;
    warehouseId: string;
    quantity: number;
    movementType: 'StockOut' | 'DamagedStock';
    reason: string;
  }): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`${this.invUrl}/decrease`, payload, { headers: this.nextKey('dec') }),
    );
  }

  transferStock(payload: {
    productId: string;
    productVariantId?: string | null;
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    quantity: number;
    reason: string;
  }): Promise<unknown> {
    return firstValueFrom(
      this.http.post(`${this.invUrl}/transfer`, payload, { headers: this.nextKey('xfr') }),
    );
  }

  setThreshold(payload: {
    productId: string;
    productVariantId?: string | null;
    warehouseId: string;
    lowStockThreshold: number | null;
  }): Promise<InventoryItemDto> {
    return firstValueFrom(this.http.put<InventoryItemDto>(`${this.invUrl}/threshold`, payload));
  }

  listWarehouses(
    isActive?: boolean | null,
    page = 1,
    pageSize = 50,
  ): Promise<InventoryPagedResult<WarehouseDto>> {
    let params = new HttpParams().set('page', String(page)).set('pageSize', String(pageSize));
    if (isActive !== null && isActive !== undefined)
      params = params.set('isActive', String(isActive));
    return firstValueFrom(
      this.http.get<InventoryPagedResult<WarehouseDto>>(this.whUrl, { params }),
    );
  }

  createWarehouse(payload: {
    code: string;
    name: string;
    addressLine: string;
    city: string;
    stateOrProvince?: string | null;
    postalCode?: string | null;
    country: string;
  }): Promise<WarehouseDto> {
    return firstValueFrom(this.http.post<WarehouseDto>(this.whUrl, payload));
  }

  updateWarehouse(
    id: string,
    payload: {
      name: string;
      addressLine: string;
      city: string;
      stateOrProvince?: string | null;
      postalCode?: string | null;
      country: string;
    },
  ): Promise<WarehouseDto> {
    return firstValueFrom(this.http.put<WarehouseDto>(`${this.whUrl}/${id}`, payload));
  }

  setWarehouseStatus(id: string, activate: boolean): Promise<WarehouseDto> {
    const action = activate ? 'activate' : 'deactivate';
    return firstValueFrom(this.http.post<WarehouseDto>(`${this.whUrl}/${id}/${action}`, {}));
  }
}
