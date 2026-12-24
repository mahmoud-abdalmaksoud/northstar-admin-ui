import { DecimalPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { CatalogApiService } from '../../data-access/catalog-api.service';
import {
  CatalogScope,
  Page,
  ProductQuery,
  ProductSort,
  ProductSuggestion,
  ProductSummary,
} from '../../data-access/catalog.models';
import { ApiFailure } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { loadState } from '../../../../shared/load-state';

type UiSort = 'createdAt' | 'name' | 'sku' | 'basePrice' | 'averageRating';

interface AutocompleteView {
  status: 'idle' | 'loading' | 'ready' | 'rate-limited';
  items: ProductSuggestion[];
}

function parseUiSort(value: string | null): UiSort {
  switch (value?.toLowerCase()) {
    case 'name':
      return 'name';
    case 'sku':
      return 'sku';
    case 'baseprice':
      return 'basePrice';
    case 'averagerating':
      return 'averageRating';
    default:
      return 'createdAt';
  }
}

function parseOptionalNumber(raw: string | number | null | undefined): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : undefined;
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DecimalPipe, DatePipe, ApiErrorComponent],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductListComponent {
  private readonly api = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly refresh = new BehaviorSubject(0);

  readonly moreFilters = signal(false);
  readonly lastData = signal<Page<ProductSummary> | null>(null);
  readonly currentQuery = signal<ProductQuery>({
    page: 1,
    pageSize: 20,
    sort: 'createdAt',
    descending: true,
  });

  readonly draftSearch = signal('');
  readonly suggestionsOpen = signal(false);
  readonly activeSuggestionIndex = signal(-1);

  readonly scope = toSignal(this.route.data.pipe(map((data) => data['scope'] as CatalogScope)), {
    initialValue: 'admin',
  });
  readonly title = computed(() =>
    this.scope() === 'deleted'
      ? 'Deleted products'
      : this.scope() === 'browse'
        ? 'Active catalog'
        : 'Products',
  );
  readonly baseRoute = computed(() =>
    this.scope() === 'deleted' ? '/deleted' : this.scope() === 'browse' ? '/browse' : '/products',
  );
  readonly isRelevanceRanked = computed(() => {
    const q = this.currentQuery();
    return (
      this.scope() === 'browse' &&
      !!q.search?.trim() &&
      (q.sort === undefined || q.sort.toLowerCase() === 'createdat') &&
      q.descending !== false
    );
  });

  readonly form = this.fb.group({
    search: ['', Validators.maxLength(200)],
    brandId: '',
    categoryId: '',
    isFeatured: '',
    isActive: '',
    minPrice: '',
    maxPrice: '',
    color: ['', Validators.maxLength(60)],
    inStockOnly: false,
    sort: 'createdAt' as UiSort,
    descending: true,
    pageSize: 20,
  });

  readonly lookups = toSignal(
    this.refresh.pipe(
      switchMap(() =>
        loadState(forkJoin({ brands: this.api.brands(), categories: this.api.categories() })),
      ),
    ),
  );

  private readonly autocompleteInput = computed(() => {
    if (this.scope() !== 'browse' || !this.suggestionsOpen()) return '';
    return this.draftSearch().trim().slice(0, 200);
  });

  readonly autocomplete = toSignal(
    toObservable(this.autocompleteInput).pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((term) => {
        if (term.length < 2) {
          return of<AutocompleteView>({ status: 'idle', items: [] });
        }
        return this.api.autocomplete(term, 8).pipe(
          map((items): AutocompleteView => ({ status: 'ready', items })),
          startWith<AutocompleteView>({ status: 'loading', items: [] }),
          catchError((error: unknown) => {
            const isRateLimited = error instanceof ApiFailure && error.status === 429;
            return of<AutocompleteView>({
              status: isRateLimited ? 'rate-limited' : 'ready',
              items: [],
            });
          }),
        );
      }),
    ),
    { initialValue: { status: 'idle', items: [] } as AutocompleteView },
  );

  readonly showAutocomplete = computed(
    () =>
      this.scope() === 'browse' &&
      this.suggestionsOpen() &&
      this.draftSearch().trim().length >= 2 &&
      this.autocomplete().status !== 'idle',
  );

  readonly activeDescendantId = computed(() => {
    const idx = this.activeSuggestionIndex();
    return this.showAutocomplete() && idx >= 0 ? `catalog-suggestion-${idx}` : null;
  });

  readonly state = toSignal(
    combineLatest([this.route.queryParamMap, this.route.data, this.refresh]).pipe(
      map(([params]) => this.parse(params)),
      tap((query) => {
        this.currentQuery.set(query);
        const searchValue = query.search ?? '';
        this.draftSearch.set(searchValue);
        this.form.patchValue(
          {
            search: searchValue,
            brandId: query.brandId ?? '',
            categoryId: query.categoryId ?? '',
            isFeatured: query.isFeatured === undefined ? '' : String(query.isFeatured),
            isActive: query.isActive === undefined ? '' : String(query.isActive),
            minPrice: query.minPrice === undefined ? '' : String(query.minPrice),
            maxPrice: query.maxPrice === undefined ? '' : String(query.maxPrice),
            color: query.color ?? '',
            inStockOnly: query.inStockOnly ?? false,
            sort: parseUiSort(query.sort ?? null),
            descending: query.descending ?? true,
            pageSize: query.pageSize,
          },
          { emitEvent: false },
        );
        if (
          query.brandId ||
          query.categoryId ||
          query.isFeatured !== undefined ||
          query.isActive !== undefined ||
          query.minPrice !== undefined ||
          query.maxPrice !== undefined ||
          query.inStockOnly ||
          query.color
        ) {
          this.moreFilters.set(true);
        }
      }),
      switchMap((query) =>
        loadState(this.api.list(this.scope(), query)).pipe(
          tap((res) => {
            if (res.status === 'success') {
              this.lastData.set(res.data);
            }
          }),
        ),
      ),
    ),
  );

  onSearchInput(value: string): void {
    this.draftSearch.set(value);
    this.activeSuggestionIndex.set(-1);
    if (this.scope() === 'browse') {
      this.suggestionsOpen.set(true);
    }
  }

  onSearchFocus(): void {
    if (this.scope() === 'browse') {
      this.suggestionsOpen.set(true);
      this.activeSuggestionIndex.set(-1);
    }
  }

  onSearchBlur(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    const current = event.currentTarget as HTMLElement | null;
    if (!next || !current?.contains(next)) {
      this.suggestionsOpen.set(false);
      this.activeSuggestionIndex.set(-1);
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.suggestionsOpen.set(false);
      this.activeSuggestionIndex.set(-1);
      return;
    }
    if (!this.showAutocomplete()) return;
    const items = this.autocomplete().items;
    const totalOptions = items.length + 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeSuggestionIndex.set((this.activeSuggestionIndex() + 1) % totalOptions);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = this.activeSuggestionIndex();
      this.activeSuggestionIndex.set(prev <= 0 ? totalOptions - 1 : prev - 1);
    } else if (event.key === 'Enter' && this.activeSuggestionIndex() >= 0) {
      event.preventDefault();
      const idx = this.activeSuggestionIndex();
      if (idx < items.length) {
        this.closeAutocomplete();
        void this.router.navigate([this.baseRoute(), items[idx].id]);
      } else {
        this.apply(1);
      }
    }
  }

  closeAutocomplete(): void {
    this.suggestionsOpen.set(false);
    this.activeSuggestionIndex.set(-1);
  }

  reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }

  apply(page = 1): void {
    if (this.form.invalid) return;
    this.closeAutocomplete();
    const values = this.form.getRawValue();
    const minPrice = parseOptionalNumber(values.minPrice);
    const maxPrice = parseOptionalNumber(values.maxPrice);
    const trimmedColor = values.color.trim().slice(0, 60);
    const trimmedSearch = values.search.trim().slice(0, 200);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page,
        pageSize: values.pageSize,
        sort: values.sort,
        descending: values.descending,
        search: trimmedSearch || null,
        brandId: values.brandId || null,
        categoryId: values.categoryId || null,
        isFeatured: values.isFeatured || null,
        isActive: this.scope() === 'admin' ? values.isActive || null : null,
        minPrice: minPrice !== undefined ? minPrice : null,
        maxPrice: maxPrice !== undefined ? maxPrice : null,
        inStockOnly: values.inStockOnly ? true : null,
        color: trimmedColor || null,
      },
    });
  }

  reset(): void {
    this.closeAutocomplete();
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  changePage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  totalPages(total: number, size: number): number {
    return Math.max(1, Math.ceil(total / size));
  }

  private parse(params: ParamMap): ProductQuery {
    const sort = parseUiSort(params.get('sort'));
    const page = Number(params.get('page') ?? 1);
    const pageSize = Number(params.get('pageSize') ?? 20);
    const rawSearch = (params.get('search') ?? '').trim().slice(0, 200);
    const rawColor = (params.get('color') ?? '').trim().slice(0, 60);
    return {
      page: Number.isInteger(page) && page >= 1 && page <= 21474836 ? page : 1,
      pageSize: [10, 20, 50, 100].includes(pageSize) ? pageSize : 20,
      search: rawSearch || undefined,
      brandId: params.get('brandId') || undefined,
      categoryId: params.get('categoryId') || undefined,
      isFeatured: ['true', 'false'].includes(params.get('isFeatured') ?? '')
        ? params.get('isFeatured') === 'true'
        : undefined,
      isActive: ['true', 'false'].includes(params.get('isActive') ?? '')
        ? params.get('isActive') === 'true'
        : undefined,
      minPrice: parseOptionalNumber(params.get('minPrice')),
      maxPrice: parseOptionalNumber(params.get('maxPrice')),
      inStockOnly: params.get('inStockOnly') === 'true' ? true : undefined,
      color: rawColor || undefined,
      sort: sort as ProductSort,
      descending: params.get('descending') !== 'false',
    };
  }
}
