import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Transaction } from '../transactions/transaction.service';
import { RecentTransactionsCard } from './recent-transactions.card';

describe('RecentTransactionsCard', () => {
  let fixture: ComponentFixture<RecentTransactionsCard>;
  let api: HttpTestingController;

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
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-01-01',
  };

  const text = (): string => fixture.nativeElement.textContent;
  const rows = (): string[][] =>
    [...fixture.nativeElement.querySelectorAll('li')].map((row) =>
      [...row.querySelectorAll('span')].map((cell) => cell.textContent.trim()),
    );
  const amountClasses = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('li span:last-child')].map((cell) => cell.className);
  const expectList = () => api.expectOne((request) => request.url === '/api/v1/transactions');
  const receive = async (items: Transaction[]): Promise<void> => {
    expectList().flush({ items, page: 0, size: 5, totalElements: items.length, totalPages: 1 });
    await fixture.whenStable();
  };
  const create = (): void => {
    fixture = TestBed.createComponent(RecentTransactionsCard);
    api = TestBed.inject(HttpTestingController);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    api.verify();
  });

  it('asks for the five latest up to today, also late at night in Brazil', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ toFake: ['Date'] });
    // 23:30 on the 24th in Sao Paulo, already the 25th in UTC.
    vi.setSystemTime(new Date('2026-12-25T02:30:00Z'));

    create();

    const { request } = expectList();
    const sent = new URL(request.urlWithParams, 'http://localhost').searchParams;
    expect(Object.fromEntries(sent)).toEqual({ page: '0', size: '5', to: '2026-12-24' });
  });

  it('shows the date, the description and the signed amount of each one', async () => {
    create();
    await receive([pay, lunch]);

    expect(rows()).toEqual([
      ['24 de dez. de 2026', 'December pay', '+R$\u00a01.234,50'],
      ['1 de jan. de 2026', 'Lunch', '-R$\u00a010,50'],
    ]);
    expect(amountClasses()).toEqual(['amount income', 'amount expense']);
  });

  it('links to the list of transactions', async () => {
    create();
    await receive([pay]);

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    expect(link.textContent!.trim()).toBe('View all');
    expect(link.getAttribute('href')).toBe('/transactions');
  });

  it('says when there is nothing up to today', async () => {
    create();
    await receive([]);

    expect(text()).toContain('No transactions up to today.');
  });

  it('shows an error, and loads again on Try again', async () => {
    create();
    expectList().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text()).toContain('Could not load the recent transactions.');
    expect(text()).not.toContain('No transactions up to today.');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receive([pay]);

    expect(rows().length).toBe(1);
  });

  it('cancels the load when the page is left', () => {
    create();
    const request = expectList();

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });
});
