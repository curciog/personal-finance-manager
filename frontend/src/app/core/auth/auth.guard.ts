import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';
import { returnParams, SIGNED_OUT } from './return-url';

// The service failed, which says nothing about the session. The address bar keeps the page that was
// asked for, so reloading tries it again too.
function unreachable(router: Router, asked: string): RedirectCommand {
  const page = router.createUrlTree(['/unreachable'], { queryParams: { returnUrl: asked } });
  return new RedirectCommand(page, { skipLocationChange: true });
}

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.user()) {
    return true;
  }
  return auth.restoreSession().pipe(
    map(() => true),
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) {
        return of(unreachable(router, state.url));
      }
      const login = router.createUrlTree(['/login'], { queryParams: returnParams(state.url) });
      return of(new RedirectCommand(login, { info: SIGNED_OUT }));
    }),
  );
};

// The login and the register pages are for who has no session. Who has one goes to the dashboard.
export const guestGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const dashboard = router.createUrlTree(['/']);

  if (auth.user()) {
    return dashboard;
  }
  // Whoever sent the person here has just found out that there is no session.
  if (router.currentNavigation()?.extras.info === SIGNED_OUT) {
    return true;
  }
  // The access token lives only in memory, so after a reload only the API can tell.
  return auth.restoreSession().pipe(
    map(() => dashboard),
    catchError((error: HttpErrorResponse) =>
      of(error.status === 401 ? true : unreachable(router, state.url)),
    ),
  );
};
