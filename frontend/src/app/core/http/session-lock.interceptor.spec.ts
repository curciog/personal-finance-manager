import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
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

  // Lets the lock be granted or released, and the timers run.
  const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  // Takes the lock as another tab would, and gives it back when told.
  const otherTab = () => {
    const tab = { holds: false, release: () => {} };
    void locks.request('pfm-session', {}, () => {
      tab.holds = true;
      return new Promise<void>((resolve) => (tab.release = resolve));
    });
    return tab;
  };

  const signIn = (): void => {
    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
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
    api.verify();
  });

  it('renews the session only after the other tab is done', async () => {
    const other = otherTab();
    const received = vi.fn();
    auth.refresh().subscribe(received);
    await pass();
    api.expectNone(REFRESH);

    other.release();
    await pass();
    api.expectOne(REFRESH).flush(renewed);

    expect(received).toHaveBeenCalledExactlyOnceWith('second-token');
  });

  it('holds the lock until the answer arrives', async () => {
    auth.refresh().subscribe();
    await pass();
    const request = api.expectOne(REFRESH);
    const other = otherTab();
    await pass();
    expect(other.holds).toBe(false);

    request.flush(renewed);
    await pass();

    expect(other.holds).toBe(true);
  });

  it('frees the lock when the request fails', async () => {
    auth.refresh().subscribe({ error: () => {} });
    await pass();
    api.expectOne(REFRESH).flush(null, { status: 500, statusText: 'Server Error' });

    const other = otherTab();
    await pass();

    expect(other.holds).toBe(true);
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

  it('renews an expired token for a password change without waiting for itself', async () => {
    signIn();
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

    api.expectOne('/api/v1/accounts').flush([]);
    api.expectOne('/api/v1/auth/logout').flush(null);
  });

  it('gives up after 15 seconds, as on a network failure, and frees the lock', async () => {
    const failed = vi.fn();
    auth.refresh().subscribe({ error: (error) => failed(error.status) });
    await pass();
    const request = api.expectOne(REFRESH);
    const other = otherTab();

    await pass(14_999);
    expect(failed).not.toHaveBeenCalled();
    await pass(1);

    expect(failed).toHaveBeenCalledExactlyOnceWith(0);
    expect(request.cancelled).toBe(true);
    expect(other.holds).toBe(true);
  });

  it('keeps the session when the renewal takes too long', async () => {
    signIn();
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
    waiting.unsubscribe();

    other.release();
    await pass();

    api.expectNone(PASSWORD);
  });

  it('goes on without the lock when the browser has none, still giving up in time', async () => {
    Reflect.deleteProperty(navigator, 'locks');
    const failed = vi.fn();
    auth.refresh().subscribe({ error: (error) => failed(error.status) });

    // Sent at once.
    api.expectOne(REFRESH);
    await pass(15_000);

    expect(failed).toHaveBeenCalledExactlyOnceWith(0);
  });
});
