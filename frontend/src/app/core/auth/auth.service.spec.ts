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
    auth.refresh().subscribe();
    auth.refresh().subscribe();

    api.expectOne('/api/v1/auth/refresh').flush(token);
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

  it('drops the token when the profile cannot be loaded after login', () => {
    auth.login('test@example.com', 'password123').subscribe({ error: () => {} });

    api.expectOne('/api/v1/auth/login').flush(token);
    api
      .expectOne('/api/v1/users/me')
      .flush(null, { status: 500, statusText: 'Server Error' });

    expect(auth.accessToken).toBeNull();
  });
});