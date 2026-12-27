import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/http/auth.interceptor';
import { fakeScreen } from '../../shared/screen.fake';
import { TransactionFormPage } from './transaction-form.page';

// The whole app, going from the list to the form and back.
describe('going from the transaction list to the form and back', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let location: Location;
  let screen: ReturnType<typeof fakeScreen>;

  const wallet = {
    id: 'a1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 0,
    currentBalance: 0,
    active: true,
  };
  const food = {
    id: 'c1',
    name: 'Food',
    type: 'EXPENSE',
    color: '#000000',
    icon: 'restaurant',
    isDefault: true,
    active: true,
  };
  const lunch = {
    id: 't1',
    accountId: 'a1',
    categoryId: 'c1',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
    notes: null,
  };
  const filtered = '/transactions?accountId=a1&type=EXPENSE&page=2';
  const askedForFiltered = { accountId: 'a1', type: 'EXPENSE', page: '1', size: '20' };

  beforeEach(() => {
    screen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        screen.provider,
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

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));
  // More than one asks for the accounts when the app opens on a computer: the menu and the page.
  const receiveNames = async (askingForAccounts = 1): Promise<void> => {
    const asked: TestRequest[] = [];
    await vi.waitFor(() => {
      asked.push(...api.match('/api/v1/accounts'));
      expect(asked.length).toBe(askingForAccounts);
    });
    asked.forEach((one) => one.flush([wallet]));
    (await request('/api/v1/categories')).flush([food]);
  };
  // The menu of a computer asks for the balances again once a transaction is saved.
  const receiveBalances = (): void => api.expectOne('/api/v1/accounts').flush([wallet]);
  // Answers the list, and tells what it asked for.
  const receiveList = async (): Promise<Record<string, string>> => {
    const list = await vi.waitFor(() =>
      api.expectOne((r) => r.method === 'GET' && r.url === '/api/v1/transactions'),
    );
    list.flush({ items: [lunch], page: 0, size: 20, totalElements: 45, totalPages: 3 });
    await fixture.whenStable();
    return Object.fromEntries(new URL(list.request.urlWithParams, 'http://localhost').searchParams);
  };
  const receiveForm = async (edited: boolean, askingForAccounts = 1): Promise<void> => {
    await receiveNames(askingForAccounts);
    if (edited) {
      (await request('/api/v1/transactions/t1')).flush(lunch);
    }
    await fixture.whenStable();
  };

  const open = async (url: string): Promise<void> => {
    location.go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };
  const openList = async (url = filtered, askingForAccounts = 2): Promise<void> => {
    await open(url);
    await receiveNames(askingForAccounts);
    await receiveList();
  };

  // A link or a button, by what is written on it.
  const click = async (label: string, within = 'app-root, body'): Promise<void> => {
    const found = await vi.waitFor(() => {
      const element = [...document.querySelector(within)!.querySelectorAll('a, button')].find(
        (item) => item.textContent!.trim().endsWith(label),
      );
      expect(element).toBeDefined();
      return element as HTMLElement;
    });
    found.click();
  };
  const inPage = (label: string): Promise<void> => {
    const element = [...fixture.nativeElement.querySelectorAll('.content a, .content button')].find(
      (item: HTMLElement) => item.textContent!.trim() === label,
    ) as HTMLElement;
    element.click();
    return Promise.resolve();
  };
  const menu = (): Promise<void> => click('Lançamentos', 'app-sidebar, mat-nav-list');
  const fillNew = (): void => {
    const page: TransactionFormPage = fixture.debugElement.query(
      By.directive(TransactionFormPage),
    ).componentInstance;
    page.form.patchValue({
      accountId: 'a1',
      categoryId: 'c1',
      description: 'Dinner',
      amount: '20',
    });
  };

  it.each([
    ['a computer', 1280, true],
    ['a phone', 390, false],
  ])('keeps the filters and the page after saving an edit on %s', async (_, width, table) => {
    screen.resize(width);
    // Only a computer has the menu with the balances.
    await openList(filtered, table ? 2 : 1);
    expect(fixture.nativeElement.querySelector('.content table') !== null).toBe(table);
    await inPage('Editar');
    await receiveForm(true);

    await inPage('Salvar');
    (await request('/api/v1/transactions/t1')).flush(lunch);
    if (table) {
      receiveBalances();
    }
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it.each([
    ['Editar', true],
    ['Novo lançamento', false],
  ])('keeps the filters and the page on Cancel, after %s', async (link, edited) => {
    await openList();
    await inPage(link);
    await receiveForm(edited);

    await inPage('Cancelar');
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('opens the list without filters after saving a new transaction', async () => {
    await openList();
    await inPage('Novo lançamento');
    await receiveForm(false);
    fillNew();

    await inPage('Salvar');
    (await request('/api/v1/transactions')).flush({ ...lunch, id: 't2' });
    receiveBalances();
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it('still knows the list after the edit form is reloaded', async () => {
    await open('/transactions/t1/edit?accountId=a1&type=EXPENSE&page=2');
    await receiveForm(true, 2);

    await inPage('Cancelar');
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('keeps the filters on the way back from a transaction that is gone', async () => {
    await open('/transactions/t9/edit?page=2');
    await receiveNames(2);
    (await request('/api/v1/transactions/t9')).flush(null, {
      status: 404,
      statusText: 'Not Found',
    });
    await fixture.whenStable();

    await inPage('Voltar para os lançamentos');
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '1', size: '20' });
    expect(location.path()).toBe('/transactions?page=2');
  });

  it('filters the list by the account clicked on the menu, already on the list', async () => {
    await openList('/transactions');
    const field = (): string =>
      fixture.nativeElement
        .querySelector('.content [formControlName=accountId]')
        .textContent.trim();
    expect(field()).not.toContain('Wallet');

    fixture.nativeElement.querySelector('app-sidebar a[href="/transactions?accountId=a1"]').click();

    expect(await receiveList()).toEqual({ accountId: 'a1', page: '0', size: '20' });
    expect(location.path()).toBe('/transactions?accountId=a1');
    expect(field()).toContain('Wallet');
  });

  it('opens the clean list from the menu, on the filtered list', async () => {
    await openList();

    await menu();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it('opens the clean list from the menu, on the form', async () => {
    await openList();
    await inPage('Editar');
    await receiveForm(true);

    await menu();
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it.each([
    ['on the clean list', '/transactions'],
    ['on its second page', '/transactions?page=2'],
  ])('drops what was typed and not applied when the menu is clicked %s', async (_, url) => {
    await openList(url);
    const from: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[formControlName=from]',
    );
    from.value = '2026-01-01';
    from.dispatchEvent(new Event('input'));

    await menu();
    if (url !== '/transactions') {
      await receiveList();
    }
    await fixture.whenStable();

    expect(from.value).toBe('');
    expect(location.path()).toBe('/transactions');
  });
});
