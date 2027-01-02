import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { openEntrySheet } from './entry-sheet.component';
import { TransactionService } from './transaction.service';

describe('EntrySheetComponent', () => {
  let api: HttpTestingController;

  const account = (id: string, name: string) => ({ id, name, active: true });
  const bank = account('a1', 'Nubank');
  const wallet = account('a2', 'Carteira');
  const category = (id: string, name: string, type = 'EXPENSE') => ({
    id,
    name,
    type,
    active: true,
  });
  const categories = [
    category('c1', 'Alimentação'),
    category('c2', 'Lazer'),
    category('c3', 'Transporte'),
    category('c4', 'Freelance', 'INCOME'),
    category('c5', 'Salário', 'INCOME'),
  ];
  const past = (categoryId: string, accountId: string) => ({
    id: categoryId + accountId,
    categoryId,
    accountId,
  });
  // Transporte twice, on the Nubank; Alimentação once.
  const recent = [past('c1', 'a1'), past('c3', 'a1'), past('c3', 'a2'), past('c5', 'a1')];

  const stable = (): Promise<void> => TestBed.inject(ApplicationRef).whenStable();
  const sheet = (): HTMLElement => document.querySelector('app-entry-sheet')!;
  const sentence = (): string =>
    sheet().querySelector('.sentence')!.textContent!.replace(/\s+/g, ' ').trim();
  const options = (): string[] =>
    [...sheet().querySelectorAll('.option')].map((option) => option.textContent!.trim());
  const tap = async (label: string, within = ''): Promise<void> => {
    [...sheet().querySelectorAll<HTMLElement>(`${within} button`)]
      .find(
        (button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === label,
      )!
      .click();
    await stable();
  };
  const part = async (index: number): Promise<void> => {
    sheet().querySelectorAll<HTMLElement>('.sentence button')[index].click();
    await stable();
  };
  const digits = async (keys: string[]): Promise<void> => {
    for (const key of keys) {
      await tap(key, '.keys');
    }
  };
  const save = (): HTMLButtonElement => sheet().querySelector('.bottom button')!;
  const expectSave = () => api.expectOne({ method: 'POST', url: '/api/v1/transactions' });

  const open = async (accounts = [wallet, bank], past: object[] = recent): Promise<void> => {
    openEntrySheet(TestBed.inject(Injector));
    api.expectOne('/api/v1/accounts').flush(accounts);
    api.expectOne('/api/v1/categories').flush(categories);
    api
      .expectOne('/api/v1/transactions?page=0&size=100')
      .flush({ items: past, page: 0, size: 100, totalElements: past.length, totalPages: 1 });
    await stable();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(MatSnackBar).dismiss();
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('starts with the most used category and account, and the value typed in cents', async () => {
    await open();

    expect(sentence()).toBe('Gastei R$ 0,00 com transporte hoje no Nubank');
    expect(options()).toEqual(['Transporte', 'Alimentação', 'Lazer']);
    expect(save().disabled).toBe(true);

    await digits(['8', '7', '4', '00', 'Apagar']);
    expect(sentence()).toContain('R$ 87,40');
    expect(save().disabled).toBe(false);
  });

  it('takes the value by the cents, says it whole, and has keys big enough to tap', async () => {
    await open();
    const value = sheet().querySelector('.amount')!;

    await digits(['8', '7', '4', '0']);

    expect(value.textContent!.trim()).toBe('R$\u00a087,40');
    expect(value.getAttribute('aria-live')).toBe('polite');
    expect(value.getAttribute('aria-atomic')).toBe('true');
    // jsdom lays nothing out, so what can be checked is the rule. Across, three share the phone.
    const keys = [...sheet().querySelectorAll('.keys button')];
    expect(keys.length).toBe(12);
    for (const key of keys) {
      expect(parseFloat(getComputedStyle(key).height)).toBeGreaterThanOrEqual(44);
    }
  });

  it('stops at the largest value it takes', async () => {
    await open();

    await digits(Array(12).fill('9'));

    expect(sentence()).toContain('R$ 99.999.999,99');
  });

  it('has the keys of the prototype, where zeros and "Apagar" on nothing leave nothing', async () => {
    await open();
    const keys = [...sheet().querySelectorAll('.keys button')];
    expect(keys.map((key) => key.textContent!.trim())).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '00',
      '0',
      '⌫',
    ]);

    await digits(['0', '00', 'Apagar']);
    expect(sentence()).toContain('R$ 0,00');
    expect(save().disabled).toBe(true);

    await digits(['5', '00']);
    expect(sentence()).toContain('R$ 5,00');
    await digits(['Apagar', 'Apagar', 'Apagar']);
    expect(sentence()).toContain('R$ 0,00');
    expect(save().disabled).toBe(true);
  });

  it('ignores a "00" that would pass the largest value, and still takes one digit', async () => {
    await open();
    await digits(Array(9).fill('9'));

    await digits(['00']);
    expect(sentence()).toContain('R$ 9.999.999,99');

    await digits(['9']);
    expect(sentence()).toContain('R$ 99.999.999,99');
  });

  it('swaps "Gastei" and "Recebi", and the categories with it', async () => {
    await open();

    await part(0);

    expect(sentence()).toBe('Recebi R$ 0,00 de salário hoje no Nubank');
    expect(options()).toEqual(['Salário', 'Freelance']);
    await part(0);
    expect(sentence()).toContain('Gastei');
    expect(sentence()).toContain('com transporte');
  });

  it('saves what was received, with the value, date and account chosen before the swap', async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await open();
    await digits(['5', '0', '00']);
    await part(2);
    await tap('Ontem', '.options');
    await part(3);
    await tap('Carteira', '.options');

    await part(0);

    expect(sentence()).toBe('Recebi R$ 50,00 de salário ontem na Carteira');
    expect(sheet().querySelector('.sentence button')!.getAttribute('aria-label')).toBe(
      'Recebi. Trocar para Gastei',
    );
    save().click();
    const request = expectSave();
    expect(request.request.body).toEqual({
      accountId: 'a2',
      categoryId: 'c5',
      description: 'Salário',
      amount: 50,
      transactionDate: '2026-12-14',
      notes: null,
    });
    request.flush({ id: 't9' });
    await vi.waitFor(() => expect(sheet()).toBeNull());
    expect(notice.mock.lastCall![0]).toBe('Anotado: Salário, + R$\u00a050,00.');
  });

  it('keeps the category picked after swapping there and back', async () => {
    await open();
    await tap('Lazer', '.options');

    await part(0);
    await part(0);

    expect(sentence()).toContain('com lazer');
  });

  it.each([
    ['Conta corrente', 'na'],
    ['Carteira', 'na'],
    ['Poupança', 'na'],
    ['reserva', 'na'],
    ['Caixa Econômica', 'na'],
    ['Nubank', 'no'],
    ['Caixinha', 'no'],
    ['Itaú conta', 'no'],
  ])('says before "%s": "%s"', async (name, at) => {
    await open([account('a1', name)]);

    expect(sentence()).toContain(`hoje ${at} ${name}`);
  });

  it('offers today, yesterday and another date', async () => {
    await open();
    await part(2);
    expect(options()).toEqual(['Hoje', 'Ontem', 'Outra data']);

    await tap('Ontem');
    expect(sentence()).toContain('ontem');

    const field = sheet().querySelector<HTMLInputElement>('input[type=date]')!;
    field.value = '2026-11-03';
    field.dispatchEvent(new Event('change'));
    await stable();
    expect(sentence()).toContain('em 3 de novembro no Nubank');

    // Emptied, or with the year half typed, it keeps the date.
    field.value = '';
    field.dispatchEvent(new Event('change'));
    await stable();
    expect(sentence()).toContain('em 3 de novembro');

    // Nor does it take a day before 1900, which would be in no month of the app.
    expect(field.min).toBe('1900-01-01');
    field.value = '1899-12-31';
    field.dispatchEvent(new Event('change'));
    await stable();
    expect(sentence()).toContain('em 3 de novembro');
  });

  it('asks what nothing tells', async () => {
    await open([wallet, bank], []);

    expect(sentence()).toBe('Gastei R$ 0,00 com qual categoria? hoje em qual conta?');
    await digits(['5']);
    expect(save().disabled).toBe(true);

    await tap('Lazer', '.options');
    await part(3);
    await tap('Carteira', '.options');
    expect(sentence()).toBe('Gastei R$ 0,05 com lazer hoje na Carteira');
    expect(save().disabled).toBe(false);
  });

  it('saves the sentence once, under the name of the category, and closes', async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await open();
    await digits(['8', '7', '4', '0']);
    await part(3);
    await tap('Carteira', '.options');

    save().click();
    save().click();

    const request = expectSave();
    expect(request.request.body).toEqual({
      accountId: 'a2',
      categoryId: 'c3',
      description: 'Transporte',
      amount: 87.4,
      transactionDate: '2026-12-15',
      notes: null,
    });
    request.flush({ id: 't9' });
    await vi.waitFor(() => expect(sheet()).toBeNull());
    expect(notice.mock.lastCall![0]).toBe('Anotado: Transporte, R$\u00a087,40.');
  });

  const what = (): HTMLInputElement => sheet().querySelector('input[aria-label^="O que foi"]')!;
  const describeIt = async (text: string): Promise<void> => {
    what().value = text;
    what().dispatchEvent(new Event('input'));
    await stable();
  };

  it('has the optional "O que foi?" between the sentence and the options, without the focus', async () => {
    await open();

    const order = [...sheet().children].map((child) => child.classList[0]);
    expect(order.indexOf('line')).toBeGreaterThan(order.indexOf('middle'));
    expect(order.indexOf('line')).toBeLessThan(order.indexOf('options'));
    expect(what().getAttribute('maxlength')).toBe('150');
    // Or the keyboard of the phone would cover the keys on opening.
    expect(document.activeElement).not.toBe(what());

    what().focus();
    what().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.activeElement).not.toBe(what());
  });

  it.each([
    ['  Padaria da esquina ', 'Padaria da esquina'],
    ['   ', 'Transporte'],
  ])('saves "%s" as "%s"', async (written, description) => {
    await open();
    await digits(['5']);
    await describeIt(written);

    save().click();

    const request = expectSave();
    expect(request.request.body).toMatchObject({ description });
    request.flush({ id: 't9' });
  });

  it('takes the category chosen in the end, when the description is written and erased', async () => {
    await open();
    await digits(['5']);
    await describeIt('Padaria');
    await describeIt('');
    await tap('Lazer', '.options');

    save().click();

    const request = expectSave();
    expect(request.request.body).toMatchObject({ categoryId: 'c2', description: 'Lazer' });
    request.flush({ id: 't9' });
  });

  it('deletes it with "Desfazer", after the sheet is gone', async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await open();
    await digits(['5']);
    save().click();
    expectSave().flush({ id: 't9' });
    await vi.waitFor(() => expect(sheet()).toBeNull());
    // What the list reads to mark the new row.
    expect(TestBed.inject(TransactionService).written()).toBe('t9');

    await vi.waitFor(() =>
      expect(document.querySelector('mat-snack-bar-container button')).not.toBeNull(),
    );
    document.querySelector<HTMLButtonElement>('mat-snack-bar-container button')!.click();

    api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t9' }).flush(null);
    expect(notice.mock.lastCall![0]).toBe('Desfeito: Transporte.');
  });

  it('takes no change while it saves, and drops the reason at the next one', async () => {
    await open();
    await digits(['5']);
    const still = () => [...sheet().querySelectorAll('[inert]')].map((item) => item.className);

    save().click();
    await stable();
    expect(still()).toEqual(['middle', 'options', 'keys']);
    expectSave().flush(null, { status: 500, statusText: 'Error' });
    await stable();

    expect(still()).toEqual([]);
    await part(0);
    expect(sheet().querySelector('.failure')).toBeNull();
  });

  it('stays open, with what was typed and the reason, when it is not saved', async () => {
    await open();
    await digits(['5']);

    save().click();
    await stable();
    expect(sheet().querySelector<HTMLButtonElement>('[aria-label=Fechar]')!.disabled).toBe(true);
    expectSave().flush(null, { status: 500, statusText: 'Error' });
    await stable();

    expect(sheet().querySelector('[role=alert]')!.textContent).toContain(
      'Não foi possível falar com o serviço.',
    );
    expect(sentence()).toContain('R$ 0,05');
    expect(save().disabled).toBe(false);
  });

  const draft = () => TestBed.inject(TransactionService).draft();
  const location = (): Location => TestBed.inject(Location);
  const closed = (): Promise<void> =>
    vi.waitFor(() => expect(document.querySelector('app-entry-sheet')).toBeNull());
  // Each of the ways out of the sheet.
  const leave = {
    '×': () => sheet().querySelector<HTMLElement>('[aria-label=Fechar]')!.click(),
    Esc: () =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      ),
    back: () => location().back(),
  };

  it.each(['×', 'Esc', 'back'] as const)(
    'brings back all that was filled in after "%s", and keeps the screen underneath',
    async (way) => {
      location().go('/before');
      location().go('/accounts');
      await open();
      await digits(['8', '7']);
      await describeIt('Padaria');
      await part(1);
      await tap('Alimentação', '.options');
      await part(2);
      await tap('Ontem', '.options');
      await part(3);
      await tap('Carteira', '.options');
      const filled = sentence();

      leave[way]();
      await closed();

      await vi.waitFor(() => expect(location().getState() ?? {}).not.toHaveProperty('sheet'));
      expect(location().path()).toBe('/accounts');
      await open();
      expect(sentence()).toBe(filled);
      expect(filled).toBe('Gastei R$ 0,87 com alimentação ontem na Carteira');
      expect(what().value).toBe('Padaria');
      // Only the step of the sheet was taken: the next "back" leaves it, and then the screen.
      location().back();
      await closed();
      location().back();
      expect(location().path()).toBe('/before');
    },
  );

  it('brings back "Recebi", and the category picked with it', async () => {
    await open();
    await part(0);
    await tap('Freelance', '.options');

    leave['×']();
    await closed();
    await open();

    expect(sentence()).toBe('Recebi R$ 0,00 de freelance hoje no Nubank');
  });

  it('does not show what another person left', async () => {
    TestBed.inject(TransactionService).draft.set({
      userId: 'someone else',
      cents: 500,
      description: 'Presente',
    });

    await open();

    expect(sentence()).toContain('R$ 0,00');
    expect(what().value).toBe('');
  });

  it('opens on the new day when no other one was chosen', async () => {
    await open();
    leave['×']();
    await closed();

    vi.setSystemTime(new Date(2026, 11, 16));
    await open();

    expect(sentence()).toContain('hoje');
  });

  it('forgets what was filled in once it is saved', async () => {
    await open();
    await digits(['5']);
    await describeIt('Padaria');

    save().click();
    expectSave().flush({ id: 't9' });
    await closed();

    expect(draft()).toBeNull();
    await open();
    expect(sentence()).toContain('R$ 0,00');
    expect(what().value).toBe('');
  });

  it('leaves no step of the history once saved: "back" then leaves the screen', async () => {
    location().go('/before');
    location().go('/accounts');
    await open();
    await digits(['5']);

    save().click();
    expectSave().flush({ id: 't9' });
    await closed();

    await vi.waitFor(() => expect(location().getState() ?? {}).not.toHaveProperty('sheet'));
    expect(location().path()).toBe('/accounts');
    location().back();
    expect(location().path()).toBe('/before');
  });

  it.each([
    ['saved', 201, null],
    ['not saved', 500, 5],
  ])('after "back" while saving, keeps it only if it was %s', async (_, status, cents) => {
    await open();
    await digits(['5']);
    save().click();
    const request = expectSave();

    location().back();
    await closed();
    expect(draft()).toBeNull();
    request.flush({ id: 't9' }, { status, statusText: 'Answer' });

    expect(draft()?.cents ?? null).toBe(cents);
  });

  it('offers to add an account when there is none in use', async () => {
    await open([]);

    expect(sheet().querySelector('a')!.getAttribute('href')).toBe(
      '/accounts/new?returnTo=%2Ftransactions%2Fnew',
    );
    expect(save().disabled).toBe(true);
  });

  describe('notes', () => {
    const field = () => sheet().querySelector<HTMLTextAreaElement>('textarea');
    const toggle = () => sheet().querySelector<HTMLButtonElement>('.noting')!;
    const swap = async (): Promise<void> => {
      toggle().click();
      await stable();
    };
    const write = async (value: string): Promise<void> => {
      field()!.value = value;
      field()!.dispatchEvent(new Event('input'));
      await stable();
    };

    it('takes the place of "O que foi?" and back, and the button says when there are some', async () => {
      await open();
      expect(field()).toBeNull();
      expect(toggle().getAttribute('aria-label')).toBe('Observação');

      await swap();
      expect(sheet().querySelector('input.what')).toBeNull();
      expect(toggle().getAttribute('aria-pressed')).toBe('true');
      expect(field()!.getAttribute('maxlength')).toBe('500');
      await write('With Bia\n\nand Ana');
      await swap();

      expect(field()).toBeNull();
      expect(sheet().querySelector('input.what')).not.toBeNull();
      expect(toggle().getAttribute('aria-label')).toBe('Observação, já escrita');
      expect(toggle().classList).toContain('filled');
    });

    it.each([
      ['With Bia\n\nand Ana', 'With Bia\n\nand Ana'],
      [' \n ', null],
    ])('writes a new one with the notes %j', async (written, sent) => {
      await open();
      await digits(['5']);
      await swap();
      await write(written);

      save().click();

      expect(expectSave().request.body.notes).toBe(sent);
    });

    it('waits with the draft, for the next time', async () => {
      await open();
      await swap();
      await write('With Bia\nand Ana');

      await tap('Fechar', '.top');
      await vi.waitFor(() => expect(sheet()).toBeNull());

      expect(draft()?.notes).toBe('With Bia\nand Ana');
      await open();
      await swap();
      expect(field()!.value).toBe('With Bia\nand Ana');
    });
  });

  describe('correcting', () => {
    const market = {
      id: 't1',
      accountId: 'a2',
      categoryId: 'c2',
      type: 'EXPENSE' as const,
      description: 'Mercado',
      amount: 214.35,
      transactionDate: '2026-12-09',
      notes: 'With Bia\r\nand Ana',
    };
    const { id, type, ...data } = market;
    const remove = vi.fn();
    const refused = vi.fn();
    const put = () => api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    const title = () => sheet().querySelector('h2')!.textContent!.trim();
    const correct = async (transaction = market, accounts = [wallet, bank], kinds = categories) => {
      openEntrySheet(TestBed.inject(Injector), { transaction, remove, refused });
      api.expectOne('/api/v1/accounts').flush(accounts);
      api.expectOne('/api/v1/categories').flush(kinds);
      api
        .expectOne('/api/v1/transactions?page=0&size=100')
        .flush({ items: recent, page: 0, size: 100, totalElements: 4, totalPages: 1 });
      await stable();
    };

    it('opens filled in, with "Salvar" and "Excluir", and leaves the draft alone', async () => {
      const draft = { userId: undefined, cents: 500 };
      TestBed.inject(TransactionService).draft.set(draft);

      await correct();

      expect(title()).toBe('Corrigir Mercado');
      expect(sentence()).toBe('Gastei R$ 214,35 com lazer em 9 de dezembro na Carteira');
      expect(sheet().querySelector<HTMLInputElement>('.what')!.value).toBe('Mercado');
      expect(save().textContent!.trim()).toBe('Salvar');
      await tap('Excluir', '.top');
      expect(remove).toHaveBeenCalledOnce();
      await tap('Fechar', '.top');
      await vi.waitFor(() => expect(sheet()).toBeNull());
      expect(TestBed.inject(TransactionService).draft()).toBe(draft);
    });

    it.each([
      ['With Bia\nand Ana\n', 'With Bia\nand Ana\n'],
      ['', null],
    ])('saves the notes changed to %j', async (written, sent) => {
      await correct();
      sheet().querySelector<HTMLButtonElement>('.noting')!.click();
      await stable();
      const field = sheet().querySelector('textarea')!;
      // The line breaks of before, as a field of the browser shows them.
      expect(field.value).toBe('With Bia\nand Ana');
      field.value = written;
      field.dispatchEvent(new Event('input'));

      save().click();

      expect(put().request.body).toEqual({ ...data, notes: sent });
    });

    it('sends the whole of it, notes included, and writes it back on "Desfazer"', async () => {
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      const service = TestBed.inject(TransactionService);
      service.corrections.set(new Map([['t1', { saved: market, changes: [{ amount: 1 }] }]]));
      const draft = { userId: undefined, cents: 500, description: 'Padaria' };
      service.draft.set(draft);
      await correct();
      await digits(['Apagar']);

      save().click();
      const request = put();
      expect(request.request.body).toEqual({ ...data, amount: 21.43 });
      request.flush({ ...market, amount: 21.43 });
      await stable();

      expect(service.corrections().size).toBe(0);
      expect(service.draft()).toBe(draft);
      expect(notice).toHaveBeenLastCalledWith('Corrigido: Mercado.', 'Desfazer', {
        duration: 10000,
      });
      (notice.mock.results.at(-1)!.value as MatSnackBarRef<unknown>).dismissWithAction();
      const back = put();
      expect(back.request.body).toEqual(data);
      back.flush(null, { status: 500, statusText: 'Error' });
      // Stays until closed.
      expect(notice).toHaveBeenLastCalledWith(
        expect.stringContaining('Não deu para desfazer “Mercado”.'),
        'Fechar',
      );
    });

    it('asks again for what there is when the account was archived meanwhile', async () => {
      await correct();
      await part(3);
      await tap('Nubank', '.options');

      save().click();
      put().flush({ detail: 'Account is inactive' }, { status: 409, statusText: 'Conflict' });
      api.expectOne('/api/v1/accounts').flush([wallet, { ...bank, active: false }]);
      api.expectOne('/api/v1/categories').flush(categories);
      api
        .expectOne('/api/v1/transactions?page=0&size=100')
        .flush({ items: recent, page: 0, size: 100, totalElements: 4, totalPages: 1 });
      await stable();

      expect(sheet().querySelector('[role=alert]')!.textContent).toContain('foi arquivada');
      expect(options()).toEqual(['Carteira']);
      expect(refused).toHaveBeenCalledOnce();
    });

    // Or the next "Anotar" would open with an old transaction.
    it.each(Object.keys(leave) as (keyof typeof leave)[])(
      'drops what was changed on leaving by %s, and leaves the draft as it was',
      async (way) => {
        const draft = { userId: undefined, cents: 500, description: 'Padaria' };
        TestBed.inject(TransactionService).draft.set(draft);
        await correct();
        await digits(['Apagar']);
        const what = sheet().querySelector<HTMLInputElement>('.what')!;
        what.value = 'Outra coisa';
        what.dispatchEvent(new Event('input'));

        leave[way]();
        await closed();

        expect(TestBed.inject(TransactionService).draft()).toBe(draft);
        await correct();
        expect(sentence()).toContain('R$ 214,35');
        expect(sheet().querySelector<HTMLInputElement>('.what')!.value).toBe('Mercado');
        await tap('Fechar', '.top');
        await closed();
        await open();
        expect(sentence()).toContain('R$ 5,00');
        expect(sheet().querySelector<HTMLInputElement>('.what')!.value).toBe('Padaria');
      },
    );

    it('says that it was not saved when left while saving, with no draft of it', async () => {
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      await correct();
      await digits(['Apagar']);
      save().click();
      const request = put();

      location().back();
      await closed();
      request.flush(null, { status: 500, statusText: 'Error' });

      expect(TestBed.inject(TransactionService).draft()).toBeNull();
      expect(notice).toHaveBeenLastCalledWith(
        expect.stringContaining('A correção de Mercado não foi salva.'),
        'Fechar',
      );
    });

    it('opens what came in filled with its type, category, date and account', async () => {
      await correct({
        ...market,
        type: 'INCOME' as 'EXPENSE',
        categoryId: 'c5',
        accountId: 'a1',
        amount: 1500,
        transactionDate: '2026-12-15',
        notes: '',
      });

      expect(sentence()).toBe('Recebi R$ 1.500,00 de salário hoje no Nubank');
      expect(sheet().querySelector('.option[aria-pressed=true]')!.textContent!.trim()).toBe(
        'Salário',
      );
      await part(2);
      expect(sheet().querySelector<HTMLInputElement>('input[type=date]')!.value).toBe('2026-12-15');
    });

    it('keeps the archived category when something else is changed', async () => {
      await correct(
        market,
        [wallet, bank],
        categories.map((item) => (item.id === 'c2' ? { ...item, active: false } : item)),
      );
      await digits(['Apagar']);

      save().click();

      expect(put().request.body).toEqual({ ...data, amount: 21.43 });
    });

    // "api.verify" fails on anything sent.
    it.each([
      ['as usual', {}],
      ['a value above what the keys write', { amount: 1234567890.12 }],
      ['a value past the precision of a number', { amount: 90071992547409.93 }],
      ['a description ending in a no-break space', { description: 'Mercado\u00a0' }],
    ])('sends nothing when nothing was touched: %s', async (_, other) => {
      await correct({ ...market, ...other });

      save().click();

      await vi.waitFor(() => expect(sheet()).toBeNull());
    });

    it('goes on erasing a value above what the keys write, and adds nothing to it', async () => {
      await correct({ ...market, amount: 1234567890.12 });

      await digits(['5']);
      expect(sentence()).toContain('R$ 1.234.567.890,12');
      await digits(['Apagar']);
      expect(sentence()).toContain('R$ 123.456.789,01');
      await digits(['Apagar']);
      expect(sentence()).toContain('R$ 12.345.678,90');
    });

    it('suggests no category after a swap of type, and has its own back after another', async () => {
      await correct();

      await part(0);

      expect(sentence()).toContain('de qual categoria?');
      expect(save().disabled).toBe(true);
      await part(0);
      expect(sentence()).toContain('com lazer');
    });

    it('keeps its archived account and category, says so, and lists no other archived', async () => {
      await correct(
        market,
        [{ ...wallet, active: false }, bank, { ...account('a3', 'Antiga'), active: false }],
        categories.map((item) =>
          ['c1', 'c2'].includes(item.id) ? { ...item, active: false } : item,
        ),
      );

      expect(sentence()).toContain('com lazer');
      expect(sentence()).toContain('na Carteira');
      expect(options().sort()).toEqual(['Lazer (arquivada)', 'Transporte']);
      await part(3);
      expect(options().sort()).toEqual(['Carteira (arquivada)', 'Nubank']);
    });

    it('stays open with the reason when not saved, and closing gives the change up', async () => {
      await correct();
      await digits(['Apagar']);

      save().click();
      put().flush(null, { status: 500, statusText: 'Error' });
      await stable();

      expect(sheet().querySelector('[role=alert]')!.textContent).toContain('Não foi possível');
      expect(sentence()).toContain('R$ 21,43');
      await tap('Fechar', '.top');
      await vi.waitFor(() => expect(sheet()).toBeNull());
      expect(TestBed.inject(TransactionService).draft()).toBeNull();
    });
  });
});
