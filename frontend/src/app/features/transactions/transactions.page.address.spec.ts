import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Location } from '@angular/common';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { Transaction } from './transaction.service';
import { TransactionsPage } from './transactions.page';

// The page behind its real address, as when it is reloaded or reached with the back button.
describe('TransactionsPage address', () => {
  let harness: RouterTestingHarness;
  let api: HttpTestingController;
  let location: Location;

  const wallet: Account = {
    id: 'a1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 0,
    currentBalance: 0,
    active: true,
  };
  const oldBank: Account = { ...wallet, id: 'a2', name: 'Old bank', active: false };
  const salary: Category = {
    id: 'c1',
    name: 'Salary',
    type: 'INCOME',
    color: '#000000',
    icon: 'payments',
    isDefault: true,
    active: true,
  };
  const food: Category = { ...salary, id: 'c2', name: 'Food', type: 'EXPENSE', active: false };
  const lunch: Transaction = {
    id: 't1',
    accountId: 'a2',
    categoryId: 'c2',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-01-01',
    notes: null,
  };

  const isList = (request: HttpRequest<unknown>): boolean => request.url === '/api/v1/transactions';
  const expectList = (): TestRequest => api.expectOne(isList);
  // What the API was asked for.
  const asked = ({ request }: TestRequest): Record<string, string> =>
    Object.fromEntries(new URL(request.urlWithParams, 'http://localhost').searchParams);
  const flush = async (request: TestRequest, items = [lunch], total = 45): Promise<void> => {
    request.flush({ items, page: 0, size: 20, totalElements: total, totalPages: 1 });
    await harness.fixture.whenStable();
  };
  const receiveNames = (): void => {
    api.expectOne('/api/v1/accounts').flush([wallet, oldBank]);
    api.expectOne('/api/v1/categories').flush([food, salary]);
  };

  const open = async (url = '/transactions'): Promise<void> => {
    harness = await RouterTestingHarness.create();
    // Without this the router does not hear the back button.
    TestBed.inject(Router).setUpLocationChangeListener();
    await harness.navigateByUrl(url);
  };
  const openLoaded = async (total = 45): Promise<void> => {
    await open();
    receiveNames();
    await flush(expectList(), [lunch], total);
  };
  const back = async (): Promise<TestRequest> => {
    location.back();
    return vi.waitFor(() => expectList());
  };

  const element = (): HTMLElement => harness.fixture.nativeElement;
  const text = (): string => element().textContent!;
  const loader = () => TestbedHarnessEnvironment.loader(harness.fixture);
  const select = (control: string): Promise<MatSelectHarness> =>
    loader().getHarness(MatSelectHarness.with({ selector: `[formControlName=${control}]` }));
  const choose = async (control: string, option: string): Promise<void> =>
    (await select(control)).clickOptions({ text: option });
  const chosen = async (control: string): Promise<string> => (await select(control)).getValueText();
  const dateInput = (control: 'from' | 'to'): HTMLInputElement =>
    element().querySelector(`input[formControlName=${control}]`)!;
  const setDate = (control: 'from' | 'to', value: string): void => {
    dateInput(control).value = value;
    dateInput(control).dispatchEvent(new Event('input'));
  };
  const click = async (selector: string): Promise<void> => {
    element().querySelector<HTMLButtonElement>(selector)!.click();
    await harness.fixture.whenStable();
  };
  const press = async (label: 'Aplicar' | 'Limpar'): Promise<void> => {
    [...element().querySelectorAll('button')]
      .find((button) => button.textContent!.trim() === label)!
      .click();
    await harness.fixture.whenStable();
  };
  const nextPage = (): Promise<void> => click('button[aria-label="Próxima página"]');
  const previousPage = (): Promise<void> => click('button[aria-label="Página anterior"]');
  const pageSize = async (size: number): Promise<void> =>
    (await loader().getHarness(MatPaginatorHarness)).setPageSize(size);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'transactions', component: TransactionsPage }]),
        provideHttpClient(),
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

  it('fills the fields from the address, and loads what it says', async () => {
    const url =
      '/transactions?from=2026-01-01&to=2026-01-31&accountId=a2&categoryId=c2' +
      '&type=EXPENSE&page=2&size=10';
    await open(url);
    receiveNames();

    const request = expectList();
    expect(asked(request)).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
      accountId: 'a2',
      categoryId: 'c2',
      type: 'EXPENSE',
      // The API counts pages from 0.
      page: '1',
      size: '10',
    });
    await flush(request);

    expect([dateInput('from').value, dateInput('to').value]).toEqual(['2026-01-01', '2026-01-31']);
    expect([await chosen('accountId'), await chosen('categoryId'), await chosen('type')]).toEqual([
      'Old bank (arquivada)',
      'Food (arquivada)',
      'Gasto',
    ]);
    expect(text()).toContain('11 – 20 de 45');
    expect(location.path()).toBe(url);
  });

  it('writes Apply and Clear in the address, without the defaults', async () => {
    await openLoaded();

    setDate('from', '2026-01-01');
    await choose('type', 'Receita');
    await press('Aplicar');

    expect(location.path()).toBe('/transactions?from=2026-01-01&type=INCOME');
    await flush(expectList());

    await press('Limpar');

    expect(location.path()).toBe('/transactions');
    expect(asked(expectList())).toEqual({ page: '0', size: '20' });
  });

  it('writes the page and its size in the address', async () => {
    await openLoaded();

    await nextPage();
    expect(location.path()).toBe('/transactions?page=2');
    await flush(expectList());

    // The first row shown is the 21st, which is on the third page of 10.
    await pageSize(10);
    expect(location.path()).toBe('/transactions?page=3&size=10');
    await flush(expectList());

    await previousPage();
    await flush(expectList());
    await previousPage();
    expect(location.path()).toBe('/transactions?size=10');
    await flush(expectList());

    await pageSize(20);
    expect(location.path()).toBe('/transactions');
    await flush(expectList());
  });

  it('goes back to the page and filters of before with the back button', async () => {
    await openLoaded();
    await choose('type', 'Gasto');
    await press('Aplicar');
    await flush(expectList());
    await nextPage();
    await flush(expectList());

    let request = await back();
    expect(asked(request)).toEqual({ type: 'EXPENSE', page: '0', size: '20' });
    await flush(request);

    request = await back();
    expect(asked(request)).toEqual({ page: '0', size: '20' });
    await flush(request);
    expect(await chosen('type')).toBe('Todos');
    expect(location.path()).toBe('/transactions');
  });

  it('undoes only the last filter with the back button', async () => {
    await openLoaded();
    await choose('type', 'Gasto');
    await press('Aplicar');
    await flush(expectList());
    await choose('accountId', 'Wallet');
    await press('Aplicar');
    await flush(expectList());

    const request = await back();

    expect(asked(request)).toEqual({ type: 'EXPENSE', page: '0', size: '20' });
    await flush(request);
    expect([await chosen('accountId'), await chosen('type')]).toEqual(['Todas', 'Gasto']);
    expect(location.path()).toBe('/transactions?type=EXPENSE');
  });

  it('keeps what is being edited when only the page changes', async () => {
    await openLoaded();
    setDate('from', '2025-01-01');

    await nextPage();
    await flush(expectList());

    expect(dateInput('from').value).toBe('2025-01-01');
  });

  it('asks again on Apply when the address stays the same', async () => {
    await openLoaded();

    await press('Aplicar');

    expect(api.match(isList)).toHaveLength(1);
  });

  it('ignores the values of the address that make no sense, without an error', async () => {
    await open(
      '/transactions?from=2026-02-30&to=soon&accountId=nobody&categoryId=c1' +
        '&type=EXPENSE&page=abc&size=33&colour=red',
    );
    receiveNames();

    // Salary is not an expense category.
    const request = expectList();
    expect(asked(request)).toEqual({ type: 'EXPENSE', page: '0', size: '20' });
    await flush(request);

    expect([await chosen('accountId'), await chosen('categoryId')]).toEqual(['Todas', 'Todas']);
    expect(element().querySelector('.error')).toBeNull();
  });

  it('shows everything when nothing in the address can be used', async () => {
    await open('/transactions?accountId=nobody');
    receiveNames();

    const request = expectList();
    expect(asked(request)).toEqual({ page: '0', size: '20' });
    await flush(request, [], 0);

    expect(text()).toContain('Nenhum lançamento ainda. Comece em Novo lançamento.');
  });

  it('checks the address again when the names fail to load', async () => {
    await open('/transactions?accountId=a1');
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    await click('[role=alert] button');
    receiveNames();

    expect(asked(expectList())).toEqual({ accountId: 'a1', page: '0', size: '20' });
  });

  it('moves back to the last page with rows, without adding to the history', async () => {
    await openLoaded(21);
    await harness.navigateByUrl('/transactions?page=5');

    await flush(expectList(), [], 21);
    const request = expectList();
    expect(asked(request)).toEqual({ page: '1', size: '20' });
    await flush(request, [lunch], 21);
    expect(location.path()).toBe('/transactions?page=2');

    // Going back to the page that does not exist would only bring the user here again.
    await flush(await back(), [lunch], 21);
    expect(location.path()).toBe('/transactions');
  });
});
