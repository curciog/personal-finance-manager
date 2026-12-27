import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { filter, finalize, Observable, Subscription, throwError, timeout } from 'rxjs';

// Marks a request whose answer replaces the session cookie. The tabs share that cookie, so they send
// such requests one at a time: the API takes the second use of one as theft, and a late answer could
// put a revoked one back over the cookie of a newer session.
export const REPLACES_SESSION_COOKIE = new HttpContextToken(() => false);

const LOCK_NAME = 'pfm-session';
// So that a request without an answer does not hold the other tabs for ever.
const TIMEOUT_MS = 15_000;

// Has to run after authInterceptor. The lock is then held for one sending only, and is free again
// when a 401 makes that interceptor renew the session and send once more.
export const sessionLockInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.context.get(REPLACES_SESSION_COOKIE)) {
    return next(request);
  }

  const answer = next(request).pipe(
    // Leaves out the event that only says the request was sent.
    filter((event) => event instanceof HttpResponse),
    timeout({
      first: TIMEOUT_MS,
      // Status 0, the same as when the network fails.
      with: () =>
        throwError(
          () => new HttpErrorResponse({ status: 0, statusText: 'Timed out', url: request.url }),
        ),
    }),
  );
  return inTurn(answer);
};

// Subscribes to the request only while this tab holds the lock.
function inTurn<T>(request: Observable<T>): Observable<T> {
  // Missing in old browsers and outside secure contexts.
  const locks: LockManager | undefined = navigator.locks;
  if (!locks) {
    return request;
  }

  return new Observable<T>((subscriber) => {
    const waiting = new AbortController();
    let sending: Subscription | undefined;

    locks
      .request(LOCK_NAME, { signal: waiting.signal }, () => {
        if (subscriber.closed) {
          return Promise.resolve();
        }
        return new Promise<void>((release) => {
          sending = request.pipe(finalize(() => release())).subscribe({
            next: (value) => subscriber.next(value),
            error: (error) => subscriber.error(error),
            complete: () => subscriber.complete(),
          });
        });
      })
      .catch((error) => subscriber.error(error));

    return () => {
      waiting.abort();
      sending?.unsubscribe();
    };
  });
}
