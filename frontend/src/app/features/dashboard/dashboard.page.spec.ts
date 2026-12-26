import { HttpParams, provideHttpClient } from '@angular/common/http';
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
  };
  const titles = ['Total balance', 'Income', 'Expenses', 'Result'];

  const text = (): string => fixture.nativeElement.textContent;
  const cards = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('.cards mat-card')];
  const recent = (): string =>
    fixture.nativeElement.querySelector('app-recent-transactions-card').textContent;
  // The card asks for those up to today. The page only counts them all, to guide a new user.
  const isTransactionList = (request: { url: string; params: HttpParams }) =>
    request.url === '/api/v1/transactions' && request.params.has('to');
  // Someone who already has an account and a transaction.
  const receiveFirstSteps = (): void => {
    api.expectOne('/api/v1/accounts').flush([{ id: 'a1' }]);
    api.expectOne('/api/v1/transactions?page=0&size=1').flush({ totalElements: 1 });
    fixture.detectChanges();
  };
  const card = (title: string): HTMLElement =>
    cards().find((item) => item.querySelector('h2')!.textContent!.trim() === title)!;
  const amount = (title: string): HTMLElement => card(title).querySelector('.amount')!;
  const amounts = (): string[] => titles.map((title) => amount(title).textContent!.trim());

  const expectDashboard = (month?: string) =>
    api.expectOne(month ? `/api/v1/dashboard?month=${month}` : '/api/v1/dashboard');
  const receive = async (changes: Partial<Dashboard> = {}): Promise<void> => {
    expectDashboard().flush({ ...december, ...changes });
    await fixture.whenStable();
  };
  const receiveMonth = async (month: string, income = 0): Promise<void> => {
    expectDashboard(month).flush({ ...december, month, income });
    await fixture.whenStable();
  };

  const monthName = (): string | undefined =>
    fixture.nativeElement.querySelector('.month')?.textContent.trim();
  const monthButton = (label: 'Previous month' | 'Next month'): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);
  const click = (label: 'Previous month' | 'Next month'): void => {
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
    // The recent transactions are asked for as soon as the page shows them.
    receiveFirstSteps();
    const lunch = {
      id: 't1',
      type: 'EXPENSE',
      description: 'Lunch',
      amount: 10.5,
      transactionDate: '2026-12-24',
    };
    api.expectOne(isTransactionList).flush({ items: [lunch] });
  });

  afterEach(() => {
    document.documentElement.style.cssText = '';
    api.verify();
  });

  it('shows the four totals in BRL, each on its card', async () => {
    await receive();

    expect(cards().length).toBe(4);
    expect(amounts()).toEqual(['R$1,234.56', 'R$500.00', 'R$320.50', 'R$179.50']);
  });

  it('says that the balance, and only it, is as of today', async () => {
    await receive();

    expect(titles.filter((title) => card(title).textContent!.includes('As of today'))).toEqual([
      'Total balance',
    ]);
  });

  it('shows a negative result in red, with the minus sign', async () => {
    await receive({ result: -20 });

    expect(amount('Result').textContent!.trim()).toBe('-R$20.00');
    expect(amount('Result').classList).toContain('negative');
  });

  it('keeps the minus sign of a negative balance', async () => {
    await receive({ totalBalance: -50 });

    expect(amounts()[0]).toBe('-R$50.00');
  });

  it.each([179.5, 0])('does not paint a result of %s in red', async (result) => {
    await receive({ result });

    expect(amount('Result').classList).not.toContain('negative');
  });

  it('shows a spinner while loading', async () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
    expect(cards()).toEqual([]);

    await receive();

    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
  });

  it('shows an error, without cards, and loads again on Try again', async () => {
    expectDashboard().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text()).toContain('Could not load the dashboard.');
    expect(cards()).toEqual([]);

    fixture.nativeElement.querySelector('[role=alert] button').click();
    await receive();

    expect(amounts()[0]).toBe('R$1,234.56');
    expect(text()).not.toContain('Could not load the dashboard.');
  });

  it('keeps the recent transactions, without asking again, when the month changes', async () => {
    await receive();

    click('Previous month');

    api.expectNone(isTransactionList);
    expect(recent()).toContain('Lunch');
    await receiveMonth('2026-11');
    expect(recent()).toContain('Lunch');
  });

  it('keeps the recent transactions when the totals fail, and retries only those', async () => {
    expectDashboard().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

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
    receiveFirstSteps();
    api.expectOne(isTransactionList).flush(null, { status: 500, statusText: 'Server Error' });
    await receive();

    expect(recent()).toContain('Could not load the recent transactions.');
    expect(cards().length).toBe(4);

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

    click('Previous month');
    await receiveMonth('2026-11');

    expect(expenses()).toContain('No expenses in this month.');
  });

  it('shows the totals of the months that end at the one on screen', async () => {
    const months = (): string =>
      fixture.nativeElement.querySelector('app-monthly-totals-card').textContent;
    await receive({ monthlyTotals: [{ month: '2026-12', income: 500, expense: 0 }] });
    expect(months()).toContain('Dec 2026');

    click('Previous month');
    expectDashboard('2026-11').flush({
      ...december,
      month: '2026-11',
      monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
    });
    await fixture.whenStable();

    expect(months()).toContain('Nov 2026');
    expect(months()).not.toContain('Dec 2026');
  });

  it('puts the two charts together, between the totals and the recent transactions', async () => {
    await receive();

    const sections = ['.cards', '.charts', 'app-recent-transactions-card'];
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

    click('Previous month');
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
    const drawn = (type: 'bar' | 'doughnut'): FakeChart =>
      FakeChart.shown.find((chart) => chart.type === type)!;
    const goBack = async (changes: Partial<Dashboard>): Promise<void> => {
      click('Previous month');
      expectDashboard('2026-11').flush({ ...december, ...changes, month: '2026-11' });
      await fixture.whenStable();
    };

    it('hands the data and colors of the month to both charts', async () => {
      await receive(filled);

      expect(FakeChart.shown.length).toBe(2);
      expect(drawn('doughnut').data).toEqual({
        labels: ['Food', 'Bills'],
        datasets: [{ data: [300, 20.5], backgroundColor: ['#e53935', '#1e88e5'] }],
      });
      expect(drawn('bar').data).toEqual({
        labels: ['Dec 2026'],
        datasets: [
          { label: 'Income', data: [500], backgroundColor: '#111111' },
          { label: 'Expenses', data: [320.5], backgroundColor: '#222222' },
        ],
      });
    });

    it('redraws both with the new month, leaving none of the old ones', async () => {
      await receive(filled);
      const before = FakeChart.shown;

      await goBack({
        expensesByCategory: [{ ...bills, total: 70 }],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 70 }],
      });

      expect(before.map((chart) => chart.destroyed)).toEqual([true, true]);
      expect(FakeChart.shown.length).toBe(2);
      expect(drawn('doughnut').data.labels).toEqual(['Bills']);
      expect(drawn('bar').data.labels).toEqual(['Nov 2026']);
    });

    it('shows the empty messages instead of the charts for a month without money', async () => {
      await receive(filled);

      await goBack({
        expensesByCategory: [],
        monthlyTotals: [{ month: '2026-11', income: 0, expense: 0 }],
      });

      expect(text()).toContain('No expenses in this month.');
      expect(text()).toContain('No income or expenses in these six months.');
      expect(FakeChart.shown).toEqual([]);
    });

    it('destroys both charts when the page is left', async () => {
      await receive(filled);
      const charts = FakeChart.shown;
      expect(charts.length).toBe(2);

      fixture.destroy();

      expect(charts.map((chart) => chart.destroyed)).toEqual([true, true]);
    });
  });

  describe('month', () => {
    it('names the month the API answered to a request without one', async () => {
      await receive({ month: '2026-01' });

      // A Date built from this text would be December in Brazil.
      expect(monthName()).toBe('January 2026');
    });

    it('goes back and forth, asking for each month', async () => {
      await receive();

      click('Previous month');
      expect(monthName()).toBe('November 2026');
      await receiveMonth('2026-11', 300);
      expect(amount('Income').textContent!.trim()).toBe('R$300.00');

      click('Next month');
      expect(monthName()).toBe('December 2026');
      await receiveMonth('2026-12');
    });

    it('crosses from one year to the other', async () => {
      await receive({ month: '2027-01' });

      click('Previous month');
      await receiveMonth('2026-12');
      expect(monthName()).toBe('December 2026');

      click('Next month');
      await receiveMonth('2027-01');
      expect(monthName()).toBe('January 2027');
    });

    it('disables Next only on the current month', async () => {
      await receive();
      expect(monthButton('Next month').disabled).toBe(true);
      click('Next month');
      api.expectNone((request) => request.url === '/api/v1/dashboard');

      click('Previous month');
      await receiveMonth('2026-11');
      expect(monthButton('Next month').disabled).toBe(false);

      click('Next month');
      await receiveMonth('2026-12');
      expect(monthButton('Next month').disabled).toBe(true);
    });

    it('cancels the previous request when the month changes again', async () => {
      await receive();
      click('Previous month');
      const november = expectDashboard('2026-11');

      click('Previous month');

      expect(november.cancelled).toBe(true);
      await receiveMonth('2026-10', 70);
      expect(monthName()).toBe('October 2026');
      expect(amount('Income').textContent!.trim()).toBe('R$70.00');
    });

    it('asks for the same month again on Try again', async () => {
      await receive();
      click('Previous month');
      expectDashboard('2026-11').flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      expect(monthName()).toBe('November 2026');
      expect(monthButton('Previous month').disabled).toBe(false);
      expect(monthButton('Next month').disabled).toBe(false);

      fixture.nativeElement.querySelector('[role=alert] button').click();
      await receiveMonth('2026-11');

      expect(monthButton('Next month').disabled).toBe(false);
    });

    it('keeps the buttons on screen, disabled, while no month is known', async () => {
      const buttons = (): (boolean | undefined)[] => [
        monthButton('Previous month')?.disabled,
        monthButton('Next month')?.disabled,
      ];
      fixture.detectChanges();
      expect(buttons()).toEqual([true, true]);
      expect(monthName()).toBe('');

      expectDashboard().flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      expect(buttons()).toEqual([true, true]);

      fixture.nativeElement.querySelector('[role=alert] button').click();
      await receive();
      expect(buttons()).toEqual([false, true]);
      expect(monthName()).toBe('December 2026');
    });
  });

  it('cancels the load when the page is left', () => {
    const request = expectDashboard();

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });
});
