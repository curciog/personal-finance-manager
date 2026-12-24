import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';
import { Account } from '../accounts/account.service';
import { Category } from '../categories/category.service';
import { TransactionFormPage } from './transaction-form.page';
import { Transaction, TransactionData } from './transaction.service';

describe('TransactionFormPage', () => {
  let fixture: ComponentFixture<TransactionFormPage>;
  let page: TransactionFormPage;
  let api: HttpTestingController;
  let navigate: MockInstance<Router['navigate']>;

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

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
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

  it('offers only active accounts, and active categories of the type', async () => {
    await openNew();

    expect(await options('accountId')).toEqual(['Wallet']);
    expect(await options('categoryId')).toEqual(['Food']);

    await choose('type', 'Income');
    expect(await options('categoryId')).toEqual(['Salary']);
  });

  it('clears the category when the type changes', async () => {
    await openNew();
    await choose('categoryId', 'Food');

    await choose('type', 'Income');

    expect(page.form.controls.categoryId.value).toBe('');
  });

  it('keeps the current account and category when editing, even if inactive', async () => {
    await openOld();

    expect(await chosen('accountId')).toBe('Old bank (inactive)');
    expect(await chosen('categoryId')).toBe('Bills (inactive)');
    expect(await options('accountId')).toEqual(['Old bank (inactive)', 'Wallet']);
    expect(await options('categoryId')).toEqual(['Bills (inactive)', 'Food']);

    // Still there after going to the other type and back.
    await choose('type', 'Income');
    await choose('type', 'Expense');
    expect(await options('categoryId')).toEqual(['Bills (inactive)', 'Food']);
  });

  it.each([
    ['', false],
    ['   ', false],
    ['a'.repeat(150), true],
    ['a'.repeat(151), false],
  ])('validates the description "%s"', async (description, valid) => {
    await openNew();
    page.form.setValue({ ...filled, description });

    expect(page.form.valid).toBe(valid);
  });

  it.each([
    ['0.01', true],
    ['0,01', true],
    ['10', true],
    ['999999999999,99', true],
    ['', false],
    ['0', false],
    ['0,00', false],
    ['-1', false],
    ['10,505', false],
    ['1000000000000', false],
    ['1.234,56', false],
    ['1e3', false],
  ])('validates the amount "%s"', async (amount, valid) => {
    await openNew();
    page.form.setValue({ ...filled, amount });

    expect(page.form.valid).toBe(valid);
  });

  it.each([
    ['transactionDate', '', false],
    ['notes', 'a'.repeat(500), true],
    ['notes', 'a'.repeat(501), false],
  ])('validates the field %s', async (field, value, valid) => {
    await openNew();
    page.form.setValue({ ...filled, [field]: value });

    expect(page.form.valid).toBe(valid);
  });

  it('creates the transaction, without the type, and returns to the list', async () => {
    await openNew();
    page.form.setValue(filled);
    page.save();

    const request = api.expectOne({ method: 'POST', url: '/api/v1/transactions' });
    expect(request.request.body).toEqual(sent);
    request.flush({ ...old, ...sent });

    expect(navigate).toHaveBeenCalledWith(['/transactions']);
  });

  it('keeps the cents of the largest amount', async () => {
    await openNew();
    page.form.setValue({ ...filled, amount: '999999999999,99' });
    page.save();

    const { request } = api.expectOne('/api/v1/transactions');
    expect(request.serializeBody()).toContain('"amount":999999999999.99,');
  });

  it('fills the form and updates that transaction', async () => {
    await openOld();
    expect(page.form.getRawValue()).toEqual({
      ...filled,
      accountId: 'a2',
      categoryId: 'c2',
      amount: '10.50',
    });

    page.save();

    const request = api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
    expect(request.request.body).toEqual({ ...sent, accountId: 'a2', categoryId: 'c2' });
    request.flush(old);
    expect(navigate).toHaveBeenCalledWith(['/transactions']);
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
    [409, 'Account is inactive', 'Account is inactive'],
    [409, 'Category is inactive', 'Category is inactive'],
    [409, 'The data was changed by another request', 'The data was changed by another request'],
    [409, 'The request conflicts with existing data', 'The request conflicts with existing data'],
    [409, undefined, 'Could not save the transaction. Check the data and try again.'],
    [400, 'Bad request', 'Could not save the transaction. Check the data and try again.'],
    [500, 'Server error', 'Could not reach the service. Please try again later.'],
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

    api.expectOne({ method: 'PUT', url: '/api/v1/transactions/t1' });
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

    expect(fixture.nativeElement.textContent).toContain('Transaction not found.');
  });

  it('shows an error when loading fails, and loads again on Try again', async () => {
    createPage();
    api.expectOne('/api/v1/categories').flush(null, { status: 500, statusText: 'Server Error' });
    api.expectOne('/api/v1/accounts');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Could not load the form.');

    fixture.nativeElement.querySelector('[role=alert] button').click();
    receiveLists();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
  });

  const accountLink = (): HTMLAnchorElement | null =>
    fixture.nativeElement.querySelector('a[href="/accounts/new"]');

  it.each([
    ['there are no accounts', []],
    ['every account is inactive', [oldBank, closed]],
  ])('warns and links to a new account when %s', async (_, accounts) => {
    createPage();
    receiveLists(accounts);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('You have no active account.');
    expect(accountLink()).not.toBeNull();
  });

  it('does not warn about accounts when one is active', async () => {
    await openNew();

    expect(fixture.nativeElement.textContent).not.toContain('You have no active account.');
    expect(accountLink()).toBeNull();
  });
});
