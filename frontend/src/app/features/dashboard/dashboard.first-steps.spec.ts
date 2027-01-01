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
  const welcome = 'Boas-vindas';

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const text = (): string => fixture.nativeElement.textContent;
  // Where a link leads, found by what is written on it.
  const linkTo = (label: string): string | null | undefined =>
    [...fixture.nativeElement.querySelectorAll('a')]
      .find((link: HTMLElement) => link.textContent!.trim() === label)
      ?.getAttribute('href');

  const dashboard = () => api.expectOne((r) => r.url === '/api/v1/dashboard');
  const recent = () => api.expectOne((r) => r.url === '/api/v1/transactions');

  // The accounts and the categories, asked for by the cards. Those of the recent transactions are
  // cancelled when they fail.
  const answerLists = async (): Promise<void> => {
    for (const url of ['/api/v1/accounts', '/api/v1/categories']) {
      for (const request of api.match((r) => r.url === url)) {
        if (!request.cancelled) {
          request.flush([]);
        }
      }
    }
    await fixture.whenStable();
  };
  const open = async (answer: Dashboard): Promise<void> => {
    dashboard().flush(answer);
    await fixture.whenStable();
    // Only with an account is there a card that asks for them.
    if (answer.hasAccounts) {
      await answerLists();
    }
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

  it('shows only a welcome and the form of the first account, without any account', async () => {
    await open(noAccount);

    expect(find('h1')!.textContent).toBe(welcome);
    expect(find('app-stone p')!.textContent!.trim()).toBe(
      'Com o saldo de hoje, o Lazuri já mostra quanto você tem. As outras contas você põe depois.',
    );
    expect([...fixture.nativeElement.querySelectorAll('label')].map((l) => l.textContent)).toEqual([
      'Nome da conta',
      'Saldo de hoje',
    ]);
    expect(text()).not.toContain('R$');
    expect(find('mat-card')).toBeNull();
    expect(find('.months')).toBeNull();
    expect(find('app-recent-transactions-card')).toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
  });

  const createAccount = async (): Promise<void> => {
    const name = find('#name') as HTMLInputElement;
    name.value = 'Carteira';
    name.dispatchEvent(new Event('input'));
    find('button[type=submit]')!.click();
    api.expectOne((r) => r.url === '/api/v1/accounts').flush({ id: 'a1' });
    await fixture.whenStable();
  };

  it('gives way to Resumo once the account is created, at the next step', async () => {
    // In the page, or nothing in it takes the focus.
    document.body.append(fixture.nativeElement);
    await open(noAccount);

    await createAccount();
    // Before Resumo answers.
    expect(document.activeElement!.textContent!.trim()).toBe('Anotar o primeiro lançamento');
    await open(noTransaction);

    expect(find('h1')!.textContent).toBe('Resumo');
    expect(find('form')).toBeNull();
    expect(find('app-month-bars')).not.toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');
    fixture.nativeElement.remove();
  });

  it('does not bring the form back when Resumo fails after the account is created', async () => {
    await open(noAccount);

    await createAccount();
    dashboard().flush(null, failure);
    await fixture.whenStable();

    expect(find('form')).toBeNull();
    expect(text()).toContain('Não deu para carregar suas contas.');
  });

  it('shows neither zeros nor a welcome before the answer', () => {
    expect(find('app-dashboard-loading')).not.toBeNull();
    expect(text()).not.toContain('R$');
    expect(text()).not.toContain(welcome);
    expect(find('app-recent-transactions-card')).toBeNull();

    dashboard();
  });

  it('shows the stone and an invitation, with an account and no transactions', async () => {
    await open(noTransaction);

    expect(find('app-month-bars')).not.toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');
    // Before the stone, so that a phone does not leave it out of the screen.
    expect(find('.invite')!.nextElementSibling).toBe(find('app-balances'));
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
    expect(text()).toContain('Não deu para carregar suas contas.');
    expect(linkTo('Anotar o primeiro lançamento')).toBe('/transactions/new');
  });

  it('shows the whole dashboard when there are transactions', async () => {
    await open(started);
    recent().flush({ items: [] });

    expect(find('app-month-bars')).not.toBeNull();
    expect(find('.charts')).not.toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
    expect(text()).not.toContain(welcome);
  });

  it('shows the error, and no welcome or invitation, when the first load fails', async () => {
    dashboard().flush(null, failure);
    await fixture.whenStable();
    recent().flush(null, failure);
    await answerLists();

    expect(text()).toContain('Não deu para carregar suas contas.');
    expect(text()).not.toContain(welcome);
    expect(find('app-first-account')).toBeNull();
    expect(linkTo('Anotar o primeiro lançamento')).toBeUndefined();
  });

  it('guides after all when trying again works', async () => {
    dashboard().flush(null, failure);
    await fixture.whenStable();
    recent().flush({ items: [] });
    await answerLists();

    find('[role=alert] button')!.click();
    await open(noAccount);

    expect(find('h1')!.textContent).toBe(welcome);
  });
});
