import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.user()) {
    return true;
  }
  return auth.restoreSession().pipe(
    map(() => true),
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        return of(router.createUrlTree(['/login']));
      }
      // The service failed, which says nothing about the session. The address bar keeps the page
      // that was asked for, so reloading tries it again too.
      const unreachable = router.createUrlTree(['/unreachable'], {
        queryParams: { returnUrl: state.url },
      });
      return of(new RedirectCommand(unreachable, { skipLocationChange: true }));
    }),
  );
};