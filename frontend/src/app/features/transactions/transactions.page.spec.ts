import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { HiddenValues } from '../../core/hidden-values';
import { Account } from '../accounts/account.service';
import { fakeScreen } from '../../shared/screen.fake';
import { Category } from '../categories/category.service';
import { PageResponse, Transaction, TransactionService } from './transaction.service';
import { TransactionsPage } from './transactions.page';

// A cell's name is what it edits, then what it shows: it is found by the first part.
const cellButton = (root: ParentNode, label: string): HTMLButtonElement | null =>
  [...root.querySelectorAll<HTMLButtonElement>('.celula')].find(
    (button) => button.firstElementChild!.textContent!.trim() === `${label}:`,
  ) ?? null;

// The text a screen reader is given, which leaves out what is hidden from it.
const readAloud = (element: Element): string => {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden=true]').forEach((part) => part.remove());
  return copy.textContent!.replace(/\s+/g, ' ').trim();
};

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
  // What each one shows, without what is only read aloud before it.
  const cells = (row: number): string[] =>
    [...fixture.nativeElement.querySelectorAll(`tbody tr:nth-child(${row}) td`)].map((cell) => {
      const prefix = cell.querySelector('.celula > .visually-hidden')?.textContent ?? '';
      return cell.textContent.replace(prefix, '').trim();
    });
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
    const button = (label: string): HTMLButtonElement => cellButton(fixture.nativeElement, label)!;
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
      const names = [...document.querySelectorAll('mat-option')].map((option) =>
        option.textContent!.trim(),
      );
      await escape(select);
      return names;
    };

    beforeEach(() => receiveMonth([pay, lunch]));

    it('has a button in each, named by what it edits and then by what it shows', () => {
      const buttons = [...fixture.nativeElement.querySelectorAll('tbody tr:nth-child(1) .celula')];

      expect(buttons.map(readAloud)).toEqual([
        'Editar descrição de December pay: December pay',
        'Editar data de December pay: qui, 24 dez',
        'Editar conta de December pay: Wallet',
        'Editar categoria de December pay: Salary',
        'Editar valor de December pay: + 1.234,50',
      ]);
      // The name comes from what is inside: nothing else may replace it or repeat it.
      expect(
        buttons.filter((item) =>
          ['aria-label', 'aria-labelledby', 'aria-describedby'].some((name) =>
            (item as Element).hasAttribute(name),
          ),
        ),
      ).toEqual([]);
      expect(editors()).toEqual([]);
    });

    it.each([
      ['descrição', 'Descrição de Lunch', 'Lunch'],
      ['data', 'Data de Lunch', '01/01'],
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
    });

    it.each([
      // The archived one is listed only on the transaction that has it.
      ['Lunch', ['Food (arquivada)', 'Other']],
      ['December pay', ['Other']],
    ])('lists the categories of %s in two groups, by type', async (description, expenses) => {
      await open(`Editar categoria de ${description}`);

      const groups = [...document.querySelectorAll('mat-optgroup')].map((group) => [
        group.querySelector('.mat-mdc-optgroup-label')!.textContent!.trim(),
        [...group.querySelectorAll('mat-option')].map((option) => option.textContent!.trim()),
      ]);

      expect(groups).toEqual([
        ['Saídas', expenses],
        ['Entradas', ['Other', 'Salary']],
      ]);
    });

    it('keeps only one open', async () => {
      await open('Editar valor de Lunch');
      const other = await open('Editar data de December pay');

      expect(editors()).toEqual([other]);
      expect(document.activeElement).toBe(other);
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

  describe('correcting in a cell', () => {
    const codes: Record<string, number> = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40 };
    // A cell, or one of the other buttons of its row, which an aria-label names.
    const button = (label: string): HTMLButtonElement =>
      cellButton(fixture.nativeElement, label) ??
      fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);
    const editor = (): HTMLInputElement => fixture.nativeElement.querySelector('.edita');
    const label = (): string | null | undefined => editor()?.getAttribute('aria-label');
    const reason = (): string | undefined =>
      fixture.nativeElement.querySelector('.erro-cel')?.textContent.trim();
    const open = async (name: string): Promise<HTMLInputElement> => {
      button(name).click();
      await fixture.whenStable();
      return editor();
    };
    const write = (text: string): void => {
      editor().value = text;
      editor().dispatchEvent(new Event('input'));
    };
    const press = async (key: string, shiftKey = false): Promise<KeyboardEvent> => {
      const event = new KeyboardEvent('keydown', {
        key,
        keyCode: codes[key],
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      editor().dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    const clickOutside = async (): Promise<void> => {
      editor().blur();
      await fixture.whenStable();
    };
    const option = (name: string): HTMLElement =>
      [...document.querySelectorAll<HTMLElement>('mat-option')].find(
        (item) => item.textContent!.trim() === name,
      )!;
    const expectPut = (id = 't2'): TestRequest =>
      api.expectOne({ method: 'PUT', url: `/api/v1/transactions/${id}` });
    // Answers a save with the transaction as saved. The month is not asked again.
    const answer = async (request: TestRequest, items: Transaction[]): Promise<void> => {
      request.flush(items.find(({ id }) => request.request.url.endsWith(id))!);
      await fixture.whenStable();
    };
    const sent = {
      accountId: 'a2',
      categoryId: 'c2',
      description: 'Lunch',
      amount: 10.5,
      transactionDate: '2026-01-01',
      notes: null,
    };

    beforeEach(() => receiveMonth([pay, lunch]));

    it('saves with Enter, once, shows it at once and gives the focus back to the cell', async () => {
      const input = await open('Editar valor de Lunch');
      write('1.250,00');

      await press('Enter');
      input.dispatchEvent(new Event('blur'));
      await fixture.whenStable();

      const request = expectPut();
      expect(request.request.body).toEqual({ ...sent, amount: 1250 });
      expect(editor()).toBeNull();
      expect(document.activeElement).toBe(button('Editar valor de Lunch'));
      // Before the answer.
      expect(cells(2)[4]).toBe('1.250,00');
      await answer(request, [pay, { ...lunch, amount: 1250 }]);
      expect(cells(2)[4]).toBe('1.250,00');
      expect(document.activeElement).toBe(button('Editar valor de Lunch'));
    });

    it('saves with Tab and opens the next cell, and with Shift+Tab the one before', async () => {
      await open('Editar descrição de Lunch');
      write('  Dinner ');

      await press('Tab');

      expect(label()).toBe('Data de Dinner');
      expect(document.activeElement).toBe(editor());
      await answer(expectPut(), [pay, { ...lunch, description: 'Dinner' }]);
      // The answer leaves the open cell as it was, with the focus.
      expect(document.activeElement).toBe(editor());

      write('02/01/2026');
      await press('Tab', true);

      expect(label()).toBe('Descrição de Dinner');
      const request = expectPut();
      expect(request.request.body.transactionDate).toBe('2026-01-02');
      await answer(request, [
        pay,
        { ...lunch, description: 'Dinner', transactionDate: '2026-01-02' },
      ]);
    });

    it.each([
      ['Editar valor de Lunch', false],
      ['Editar descrição de Lunch', true],
    ])('lets Tab leave the row from "%s", with Shift: %s', async (name, shift) => {
      await open(name);

      const event = await press('Tab', shift);

      expect(event.defaultPrevented).toBe(false);
    });

    it('cancels with Esc, and sends nothing', async () => {
      await open('Editar valor de Lunch');
      write('99');

      await press('Escape');

      expect(editor()).toBeNull();
      expect(cells(2)[4]).toBe('10,50');
      expect(document.activeElement).toBe(button('Editar valor de Lunch'));
    });

    it('saves on a click outside', async () => {
      await open('Editar valor de Lunch');
      write('20');

      await clickOutside();

      expect(editor()).toBeNull();
      await answer(expectPut(), [pay, { ...lunch, amount: 20 }]);
    });

    it.each([
      ['Editar valor de Lunch', '10,50'],
      ['Editar valor de Lunch', ' 10.5 '],
      ['Editar descrição de Lunch', 'Lunch '],
      ['Editar data de Lunch', '1/1/26'],
    ])('sends nothing when "%s" says the same, as "%s"', async (name, text) => {
      await open(name);
      write(text);

      await press('Enter');

      // verify() in afterEach fails on any request.
      expect(editor()).toBeNull();
    });

    it.each([
      ['valor', '', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '1,6,0', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '0', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '0,00', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '-1', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '10,505', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '1.00,00', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '1000000000000', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '1,234.56', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['valor', '1e3', 'Não entendi o valor. Escreva como 1.250,00.'],
      ['descrição', '   ', 'Escreva uma descrição.'],
      ['data', '', 'Não entendi a data. Escreva como 15/01.'],
      ['data', '15', 'Não entendi a data. Escreva como 15/01.'],
      ['data', 'amanhã', 'Não entendi a data. Escreva como 15/01.'],
      ['data', '31/02', 'Não entendi a data. Escreva como 15/01.'],
      ['data', '31/12/1899', 'Use uma data de 1900 em diante.'],
    ])('keeps the %s "%s" in the cell, with why, until changed', async (field, text, why) => {
      await open(`Editar ${field} de Lunch`);
      write(text);

      for (const key of ['Enter', 'Tab']) {
        expect((await press(key)).defaultPrevented).toBe(true);
        expect([editor().value, reason()]).toEqual([text, why]);
        expect(editor().getAttribute('aria-invalid')).toBe('true');
      }
      await clickOutside();
      expect(reason()).toBe(why);

      write('1');
      await fixture.whenStable();
      expect(reason()).toBeUndefined();
    });

    it('does not trade what was refused for another cell', async () => {
      const input = await open('Editar valor de Lunch');
      write('0');
      await clickOutside();

      button('Editar data de December pay').click();
      await fixture.whenStable();

      expect(editor()).toBe(input);
      expect(document.activeElement).toBe(input);
      expect([input.value, reason()]).toEqual(['0', 'Não entendi o valor. Escreva como 1.250,00.']);
      await press('Escape');
      await open('Editar data de December pay');
      expect(label()).toBe('Data de December pay');
    });

    it('still has what was typed when its row leaves the list and comes back', async () => {
      await open('Editar valor de Lunch');
      write('1,6,0');
      await press('Enter');
      const search = fixture.componentInstance;

      search.setSearch('pay');
      await fixture.whenStable();
      search.setSearch('');
      await fixture.whenStable();

      expect([editor().value, reason()]).toEqual([
        '1,6,0',
        'Não entendi o valor. Escreva como 1.250,00.',
      ]);
    });

    it('takes no more than 150 letters of description', async () => {
      const input = await open('Editar descrição de Lunch');

      expect(input.getAttribute('maxlength')).toBe('150');
    });

    it.each([
      // Without a year, the nearest to the date the row had, which is 1 January 2026.
      ['20/03', '2026-03-20'],
      ['27/12', '2025-12-27'],
      ['dia 27', '2025-12-27'],
      ['dia 5', '2026-01-05'],
      ['27/12/26', '2026-12-27'],
      // These two are counted from today.
      ['hoje', '2026-12-28'],
      ['ontem', '2026-12-27'],
      // The first day taken.
      ['01/01/1900', '1900-01-01'],
    ])('takes the date "%s" as %s', async (text, date) => {
      await open('Editar data de Lunch');
      write(text);

      await press('Enter');

      const request = expectPut();
      expect(request.request.body.transactionDate).toBe(date);
      await answer(request, [pay, { ...lunch, transactionDate: date }]);
    });

    it.each([
      ['1.250', 1250],
      ['87,40', 87.4],
      ['12.5', 12.5],
      ['10', 10],
      ['0,01', 0.01],
      // The largest taken, which keeps its cents.
      ['999999999999,99', 999999999999.99],
    ])('takes the amount "%s" as %s', async (text, amount) => {
      await open('Editar valor de Lunch');
      write(text);

      await press('Enter');

      const request = expectPut();
      expect(request.request.serializeBody()).toContain(`"amount":${amount},`);
      await answer(request, [pay, { ...lunch, amount }]);
    });

    it('opens an amount the Brazilian way, which it takes back as the same', async () => {
      const input = await open('Editar valor de December pay');
      expect(input.value).toBe('1.234,50');

      await press('Enter');

      // verify() in afterEach fails on any request.
      expect(editor()).toBeNull();
    });

    it('opens an old row with its year, and keeps it there when the day is corrected', async () => {
      const old = { ...lunch, transactionDate: '2020-05-10' };
      TestBed.inject(TransactionService).create(old).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(old);
      expectMonth().flush(pageOf([pay, old]));
      await fixture.whenStable();

      const input = await open('Editar data de Lunch');
      expect(input.value).toBe('10/05/2020');
      write('12/05');
      await press('Enter');

      const request = expectPut();
      expect(request.request.body.transactionDate).toBe('2020-05-12');
      await answer(request, [pay, { ...old, transactionDate: '2020-05-12' }]);
    });

    it('saves what is chosen in a list, and gives the focus back to the cell', async () => {
      await open('Editar categoria de Lunch');

      option('Other').click();
      await fixture.whenStable();

      const request = expectPut();
      expect(request.request.body).toEqual({ ...sent, categoryId: 'c3' });
      expect(cells(2)[3]).toBe('Other');
      expect(document.activeElement).toBe(button('Editar categoria de Lunch'));
      await answer(request, [pay, { ...lunch, categoryId: 'c3' }]);
    });

    it.each([
      ['Editar categoria de Lunch', 'Salary', 'c1', '+ 10,50', 'income'],
      // The first of that name, which is of the expenses.
      ['Editar categoria de December pay', 'Other', 'c3', '1.234,50', 'expense'],
    ])('changes the type and the sign with "%s" as %s', async (name, chosen, id, value, type) => {
      const [row, saved] = name.endsWith('Lunch') ? [2, lunch] : [1, pay];
      await open(name);

      option(chosen).click();
      await fixture.whenStable();

      const request = expectPut(saved.id);
      expect(request.request.body.categoryId).toBe(id);
      // Before the answer.
      expect(cells(row)[4]).toBe(value);
      expect(
        fixture.nativeElement.querySelector(`tbody tr:nth-child(${row}) td:nth-child(5) .${type}`),
      ).not.toBeNull();
      const changed: Transaction = {
        ...saved,
        categoryId: id,
        type: type === 'income' ? 'INCOME' : 'EXPENSE',
      };
      await answer(request, saved === lunch ? [pay, changed] : [changed, lunch]);
    });

    it.each([
      ['Enter', false, null],
      ['Tab', false, 'Valor de Lunch'],
      ['Tab', true, 'Conta de Lunch'],
    ])('saves the one a list is on with %s, with Shift: %s', async (key, shift, next) => {
      await open('Editar categoria de Lunch');
      await press('ArrowDown');

      await press(key, shift);

      expect(label() ?? null).toBe(next);
      const request = expectPut();
      expect(request.request.body.categoryId).toBe('c3');
      await answer(request, [pay, { ...lunch, categoryId: 'c3' }]);
    });

    // Neither is the first of its list.
    it.each([
      ['Editar categoria de December pay', 'Salary'],
      ['Editar conta de Lunch', 'Old bank (arquivada)'],
    ])('opens the list of "%s" on "%s", the one it has', async (name, current) => {
      await open(name);

      // The one highlighted is the one the panel is scrolled to.
      const active = document.querySelector('mat-option.mat-mdc-option-active');
      expect(active?.textContent!.trim()).toBe(current);
    });

    // jsdom lays nothing out: here every element is 48px high, so a list shows one option at a time.
    it.each([
      ['Editar categoria de December pay', 'Salary'],
      ['Editar conta de Lunch', 'Old bank (arquivada)'],
    ])('scrolls the list of "%s" down to "%s"', async (name, current) => {
      const options = (): Element[] => [...document.querySelectorAll('mat-option')];
      Object.defineProperties(HTMLElement.prototype, {
        offsetHeight: { configurable: true, get: () => 48 },
        offsetTop: {
          configurable: true,
          get(this: HTMLElement) {
            return 48 * Math.max(options().indexOf(this), 0);
          },
        },
      });
      try {
        await open(name);

        const at = options().findIndex((option) => option.textContent!.trim() === current);
        expect(at).toBeGreaterThan(0);
        expect(document.querySelector('.mat-mdc-select-panel')!.scrollTop).toBe(48 * at);
      } finally {
        // jsdom has neither of its own.
        delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
        delete (HTMLElement.prototype as { offsetTop?: number }).offsetTop;
      }
    });

    it.each(['Escape', 'Enter', 'Tab'])(
      'sends nothing when %s closes a list on an option that is not the first',
      async (key) => {
        for (const name of ['Editar categoria de December pay', 'Editar conta de Lunch']) {
          await open(name);
          await press(key);
          // Tab goes on to the next cell, which is left as it was.
          if (editor()) {
            await press('Escape');
          }
          expect(editor()).toBeNull();
        }
        // verify() in afterEach fails on any request.
      },
    );

    it.each(['Escape', 'Enter'])('sends nothing when a list closes by %s alone', async (key) => {
      await open('Editar categoria de Lunch');

      await press(key);

      expect(editor()).toBeNull();
      expect(document.activeElement).toBe(button('Editar categoria de Lunch'));
    });

    it('sends one change at a time, each with the one before', async () => {
      await open('Editar descrição de Lunch');
      write('Dinner');
      await press('Tab');
      write('02/12/2026');
      await press('Enter');

      const first = expectPut();
      expect(cells(2).slice(0, 2)).toEqual(['Dinner', 'qua, 2 dez']);
      api.expectNone({ method: 'PUT', url: '/api/v1/transactions/t2' });
      await answer(first, [pay, { ...lunch, description: 'Dinner' }]);
      // Still shown, over what the first answer brought.
      expect(cells(2)[1]).toBe('qua, 2 dez');

      const second = expectPut();
      expect(second.request.body).toEqual({
        ...sent,
        description: 'Dinner',
        transactionDate: '2026-12-02',
      });
      await answer(second, [
        pay,
        { ...lunch, description: 'Dinner', transactionDate: '2026-12-02' },
      ]);
    });

    it('puts the row back and says what was not saved, and why', async () => {
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      await open('Editar descrição de Lunch');
      write('Dinner');
      await press('Tab');
      write('02/12/2026');
      await press('Enter');

      expectPut().flush(null, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();

      expect(notice).toHaveBeenLastCalledWith(
        '“Dinner” não foi salvo em Lunch. O lançamento não foi salvo. Confira os dados e tente de novo.',
        'Fechar',
      );
      expect(cells(2)[0]).toBe('Lunch');
      // The next one goes without what failed.
      const second = expectPut();
      expect(second.request.body).toEqual({ ...sent, transactionDate: '2026-12-02' });
      await answer(second, [pay, { ...lunch, transactionDate: '2026-12-02' }]);
    });

    it('does not hold one row for another', async () => {
      await open('Editar valor de Lunch');
      write('20');
      await press('Enter');
      await open('Editar valor de December pay');
      write('30');
      await press('Enter');

      const first = expectPut('t2');
      const second = expectPut('t1');

      await answer(second, [{ ...pay, amount: 30 }]);
      await answer(first, [{ ...lunch, amount: 20 }]);
      expect(fixture.nativeElement.textContent).toContain('+ 30,00');
      expect(fixture.nativeElement.textContent).toContain('20,00');
    });

    it('sends the notes along, which no cell shows', async () => {
      const noted = { ...lunch, notes: 'With Bia' };
      TestBed.inject(TransactionService).create(noted).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(noted);
      expectMonth().flush(pageOf([pay, noted]));
      await fixture.whenStable();

      await open('Editar descrição de Lunch');
      write('Dinner');
      await press('Tab');
      write('02/12/2026');
      await press('Enter');

      const first = expectPut();
      expect(first.request.body.notes).toBe('With Bia');
      await answer(first, [{ ...noted, description: 'Dinner' }]);
      expect(expectPut().request.body.notes).toBe('With Bia');
    });

    it('moves the row only once none of its cells is open', async () => {
      const first = (): string => cells(1)[0];
      await open('Editar data de Lunch');
      write('30/12/2026');
      await press('Tab');

      // Ahead of today now, and still where it was.
      expect(first()).toBe('December pay');
      expect(fixture.nativeElement.textContent).not.toContain('Ainda a lápis');
      await answer(expectPut(), [{ ...lunch, transactionDate: '2026-12-30' }]);
      expect(first()).toBe('December pay');

      await press('Escape');
      expect(fixture.nativeElement.textContent).toContain('Ainda a lápis');
      expect(first()).toBe('Lunch');
    });

    it('gives the focus that left the row back to it, in the other card', async () => {
      await open('Editar data de Lunch');
      write('30/12/2026');
      fixture.nativeElement.querySelector('button[aria-label="Excluir Lunch"]').focus();
      await fixture.whenStable();

      expect(fixture.nativeElement.textContent).toContain('Ainda a lápis');
      expect(document.activeElement).toBe(button('Excluir Lunch'));
      expectPut();
    });

    it('keeps a row of another month, or out of the search, while a cell is open', async () => {
      fixture.componentInstance.search.set('lunch');
      await open('Editar descrição de Lunch');
      write('Dinner');
      await press('Tab');
      write('02/01/2027');
      await press('Tab');

      expect(label()).toBe('Conta de Dinner');
      const save = expectPut();
      await answer(save, [{ ...lunch, description: 'Dinner' }]);
      expectPut().flush({ ...lunch, description: 'Dinner', transactionDate: '2027-01-02' });
      await fixture.whenStable();
      expect(label()).toBe('Conta de Dinner');

      await press('Escape');
      expect(button('Editar conta de Dinner')).toBeNull();
      fixture.componentInstance.search.set('');
      await fixture.whenStable();
      expect(button('Editar conta de Dinner')).toBeNull();
      expect(button('Editar conta de December pay')).not.toBeNull();
    });

    it('asks again for a month that was on its way when a save was answered', async () => {
      await open('Editar valor de Lunch');
      write('20');
      await press('Enter');
      const save = expectPut();
      TestBed.inject(TransactionService).create(pay).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(pay);
      const stale = expectMonth();

      save.flush({ ...lunch, amount: 20 });
      await fixture.whenStable();

      expect(stale.cancelled).toBe(true);
      expectMonth().flush(pageOf([pay, { ...lunch, amount: 20 }]));
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('20,00');
    });

    it('saves the open cell on the click on another, which keeps the focus till then', async () => {
      await open('Editar descrição de Lunch');
      write('Dinner');
      const other = button('Editar valor de December pay');
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      other.dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
      other.click();
      await fixture.whenStable();

      expect(label()).toBe('Valor de December pay');
      expect(expectPut().request.body.description).toBe('Dinner');
    });

    const noticed = () => vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    const said = (notice: ReturnType<typeof noticed>): unknown[] =>
      notice.mock.calls.map(([message]) => message);
    // Presses the button of the last notice.
    const act = async (notice: ReturnType<typeof noticed>): Promise<void> => {
      (notice.mock.results.at(-1)!.value as MatSnackBarRef<unknown>).dismissWithAction();
      await fixture.whenStable();
    };

    it('says what was corrected, and "Desfazer" gives back only what that changed', async () => {
      const notice = noticed();
      await open('Editar descrição de December pay');
      write('Salary');
      await press('Tab');
      write('02/12/2026');
      await press('Enter');
      const first = expectPut('t1');
      expect(said(notice)).toEqual([]);

      await answer(first, [{ ...pay, description: 'Salary' }]);
      expect(notice).toHaveBeenLastCalledWith('Corrigido: Salary.', 'Desfazer', {
        duration: 10000,
      });
      // The date is still on its way.
      const second = expectPut('t1');
      await act(notice);
      await answer(second, [{ ...pay, description: 'Salary', transactionDate: '2026-12-02' }]);

      const undo = expectPut('t1');
      expect(undo.request.body).toMatchObject({
        description: 'December pay',
        transactionDate: '2026-12-02',
      });
      await answer(undo, [{ ...pay, transactionDate: '2026-12-02' }]);
      expect(notice).toHaveBeenLastCalledWith('Desfeito: December pay.', 'Fechar', {
        duration: 5000,
      });
    });

    it.each([
      ['02/11/2026', '2026-11-02', 'Corrigido: December pay, em novembro.'],
      ['02/01/2027', '2027-01-02', 'Corrigido: December pay, em janeiro de 2027.'],
    ])('names the month it went to with %s, and brings it back', async (written, date, message) => {
      const notice = noticed();
      await open('Editar data de December pay');
      write(written);
      await press('Enter');
      await answer(expectPut('t1'), [{ ...pay, transactionDate: date }]);
      expect(said(notice)).toEqual([message]);
      expect(button('Editar data de December pay')).toBeNull();

      // Also after the month is loaded again, without it.
      TestBed.inject(TransactionService).create(lunch).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(lunch);
      expectMonth().flush(pageOf([lunch]));
      await act(notice);

      const undo = expectPut('t1');
      expect(undo.request.body.transactionDate).toBe(pay.transactionDate);
      undo.flush(lunch);
      expectMonth().flush(pageOf([pay, lunch]));
      await fixture.whenStable();
    });

    it('says why it could not undo, and shows what is saved', async () => {
      const notice = noticed();
      await open('Editar valor de Lunch');
      write('20');
      await press('Enter');
      await answer(expectPut(), [{ ...lunch, amount: 20 }]);

      await act(notice);
      expectPut().flush(
        { detail: 'Account is inactive' },
        { status: 400, statusText: 'Bad Request' },
      );
      expectMonth().flush(pageOf([pay, { ...lunch, amount: 20 }]));
      receiveNames();
      await fixture.whenStable();

      expect(notice).toHaveBeenLastCalledWith(
        'Não deu para desfazer “Lunch”. Essa conta foi arquivada. Escolha outra.',
        'Fechar',
      );
      expect(cells(2)[4]).toBe('20,00');
    });

    it('keeps a failure on screen until closed, before saying what was saved', async () => {
      const notice = noticed();
      await open('Editar valor de Lunch');
      write('20');
      await press('Enter');
      await open('Editar valor de December pay');
      write('30');
      await press('Enter');

      expectPut('t2').flush(null, { status: 409, statusText: 'Conflict' });
      const failure = notice.mock.results[0].value as MatSnackBarRef<unknown>;
      await answer(expectPut('t1'), [{ ...pay, amount: 30 }]);
      expect(said(notice).length).toBe(1);

      failure.dismissWithAction();
      expect(notice).toHaveBeenLastCalledWith('Corrigido: December pay.', 'Desfazer', {
        duration: 10000,
      });
    });

    // A save that the server did not answer, which also has the month asked again.
    const lose = async (request: TestRequest, status = 0): Promise<void> => {
      request.flush(null, { status, statusText: 'Lost' });
      expectMonth().flush(pageOf([pay, lunch]));
      await fixture.whenStable();
    };
    const warning = (): string | undefined =>
      fixture.nativeElement.querySelector('.unsaved')?.textContent.replace(/\s+/g, ' ').trim();
    const sendAgain = async (description = 'Lunch'): Promise<void> => {
      button(`Tentar de novo salvar ${description}`).click();
      await fixture.whenStable();
    };
    const correct = async (cell: string, text: string): Promise<void> => {
      await open(cell);
      write(text);
      await press('Enter');
    };

    it.each([0, 500, 503])('keeps in the row what was not saved on a %s', async (status) => {
      const notice = noticed();
      await correct('Editar valor de Lunch', '99');

      await lose(expectPut(), status);

      expect(cells(2)[4]).toBe('99,00');
      expect(warning()).toBe('Ainda não foi salvo. Tentar de novo');
      // The row says it.
      expect(said(notice)).toEqual([]);
    });

    it('sends the row as it is on "Tentar de novo", and gives all of it back', async () => {
      const notice = noticed();
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());
      // One more while the first waits: it takes that one along.
      await correct('Editar descrição de Lunch', 'Dinner');
      const second = expectPut();
      expect(second.request.body).toMatchObject({ amount: 99, description: 'Dinner' });
      await lose(second);

      await sendAgain('Dinner');
      expect(warning()).toBeUndefined();
      expect(document.activeElement).toBe(button('Editar descrição de Dinner'));
      const again = expectPut();
      expect(again.request.body).toMatchObject({ amount: 99, description: 'Dinner', notes: null });
      await answer(again, [{ ...lunch, amount: 99, description: 'Dinner' }]);

      expect(warning()).toBeUndefined();
      expect(notice).toHaveBeenLastCalledWith('Salvo: Dinner, em janeiro.', 'Desfazer', {
        duration: 10000,
      });
      await act(notice);
      const undo = expectPut();
      expect(undo.request.body).toMatchObject({ amount: 10.5, description: 'Lunch' });
      await answer(undo, [lunch]);
    });

    it('warns again when sent again in vain', async () => {
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());

      await sendAgain();
      await lose(expectPut(), 502);

      expect(warning()).toBe('Ainda não foi salvo. Tentar de novo');
      expect(cells(2)[4]).toBe('99,00');
      await sendAgain();
      await answer(expectPut(), [{ ...lunch, amount: 99 }]);
      expect(warning()).toBeUndefined();
    });

    it('gives up, saying what was written, when sent again and refused', async () => {
      const notice = noticed();
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());

      await sendAgain();
      expectPut().flush(null, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();

      expect(cells(2)[4]).toBe('10,50');
      expect(warning()).toBeUndefined();
      expect(notice).toHaveBeenLastCalledWith(
        'Não foi salvo em Lunch: “99”. O lançamento não foi salvo. Confira os dados e tente de novo.',
        'Fechar',
      );
    });

    // A save refused for good, and what is asked again after it.
    const refuse = async (request: TestRequest, status: number, detail: string): Promise<void> => {
      request.flush({ detail }, { status, statusText: 'Refused' });
      // On a 404 the month is asked twice, the second taking the place of the first.
      const months = api.match((asked) => asked.url === '/api/v1/transactions');
      months
        .filter((month) => !month.cancelled)
        .forEach((month) => month.flush(pageOf([pay, lunch])));
      if (detail !== 'Transaction not found') {
        receiveNames();
      }
      await fixture.whenStable();
    };

    it.each([
      [409, 'Account is inactive', 'Essa conta foi arquivada. Escolha outra.'],
      [404, 'Account not found', 'Essa conta não existe mais. Escolha outra.'],
    ])('puts the row back on a %s "%s", and says why', async (status, detail, reason) => {
      const notice = noticed();
      await open('Editar conta de Lunch');
      option('Wallet').click();
      await fixture.whenStable();

      await refuse(expectPut(), status, detail);

      expect(cells(2)[2]).toBe('Old bank');
      expect(warning()).toBeUndefined();
      expect(said(notice)).toEqual([`“Wallet” não foi salvo em Lunch. ${reason}`]);
    });

    it.each([
      [409, 'Category is inactive', 'Essa categoria foi arquivada. Escolha outra.'],
      [404, 'Category not found', 'Essa categoria não existe mais. Escolha outra.'],
    ])('puts the row back on a %s "%s", sent again', async (status, detail, reason) => {
      const notice = noticed();
      await open('Editar categoria de Lunch');
      option('Salary').click();
      await fixture.whenStable();
      await lose(expectPut());

      await sendAgain();
      await refuse(expectPut(), status, detail);

      expect(cells(2)[3]).toBe('Food');
      expect(warning()).toBeUndefined();
      expect(notice).toHaveBeenLastCalledWith(`Não foi salvo em Lunch. ${reason}`, 'Fechar');
    });

    it('keeps what went along with a refused account, to be sent again', async () => {
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());
      await open('Editar conta de Lunch');
      option('Wallet').click();
      await fixture.whenStable();

      await refuse(expectPut(), 409, 'Account is inactive');

      expect([cells(2)[2], cells(2)[4]]).toEqual(['Old bank', '99,00']);
      await sendAgain();
      const again = expectPut();
      expect(again.request.body).toMatchObject({ accountId: 'a2', amount: 99 });
      await answer(again, [{ ...lunch, amount: 99 }]);
    });

    it('still sends what was corrected after the refused one', async () => {
      await open('Editar conta de Lunch');
      option('Wallet').click();
      await fixture.whenStable();
      await correct('Editar valor de Lunch', '99');

      await refuse(expectPut(), 409, 'Account is inactive');

      const next = expectPut();
      expect(next.request.body).toMatchObject({ accountId: 'a2', amount: 99 });
      await answer(next, [{ ...lunch, amount: 99 }]);
    });

    it('takes out the row excluded meanwhile, and sends nothing more of it', async () => {
      const notice = noticed();
      await correct('Editar valor de Lunch', '99');
      await correct('Editar descrição de Lunch', 'Dinner');
      await open('Editar data de Dinner');

      await refuse(expectPut(), 404, 'Transaction not found');

      expect(editor()).toBeNull();
      expect(button('Editar valor de Dinner')).toBeNull();
      expect(said(notice)).toEqual([
        '“99” não foi salvo em Lunch. Esse lançamento foi excluído. Volte para os lançamentos.',
      ]);
    });

    const totals = (): string => fixture.nativeElement.querySelector('.totals').textContent;

    it('counts in the totals only what was saved', async () => {
      // December pay, the only one in the totals, is 1.234,50.
      await correct('Editar valor de December pay', '2000');
      const request = expectPut('t1');
      expect(cells(1)[4]).toBe('+ 2.000,00');
      expect(totals()).toContain('1.234,50');

      await answer(request, [{ ...pay, amount: 2000 }]);
      expect(totals()).toContain('2.000,00');

      await correct('Editar valor de December pay', '3000');
      await lose(expectPut('t1'));
      expect(totals()).not.toContain('3.000,00');
    });

    it('keeps listed what was not saved, whatever its month and the search', async () => {
      await correct('Editar data de December pay', '02/11/2026');
      await lose(expectPut('t1'));

      fixture.componentInstance.search.set('lunch');
      await fixture.whenStable();

      expect(button('Editar data de December pay')).not.toBeNull();
      expect(warning()).toBe('Ainda não foi salvo. Tentar de novo');
      // Still of this month, for the API.
      expect(totals()).toContain('1.234,50');
    });

    it('takes out of the totals what was saved in another month', async () => {
      await correct('Editar data de December pay', '02/11/2026');
      await answer(expectPut('t1'), [{ ...pay, transactionDate: '2026-11-02' }]);

      expect(totals()).not.toContain('1.234,50');
    });

    it('still has it on coming back to the page', async () => {
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());

      fixture.destroy();
      fixture = TestBed.createComponent(TransactionsPage);
      document.body.append(fixture.nativeElement);
      await receiveMonth([pay, lunch]);

      expect(cells(2)[4]).toBe('99,00');
      expect(warning()).toBe('Ainda não foi salvo. Tentar de novo');
    });

    const previousMonth = async (): Promise<void> => {
      fixture.nativeElement.querySelector('button[aria-label="Mês anterior"]').click();
      await fixture.whenStable();
      expectMonth('2026-11-01', '2026-11-30').flush(pageOf([]));
      await fixture.whenStable();
    };

    const noteButton = (): HTMLButtonElement =>
      fixture.nativeElement.querySelector('tbody tr:nth-child(2) .row-action:not(.lixo)');
    const withNotes = async (notes: string): Promise<void> => {
      TestBed.inject(TransactionService).create(pay).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(pay);
      expectMonth().flush(pageOf([pay, { ...lunch, notes }]));
      await fixture.whenStable();
    };

    it('says in its button whether a row has notes, and shows it all the time then', async () => {
      expect(noteButton().getAttribute('aria-label')).toBe('Adicionar observação a Lunch');
      expect(noteButton().classList).not.toContain('filled');

      await withNotes('With Bia');

      expect(noteButton().getAttribute('aria-label')).toBe('Editar observação de Lunch');
      expect(noteButton().classList).toContain('filled');
    });

    it('writes notes below the description, which Enter saves', async () => {
      await open('Adicionar observação a Lunch');

      expect(editor().tagName).toBe('TEXTAREA');
      expect(editor().getAttribute('maxlength')).toBe('500');
      expect(editor().closest('td')!.textContent).toContain('Lunch');
      expect(document.activeElement).toBe(editor());
      write('With Bia\nand Ana');
      expect((await press('Enter', true)).defaultPrevented).toBe(false);
      expect(editor()).not.toBeNull();

      await press('Enter');

      expect(editor()).toBeNull();
      expect(document.activeElement).toBe(noteButton());
      const request = expectPut();
      expect(request.request.body.notes).toBe('With Bia\nand Ana');
      await answer(request, [{ ...lunch, notes: 'With Bia\nand Ana' }]);
    });

    it('cancels the notes with Esc', async () => {
      await open('Adicionar observação a Lunch');
      write('Never mind');

      await press('Escape');

      expect(editor()).toBeNull();
      expect(document.activeElement).toBe(noteButton());
    });

    it('keeps the line breaks there are, sending nothing when unchanged', async () => {
      await withNotes('One\r\nTwo\n\nThree');

      await open('Editar observação de Lunch');
      expect(editor().value).toBe('One\nTwo\n\nThree');
      expect(editor().selectionStart).toBe(editor().value.length);
      await press('Enter');
    });

    it('saves the notes on a click outside, and empties them with nothing', async () => {
      await withNotes('With Bia');
      await open('Editar observação de Lunch');
      write('  ');

      await clickOutside();

      expect(expectPut().request.body.notes).toBeNull();
    });

    const allTotals = (): string[] =>
      [...fixture.nativeElement.querySelectorAll('.totals dd')].map((total) =>
        (total as HTMLElement).textContent!.replace(/\s+/g, ' ').trim(),
      );

    it('leaves Entrou, Gastou and Sobrou alone through a failure, until sent again', async () => {
      const before = allTotals();
      expect(before.length).toBe(3);
      await correct('Editar valor de December pay', '2000');
      await lose(expectPut('t1'), 500);

      expect(allTotals()).toEqual(before);

      await sendAgain('December pay');
      expect(allTotals()).toEqual(before);
      await answer(expectPut('t1'), [{ ...pay, amount: 2000 }]);
      expect(allTotals()[0]).toContain('2.000,00');
    });

    describe('with the values hidden', () => {
      beforeEach(async () => {
        TestBed.inject(HiddenValues).toggle();
        await fixture.whenStable();
      });
      afterEach(() => localStorage.clear());

      // No notice, nor the warning of a row, may show money.
      const expectNoMoney = (notice: ReturnType<typeof noticed>): void => {
        const shown = [...said(notice), warning() ?? ''].join(' ');
        expect(shown).not.toMatch(/R\$\s*\d|\d,\d\d|(?<![\d/])(99|777)(?![\d/])/);
      };

      it('says a refused amount without it', async () => {
        const notice = noticed();
        await correct('Editar valor de Lunch', '99');

        expectPut().flush(null, { status: 409, statusText: 'Conflict' });
        await fixture.whenStable();

        expect(said(notice)[0]).toContain('“••••” não foi salvo em Lunch.');
        expectNoMoney(notice);
      });

      it('says it without it through a failure, a new try refused, and "Desfazer"', async () => {
        const notice = noticed();
        await correct('Editar valor de Lunch', '99');
        await lose(expectPut());
        await sendAgain();
        expectPut().flush(null, { status: 409, statusText: 'Conflict' });
        await fixture.whenStable();
        expect(said(notice).at(-1)).toContain('Não foi salvo em Lunch: “••••”.');

        (notice.mock.results.at(-1)!.value as MatSnackBarRef<unknown>).dismissWithAction();
        await correct('Editar valor de Lunch', '777');
        await answer(expectPut(), [{ ...lunch, amount: 777 }]);
        await act(notice);
        await answer(expectPut(), [lunch]);

        expectNoMoney(notice);
      });

      it('says it without it once the page is left', async () => {
        const notice = noticed();
        await correct('Editar valor de Lunch', '99');
        const request = expectPut();

        fixture.destroy();
        request.flush(null, { status: 0, statusText: 'Offline' });

        expect(said(notice)[0]).toContain('“••••” não foi salvo em Lunch.');
        expectNoMoney(notice);
      });
    });

    it('warns of what was not saved on leaving the page', async () => {
      await correct('Editar descrição de Lunch', 'Dinner');
      await lose(expectPut());
      const notice = noticed();

      fixture.destroy();

      expect(notice.mock.calls).toEqual([['A correção de Dinner não foi salva.', 'Fechar']]);
    });

    it('says how many were not saved on changing month, and only once', async () => {
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());
      await correct('Editar valor de December pay', '2000');
      await lose(expectPut('t1'));
      const notice = noticed();

      await previousMonth();
      fixture.destroy();

      expect(said(notice)).toEqual(['2 correções não foram salvas.']);
    });

    it('warns of nothing when all is saved, or only the search changes', async () => {
      await correct('Editar valor de Lunch', '99');
      await lose(expectPut());
      const notice = noticed();
      fixture.componentInstance.setSearch('lunch');
      await fixture.whenStable();
      expect(said(notice)).toEqual([]);

      await sendAgain();
      await answer(expectPut(), [{ ...lunch, amount: 99 }]);
      notice.mockClear();
      fixture.destroy();

      expect(said(notice)).toEqual([]);
    });

    it('says it in a notice when the page is no longer there', async () => {
      const notice = noticed();
      await open('Editar valor de Lunch');
      write('99');
      await press('Enter');
      const request = expectPut();

      fixture.destroy();
      request.flush(null, { status: 0, statusText: 'Offline' });

      expect(said(notice)).toEqual([
        '“99” não foi salvo em Lunch. Não foi possível falar com o serviço. Tente de novo daqui a pouco.',
      ]);
    });

    it('keeps the focus in the open cell when a reload moves its row', async () => {
      const input = await open('Editar descrição de Lunch');
      write('Half writ');

      TestBed.inject(TransactionService).create(pay).subscribe();
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' }).flush(pay);
      expectMonth().flush(pageOf([lunch, pay]));
      await fixture.whenStable();

      expect(editor()).toBe(input);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe('Half writ');
      await press('Escape');
    });

    it('still sends after the page is left', async () => {
      await open('Editar descrição de Lunch');
      write('Dinner');
      await press('Tab');
      write('02/01/2026');
      await press('Enter');
      const first = expectPut();

      fixture.destroy();
      first.flush({ ...lunch, description: 'Dinner' });

      expectPut().flush(lunch);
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

  it('ends each row with a trash can, and has no button to add above the field', async () => {
    await receiveMonth([pay, lunch]);

    const actions = [...fixture.nativeElement.querySelectorAll('tbody .actions')].map(
      (cell) => (cell as HTMLElement).querySelectorAll('a, button').length,
    );
    expect(actions).toEqual([2, 2]);
    expect(
      fixture.nativeElement.querySelector('button[aria-label="Excluir Lunch"] app-icon'),
    ).not.toBeNull();
    // Said only to a screen reader.
    const heading = fixture.nativeElement.querySelector('th:last-child .visually-hidden');
    expect(heading.textContent).toBe('Ações');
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

    it('keeps the value out of the name of its cell', async () => {
      await receiveMonth([pay, lunch]);

      for (const description of ['December pay', 'Lunch']) {
        const label = `Editar valor de ${description}`;
        expect(readAloud(cellButton(fixture.nativeElement, label)!)).toBe(
          `${label}: valor escondido`,
        );
      }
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

    it('has the category too, to be changed there', async () => {
      await receiveMonth(month);
      const [aheadSheet, happenedSheet] = [...fixture.nativeElement.querySelectorAll('table')].map(
        (table) =>
          [...(table as HTMLElement).querySelectorAll('th')].map((name) =>
            name.textContent!.trim(),
          ),
      );
      expect(aheadSheet).toEqual(happenedSheet);
      expect(aheadSheet).toContain('Categoria');

      // Tab goes from the account to it, as in what happened.
      cellButton(fixture.nativeElement, 'Editar conta de Rent')!.click();
      await fixture.whenStable();
      fixture.nativeElement
        .querySelector('.edita')
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', keyCode: 9, bubbles: true }));
      await fixture.whenStable();

      expect(fixture.nativeElement.querySelector('.edita').getAttribute('aria-label')).toBe(
        'Categoria de Rent',
      );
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

    it('is one button, the whole row, that opens a dialog', async () => {
      await receiveMonth([pay, lunch]);

      const row = items()[1].firstElementChild as HTMLElement;
      expect(row.tagName).toBe('BUTTON');
      expect(row.getAttribute('aria-haspopup')).toBe('dialog');
      // Everything the row shows is inside the button.
      expect(items()[1].children.length).toBe(1);
    });

    describe('with a row tapped', () => {
      const coffee: Transaction = {
        ...lunch,
        id: 't3',
        accountId: 'a1',
        categoryId: 'c3',
        description: 'Coffee',
      };
      const sheet = (): HTMLElement | null => document.querySelector('app-entry-sheet');
      const tap = async (row: number): Promise<void> => {
        (items()[row].firstElementChild as HTMLElement).click();
        api.expectOne('/api/v1/accounts').flush([wallet, oldBank]);
        api.expectOne('/api/v1/categories').flush([food, otherExpense, salary]);
        api.expectOne('/api/v1/transactions?page=0&size=100').flush(pageOf([]));
        await fixture.whenStable();
      };
      const remove = async (): Promise<void> => {
        sheet()!.querySelector<HTMLElement>('.remove')!.click();
        await fixture.whenStable();
      };

      afterEach(async () => {
        TestBed.inject(MatDialog).closeAll();
        await vi.waitFor(() => expect(sheet()).toBeNull());
      });

      it('deletes at once from the sheet, and takes the focus to the next row', async () => {
        await receiveMonth([pay, coffee, lunch]);
        const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        await tap(1);
        expect(sheet()!.querySelector('h2')!.textContent!.trim()).toBe('Corrigir Coffee');

        await remove();

        await vi.waitFor(() => expect(sheet()).toBeNull());
        expect(text()).not.toContain('Coffee');
        expect(document.activeElement?.textContent).toContain('Lunch');
        api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t3' }).flush(null);
        expect(notice).toHaveBeenLastCalledWith('Excluído: Coffee.', 'Desfazer', {
          duration: 10000,
        });
        expectMonth().flush(pageOf([pay, lunch]));
      });

      const answer = async (label: 'Excluir' | 'Cancelar'): Promise<void> => {
        const dialog = document.querySelector('app-delete-transaction-dialog')!;
        [...dialog.querySelectorAll('button')]
          .find((button) => button.textContent!.trim() === label)!
          .click();
        await vi.waitFor(() =>
          expect(document.querySelector('app-delete-transaction-dialog')).toBeNull(),
        );
        await fixture.whenStable();
      };

      it('writes it again on "Desfazer", with its notes, and leaves the draft alone', async () => {
        const service = TestBed.inject(TransactionService);
        const draft = { userId: undefined, cents: 500 };
        service.draft.set(draft);
        await receiveMonth([pay, { ...coffee, notes: 'With Bia\nand Ana' }]);
        const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        await tap(1);
        await remove();
        await vi.waitFor(() => expect(sheet()).toBeNull());
        api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t3' }).flush(null);
        expectMonth().flush(pageOf([pay]));

        (notice.mock.results.at(-1)!.value as MatSnackBarRef<unknown>).dismissWithAction();

        const post = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
        expect(post.request.body).toEqual({
          accountId: 'a1',
          categoryId: 'c3',
          description: 'Coffee',
          amount: 10.5,
          transactionDate: '2026-01-01',
          notes: 'With Bia\nand Ana',
        });
        post.flush({ ...coffee, id: 't4' });
        expectMonth().flush(pageOf([pay, { ...coffee, id: 't4' }]));
        expect(service.draft()).toBe(draft);
      });

      it('brings the row back when the deletion from the sheet fails', async () => {
        await receiveMonth([pay, coffee]);
        const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        await tap(1);
        await remove();
        await vi.waitFor(() => expect(sheet()).toBeNull());

        api
          .expectOne({ method: 'DELETE', url: '/api/v1/transactions/t3' })
          .flush(null, { status: 500, statusText: 'Error' });
        await fixture.whenStable();

        expect(text()).toContain('Coffee');
        expect(notice).toHaveBeenLastCalledWith(
          'O lançamento não foi excluído. Tente de novo.',
          'Fechar',
          { duration: 5000 },
        );
        // A 5xx may have changed the balance, so the month is asked again.
        expectMonth().flush(pageOf([pay, coffee]));
      });

      it('asks over the sheet with an archived account, and keeps it on "Cancelar"', async () => {
        await receiveMonth([pay, lunch]);
        await tap(1);

        await remove();
        await answer('Cancelar');

        expect(sheet()).not.toBeNull();
        api.expectNone((request) => request.method === 'DELETE');

        await remove();
        await answer('Excluir');

        await vi.waitFor(() => expect(sheet()).toBeNull());
        api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t2' });
      });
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
      ...fixture.nativeElement.querySelectorAll('tbody .lixo'),
    ];
    const remove1 = async (row: number): Promise<void> => {
      deleteButtons()[row].click();
      await fixture.whenStable();
    };
    // Both active, which "Desfazer" can write again. Lunch has neither.
    const coffee: Transaction = {
      ...lunch,
      id: 't3',
      accountId: 'a1',
      categoryId: 'c3',
      description: 'Coffee',
      notes: 'With Bia',
    };
    const noticed = () => vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    const act = async (notice: ReturnType<typeof noticed>): Promise<void> => {
      (notice.mock.results.at(-1)!.value as MatSnackBarRef<unknown>).dismissWithAction();
      await fixture.whenStable();
    };
    const expectPost = (): TestRequest =>
      api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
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
    // Lunch has both archived.
    it.each([
      ['account', { accountId: 'a2', categoryId: 'c3' }],
      ['category', { accountId: 'a1', categoryId: 'c2' }],
    ])('asks first with an archived %s, and offers no "Desfazer"', async (_, used) => {
      await receiveMonth([pay, { ...lunch, ...used }]);
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await remove(expectDelete('t2'));

      expect(notice.mock.calls).toEqual([['Excluído: Lunch.', 'Fechar', { duration: 5000 }]]);
      expectMonth().flush(pageOf([pay]));
    });
    const fail = async (request: TestRequest, status: number): Promise<void> => {
      request.flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();
    };
    const remove = async (request: TestRequest): Promise<void> => {
      request.flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
    };

    it('asks first for a row of an archived account or category', async () => {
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

    it('deletes at once, and takes the focus to the trash can of the next row', async () => {
      await receiveMonth([pay, coffee, lunch]);
      const notice = noticed();

      await remove1(1);

      expect(dialog()).toBeNull();
      expect(text()).not.toContain('Coffee');
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Excluir Lunch');
      // Said once it is done.
      expect(notice).not.toHaveBeenCalled();
      await remove(expectDelete('t3'));
      expect(notice).toHaveBeenLastCalledWith('Excluído: Coffee.', 'Desfazer', { duration: 10000 });
      expectMonth().flush(pageOf([pay, lunch]));
    });

    it('goes back to the row before when the last one is deleted', async () => {
      await receiveMonth([pay, coffee]);

      await remove1(1);

      expect(document.activeElement?.getAttribute('aria-label')).toBe('Excluir December pay');
      expectDelete('t3');
    });

    it('deletes one row only on a double click or on a key held down', async () => {
      await receiveMonth([pay, coffee]);

      deleteButtons()[0].dispatchEvent(new MouseEvent('click', { detail: 2, bubbles: true }));
      const held = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true });
      deleteButtons()[0].dispatchEvent(held);

      expect(held.defaultPrevented).toBe(true);
      const once = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      deleteButtons()[0].dispatchEvent(once);
      // Left to click the button.
      expect(once.defaultPrevented).toBe(false);
      api.expectNone((request) => request.method === 'DELETE');
    });

    it('writes the deleted one again on "Desfazer", with its notes, and makes it stand out', async () => {
      await receiveMonth([pay, coffee]);
      const notice = noticed();
      await remove1(1);
      await remove(expectDelete('t3'));
      expectMonth().flush(pageOf([pay]));
      await fixture.whenStable();

      await act(notice);

      const post = expectPost();
      expect(post.request.body).toEqual({
        accountId: 'a1',
        categoryId: 'c3',
        description: 'Coffee',
        amount: 10.5,
        transactionDate: '2026-01-01',
        notes: 'With Bia',
      });
      post.flush({ ...coffee, id: 't4' });
      expectMonth().flush(pageOf([pay, { ...coffee, id: 't4' }]));
      await fixture.whenStable();
      expect(notice).toHaveBeenLastCalledWith('Desfeito: Coffee.', 'Fechar', { duration: 5000 });
      expect(fixture.nativeElement.querySelector('tr.fresh').textContent).toContain('Coffee');
    });

    it('writes the notes again with their line breaks on "Desfazer"', async () => {
      const notes = 'With Bia\r\n\nand Ana';
      await receiveMonth([pay, { ...coffee, notes }]);
      const notice = noticed();
      await remove1(1);
      await remove(expectDelete('t3'));
      expectMonth().flush(pageOf([pay]));

      await act(notice);

      expect(expectPost().request.body.notes).toBe(notes);
    });

    it('keeps what could not be written again, out of any notice that another would replace', async () => {
      await receiveMonth([pay, coffee]);
      const notice = noticed();
      await remove1(1);
      await remove(expectDelete('t3'));
      expectMonth().flush(pageOf([pay]));
      await act(notice);

      await fail(expectPost(), 409);

      const kept = TestBed.inject(TransactionService).unrestored();
      expect(kept.map(({ data, sending }) => [data.notes, sending])).toEqual([['With Bia', false]]);
    });

    it('deletes after what was being saved in the row', async () => {
      await receiveMonth([pay, coffee]);
      cellButton(fixture.nativeElement, 'Editar valor de Coffee')!.click();
      await fixture.whenStable();
      const input: HTMLInputElement = fixture.nativeElement.querySelector('.edita');
      input.value = '20';
      input.blur();
      await fixture.whenStable();

      await remove1(1);
      api.expectNone((request) => request.method === 'DELETE');
      api.expectOne({ method: 'PUT' }).flush({ ...coffee, amount: 20 });

      await remove(expectDelete('t3'));
      expectMonth().flush(pageOf([pay]));
    });

    it('takes the row out before the answer, and reloads after it', async () => {
      await receiveMonth([pay, coffee]);

      await remove1(1);
      expect(deleteButtons().length).toBe(1);
      await remove(expectDelete('t3'));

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

    it.each([0, 409, 500])('warns and brings the row back on a %s', async (status) => {
      await receiveMonth([pay, lunch]);
      const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await confirmDelete(1);
      await fail(expectDelete('t2'), status);

      expect(open).toHaveBeenCalledWith('O lançamento não foi excluído. Tente de novo.', 'Fechar', {
        duration: 5000,
      });
      expect(cells(2)).toContain('Lunch');
      expect(deleteButtons().length).toBe(2);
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
      await remove1(0);
      const request = expectDelete('t1');

      fixture.destroy();

      expect(request.cancelled).toBe(false);
      request.flush(null, { status: 204, statusText: 'No Content' });
    });
  });
});
