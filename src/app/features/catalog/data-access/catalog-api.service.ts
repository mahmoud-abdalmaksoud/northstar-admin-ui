import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';
import {
  AddImageInput,
  AddVariantInput,
  Brand,
  CatalogScope,
  Category,
  ImageInput,
  LookupKind,
  Mutation,
  Page,
  ProductDetails,
  ProductInput,
  ProductQuery,
  ProductReviews,
  ProductSort,
  ProductSuggestion,
  ProductSummary,
  ReviewInput,
  VariantInput,
} from './catalog.models';

const CANONICAL_SORT: Record<string, 'CreatedAt' | 'Name' | 'SKU' | 'BasePrice' | 'AverageRating'> =
  {
    createdat: 'CreatedAt',
    name: 'Name',
    sku: 'SKU',
    baseprice: 'BasePrice',
    averagerating: 'AverageRating',
  };

function normalizeSort(sort: ProductSort): string {
  return CANONICAL_SORT[sort.toLowerCase()] ?? sort;
}

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly base = this.config.baseUrl;
  productsPath(scope: CatalogScope): string {
    return `${this.base}/${scope === 'browse' ? 'products' : scope === 'deleted' ? 'admin/products/deleted' : 'admin/products'}`;
  }
  list(scope: CatalogScope, query: ProductQuery): Observable<Page<ProductSummary>> {
    let params = new HttpParams();
    for (const [key, rawValue] of Object.entries(query)) {
      if (rawValue === undefined || rawValue === null) continue;
      if (key === 'isActive' && scope !== 'admin') continue;
      if (typeof rawValue === 'string') {
        const trimmed = rawValue.trim();
        if (!trimmed) continue;
        const normalized =
          key === 'sort' ? normalizeSort(trimmed as ProductSort) : trimmed.slice(0, 200);
        params = params.set(key, normalized);
        continue;
      }
      if (typeof rawValue === 'number' && !Number.isFinite(rawValue)) continue;
      params = params.set(key, String(rawValue));
    }
    return this.http.get<Page<ProductSummary>>(this.productsPath(scope), { params });
  }
  autocomplete(query: string, limit = 8): Observable<ProductSuggestion[]> {
    const trimmed = query.trim().slice(0, 200);
    if (!trimmed) return of([]);
    const clampedLimit = Math.min(20, Math.max(1, Math.trunc(limit)));
    const params = new HttpParams().set('q', trimmed).set('limit', String(clampedLimit));
    return this.http.get<ProductSuggestion[]>(`${this.base}/products/autocomplete`, { params });
  }
  details(scope: CatalogScope, id: string): Observable<ProductDetails> {
    return this.http.get<ProductDetails>(`${this.productsPath(scope)}/${encodeURIComponent(id)}`);
  }
  reviews(
    scope: CatalogScope,
    id: string,
    page: number,
    pageSize = 10,
  ): Observable<ProductReviews> {
    return this.http.get<ProductReviews>(
      `${this.productsPath(scope)}/${encodeURIComponent(id)}/reviews`,
      { params: { page, pageSize } },
    );
  }
  brands(): Observable<Brand[]> {
    return this.http.get<Brand[]>(`${this.base}/brands`);
  }
  categories(): Observable<Category[]> {
    return this.http.get<Category[]>(`${this.base}/categories`);
  }
  createLookup(kind: LookupKind, name: string): Observable<Brand | Category> {
    return this.http.post<Brand | Category>(`${this.base}/admin/${kind}`, { name });
  }
  create(input: ProductInput): Observable<Mutation> {
    return this.http.post<Mutation>(this.productsPath('admin'), input);
  }
  update(id: string, version: string, input: ProductInput): Observable<Mutation> {
    return this.write('PUT', id, version, '', input);
  }
  status(id: string, version: string, isActive: boolean): Observable<Mutation> {
    return this.write('PUT', id, version, '/status', { isActive });
  }
  delete(id: string, version: string): Observable<Mutation> {
    return this.write('DELETE', id, version);
  }
  restore(id: string, version: string): Observable<Mutation> {
    return this.http.post<Mutation>(
      `${this.productsPath('deleted')}/${encodeURIComponent(id)}/restore`,
      null,
      { headers: this.versionHeaders(version) },
    );
  }
  addVariant(id: string, version: string, input: AddVariantInput): Observable<Mutation> {
    return this.write('POST', id, version, '/variants', input);
  }
  updateVariant(
    id: string,
    version: string,
    variantId: string,
    input: VariantInput,
  ): Observable<Mutation> {
    return this.write('PUT', id, version, `/variants/${encodeURIComponent(variantId)}`, input);
  }
  removeVariant(id: string, version: string, variantId: string): Observable<Mutation> {
    return this.write('DELETE', id, version, `/variants/${encodeURIComponent(variantId)}`);
  }
  variantStatus(
    id: string,
    version: string,
    variantId: string,
    isActive: boolean,
  ): Observable<Mutation> {
    return this.write('PUT', id, version, `/variants/${encodeURIComponent(variantId)}/status`, {
      isActive,
    });
  }
  stock(
    id: string,
    version: string,
    variantId: string,
    operation: 'restock' | 'reduce',
    quantity: number,
  ): Observable<Mutation> {
    return this.write(
      'POST',
      id,
      version,
      `/variants/${encodeURIComponent(variantId)}/stock/${operation}`,
      { quantity },
    );
  }
  addImage(id: string, version: string, input: AddImageInput): Observable<Mutation> {
    return this.write('POST', id, version, '/images', input);
  }
  updateImage(
    id: string,
    version: string,
    imageId: string,
    input: ImageInput,
  ): Observable<Mutation> {
    return this.write('PUT', id, version, `/images/${encodeURIComponent(imageId)}`, input);
  }
  removeImage(id: string, version: string, imageId: string): Observable<Mutation> {
    return this.write('DELETE', id, version, `/images/${encodeURIComponent(imageId)}`);
  }
  primaryImage(id: string, version: string, imageId: string): Observable<Mutation> {
    return this.write('PUT', id, version, `/images/${encodeURIComponent(imageId)}/primary`);
  }
  variantImage(
    id: string,
    version: string,
    variantId: string,
    imageId: string,
    assign: boolean,
  ): Observable<Mutation> {
    return this.write(
      assign ? 'PUT' : 'DELETE',
      id,
      version,
      `/variants/${encodeURIComponent(variantId)}/images/${encodeURIComponent(imageId)}`,
    );
  }
  addReview(id: string, version: string, input: ReviewInput): Observable<Mutation> {
    return this.write('POST', id, version, '/reviews', input);
  }
  removeReview(id: string, version: string, reviewId: string): Observable<Mutation> {
    return this.write('DELETE', id, version, `/reviews/${encodeURIComponent(reviewId)}`);
  }
  health(probe: 'live' | 'ready'): Observable<string> {
    return this.http.get(`${this.config.healthUrl}/${probe}`, { responseType: 'text' });
  }
  private versionHeaders(version: string): HttpHeaders {
    return new HttpHeaders({ 'If-Match': `"${version}"` });
  }
  private write(
    method: 'POST' | 'PUT' | 'DELETE',
    id: string,
    version: string,
    suffix = '',
    body: unknown = null,
  ): Observable<Mutation> {
    return this.http.request<Mutation>(
      method,
      `${this.productsPath('admin')}/${encodeURIComponent(id)}${suffix}`,
      { body, headers: this.versionHeaders(version) },
    );
  }
}
