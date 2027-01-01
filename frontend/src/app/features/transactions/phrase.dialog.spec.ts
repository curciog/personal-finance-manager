import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { openPhraseDialog } from './phrase.dialog';

describe('PhraseDialog', () => {
  let api: HttpTestingController;

  const wallet = { id: 'a1', name: 'Carteira', active: true };
  const bank = { id: 'a2', name: 'Itaú', active: true };
  const old = { id: 'a3', name: 'Antiga', active: false };
  const category = (id: string, name: string, icon = 'category', type = 'EXPENSE') => ({
    id,
    name,
    icon,
    type,
    active: true,
  });
  const categories = [
    category('c1', 'Alimentação', 'restaurant'),
    category('c2', 'Pet'),
    category('c3', 'Salário', 'payments', 'INCOME'),
  ];
  const lunch = { id: 't1', accountId: 'a1', categoryId: 'c2', type: 'EXPENSE', description: 'x' };

  const stable = (): Promise<void> => TestBed.inject(ApplicationRef).whenStable();
  const window = (): HTMLElement => document.querySelector('app-phrase-dialog')!;
  const tags = (): string[] =>
    [...window().querySelectorAll('.tag')].map((tag) => tag.textContent!.trim());
  const submit = (): HTMLButtonElement => window().querySelector('button[type=submit]')!;

  const receive = async (accounts: object[] = [wallet, bank, old]): Promise<void> => {
    api.expectOne('/api/v1/accounts').flush(accounts);
    api.expectOne('/api/v1/categories').flush(categories);
    api
      .expectOne('/api/v1/transactions?page=0&size=100')
      .flush({ items: [lunch], page: 0, size: 100, totalElements: 1, totalPages: 1 });
    await stable();
  };
  const open = async (accounts?: object[]): Promise<void> => {
    openPhraseDialog(TestBed.inject(Injector));
    await receive(accounts);
  };
  const type = async (text: string): Promise<void> => {
    const box = window().querySelector('input')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    await stable();
  };
  const list = async (label: 'Categoria' | 'Conta'): Promise<HTMLElement[]> => {
    window()
      .querySelector<HTMLElement>(`mat-select[aria-label=${label}] .mat-mdc-select-trigger`)!
      .click();
    await stable();
    return [...document.querySelectorAll<HTMLElement>('mat-option')];
  };
  const pick = async (label: 'Categoria' | 'Conta', name: string): Promise<void> => {
    (await list(label)).find((option) => option.textContent!.trim() === name)!.click();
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

  it('says what is missing, and releases "Anotar" only with everything', async () => {
    await open();
    expect(tags()).toEqual([
      'Falta a descrição',
      'Falta o valor',
      'Falta a categoria',
      'Hoje',
      'Carteira',
    ]);

    await type('coisa');
    expect(submit().disabled).toBe(true);
    await type('coisa 10');
    expect(submit().disabled).toBe(true);
    await type('mercado 87,40 ontem no itau');

    expect(tags().map((tag) => tag.replace('\u00a0', ' '))).toEqual([
      'Mercado',
      'R$ 87,40',
      'Alimentação',
      'Ontem',
      'Itaú',
    ]);
    expect(submit().disabled).toBe(false);
    expect(window().textContent).not.toContain('Parcelou');
  });

  it.each([
    ['mercado 10 31/02', 'Essa data não existe'],
    ['mercado 10 27/12/1899', 'Use uma data de 1900 em diante'],
    [`mercado ${'a'.repeat(150)} 10`, 'Descrição com mais de 150 letras'],
  ])('does not release "Anotar" for "%s"', async (text, problem) => {
    await open();

    await type(text);

    expect(tags()).toContain(problem);
    expect(submit().disabled).toBe(true);
  });

  it('shows the year of a day of another one', async () => {
    await open();

    await type('mercado 10 27/12/25');

    expect(tags()[3]).toMatch(/27 dez 2025$/);
  });

  it('offers only what is in use and of the type of the phrase', async () => {
    await open();
    await type('+100 bico');

    const names = (await list('Categoria')).map((option) => option.textContent!.trim());

    expect(names).toEqual(['Salário']);
  });

  it('keeps what was chosen by hand while the typing goes on', async () => {
    await open();
    await type('mercado 10');
    await pick('Categoria', 'Pet');
    await pick('Conta', 'Carteira');

    await type('mercado 10 no itau');
    expect(tags().slice(2)).toEqual(['Pet', 'Hoje', 'Carteira']);

    // Of the other type, it does not fit until the phrase is back.
    await type('+10 mercado');
    expect(tags()[2]).toBe('Falta a categoria');
    await type('mercado 10');
    expect(tags()[2]).toBe('Pet');
  });

  it('closes only the list on Esc', async () => {
    await open();
    const options = await list('Conta');

    options[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await stable();

    await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
    expect(window()).not.toBeNull();
  });

  const send = async () => {
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await type('mercado 87,40 ontem no itau');
    submit().click();
    // A second time, while the first is on its way.
    submit().click();
    const request = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    return { notice, request };
  };

  it('saves what the tags say, and closes', async () => {
    await open();

    const { notice, request } = await send();

    expect(request.request.body).toEqual({
      accountId: 'a2',
      categoryId: 'c1',
      description: 'Mercado',
      amount: 87.4,
      transactionDate: '2026-12-14',
      notes: null,
    });
    request.flush({});
    await vi.waitFor(() => expect(window()).toBeNull());
    expect(notice).toHaveBeenCalledWith('Anotado: Mercado, R$\u00a087,40.', 'Desfazer', {
      duration: 10000,
    });
  });

  it('stays open while it saves, and keeps the phrase of a save that fails', async () => {
    await open();

    const { request } = await send();
    await stable();
    const close = window().querySelector<HTMLButtonElement>('button[aria-label=Fechar]')!;
    expect(close.disabled).toBe(true);
    window()
      .querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await stable();
    expect(window()).not.toBeNull();

    request.flush(null, { status: 500, statusText: 'Error' });
    await stable();

    expect(window().querySelector('input')!.value).toBe('mercado 87,40 ontem no itau');
    expect(window().querySelector('[role=alert]')!.textContent).toContain(
      'Não foi possível falar com o serviço.',
    );
    expect(submit().disabled).toBe(false);
    expect(close.disabled).toBe(false);
  });

  // A key, on whatever has the focus.
  const press = async (key: 'Enter' | 'ArrowDown' | 'Escape'): Promise<void> => {
    const keyCode = { Enter: 13, ArrowDown: 40, Escape: 27 }[key];
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, keyCode, bubbles: true }),
    );
    await stable();
  };
  const select = (label: 'Categoria' | 'Conta'): HTMLElement =>
    window().querySelector(`mat-select[aria-label=${label}]`)!;

  it('goes by Tab from the field to the lists, and then to "Anotar"', async () => {
    await open();
    await type('mercado 10');

    const stops = [
      ...window().querySelectorAll<HTMLElement>('button, input, a[href], [tabindex="0"]'),
    ].map((stop) => stop.getAttribute('aria-label') ?? stop.textContent!.trim());

    expect(stops).toEqual(['Fechar', 'O que foi, quanto e quando', 'Categoria', 'Conta', 'Anotar']);
  });

  it('changes the category by the keyboard alone, and saves the new one', async () => {
    await open();
    await type('mercado 10');
    select('Categoria').focus();

    await press('Enter');
    // From Alimentação, the guess, to Pet.
    await press('ArrowDown');
    await press('Enter');

    expect(tags()[2]).toBe('Pet');
    expect(document.activeElement).toBe(select('Categoria'));
    // The Enter of the list did not send the form.
    api.expectNone({ method: 'POST' });
    submit().click();
    const request = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    expect(request.request.body).toMatchObject({ categoryId: 'c2' });
    request.flush({ id: 't9' });
  });

  it('keeps a category chosen by the arrows, with the list closed', async () => {
    await open();
    await type('mercado 10');
    select('Categoria').focus();

    await press('ArrowDown');
    await type('mercado 12');

    expect(tags()[2]).toBe('Pet');
  });

  it('closes the list, and only then the window, with Esc', async () => {
    await open();
    select('Conta').focus();
    await press('Enter');

    await press('Escape');
    await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
    expect(window()).not.toBeNull();

    await press('Escape');
    await vi.waitFor(() => expect(window()).toBeNull());
  });

  it.each([
    [204, 'Desfeito: Mercado.'],
    [500, 'Não deu para desfazer “Mercado”. Confira em Lançamentos.'],
  ])('undoes after the window is gone, and says how it went on a %s', async (status, said) => {
    await open();
    const { notice, request } = await send();
    request.flush({ id: 't9' });
    await vi.waitFor(() => expect(window()).toBeNull());

    const undo = await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>('mat-snack-bar-container button');
      expect(button).not.toBeNull();
      return button!;
    });
    undo.click();
    api
      .expectOne({ method: 'DELETE', url: '/api/v1/transactions/t9' })
      .flush(null, { status, statusText: 'Status' });

    expect(notice.mock.lastCall![0]).toBe(said);
  });

  it('can try to load again', async () => {
    openPhraseDialog(TestBed.inject(Injector));
    api.expectOne('/api/v1/categories');
    api.expectOne('/api/v1/transactions?page=0&size=100');
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Error' });
    await stable();
    expect(window().querySelector('[role=alert]')).not.toBeNull();
    expect(submit().disabled).toBe(true);

    window().querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    await receive();

    expect(window().querySelector('[role=alert]')).toBeNull();
    expect(tags().length).toBe(5);
  });

  it('offers to add an account when there is none in use', async () => {
    await open([old]);

    expect(window().querySelector('a')!.getAttribute('href')).toBe(
      '/accounts/new?returnTo=%2Ftransactions%2Fnew',
    );
  });
});
