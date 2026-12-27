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
  const titled = (title: string): Promise<void> =>
    vi.waitFor(() => expect(document.title).toBe(title));
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];

  it.each([
    ['/', 'Dashboard'],
    ['/accounts', 'Accounts'],
    ['/accounts/new', 'New account'],
    ['/accounts/a1/edit', 'Edit account'],
    ['/categories', 'Categories'],
    ['/categories/new', 'New category'],
    ['/categories/c1/edit', 'Edit category'],
    ['/transactions', 'Transactions'],
    ['/transactions/new', 'New transaction'],
    ['/transactions/t1/edit', 'Edit transaction'],
    ['/settings', 'Settings'],
  ])('names the tab of %s "%s"', async (url, page) => {
    await signedIn(url);

    await titled(`${page} · Finance Manager`);
  });

  it.each([
    ['/login', 'Sign in', 'Welcome back'],
    ['/register', 'Create account', 'Create your account'],
  ])('names the tab of %s and has its title as the heading', async (url, page, heading) => {
    await signedOut(url);

    await titled(`${page} · Finance Manager`);
    await fixture.whenStable();
    expect(all('h1').map((h1) => h1.textContent!.trim())).toEqual([heading]);
    expect(all('main h1').length).toBe(1);
    // Outside the layout, so the page itself says which app this is.
    expect(all('app-brand')[0].textContent!.trim()).toBe('Finance Manager');
    expect(all('app-brand img')[0].getAttribute('src')).toBe('favicon.svg');
  });

  it('names the tab when the service cannot be reached', async () => {
    open('/accounts');
    (await request('/api/v1/auth/refresh')).flush(null, { status: 503, statusText: 'Error' });

    await titled('Service unavailable · Finance Manager');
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

  it('opens the settings from the name at the top', async () => {
    await signedIn('/accounts');
    (await request('/api/v1/accounts')).flush([]);
    await titled('Accounts · Finance Manager');
    await fixture.whenStable();

    all('mat-toolbar a[href="/settings"]')[0].click();

    await titled('Settings · Finance Manager');
    await fixture.whenStable();
    expect(all('main h1')[0].textContent).toBe('Settings');
  });

  it('changes the title with the page, and marks as main the page without the menu', async () => {
    await signedIn('/accounts');
    (await request('/api/v1/accounts')).flush([]);
    await titled('Accounts · Finance Manager');
    await fixture.whenStable();

    expect(all('main').length).toBe(1);
    expect(all('main h1')[0].textContent).toBe('Accounts');
    expect(all('main mat-nav-list, main mat-toolbar')).toEqual([]);

    all('mat-nav-list a')
      .find((link) => link.textContent!.includes('Categories'))!
      .click();

    await titled('Categories · Finance Manager');
    await fixture.whenStable();
    expect(all('main h1')[0].textContent).toBe('Categories');
  });
});
