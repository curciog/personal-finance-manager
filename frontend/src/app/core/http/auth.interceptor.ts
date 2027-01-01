import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { returnParams, SIGNED_OUT } from '../auth/return-url';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (request.url.startsWith('/api/v1/auth/')) {
    return next(request);
  }

  const withToken = (token: string | null) =>
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(withToken(auth.accessToken)).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) {
        return throwError(() => error);
      }
      return auth.refresh().pipe(
        catchError((refreshError: HttpErrorResponse) => {
          // Only a 401 says that the session ended. After a network or server failure the session
          // is kept, and the screen gets that failure to show.
          if (refreshError.status === 401) {
            auth.clearSession();
            // The page being opened, or else the one on screen.
            const opening = router.currentNavigation()?.extractedUrl;
            const asked = opening ? router.serializeUrl(opening) : router.url;
            // Other requests can fail when the app is already on its way to the login.
            if (!/^\/(login|register)\b/.test(asked)) {
              // Should the login not open, the global handler reports it, and the screen still gets
              // the 401 to show.
              void router.navigate(['/login'], {
                queryParams: returnParams(asked),
                info: SIGNED_OUT,
              });
            }
          }
          return throwError(() => refreshError);
        }),
        switchMap((token) => next(withToken(token))),
      );
    }),
  );
};
