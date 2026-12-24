import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';

export interface AdminCategorySummary {
  id: string;
  name: string;
  parentCategoryId: string | null;
  parentCategoryName: string | null;
  imageUrl: string | null;
  isVisible: boolean;
  isArchived: boolean;
  isActive: boolean;
  archivedAtUtc: string | null;
  activeChildCount: number;
  activeProductCount: number;
  totalProductCount: number;
  version: string;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface CategoryAncestor {
  id: string;
  name: string;
  isVisible: boolean;
  isArchived: boolean;
}

export interface AdminCategoryDetail {
  category: AdminCategorySummary;
  ancestors: readonly CategoryAncestor[];
  directChildren: readonly AdminCategorySummary[];
}

@Injectable({ providedIn: 'root' })
export class CategoriesApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private get baseUrl(): string {
    return `${this.config.apiBaseUrl}/catalog/admin/categories`;
  }

  list(
    search?: string,
    includeArchived = true,
    isVisible?: boolean | null,
  ): Promise<readonly AdminCategorySummary[]> {
    let params = new HttpParams().set('includeArchived', String(includeArchived));
    if (search?.trim()) params = params.set('search', search.trim());
    if (isVisible !== null && isVisible !== undefined)
      params = params.set('isVisible', String(isVisible));
    return firstValueFrom(this.http.get<readonly AdminCategorySummary[]>(this.baseUrl, { params }));
  }

  getById(id: string): Promise<AdminCategoryDetail> {
    return firstValueFrom(this.http.get<AdminCategoryDetail>(`${this.baseUrl}/${id}`));
  }

  create(payload: {
    name: string;
    parentCategoryId?: string | null;
    imageUrl?: string | null;
    isVisible: boolean;
  }): Promise<AdminCategorySummary> {
    return firstValueFrom(this.http.post<AdminCategorySummary>(this.baseUrl, payload));
  }

  update(
    id: string,
    version: string,
    payload: {
      name: string;
      parentCategoryId?: string | null;
      imageUrl?: string | null;
      isVisible: boolean;
    },
  ): Promise<AdminCategorySummary> {
    const headers = new HttpHeaders({ 'If-Match': `"${version}"` });
    return firstValueFrom(
      this.http.put<AdminCategorySummary>(`${this.baseUrl}/${id}`, payload, { headers }),
    );
  }

  setVisibility(id: string, version: string, isVisible: boolean): Promise<AdminCategorySummary> {
    const headers = new HttpHeaders({ 'If-Match': `"${version}"` });
    return firstValueFrom(
      this.http.put<AdminCategorySummary>(
        `${this.baseUrl}/${id}/visibility`,
        { isVisible },
        { headers },
      ),
    );
  }

  archive(id: string, version: string): Promise<AdminCategorySummary> {
    const headers = new HttpHeaders({ 'If-Match': `"${version}"` });
    return firstValueFrom(
      this.http.post<AdminCategorySummary>(`${this.baseUrl}/${id}/archive`, {}, { headers }),
    );
  }

  restore(
    id: string,
    version: string,
    body: { newParentCategoryId?: string | null; clearParent?: boolean } = {},
  ): Promise<AdminCategorySummary> {
    const headers = new HttpHeaders({ 'If-Match': `"${version}"` });
    return firstValueFrom(
      this.http.post<AdminCategorySummary>(`${this.baseUrl}/${id}/restore`, body, { headers }),
    );
  }
}
