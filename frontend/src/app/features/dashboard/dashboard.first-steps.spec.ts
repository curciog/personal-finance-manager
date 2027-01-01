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
    hasAccounts: false,
    hasTransactions: false,
  };
  const noAccount = zeros;
  const noTransaction = { ...zeros, hasAccounts: true };
  const started = { ...zeros, hasAccounts: true, hasTransactions: true };
  const failure = { status: 500, statusText: 'Server Error' };
  const welcome = 'Tudo começa por uma conta';

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const text = (): string => fixture.nativeElement.textContent;
  const totals = (): number => fixture.nativeElement.querySelectorAll('.totals > div').length;
  // Where a link leads, found by what is written on it.
  const linkTo = (label: string): string | null | undefined =>
    [...fixture.nativeElement.querySelectorAll('a')]
      .find((link: HTMLElement) => link.textContent!.trim() === label)
      ?.getAttribute('href');

  const dashboard = () => api.expectOne((r) => r.url === '/api/v1/dashboard');
  const recent = () => api.expectOne((r) => r.url === '/api/v1/transactions');

  const open = async (answer: Dashboard): Promise<void> => {
    dashboard().flush(answer);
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

  // Also fails on any request the test does not name, such as one for every account.
  afterEach(() => {
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('shows only a welcome and the way to the first account, without any account', async () => {
    await open(noAccount);

    expect(find('h1')!.textContent).toBe(welcome);
    expect(find('.first-visit p')!.textContent).toBe(
      'Ela pode ser o banco que você mais usa ou o dinheiro da carteira.',
    );
    expect(linkTo('Adicionar conta')).toBe('/accounts/new');
    expect(text()).not.toContain('R$');
    expect(find('mat-card')).toBeNull();
    expect(find('.months')).toBeNull();
    expect(find('app-recent-transactions-card')).toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
  });

  it('draws on a sheet of color the drawing of the kit, in the page and not in an image', async () => {
    await open(noAccount);

    const drawing = find('.art app-first-account-drawing > svg')!;
    expect(drawing.getAttribute('aria-hidden')).toBe('true');
    const lines = [...drawing.querySelectorAll('path')];
    expect(lines.length).toBeGreaterThan(0);
    // What lets the page say the color of the drawing.
    expect(lines.every((line) => line.getAttribute('style')!.includes('var(--azul'))).toBe(true);
    expect(find('img')).toBeNull();
  });

  it('shows neither zeros nor a welcome before the answer', () => {
    expect(find('mat-spinner')).not.toBeNull();
    expect(text()).not.toContain('R$');
    expect(text()).not.toContain(welcome);
    expect(find('app-recent-transactions-card')).toBeNull();

    dashboard();
  });

  it('shows the totals and an invitation, with an account and no transactions', async () => {
    await open(noTransaction);

    expect(totals()).toBe(4);
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');
    // Before the totals, so that a phone does not leave it out of the screen.
    expect(find('.invite')!.nextElementSibling).toBe(find('.totals'));
    expect(find('.charts')).toBeNull();
    expect(find('app-recent-transactions-card')).toBeNull();
    expect(text()).not.toContain(welcome);
  });

  it('keeps inviting while another month loads, and when it fails', async () => {
    await open(noTransaction);

    find('button[aria-label="Mês anterior"]')!.click();
    fixture.detectChanges();
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');

    dashboard().flush(null, failure);
    await fixture.whenStable();
    expect(text()).toContain('O resumo não carregou.');
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');
  });

  it('shows the whole dashboard when there are transactions', async () => {
    await open(started);
    recent().flush({ items: [] });

    expect(totals()).toBe(4);
    expect(find('.charts')).not.toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
    expect(text()).not.toContain(welcome);
  });

  it('shows the error, and no welcome or invitation, when the first load fails', async () => {
    dashboard().flush(null, failure);
    await fixture.whenStable();
    recent().flush(null, failure);
    await fixture.whenStable();

    expect(text()).toContain('O resumo não carregou.');
    expect(text()).not.toContain(welcome);
    expect(linkTo('Adicionar conta')).toBeUndefined();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
  });

  it('guides after all when trying again works', async () => {
    dashboard().flush(null, failure);
    await fixture.whenStable();
    recent().flush({ items: [] });

    find('[role=alert] button')!.click();
    await open(noAccount);

    expect(find('h1')!.textContent).toBe(welcome);
  });
});
