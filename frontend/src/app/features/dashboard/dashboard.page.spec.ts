import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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
  };
  const titles = ['Total balance', 'Income', 'Expenses', 'Result'];

  const text = (): string => fixture.nativeElement.textContent;
  const cards = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('mat-card')];
  const card = (title: string): HTMLElement =>
    cards().find((item) => item.querySelector('h2')!.textContent!.trim() === title)!;
  const amount = (title: string): HTMLElement => card(title).querySelector('.amount')!;
  const amounts = (): string[] => titles.map((title) => amount(title).textContent!.trim());

  const expectDashboard = () => api.expectOne('/api/v1/dashboard');
  const receive = async (changes: Partial<Dashboard> = {}): Promise<void> => {
    expectDashboard().flush({ ...december, ...changes });
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(DashboardPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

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

  it('cancels the load when the page is left', () => {
    const request = expectDashboard();

    fixture.destroy();

    expect(request.cancelled).toBe(true);
  });
});
