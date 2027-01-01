import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Chart as FakeChart } from '../../shared/chart-js.fake';
import { DashboardPage } from './dashboard.page';
import { Dashboard } from './dashboard.service';

vi.mock('chart.js', () => import('../../shared/chart-js.fake'));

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
  const titles = ['Entrou', 'Gastou', 'Sobrou'];

  const text = (): string => fixture.nativeElement.textContent;
  const totals = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('.totals > div')];
  const recent = (): string =>
    fixture.nativeElement.querySelector('app-recent-transactions-card').textContent;
  const isTransactionList = (request: { url: string }) => request.url === '/api/v1/transactions';
  // A second request for them is left unanswered, and afterEach fails.
  // The stone asks for the accounts when it comes on screen.
  const receiveAccounts = async (): Promise<void> => {
    for (const request of api.match('/api/v1/accounts')) {
      request.flush([]);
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
  const total = (title: string): HTMLElement =>
    totals().find((item) => item.querySelector('dt')!.textContent!.trim() === title)!;
  const amount = (title: string): HTMLElement => total(title).querySelector('.amount')!;
  const balance = (): string =>
    fixture.nativeElement.querySelector('app-balances .total').textContent.trim();
  const amounts = (): string[] => titles.map((title) => amount(title).textContent!.trim());

  const expectDashboard = (month?: string) =>
    api.expectOne(month ? `/api/v1/dashboard?month=${month}` : '/api/v1/dashboard');
  const receive = async (changes: Partial<Dashboard> = {}): Promise<void> => {
    expectDashboard().flush({ ...december, ...changes });
    await fixture.whenStable();
    await receiveRecent();
    await receiveAccounts();
  };
  const failFirst = async (): Promise<void> => {
    expectDashboard().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    await receiveRecent();
  };
  const receiveMonth = async (month: string, income = 0): Promise<void> => {
    expectDashboard(month).flush({ ...december, month, income });
    await fixture.whenStable();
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
    FakeChart.made.length = 0;
    document.documentElement.style.setProperty('--app-income-color', '#111111');
    document.documentElement.style.setProperty('--app-expense-color', '#222222');
    fixture = TestBed.createComponent(DashboardPage);
    api = TestBed.inject(HttpTestingController);
    recentAnswered = false;
  });

  afterEach(() => {
    document.documentElement.style.cssText = '';
    api.verify();
  });

  it('shows the balance on the stone, and the totals of the month on a line', async () => {
    await receive();

    expect(balance()).toBe('R$\u00a01.234,56');
    expect(totals().length).toBe(3);
    expect(amounts()).toEqual([
      'R$\u00a0500,00',
      'R$\u00a0320,50',
      'R$\u00a0179,50',
    ]);
    // The charts and the recent transactions have cards of their own.
    expect(fixture.nativeElement.querySelector('.totals mat-card')).toBeNull();
  });

  // Green is the color of what comes in, and red is kept for a month that did not add up.
  it('paints green only what came in, whatever the values', async () => {
    await receive({ totalBalance: -50, result: -20 });

    expect(titles.filter((title) => amount(title).classList.contains('income'))).toEqual([
      'Entrou',
    ]);
    expect(titles.filter((title) => amount(title).classList.contains('negative'))).toEqual([
      'Sobrou',
    ]);
  });

  it('marks a negative result, with the minus sign', async () => {
    await receive({ result: -20 });

    expect(amount('Sobrou').textContent!.trim()).toBe('-R$\u00a020,00');
    expect(amount('Sobrou').classList).toContain('negative');
  });

  it('keeps the minus sign of a negative balance', async () => {
    await receive({ totalBalance: -50 });

    expect(balance()).toBe('-R$\u00a050,00');
  });

  it.each([179.5, 0])('does not paint a result of %s in red', async (result) => {
    await receive({ result });

    expect(amount('Sobrou').classList).not.toContain('negative');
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
    expect(totals()).toEqual([]);

    await receive();

    expect(find('app-dashboard-loading')).toBeNull();
  });

  it('shows only a spinner, with the page in place, while another month loads', async () => {
    await receive();

    click('Mês anterior');

    expect(find('mat-spinner')).not.toBeNull();
    expect(find('app-dashboard-loading')).toBeNull();
    // The balance is of today, so it stays, without asking for the accounts again.
    expect(balance()).toBe('R$\u00a01.234,56');
    api.expectNone('/api/v1/accounts');
    expect(monthName()).toBe('Novembro 2026');
    await receiveMonth('2026-11');
  });

  it('shows an error, without totals, and loads again on Try again', async () => {
    await failFirst();
    expect(text()).toContain('Não deu para carregar suas contas.');
    expect(totals()).toEqual([]);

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
    await receiveAccounts();

    expect(recent()).toContain('Os últimos lançamentos não carregaram.');
    expect(totals().length).toBe(3);

    fixture.nativeElement.querySelector('app-recent-transactions-card [role=alert] button').click();

    // afterEach fails if the totals were asked for again.
    api.expectOne(isTransactionList);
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
    await receive({ monthlyTotals: [{ month: '2026-12', income: 500, expense: 0 }] });
    expect(months()).toContain('dez. 2026');

    click('Mês anterior');
    expectDashboard('2026-11').flush({
      ...december,
      month: '2026-11',
      monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
    });
    await fixture.whenStable();

    expect(months()).toContain('nov. 2026');
    expect(months()).not.toContain('dez. 2026');
  });

  it('puts the two charts together, between the totals and the recent transactions', async () => {
    await receive();

    const sections = ['.totals', '.charts', 'app-recent-transactions-card'];
    const shown = [...fixture.nativeElement.querySelectorAll(sections.join())].map((element) =>
      sections.find((selector) => element.matches(selector)),
    );
    expect(shown).toEqual(sections);
    const charts = fixture.nativeElement.querySelector('.charts').children;
    expect([...charts].map((chart) => chart.tagName.toLowerCase())).toEqual([
      'app-expenses-by-category-card',
      'app-monthly-totals-card',
    ]);
  });

  it('takes the charts away while loading and on error, like the totals', async () => {
    const charts = (): HTMLElement | null => fixture.nativeElement.querySelector('.charts');
    await receive();

    click('Mês anterior');
    expect(charts()).toBeNull();

    expectDashboard('2026-11').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(charts()).toBeNull();

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receiveMonth('2026-11');
    expect(charts()).not.toBeNull();
  });

  describe('charts', () => {
    const food = { categoryId: 'c1', name: 'Food', color: '#e53935', total: 300 };
    const bills = { categoryId: 'c2', name: 'Bills', color: '#1e88e5', total: 20.5 };
    const filled: Partial<Dashboard> = {
      expensesByCategory: [food, bills],
      monthlyTotals: [{ month: '2026-12', income: 500, expense: 320.5 }],
    };
    // The only chart: the expenses by category are a list.
    const drawn = (): FakeChart => {
      expect(FakeChart.shown.length).toBe(1);
      return FakeChart.shown[0];
    };
    const categories = (): string[] =>
      [...fixture.nativeElement.querySelectorAll('app-expenses-by-category-card li .name')].map(
        (name) => name.textContent.trim(),
      );
    const goBack = async (changes: Partial<Dashboard>): Promise<void> => {
      click('Mês anterior');
      expectDashboard('2026-11').flush({ ...december, ...changes, month: '2026-11' });
      await fixture.whenStable();
    };

    it('hands the month to the list of categories and to the chart, with its colors', async () => {
      await receive(filled);

      expect(categories()).toEqual(['Food', 'Bills']);
      expect(drawn().data).toEqual({
        labels: ['dez. 2026'],
        datasets: [
          { label: 'Receita', data: [500], backgroundColor: '#111111' },
          { label: 'Gasto', data: [320.5], backgroundColor: '#222222' },
        ],
      });
    });

    it('redraws both with the new month, leaving nothing of the old one', async () => {
      await receive(filled);
      const before = drawn();

      await goBack({
        expensesByCategory: [{ ...bills, total: 70 }],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
      });

      expect(before.destroyed).toBe(true);
      expect(categories()).toEqual(['Bills']);
      expect(drawn().data.labels).toEqual(['nov. 2026']);
    });

    it('shows the empty messages instead of both for a month without money', async () => {
      await receive(filled);

      await goBack({
        expensesByCategory: [],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 0 }],
      });

      expect(text()).toContain('Nenhum gasto neste mês.');
      expect(text()).toContain('Nenhuma receita ou gasto nesses seis meses.');
      expect(FakeChart.shown).toEqual([]);
    });

    it('destroys the chart when the page is left', async () => {
      await receive(filled);
      const chart = drawn();

      fixture.destroy();

      expect(chart.destroyed).toBe(true);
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
      expect(amount('Entrou').textContent!.trim()).toBe('R$\u00a0300,00');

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
      await receiveMonth('2026-10', 70);
      expect(monthName()).toBe('Outubro 2026');
      expect(amount('Entrou').textContent!.trim()).toBe('R$\u00a070,00');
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
});
