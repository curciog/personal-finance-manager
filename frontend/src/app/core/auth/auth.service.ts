import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import {
  catchError,
  defer,
  finalize,
  map,
  Observable,
  shareReplay,
  Subject,
  switchMap,
  takeUntil,
  tap,
  throwError,
  throwIfEmpty,
} from 'rxjs';
import { REPLACES_SESSION_COOKIE } from '../http/session-lock.interceptor';

export interface User {
  id: string;
  name: string;
  email: string;
}

interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

const replacesSessionCookie = () => new HttpContext().set(REPLACES_SESSION_COOKIE, true);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly token = signal<string | null>(null);
  private readonly currentUser = signal<User | null>(null);
  private refreshInFlight: Observable<string> | null = null;
  // Changes on every sign-in and sign-out, so late responses from the old session are ignored.
  private sessionVersion = 0;
  private readonly cancelSignIn = new Subject<void>();

  readonly user = this.currentUser.asReadonly();

  get accessToken(): string | null {
    return this.token();
  }

  register(name: string, email: string, password: string): Observable<User> {
    return this.startSignIn(
      this.http.post('/api/v1/auth/register', { name, email, password }),
    ).pipe(switchMap(() => this.login(email, password)));
  }

  login(email: string, password: string): Observable<User> {
    return this.startSignIn(
      this.http.post<TokenResponse>(
        '/api/v1/auth/login',
        { email, password },
        { context: replacesSessionCookie() },
      ),
    ).pipe(
      tap((response) => {
        this.clearSession();
        this.token.set(response.accessToken);
      }),
      switchMap(() => {
        const version = this.sessionVersion;
        return this.loadUser().pipe(
          catchError((error) => {
            if (version === this.sessionVersion) {
              this.clearSession();
            }
            return throwError(() => error);
          }),
        );
      }),
    );
  }

  // The API ends every session and answers with the cookie of a new one, so this one goes on.
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.put<void>(
      '/api/v1/users/me/password',
      { currentPassword, newPassword },
      { context: replacesSessionCookie() },
    );
  }

  refresh(): Observable<string> {
    const version = this.sessionVersion;
    this.refreshInFlight ??= this.http
      .post<TokenResponse>('/api/v1/auth/refresh', {}, { context: replacesSessionCookie() })
      .pipe(
        map((response) => response.accessToken),
        tap((token) => {
          if (version === this.sessionVersion) {
            this.token.set(token);
          }
        }),
        finalize(() => {
          if (version === this.sessionVersion) {
            this.refreshInFlight = null;
          }
        }),
        shareReplay(1),
      );
    return this.refreshInFlight;
  }

  restoreSession(): Observable<User> {
    return this.refresh().pipe(switchMap(() => this.loadUser()));
  }

  logout(): Observable<void> {
    // Only the server can remove the refresh cookie, so a failed request keeps the session.
    return defer(() => {
      this.cancelSignIn.next();
      return this.http.post<void>('/api/v1/auth/logout', {});
    }).pipe(tap(() => this.clearSession()));
  }

  clearSession(): void {
    this.sessionVersion++;
    this.refreshInFlight = null;
    this.token.set(null);
    this.currentUser.set(null);
  }

  // A newer sign-in or a logout cancels this request, so its late response cannot change the session.
  private startSignIn<T>(request: Observable<T>): Observable<T> {
    return defer(() => {
      this.cancelSignIn.next();
      return request.pipe(
        takeUntil(this.cancelSignIn),
        throwIfEmpty(() => new Error('Sign-in was cancelled.')),
      );
    });
  }

  private loadUser(): Observable<User> {
    const version = this.sessionVersion;
    return this.http.get<User>('/api/v1/users/me').pipe(
      tap((user) => {
        if (version === this.sessionVersion) {
          this.currentUser.set(user);
        }
      }),
    );
  }
}
