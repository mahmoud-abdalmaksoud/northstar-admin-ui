import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ApiFailure } from '../../../core/http/api-error';
import { ProductSessionService } from './product-session.service';
import { testProduct } from './catalog.testing';
describe('Product session concurrency', () => {
  let session: ProductSessionService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProductSessionService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: 'p' })), data: of({ scope: 'admin' }) },
        },
      ],
    });
    session = TestBed.inject(ProductSessionService);
    http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/catalog/admin/products/p').flush(testProduct());
  });
  afterEach(() => http.verify());
  it('prevents duplicate writes and advances the shared version after child changes', () => {
    void session.run(
      (id, version) => session.api.stock(id, version, 'v', 'restock', 1),
      'Restocked',
    );
    void session.run(
      (id, version) => session.api.stock(id, version, 'v', 'restock', 1),
      'Restocked',
    );
    const request = http.expectOne('/api/catalog/admin/products/p/variants/v/stock/restock');
    expect(request.request.headers.get('If-Match')).toBe('"AAAAAAAAAAE="');
    request.flush({ productId: 'p', version: 'AAAAAAAAAAI=', resourceId: 'v' });
    http
      .expectOne('/api/catalog/admin/products/p')
      .flush({ ...testProduct(), version: 'AAAAAAAAAAI=' });
    void session.run((id, version) => session.api.status(id, version, false), 'Deactivated');
    const second = http.expectOne('/api/catalog/admin/products/p/status');
    expect(second.request.headers.get('If-Match')).toBe('"AAAAAAAAAAI="');
    second.flush({ productId: 'p', version: 'AAAAAAAAAAM=', resourceId: null });
    http
      .expectOne('/api/catalog/admin/products/p')
      .flush({ ...testProduct(), version: 'AAAAAAAAAAM=' });
  });
  it('blocks further writes after a concurrency conflict until explicit reload', () => {
    session.failure.set(new ApiFailure(412, 'Changed'));
    void session.run((id, version) => session.api.status(id, version, false), 'Deactivated');
    http.expectNone('/api/catalog/admin/products/p/status');
    expect(session.blocked()).toBeTrue();
    session.reload();
    http.expectOne('/api/catalog/admin/products/p').flush(testProduct());
    expect(session.blocked()).toBeFalse();
  });
  it('blocks uncertain-outcome writes after a network failure', () => {
    session.failure.set(new ApiFailure(0, 'Offline'));
    expect(session.blocked()).toBeTrue();
  });
});
