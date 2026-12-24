import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { PageResponse, Transaction } from './transaction.service';
import { TransactionsPage } from './transactions.page';

describe('TransactionsPage', () => {
  let fixture: ComponentFixture<TransactionsPage>;
  let api: HttpTestingController;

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

  const pay: Transaction = {
    id: 't1',
    accountId: 'a1',
    categoryId: 'c1',
    type: 'INCOME',
    description: 'December pay',
    amount: 1234.5,
    transactionDate: '2026-12-24',
    notes: null,
  };
  const lunch: Transaction = {
    ...pay,
    id: 't2',
    accountId: 'a2',
    categoryId: 'c2',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-01-01',
  };

  const pageOf = (items: Transaction[], totalElements = items.length) =>
    ({
      items,
      page: 0,
      size: 20,
      totalElements,
      totalPages: Math.ceil(totalElements / 20),
    }) satisfies PageResponse<Transaction>;

  const expectPage = (page = 0, size = 20): TestRequest =>
    api.expectOne(`/api/v1/transactions?page=${page}&size=${size}`);

  const receiveNames = (): void => {
    api.expectOne('/api/v1/accounts').flush([wallet, oldBank]);
    api.expectOne('/api/v1/categories').flush([salary, food]);
  };

  const receiveFirstPage = async (items: Transaction[], total = items.length): Promise<void> => {
    receiveNames();
    expectPage().flush(pageOf(items, total));
    await fixture.whenStable();
  };

  const text = (): string => fixture.nativeElement.textContent;
  const cells = (row: number): string[] =>
    [...fixture.nativeElement.querySelectorAll(`tbody tr:nth-child(${row}) td`)].map((cell) =>
      cell.textContent.trim(),
    );
  const paginator = (): HTMLElement | null => fixture.nativeElement.querySelector('mat-paginator');
  const nextPage = async (): Promise<void> => {
    fixture.nativeElement.querySelector('button[aria-label="Next page"]').click();
    await fixture.whenStable();
  };
  const previousPage = async (): Promise<void> => {
    fixture.nativeElement.querySelector('button[aria-label="Previous page"]').click();
    await fixture.whenStable();
  };
  const tryAgain = (): void => fixture.nativeElement.querySelector('[role=alert] button').click();

  beforeEach(() => {
    // Behind UTC, where reading a day as UTC midnight shows the day before.
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TransactionsPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    api.verify();
  });

  it('shows each transaction with its names, including the inactive ones', async () => {
    await receiveFirstPage([pay, lunch]);

    expect(cells(1)).toEqual(['Dec 24, 2026', 'December pay', 'Salary', 'Wallet', '+R$1,234.50']);
    expect(cells(2)).toEqual(['Jan 1, 2026', 'Lunch', 'Food', 'Old bank', '-R$10.50']);
  });

  it('colors income and expense differently', async () => {
    await receiveFirstPage([pay, lunch]);

    const classes = [...fixture.nativeElement.querySelectorAll('tbody span')].map(
      (span) => (span as HTMLElement).className,
    );
    expect(classes).toEqual(['income', 'expense']);
  });

  it('shows a message and no paginator when there are no transactions', async () => {
    await receiveFirstPage([]);

    expect(text()).toContain('You do not have any transactions yet.');
    expect(paginator()).toBeNull();
  });

  it('shows an error instead of the empty message when the first load fails', async () => {
    receiveNames();
    expectPage().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Could not load your transactions.');
    expect(text()).not.toContain('You do not have any transactions yet.');
    expect(paginator()).toBeNull();
  });

  it('asks only for the transactions when the page changes', async () => {
    await receiveFirstPage([pay], 45);

    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    expect(cells(1)).toContain('Lunch');
    expect(cells(1)).toContain('Old bank');
  });

  it('asks for the previous page when going back', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    await previousPage();
    expectPage(0).flush(pageOf([pay], 45));
    await fixture.whenStable();

    expect(cells(1)).toContain('December pay');
  });

  it('asks for the new size, on the page that still has the first row shown', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    const harness = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatPaginatorHarness);
    await harness.setPageSize(10);

    // The first row shown was the 21st, which is on the third page of 10.
    expectPage(2, 10);
  });

  it('cancels the previous request when the page changes again', async () => {
    await receiveFirstPage([pay], 45);

    await nextPage();
    const second = expectPage(1);
    await nextPage();

    expect(second.cancelled).toBe(true);
    expectPage(2).flush(pageOf([lunch], 45));
    await fixture.whenStable();
    expect(cells(1)).toContain('Lunch');
  });

  it('cancels the load when the page is left', () => {
    const requests = [
      expectPage(),
      api.expectOne('/api/v1/accounts'),
      api.expectOne('/api/v1/categories'),
    ];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });

  it('loads the names again after failing to load them', async () => {
    const transactions = expectPage();
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(transactions.cancelled).toBe(true);
    expect(text()).toContain('Could not load your transactions.');

    tryAgain();

    await receiveFirstPage([pay]);
    expect(cells(1)).toContain('Wallet');
  });

  it('tries the same page again after it fails', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text()).toContain('Could not load your transactions.');
    expect(paginator()).not.toBeNull();

    tryAgain();

    expectPage(1);
  });
});
