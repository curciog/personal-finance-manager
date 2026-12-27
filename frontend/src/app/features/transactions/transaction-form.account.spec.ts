import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/http/auth.interceptor';
import { AccountFormPage } from '../accounts/account-form.page';

// The whole app, going to the account form for the account a transaction needs, and back.
describe('creating an account from the transaction form', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let location: Location;

  const wallet = {
    id: 'a1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 0,
    currentBalance: 0,
    active: true,
  };
  const savings = { ...wallet, id: 'a2', name: 'Savings' };
  const oldBank = { ...wallet, id: 'a3', name: 'Old bank', active: false };
  const lunch = {
    id: 't1',
    accountId: 'a3',
    categoryId: 'c1',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
    notes: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(HttpTestingController);
    location = TestBed.inject(Location);
  });

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));
  // More than one asks for the accounts when the app opens: the menu and the page.
  const receiveNames = async (accounts: object[], askingForAccounts = 1): Promise<void> => {
    const asked: TestRequest[] = [];
    await vi.waitFor(() => {
      asked.push(...api.match('/api/v1/accounts'));
      expect(asked.length).toBe(askingForAccounts);
    });
    asked.forEach((one) => one.flush(accounts));
    (await request('/api/v1/categories')).flush([]);
    await fixture.whenStable();
  };

  const open = async (url: string): Promise<void> => {
    location.go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };

  const component = <T>(type: Type<T>): Promise<T> =>
    vi.waitFor(() => {
      const found = fixture.debugElement.query(By.directive(type));
      expect(found).not.toBeNull();
      return found.componentInstance as T;
    });
  // A link or a button of the page, by what is written on it.
  const click = async (label: string): Promise<void> => {
    const element = [...fixture.nativeElement.querySelectorAll('.content a, .content button')].find(
      (item: HTMLElement) => item.textContent!.trim() === label,
    ) as HTMLElement;
    element.click();
  };
  const saveAccount = async (): Promise<void> => {
    (await component(AccountFormPage)).form.patchValue({ name: 'Wallet', type: 'CASH' });
    await fixture.whenStable();
    await click('Salvar');
    (await request('/api/v1/accounts')).flush(wallet);
    // The menu asks for the balances again.
    api.expectOne('/api/v1/accounts').flush([wallet]);
  };
  const chosenAccount = (): string =>
    fixture.nativeElement.querySelector('[formControlName=accountId]').textContent.trim();

  it.each([
    ['', '/transactions/new'],
    [', with the filters of the list', '/transactions/new?type=EXPENSE&page=2'],
  ])('comes back with the new account chosen%s', async (_, url) => {
    await open(url);
    await receiveNames([], 2);
    await click('Adicionar conta');
    await saveAccount();
    // Another one showed up meanwhile, so it is not chosen just for being the only one.
    await receiveNames([savings, wallet]);

    expect(location.path()).toBe(url);
    expect(chosenAccount()).toBe('Wallet');
  });

  it('puts the new account in the transaction being edited', async () => {
    await open('/transactions/t1/edit');
    await receiveNames([oldBank], 2);
    (await request('/api/v1/transactions/t1')).flush(lunch);
    await fixture.whenStable();

    await click('Adicionar conta');
    await saveAccount();
    await receiveNames([oldBank, wallet]);
    (await request('/api/v1/transactions/t1')).flush(lunch);
    await fixture.whenStable();

    expect(location.path()).toBe('/transactions/t1/edit');
    expect(chosenAccount()).toBe('Wallet');
  });

  it('does not offer the empty account form again on "back"', async () => {
    await open('/transactions/new');
    await receiveNames([], 2);
    await click('Adicionar conta');
    await saveAccount();
    await receiveNames([wallet]);

    location.back();

    expect(location.path()).toBe('/transactions/new');
  });

  it('comes back on Cancel', async () => {
    await open('/transactions/new?page=2');
    await receiveNames([], 2);
    await click('Adicionar conta');
    await component(AccountFormPage);
    await fixture.whenStable();

    await click('Cancelar');
    await receiveNames([]);

    expect(location.path()).toBe('/transactions/new?page=2');
  });

  it('still comes back after the account form is reloaded', async () => {
    await open('/accounts/new?returnTo=%2Ftransactions%2Fnew');
    (await request('/api/v1/accounts')).flush([]);
    await saveAccount();
    await receiveNames([savings, wallet]);

    expect(location.path()).toBe('/transactions/new');
    expect(chosenAccount()).toBe('Wallet');
  });

  it('goes to the accounts when asked to return anywhere else', async () => {
    await open('/accounts/new?returnTo=%2Fcategories');
    (await request('/api/v1/accounts')).flush([]);
    await saveAccount();
    (await request('/api/v1/accounts')).flush([wallet]);
    await fixture.whenStable();

    expect(location.path()).toBe('/accounts');
  });
});
