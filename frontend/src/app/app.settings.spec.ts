import { Location } from '@angular/common';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { AuthService } from './core/auth/auth.service';
import { fakeScreen } from './shared/screen.fake';

// What the whole app does between the menu, the tabs, the top of the pages and Ajustes.
describe('Ajustes in the app', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
      localStorage.clear();
      document.documentElement.removeAttribute('data-tema');
    }
  });

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> =>
    vi.waitFor(() => api.expectOne((asked) => asked.url === url));
  const open = async (url: string, width: number): Promise<void> => {
    screen = fakeScreen(width);
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting(), screen.provider],
    });
    api = TestBed.inject(HttpTestingController);
    TestBed.inject(Location).go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };

  const find = <T extends HTMLElement = HTMLElement>(selector: string): Promise<T> =>
    vi.waitFor(() => {
      const found = fixture.nativeElement.querySelector(selector);
      expect(found).not.toBeNull();
      return found as T;
    });
  const click = async (selector: string): Promise<void> => (await find(selector)).click();
  const arrives = (url: string): Promise<void> =>
    vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(url));

  describe('the button of the theme and Aparência', () => {
    const button = 'app-sidebar .foot button';
    const radio = (value: string): string => `input[name=theme][value=${value}]`;
    // What the button offers, the option checked on the page, and what is forced on it.
    const shown = async (): Promise<(string | null)[]> => [
      (await find(button)).getAttribute('aria-label'),
      (await find<HTMLInputElement>('input[name=theme]:checked')).value,
      document.documentElement.getAttribute('data-tema'),
    ];
    const showsAfter = async (expected: (string | null)[]): Promise<void> => {
      await fixture.whenStable();
      await vi.waitFor(async () => expect(await shown()).toEqual(expected));
    };

    it('say the same, whichever of the two is used', async () => {
      await open('/settings', 1280);
      await showsAfter(['Usar tema escuro', 'sistema', null]);

      await click(button);
      await showsAfter(['Usar tema claro', 'escuro', 'escuro']);

      await click(button);
      await showsAfter(['Usar tema escuro', 'claro', 'claro']);

      await click(radio('escuro'));
      await showsAfter(['Usar tema claro', 'escuro', 'escuro']);

      await click(radio('sistema'));
      await showsAfter(['Usar tema escuro', 'sistema', null]);
    });

    it('follow the system while it is the one chosen', async () => {
      await open('/settings', 1280);
      await showsAfter(['Usar tema escuro', 'sistema', null]);

      screen.darken();

      await showsAfter(['Usar tema claro', 'sistema', null]);
    });
  });

  // A month without transactions, so that Resumo asks only for the accounts, after it.
  const month = {
    month: '2026-12',
    totalBalance: 0,
    income: 0,
    expense: 0,
    result: 0,
    expensesByCategory: [],
    monthlyTotals: [],
    hasAccounts: true,
    hasTransactions: false,
  };

  it('goes from Resumo to Ajustes and back on a phone, by the initial and the arrow', async () => {
    await open('/', 375);
    (await request('/api/v1/dashboard')).flush(month);
    (await request('/api/v1/accounts')).flush([]);

    await click('main a[aria-label="Ajustes"]');
    await arrives('/accounts');
    (await request('/api/v1/accounts')).flush([]);

    await click('main header button[aria-label="Voltar"]');
    await arrives('/');
    (await request('/api/v1/dashboard')).flush(month);
  });

  it.each([
    ['a phone, by the initial on Resumo', 375, 'main a[aria-label="Ajustes"]'],
    ['a computer, by the menu', 1280, 'app-sidebar a[href="/accounts"]'],
  ])('signs out from Perfil on %s', async (_, width, way) => {
    await open('/', width);
    (await request('/api/v1/dashboard')).flush(month);
    (await request('/api/v1/accounts')).flush([]);

    await click(way);
    (await request('/api/v1/accounts')).flush([]);
    await click('main app-settings-tabs a[href="/settings"]');
    await arrives('/settings');
    await click('main button.sign-out');
    (await request('/api/v1/auth/logout')).flush(null);

    await arrives('/login');
    expect(TestBed.inject(AuthService).accessToken).toBeNull();
  });
});
