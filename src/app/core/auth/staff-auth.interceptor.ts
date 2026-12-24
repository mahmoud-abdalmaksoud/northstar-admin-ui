import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { API_CONFIG } from '../configuration/api-config';
import { sanitizeReturnUrl } from './staff-auth.models';
import { StaffAuthService } from './staff-auth.service';

export const staffAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const config = inject(API_CONFIG);
  const auth = inject(StaffAuthService);
  const router = inject(Router);

  const isApiRequest =
    request.url.startsWith(config.apiBaseUrl) || request.url.startsWith(config.baseUrl);
  const isStaffAuthEndpoint = request.url.startsWith(`${config.apiBaseUrl}/admin/auth`);

  if (!isApiRequest) {
    return next(request);
  }

  const buildRequest = (token: string | null) => {
    let headers = request.headers.set('X-Requested-With', 'XMLHttpRequest');
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return request.clone({ headers, withCredentials: isStaffAuthEndpoint });
  };

  return next(buildRequest(auth.currentAccessToken())).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isStaffAuthEndpoint &&
        !request.headers.has('X-Auth-Retry')
      ) {
        return from(auth.refresh()).pipe(
          switchMap((refreshed) => {
            if (refreshed) {
              const retried = buildRequest(auth.currentAccessToken());
              return next(retried.clone({ headers: retried.headers.set('X-Auth-Retry', '1') }));
            }

            auth.clearSession();
            if (!router.url.startsWith('/sign-in')) {
              void router.navigate(['/sign-in'], {
                queryParams: { returnUrl: sanitizeReturnUrl(router.url), reason: 'expired' },
              });
            }
            return throwError(() => error);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
