import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { HiddenValues } from '../../core/hidden-values';
import { Account } from '../accounts/account.service';
import { fakeScreen } from '../../shared/screen.fake';
import { Category } from '../categories/category.service';
import { PageResponse, Transaction, TransactionService } from './transaction.service';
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

  const pageOf = (items: Transaction[], totalPages = 1) =>
    ({
      items,
      page: 0,
      size: 100,
      totalElements: items.length,
      totalPages,
    }) satisfies PageResponse<Transaction>;

  const expectMonth = (from = '2026-12-01', to = '2026-12-31', page = 0): TestRequest =>
    api.expectOne(`/api/v1/transactions?from=${from}&to=${to}&page=${page}&size=100`);

  const receiveNames = (): void => {
    api.expectOne('/api/v1/accounts').flush([wallet, oldBank]);
    api.expectOne('/api/v1/categories').flush([food, otherExpense, otherIncome, salary]);
  };

  const receiveMonth = async (items: Transaction[]): Promise<void> => {
    receiveNames();
    expectMonth().flush(pageOf(items));
    await fixture.whenStable();
  };

  const text = (): string => fixture.nativeElement.textContent;
  const cells = (row: number): string[] =>
    [...fixture.nativeElement.querySelectorAll(`tbody tr:nth-child(${row}) td`)].map((cell) =>
      cell.textContent.trim(),
    );
  const tryAgain = (): void => fixture.nativeElement.querySelector('[role=alert] button').click();
  const bars = (): HTMLElement | null =>
    fixture.nativeElement.querySelector('app-transactions-loading');

  beforeEach(() => {
    // Behind UTC, where reading a day as UTC midnight shows the day before.
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 28));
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
    // For the focus to move.
    document.body.append(fixture.nativeElement);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    api.verify();
  });

  it('shows each transaction with its names, including the inactive ones', async () => {
    await receiveMonth([pay, lunch]);

    expect(cells(1).slice(0, 5)).toEqual([
      'December pay',
      'qui, 24 dez',
      'Wallet',
      'Salary',
      '+ 1.234,50',
    ]);
    expect(cells(2).slice(0, 5)).toEqual(['Lunch', 'qui, 1 jan', 'Old bank', 'Food', '10,50']);
  });

  describe('cells', () => {
    const button = (label: string): HTMLButtonElement =>
      fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);
    const editors = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('.edita')];
    const open = async (label: string): Promise<HTMLInputElement> => {
      button(label).click();
      await fixture.whenStable();
      return editors()[0] as HTMLInputElement;
    };
    const escape = async (target: Element): Promise<void> => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      );
      await fixture.whenStable();
    };
    const optionsOf = async (label: string): Promise<string[]> => {
      const select = await open(label);
      select.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
      await fixture.whenStable();
      const names = [...document.querySelectorAll('mat-option')].map((option) =>
        option.textContent!.trim(),
      );
      await escape(select);
      return names;
    };

    beforeEach(() => receiveMonth([pay, lunch]));

    it('has a button in each, which says what it edits and still reads its value', () => {
      const buttons = [...fixture.nativeElement.querySelectorAll('tbody tr:nth-child(1) .celula')];

      expect(buttons.map((item) => (item as HTMLElement).getAttribute('aria-label'))).toEqual([
        'Editar descrição de December pay',
        'Editar data de December pay',
        'Editar conta de December pay',
        'Editar categoria de December pay',
        'Editar valor de December pay',
      ]);
      const value = button('Editar valor de Lunch').getAttribute('aria-describedby')!;
      expect(document.getElementById(value)!.textContent!.trim()).toBe('10,50');
      expect(editors()).toEqual([]);
    });

    it.each([
      ['descrição', 'Descrição de Lunch', 'Lunch'],
      ['data', 'Data de Lunch', '01/01/2026'],
      ['valor', 'Valor de Lunch', '10,50'],
    ])('opens the %s with the focus and its text selected', async (name, label, written) => {
      const field = await open(`Editar ${name} de Lunch`);

      expect(document.activeElement).toBe(field);
      expect(field.getAttribute('aria-label')).toBe(label);
      expect([field.value, field.selectionStart, field.selectionEnd]).toEqual([
        written,
        0,
        written.length,
      ]);
    });

    it('opens the account and the category as lists, with the ones it already has', async () => {
      const account = await open('Editar conta de Lunch');
      expect(account.tagName).toBe('MAT-SELECT');
      expect(document.activeElement).toBe(account);
      expect(account.textContent!.trim()).toBe('Old bank (arquivada)');

      expect(await optionsOf('Editar conta de Lunch')).toEqual(['Wallet', 'Old bank (arquivada)']);
      expect(await optionsOf('Editar conta de December pay')).toEqual(['Wallet']);
      // Only the categories of its type.
      expect(await optionsOf('Editar categoria de Lunch')).toEqual(['Food (arquivada)', 'Other']);
    });

    it('keeps only one open', async () => {
      await open('Editar valor de Lunch');
      const other = await open('Editar data de December pay');

      expect(editors()).toEqual([other]);
      expect(document.activeElement).toBe(other);
    });

    it('closes the list on the first Esc, and the cell on the second', async () => {
      const select = await open('Editar categoria de Lunch');
      select.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
      await fixture.whenStable();

      await escape(select);
      expect(editors()).toEqual([select]);
      expect(document.activeElement).toBe(select);

      await escape(select);
      expect(editors()).toEqual([]);
      expect(document.activeElement).toBe(button('Editar categoria de Lunch'));
    });

    it('closes on Esc, with the focus back on its button', async () => {
      const field = await open('Editar valor de Lunch');

      await escape(field);

      expect(editors()).toEqual([]);
      expect(document.activeElement).toBe(button('Editar valor de Lunch'));
    });

    it('closes when the focus leaves, without taking it back', async () => {
      await open('Editar descrição de Lunch');

      button('Editar data de Lunch').focus();
      await fixture.whenStable();

      expect(editors()).toEqual([]);
      expect(document.activeElement).toBe(button('Editar data de Lunch'));
    });
  });

  it('writes the days close to today by their names', async () => {
    await receiveMonth([
      { ...pay, transactionDate: '2026-12-28' },
      { ...lunch, transactionDate: '2026-12-27' },
    ]);

    expect([cells(1)[1], cells(2)[1]]).toEqual(['Hoje', 'Ontem']);
  });

  it('counts the transactions listed', async () => {
    await receiveMonth([pay, lunch]);
    const count = () => fixture.nativeElement.querySelector('.count').textContent.trim();
    expect(count()).toBe('2 lançamentos');

    const box: HTMLInputElement = fixture.nativeElement.querySelector('input[type=search]');
    box.value = 'lunch';
    box.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(count()).toBe('1 lançamento');
  });

  it('links to the edit form of each row, and has no button to add above the field', async () => {
    await receiveMonth([pay, lunch]);

    const links = [...fixture.nativeElement.querySelectorAll('a')].map((link) =>
      (link as HTMLAnchorElement).getAttribute('href'),
    );
    expect(links).toEqual(['/transactions/t1/edit', '/transactions/t2/edit']);
    expect(fixture.nativeElement.querySelector('app-phrase-field input')).not.toBeNull();
  });

  // jsdom lays nothing out, so what can be checked is the rule that made the table wider than the
  // room for it, hiding Edit and Delete.
  it('asks for no width of its own for the table, which would push its actions out', async () => {
    await receiveMonth([pay]);

    const table = fixture.nativeElement.querySelector('table') as HTMLElement;

    expect(getComputedStyle(table).minWidth).not.toContain('px');
  });

  it('colors income and expense differently', async () => {
    await receiveMonth([pay, lunch]);

    const classes = [
      ...fixture.nativeElement.querySelectorAll('tbody td:nth-child(5) :is(.income, .expense)'),
    ].map((span) => (span as HTMLElement).className);
    expect(classes).toEqual(['income', 'expense']);
  });

  it('has the arrows of the month right after the title', async () => {
    await receiveMonth([]);

    expect(fixture.nativeElement.querySelector('header .title + .months')).not.toBeNull();
  });

  it('says that nothing was written in the month, and offers to write', async () => {
    await receiveMonth([]);

    const nothing = fixture.nativeElement.querySelector('.nothing');
    expect(nothing.querySelector('p').textContent.trim()).toBe('Nada anotado em dezembro.');
    const add = nothing.querySelector('a');
    expect([add.textContent.trim(), add.getAttribute('href')]).toEqual([
      'Anotar',
      '/transactions/new',
    ]);
  });

  it.each([1280, 390])(
    'shows bars while loading, with the arrows working, %i px',
    async (width) => {
      screen.resize(width);
      await fixture.whenStable();
      expect(bars()!.querySelector('[role=status]')!.textContent).toContain(
        'Carregando os lançamentos',
      );
      const first = expectMonth();

      fixture.nativeElement.querySelector('button[aria-label="Mês anterior"]').click();
      await fixture.whenStable();

      expect(first.cancelled).toBe(true);
      expect(bars()).not.toBeNull();
      // The names that were on the way are cancelled with the month, and asked for again.
      api.match('/api/v1/accounts');
      api.match('/api/v1/categories');
      expectMonth('2026-11-01', '2026-11-30');
    },
  );

  it('shows a whole month that does not fit in one page', async () => {
    const many = Array.from({ length: 130 }, (_, index) => ({
      ...lunch,
      id: `m${index}`,
      description: `Lunch ${index}`,
      amount: 1,
    }));
    receiveNames();
    expectMonth().flush(pageOf(many.slice(0, 100), 2));
    await fixture.whenStable();
    // Never half of it.
    expect(bars()).not.toBeNull();
    expect(fixture.nativeElement.querySelector('tbody')).toBeNull();
    expect(fixture.nativeElement.querySelector('.totals')).toBeNull();

    expectMonth('2026-12-01', '2026-12-31', 1).flush(pageOf(many.slice(100), 2));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(130);
    expect(cells(130)).toContain('Lunch 129');
    expect(text()).toContain('130 lançamentos');
    expect(text()).toContain('R$\u00a0130,00');
  });

  it.each([1280, 390])('shows an error, not the empty message, %i px wide', async (width) => {
    screen.resize(width);
    receiveNames();
    expectMonth().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Não deu para carregar suas contas.');
    expect(text()).not.toContain('Nada anotado');

    tryAgain();
    await fixture.whenStable();

    expect(bars()).not.toBeNull();
    // The names were not kept, as they came with a load that failed.
    await receiveMonth([pay]);
    expect(text()).toContain('December pay');
  });

  it('cancels the load when the page is left', () => {
    const requests = [
      expectMonth(),
      api.expectOne('/api/v1/accounts'),
      api.expectOne('/api/v1/categories'),
    ];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });

  it('loads the names again after failing to load them', async () => {
    const transactions = expectMonth();
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(transactions.cancelled).toBe(true);
    expect(text()).toContain('Não deu para carregar suas contas.');

    tryAgain();

    await receiveMonth([pay]);
    expect(cells(1)).toContain('Wallet');
  });

  // A save that ends after its form was left, for instance.
  it('loads the month again when something is saved, keeping the rows meanwhile', async () => {
    await receiveMonth([pay]);

    TestBed.inject(TransactionService).create(lunch).subscribe();
    api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(lunch);
    await fixture.whenStable();

    expect(bars()).toBeNull();
    expect(cells(1)).toContain('December pay');
    expectMonth().flush(pageOf([pay, lunch]));
    await fixture.whenStable();
    expect(cells(2)).toContain('Lunch');
  });

  it('makes the row just written from a phrase stand out for a moment', async () => {
    await receiveMonth([pay]);
    const fresh = (): string[] =>
      [...fixture.nativeElement.querySelectorAll('tbody tr.fresh')].map((row) => row.textContent);

    TestBed.inject(TransactionService).create(lunch).subscribe();
    api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(lunch);
    // As the field does, after the reload was asked for.
    TestBed.inject(TransactionService).written.set('t2');
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 11, 28));
    expectMonth().flush(pageOf([pay, lunch]));
    fixture.detectChanges();

    expect(fresh().length).toBe(1);
    expect(fresh()[0]).toContain('Lunch');

    vi.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(fresh()).toEqual([]);
  });

  describe('totals', () => {
    const totals = (): string[] =>
      ([...fixture.nativeElement.querySelectorAll('.totals div')] as HTMLElement[]).map((total) =>
        // The name and the value, which only the style sets apart.
        [...total.children].map((part) => part.textContent!.replace(/\s+/g, ' ').trim()).join(' '),
      );
    const on = (transactionDate: string, type: 'INCOME' | 'EXPENSE', amount: number) => ({
      ...pay,
      id: `${transactionDate} ${type} ${amount}`,
      transactionDate,
      type,
      amount,
    });

    it('adds up what has a date up to today, today included', async () => {
      await receiveMonth([
        on('2026-12-29', 'INCOME', 500),
        on('2026-12-29', 'EXPENSE', 999),
        on('2026-12-28', 'EXPENSE', 40.5),
        on('2026-12-01', 'INCOME', 1000),
      ]);

      expect(totals()).toEqual([
        'Entrou R$ 1.000,00',
        'Gastou R$ 40,50',
        'Sobrou até hoje R$ 959,50',
      ]);
    });

    // As floats, 0.1 and 0.2 are more than 0.3, and something would have gone over.
    it('adds up in cents', async () => {
      await receiveMonth([
        on('2026-12-03', 'EXPENSE', 0.1),
        on('2026-12-02', 'EXPENSE', 0.2),
        on('2026-12-01', 'INCOME', 0.3),
      ]);

      expect(totals()[2]).toBe('Sobrou até hoje R$ 0,00');
    });

    // The class is what paints it with the color of an error: jsdom does not compute the color.
    it('says how much went over, and marks it', async () => {
      await receiveMonth([on('2026-12-02', 'EXPENSE', 30), on('2026-12-01', 'INCOME', 10)]);

      expect(totals()[2]).toBe('Passou até hoje R$ 20,00');
      expect(fixture.nativeElement.querySelector('.totals div:last-child.over')).not.toBeNull();
    });

    it('is in the top on a computer, and below it on a phone', async () => {
      await receiveMonth([]);
      const inTop = () => fixture.nativeElement.querySelector('header .totals');
      expect(inTop()).not.toBeNull();

      screen.resize(390);
      await fixture.whenStable();

      expect(inTop()).toBeNull();
      // The card of a phone has no "Sobrou".
      expect(totals()).toEqual(['Entrou R$ 0,00', 'Gastou R$ 0,00']);
    });
  });

  describe('with the values hidden', () => {
    // The choice is kept on the device, for the other tests too.
    beforeEach(() => TestBed.inject(HiddenValues).toggle());
    afterEach(() => TestBed.inject(HiddenValues).toggle());

    it.each([1280, 390])('shows no value anywhere, %i px wide', async (width) => {
      screen.resize(width);

      await receiveMonth([pay, lunch, { ...lunch, id: 't3', transactionDate: '2026-12-31' }]);

      expect(text()).toContain('valor escondido');
      expect(text()).not.toMatch(/\d,\d\d/);
    });
  });

  describe('still to come', () => {
    const ahead = (id: string, transactionDate: string): Transaction => ({
      ...lunch,
      id,
      description: id,
      transactionDate,
    });
    // Each sheet, with its name and the descriptions of its rows.
    const sheets = () =>
      ([...fixture.nativeElement.querySelectorAll('mat-card')] as HTMLElement[]).map((sheet) => [
        sheet.querySelector('h2')!.textContent,
        [...sheet.querySelectorAll('tbody .one-line:not(.name-cell)')].map((name) =>
          name.textContent!.trim(),
        ),
      ]);
    // As the API sends them, the newest first. Today is the 28th.
    const month = [ahead('Rent', '2026-12-31'), ahead('Gym', '2026-12-29'), pay, lunch];

    it('comes above what happened, the nearest first, in pencil', async () => {
      await receiveMonth([...month.slice(0, 2), ahead('Today', '2026-12-28'), ...month.slice(2)]);

      expect(sheets()).toEqual([
        ['Ainda a lápis', ['Gym', 'Rent']],
        ['Já aconteceu', ['Today', 'December pay', 'Lunch']],
      ]);
      expect(text()).toContain('previstos até 31 de dezembro');
      expect(fixture.nativeElement.querySelector('.count').textContent.trim()).toBe(
        '3 lançamentos',
      );
      const inPencil = [...fixture.nativeElement.querySelectorAll('app-category-icon')].map(
        (icon) => (icon as HTMLElement).classList.contains('pencil'),
      );
      expect(inPencil).toEqual([true, true, false, false, false]);
    });

    it('has no sheet when nothing is ahead', async () => {
      await receiveMonth([pay, lunch]);

      expect(sheets().map(([name]) => name)).toEqual(['Já aconteceu']);
    });

    it('is alone when nothing happened yet', async () => {
      await receiveMonth(month.slice(0, 2));

      expect(sheets().map(([name]) => name)).toEqual(['Ainda a lápis']);
    });
  });

  describe('search and type', () => {
    // The descriptions of the table, or of the cards of a phone.
    const shown = (): string[] =>
      (
        [
          ...fixture.nativeElement.querySelectorAll('tbody td:first-child .one-line, li .name'),
        ] as HTMLElement[]
      ).map((name) => name.textContent!.trim());
    const box = (): HTMLInputElement => fixture.nativeElement.querySelector('input[type=search]');
    const type = async (search: string): Promise<void> => {
      box().value = search;
      box().dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const button = (label: string): HTMLButtonElement =>
      ([...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[]).find(
        (item) => item.textContent!.trim() === label,
      )!;
    const press = async (label: string): Promise<void> => {
      button(label).click();
      await fixture.whenStable();
    };
    const pharmacy: Transaction = {
      ...lunch,
      id: 't3',
      description: 'Remédio na FARMÁCIA',
      categoryId: 'c3',
      transactionDate: '2026-12-02',
    };

    it.each([
      ['farmacia', ['Remédio na FARMÁCIA']],
      [' REMEDIO ', ['Remédio na FARMÁCIA']],
      ['december páy', ['December pay']],
      ['old bank', ['Remédio na FARMÁCIA', 'Lunch']],
      ['salary', ['December pay']],
      ['', ['December pay', 'Remédio na FARMÁCIA', 'Lunch']],
    ])('looks for "%s" in the description, account and category', async (search, found) => {
      await receiveMonth([pay, pharmacy, lunch]);

      await type(search);

      expect(shown()).toEqual(found);
    });

    it.each(['itau', 'ITAÚ', 'alimentacao', 'Alimentação'.normalize('NFD')])(
      'finds accented names of an account or a category by "%s"',
      async (search) => {
        api.expectOne('/api/v1/accounts').flush([{ ...wallet, name: 'Itaú' }]);
        api.expectOne('/api/v1/categories').flush([{ ...salary, name: 'Alimentação' }]);
        expectMonth().flush(pageOf([pay]));
        await fixture.whenStable();

        await type(search);

        expect(shown()).toEqual(['December pay']);
      },
    );

    it('lists only what goes out, or comes in, and then all again', async () => {
      await receiveMonth([pay, lunch]);

      await press('Saídas');
      expect(shown()).toEqual(['Lunch']);
      expect(button('Saídas').getAttribute('aria-pressed')).toBe('true');
      expect(button('Tudo').getAttribute('aria-pressed')).toBe('false');

      await press('Entradas');
      expect(shown()).toEqual(['December pay']);

      await press('Tudo');
      expect(shown()).toEqual(['December pay', 'Lunch']);
    });

    it('leaves the totals of the month as they are', async () => {
      await receiveMonth([pay, lunch]);
      const totals = () => fixture.nativeElement.querySelector('.totals').textContent;
      const whole = totals();

      await type('nothing like it');
      await press('Entradas');

      expect(totals()).toBe(whole);
    });

    const nothing = (): string =>
      fixture.nativeElement.querySelector('.nothing p').textContent.replace(/\s+/g, ' ').trim();

    it.each([1280, 390])('says what was not found, and clears it, %i px wide', async (width) => {
      screen.resize(width);
      await receiveMonth([pay]);
      await type(' dentista ');
      await press('Saídas');
      expect(nothing()).toBe('Nada com “dentista” em dezembro.');

      await press('Limpar busca');

      expect(shown()).toEqual(['December pay']);
      expect(box().value).toBe('');
      expect(button('Tudo').getAttribute('aria-pressed')).toBe('true');
      expect(document.activeElement).toBe(box());
    });

    it.each([
      ['Saídas', pay, 'Nenhuma saída em dezembro.'],
      ['Entradas', lunch, 'Nenhuma entrada em dezembro.'],
    ])('says that the month has none of %s, without a search', async (label, only, message) => {
      await receiveMonth([only]);
      await press(label);

      expect(nothing()).toBe(message);
      await press('Mostrar tudo');
      expect(shown()).toEqual([only.description]);
    });
  });

  describe('on a small screen', () => {
    // It writes from the tabs, in the form.
    it('has no field to write a phrase in', async () => {
      screen.resize(390);
      await receiveMonth([pay]);

      expect(fixture.nativeElement.querySelector('app-phrase-field')).toBeNull();
    });

    const items = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('li')];
    const parts = (item: HTMLElement, selector: string): string[] =>
      [...item.querySelectorAll(selector)].map((part) =>
        part.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const table = (): HTMLElement | null => fixture.nativeElement.querySelector('table');

    beforeEach(() => screen.resize(390));

    it('lists the transactions, with what, where and how much', async () => {
      await receiveMonth([pay, lunch]);

      expect(table()).toBeNull();
      expect(items().map((item) => item.parentElement!.tagName)).toEqual(['UL', 'UL']);
      expect(parts(items()[0], '.name, .value')).toEqual(['December pay', '+ 1.234,50']);
      expect(parts(items()[1], '.name, .value')).toEqual(['Lunch', '10,50']);
      // The drawing and the place of each say these only to who sees them.
      expect(parts(items()[1], '.what-and-where > :not(.name)')).toEqual([
        'Categoria: Food',
        'Conta: Old bank',
      ]);
      expect(items()[1].querySelector('.value .expense')).not.toBeNull();
    });

    // Each day heading, with the names of what is listed under it.
    const days = () =>
      ([...fixture.nativeElement.querySelectorAll('h3.day')] as HTMLElement[]).map((day) => [
        day.textContent!.trim(),
        parts(day.nextElementSibling as HTMLElement, '.name'),
      ]);
    const coffee: Transaction = { ...lunch, id: 't3', description: 'Coffee' };
    const heading = (): string => fixture.nativeElement.querySelector('h1').textContent.trim();

    it('writes each day once, above its transactions', async () => {
      await receiveMonth([
        { ...pay, transactionDate: '2026-12-28' },
        { ...pay, id: 't4', transactionDate: '2026-12-27' },
        lunch,
        coffee,
      ]);

      expect(days()).toEqual([
        ['Hoje', ['December pay']],
        ['Ontem', ['December pay']],
        ['qui, 1 jan', ['Lunch', 'Coffee']],
      ]);
    });

    it('lists what is still to come above, the nearest first, in pencil', async () => {
      await receiveMonth([
        { ...coffee, transactionDate: '2026-12-31' },
        { ...lunch, transactionDate: '2026-12-29' },
        pay,
      ]);

      expect(
        [...fixture.nativeElement.querySelectorAll('h2')].map((part) => part.textContent),
      ).toEqual(['Ainda a lápis', 'Já aconteceu']);
      expect(days().map(([, names]) => names)).toEqual([['Lunch'], ['Coffee'], ['December pay']]);
      expect(
        [...fixture.nativeElement.querySelectorAll('app-category-icon')].map((icon) =>
          (icon as HTMLElement).classList.contains('pencil'),
        ),
      ).toEqual([true, true, false]);
    });

    it('names "Já aconteceu" only to a screen reader when nothing is ahead', async () => {
      await receiveMonth([pay]);

      expect(fixture.nativeElement.querySelector('h2').className).toBe('visually-hidden');
    });

    it('has the month as the title, without the current year, and no button to add', async () => {
      await receiveMonth([pay]);

      expect(heading()).toBe('Dezembro');
      // The tabs have the button that adds: only an empty month offers one.
      expect(fixture.nativeElement.querySelector('a[href="/transactions/new"]')).toBeNull();
    });

    it('names the year of another one in the title', async () => {
      await receiveMonth([]);

      fixture.nativeElement.querySelector('button[aria-label="Próximo mês"]').click();
      await fixture.whenStable();

      expect(heading()).toBe('Janeiro 2027');
      expectMonth('2027-01-01', '2027-01-31').flush(pageOf([]));
    });

    it('offers to write when the month is empty', async () => {
      await receiveMonth([]);

      expect(fixture.nativeElement.querySelector('.nothing a').textContent.trim()).toBe('Anotar');
    });

    it('has the buttons and the search below the card', async () => {
      await receiveMonth([pay, lunch]);

      const order = [...fixture.nativeElement.querySelectorAll('h1, .totals, .filters, .items')];
      expect(order.map((part) => (part as HTMLElement).classList[0] ?? part.tagName)).toEqual([
        'H1',
        'totals',
        'filters',
        'items',
        'items',
      ]);
    });

    it('groups only the list: the table keeps the date in each row', async () => {
      screen.resize(1280);
      await receiveMonth([lunch, coffee]);

      expect(days()).toEqual([]);
      expect([cells(1)[1], cells(2)[1]]).toEqual(['qui, 1 jan', 'qui, 1 jan']);

      screen.resize(390);
      await fixture.whenStable();
      expect(days()).toEqual([['qui, 1 jan', ['Lunch', 'Coffee']]]);
    });

    it('opens the edit form from anywhere on the row, which has no buttons', async () => {
      await receiveMonth([pay, lunch]);

      const row = items()[1].firstElementChild as HTMLElement;
      expect(row.tagName).toBe('A');
      expect(row.getAttribute('href')).toBe('/transactions/t2/edit');
      // Everything the row shows is inside the link.
      expect(items()[1].children.length).toBe(1);
      expect(items()[1].querySelectorAll('button').length).toBe(0);
    });

    it.each([
      [768, false],
      [769, true],
    ])('at %s px shows a table: %s', async (width, isTable) => {
      screen.resize(width);
      await receiveMonth([pay]);

      expect(table() !== null).toBe(isTable);
      expect(items().length).toBe(isTable ? 0 : 1);
    });

    it('changes with the size of the screen, without loading again', async () => {
      await receiveMonth([pay]);

      screen.resize(1280);
      await fixture.whenStable();
      expect(table()).not.toBeNull();
      expect(items()).toEqual([]);

      screen.resize(390);
      await fixture.whenStable();
      expect(table()).toBeNull();
    });
  });

  it('shows the error screen when an empty month fails to load again', async () => {
    await receiveMonth([]);

    TestBed.inject(TransactionService).create(lunch).subscribe();
    api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(lunch);
    expectMonth().flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Não deu para carregar suas contas.');
  });

  describe('delete', () => {
    const deleteButtons = (): HTMLButtonElement[] => [
      ...fixture.nativeElement.querySelectorAll('tbody .actions button'),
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
      await receiveMonth([pay, lunch]);

      await askToDelete(1);

      expect(dialog()!.textContent).toContain('Lunch');
      expect(dialog()!.textContent).toContain('R$\u00a010,50');
      expect(dialog()!.textContent).not.toContain('-R$');
      api.expectNone((request) => request.method === 'DELETE');
    });

    it('does not call the API when cancelled', async () => {
      await receiveMonth([pay, lunch]);
      await askToDelete(1);

      await answer('Cancelar');

      api.expectNone((request) => request.method === 'DELETE');
      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, false]);
    });

    it('asks once when the button of a row is clicked twice, and again after Cancel', async () => {
      await receiveMonth([pay, lunch]);

      deleteButtons()[1].click();
      deleteButtons()[1].click();
      await fixture.whenStable();

      expect(document.querySelectorAll('mat-dialog-container').length).toBe(1);
      await answer('Cancelar');
      await askToDelete(1);
      expect(dialog()).not.toBeNull();
    });

    it('sends one request when Delete is clicked twice in the confirmation', async () => {
      await receiveMonth([pay, lunch]);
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
      await receiveMonth([pay, lunch]);

      await confirmDelete(1);

      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, true]);
      expectDelete('t2');
    });

    it('reloads the month, without the deleted row', async () => {
      await receiveMonth([pay, lunch]);

      await confirmDelete(1);
      await remove(expectDelete('t2'));

      // Kept on screen meanwhile, and not to be deleted again.
      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, true]);
      expectMonth().flush(pageOf([pay]));
      await fixture.whenStable();
      expect(deleteButtons().length).toBe(1);
    });

    it('says it had already been deleted on a 404, and reloads', async () => {
      await receiveMonth([pay, lunch]);
      const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await fail(expectDelete('t2'), 404);

      expect(open).toHaveBeenCalledWith('Esse lançamento já tinha sido excluído.', 'Fechar', {
        duration: 5000,
      });
      expectMonth().flush(pageOf([pay]));
    });

    it.each([0, 409, 500])('warns and keeps the row on a %s', async (status) => {
      await receiveMonth([pay, lunch]);
      const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await fail(expectDelete('t2'), status);

      expect(open).toHaveBeenCalledWith('O lançamento não foi excluído. Tente de novo.', 'Fechar', {
        duration: 5000,
      });
      expect(cells(2)).toContain('Lunch');
      expect(deleteButtons().map((button) => button.disabled)).toEqual([false, false]);
      // Without an answer, or with an error of the service, it may have been deleted.
      if (status !== 409) {
        expectMonth();
      }
    });

    it('keeps the rows when the connection drops, for the delete and the reload', async () => {
      await receiveMonth([pay, lunch]);

      await confirmDelete(1);
      await fail(expectDelete('t2'), 0);
      await fail(expectMonth(), 0);

      expect(cells(1)).toContain('December pay');
      expect(cells(2)).toContain('Lunch');
      expect(text()).not.toContain('Não deu para carregar suas contas.');
    });

    it('lets the deletion finish after the page is left, without reloading', async () => {
      await receiveMonth([pay]);
      await confirmDelete(0);
      const request = expectDelete('t1');

      fixture.destroy();

      expect(request.cancelled).toBe(false);
      request.flush(null, { status: 204, statusText: 'No Content' });
    });
  });
});
