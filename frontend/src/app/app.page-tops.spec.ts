import { Location } from '@angular/common';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { AccountFormPage } from './features/accounts/account-form.page';
import { CategoryFormPage } from './features/categories/category-form.page';
import { TransactionFormPage } from './features/transactions/transaction-form.page';
import { fakeScreen } from './shared/screen.fake';

// The top of each page, which on a phone stays while it scrolls.
describe('the top of the pages', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  afterEach(() => TestBed.resetTestingModule());

  const request = (url: string): Promise<TestRequest> =>
    vi.waitFor(() => api.expectOne((asked) => asked.url === url));
  const open = async (url: string, width = 375): Promise<void> => {
    screen = fakeScreen(width);
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting(), screen.provider],
    });
    api = TestBed.inject(HttpTestingController);
    TestBed.inject(Location).go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const address = (): string => TestBed.inject(Router).url;
  const phoneTop = async (heading: string): Promise<HTMLElement> => {
    await vi.waitFor(() => expect(find('main header.top h1')?.textContent).toBe(heading));
    expect(all('main h1').length).toBe(1);
    return find('main header')!;
  };
  const back = (): HTMLButtonElement =>
    find('main header button[aria-label="Voltar"]') as HTMLButtonElement;

  // The drawing of a button: which one, its size and the width of its line.
  const drawing = (button: Element): (string | null)[] => {
    const icon = button.querySelector('app-icon')!;
    const svg = icon.querySelector('svg')!;
    return [icon.getAttribute('name'), svg.style.width, svg.getAttribute('stroke-width')];
  };

  const month = {
    month: '2026-12',
    totalBalance: 0,
    income: 0,
    expense: 0,
    result: 0,
    expensesByCategory: [],
    monthlyTotals: [],
    hasAccounts: true,
    hasTransactions: false,
  };

  it('leaves Ajustes to the menu on a wider screen', async () => {
    await open('/', 769);
    (await request('/api/v1/dashboard')).flush(month);
    await fixture.whenStable();

    expect(find('main a[aria-label="Ajustes"]')).toBeNull();
  });

  // What is on the screen, in the order it comes.
  const order = (): string[] => {
    const parts = [
      'mat-card.invite',
      'app-balances',
      'app-load-failure',
      'app-recent-transactions-card',
      'app-expenses-by-category-card',
      'app-monthly-totals-card',
    ];
    return all(parts.join()).map((element) => parts.find((part) => element.matches(part))!);
  };

  it('opens Resumo with the stone, which has the date, the eye, the initial and the month', async () => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2027, 0, 15, 12));
    await open('/');
    (await request('/api/v1/dashboard')).flush(month);
    await fixture.whenStable();

    // The title is there for a screen reader, without a top of its own.
    expect(find('main h1.visually-hidden')!.textContent).toBe('Resumo');
    expect(find('main header')).toBeNull();
    const row = find('main app-balances app-stone > .top-row:first-of-type')!;
    expect(row.querySelector('.today')!.textContent).toBe('Sexta, 15 de janeiro');
    expect(
      [...row.querySelectorAll('button, a')].map((part) => part.getAttribute('aria-label')),
    ).toEqual(['Esconder valores', 'Ajustes']);
    expect(find('main app-stone .month')!.textContent).toBe('Dezembro 2026');
    expect(
      all('main app-stone .months button').map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Mês anterior', 'Próximo mês']);
    // The arrows of the kit, and not the ones of Material.
    expect(all('main .months button').map(drawing)).toEqual([
      ['previous', '20px', '1.7'],
      ['next', '20px', '1.7'],
    ]);
    expect(find('main mat-icon')).toBeNull();
    // There is no bar above it, with the name of the app and the way out.
    expect(find('mat-toolbar')).toBeNull();
    expect(all('[aria-label="Sair"]')).toEqual([]);
    vi.useRealTimers();
  });

  // 768 is the widest a phone is.
  const phoneOrder = [
    'app-balances',
    'app-recent-transactions-card',
    'app-expenses-by-category-card',
    'app-monthly-totals-card',
  ];
  const computerOrder = [
    'app-balances',
    'app-expenses-by-category-card',
    'app-recent-transactions-card',
    'app-monthly-totals-card',
  ];

  it.each([
    [320, phoneOrder],
    [768, phoneOrder],
    [769, computerOrder],
    [1280, computerOrder],
  ])('orders the parts of Resumo for a screen %i wide', async (width, parts) => {
    await open('/', width);
    (await request('/api/v1/dashboard')).flush({ ...month, hasTransactions: true });

    await vi.waitFor(() => expect(order()).toEqual(parts));
  });

  describe('on a computer, on 1 January', () => {
    const today = 'Sexta, 1 de janeiro';
    const dayBelowTitle = (): string | undefined => find('main header h1 + p')?.textContent!;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
      vi.setSystemTime(new Date(2027, 0, 1, 12));
    });
    afterEach(() => vi.useRealTimers());

    it('writes the day below the title, and not on the stone, whatever the month', async () => {
      await open('/', 1280);
      (await request('/api/v1/dashboard')).flush(month);
      await fixture.whenStable();

      expect(dayBelowTitle()).toBe(today);
      expect(find('main app-stone .today')).toBeNull();

      find('main [aria-label="Mês anterior"]')!.click();
      (await request('/api/v1/dashboard')).flush({ ...month, month: '2026-11' });
      await fixture.whenStable();

      expect(dayBelowTitle()).toBe(today);
    });

    it('moves the day to the stone of a phone and back, written once', async () => {
      await open('/', 1280);
      (await request('/api/v1/dashboard')).flush(month);
      await fixture.whenStable();

      screen.resize(375);
      await fixture.whenStable();
      expect(find('main header')).toBeNull();
      expect(find('main app-stone .today')!.textContent).toBe(today);

      screen.resize(1280);
      await fixture.whenStable();
      expect(dayBelowTitle()).toBe(today);
      expect(find('main app-stone .today')).toBeNull();
    });

    it('keeps the day, and the latest transactions, when the first load fails', async () => {
      await open('/', 1280);
      (await request('/api/v1/dashboard')).flush(null, { status: 500, statusText: 'Error' });

      await vi.waitFor(() =>
        expect(order()).toEqual(['app-load-failure', 'app-recent-transactions-card']),
      );
      expect(dayBelowTitle()).toBe(today);
    });
  });

  it('keeps the card of the latest transactions, in its place, when a month fails', async () => {
    const answer = { ...month, hasTransactions: true };
    await open('/', 1280);
    (await request('/api/v1/dashboard')).flush(answer);
    await request('/api/v1/transactions');
    await fixture.whenStable();
    const card = find('main app-recent-transactions-card');

    find('main [aria-label="Mês anterior"]')!.click();
    (await request('/api/v1/dashboard')).flush(null, { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(order()).toEqual(['app-balances', 'app-load-failure', 'app-recent-transactions-card']),
    );

    find('main app-load-failure button')!.click();
    (await request('/api/v1/dashboard')).flush({ ...answer, month: '2026-11' });

    await vi.waitFor(() => expect(order()).toEqual(computerOrder));
    // The same one, which did not ask for the transactions again.
    expect(find('main app-recent-transactions-card')).toBe(card);
    api.expectNone((asked) => asked.url === '/api/v1/transactions');
  });

  it('changes the order as the window is narrowed and widened, without losing a part', async () => {
    await open('/', 1280);
    (await request('/api/v1/dashboard')).flush({ ...month, hasTransactions: true });
    await vi.waitFor(() => expect(order()).toEqual(computerOrder));

    screen.resize(375);
    await fixture.whenStable();
    expect(order()).toEqual(phoneOrder);
    expect(find('main h1.visually-hidden')!.textContent).toBe('Resumo');

    screen.resize(1280);
    await fixture.whenStable();
    expect(order()).toEqual(computerOrder);
    expect(find('main header h1')!.textContent).toBe('Resumo');
  });

  it.each([
    [375, ['app-balances', 'mat-card.invite']],
    [1280, ['mat-card.invite', 'app-balances']],
  ])('places the invitation on a screen %i wide', async (width, parts) => {
    await open('/', width);
    (await request('/api/v1/dashboard')).flush(month);

    await vi.waitFor(() => expect(order()).toEqual(parts));
  });

  it('keeps the top of Resumo on a phone while there is no stone', async () => {
    await open('/');
    (await request('/api/v1/dashboard')).flush(null, { status: 500, statusText: 'Error' });

    const top = await phoneTop('Resumo');
    expect(
      [...top.querySelectorAll('button, a')].map((part) => part.getAttribute('aria-label')),
    ).toEqual(['Esconder valores', 'Ajustes']);
    expect(order()).toEqual(['app-load-failure', 'app-recent-transactions-card']);
    expect(top.querySelector('p')).toBeNull();
  });

  it.each([
    ['with the month', true],
    ['on the first visit', false],
  ])('has on Resumo, %s, the initial of the name, which opens Ajustes', async (_, hasAccounts) => {
    await open('/');
    (await request('/api/v1/dashboard')).flush({ ...month, hasAccounts });

    const link = await vi.waitFor(() => {
      const found = find('main a[aria-label="Ajustes"]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(link.textContent!.trim()).toBe('A');
    link.click();

    await vi.waitFor(() => expect(address()).toBe('/accounts'));
  });

  it('changes the month with the arrows of the stone', async () => {
    await open('/');
    (await request('/api/v1/dashboard')).flush(month);
    await fixture.whenStable();
    const stone = find('main app-stone');

    find('main [aria-label="Mês anterior"]')!.click();

    const asked = await request('/api/v1/dashboard');
    expect(asked.request.params.get('month')).toBe('2026-11');
    // Not whenStable, which would wait for the answer.
    fixture.detectChanges();
    expect(find('main .month')!.textContent).toBe('Novembro 2026');
    // The same stone, which did not go away while the month loads.
    expect(find('main app-stone')).toBe(stone);
  });

  // jsdom scrolls nothing, so what can be checked is the rule that holds the top in place.
  it.each(['/transactions', '/accounts/new'])(
    'stays at the top of %s while the page scrolls',
    async (url) => {
      await open(url);
      await vi.waitFor(() => expect(find('main header.top')).not.toBeNull());

      const style = getComputedStyle(find('main header')!);
      expect([style.position, style.top]).toEqual(['sticky', '0px']);
    },
  );

  it('has while Resumo loads the stone on top of the screen, and the way to Ajustes', async () => {
    await open('/');

    await vi.waitFor(() =>
      expect(find('main app-dashboard-loading > [role=status]:first-child')).not.toBeNull(),
    );
    expect(find('main header')).toBeNull();
    expect(find('main a[aria-label="Ajustes"]')!.textContent!.trim()).toBe('A');
  });

  it('gives way on the first visit to the stone, which opens the screen', async () => {
    await open('/');
    (await request('/api/v1/dashboard')).flush({ ...month, hasAccounts: false });

    await vi.waitFor(() =>
      expect(find('main app-first-account > app-stone:first-child h1')).not.toBeNull(),
    );
    expect(find('main header')).toBeNull();
    // The form comes below the stone, not on it.
    expect(find('main app-stone form')).toBeNull();
    expect(find('main app-first-account form')).not.toBeNull();
  });

  it.each([
    ['/accounts', 'Contas', 'Adicionar conta', '/accounts/new'],
    ['/categories', 'Categorias', 'Nova categoria', '/categories/new'],
    ['/transactions', 'Lançamentos', 'Novo lançamento', '/transactions/new'],
  ])('has on the list at %s the button to add', async (url, heading, label, href) => {
    await open(url);

    const top = await phoneTop(heading);
    // After the title, at whose right the style puts it.
    const button = top.querySelector('.title + .actions > a')!;
    expect(button.textContent!.trim()).toBe(label);
    expect(button.getAttribute('href')).toBe(href);
    // Only the lists of Ajustes have somewhere to go back to: the other is a tab.
    expect(back() === null).toBe(url === '/transactions');
  });

  it.each([
    ['/accounts', 'Contas'],
    ['/categories', 'Categorias'],
    ['/settings', 'Ajustes'],
  ])('comes on %s before the three pages of Ajustes', async (url, heading) => {
    await open(url);

    const top = await phoneTop(heading);
    expect(top.nextElementSibling!.tagName).toBe('APP-SETTINGS-TABS');
    expect(all('app-settings-tabs').length).toBe(1);
  });

  it.each([
    // The three pages of Ajustes, which a phone opens from Resumo.
    ['/accounts', 'Contas', '/'],
    ['/categories', 'Categorias', '/'],
    ['/settings', 'Ajustes', '/'],
    ['/accounts/new', 'Nova conta', '/accounts'],
    ['/accounts/a1/edit', 'Editar conta', '/accounts'],
    ['/categories/new', 'Nova categoria', '/categories'],
    ['/categories/c1/edit', 'Editar categoria', '/categories'],
    ['/transactions/new', 'Novo lançamento', '/transactions'],
    ['/transactions/t1/edit', 'Editar lançamento', '/transactions'],
    // The list comes back with the filters and the page it had.
    [
      '/transactions/new?type=EXPENSE&page=2',
      'Novo lançamento',
      '/transactions?type=EXPENSE&page=2',
    ],
    // Sent here by the form of a transaction, it goes back there, as "Cancelar" does.
    ['/accounts/new?returnTo=%2Ftransactions%2Fnew', 'Nova conta', '/transactions/new'],
  ])('has on %s an arrow back', async (url, heading, list) => {
    await open(url);

    const top = await phoneTop(heading);
    expect(top.firstElementChild).toBe(back());
    expect(drawing(back())).toEqual(['previous', '20px', '1.7']);
    back().click();

    await vi.waitFor(() => expect(address()).toBe(list));
  });

  it.each([
    ['/accounts/a1/edit', '/api/v1/accounts/a1', 'A conta não carregou.'],
    ['/categories/c1/edit', '/api/v1/categories/c1', 'A categoria não carregou.'],
    ['/transactions/new', '/api/v1/accounts', 'O formulário não carregou.'],
  ])('keeps the arrow back on %s when the form does not load', async (url, asked, said) => {
    await open(url);
    (await request(asked)).flush(null, { status: 500, statusText: 'Error' });

    await vi.waitFor(() => expect(find('main [role="alert"]')?.textContent).toContain(said));
    expect(find('main form')).toBeNull();
    expect(back().disabled).toBe(false);
  });

  it.each<[string, Type<unknown>, object]>([
    ['/accounts/new', AccountFormPage, { name: 'Wallet', type: 'CASH' }],
    ['/categories/new', CategoryFormPage, { name: 'Pets', type: 'EXPENSE', icon: 'pets' }],
    [
      '/transactions/new',
      TransactionFormPage,
      { accountId: 'a1', categoryId: 'c1', description: 'Food', amount: '10' },
    ],
  ])('does not leave the form at %s while it saves', async (url, page, values) => {
    await open(url);
    await vi.waitFor(() => expect(back()).not.toBeNull());
    if (page === TransactionFormPage) {
      (await request('/api/v1/accounts')).flush([]);
      (await request('/api/v1/categories')).flush([]);
    }
    await vi.waitFor(() => expect(find('main form')).not.toBeNull());
    const form: FormGroup = (
      fixture.debugElement.query(By.directive(page)).componentInstance as { form: FormGroup }
    ).form;
    form.patchValue(values);
    expect(form.valid).toBe(true);

    find('main form button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(back().disabled).toBe(true);

    // A save that fails leaves the person free to go.
    api
      .expectOne((asked) => asked.method === 'POST')
      .flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(back().disabled).toBe(false);
  });

  it('comes and goes as the window is narrowed and widened, keeping what was typed', async () => {
    await open('/accounts/new', 769);
    await vi.waitFor(() => expect(find('main form input')).not.toBeNull());
    const name = find('main form input') as HTMLInputElement;
    name.value = 'Wallet';
    name.dispatchEvent(new Event('input'));

    // The widest a phone is.
    screen.resize(768);
    await fixture.whenStable();
    await phoneTop('Nova conta');
    expect(back()).not.toBeNull();

    screen.resize(769);
    await fixture.whenStable();
    expect(find('main .top')).toBeNull();
    expect(back()).toBeNull();
    expect(find('main form input')).toBe(name);
    expect(name.value).toBe('Wallet');
  });

  it('draws on a wider screen the arrows of the month at the size of its other icons', async () => {
    await open('/', 769);
    (await request('/api/v1/dashboard')).flush(month);
    await vi.waitFor(() => expect(all('main .months button').length).toBe(2));

    expect(all('main .months button').map(drawing)).toEqual([
      ['previous', '16px', '1.7'],
      ['next', '16px', '1.7'],
    ]);
  });

  it.each([
    ['/', 'Resumo'],
    ['/accounts', 'Contas'],
    ['/accounts/new', 'Nova conta'],
    ['/transactions', 'Lançamentos'],
    ['/settings', 'Ajustes'],
  ])('is a plain title on %s on a wider screen', async (url, heading) => {
    await open(url, 769);

    await vi.waitFor(() => expect(find('main header h1')?.textContent).toBe(heading));
    expect(find('main .top')).toBeNull();
    expect(find('main [aria-label="Voltar"]')).toBeNull();
    // With the space below it that a title has, also before the first field of a form.
    expect(find('main header')!.classList).toContain('page-header');
  });
});
