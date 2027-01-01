import { Location } from '@angular/common';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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
  // The days the API was asked for.
  const asked = ({ request }: TestRequest): string =>
    `${request.params.get('from')} a ${request.params.get('to')}`;
  const flush = async (request: TestRequest, items = [lunch]): Promise<void> => {
    request.flush({ items, page: 0, size: 100, totalElements: items.length, totalPages: 1 });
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
  const openLoaded = async (url = '/transactions'): Promise<void> => {
    await open(url);
    receiveNames();
    await flush(expectList());
  };

  const element = (): HTMLElement => harness.fixture.nativeElement;
  const text = (): string => element().textContent!;
  const month = (): string => element().querySelector('.month')!.textContent!.trim();
  const press = async (label: 'Mês anterior' | 'Próximo mês'): Promise<void> => {
    element().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
    await harness.fixture.whenStable();
  };

  const box = (): HTMLInputElement => element().querySelector('input[type=search]')!;
  const type = async (search: string): Promise<void> => {
    box().value = search;
    box().dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  };
  const pressed = (): string => element().querySelector('[aria-pressed=true]')!.textContent!.trim();
  const choose = async (label: 'Tudo' | 'Saídas' | 'Entradas'): Promise<void> => {
    [...element().querySelectorAll('button')]
      .find((button) => button.textContent!.trim() === label)!
      .click();
    await harness.fixture.whenStable();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15));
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
    vi.useRealTimers();
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it.each([
    ['/transactions', '2026-12-01 a 2026-12-31', 'Dezembro 2026'],
    ['/transactions?month=2026-02', '2026-02-01 a 2026-02-28', 'Fevereiro 2026'],
    ['/transactions?month=soon', '2026-12-01 a 2026-12-31', 'Dezembro 2026'],
    ['/transactions?month=2026-13', '2026-12-01 a 2026-12-31', 'Dezembro 2026'],
    // As the list wrote it before it went by months.
    [
      '/transactions?from=2026-01-01&to=2026-01-31&accountId=a1&page=3&size=50',
      '2026-12-01 a 2026-12-31',
      'Dezembro 2026',
    ],
  ])('shows at %s the month it says', async (url, days, name) => {
    await open(url);
    receiveNames();

    const request = expectList();
    expect(asked(request)).toBe(days);
    await flush(request);

    expect(month()).toBe(name);
  });

  it('goes from month to month, also ahead, writing it in the address', async () => {
    await openLoaded();

    await press('Mês anterior');
    expect(location.path()).toBe('/transactions?month=2026-11');
    expect(month()).toBe('Novembro 2026');
    await flush(expectList());
    // A month that is over does not stop today.
    expect(text()).not.toContain('até hoje');

    await press('Próximo mês');
    // The current month is the clean address.
    expect(location.path()).toBe('/transactions');
    await flush(expectList());

    await press('Próximo mês');
    expect(location.path()).toBe('/transactions?month=2027-01');
    expect(asked(expectList())).toBe('2027-01-01 a 2027-01-31');
  });

  it('never shows a month under the name of another', async () => {
    await openLoaded();
    await press('Mês anterior');
    // The rows of December do not stay under November.
    expect(element().querySelector('tbody')).toBeNull();
    const november = expectList();

    await press('Mês anterior');

    expect(november.cancelled).toBe(true);
    await flush(expectList(), [{ ...lunch, description: 'October lunch' }]);
    expect(month()).toBe('Outubro 2026');
    expect(text()).toContain('October lunch');
  });

  it('drops a long month left before its last page arrives', async () => {
    await openLoaded();
    await press('Mês anterior');
    const items = [{ ...lunch, description: 'November lunch' }];
    expectList().flush({ items, page: 0, size: 100, totalElements: 101, totalPages: 2 });
    const rest = expectList();

    await press('Mês anterior');

    expect(rest.cancelled).toBe(true);
    await flush(expectList(), [{ ...lunch, description: 'October lunch' }]);
    expect(text()).toContain('October lunch');
    expect(text()).not.toContain('November lunch');
  });

  it('shows the rows of a month again when going back to it fails', async () => {
    await openLoaded();
    const fail = async (): Promise<void> => {
      expectList().flush(null, { status: 500, statusText: 'Server Error' });
      await harness.fixture.whenStable();
    };

    await press('Próximo mês');
    await fail();
    expect(text()).toContain('Não deu para carregar suas contas.');

    await press('Mês anterior');
    await fail();
    expect(text()).toContain('Lunch');
    expect(text()).not.toContain('Não deu para carregar suas contas.');
  });

  it('adds up nothing in a month that is all ahead', async () => {
    await open('/transactions?month=2027-01');
    receiveNames();
    await flush(expectList(), [{ ...lunch, transactionDate: '2027-01-05' }]);

    expect(element().querySelector('h2')!.textContent).toBe('Ainda a lápis');
    const totals = [...element().querySelectorAll('.totals dd')].map((value) =>
      value.textContent!.trim(),
    );
    expect(totals).toEqual(['R$\u00a00,00', 'R$\u00a00,00', 'R$\u00a00,00']);
  });

  it('goes back to the month of before with the back button', async () => {
    await openLoaded();
    await press('Mês anterior');
    await flush(expectList());

    location.back();
    const request = await vi.waitFor(() => expectList());

    expect(asked(request)).toBe('2026-12-01 a 2026-12-31');
    await flush(request);
    expect(location.path()).toBe('/transactions');
  });

  it('fills the search and the button from the address', async () => {
    await openLoaded('/transactions?type=EXPENSE&q=lun');

    expect([box().value, pressed()]).toEqual(['lun', 'Saídas']);
    expect(text()).toContain('Lunch');
  });

  it('lists everything for a type that does not exist', async () => {
    await openLoaded('/transactions?type=soon');

    expect(pressed()).toBe('Tudo');
  });

  it('writes the search and the button in the address, without asking the API again', async () => {
    await openLoaded();

    await type('lun');
    await choose('Saídas');
    expect(location.path()).toBe('/transactions?type=EXPENSE&q=lun');

    await type('');
    await choose('Tudo');
    expect(location.path()).toBe('/transactions');
    // afterEach fails on a request left unanswered.
    api.expectNone(isList);
  });

  it('keeps them from month to month', async () => {
    await openLoaded('/transactions?type=EXPENSE&q=lun');

    await press('Mês anterior');

    expect(location.path()).toBe('/transactions?month=2026-11&type=EXPENSE&q=lun');
    await flush(expectList());
  });

  it('adds no step to the history for each letter', async () => {
    await openLoaded();
    await press('Mês anterior');
    await flush(expectList());
    await type('l');
    await type('lu');
    await choose('Saídas');

    location.back();
    const request = await vi.waitFor(() => expectList());

    expect(location.path()).toBe('/transactions');
    await flush(request);
    expect([box().value, pressed()]).toEqual(['', 'Tudo']);
  });
});
