import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable } from 'rxjs';
import { AccountData, AccountService } from '../accounts/account.service';
import { TransactionData, TransactionService } from '../transactions/transaction.service';
import { DashboardPage } from './dashboard.page';
import { Dashboard } from './dashboard.service';

describe('DashboardPage', () => {
  let fixture: ComponentFixture<DashboardPage>;
  let api: HttpTestingController;

  const december: Dashboard = {
    month: '2026-12',
    totalBalance: 1234.56,
    income: 500,
    expense: 320.5,
    result: 179.5,
    expensesByCategory: [],
    monthlyTotals: [],
    hasAccounts: true,
    hasTransactions: true,
  };
  const lunch = {
    id: 't1',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
  };
  // The card asks for the recent transactions once, when the page first knows that it shows them.
  let recentAnswered: boolean;

  const text = (): string => fixture.nativeElement.textContent;
  const recent = (): string =>
    fixture.nativeElement.querySelector('app-recent-transactions-card').textContent;
  const isTransactionList = (request: { url: string }) => request.url === '/api/v1/transactions';
  // A second request for them is left unanswered, and afterEach fails.
  // The stone asks for the accounts when it comes on screen, and the card of the expenses for the
  // categories.
  const receiveLists = async (): Promise<void> => {
    for (const url of ['/api/v1/accounts', '/api/v1/categories']) {
      for (const request of api.match(url)) {
        // Cancelled when the recent transactions, asked for with them, fail.
        if (!request.cancelled) {
          request.flush([]);
        }
      }
    }
    await fixture.whenStable();
  };
  const receiveRecent = async (): Promise<void> => {
    if (!recentAnswered) {
      recentAnswered = true;
      api.expectOne(isTransactionList).flush({ items: [lunch] });
      await fixture.whenStable();
    }
  };
  const balance = (): string =>
    fixture.nativeElement.querySelector('app-balances .total').textContent.trim();
  const bars = (): HTMLElement | null => fixture.nativeElement.querySelector('app-month-bars');

  const expectDashboard = (month?: string) =>
    api.expectOne(month ? `/api/v1/dashboard?month=${month}` : '/api/v1/dashboard');
  const receive = async (changes: Partial<Dashboard> = {}): Promise<void> => {
    expectDashboard().flush({ ...december, ...changes });
    await fixture.whenStable();
    await receiveRecent();
    await receiveLists();
  };
  const failFirst = async (): Promise<void> => {
    expectDashboard().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    await receiveRecent();
    await receiveLists();
  };
  const receiveMonth = async (month: string, income = 0): Promise<void> => {
    expectDashboard(month).flush({ ...december, month, income });
    await fixture.whenStable();
    await receiveLists();
  };

  const monthName = (): string | undefined =>
    fixture.nativeElement.querySelector('.month')?.textContent.trim();
  const monthButton = (label: 'Mês anterior' | 'Próximo mês'): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);
  const click = (label: 'Mês anterior' | 'Próximo mês'): void => {
    monthButton(label).click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(DashboardPage);
    api = TestBed.inject(HttpTestingController);
    recentAnswered = false;
  });

  afterEach(() => {
    api.verify();
    localStorage.clear();
  });

  it('shows the balance on the stone, and beside it the month in bars', async () => {
    await receive();

    expect(balance()).toBe('R$\u00a01.234,56');
    const month = [...bars()!.querySelectorAll('span, b')]
      .map((part) => part.textContent!.trim())
      .join(' ')
      .replace(/\s+/g, ' ');
    expect(month).toContain('Entrou em dezembro R$ 500,00');
    expect(month).toContain('Gastou até hoje R$ 320,50');
    expect(month).toContain('Sobrou R$ 179,50');
    expect(fixture.nativeElement.querySelector('app-balances app-stone app-month-bars')).toBe(
      bars(),
    );
  });

  it('keeps the minus sign of a negative balance', async () => {
    await receive({ totalBalance: -50 });

    expect(balance()).toBe('-R$\u00a050,00');
  });

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);

  it('shows on the first load the stone with the pencil, and gray bars for the cards', async () => {
    fixture.detectChanges();

    expect(find('[role=status]')!.textContent!.trim()).toBe('Carregando suas contas');
    expect(find('app-stone .scribble .passeia')).not.toBeNull();
    // The drawing and the handwriting say nothing to a screen reader.
    expect(
      [...fixture.nativeElement.querySelectorAll('app-stone svg')].map((svg: Element) =>
        svg.getAttribute('aria-hidden'),
      ),
    ).toEqual(['true', 'true']);
    expect(find('.cards[aria-hidden=true] .bone')).not.toBeNull();
    expect(find('h1')!.textContent).toBe('Resumo');
    expect(text()).toContain('Buscando suas contas');
    expect(find('mat-spinner')).toBeNull();
    expect(bars()).toBeNull();

    await receive();

    expect(find('app-dashboard-loading')).toBeNull();
  });

  it('keeps the numbers of the last month, faded, while another one loads', async () => {
    await receive();

    click('Mês anterior');

    expect(find('mat-spinner')).toBeNull();
    expect(find('app-dashboard-loading')).toBeNull();
    const faded = ['app-month-bars', 'app-expenses-by-category-card', 'app-monthly-totals-card'];
    for (const part of faded) {
      expect(find(part)!.classList).toContain('stale');
      expect(find(part)!.getAttribute('aria-busy')).toBe('true');
    }
    // Still those of December, and said to be so.
    expect(bars()!.textContent).toContain('Entrou em dezembro');
    expect(bars()!.textContent).toContain('Gastou até hoje');
    // The balance is of today, without asking for the accounts again.
    expect(balance()).toBe('R$\u00a01.234,56');
    api.expectNone('/api/v1/accounts');

    await receiveMonth('2026-11');

    expect(find('app-month-bars')!.classList).not.toContain('stale');
    expect(find('app-monthly-totals-card')!.getAttribute('aria-busy')).toBe('false');
    expect(bars()!.textContent).toContain('Gastou em novembro');
  });

  it('keeps the total, the month and its arrows when the list of accounts fails', async () => {
    expectDashboard().flush(december);
    await fixture.whenStable();
    await receiveRecent();
    // Both who ask for the accounts: the stone and the recent transactions.
    for (const request of api.match('/api/v1/accounts')) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
    }
    await receiveLists();

    expect(text()).toContain('As contas não carregaram.');
    expect(balance()).toBe('R$\u00a01.234,56');
    expect(bars()).not.toBeNull();

    click('Mês anterior');
    await receiveMonth('2026-11', 300);
    expect(bars()!.textContent).toContain('R$\u00a0300,00');
  });

  it('draws no value of Resumo while they are hidden, and all of them once asked', async () => {
    localStorage.setItem('esconder-valores', 'sim');
    const money = /\d,\d\d/;

    expectDashboard().flush({
      ...december,
      expensesByCategory: [{ categoryId: 'c1', name: 'Food', color: '#000000', total: 320.5 }],
      monthlyTotals: [{ month: '2026-12', income: 500, expense: 320.5 }],
    });
    await fixture.whenStable();
    api.expectOne(isTransactionList).flush({ items: [lunch] });
    for (const request of api.match('/api/v1/accounts')) {
      request.flush([
        { id: 'a1', name: 'Wallet', currentBalance: 10, active: true },
        { id: 'a2', name: 'Old', currentBalance: 20, active: false },
      ]);
    }
    await receiveLists();

    // Every part is there, with its names, and none with a value.
    for (const shown of ['Wallet', 'Arquivadas', 'Sobrou', 'Food', 'Lunch', 'dezembro de 2026']) {
      expect(text()).toContain(shown);
    }
    expect(text()).not.toMatch(money);
    // Total, two balances, three of the month, two of the category, one of the transaction and two
    // of the month in the last card.
    expect(text().split('valor escondido').length - 1).toBe(11);

    fixture.nativeElement.querySelector('app-hide-values-button button').click();
    await fixture.whenStable();

    expect(text()).not.toContain('valor escondido');
    expect(balance()).toBe('R$\u00a01.234,56');
    expect(text()).toMatch(money);
  });

  it('hides and shows at the button, and keeps hidden what another month brings', async () => {
    const press = async (): Promise<void> => {
      fixture.nativeElement.querySelector('app-hide-values-button button').click();
      await fixture.whenStable();
    };
    await receive();
    expect(bars()!.textContent).toContain('R$\u00a0500,00');

    await press();

    expect(text()).not.toMatch(/\d,\d\d/);
    expect(localStorage.getItem('esconder-valores')).not.toBeNull();

    click('Mês anterior');
    await receiveMonth('2026-11', 300);
    expect(bars()!.textContent).toContain('Gastou em novembro');
    expect(text()).not.toMatch(/\d,\d\d/);

    await press();

    expect(bars()!.textContent).toContain('R$\u00a0300,00');
    expect(balance()).toBe('R$\u00a01.234,56');
    expect(localStorage.getItem('esconder-valores')).toBeNull();
  });

  it('has the month and its arrows on the stone, before the bars', async () => {
    await receive();

    expect(find('app-stone .months + app-month-bars')).not.toBeNull();
    expect(find('app-page-header .months')).toBeNull();
  });

  it('shows an error, without totals, and loads again on Try again', async () => {
    await failFirst();
    expect(text()).toContain('Não deu para carregar suas contas.');
    expect(bars()).toBeNull();

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receive();

    expect(balance()).toBe('R$\u00a01.234,56');
    expect(text()).not.toContain('Não deu para carregar suas contas.');
  });

  it('keeps the recent transactions, without asking again, when the month changes', async () => {
    await receive();

    click('Mês anterior');

    api.expectNone(isTransactionList);
    expect(recent()).toContain('Lunch');
    await receiveMonth('2026-11');
    expect(recent()).toContain('Lunch');
  });

  it('keeps the recent transactions when the totals fail, and retries only those', async () => {
    await failFirst();

    expect(recent()).toContain('Lunch');

    fixture.nativeElement.querySelector('[role=alert] button').click();

    api.expectNone(isTransactionList);
    await receive();
    expect(recent()).toContain('Lunch');
  });

  it('keeps the totals when the recent transactions fail, and retries only those', async () => {
    await receive();
    fixture.destroy();
    fixture = TestBed.createComponent(DashboardPage);
    expectDashboard().flush(december);
    await fixture.whenStable();
    api.expectOne(isTransactionList).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    await receiveLists();

    expect(recent()).toContain('Os últimos lançamentos não carregaram.');
    expect(bars()).not.toBeNull();

    fixture.nativeElement.querySelector('app-recent-transactions-card [role=alert] button').click();

    // afterEach fails if the totals were asked for again.
    api.expectOne(isTransactionList);
    await receiveLists();
  });

  it('shows the expenses by category of the month on screen', async () => {
    const expenses = (): string =>
      fixture.nativeElement.querySelector('app-expenses-by-category-card').textContent;
    await receive({
      expensesByCategory: [{ categoryId: 'c1', name: 'Food', color: '#000000', total: 320.5 }],
    });
    expect(expenses()).toContain('Food');

    click('Mês anterior');
    await receiveMonth('2026-11');

    expect(expenses()).toContain('Nenhum gasto neste mês.');
  });

  it('shows the totals of the months that end at the one on screen', async () => {
    const months = (): string =>
      fixture.nativeElement.querySelector('app-monthly-totals-card').textContent;
    await receive({ monthlyTotals: [{ month: '2026-12', income: 0, expense: 500 }] });
    expect(months()).toContain('dezembro de 2026');

    click('Mês anterior');
    expectDashboard('2026-11').flush({
      ...december,
      month: '2026-11',
      monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
    });
    await fixture.whenStable();

    expect(months()).toContain('novembro de 2026');
    expect(months()).not.toContain('dezembro de 2026');
  });

  it('pairs where the money went with the latest transactions, above the months', async () => {
    await receive();

    const tags = (parent: Element): string[] =>
      [...parent.children].map((child) => child.tagName.toLowerCase());
    const pair: Element = fixture.nativeElement.querySelector('.pair');
    expect(tags(pair)).toEqual(['app-expenses-by-category-card', 'app-recent-transactions-card']);
    expect(pair.previousElementSibling!.tagName).toBe('APP-BALANCES');
    expect(pair.nextElementSibling!.tagName).toBe('APP-MONTHLY-TOTALS-CARD');
  });

  it('takes the cards of the month and the bars away on error, but not the arrows', async () => {
    const cards = (): Element[] => [
      ...fixture.nativeElement.querySelectorAll(
        'app-expenses-by-category-card, app-monthly-totals-card',
      ),
    ];
    await receive();

    click('Mês anterior');

    expectDashboard('2026-11').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(cards()).toEqual([]);
    expect(bars()).toBeNull();
    expect(monthName()).toBe('Novembro 2026');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receiveMonth('2026-11');
    expect(cards().length).toBe(2);
  });

  describe('charts', () => {
    const food = { categoryId: 'c1', name: 'Food', color: '#e53935', total: 300 };
    const bills = { categoryId: 'c2', name: 'Bills', color: '#1e88e5', total: 20.5 };
    const filled: Partial<Dashboard> = {
      expensesByCategory: [food, bills],
      monthlyTotals: [{ month: '2026-12', income: 500, expense: 320.5 }],
    };
    // What a screen reader reads of the bars of the months.
    const monthBars = (): string[] =>
      [
        ...fixture.nativeElement.querySelectorAll('app-monthly-totals-card li .visually-hidden'),
      ].map((bar) => bar.textContent.replace(/\s+/g, ' ').trim());
    const categories = (): string[] =>
      [...fixture.nativeElement.querySelectorAll('app-expenses-by-category-card li .name')].map(
        (name) => name.textContent.trim(),
      );
    const goBack = async (changes: Partial<Dashboard>): Promise<void> => {
      click('Mês anterior');
      expectDashboard('2026-11').flush({ ...december, ...changes, month: '2026-11' });
      await fixture.whenStable();
    };

    it('hands the month to the list of categories and to the bars of the months', async () => {
      await receive(filled);

      expect(categories()).toEqual(['Food', 'Bills']);
      expect(monthBars()).toEqual(['dezembro de 2026: R$ 320,50']);
    });

    it('redraws both with the new month, leaving nothing of the old one', async () => {
      await receive(filled);

      await goBack({
        expensesByCategory: [{ ...bills, total: 70 }],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
      });

      expect(categories()).toEqual(['Bills']);
      expect(monthBars()).toEqual(['novembro de 2026: R$ 70,00']);
    });

    it('shows the empty messages instead of both for a month without money', async () => {
      await receive(filled);

      await goBack({
        expensesByCategory: [],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 0 }],
      });

      expect(text()).toContain('Nenhum gasto neste mês.');
      expect(text()).toContain('Nenhum gasto nesses seis meses.');
      expect(monthBars()).toEqual([]);
    });
  });

  describe('month', () => {
    it('names the month the API answered to a request without one', async () => {
      await receive({ month: '2026-01' });

      // A Date built from this text would be December in Brazil.
      expect(monthName()).toBe('Janeiro 2026');
    });

    it('goes back and forth, asking for each month', async () => {
      await receive();

      click('Mês anterior');
      expect(monthName()).toBe('Novembro 2026');
      await receiveMonth('2026-11', 300);
      expect(bars()!.textContent).toContain('R$\u00a0300,00');
      expect(bars()!.textContent).toContain('Gastou em novembro');

      click('Próximo mês');
      expect(monthName()).toBe('Dezembro 2026');
      await receiveMonth('2026-12');
    });

    it('crosses from one year to the other', async () => {
      await receive({ month: '2027-01' });

      click('Mês anterior');
      await receiveMonth('2026-12');
      expect(monthName()).toBe('Dezembro 2026');

      click('Próximo mês');
      await receiveMonth('2027-01');
      expect(monthName()).toBe('Janeiro 2027');
    });

    it('disables Next only on the current month', async () => {
      await receive();
      expect(monthButton('Próximo mês').disabled).toBe(true);
      click('Próximo mês');
      api.expectNone((request) => request.url === '/api/v1/dashboard');

      click('Mês anterior');
      await receiveMonth('2026-11');
      expect(monthButton('Próximo mês').disabled).toBe(false);

      click('Próximo mês');
      await receiveMonth('2026-12');
      expect(monthButton('Próximo mês').disabled).toBe(true);
    });

    it('cancels the previous request when the month changes again', async () => {
      await receive();
      click('Mês anterior');
      const november = expectDashboard('2026-11');

      click('Mês anterior');

      expect(november.cancelled).toBe(true);
      // What is on screen meanwhile is still said to be of December.
      expect(bars()!.textContent).toContain('Entrou em dezembro');
      await receiveMonth('2026-10', 70);
      expect(bars()!.textContent).toContain('Entrou em outubro');
      expect(monthName()).toBe('Outubro 2026');
      expect(bars()!.textContent).toContain('R$\u00a070,00');
    });

    it('ends on the current month when going back and forth before any answer', async () => {
      await receive();

      click('Mês anterior');
      const november = expectDashboard('2026-11');
      click('Mês anterior');
      const october = expectDashboard('2026-10');
      click('Próximo mês');
      const novemberAgain = expectDashboard('2026-11');
      click('Próximo mês');

      expect([november, october, novemberAgain].map((asked) => asked.cancelled)).toEqual([
        true,
        true,
        true,
      ]);
      await receiveMonth('2026-12', 40);
      expect(monthName()).toBe('Dezembro 2026');
      expect(bars()!.textContent).toContain('Entrou em dezembro');
      expect(bars()!.textContent).toContain('R$\u00a040,00');
    });

    it('asks for the same month again on Try again', async () => {
      await receive();
      click('Mês anterior');
      expectDashboard('2026-11').flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      expect(monthName()).toBe('Novembro 2026');
      expect(monthButton('Mês anterior').disabled).toBe(false);
      expect(monthButton('Próximo mês').disabled).toBe(false);

      fixture.nativeElement.querySelector('[role=alert] button').click();
      await receiveMonth('2026-11');

      expect(monthButton('Próximo mês').disabled).toBe(false);
    });

    it('has no month or arrows until the API names one, after a first load that failed', async () => {
      await failFirst();
      expect(find('.months')).toBeNull();

      find('[role=alert] button')!.click();
      fixture.detectChanges();
      // Trying again is not a first load: the page stays.
      expect(find('app-dashboard-loading')).toBeNull();
      expect(find('mat-spinner')).not.toBeNull();

      await receive();
      expect([monthButton('Mês anterior').disabled, monthButton('Próximo mês').disabled]).toEqual([
        false,
        true,
      ]);
      expect(monthName()).toBe('Dezembro 2026');
    });
  });

  it('cancels the load when the page is left', () => {
    const request = expectDashboard();

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });

  describe('a save that ends once Resumo is on screen', () => {
    const accounts = (): AccountService => TestBed.inject(AccountService);
    const transactions = (): TransactionService => TestBed.inject(TransactionService);
    const create = () => transactions().create({} as TransactionData);
    const wallet = { id: 'a1', name: 'Wallet', currentBalance: 99, active: true };
    const end = (method: string) => api.expectOne((request) => request.method === method);

    it.each([
      ['a new transaction', 'POST', create],
      ['a changed transaction', 'PUT', () => transactions().update('t1', {} as TransactionData)],
      ['a deleted transaction', 'DELETE', () => transactions().delete('t1')],
      ['a new account', 'POST', () => accounts().create({} as AccountData)],
      ['a changed account', 'PUT', () => accounts().update('a1', {} as AccountData)],
      ['an archived account', 'PATCH', () => accounts().deactivate('a1')],
      ['an account brought back', 'PATCH', () => accounts().activate('a1')],
    ])('asks for the numbers again after %s', async (_, method, save) => {
      await receive();

      (save() as Observable<unknown>).subscribe();
      end(method).flush({});

      expectDashboard('2026-12').flush({ ...december, totalBalance: 99 });
      // Asked for by the stone and by the card of the latest.
      const lists = api.match('/api/v1/accounts');
      expect(lists.length).toBe(2);
      lists.forEach((request) => request.flush([wallet]));
      api.expectOne(isTransactionList).flush({ items: [] });
      await receiveLists();

      expect(balance()).toBe('R$\u00a099,00');
      expect(find('app-balances dd')!.textContent!.trim()).toBe('99,00');
      expect(recent()).toContain('Nenhum lançamento até hoje.');
    });

    it('drops the answers on the way, which can be from before it', async () => {
      expectDashboard().flush(december);
      await fixture.whenStable();
      const asked = [...api.match('/api/v1/accounts'), api.expectOne(isTransactionList)];
      api.match('/api/v1/categories');

      create().subscribe();
      end('POST').flush({});

      expect(asked.map((request) => request.cancelled)).toEqual([true, true, true]);
      expectDashboard('2026-12').flush({ ...december, totalBalance: 99 });
      api.match('/api/v1/accounts').forEach((request) => request.flush([wallet]));
      api.expectOne(isTransactionList).flush({ items: [] });
      await receiveLists();
      expect(balance()).toBe('R$\u00a099,00');
    });

    it('asks for nothing when the save is refused', async () => {
      await receive();

      create().subscribe({ error: () => undefined });
      end('POST').flush(null, { status: 400, statusText: 'Bad Request' });

      // api.verify, after each test, fails on any request left.
    });
  });
});
