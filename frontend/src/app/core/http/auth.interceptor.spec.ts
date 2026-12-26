import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { MockInstance } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { SIGNED_OUT } from '../auth/return-url';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let api: HttpTestingController;
  let auth: AuthService;
  let navigate: MockInstance<Router['navigate']>;

  const token = { accessToken: 'first-token', tokenType: 'Bearer', expiresIn: 900 };
  const renewed = { ...token, accessToken: 'second-token' };
  const user = { id: '1', name: 'Test User', email: 'test@example.com' };

  // Status 0 is a request that never got an answer.
  const fail = (request: TestRequest, status: number): void =>
    status === 0
      ? request.error(new ProgressEvent('error'))
      : request.flush(null, { status, statusText: 'Error' });

  const get = (): { next: ReturnType<typeof vi.fn>; status: ReturnType<typeof vi.fn> } => {
    const next = vi.fn();
    const status = vi.fn();
    http.get('/api/v1/accounts').subscribe({ next, error: (error) => status(error.status) });
    return { next, status };
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    api = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    auth.login('test@example.com', 'password123').subscribe();
    api.expectOne('/api/v1/auth/login').flush(token);
    api.expectOne('/api/v1/users/me').flush(user);
  });

  afterEach(() => api.verify());

  it('renews the token and repeats the request after a 401', () => {
    const { next } = get();

    fail(api.expectOne('/api/v1/accounts'), 401);
    api.expectOne('/api/v1/auth/refresh').flush(renewed);
    const repeated = api.expectOne('/api/v1/accounts');
    repeated.flush([]);

    expect(repeated.request.headers.get('Authorization')).toBe('Bearer second-token');
    expect(next).toHaveBeenCalledWith([]);
  });

  it('ends the session and goes to the login when the renewal answers 401', () => {
    const { status } = get();

    fail(api.expectOne('/api/v1/accounts'), 401);
    fail(api.expectOne('/api/v1/auth/refresh'), 401);

    expect(auth.user()).toBeNull();
    expect(auth.accessToken).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: {}, info: SIGNED_OUT });
    expect(status).toHaveBeenCalledWith(401);
  });

  it.each([0, 500, 502, 503, 504])(
    'keeps the session, and passes the failure on, when the renewal answers %s',
    (failure) => {
      const { status } = get();

      fail(api.expectOne('/api/v1/accounts'), 401);
      fail(api.expectOne('/api/v1/auth/refresh'), failure);

      expect(auth.user()).toEqual(user);
      expect(auth.accessToken).toBe('first-token');
      expect(navigate).not.toHaveBeenCalled();
      // The screen gets the failure of the renewal, not the 401 that asked for it.
      expect(status).toHaveBeenCalledExactlyOnceWith(failure);
    },
  );

  it('gives the failure to every request waiting for the same renewal', () => {
    const first = get();
    const second = get();

    api.match('/api/v1/accounts').forEach((request) => fail(request, 401));
    fail(api.expectOne('/api/v1/auth/refresh'), 503);

    expect(first.status).toHaveBeenCalledWith(503);
    expect(second.status).toHaveBeenCalledWith(503);
    expect(auth.user()).toEqual(user);
  });

  it('renews again on the next request after a failed renewal', () => {
    get();
    fail(api.expectOne('/api/v1/accounts'), 401);
    fail(api.expectOne('/api/v1/auth/refresh'), 503);

    const { next } = get();
    fail(api.expectOne('/api/v1/accounts'), 401);
    api.expectOne('/api/v1/auth/refresh').flush(renewed);
    api.expectOne('/api/v1/accounts').flush([]);

    expect(next).toHaveBeenCalledWith([]);
  });
});
