import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardPage } from './dashboard.page';
import { Dashboard } from './dashboard.service';

vi.mock('chart.js', () => import('../../shared/chart-js.fake'));

describe('DashboardPage for someone who is starting', () => {
  let fixture: ComponentFixture<DashboardPage>;
  let api: HttpTestingController;

  const zeros: Dashboard = {
    month: '2026-12',
    totalBalance: 0,
    income: 0,
    expense: 0,
    result: 0,
    expensesByCategory: [],
    monthlyTotals: [],
  };
  const account = { id: 'a1', active: true };

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const text = (): string => fixture.nativeElement.textContent;
  const cards = (): number => fixture.nativeElement.querySelectorAll('.cards mat-card').length;
  // Where a link leads, found by what is written on it.
  const linkTo = (label: string): string | null | undefined =>
    [...fixture.nativeElement.querySelectorAll('a')]
      .find((link: HTMLElement) => link.textContent!.trim() === label)
      ?.getAttribute('href');

  const dashboard = () => api.expectOne((r) => r.url === '/api/v1/dashboard');
  const accounts = () => api.expectOne('/api/v1/accounts');
  // No filters, so that one scheduled ahead counts too.
  const count = () => api.expectOne('/api/v1/transactions?page=0&size=1');
  const recent = () => api.expectOne((r) => r.url === '/api/v1/transactions' && r.params.has('to'));

  const open = async (existing: object[], transactions: number): Promise<void> => {
    accounts().flush(existing);
    count().flush({ totalElements: transactions });
    dashboard().flush(zeros);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(DashboardPage);
    api = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  // Also fails if the recent transactions were asked for where they are not shown.
  afterEach(() => {
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('shows only a welcome and the way to the first account, without any account', async () => {
    await open([], 0);

    expect(find('h1')!.textContent).toBe('Welcome!');
    expect(linkTo('Create your first account')).toBe('/accounts/new');
    expect(text()).not.toContain('R$');
    expect(find('mat-card')).toBeNull();
    expect(find('.months')).toBeNull();
    expect(find('app-recent-transactions-card')).toBeNull();
    expect(linkTo('Add your first transaction')).toBeUndefined();
  });

  it('shows no zeros before knowing whether there is an account', async () => {
    dashboard().flush(zeros);
    await fixture.whenStable();

    expect(find('mat-spinner')).not.toBeNull();
    expect(text()).not.toContain('R$');
    expect(find('app-recent-transactions-card')).toBeNull();

    accounts().flush([]);
    count().flush({ totalElements: 0 });
    await fixture.whenStable();
    expect(find('h1')!.textContent).toBe('Welcome!');
  });

  it('shows the cards and an invitation, with an account and no transactions', async () => {
    await open([account], 0);

    expect(cards()).toBe(4);
    expect(linkTo('Add your first transaction')).toBe('/transactions/new');
    // Before the cards, so that a phone does not leave it out of the screen.
    expect(find('.invite')!.nextElementSibling).toBe(find('.cards'));
    expect(find('.charts')).toBeNull();
    expect(find('app-recent-transactions-card')).toBeNull();
    expect(text()).not.toContain('Welcome');
  });

  it('keeps inviting on another month, and when the totals fail', async () => {
    await open([account], 0);

    find('button[aria-label="Previous month"]')!.click();
    dashboard().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Could not load the dashboard.');
    expect(linkTo('Add your first transaction')).toBe('/transactions/new');
  });

  it.each([
    ['there are transactions', [account]],
    ['there are transactions, all the accounts being inactive', [{ ...account, active: false }]],
  ])('shows the whole dashboard when %s', async (_, existing) => {
    await open(existing, 1);
    recent().flush({ items: [] });

    expect(cards()).toBe(4);
    expect(find('.charts')).not.toBeNull();
    expect(linkTo('Add your first transaction')).toBeUndefined();
    expect(text()).not.toContain('Welcome');
  });

  it.each(['accounts', 'transactions'])(
    'shows the whole dashboard when the %s cannot be read',
    async (failing) => {
      const requests = { accounts: accounts(), transactions: count() };
      dashboard().flush(zeros);

      // The other one is cancelled by the failure.
      requests[failing as keyof typeof requests].flush(null, {
        status: 500,
        statusText: 'Server Error',
      });
      await fixture.whenStable();
      recent().flush({ items: [] });

      expect(cards()).toBe(4);
      expect(find('.charts')).not.toBeNull();
      expect(text()).not.toContain('Welcome');
    },
  );

  const failure = { status: 500, statusText: 'Server Error' };

  it('does not welcome on an empty list of accounts if the transactions cannot be read', async () => {
    dashboard().flush(zeros);
    accounts().flush([]);
    count().flush(null, failure);
    await fixture.whenStable();
    recent().flush({ items: [] });

    expect(text()).not.toContain('Welcome');
  });

  it('shows the error, and no welcome or invitation, when nothing can be loaded', async () => {
    const numbers = dashboard();
    const list = accounts();
    count();
    numbers.flush(null, failure);
    list.flush(null, failure);
    await fixture.whenStable();
    recent().flush(null, failure);
    await fixture.whenStable();

    expect(text()).toContain('Could not load the dashboard.');
    expect(text()).not.toContain('Welcome');
    expect(linkTo('Create your first account')).toBeUndefined();
    expect(linkTo('Add your first transaction')).toBeUndefined();
  });

  it('stops asking when the page is left', () => {
    const requests = [accounts(), count(), dashboard()];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });
});
