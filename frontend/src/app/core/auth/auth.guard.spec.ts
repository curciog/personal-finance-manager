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

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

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
  // Both the menu and the page of the accounts ask for them.
  const accountRequests = async (): Promise<TestRequest[]> => {
    const asked: TestRequest[] = [];
    await vi.waitFor(() => {
      asked.push(...api.match('/api/v1/accounts'));
      expect(asked.length).toBe(2);
    });
    return asked;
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
    await vi.waitFor(() => expect(button('Tentar de novo')).toBeDefined());
    button('Tentar de novo').click();
  };
  const showsAccounts = async (): Promise<void> => {
    (await accountRequests()).forEach((one) => one.flush([]));
    await shows('Nenhuma conta ainda. Comece pelo banco que você mais usa.');
    expect(location.path()).toBe('/accounts');
    expect(text()).not.toContain(
      'Não foi possível falar com o serviço. Tente de novo daqui a pouco.',
    );
  };

  it.each([0, 500, 502, 503, 504])(
    'stays at the address and tries it again when the renewal answers %s',
    async (status) => {
      open('/accounts');
      await fail('/api/v1/auth/refresh', status);
      await shows('Não foi possível falar com o serviço. Tente de novo daqui a pouco.');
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
    (await request('/api/v1/accounts')).flush([]);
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
    (await accountRequests()).forEach((one) => one.flush([]));

    await vi.waitFor(() => expect(location.path()).toBe('/accounts?from=bookmark'));
  });

  it('offers to try again when the profile cannot be loaded', async () => {
    open('/accounts');
    (await request('/api/v1/auth/refresh')).flush(token);
    await fail('/api/v1/users/me', 500);
    await shows('Não foi possível falar com o serviço. Tente de novo daqui a pouco.');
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

    // afterEach fails if the login asked for another renewal.
    await shows('Que bom ter você de volta');
    expect(location.path()).toBe('/login?returnUrl=%2Faccounts');
    expect(text()).not.toContain(
      'Não foi possível falar com o serviço. Tente de novo daqui a pouco.',
    );
  });

  it('goes to the login when trying again finds that the session ended', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 503);

    await tryAgain();
    await fail('/api/v1/auth/refresh', 401);

    await vi.waitFor(() => expect(location.path()).toBe('/login?returnUrl=%2Faccounts'));
  });

  it('keeps what was typed when the service fails while saving', async () => {
    open('/accounts/new');
    await restore();
    (await request('/api/v1/accounts')).flush([]);
    await shows('Nome');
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

    await shows('Não foi possível falar com o serviço. Tente de novo daqui a pouco.');
    expect(location.path()).toBe('/accounts/new');
    expect(name().value).toBe('Wallet');
    // Nobody knows if it was saved, so the menu asks for the balances again, and says it cannot.
    await fail('/api/v1/accounts', 503);
    await shows('Os saldos não carregaram.');
  });

  // Fills the login page and answers it. What the next page asks for is left to the test.
  const signIn = async (): Promise<void> => {
    await shows('Que bom ter você de volta');
    // The title is there before the form is bound.
    await fixture.whenStable();
    for (const [type, value] of [
      ['email', user.email],
      ['password', 'password123'],
    ]) {
      const input: HTMLInputElement = fixture.nativeElement.querySelector(`input[type=${type}]`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement.querySelector('button[type=submit]').click();
    (await request('/api/v1/auth/login')).flush(token);
    (await request('/api/v1/users/me')).flush(user);
  };
  // Waits for the address, and leaves unanswered what the page there asks for.
  const arrivesAt = async (path: string): Promise<void> => {
    await vi.waitFor(() => expect(location.path()).toBe(path));
    await fixture.whenStable();
    api.match(() => true);
  };
  const link = (label: string): HTMLAnchorElement =>
    [...fixture.nativeElement.querySelectorAll('a')].find(
      (element: HTMLAnchorElement) => element.textContent!.trim() === label,
    ) as HTMLAnchorElement;

  it.each([
    '/login',
    '/register',
    '/login?returnUrl=%2Faccounts',
    '/login?returnUrl=%2F%2Fsite.com',
  ])('goes to the dashboard from %s when the session is open', async (url) => {
    open(url);
    await restore();

    await arrivesAt('');
    expect(fixture.nativeElement.querySelector('app-sidebar')).not.toBeNull();
  });

  it.each([
    ['/login', 'Que bom ter você de volta'],
    ['/register', 'Crie a sua conta'],
  ])('shows %s when there is no session', async (url, title) => {
    open(url);
    await fail('/api/v1/auth/refresh', 401);

    await shows(title);
    expect(location.path()).toBe(url);
  });

  it.each(['/login', '/register'])(
    'does not show %s while it cannot tell whether the session is open',
    async (url) => {
      open(url);
      await fail('/api/v1/auth/refresh', 502);
      await shows('Não foi possível falar com o serviço. Tente de novo daqui a pouco.');
      expect(location.path()).toBe(url);

      await tryAgain();
      await restore();

      await arrivesAt('');
    },
  );

  it.each(['/accounts/a1/edit', '/transactions?type=EXPENSE&page=2'])(
    'opens %s after the login, having been asked for it',
    async (url) => {
      open(url);
      await fail('/api/v1/auth/refresh', 401);

      await signIn();

      await arrivesAt(url);
    },
  );

  it('keeps the address of the login clean when the dashboard was asked for', async () => {
    open('/');
    await fail('/api/v1/auth/refresh', 401);

    await shows('Que bom ter você de volta');
    expect(location.path()).toBe('/login');
  });

  // The router would take "//accounts" for a path of its own, but a browser reads another site.
  it.each(['https://evil.example/accounts', '//site.com', '//accounts', '/\\accounts'])(
    'opens the dashboard after the login, not %s',
    async (address) => {
      open(`/login?returnUrl=${encodeURIComponent(address)}`);
      await fail('/api/v1/auth/refresh', 401);

      await signIn();

      await arrivesAt('');
    },
  );

  it('does not take an address outside the app from the page for trying again', async () => {
    open('/unreachable?returnUrl=%2F%2Faccounts');

    await tryAgain();
    await restore();

    await arrivesAt('');
  });

  it('goes to the dashboard when the login is opened again after signing in', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 401);
    await signIn();
    await arrivesAt('/accounts');

    await TestBed.inject(Router).navigateByUrl('/login');

    await arrivesAt('');
  });

  it('still knows the page asked for after going to the register page and back', async () => {
    open('/accounts');
    await fail('/api/v1/auth/refresh', 401);
    await shows('Que bom ter você de volta');

    link('Criar conta').click();
    await fail('/api/v1/auth/refresh', 401);
    await shows('Crie a sua conta');
    link('Já tenho conta').click();
    await fail('/api/v1/auth/refresh', 401);
    await signIn();

    await arrivesAt('/accounts');
  });

  it('comes back to the page where the session ended', async () => {
    open('/accounts');
    await restore();
    for (const pending of await accountRequests()) {
      pending.flush(null, { status: 401, statusText: 'Unauthorized' });
    }
    await fail('/api/v1/auth/refresh', 401);
    await shows('Que bom ter você de volta');
    expect(location.path()).toBe('/login?returnUrl=%2Faccounts');

    await signIn();

    await arrivesAt('/accounts');
  });

  it('keeps the page being opened when the session ends before it shows', async () => {
    open('/accounts');
    (await request('/api/v1/auth/refresh')).flush(token);
    await fail('/api/v1/users/me', 401);
    await fail('/api/v1/auth/refresh', 401);

    await shows('Que bom ter você de volta');
    expect(location.path()).toBe('/login?returnUrl=%2Faccounts');
  });

  it('goes to the login once when several requests find that the session ended', async () => {
    open('/accounts');
    await restore();
    // Two in flight: the one of the menu and the one of the page.
    for (const pending of await accountRequests()) {
      pending.flush(null, { status: 401, statusText: 'Unauthorized' });
    }
    await fail('/api/v1/auth/refresh', 401);

    await shows('Que bom ter você de volta');
    // The second failure must not take the login itself for the page to come back to.
    expect(location.path()).toBe('/login?returnUrl=%2Faccounts');
  });

  it('forgets the page on signing out, without asking for a renewal', async () => {
    open('/accounts');
    await restore();
    (await accountRequests()).forEach((one) => one.flush([]));
    await shows('Nenhuma conta ainda. Comece pelo banco que você mais usa.');

    button('Sair').click();
    (await request('/api/v1/auth/logout')).flush(null);

    // afterEach fails if the login asked for a renewal.
    await shows('Que bom ter você de volta');
    expect(location.path()).toBe('/login');
  });
});
