import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../http/auth.interceptor';

// The whole app, with its real routes, opened at an address as after a reload.
describe('opening the app', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let location: Location;

  const token = { accessToken: 'fake-token', tokenType: 'Bearer', expiresIn: 900 };
  const user = { id: '1', name: 'Test User', email: 'test@example.com' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(HttpTestingController);
    location = TestBed.inject(Location);
  });

  afterEach(() => api.verify());

  const open = (url: string): void => {
    location.go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
  };
  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));
  // Status 0 is a request that never got an answer.
  const fail = async (url: string, status: number): Promise<void> => {
    const pending = await request(url);
    if (status === 0) {
      pending.error(new ProgressEvent('error'));
    } else {
      pending.flush(null, { status, statusText: 'Error' });
    }
  };
  const restore = async (): Promise<void> => {
    (await request('/api/v1/auth/refresh')).flush(token);
    (await request('/api/v1/users/me')).flush(user);
  };
  const text = (): string => fixture.nativeElement.textContent;
  const shows = (content: string): Promise<void> =>
    vi.waitFor(() => expect(text()).toContain(content));
  const button = (label: string): HTMLButtonElement =>
    [...fixture.nativeElement.querySelectorAll('button')].find(
      (element: HTMLButtonElement) => element.textContent!.trim() === label,
    ) as HTMLButtonElement;
  const tryAgain = async (): Promise<void> => {
    await vi.waitFor(() => expect(button('Try again')).toBeDefined());
    button('Try again').click();
  };
  const showsAccounts = async (): Promise<void> => {
    (await request('/api/v1/accounts')).flush([]);
    await shows('You do not have any accounts yet.');
    expect(location.path()).toBe('/accounts');
    expect(text()).not.toContain('Could not reach the service.');
  };

  it.each([0, 500, 502, 503, 504])(
    'stays at the address and tries it again when the renewal answers %s',
    async (status) => {
      open('/accounts');
      await fail('/api/v1/auth/refresh', status);
      await shows('Could not reach the service.');
      // Reloading the browser must ask for the same page, not for the error one.
      expect(location.path()).toBe('/accounts');

      await tryAgain();
      await restore();

      await showsAccounts();
    },
  );

  it('opens the page that was asked for, not only the start of its section', async () => {
    open('/accounts/a1/edit');
    await fail('/api/v1/auth/refresh', 502);

    await tryAgain();
    await restore();
    (await request('/api/v1/accounts/a1')).flush({
      id: 'a1',
      name: 'Wallet',
      description: null,
      type: 'CASH',
      initialBalance: 0,
      currentBalance: 0,
      active: true,
    });

    await vi.waitFor(() =>
      expect(fixture.nativeElement.querySelector('input')?.value).toBe('Wallet'),
    );
    expect(location.path()).toBe('/accounts/a1/edit');
  });

  it('keeps the query of the address for trying again', async () => {
    open('/accounts?from=bookmark');
    await fail('/api/v1/auth/refresh', 503);

    await tryAgain();
    await restore();
    (await request('/api/v1/accounts')).flush([]);

    await vi.waitFor(() => expect(location.path()).toBe('/accounts?from=bookmark'));
  });

  it('offers to try again when the profile cannot be loaded', async () => {
    open('/accounts');
    (await request('/api/v1/auth/refresh')).flush(token);
    await fail('/api/v1/users/me', 500);
    await shows('Could not reach the service.');
    expect(location.path()).toBe('/accounts');

    await tryAgain();
    await restore();

    await showsAccounts();
  });

  it('can be tried again as many times as needed', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 503);

    await tryAgain();
    await fail('/api/v1/auth/refresh', 503);
    await tryAgain();
    await fail('/api/v1/auth/refresh', 0);
    await tryAgain();
    await restore();

    await showsAccounts();
  });

  it('goes to the login when the renewal answers 401', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 401);

    await vi.waitFor(() => expect(location.path()).toBe('/login'));
    expect(text()).not.toContain('Could not reach the service.');
  });

  it('goes to the login when trying again finds that the session ended', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 503);

    await tryAgain();
    await fail('/api/v1/auth/refresh', 401);

    await vi.waitFor(() => expect(location.path()).toBe('/login'));
  });

  it('keeps what was typed when the service fails while saving', async () => {
    open('/accounts/new');
    await restore();
    await shows('Name');
    const name = (): HTMLInputElement => fixture.nativeElement.querySelector('input');
    name().value = 'Wallet';
    name().dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('mat-select').click();
    const option = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-option');
      expect(found).not.toBeNull();
      return found!;
    });
    option.click();
    await fixture.whenStable();

    fixture.nativeElement.querySelector('button[type=submit]').click();
    // The access token expired, and the renewal finds the service down.
    await fail('/api/v1/accounts', 401);
    await fail('/api/v1/auth/refresh', 503);

    await shows('Could not reach the service. Please try again later.');
    expect(location.path()).toBe('/accounts/new');
    expect(name().value).toBe('Wallet');
    expect(text()).toContain('Test User');
  });
});
