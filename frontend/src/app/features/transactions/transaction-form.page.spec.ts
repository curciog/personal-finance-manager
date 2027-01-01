import { BreakpointObserver } from '@angular/cdk/layout';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';
import { fakeScreen } from '../../shared/screen.fake';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { TransactionFormPage } from './transaction-form.page';
import { Transaction, TransactionData } from './transaction.service';

describe('TransactionFormPage', () => {
  let fixture: ComponentFixture<TransactionFormPage>;
  let page: TransactionFormPage;
  let api: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;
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
  const closed: Account = { ...wallet, id: 'a3', name: 'Closed', active: false };

  const food: Category = {
    id: 'c1',
    name: 'Food',
    type: 'EXPENSE',
    color: '#000000',
    icon: 'restaurant',
    isDefault: true,
    active: true,
  };
  const bills: Category = { ...food, id: 'c2', name: 'Bills', active: false };
  const gifts: Category = { ...food, id: 'c3', name: 'Gifts', active: false };
  const salary: Category = { ...food, id: 'c4', name: 'Salary', type: 'INCOME' };

  const filled = {
    type: 'EXPENSE' as const,
    accountId: 'a1',
    categoryId: 'c1',
    description: 'Lunch',
    amount: '10,50',
    transactionDate: '2026-12-24',
    notes: '',
  };
  const sent: TransactionData = {
    accountId: 'a1',
    categoryId: 'c1',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
    notes: null,
  };
  // Uses the inactive account and category.
  const old: Transaction = {
    ...sent,
    id: 't1',
    type: 'EXPENSE',
    accountId: 'a2',
    categoryId: 'c2',
  };

  const createPage = (id?: string): void => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { paramMap: of(convertToParamMap(id ? { id } : {})) },
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TransactionFormPage);
    page = fixture.componentInstance;
    api = TestBed.inject(HttpTestingController);
  };

  const receiveLists = (accounts: Account[] = [closed, oldBank, wallet]): void => {
    api.expectOne('/api/v1/accounts').flush(accounts);
    api.expectOne('/api/v1/categories').flush([bills, food, gifts, salary]);
  };

  const openNew = async (): Promise<void> => {
    createPage();
    receiveLists();
    await fixture.whenStable();
  };

  const openOld = async (): Promise<void> => {
    createPage('t1');
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush(old);
    await fixture.whenStable();
  };

  const select = (control: string): Promise<MatSelectHarness> =>
    TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ selector: `[formControlName=${control}]` }),
    );
  const choose = async (control: string, option: string): Promise<void> =>
    (await select(control)).clickOptions({ text: option });
  const chosen = async (control: string): Promise<string> => (await select(control)).getValueText();
  const options = async (control: string): Promise<string[]> => {
    const harness = await select(control);
    await harness.open();
    const texts = await Promise.all((await harness.getOptions()).map((o) => o.getText()));
    await harness.close();
    return texts;
  };

  // Found by the label, as a user would, so a field bound to the wrong control is noticed.
  const input = (label: string): HTMLInputElement =>
    [...fixture.nativeElement.querySelectorAll('mat-form-field')]
      .find((field: HTMLElement) => field.querySelector('mat-label')!.textContent!.trim() === label)
      .querySelector('input, textarea');
  const write = (label: string, value: string): void => {
    input(label).value = value;
    input(label).dispatchEvent(new Event('input'));
  };
  const clickSave = async (): Promise<void> => {
    fixture.nativeElement.querySelector('button[type=submit]').click();
    await fixture.whenStable();
  };
  const fieldErrors = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('mat-error')].map((error) =>
      (error as HTMLElement).textContent!.replace(/\s+/g, ' ').trim(),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // After the month of the transactions of the tests, which is then named in the address.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 15));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    api.verify();
  });

  it('starts as an expense dated today, also late at night in Brazil', async () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ toFake: ['Date'] });
    // 23:30 on the 24th in Sao Paulo, already the 25th in UTC.
    vi.setSystemTime(new Date('2026-12-25T02:30:00Z'));

    await openNew();

    expect(page.form.controls.type.value).toBe('EXPENSE');
    expect(fixture.nativeElement.querySelector('input[type=date]').value).toBe('2026-12-24');
  });

  it.each([
    ['a new transaction', openNew, true],
    ['an old one', openOld, false],
  ])('marks "Salvar" of %s as writing an entry: %s', async (_, open, writes) => {
    await open();

    const save = fixture.nativeElement.querySelector('button[type=submit]');
    expect(save.classList.contains('anota')).toBe(writes);
  });

  it('offers only active accounts, and active categories of the type', async () => {
    await openNew();

    expect(await options('accountId')).toEqual(['Wallet']);
    expect(await options('categoryId')).toEqual(['Food']);

    await choose('type', 'Receita');
    expect(await options('categoryId')).toEqual(['Salary']);
  });

  it('chooses the account of a new transaction when only one is active', async () => {
    await openNew();

    expect(await chosen('accountId')).toBe('Wallet');
    expect(page.form.controls.accountId.value).toBe('a1');
  });

  it('leaves the account to be chosen when more than one is active', async () => {
    createPage();
    receiveLists([wallet, { ...wallet, id: 'a4', name: 'Savings' }, oldBank]);
    await fixture.whenStable();

    expect(page.form.controls.accountId.value).toBe('');
  });

  it('clears the category when the type changes', async () => {
    await openNew();
    await choose('categoryId', 'Food');

    await choose('type', 'Receita');

    expect(page.form.controls.categoryId.value).toBe('');
  });

  it('keeps the current account and category when editing, even if inactive', async () => {
    await openOld();

    expect(await chosen('accountId')).toBe('Old bank (arquivada)');
    expect(await chosen('categoryId')).toBe('Bills (arquivada)');
    expect(await options('accountId')).toEqual(['Old bank (arquivada)', 'Wallet']);
    expect(await options('categoryId')).toEqual(['Bills (arquivada)', 'Food']);

    // Still there after going to the other type and back.
    await choose('type', 'Receita');
    await choose('type', 'Gasto');
    expect(await options('categoryId')).toEqual(['Bills (arquivada)', 'Food']);
  });

  it.each([
    ['accountId', '', 'Falta escolher a conta.'],
    ['categoryId', '', 'Falta escolher a categoria.'],
    ['description', '', 'Escreva o que foi.'],
    ['description', '   ', 'Escreva o que foi.'],
    ['description', 'a'.repeat(151), 'Use até 150 caracteres.'],
    ['amount', '', 'Falta o valor.'],
    ['amount', '0', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '0,00', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '-1', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '10,505', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '1.00,00', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '1,6,0', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '1000000000000', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '1,234.56', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['amount', '1e3', 'Não entendi o valor. Escreva como 1.250,00.'],
    ['transactionDate', '', 'Essa data não existe. Confira o dia e o mês.'],
    ['transactionDate', '0026-12-24', 'Use uma data de 1900 em diante.'],
    ['transactionDate', '1899-12-31', 'Use uma data de 1900 em diante.'],
    ['notes', 'a'.repeat(501), 'Use até 500 caracteres.'],
  ])('does not send with %s "%s", and says why', async (field, value, message) => {
    await openNew();
    page.form.setValue({ ...filled, [field]: value });

    await clickSave();

    api.expectNone('/api/v1/transactions');
    expect(fieldErrors()).toEqual([message]);
  });

  it.each([
    ['description', 'a'.repeat(150)],
    ['amount', '0.01'],
    ['amount', '0,01'],
    ['amount', '10'],
    ['amount', '999999999999,99'],
    ['transactionDate', '1900-01-01'],
    ['notes', 'a'.repeat(500)],
  ])('sends with %s "%s"', async (field, value) => {
    await openNew();
    page.form.setValue({ ...filled, [field]: value });

    await clickSave();

    api.expectOne('/api/v1/transactions');
    expect(fieldErrors()).toEqual([]);
  });

  it('sends what was filled on the screen', async () => {
    await openNew();
    await choose('type', 'Receita');
    await choose('accountId', 'Wallet');
    await choose('categoryId', 'Salary');
    write('Descrição', 'December pay');
    write('Valor', '1234,56');
    write('Data', '2026-12-05');
    write('Observação (opcional)', 'With bonus');

    await clickSave();

    const { request } = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    expect(request.body).toEqual({
      accountId: 'a1',
      categoryId: 'c4',
      description: 'December pay',
      amount: 1234.56,
      transactionDate: '2026-12-05',
      notes: 'With bonus',
    });
  });

  it('creates the transaction, without the type, and returns to the list', async () => {
    await openNew();
    page.form.setValue(filled);
    page.save();

    const request = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    expect(request.request.body).toEqual(sent);
    request.flush({ ...old, ...sent });

    // Without the search of the list, which could hide what was just created.
    expect(navigate).toHaveBeenCalledWith(['/transactions'], {
      queryParams: { month: '2026-12' },
    });
  });

  it.each([
    ['1.250,00', 1250],
    ['1.250', 1250],
    ['87,40', 87.4],
    ['12.5', 12.5],
  ])('sends the amount "%s" as %s', async (typed, amount) => {
    await openNew();
    page.form.setValue({ ...filled, amount: typed });
    page.save();

    expect(api.expectOne('/api/v1/transactions').request.body.amount).toBe(amount);
  });

  // What the field shows has to be taken back as the same amount.
  it('shows a stored amount the Brazilian way, and saves it unchanged', async () => {
    createPage('t1');
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush({ ...old, amount: 1250 });
    await fixture.whenStable();
    expect(input('Valor').value).toBe('1.250,00');

    await clickSave();

    const { request } = api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    expect(request.body.amount).toBe(1250);
  });

  it('keeps the cents of the largest amount', async () => {
    await openNew();
    page.form.setValue({ ...filled, amount: '999999999999,99' });
    page.save();

    const { request } = api.expectOne('/api/v1/transactions');
    expect(request.serializeBody()).toContain('"amount":999999999999.99,');
  });

  it('shows the loaded transaction and saves what was changed', async () => {
    createPage('t1');
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush({ ...old, notes: 'Paid in cash' });
    await fixture.whenStable();

    expect(await chosen('type')).toBe('Gasto');
    expect(
      ['Descrição', 'Valor', 'Data', 'Observação (opcional)'].map((label) => input(label).value),
    ).toEqual(['Lunch', '10,50', '2026-12-24', 'Paid in cash']);

    write('Descrição', 'Dinner');
    write('Valor', '20');
    await clickSave();

    const request = api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    expect(request.request.body).toEqual({
      ...sent,
      accountId: 'a2',
      categoryId: 'c2',
      description: 'Dinner',
      amount: 20,
      notes: 'Paid in cash',
    });
    request.flush(old);
    expect(navigate).toHaveBeenCalledWith(['/transactions'], {
      queryParams: { month: '2026-12' },
    });
  });

  it('does not update a transaction saved before 1900 until its date is fixed', async () => {
    createPage('t1');
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush({ ...old, transactionDate: '0026-12-24' });
    await fixture.whenStable();
    expect(input('Data').min).toBe('1900-01-01');

    await clickSave();

    api.expectNone('/api/v1/transactions/t1');
    expect(fieldErrors()).toEqual(['Use uma data de 1900 em diante.']);

    write('Data', '2026-12-24');
    await clickSave();

    const { request } = api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    expect(request.body.transactionDate).toBe('2026-12-24');
  });

  it('sends only one request when saved twice, with the buttons disabled', async () => {
    await openNew();
    page.form.setValue(filled);
    page.save();
    page.save();
    await fixture.whenStable();

    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
    api.expectOne('/api/v1/transactions');
  });

  it.each([
    [409, 'Account is inactive', 'Essa conta foi arquivada. Escolha outra.'],
    [409, 'Category is inactive', 'Essa categoria foi arquivada. Escolha outra.'],
    [
      409,
      'The data was changed by another request',
      'O lançamento mudou ao mesmo tempo. Recarregue a página e tente de novo.',
    ],
    [
      409,
      'The request conflicts with existing data',
      'O lançamento não foi salvo. Confira os dados e tente de novo.',
    ],
    [409, undefined, 'O lançamento não foi salvo. Confira os dados e tente de novo.'],
    [400, 'Bad request', 'O lançamento não foi salvo. Confira os dados e tente de novo.'],
    [404, 'Account not found', 'Essa conta não existe mais. Escolha outra.'],
    [404, 'Category not found', 'Essa categoria não existe mais. Escolha outra.'],
    [404, 'Transaction not found', 'Esse lançamento foi excluído. Volte para os lançamentos.'],
    [500, 'Server error', 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.'],
  ])('releases the button and explains a %s "%s"', async (status, detail, message) => {
    await openNew();
    page.form.setValue(filled);
    page.save();

    api.expectOne('/api/v1/transactions').flush({ detail }, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('p.error').textContent.trim()).toBe(message);
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(false);
  });

  it('updates instead of creating again when the list could not be opened', async () => {
    await openNew();
    navigate.mockResolvedValue(false);
    page.form.setValue(filled);
    page.save();
    api.expectOne('/api/v1/transactions').flush({ ...old, ...sent });
    await vi.waitFor(() => expect(page.saving()).toBe(false));

    page.save();

    api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' }).flush({ ...old, ...sent });
    // Still a transaction created here, so the list opens without a search.
    expect(navigate).toHaveBeenLastCalledWith(['/transactions'], {
      queryParams: { month: '2026-12' },
    });
  });

  it('cancels the load when the page is left', () => {
    createPage('t1');
    const requests = [
      api.expectOne('/api/v1/accounts'),
      api.expectOne('/api/v1/categories'),
      api.expectOne('/api/v1/transactions/t1'),
    ];

    fixture.destroy();

    expect(requests.map((request) => request.cancelled)).toEqual([true, true, true]);
  });

  it.each([
    ['does not exist', 404],
    // The API answers 400 for an id that is not even a UUID.
    ['is malformed', 400],
  ])('says not found when the id %s', async (_, status) => {
    createPage('t1');
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Lançamento não encontrado.');
  });

  it.each([
    ['accounts', 404],
    ['accounts', 400],
    ['categories', 404],
    ['categories', 400],
  ] as const)('offers to try again when editing and %s answers %s', async (list, status) => {
    createPage('t1');
    const lists = {
      accounts: api.expectOne('/api/v1/accounts'),
      categories: api.expectOne('/api/v1/categories'),
    };
    api.expectOne('/api/v1/transactions/t1');
    lists[list].flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('O formulário não carregou.');
    expect(fixture.nativeElement.textContent).not.toContain('Lançamento não encontrado.');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    receiveLists();
    api.expectOne('/api/v1/transactions/t1').flush(old);
    await fixture.whenStable();

    expect(input('Descrição').value).toBe('Lunch');
  });

  it('shows an error when loading fails, and loads again on Try again', async () => {
    createPage();
    api.expectOne('/api/v1/categories').flush(null, { status: 500, statusText: 'Server Error' });
    api.expectOne('/api/v1/accounts');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('O formulário não carregou.');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    receiveLists();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
  });

  const accountLink = (): HTMLAnchorElement | null =>
    fixture.nativeElement.querySelector('a[href^="/accounts/new"]');

  it.each([
    ['there are no accounts', []],
    ['every account is inactive', [oldBank, closed]],
  ])('warns and links to a new account when %s', async (_, accounts) => {
    createPage();
    receiveLists(accounts);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Você não tem nenhuma conta em uso.');
    expect(accountLink()).not.toBeNull();
  });

  it('does not warn about accounts when one is active', async () => {
    await openNew();

    expect(fixture.nativeElement.textContent).not.toContain('Você não tem nenhuma conta em uso.');
    expect(accountLink()).toBeNull();
  });

  describe('delete', () => {
    const dialog = (): HTMLElement | null => document.querySelector('mat-dialog-container');
    const button = (label: string): HTMLButtonElement | undefined =>
      [...fixture.nativeElement.querySelectorAll('button')].find(
        (item: HTMLButtonElement) => item.textContent!.trim() === label,
      ) as HTMLButtonElement | undefined;
    const askToDelete = async (): Promise<void> => {
      button('Excluir')!.click();
      await fixture.whenStable();
    };
    const answer = async (label: 'Excluir' | 'Cancelar'): Promise<void> => {
      [...dialog()!.querySelectorAll('button')]
        .find((item) => item.textContent!.trim() === label)!
        .click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      await fixture.whenStable();
    };
    const confirmDelete = async (): Promise<TestRequest> => {
      await askToDelete();
      await answer('Excluir');
      return api.expectOne({ method: 'DELETE', url: '/api/v1/transactions/t1' });
    };
    const respond = async (request: TestRequest, status: number): Promise<void> => {
      request.flush(null, { status, statusText: 'Status' });
      await fixture.whenStable();
    };
    const disabled = (): boolean[] =>
      ['Salvar', 'Cancelar', 'Excluindo...'].map((label) => button(label)!.disabled);
    const back = (): HTMLButtonElement =>
      fixture.nativeElement.querySelector('button[aria-label="Voltar"]');
    const leftForTheList = { queryParamsHandling: 'preserve', replaceUrl: true };

    beforeEach(() => {
      screen = fakeScreen(390);
      TestBed.overrideProvider(BreakpointObserver, { useValue: screen.provider.useValue });
    });

    it('is offered on a phone, when editing', async () => {
      await openOld();
      expect(button('Excluir')).toBeDefined();

      // A wider screen has it on the row of the list.
      screen.resize(1280);
      await fixture.whenStable();
      expect(button('Excluir')).toBeUndefined();
    });

    it('is not offered for a new transaction', async () => {
      await openNew();

      expect(button('Excluir')).toBeUndefined();
    });

    it('asks first, showing the transaction as it is stored', async () => {
      await openOld();
      write('Descrição', 'Not saved');

      await askToDelete();

      expect(dialog()!.textContent).toContain('Excluir lançamento?');
      expect(dialog()!.textContent).toContain('Lunch');
      await answer('Cancelar');
      api.expectNone('/api/v1/transactions/t1');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('asks once when the button is clicked twice', async () => {
      await openOld();

      button('Excluir')!.click();
      button('Excluir')!.click();
      await fixture.whenStable();

      expect(document.querySelectorAll('mat-dialog-container').length).toBe(1);
      await answer('Cancelar');
    });

    it('waits for the answer, and returns to the list as it was', async () => {
      await openOld();

      const request = await confirmDelete();

      expect(disabled()).toEqual([true, true, true]);
      expect(back().disabled).toBe(true);
      page.save();
      api.expectNone('/api/v1/transactions/t1');

      await respond(request, 204);
      expect(navigate).toHaveBeenCalledWith(['/transactions'], leftForTheList);
    });

    it('says it had already been deleted on a 404, and returns to the list', async () => {
      await openOld();
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await respond(await confirmDelete(), 404);

      expect(notice).toHaveBeenCalledWith('Esse lançamento já tinha sido excluído.', 'Fechar', {
        duration: 5000,
      });
      expect(navigate).toHaveBeenCalledWith(['/transactions'], leftForTheList);
    });

    it.each([0, 500])('stays on the form when it fails with %s, to try again', async (status) => {
      await openOld();
      const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await respond(await confirmDelete(), status);

      expect(notice).toHaveBeenCalledWith(
        'O lançamento não foi excluído. Tente de novo.',
        'Fechar',
        { duration: 5000 },
      );
      expect(navigate).not.toHaveBeenCalled();
      expect(button('Excluir')!.disabled).toBe(false);
      expect(button('Salvar')!.disabled).toBe(false);
      expect(back().disabled).toBe(false);
    });

    it('offers the way back when the list does not open afterwards', async () => {
      await openOld();
      navigate.mockRejectedValue(new Error('offline'));

      await respond(await confirmDelete(), 204);

      await vi.waitFor(() =>
        expect(fixture.nativeElement.textContent).toContain('Lançamento não encontrado.'),
      );
      expect(back().disabled).toBe(false);
    });

    it('does not leave the page the user moved to, when the answer arrives late', async () => {
      await openOld();
      const request = await confirmDelete();

      fixture.destroy();
      request.flush(null, { status: 204, statusText: 'No Content' });

      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
