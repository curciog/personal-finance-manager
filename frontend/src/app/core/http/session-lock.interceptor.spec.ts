import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { appConfig } from '../../app.config';
import { AuthService } from '../auth/auth.service';

// Grants each name to one holder at a time, in the order of asking. jsdom has no Web Locks.
class FakeLocks {
  private readonly queues = new Map<string, Promise<unknown>>();

  request(
    name: string,
    options: { signal?: AbortSignal },
    callback: () => Promise<unknown>,
  ): Promise<unknown> {
    const held = (this.queues.get(name) ?? Promise.resolve()).then(() => {
      options.signal?.throwIfAborted();
      return callback();
    });
    this.queues.set(
      name,
      held.catch(() => {}),
    );
    return held;
  }
}

describe('sessionLockInterceptor', () => {
  let http: HttpClient;
  let api: HttpTestingController;
  let auth: AuthService;
  let locks: FakeLocks;

  const token = { accessToken: 'first-token', tokenType: 'Bearer', expiresIn: 900 };
  const renewed = { ...token, accessToken: 'second-token' };
  const user = { id: '1', name: 'Test User', email: 'test@example.com' };

  const REFRESH = '/api/v1/auth/refresh';
  const PASSWORD = '/api/v1/users/me/password';
  const LOGIN = '/api/v1/auth/login';

  // Lets the lock be granted or released, and the timers run.
  const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  // Takes the lock as another tab would, and gives it back when told.
  const otherTab = () => {
    const tab = {
      holds: false,
      // Replaced when the lock is granted. Releasing before that would leave it held for good.
      release: (): void => {
        throw new Error('The other tab does not hold the lock yet.');
      },
    };
    void locks.request('pfm-session', {}, () => {
      tab.holds = true;
      return new Promise<void>((resolve) => (tab.release = resolve));
    });
    return tab;
  };

  const signIn = async (): Promise<void> => {
    auth.login('test@example.com', 'password123').subscribe();
    await pass();
    api.expectOne(LOGIN).flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
  };

  // A second tab: an application of its own, which shares only the locks of the browser.
  const openTab = () => {
    const injector = createEnvironmentInjector(
      [...appConfig.providers, provideHttpClientTesting(), AuthService],
      TestBed.inject(EnvironmentInjector),
    );
    return { auth: injector.get(AuthService), api: injector.get(HttpTestingController) };
  };

  // Both tabs ask to renew, this one first.
  const renewInBothTabs = async () => {
    const second = openTab();
    const first = { received: vi.fn(), failed: vi.fn() };
    const later = vi.fn();
    auth.refresh().subscribe({ next: first.received, error: (e) => first.failed(e.status) });
    second.auth.refresh().subscribe(later);
    await pass();
    return { second, first, later };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    locks = new FakeLocks();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
    // The providers of the app, so that the order of its interceptors is tested too.
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    api = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks');
    vi.useRealTimers();
    try {
      api.verify();
    } finally {
      // Or a test that leaves a request behind would make the following ones fail too.
      TestBed.resetTestingModule();
    }
  });

  it('renews two tabs one after the other', async () => {
    const { second, first, later } = await renewInBothTabs();
    const request = api.expectOne(REFRESH);
    second.api.expectNone(REFRESH);

    request.flush(token);
    await pass();
    second.api.expectOne(REFRESH).flush(renewed);

    expect(first.received).toHaveBeenCalledExactlyOnceWith('first-token');
    expect(later).toHaveBeenCalledExactlyOnceWith('second-token');
    second.api.verify();
  });

  // Status 0 is a request that never got an answer.
  it.each([401, 500, 0])('frees the lock after a renewal that fails with %i', async (status) => {
    const { second, first, later } = await renewInBothTabs();
    const request = api.expectOne(REFRESH);
    second.api.expectNone(REFRESH);

    if (status === 0) {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(null, { status, statusText: 'Error' });
    }
    await pass();
    second.api.expectOne(REFRESH).flush(renewed);

    expect(first.failed).toHaveBeenCalledExactlyOnceWith(status);
    expect(later).toHaveBeenCalledExactlyOnceWith('second-token');
    second.api.verify();
  });

  it('gives up after 15 seconds, as on a network failure, and frees the lock', async () => {
    const { second, first, later } = await renewInBothTabs();
    const request = api.expectOne(REFRESH);

    await pass(14_999);
    expect(first.failed).not.toHaveBeenCalled();
    second.api.expectNone(REFRESH);
    await pass(1);

    expect(first.failed).toHaveBeenCalledExactlyOnceWith(0);
    expect(request.cancelled).toBe(true);
    second.api.expectOne(REFRESH).flush(renewed);
    expect(later).toHaveBeenCalledExactlyOnceWith('second-token');
    second.api.verify();
  });

  it('changes the password under the same lock', async () => {
    const other = otherTab();
    const changed = vi.fn();
    auth.changePassword('old-password', 'new-password').subscribe({ complete: changed });
    await pass();
    api.expectNone(PASSWORD);

    other.release();
    await pass();
    const change = api.expectOne(PASSWORD);
    auth.refresh().subscribe();
    await pass();
    api.expectNone(REFRESH);

    change.flush(null);
    await pass();
    api.expectOne(REFRESH).flush(renewed);
    expect(changed).toHaveBeenCalledOnce();
  });

  // The login revokes the session of the cookie it sends. An answer to a renewal that arrived after
  // the login's would put a cookie of that session back over the new one.
  it('sends a login only after the renewal of another tab is answered', async () => {
    const second = openTab();
    auth.refresh().subscribe();
    const signedIn = vi.fn();
    second.auth.login('test@example.com', 'password123').subscribe(signedIn);
    await pass();
    const renewal = api.expectOne(REFRESH);
    expect(second.api.match(LOGIN)).toHaveLength(0);

    renewal.flush(token);
    await pass();
    second.api.expectOne(LOGIN).flush(renewed);
    second.api.expectOne('/api/v1/users/me').flush(user);

    expect(signedIn).toHaveBeenCalledExactlyOnceWith(user);
    second.api.verify();
  });

  it('renews an expired token for a password change without waiting for itself', async () => {
    await signIn();
    const changed = vi.fn();
    auth.changePassword('old-password', 'new-password').subscribe({ complete: changed });
    await pass();
    api.expectOne(PASSWORD).flush(null, { status: 401, statusText: 'Unauthorized' });
    await pass();
    api.expectOne(REFRESH).flush(renewed);
    await pass();

    const again = api.expectOne(PASSWORD);
    expect(again.request.headers.get('Authorization')).toBe('Bearer second-token');
    again.flush(null);

    expect(changed).toHaveBeenCalledOnce();
  });

  it('does not lock the other requests', () => {
    otherTab();

    http.get('/api/v1/accounts').subscribe();
    auth.logout().subscribe();

    // Both sent at once, although the lock is taken.
    const sent = ['/api/v1/accounts', '/api/v1/auth/logout'].map((url) => api.match(url).length);
    expect(sent).toEqual([1, 1]);
  });

  it('keeps the session when the renewal takes too long', async () => {
    await signIn();
    const failed = vi.fn();
    http.get('/api/v1/accounts').subscribe({ error: (error) => failed(error.status) });
    api.expectOne('/api/v1/accounts').flush(null, { status: 401, statusText: 'Unauthorized' });
    await pass();
    api.expectOne(REFRESH);

    await pass(15_000);

    expect(failed).toHaveBeenCalledExactlyOnceWith(0);
    expect(auth.user()).toEqual(user);
    expect(auth.accessToken).toBe('first-token');
  });

  it('counts the 15 seconds from the sending, not from the wait for the lock', async () => {
    const other = otherTab();
    const received = vi.fn();
    auth.refresh().subscribe(received);
    await pass(20_000);
    other.release();
    await pass();

    const request = api.expectOne(REFRESH);
    await pass(10_000);
    request.flush(renewed);

    expect(received).toHaveBeenCalledExactlyOnceWith('second-token');
  });

  it('does not send a request given up while it waited for the lock', async () => {
    const other = otherTab();
    const waiting = auth.changePassword('old-password', 'new-password').subscribe();
    await pass();
    waiting.unsubscribe();

    other.release();
    await pass();

    expect(api.match(PASSWORD)).toHaveLength(0);
  });

  it('renews the session when the browser has no navigator.locks', () => {
    Reflect.deleteProperty(navigator, 'locks');
    expect(navigator.locks).toBeUndefined();
    const received = vi.fn();
    auth.refresh().subscribe(received);

    // Sent at once, with nothing to wait for.
    api.expectOne(REFRESH).flush(renewed);

    expect(received).toHaveBeenCalledExactlyOnceWith('second-token');
    expect(auth.accessToken).toBe('second-token');
  });

  it('still gives up after 15 seconds without navigator.locks', async () => {
    Reflect.deleteProperty(navigator, 'locks');
    const failed = vi.fn();
    auth.refresh().subscribe({ error: (error) => failed(error.status) });

    api.expectOne(REFRESH);
    await pass(15_000);

    expect(failed).toHaveBeenCalledExactlyOnceWith(0);
  });
});
