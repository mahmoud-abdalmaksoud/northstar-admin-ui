import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_CONFIG } from '../configuration/api-config';
import { ADMIN_PERMISSIONS } from './staff-auth.models';
import { StaffAuthService } from './staff-auth.service';

describe('StaffAuthService', () => {
  let service: StaffAuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: '/api/catalog', apiBaseUrl: '/api', healthBaseUrl: '' },
        },
      ],
    });
    service = TestBed.inject(StaffAuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('keeps access tokens in memory only and evaluates permissions and fresh MFA', async () => {
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.hasFreshMfa()).toBeFalse();

    const verifyPromise = service.verifyMfa('challenge-1', '123456');
    const req = http.expectOne('/api/admin/auth/mfa/verify');
    expect(req.request.withCredentials).toBeTrue();
    req.flush({
      accessToken: 'memory-only-jwt',
      expiresAtUtc: new Date(Date.now() + 600_000).toISOString(),
      session: {
        staffId: 's1',
        userId: 'u1',
        sessionId: 'sess-1',
        email: 'admin@northstar.test',
        displayName: 'Admin User',
        roles: ['OrderManager'],
        permissions: [ADMIN_PERMISSIONS.dashboardView, ADMIN_PERMISSIONS.ordersRead],
        mfaVerifiedAtUtc: new Date().toISOString(),
        permissionVersion: 1,
      },
    });
    await verifyPromise;

    expect(service.isAuthenticated()).toBeTrue();
    expect(service.currentAccessToken()).toBe('memory-only-jwt');
    expect(service.hasPermission(ADMIN_PERMISSIONS.ordersRead)).toBeTrue();
    expect(service.hasPermission(ADMIN_PERMISSIONS.staffManage)).toBeFalse();
    expect(service.hasFreshMfa(5)).toBeTrue();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
