import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiFailure, apiErrorInterceptor, apiFailure } from '../../../core/http/api-error';
import { CatalogApiService } from './catalog-api.service';
import { testProduct } from './catalog.testing';

describe('Catalog API contract', () => {
  let api: CatalogApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(CatalogApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('serializes false filters and omits admin-only filters in public scope', () => {
    api
      .list('browse', {
        page: 2,
        pageSize: 10,
        isFeatured: false,
        isActive: false,
        sort: 'sku',
        descending: false,
      })
      .subscribe();
    const request = http.expectOne((req) => req.url === '/api/catalog/products');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('isFeatured')).toBe('false');
    expect(request.request.params.get('sort')).toBe('SKU');
    expect(request.request.params.get('descending')).toBe('false');
    expect(request.request.params.has('isActive')).toBeFalse();
    request.flush({ items: [], page: 2, pageSize: 10, totalCount: 0 });
  });
  it('serializes semantic search, Arabic UTF-8 queries, structured filters, and autocomplete cleanly', () => {
    api
      .list('browse', {
        page: 1,
        pageSize: 20,
        search: '  فستان سهرة أنيق  ',
        minPrice: 500,
        maxPrice: 2500,
        inStockOnly: true,
        color: '  Navy ',
        sort: 'basePrice',
        descending: false,
      })
      .subscribe();
    const listReq = http.expectOne((req) => req.url === '/api/catalog/products');
    expect(listReq.request.params.get('search')).toBe('فستان سهرة أنيق');
    expect(listReq.request.params.get('minPrice')).toBe('500');
    expect(listReq.request.params.get('maxPrice')).toBe('2500');
    expect(listReq.request.params.get('inStockOnly')).toBe('true');
    expect(listReq.request.params.get('color')).toBe('Navy');
    expect(listReq.request.params.get('sort')).toBe('BasePrice');
    expect(listReq.request.params.get('descending')).toBe('false');
    listReq.flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });

    api.autocomplete('  rain  ').subscribe();
    const acReq = http.expectOne((req) => req.url === '/api/catalog/products/autocomplete');
    expect(acReq.request.params.get('q')).toBe('rain');
    expect(acReq.request.params.get('limit')).toBe('8');
    acReq.flush([]);
  });
  it('maps 429 rate-limit responses to a friendly ApiFailure without retrying', () => {
    let failure: ApiFailure | undefined;
    api
      .list('browse', {
        page: 1,
        pageSize: 20,
        search: 'rain jacket',
        sort: 'CreatedAt',
        descending: true,
      })
      .subscribe({
        error: (error: unknown) => {
          if (error instanceof ApiFailure) failure = error;
        },
      });
    http
      .expectOne((req) => req.url === '/api/catalog/products')
      .flush({}, { status: 429, statusText: 'Too Many Requests' });
    expect(failure?.status).toBe(429);
    expect(failure?.message).toContain('Too many requests');
    http.expectNone((req) => req.url === '/api/catalog/products');
  });
  it('uses the deleted visibility scope for details and reviews', () => {
    api.details('deleted', 'p').subscribe();
    const detail = http.expectOne('/api/catalog/admin/products/deleted/p');
    expect(detail.request.method).toBe('GET');
    detail.flush(testProduct());
    api.reviews('deleted', 'p', 2).subscribe();
    const reviews = http.expectOne(
      '/api/catalog/admin/products/deleted/p/reviews?page=2&pageSize=10',
    );
    expect(reviews.request.params.get('page')).toBe('2');
    reviews.flush({});
  });
  it('creates without an If-Match and preserves explicit null assignments', () => {
    api
      .create({
        name: 'Shirt',
        description: null,
        sku: 'SHIRT',
        basePrice: 0,
        discountPrice: null,
        brandId: null,
        categoryId: null,
        isFeatured: false,
      })
      .subscribe();
    const request = http.expectOne('/api/catalog/admin/products');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.has('If-Match')).toBeFalse();
    expect(request.request.body.brandId).toBeNull();
    expect(request.request.body.basePrice).toBe(0);
    request.flush({});
  });
  it('quotes the exact rowversion for stock mutations and sends positive delta unchanged', () => {
    api.stock('p', 'AAAAAAAAAAE=', 'v', 'reduce', 3).subscribe();
    const request = http.expectOne('/api/catalog/admin/products/p/variants/v/stock/reduce');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('"AAAAAAAAAAE="');
    expect(request.request.body).toEqual({ quantity: 3 });
    request.flush({});
  });
  it('uses an empty body and current precondition for restoration and image assignment', () => {
    api.restore('p', 'AAAAAAAAAAI=').subscribe();
    const restore = http.expectOne('/api/catalog/admin/products/deleted/p/restore');
    expect(restore.request.body).toBeNull();
    expect(restore.request.headers.get('If-Match')).toBe('"AAAAAAAAAAI="');
    restore.flush({});
    api.variantImage('p', 'AAAAAAAAAAM=', 'v', 'i', true).subscribe();
    const image = http.expectOne('/api/catalog/admin/products/p/variants/v/images/i');
    expect(image.request.method).toBe('PUT');
    expect(image.request.headers.get('If-Match')).toBe('"AAAAAAAAAAM="');
    image.flush({});
  });
  it('normalizes ProblemDetails and never retries a rejected mutation', () => {
    let failure: ApiFailure | undefined;
    api.status('p', 'AAAAAAAAAAE=', false).subscribe({
      error: (error: unknown) => {
        if (error instanceof ApiFailure) failure = error;
      },
    });
    http.expectOne('/api/catalog/admin/products/p/status').flush(
      {
        traceId: 'test-trace',
        errors: [{ code: 'catalog.concurrency', message: 'Changed', field: null }],
      },
      { status: 412, statusText: 'Precondition Failed' },
    );
    expect(failure?.status).toBe(412);
    expect(failure?.traceId).toBe('test-trace');
    expect(failure?.issues[0].code).toBe('catalog.concurrency');
    http.expectNone('/api/catalog/admin/products/p/status');
  });
  it('maps unauthorized access and network failures without inventing token requests', () => {
    let status: number | undefined;
    api.brands().subscribe({
      error: (error: ApiFailure) => {
        status = error.status;
      },
    });
    http.expectOne('/api/catalog/brands').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(403);
    api.categories().subscribe({
      error: (error: ApiFailure) => {
        status = error.status;
      },
    });
    http.expectOne('/api/catalog/categories').error(new ProgressEvent('error'));
    expect(status).toBe(0);
  });
  it('reads health responses as text', () => {
    api.health('ready').subscribe();
    const request = http.expectOne('/health/ready');
    expect(request.request.responseType).toBe('text');
    request.flush('Healthy');
  });
  it('explains an HTML fallback response as a connection configuration problem', () => {
    const failure = apiFailure(
      new HttpErrorResponse({ status: 200, error: '<!doctype html><html></html>' }),
    );
    expect(failure.status).toBe(200);
    expect(failure.message).toContain('unexpected response');
    expect(failure.message).toContain('restart the UI server');
  });
});
