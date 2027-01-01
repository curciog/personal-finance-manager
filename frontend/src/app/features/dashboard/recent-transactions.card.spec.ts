import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Transaction } from '../transactions/transaction.service';
import { RecentTransactionsCard } from './recent-transactions.card';

registerLocaleData(localePt);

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

  const categories = [
    { id: 'c1', icon: 'restaurant', color: '#EF6C00' },
    { id: 'c2', icon: 'home', color: '#6D4C41' },
  ];
  const accounts = [{ id: 'a1', name: 'Nubank' }];

  const text = (): string => fixture.nativeElement.textContent;
  const rows = (): string[][] =>
    [...fixture.nativeElement.querySelectorAll('li')].map((row) =>
      [...row.querySelectorAll('span')].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()),
    );
  const amountClasses = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('li span:last-child')].map((cell) => cell.className);
  // The drawing, by how it begins, and the color of each icon.
  const icons = (): string[][] =>
    [...fixture.nativeElement.querySelectorAll('app-category-icon')].map((icon: HTMLElement) => [
      icon
        .querySelector('path')!
        .getAttribute('d')!
        .split(/[ a-zA-Z]/)[1],
      icon.style.getPropertyValue('--c'),
    ]);
  const expectList = () => api.expectOne((request) => request.url === '/api/v1/transactions');
  const page = (items: Transaction[]) => ({
    items,
    page: 0,
    size: 5,
    totalElements: items.length,
    totalPages: 1,
  });
  const receive = async (items: Transaction[]): Promise<void> => {
    expectList().flush(page(items));
    api.expectOne('/api/v1/categories').flush(categories);
    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();
  };
  const create = (): void => {
    fixture = TestBed.createComponent(RecentTransactionsCard);
    api = TestBed.inject(HttpTestingController);
  };
  // Noon of the 25th, a Friday.
  const christmas = (): void => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 25, 12));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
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
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/accounts');
  });

  it('shows the description, account, day and amount of each one', async () => {
    christmas();
    create();
    await receive([pay, lunch]);

    expect(rows()).toEqual([
      ['December pay', 'Nubank', 'Ontem', '+ 1.234,50'],
      ['Lunch', 'Nubank', 'qui, 1 jan', '10,50'],
    ]);
    expect(amountClasses()).toEqual(['amount income', 'amount expense']);
  });

  it.each([
    ['2026-12-25', 'Hoje'],
    ['2026-12-24', 'Ontem'],
    ['2026-12-23', 'qua, 23 dez'],
    ['2026-12-19', 'sáb, 19 dez'],
  ])('writes the day %s as %s', async (transactionDate, day) => {
    christmas();
    create();
    await receive([{ ...lunch, transactionDate }]);

    expect(rows()[0][2]).toBe(day);
  });

  it('calls the last day of a year yesterday on the first of the next', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    create();
    await receive([{ ...lunch, transactionDate: '2026-12-31' }]);

    expect(rows()[0][2]).toBe('Ontem');
  });

  it('says Hoje late at night in Brazil, when it is already tomorrow in UTC', async () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T02:30:00Z'));
    create();
    await receive([
      { ...lunch, transactionDate: '2026-12-24' },
      { ...pay, transactionDate: '2026-12-23' },
    ]);

    expect(rows().map((row) => row[2])).toEqual(['Hoje', 'Ontem']);
  });

  it('finds yesterday across the end of a month, and writes May without its dot', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2028, 2, 1, 12));
    create();
    await receive([
      { ...lunch, transactionDate: '2028-02-29' },
      { ...pay, transactionDate: '2027-05-03' },
    ]);

    expect(rows().map((row) => row[2])).toEqual(['Ontem', 'seg, 3 mai']);
  });

  it('draws the icon of each category, and of Receita for what comes in', async () => {
    create();
    await receive([pay, { ...lunch, categoryId: 'c2' }]);

    expect(icons()).toEqual([
      ['12', 'var(--alimentacao)'],
      ['4', 'var(--moradia)'],
    ]);
  });

  it('keeps the account, and draws Outros, when only the list of categories fails', async () => {
    christmas();
    create();
    expectList().flush(page([lunch]));
    api.expectOne('/api/v1/categories').flush(null, { status: 500, statusText: 'Server Error' });
    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();

    expect(rows()).toEqual([['Lunch', 'Nubank', 'qui, 1 jan', '10,50']]);
    expect(icons()).toEqual([['6', 'var(--neutro)']]);
  });

  it('shows the rows without account, in Outros, when both lists fail', async () => {
    christmas();
    create();
    expectList().flush(page([lunch, pay]));
    for (const url of ['/api/v1/categories', '/api/v1/accounts']) {
      api.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });
    }
    await fixture.whenStable();

    expect(rows()[0]).toEqual(['Lunch', '', 'qui, 1 jan', '10,50']);
    // Outros, and Receita for what comes in.
    expect(icons()).toEqual([
      ['6', 'var(--neutro)'],
      ['12', 'var(--neutro)'],
    ]);
    expect(fixture.nativeElement.querySelector('.with-account')).toBeNull();
  });

  it('shows the rows at once, and adds the icon and the account as each list arrives', async () => {
    christmas();
    create();
    expectList().flush(page([lunch]));
    await fixture.whenStable();

    // Without either list: the drawing of Outros, in its gray, and no account.
    expect(rows()).toEqual([['Lunch', '', 'qui, 1 jan', '10,50']]);
    expect(icons()).toEqual([['6', 'var(--neutro)']]);

    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();
    expect(rows()[0][1]).toBe('Nubank');

    api.expectOne('/api/v1/categories').flush(categories);
    await fixture.whenStable();
    expect(icons()).toEqual([['7', 'var(--alimentacao)']]);
    expect(rows()[0][1]).toBe('Nubank');
  });

  it('links to the list of transactions', async () => {
    create();
    await receive([pay]);

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    expect(link.textContent!.trim()).toBe('Ver todos');
    expect(link.getAttribute('href')).toBe('/transactions');
  });

  it('says when there is nothing up to today', async () => {
    create();
    await receive([]);

    expect(text()).toContain('Nenhum lançamento até hoje.');
  });

  it('shows an error, and loads again on Try again', async () => {
    create();
    expectList().flush(null, { status: 500, statusText: 'Server Error' });
    // No longer waited for, and asked again with the rest.
    expect(api.expectOne('/api/v1/categories').cancelled).toBe(true);
    expect(api.expectOne('/api/v1/accounts').cancelled).toBe(true);
    await fixture.whenStable();
    expect(text()).toContain('Os últimos lançamentos não carregaram.');
    expect(text()).not.toContain('Nenhum lançamento até hoje.');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receive([pay]);

    expect(rows().length).toBe(1);
  });

  it('cancels the load when the page is left', () => {
    create();
    const requests = [
      expectList(),
      api.expectOne('/api/v1/categories'),
      api.expectOne('/api/v1/accounts'),
    ];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });
});
