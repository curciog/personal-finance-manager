import { Location } from '@angular/common';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, Routes } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { routes } from './app.routes';

// How each page tells the browser and screen readers what it is, with the configuration of the app.
describe('identifying the pages', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;

  beforeEach(() => {
    // Left by the test before, it could pass for the title being looked for.
    document.title = '';
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  // What the pages ask for is of no interest here.
  afterEach(() => TestBed.resetTestingModule());

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));
  const open = (url: string): void => {
    TestBed.inject(Location).go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
  };
  const signedIn = async (url: string): Promise<void> => {
    open(url);
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };
  const signedOut = async (url: string): Promise<void> => {
    open(url);
    (await request('/api/v1/auth/refresh')).flush(null, { status: 401, statusText: 'Error' });
  };
  // Both the menu and the page of the accounts ask for them.
  const noAccounts = async (): Promise<void> => {
    const asked: TestRequest[] = [];
    await vi.waitFor(() => {
      asked.push(...api.match('/api/v1/accounts'));
      expect(asked.length).toBe(2);
    });
    asked.forEach((one) => one.flush([]));
  };
  const titled = (title: string): Promise<void> =>
    vi.waitFor(() => expect(document.title).toBe(title));
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];

  // The pages inside the layout, which has the menu.
  const pages = [
    ['/', 'Resumo'],
    ['/accounts', 'Contas'],
    ['/accounts/new', 'Nova conta'],
    ['/accounts/a1/edit', 'Editar conta'],
    ['/categories', 'Categorias'],
    ['/categories/new', 'Nova categoria'],
    ['/categories/c1/edit', 'Editar categoria'],
    ['/transactions', 'Lançamentos'],
    ['/transactions/new', 'Novo lançamento'],
    ['/transactions/t1/edit', 'Editar lançamento'],
    ['/settings', 'Ajustes'],
  ];

  // The menu asks for the accounts wherever the app is opened, on top of what the page asks for.
  it.each(pages)('shows on the menu the balances, opened at %s', async (url) => {
    await signedIn(url);

    const account = { name: 'Wallet', type: 'CASH', currentBalance: 100, active: true };
    const archived = { name: 'Old', type: 'CASH', currentBalance: 20.5, active: false };
    await vi.waitFor(() => {
      api.match('/api/v1/accounts').forEach((one) =>
        one.flush([
          { ...account, id: 'a1' },
          { ...archived, id: 'a2' },
        ]),
      );
      // The space after "R$" does not break the line.
      expect(all('app-sidebar .total .sum')[0]?.textContent).toBe('R$\u00a0120,50');
    });
  });

  it.each(pages)('names the tab of %s "%s"', async (url, page) => {
    await signedIn(url);

    await titled(`${page} · Lazuri`);
  });

  it.each([
    ['/login', 'Entrar', 'Que bom te ver de novo'],
    ['/register', 'Criar conta', 'Vamos começar'],
  ])('names the tab of %s and has its title as the heading', async (url, page, heading) => {
    await signedOut(url);

    await titled(`${page} · Lazuri`);
    await fixture.whenStable();
    expect(all('h1').map((h1) => h1.textContent!.trim())).toEqual([heading]);
    expect(all('main h1').length).toBe(1);
    // Outside the layout, so the page itself says which app this is.
    expect(all('app-brand svg[role="img"]')[0].getAttribute('aria-label')).toBe('Lazuri');
  });

  it('names the tab when the service cannot be reached', async () => {
    open('/accounts');
    (await request('/api/v1/auth/refresh')).flush(null, { status: 503, statusText: 'Error' });

    await titled('Serviço fora do ar · Lazuri');
  });

  it('gives every page a title, so that a new one is not left without it', () => {
    const pages = (list: Routes, parent = ''): string[] =>
      list.flatMap((route) => {
        const path = `${parent}/${route.path}`;
        if (route.children) {
          return pages(route.children, route.path ? path : parent);
        }
        return route.redirectTo === undefined && !route.title ? [path] : [];
      });

    expect(pages(routes)).toEqual([]);
  });

  it('opens the accounts from "Ajustes", at the foot of the menu', async () => {
    await signedIn('/settings');
    await titled('Ajustes · Lazuri');
    await fixture.whenStable();

    all('app-sidebar .foot a')[0].click();

    await titled('Contas · Lazuri');
    await fixture.whenStable();
    expect(all('main h1')[0].textContent).toBe('Contas');
  });

  const sections = (): [string, string | null, string | null][] =>
    all('main app-settings-tabs a').map((tab) => [
      tab.textContent!.trim(),
      tab.getAttribute('href'),
      tab.getAttribute('aria-current'),
    ]);

  it.each([
    ['/accounts', 'Contas'],
    ['/categories', 'Categorias'],
    ['/settings', 'Perfil'],
  ])('has at the top of %s the three pages of Ajustes, with "%s" marked', async (url, current) => {
    await signedIn(url);

    const expected = [
      ['Contas', '/accounts'],
      ['Categorias', '/categories'],
      ['Perfil', '/settings'],
    ].map(([label, href]) => [label, href, label === current ? 'page' : null]);
    await vi.waitFor(() => expect(sections()).toEqual(expected));
    expect(all('main app-settings-tabs')[0].previousElementSibling).toBeNull();
  });

  it('goes from one page of Ajustes to another, which stays marked on the menu', async () => {
    await signedIn('/settings');
    await titled('Ajustes · Lazuri');
    await fixture.whenStable();
    const marked = (): string[] =>
      all('app-sidebar [aria-current]').map((item) => item.textContent!.trim());

    for (const [label, title] of [
      ['Categorias', 'Categorias'],
      ['Contas', 'Contas'],
      ['Perfil', 'Ajustes'],
    ]) {
      await vi.waitFor(() => expect(sections().length).toBe(3));
      all('main app-settings-tabs a')
        .find((tab) => tab.textContent!.trim() === label)!
        .click();

      await titled(`${title} · Lazuri`);
      await vi.waitFor(() => expect(marked()).toEqual(['Ajustes']));
    }
  });

  // A row of a table keeps its height by cutting a long text, which is then read in its title.
  it.each([
    ['/accounts', ['Wallet', 'For the small things']],
    ['/categories', ['Food']],
    ['/transactions', ['Bread', 'Food', 'Wallet']],
  ])('tells in a title the whole of each text that a table of %s may cut', async (url, texts) => {
    const bodies: Record<string, object> = {
      '/api/v1/accounts': [
        { id: 'a1', name: 'Wallet', description: 'For the small things', type: 'CASH' },
      ],
      '/api/v1/categories': [{ id: 'c1', name: 'Food', type: 'EXPENSE', icon: 'restaurant' }],
      '/api/v1/transactions': {
        items: [{ id: 't1', accountId: 'a1', categoryId: 'c1', description: 'Bread' }],
        totalElements: 1,
      },
    };
    await signedIn(url);
    const cut = (): HTMLElement[] => all('main td .one-line');
    await vi.waitFor(() => {
      api
        .match((asked) => asked.url in bodies)
        .forEach((one) => one.flush(bodies[one.request.url]));
      expect(cut().length).toBe(texts.length);
    });

    expect(cut().map((text) => text.textContent!.trim())).toEqual(texts);
    expect(cut().map((text) => text.title)).toEqual(texts);
  });

  // Material fills its fields unless told otherwise, and no style can tell it.
  it.each(['/accounts/new', '/categories/new', '/transactions', '/settings'])(
    'gives an outline to every field of %s',
    async (url) => {
      await signedIn(url);
      await vi.waitFor(() => expect(all('main mat-form-field').length).toBeGreaterThan(0));
      await fixture.whenStable();

      const appearances = all('main mat-form-field').map((field) =>
        field.classList.contains('mat-form-field-appearance-outline'),
      );
      expect(appearances).not.toContain(false);
    },
  );

  it.each(['/accounts/new', '/categories/new'])('has no tabs on the form at %s', async (url) => {
    await signedIn(url);
    await vi.waitFor(() => expect(all('main h1').length).toBe(1));

    expect(all('app-settings-tabs')).toEqual([]);
  });

  it('changes the title with the page, and marks as main the page without the menu', async () => {
    await signedIn('/accounts');
    await noAccounts();
    await titled('Contas · Lazuri');
    await fixture.whenStable();

    expect(all('main').length).toBe(1);
    expect(all('main h1')[0].textContent).toBe('Contas');
    expect(all('main app-sidebar, main app-tabs')).toEqual([]);

    all('app-sidebar a[href="/transactions"]')[0].click();

    await titled('Lançamentos · Lazuri');
    await fixture.whenStable();
    expect(all('main h1')[0].textContent).toBe('Lançamentos');
  });
});
