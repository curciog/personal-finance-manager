import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/http/auth.interceptor';
import { fakeScreen } from '../../shared/screen.fake';
import { AccountFormPage } from '../accounts/account-form.page';

// The whole app, going to the account form for the account a transaction needs, and back: from the
// window of a computer, from the sheet of a phone, and from the form that edits.
describe('creating an account from the transaction form', () => {
  let fixture: ComponentFixture<App>;
  let api: HttpTestingController;
  let location: Location;
  let screen: ReturnType<typeof fakeScreen>;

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
    screen = fakeScreen(390);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        screen.provider,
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
  const receiveNames = async (accounts: object[]): Promise<void> => {
    (await request('/api/v1/accounts')).flush(accounts);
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
  };
  const chosenAccount = (): string =>
    fixture.nativeElement.querySelector('[formControlName=accountId]').textContent.trim();

  // Answers what is open over the list, and the list, once it is there.
  const answerOpened = async (accounts: object[]): Promise<void> => {
    await vi.waitFor(() => expect(document.querySelector('app-transactions-page')).not.toBeNull());
    for (const asked of api.match(() => true)) {
      // Of a page already left.
      if (asked.cancelled) {
        continue;
      }
      const { url } = asked.request;
      const page = { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 };
      asked.flush(url.endsWith('accounts') ? accounts : url.endsWith('categories') ? [] : page);
    }
    await fixture.whenStable();
  };
  const dialog = (): HTMLElement | null => document.querySelector('mat-dialog-container');
  const addAccountLink = (): HTMLAnchorElement | null =>
    document.querySelector('mat-dialog-container a[href^="/accounts/new"]');
  // Left open, it would give the focus back after the module is gone.
  const closeDialogs = async (): Promise<void> => {
    TestBed.inject(MatDialog).closeAll();
    await vi.waitFor(() => expect(dialog()).toBeNull());
  };
  // Goes to the account form and back, by "Salvar" or "Cancelar".
  const addAccount = async (button: string): Promise<void> => {
    addAccountLink()!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());
    if (button === 'Salvar') {
      await saveAccount();
    } else {
      await component(AccountFormPage);
      await fixture.whenStable();
      await click(button);
    }
    await answerOpened(button === 'Salvar' ? [wallet] : []);
    expect(location.path()).toBe('/transactions');
    expect(addAccountLink() === null).toBe(button === 'Salvar');
  };

  it.each(['Salvar', 'Cancelar'])(
    'comes back to the window, with the phrase, after "%s" on the account form, on a computer',
    async (button) => {
      screen.resize(1280);
      await open('/transactions/new');
      await answerOpened([]);
      const phrase = (): HTMLInputElement => document.querySelector('app-phrase-dialog input')!;
      phrase().value = 'mercado 10';
      phrase().dispatchEvent(new Event('input'));
      await fixture.whenStable();

      await addAccount(button);

      expect(phrase().value).toBe('mercado 10');
      // The one just created is chosen.
      const account = document.querySelector('app-phrase-dialog mat-select[aria-label=Conta]')!;
      expect(account.textContent!.trim()).toBe(button === 'Salvar' ? 'Wallet' : 'Falta a conta');
      await closeDialogs();
    },
  );

  it.each(['Salvar', 'Cancelar'])(
    'comes back to the sheet, with what was typed, after "%s" on the account form, on a phone',
    async (button) => {
      await open('/transactions/new');
      await answerOpened([]);
      const sentence = (): string =>
        document.querySelector('app-entry-sheet .sentence')!.textContent!.replace(/\s+/g, ' ');
      const what = (): HTMLInputElement => document.querySelector('app-entry-sheet .what')!;
      what().value = 'Padaria';
      what().dispatchEvent(new Event('input'));
      document.querySelector<HTMLButtonElement>('app-entry-sheet button[aria-label="7"]')!.click();
      await fixture.whenStable();

      await addAccount(button);

      expect(sentence()).toContain('R$\u00a00,07'.replace('\u00a0', ' '));
      expect(sentence()).toContain(button === 'Salvar' ? 'no Wallet' : 'em qual conta?');
      expect(what().value).toBe('Padaria');
      await closeDialogs();
    },
  );

  // Opened by an address, the sheet waits for the navigation to end to take its step of the history.
  it.each(['/accounts', '/transactions'])(
    'closes the sheet on "back" and stays, when its address is asked from %s',
    async (from) => {
      await open('/categories');
      const router = TestBed.inject(Router);
      await vi.waitFor(() => expect(location.path()).toBe('/categories'));
      await router.navigateByUrl(from);
      await router.navigateByUrl('/transactions/new');
      await vi.waitFor(() => expect(location.getState()).toHaveProperty('sheet'));

      location.back();

      await vi.waitFor(() => expect(dialog()).toBeNull());
      await answerOpened([]);
      expect(location.path()).toBe('/transactions');
    },
  );

  it('does not offer the empty account form again on "back"', async () => {
    await open('/transactions/new');
    await answerOpened([]);
    await addAccount('Salvar');

    location.back();

    expect(location.path()).not.toContain('/accounts');
    await closeDialogs();
  });

  it('still comes back after the account form is reloaded', async () => {
    await open('/accounts/new?returnTo=%2Ftransactions%2Fnew');
    await saveAccount();
    await answerOpened([wallet]);

    expect(location.path()).toBe('/transactions');
    expect(dialog()!.textContent).toContain('Wallet');
    await closeDialogs();
  });

  it('puts the new account in the transaction being edited', async () => {
    await open('/transactions/t1/edit');
    await receiveNames([oldBank]);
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

  it('goes to the accounts when asked to return anywhere else', async () => {
    await open('/accounts/new?returnTo=%2Fcategories');
    await saveAccount();
    (await request('/api/v1/accounts')).flush([wallet]);
    await fixture.whenStable();

    expect(location.path()).toBe('/accounts');
  });
});
