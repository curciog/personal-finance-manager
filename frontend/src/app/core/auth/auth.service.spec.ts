import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let api: HttpTestingController;

  const token = { accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 };
  const user = { id: '1', name: 'Test User', email: 'test@example.com' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('stores the token and the user after login', () => {
    auth.login('test@example.com', 'password123').subscribe();

    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);

    expect(auth.accessToken).toBe('fake-token');
    expect(auth.user()).toEqual(user);
  });

  it('shares one refresh request between callers', () => {
    const received: string[] = [];
    auth.refresh().subscribe((value) => received.push(value));
    auth.refresh().subscribe((value) => received.push(value));

    api.expectOne('/api/v1/auth/refresh').flush(token);

    expect(received).toEqual(['fake-token', 'fake-token']);
  });

  it('clears the session on logout', () => {
    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);

    auth.logout().subscribe();
    api.expectOne('/api/v1/auth/logout').flush(null);

    expect(auth.accessToken).toBeNull();
    expect(auth.user()).toBeNull();
  });

  it('keeps the session when logout fails', () => {
    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);

    auth.logout().subscribe({ error: () => {} });
    api
      .expectOne('/api/v1/auth/logout')
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(auth.user()).toEqual(user);
  });

  it('ignores a refresh that finishes after logout', () => {
    auth.refresh().subscribe();
    const pendingRefresh = api.expectOne('/api/v1/auth/refresh');

    auth.logout().subscribe();
    api.expectOne('/api/v1/auth/logout').flush(null);
    pendingRefresh.flush(token);

    expect(auth.accessToken).toBeNull();
  });

  it('does not reuse a refresh from before logout in the next session', () => {
    const received: string[] = [];
    auth.refresh().subscribe();
    const oldRefresh = api.expectOne('/api/v1/auth/refresh');

    auth.logout().subscribe();
    api.expectOne('/api/v1/auth/logout').flush(null);
    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);

    auth.refresh().subscribe((value) => received.push(value));
    const newRefresh = api.expectOne('/api/v1/auth/refresh');

    // The old refresh finishing must not stop callers from sharing the new one.
    oldRefresh.flush({ ...token, accessToken: 'old-token' });
    auth.refresh().subscribe((value) => received.push(value));
    api.expectNone('/api/v1/auth/refresh');
    newRefresh.flush({ ...token, accessToken: 'new-token' });

    expect(received).toEqual(['new-token', 'new-token']);
    expect(auth.accessToken).toBe('new-token');
  });

  it('keeps the login token when an earlier refresh finishes later', () => {
    auth.refresh().subscribe();
    const oldRefresh = api.expectOne('/api/v1/auth/refresh');

    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
    oldRefresh.flush({ ...token, accessToken: 'old-token' });

    expect(auth.accessToken).toBe('fake-token');
  });

  it('keeps the login user when an earlier session restore finishes later', () => {
    auth.restoreSession().subscribe();
    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/refresh').flush({ ...token, accessToken: 'old-token' });
    const oldProfile = api.expectOne('/api/v1/users/me');

    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
    oldProfile.flush({ id: '2', name: 'Old User', email: 'old@example.com' });

    expect(auth.accessToken).toBe('fake-token');
    expect(auth.user()).toEqual(user);
  });

  it('drops the token when the profile cannot be loaded after login', () => {
    auth.login('test@example.com', 'password123').subscribe({ error: () => {} });

    api.expectOne('/api/v1/auth/login').flush(token);
    api
      .expectOne('/api/v1/users/me')
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(auth.accessToken).toBeNull();
  });

  it('keeps the new session when the profile of an earlier login fails', () => {
    auth.login('old@example.com', 'password123').subscribe({ error: () => {} });
    api.expectOne('/api/v1/auth/login').flush({ ...token, accessToken: 'old-token' });
    const oldProfile = api.expectOne('/api/v1/users/me');

    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
    oldProfile.flush(null, { status: 500, statusText: 'Server Error' });

    expect(auth.accessToken).toBe('fake-token');
    expect(auth.user()).toEqual(user);
  });

  it('keeps the latest login when an earlier login responds later', () => {
    const oldError = vi.fn();
    auth.login('old@example.com', 'password123').subscribe({ error: oldError });
    const oldRequest = api.expectOne('/api/v1/auth/login');

    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
    // A cancelled request can no longer receive its response.
    if (!oldRequest.cancelled) {
      oldRequest.flush({ ...token, accessToken: 'old-token' });
    }

    api.expectNone('/api/v1/auth/login');
    expect(auth.accessToken).toBe('fake-token');
    expect(auth.user()).toEqual(user);
    expect(oldError).toHaveBeenCalledOnce();
  });

  it('keeps the latest login when an earlier registration responds later', () => {
    const oldError = vi.fn();
    auth.register('Old User', 'old@example.com', 'password123').subscribe({ error: oldError });
    const oldRequest = api.expectOne('/api/v1/auth/register');

    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
    // A cancelled request can no longer receive its response.
    if (!oldRequest.cancelled) {
      oldRequest.flush(null);
    }

    api.expectNone('/api/v1/auth/login');
    expect(auth.accessToken).toBe('fake-token');
    expect(auth.user()).toEqual(user);
    expect(oldError).toHaveBeenCalledOnce();
  });

  it('stays signed out when a login from before logout responds later', () => {
    const loginError = vi.fn();
    auth.login('test@example.com', 'password123').subscribe({ error: loginError });
    const pendingLogin = api.expectOne('/api/v1/auth/login');

    auth.logout().subscribe();
    api.expectOne('/api/v1/auth/logout').flush(null);
    // A cancelled request can no longer receive its response.
    if (!pendingLogin.cancelled) {
      pendingLogin.flush(token);
    }

    expect(auth.accessToken).toBeNull();
    expect(loginError).toHaveBeenCalledOnce();
    api.expectNone('/api/v1/users/me');
  });
});