import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { Account } from '../accounts/account.service';
import { fakeScreen } from '../../shared/screen.fake';
import { Category } from '../categories/category.service';
import { PageResponse, Transaction } from './transaction.service';
import { TransactionsPage } from './transactions.page';

describe('TransactionsPage', () => {
  let fixture: ComponentFixture<TransactionsPage>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  const wallet: Account = {
    id: 'a1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 0,
    currentBalance: 0,
    active: true,
  };
  const oldBank: Account = { ...wallet, id: 'a2', name: 'Old bank', active: false };

  const salary: Category = {
    id: 'c1',
    name: 'Salary',
    type: 'INCOME',
    color: '#000000',
    icon: 'payments',
    isDefault: true,
    active: true,
  };
  const food: Category = { ...salary, id: 'c2', name: 'Food', type: 'EXPENSE', active: false };
  const otherExpense: Category = { ...salary, id: 'c3', name: 'Other', type: 'EXPENSE' };
  const otherIncome: Category = { ...salary, id: 'c4', name: 'Other' };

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
    accountId: 'a2',
    categoryId: 'c2',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-01-01',
  };

  const pageOf = (items: Transaction[], totalElements = items.length) =>
    ({
      items,
      page: 0,
      size: 20,
      totalElements,
      totalPages: Math.ceil(totalElements / 20),
    }) satisfies PageResponse<Transaction>;

  const expectPage = (page = 0, size = 20): TestRequest =>
    api.expectOne(`/api/v1/transactions?page=${page}&size=${size}`);

  const receiveNames = (): void => {
    api.expectOne('/api/v1/accounts').flush([wallet, oldBank]);
    api.expectOne('/api/v1/categories').flush([food, otherExpense, otherIncome, salary]);
  };

  const receiveFirstPage = async (items: Transaction[], total = items.length): Promise<void> => {
    receiveNames();
    expectPage().flush(pageOf(items, total));
    await fixture.whenStable();
  };

  const text = (): string => fixture.nativeElement.textContent;
  const cells = (row: number): string[] =>
    [...fixture.nativeElement.querySelectorAll(`tbody tr:nth-child(${row}) td`)].map((cell) =>
      cell.textContent.trim(),
    );
  const paginator = (): HTMLElement | null => fixture.nativeElement.querySelector('mat-paginator');
  const nextPage = async (): Promise<void> => {
    fixture.nativeElement.querySelector('button[aria-label="Próxima página"]').click();
    await fixture.whenStable();
  };
  const previousPage = async (): Promise<void> => {
    fixture.nativeElement.querySelector('button[aria-label="Página anterior"]').click();
    await fixture.whenStable();
  };
  const tryAgain = (): void => fixture.nativeElement.querySelector('[role=alert] button').click();

  const select = (control: string): Promise<MatSelectHarness> =>
    TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ selector: `[formControlName=${control}]` }),
    );
  const choose = async (control: string, option: string): Promise<void> =>
    (await select(control)).clickOptions({ text: option });
  const chosen = async (control: string): Promise<string> => (await select(control)).getValueText();
  const categoryGroups = async (): Promise<[string, string[]][]> => {
    const categories = await select('categoryId');
    await categories.open();
    const groups = await Promise.all(
      (await categories.getOptionGroups()).map(async (group): Promise<[string, string[]]> => [
        await group.getLabelText(),
        await Promise.all((await group.getOptions()).map((option) => option.getText())),
      ]),
    );
    await categories.close();
    return groups;
  };

  const dateInput = (control: 'from' | 'to'): HTMLInputElement =>
    fixture.nativeElement.querySelector(`input[formControlName=${control}]`);
  const setDate = (control: 'from' | 'to', value: string): void => {
    dateInput(control).value = value;
    dateInput(control).dispatchEvent(new Event('input'));
  };
  const button = (label: 'Aplicar' | 'Limpar'): HTMLButtonElement | undefined =>
    [...fixture.nativeElement.querySelectorAll('button')].find(
      (item: HTMLButtonElement) => item.textContent?.trim() === label,
    );
  const press = async (label: 'Aplicar' | 'Limpar'): Promise<void> => {
    button(label)!.click();
    await fixture.whenStable();
  };
  const expectList = (): TestRequest => api.expectOne((r) => r.url === '/api/v1/transactions');
  const query = ({ request }: TestRequest): Record<string, string> =>
    Object.fromEntries(new URL(request.urlWithParams, 'http://localhost').searchParams);

  beforeEach(() => {
    // Behind UTC, where reading a day as UTC midnight shows the day before.
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    screen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    fixture = TestBed.createComponent(TransactionsPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    api.verify();
  });

  it('shows each transaction with its names, including the inactive ones', async () => {
    await receiveFirstPage([pay, lunch]);

    expect(cells(1).slice(0, 5)).toEqual([
      '24/12/2026',
      'December pay',
      'Salary',
      'Wallet',
      '+R$\u00a01.234,50',
    ]);
    expect(cells(2).slice(0, 5)).toEqual([
      '01/01/2026',
      'Lunch',
      'Food',
      'Old bank',
      'R$\u00a010,50',
    ]);
  });

  it('links to the new transaction form and to the edit form of each row', async () => {
    await receiveFirstPage([pay, lunch]);

    const links = [...fixture.nativeElement.querySelectorAll('a')].map((link) =>
      (link as HTMLAnchorElement).getAttribute('href'),
    );
    expect(links).toEqual(['/transactions/new', '/transactions/t1/edit', '/transactions/t2/edit']);
  });

  // jsdom lays nothing out, so what can be checked is the rule that made the table wider than the
  // room for it, hiding Edit and Delete.
  it('asks for no width of its own for the table, which would push its actions out', async () => {
    await receiveFirstPage([pay]);

    const table = fixture.nativeElement.querySelector('table') as HTMLElement;

    expect(getComputedStyle(table).minWidth).not.toContain('px');
  });

  it('colors income and expense differently', async () => {
    await receiveFirstPage([pay, lunch]);

    const classes = [...fixture.nativeElement.querySelectorAll('tbody td:nth-child(5) span')].map(
      (span) => (span as HTMLElement).className,
    );
    expect(classes).toEqual(['income', 'expense']);
  });

  it('shows a message and no paginator when there are no transactions', async () => {
    await receiveFirstPage([]);

    expect(text()).toContain('Nenhum lançamento ainda. Comece em Novo lançamento.');
    expect(paginator()).toBeNull();
  });

  it('shows an error instead of the empty message when the first load fails', async () => {
    receiveNames();
    expectPage().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Os lançamentos não carregaram.');
    expect(text()).not.toContain('Nenhum lançamento ainda. Comece em Novo lançamento.');
    expect(paginator()).toBeNull();
  });

  it('asks only for the transactions when the page changes', async () => {
    await receiveFirstPage([pay], 45);

    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    expect(cells(1)).toContain('Lunch');
    expect(cells(1)).toContain('Old bank');
  });

  it('asks for the previous page when going back', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    await previousPage();
    expectPage(0).flush(pageOf([pay], 45));
    await fixture.whenStable();

    expect(cells(1)).toContain('December pay');
  });

  it('writes the paginator in Portuguese, up to the last page', async () => {
    await receiveFirstPage([pay], 45);
    expect(paginator()!.textContent).toContain('Lançamentos por página');
    expect(paginator()!.textContent).toContain('1 – 20 de 45');

    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();
    await nextPage();
    expectPage(2).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    // The last page is not a whole one.
    expect(paginator()!.textContent).toContain('41 – 45 de 45');
  });

  it('asks for the new size, on the page that still has the first row shown', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(pageOf([lunch], 45));
    await fixture.whenStable();

    const harness = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatPaginatorHarness);
    await harness.setPageSize(10);

    // The first row shown was the 21st, which is on the third page of 10.
    expect(api.match('/api/v1/transactions?page=2&size=10')).toHaveLength(1);
  });

  it('cancels the previous request when the page changes again', async () => {
    await receiveFirstPage([pay], 45);

    await nextPage();
    const second = expectPage(1);
    await nextPage();

    expect(second.cancelled).toBe(true);
    expectPage(2).flush(pageOf([lunch], 45));
    await fixture.whenStable();
    expect(cells(1)).toContain('Lunch');
  });

  it('cancels the load when the page is left', () => {
    const requests = [
      expectPage(),
      api.expectOne('/api/v1/accounts'),
      api.expectOne('/api/v1/categories'),
    ];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });

  it('loads the names again after failing to load them', async () => {
    const transactions = expectPage();
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(transactions.cancelled).toBe(true);
    expect(text()).toContain('Os lançamentos não carregaram.');

    tryAgain();

    await receiveFirstPage([pay]);
    expect(cells(1)).toContain('Wallet');
  });

  it('tries the same page again after it fails', async () => {
    await receiveFirstPage([pay], 45);
    await nextPage();
    expectPage(1).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text()).toContain('Os lançamentos não carregaram.');
    expect(paginator()).not.toBeNull();

    tryAgain();

    expectPage(1);
  });

  describe('filters', () => {
    it('marks the inactive options and groups the categories by type', async () => {
      await receiveFirstPage([pay]);

      const accounts = await select('accountId');
      await accounts.open();
      const names = await Promise.all((await accounts.getOptions()).map((o) => o.getText()));
      await accounts.close();

      expect(names).toEqual(['Todas', 'Wallet', 'Old bank (arquivada)']);
      expect(await categoryGroups()).toEqual([
        ['Gastos', ['Food (arquivada)', 'Other']],
        ['Receitas', ['Other', 'Salary']],
      ]);
    });

    it('shows only the categories of the chosen type and clears one of the other', async () => {
      await receiveFirstPage([pay]);
      await choose('categoryId', 'Salary');

      await choose('type', 'Gasto');

      expect(await chosen('categoryId')).toBe('Todas');
      expect(await categoryGroups()).toEqual([['Gastos', ['Food (arquivada)', 'Other']]]);
    });

    it('keeps a category of the chosen type', async () => {
      await receiveFirstPage([pay]);
      await choose('categoryId', 'Salary');

      await choose('type', 'Receita');

      expect(await chosen('categoryId')).toBe('Salary');
    });

    it('applies the filters from the first page and keeps them when paging', async () => {
      await receiveFirstPage([pay], 45);
      await nextPage();
      expectPage(1).flush(pageOf([lunch], 45));
      await fixture.whenStable();

      setDate('from', '2026-01-01');
      setDate('to', '2026-01-31');
      await choose('accountId', 'Old bank (arquivada)');
      await choose('type', 'Gasto');
      await choose('categoryId', 'Food (arquivada)');
      await press('Aplicar');

      const filters = {
        from: '2026-01-01',
        to: '2026-01-31',
        accountId: 'a2',
        categoryId: 'c2',
        type: 'EXPENSE',
      };
      const applied = expectList();
      expect(query(applied)).toEqual({ ...filters, page: '0', size: '20' });
      applied.flush(pageOf([lunch], 45));
      await fixture.whenStable();

      // Edited but not applied, so it must not be sent.
      setDate('from', '2025-01-01');
      await nextPage();

      expect(query(expectList())).toEqual({ ...filters, page: '1', size: '20' });
    });

    it('clears the fields and loads everything from the first page', async () => {
      await receiveFirstPage([pay]);
      setDate('from', '2026-01-01');
      setDate('to', '2026-01-31');
      await choose('accountId', 'Wallet');
      await choose('type', 'Gasto');
      await choose('categoryId', 'Food (arquivada)');
      await press('Aplicar');
      expectList().flush(pageOf([lunch]));
      await fixture.whenStable();

      await press('Limpar');

      expectPage(0).flush(pageOf([pay]));
      expect([dateInput('from').value, dateInput('to').value]).toEqual(['', '']);
      expect([await chosen('accountId'), await chosen('type'), await chosen('categoryId')]).toEqual(
        ['Todas', 'Todos', 'Todas'],
      );
    });

    it('says that nothing matches when the filters leave the list empty', async () => {
      await receiveFirstPage([pay]);
      setDate('to', '2000-01-01');
      await press('Aplicar');

      expectList().flush(pageOf([]));
      await fixture.whenStable();

      expect(text()).toContain('Nenhum lançamento com esses filtros. Mude ou limpe os filtros.');
      expect(text()).not.toContain('Nenhum lançamento ainda. Comece em Novo lançamento.');
    });

    it('explains and does not send a From after the To', async () => {
      await receiveFirstPage([pay]);
      setDate('from', '2026-12-31');
      setDate('to', '2026-12-01');
      await press('Aplicar');

      api.expectNone((r) => r.url === '/api/v1/transactions');
      expect(text()).toContain('"De" não pode ser depois de "Até". Troque as datas.');

      // The same day on both is a valid range.
      setDate('to', '2026-12-31');
      await press('Aplicar');

      expectList();
      expect(text()).not.toContain('não pode ser depois de');
    });

    it('keeps the bar while the first load runs and after it fails', async () => {
      await fixture.whenStable();
      expect([button('Aplicar'), button('Limpar')]).not.toContain(undefined);

      receiveNames();
      expectPage().flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();

      expect([button('Aplicar'), button('Limpar')]).not.toContain(undefined);
    });

    it('drops the count of the old filters, and lets a failed filter be undone', async () => {
      await receiveFirstPage([pay], 45);
      await choose('type', 'Gasto');
      await press('Aplicar');
      expect(paginator()).toBeNull();

      expectList().flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      expect(paginator()).toBeNull();

      await press('Limpar');
      expectPage(0).flush(pageOf([pay], 45));
      await fixture.whenStable();

      expect(cells(1)).toContain('December pay');
      expect(paginator()).not.toBeNull();
    });

    it('explains and does not send a date the browser cannot read', async () => {
      await receiveFirstPage([pay]);
      // What Chrome reports for April 31, which jsdom does not reproduce.
      Object.defineProperty(dateInput('from'), 'validity', { value: { badInput: true } });

      await press('Aplicar');

      api.expectNone((r) => r.url === '/api/v1/transactions');
      expect(text()).toContain('Complete a data ou deixe o campo vazio.');

      await press('Limpar');

      expectPage(0);
      expect(text()).not.toContain('Complete a data');
    });

    it.each([
      ['from', async () => setDate('from', '2026-01-01'), { from: '2026-01-01' }],
      ['to', async () => setDate('to', '2026-01-31'), { to: '2026-01-31' }],
      ['account', () => choose('accountId', 'Wallet'), { accountId: 'a1' }],
      ['category', () => choose('categoryId', 'Salary'), { categoryId: 'c1' }],
      ['type', () => choose('type', 'Receita'), { type: 'INCOME' }],
    ])('sends only the %s filter when it is the only one filled', async (_, fill, filter) => {
      await receiveFirstPage([pay]);
      await fill();

      await press('Aplicar');

      expect(query(expectList())).toEqual({ ...filter, page: '0', size: '20' });
    });

    it('stops sending a select that is put back to All', async () => {
      await receiveFirstPage([pay]);
      await choose('accountId', 'Wallet');
      await choose('type', 'Receita');
      await choose('categoryId', 'Salary');
      await press('Aplicar');
      expectList().flush(pageOf([pay]));
      await fixture.whenStable();

      await choose('accountId', 'Todas');
      await choose('type', 'Todos');
      await choose('categoryId', 'Todas');
      await press('Aplicar');

      expect(query(expectList())).toEqual({ page: '0', size: '20' });
    });

    it('keeps the filters when the page size changes', async () => {
      await receiveFirstPage([pay]);
      await choose('type', 'Receita');
      await press('Aplicar');
      expectList().flush(pageOf([pay], 45));
      await fixture.whenStable();

      const harness =
        await TestbedHarnessEnvironment.loader(fixture).getHarness(MatPaginatorHarness);
      await harness.setPageSize(50);

      expect(query(expectList())).toEqual({ type: 'INCOME', page: '0', size: '50' });
    });

    it('offers only income categories for Income, and both groups again for All', async () => {
      await receiveFirstPage([pay]);

      await choose('type', 'Receita');
      expect(await categoryGroups()).toEqual([['Receitas', ['Other', 'Salary']]]);

      await choose('type', 'Todos');
      expect(await categoryGroups()).toEqual([
        ['Gastos', ['Food (arquivada)', 'Other']],
        ['Receitas', ['Other', 'Salary']],
      ]);
    });

    it('goes to the first page on Clear, and pages without filters afterwards', async () => {
      await receiveFirstPage([pay]);
      await choose('type', 'Receita');
      await press('Aplicar');
      expectList().flush(pageOf([pay], 45));
      await fixture.whenStable();
      await nextPage();
      expectList().flush(pageOf([pay], 45));
      await fixture.whenStable();

      await press('Limpar');
      expectPage(0).flush(pageOf([lunch], 45));
      await fixture.whenStable();
      expect(cells(1)).toContain('Lunch');

      await nextPage();
      expectPage(1);
    });
  });

  describe('on a small screen', () => {
    const items = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('li')];
    const parts = (item: HTMLElement, selector: string): string[] =>
      [...item.querySelectorAll(selector)].map((part) =>
        part.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const table = (): HTMLElement | null => fixture.nativeElement.querySelector('table');

    beforeEach(() => screen.resize(390));

    it('lists the transactions, with description and amount first', async () => {
      await receiveFirstPage([pay, lunch]);

      expect(table()).toBeNull();
      expect(items().map((item) => item.parentElement!.tagName)).toEqual(['UL', 'UL']);
      expect(parts(items()[0], '.main > *')).toEqual(['December pay', '+R$ 1.234,50']);
      expect(parts(items()[1], '.main > *')).toEqual(['Lunch', 'R$ 10,50']);
      // Said to a screen reader, now that there are no column headers.
      expect(parts(items()[1], '.details > *')).toEqual(['Categoria: Food', 'Conta: Old bank']);
      expect(items()[1].querySelector('.main .expense')).not.toBeNull();
    });

    // Each day heading, with the names of what is listed under it.
    const days = () =>
      ([...fixture.nativeElement.querySelectorAll('h2.day')] as HTMLElement[]).map((day) => [
        day.textContent!.trim(),
        parts(day.nextElementSibling as HTMLElement, '.name'),
      ]);
    const coffee: Transaction = { ...lunch, id: 't3', description: 'Coffee' };

    it('writes each day once, above its transactions', async () => {
      await receiveFirstPage([pay, lunch, coffee]);

      expect(days()).toEqual([
        ['24/12/2026', ['December pay']],
        ['01/01/2026', ['Lunch', 'Coffee']],
      ]);
    });

    it('writes the day again on the next page, when its transactions go on there', async () => {
      await receiveFirstPage([lunch], 21);
      expect(days()).toEqual([['01/01/2026', ['Lunch']]]);

      await nextPage();
      expectPage(1).flush(pageOf([coffee], 21));
      await fixture.whenStable();

      expect(days()).toEqual([['01/01/2026', ['Coffee']]]);
    });

    it('groups only the list: the table keeps the date in each row', async () => {
      screen.resize(1280);
      await receiveFirstPage([lunch, coffee]);

      expect(days()).toEqual([]);
      expect([cells(1)[0], cells(2)[0]]).toEqual(['01/01/2026', '01/01/2026']);

      screen.resize(390);
      await fixture.whenStable();
      expect(days()).toEqual([['01/01/2026', ['Lunch', 'Coffee']]]);
    });

    it('opens the edit form from anywhere on the row, which has no buttons', async () => {
      await receiveFirstPage([pay, lunch]);

      const row = items()[1].firstElementChild as HTMLElement;
      expect(row.tagName).toBe('A');
      expect(row.getAttribute('href')).toBe('/transactions/t2/edit');
      // Everything the row shows is inside the link.
      expect(items()[1].children.length).toBe(1);
      expect(items()[1].querySelectorAll('button').length).toBe(0);
    });

    it('keeps the paginator', async () => {
      await receiveFirstPage([pay], 45);

      await nextPage();

      expect(api.match('/api/v1/transactions?page=1&size=20')).toHaveLength(1);
    });

    it.each([
      [768, false],
      [769, true],
    ])('at %s px shows a table: %s', async (width, isTable) => {
      screen.resize(width);
      await receiveFirstPage([pay]);

      expect(table() !== null).toBe(isTable);
      expect(items().length).toBe(isTable ? 0 : 1);
    });

    it('changes with the size of the screen, without loading again', async () => {
      await receiveFirstPage([pay]);

      screen.resize(1280);
      await fixture.whenStable();
      expect(table()).not.toBeNull();
      expect(items()).toEqual([]);

      screen.resize(390);
      await fixture.whenStable();
      expect(table()).toBeNull();
    });
  });

  describe('delete', () => {
    const deleteButtons = (): HTMLButtonElement[] => [
      ...fixture.nativeElement.querySelectorAll('tbody button'),
    ];
    const dialog = (): HTMLElement | null => document.querySelector('mat-dialog-container');
    const askToDelete = async (row: number): Promise<void> => {
      deleteButtons()[row].click();
      await fixture.whenStable();
    };
    const answer = async (label: 'Excluir' | 'Cancelar'): Promise<void> => {
      [...dialog()!.querySelectorAll('button')]
        .find((button) => button.textContent!.trim() === label)!
        .click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await fixture.whenStable();
    };
    const confirmDelete = async (row: number): Promise<void> => {
      await askToDelete(row);
      await answer('Excluir');
    };
    const expectDelete = (id: string): TestRequest =>
      api.expectOne({ method: 'DELETE', url: `/api/v1/transactions/${id}` });
    const fail = async (request: TestRequest, status: number): Promise<void> => {
      request.flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();
    };
    const remove = async (request: TestRequest): Promise<void> => {
      request.flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
    };

    it('asks first, showing the transaction of the row', async () => {
      await receiveFirstPage([pay, lunch]);

      await askToDelete(1);

      expect(dialog()!.textContent).toContain('Lunch');
      expect(dialog()!.textContent).toContain('R$\u00a010,50');
      expect(dialog()!.textContent).not.toContain('-R$');
      api.expectNone((request) => request.method === 'DELETE');
    });

    it('does not call the API when cancelled', async () => {
      await receiveFirstPage([pay, lunch]);
      await askToDelete(1);

      await answer('Cancelar');

      api.expectNone((request) => request.method === 'DELETE');
      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, false]);
    });

    it('asks once when the button of a row is clicked twice, and again after Cancel', async () => {
      await receiveFirstPage([pay, lunch]);

      deleteButtons()[1].click();
      deleteButtons()[1].click();
      await fixture.whenStable();

      expect(document.querySelectorAll('mat-dialog-container').length).toBe(1);
      await answer('Cancelar');
      await askToDelete(1);
      expect(dialog()).not.toBeNull();
    });

    it('sends one request when Delete is clicked twice in the confirmation', async () => {
      await receiveFirstPage([pay, lunch]);
      await askToDelete(1);
      const confirm = [...dialog()!.querySelectorAll('button')].find(
        (button) => button.textContent!.trim() === 'Excluir',
      )!;

      confirm.click();
      confirm.click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await fixture.whenStable();

      expectDelete('t2');
    });

    it('disables only the button of the row being deleted', async () => {
      await receiveFirstPage([pay, lunch]);

      await confirmDelete(1);

      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, true]);
      expectDelete('t2');
    });

    it('reloads the current page with the applied filters', async () => {
      await receiveFirstPage([pay], 45);
      await choose('type', 'Receita');
      await press('Aplicar');
      expectList().flush(pageOf([pay], 45));
      await fixture.whenStable();
      await nextPage();
      expectList().flush(pageOf([pay, lunch], 45));
      await fixture.whenStable();

      await confirmDelete(1);
      await remove(expectDelete('t2'));

      const reload = expectList();
      expect(query(reload)).toEqual({ type: 'INCOME', page: '1', size: '20' });
      reload.flush(pageOf([pay], 44));
      await fixture.whenStable();
      expect(deleteButtons().length).toBe(1);
      expect(text()).toContain('de 44');
    });

    it('goes back a page when the current one is left empty', async () => {
      await receiveFirstPage([pay], 21);
      await nextPage();
      expectPage(1).flush(pageOf([lunch], 21));
      await fixture.whenStable();

      await confirmDelete(0);
      await remove(expectDelete('t2'));
      expectPage(1).flush(pageOf([], 20));
      await fixture.whenStable();
      expectPage(0).flush(pageOf([pay], 20));
      await fixture.whenStable();

      expect(cells(1)).toContain('December pay');
      expect(text()).toContain('1 – 20 de 20');
    });

    it('goes straight to the last page with rows when several are left empty', async () => {
      await receiveFirstPage([pay], 41);
      await nextPage();
      expectPage(1).flush(pageOf([pay], 41));
      await fixture.whenStable();
      await nextPage();
      expectPage(2).flush(pageOf([lunch], 41));
      await fixture.whenStable();

      await confirmDelete(0);
      await remove(expectDelete('t2'));
      // Many more were deleted elsewhere, and only the first page is left.
      expectPage(2).flush(pageOf([], 15));
      await fixture.whenStable();
      expectPage(0).flush(pageOf([pay], 15));
      await fixture.whenStable();

      expect(text()).toContain('1 – 15 de 15');
    });

    // The rows and the total are read separately, so they can disagree for a moment.
    it.each([21, 45])('goes back from an empty page even if the total is %s', async (total) => {
      await receiveFirstPage([pay], 21);
      await nextPage();
      expectPage(1).flush(pageOf([lunch], 21));
      await fixture.whenStable();

      await confirmDelete(0);
      await remove(expectDelete('t2'));
      expectPage(1).flush(pageOf([], total));
      await fixture.whenStable();
      expectPage(0).flush(pageOf([pay], total));
      await fixture.whenStable();

      expect(cells(1)).toContain('December pay');
    });

    it('stays on the first page when it is left empty', async () => {
      await receiveFirstPage([pay]);

      await confirmDelete(0);
      await remove(expectDelete('t1'));
      expectPage(0).flush(pageOf([]));
      await fixture.whenStable();

      expect(text()).toContain('Nenhum lançamento ainda. Comece em Novo lançamento.');
    });

    it('says it had already been deleted on a 404, and reloads', async () => {
      await receiveFirstPage([pay, lunch]);
      const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await fail(expectDelete('t2'), 404);

      expect(open).toHaveBeenCalledWith('Esse lançamento já tinha sido excluído.', 'Fechar', {
        duration: 5000,
      });
      expectPage(0).flush(pageOf([pay]));
    });

    it.each([0, 409, 500])('warns and keeps the row on a %s', async (status) => {
      await receiveFirstPage([pay, lunch]);
      const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await fail(expectDelete('t2'), status);

      expect(open).toHaveBeenCalledWith('O lançamento não foi excluído. Tente de novo.', 'Fechar', {
        duration: 5000,
      });
      expect(cells(2)).toContain('Lunch');
      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, false]);
    });

    it('lets the deletion finish after the page is left, without reloading', async () => {
      await receiveFirstPage([pay]);
      await confirmDelete(0);
      const request = expectDelete('t1');

      fixture.destroy();

      expect(request.cancelled).toBe(false);
      request.flush(null, { status: 204, statusText: 'No Content' });
    });
  });
});
