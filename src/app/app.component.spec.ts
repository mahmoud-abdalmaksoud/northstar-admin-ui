import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { ADMIN_PERMISSIONS } from './core/auth/staff-auth.models';
import { StaffAuthService } from './core/auth/staff-auth.service';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('provides a skip link and permission-filtered navigation', async () => {
    const auth = TestBed.inject(StaffAuthService);
    const http = TestBed.inject(HttpTestingController);

    const verifyPromise = auth.verifyMfa('chal-1', '123456');
    http.expectOne('/api/admin/auth/mfa/verify').flush({
      accessToken: 'jwt-token',
      accessTokenExpiresAtUtc: new Date(Date.now() + 600_000).toISOString(),
      session: {
        staffId: 'staff-1',
        userId: 'user-1',
        email: 'pm@northstar.test',
        displayName: 'Product Lead',
        roles: ['ProductManager'],
        permissions: [ADMIN_PERMISSIONS.dashboardView, ADMIN_PERMISSIONS.catalogRead],
        sessionId: 'sess-1',
        permissionVersion: 1,
        mfaVerifiedAtUtc: new Date().toISOString(),
        idleExpiresAtUtc: new Date(Date.now() + 1800_000).toISOString(),
        absoluteExpiresAtUtc: new Date(Date.now() + 28800_000).toISOString(),
      },
    });
    await verifyPromise;

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('a.skip-link')?.textContent).toContain('Skip to content');
    const navText = compiled.querySelector('nav[aria-label="Main navigation"]')?.textContent ?? '';
    expect(navText).toContain('Dashboard');
    expect(navText).toContain('Products');
    expect(navText).not.toContain('Staff & roles');
    expect(navText).not.toContain('Audit log');
    expect(compiled.querySelector('main')?.getAttribute('tabindex')).toBe('-1');
    http.verify();
  });
});
