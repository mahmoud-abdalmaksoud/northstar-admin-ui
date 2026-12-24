import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminPermission, sanitizeReturnUrl } from './staff-auth.models';
import { StaffAuthService } from './staff-auth.service';

export const staffAuthGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(StaffAuthService);
  const router = inject(Router);

  const ok = await auth.initialize();
  if (ok && auth.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/sign-in'], {
    queryParams: { returnUrl: sanitizeReturnUrl(state.url) },
  });
};

export function permissionGuard(required: readonly AdminPermission[]): CanActivateFn {
  return async (_route, state) => {
    const auth = inject(StaffAuthService);
    const router = inject(Router);

    const ok = await auth.initialize();
    if (!ok || !auth.isAuthenticated()) {
      return router.createUrlTree(['/sign-in'], {
        queryParams: { returnUrl: sanitizeReturnUrl(state.url) },
      });
    }

    if (auth.hasAnyPermission(required)) {
      return true;
    }

    return router.createUrlTree(['/unauthorized']);
  };
}
