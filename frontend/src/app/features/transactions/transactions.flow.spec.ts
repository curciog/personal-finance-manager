import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSidenav } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/http/auth.interceptor';
import { fakeScreen } from '../../shared/screen.fake';
import { TransactionFormPage } from './transaction-form.page';

// The whole app, going from the list to the form and back.
describe('going from the transaction list to the form and back', () => {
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
  const food = {
    id: 'c1',
    name: 'Food',
    type: 'EXPENSE',
    color: '#000000',
    icon: 'restaurant',
    isDefault: true,
    active: true,
  };
  const lunch = {
    id: 't1',
    accountId: 'a1',
    categoryId: 'c1',
    type: 'EXPENSE',
    description: 'Lunch',
    amount: 10.5,
    transactionDate: '2026-12-24',
    notes: null,
  };
  const filtered = '/transactions?accountId=a1&type=EXPENSE&page=2';
  const askedForFiltered = { accountId: 'a1', type: 'EXPENSE', page: '1', size: '20' };

  beforeEach(() => {
    screen = fakeScreen();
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
  // More than one asks for the accounts when the app opens on a computer: the menu and the page.
  const receiveNames = async (askingForAccounts = 1): Promise<void> => {
    const asked: TestRequest[] = [];
    await vi.waitFor(() => {
      asked.push(...api.match('/api/v1/accounts'));
      expect(asked.length).toBe(askingForAccounts);
    });
    asked.forEach((one) => one.flush([wallet]));
    (await request('/api/v1/categories')).flush([food]);
  };
  // The menu of a computer asks for the balances again once a transaction is saved.
  const receiveBalances = (): void => api.expectOne('/api/v1/accounts').flush([wallet]);
  // Answers the list, and tells what it asked for.
  const receiveList = async (
    items: object[] = [lunch],
    totalElements = 45,
  ): Promise<Record<string, string>> => {
    const list = await vi.waitFor(() =>
      api.expectOne((r) => r.method === 'GET' && r.url === '/api/v1/transactions'),
    );
    list.flush({ items, page: 0, size: 20, totalElements, totalPages: 3 });
    await fixture.whenStable();
    return Object.fromEntries(new URL(list.request.urlWithParams, 'http://localhost').searchParams);
  };
  const receiveForm = async (edited: boolean, askingForAccounts = 1): Promise<void> => {
    await receiveNames(askingForAccounts);
    if (edited) {
      (await request('/api/v1/transactions/t1')).flush(lunch);
    }
    await fixture.whenStable();
  };

  const open = async (url: string): Promise<void> => {
    location.go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };
  const openList = async (url = filtered, askingForAccounts = 2): Promise<void> => {
    await open(url);
    await receiveNames(askingForAccounts);
    await receiveList();
  };

  // A link or a button, by what is written on it.
  const click = async (label: string, within = 'app-root, body'): Promise<void> => {
    const found = await vi.waitFor(() => {
      const element = [...document.querySelector(within)!.querySelectorAll('a, button')].find(
        (item) => item.textContent!.trim().endsWith(label),
      );
      expect(element).toBeDefined();
      return element as HTMLElement;
    });
    found.click();
  };
  const inPage = (label: string): Promise<void> => {
    const element = [...fixture.nativeElement.querySelectorAll('.content a, .content button')].find(
      (item: HTMLElement) => item.textContent!.trim() === label,
    ) as HTMLElement;
    element.click();
    return Promise.resolve();
  };
  // A computer has a button for it, and a phone takes a touch on the row.
  const edit = async (table: boolean): Promise<void> => {
    if (table) {
      await inPage('Editar');
    } else {
      fixture.nativeElement.querySelector('.content li a').click();
    }
  };
  const menu = (): Promise<void> => click('Lançamentos', 'app-sidebar');
  const fillNew = (): void => {
    const page: TransactionFormPage = fixture.debugElement.query(
      By.directive(TransactionFormPage),
    ).componentInstance;
    page.form.patchValue({
      accountId: 'a1',
      categoryId: 'c1',
      description: 'Dinner',
      amount: '20',
    });
  };

  it.each([
    ['a computer', 1280, true],
    ['a phone', 390, false],
  ])('keeps the filters and the page after saving an edit on %s', async (_, width, table) => {
    screen.resize(width);
    // Only a computer has the menu with the balances.
    await openList(filtered, table ? 2 : 1);
    expect(fixture.nativeElement.querySelector('.content table') !== null).toBe(table);
    await edit(table);
    await receiveForm(true);

    await inPage('Salvar');
    (await request('/api/v1/transactions/t1')).flush(lunch);
    if (table) {
      receiveBalances();
    }
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it.each(['.name', '.value', '.details span'])(
    'opens the form from a touch on the %s of a row, on a phone',
    async (part) => {
      screen.resize(390);
      await openList(filtered, 1);

      fixture.nativeElement.querySelector(`.content li ${part}`).click();
      await receiveForm(true);

      expect(location.path()).toBe(form);
    },
  );

  it('deletes from the form of a phone and returns to the filtered page', async () => {
    await openFormOnPhone();

    await deleteLunch();
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('stays on the form of a phone when the deletion fails, and can try again', async () => {
    await openFormOnPhone();
    const notice = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

    (await askToDelete()).flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(notice).toHaveBeenCalledWith('O lançamento não foi excluído. Tente de novo.', 'Fechar', {
      duration: 5000,
    });
    expect(location.path()).toBe(form);

    await deleteLunch();
    await receiveNames();
    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('goes back a page after a phone deletes the only transaction of one', async () => {
    await openFormOnPhone();

    await deleteLunch();
    await receiveNames();

    // The page the form was opened from has nothing left, so the one before it is asked for.
    expect(await receiveList([], 20)).toEqual(askedForFiltered);
    expect(await receiveList([lunch], 20)).toEqual({ ...askedForFiltered, page: '0' });
    expect(location.path()).toBe('/transactions?accountId=a1&type=EXPENSE');
  });

  it('keeps the filters when a phone deletes the only transaction they find', async () => {
    await openFormOnPhone('/transactions?type=EXPENSE');

    await deleteLunch();
    await receiveNames();
    expect(await receiveList([], 0)).toEqual({ type: 'EXPENSE', page: '0', size: '20' });

    expect(fixture.nativeElement.textContent).toContain('Nenhum lançamento com esses filtros.');
    expect(location.path()).toBe('/transactions?type=EXPENSE');
  });

  it.each([
    ['Editar', true],
    ['Novo lançamento', false],
  ])('keeps the filters and the page on Cancel, after %s', async (link, edited) => {
    await openList();
    await inPage(link);
    await receiveForm(edited);

    await inPage('Cancelar');
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('opens the list without filters after saving a new transaction', async () => {
    await openList();
    await inPage('Novo lançamento');
    await receiveForm(false);
    fillNew();

    await inPage('Salvar');
    (await request('/api/v1/transactions')).flush({ ...lunch, id: 't2' });
    receiveBalances();
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it('still knows the list after the edit form is reloaded', async () => {
    await open('/transactions/t1/edit?accountId=a1&type=EXPENSE&page=2');
    await receiveForm(true, 2);

    await inPage('Cancelar');
    await receiveNames();

    expect(await receiveList()).toEqual(askedForFiltered);
    expect(location.path()).toBe(filtered);
  });

  it('keeps the filters on the way back from a transaction that is gone', async () => {
    await open('/transactions/t9/edit?page=2');
    await receiveNames(2);
    (await request('/api/v1/transactions/t9')).flush(null, {
      status: 404,
      statusText: 'Not Found',
    });
    await fixture.whenStable();

    await inPage('Voltar para os lançamentos');
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '1', size: '20' });
    expect(location.path()).toBe('/transactions?page=2');
  });

  it('filters the list by the account clicked on the menu, already on the list', async () => {
    await openList('/transactions');
    const field = (): string =>
      fixture.nativeElement
        .querySelector('.content [formControlName=accountId]')
        .textContent.trim();
    expect(field()).not.toContain('Wallet');

    fixture.nativeElement.querySelector('app-sidebar a[href="/transactions?accountId=a1"]').click();

    expect(await receiveList()).toEqual({ accountId: 'a1', page: '0', size: '20' });
    expect(location.path()).toBe('/transactions?accountId=a1');
    expect(field()).toContain('Wallet');
    const marked = document.querySelectorAll('app-sidebar .account[aria-current]');
    expect(marked.length).toBe(1);
    expect(marked[0].textContent).toContain('Wallet');
  });

  // What the menu says the accounts have. The space after "R$" does not break the line.
  const total = (): string =>
    fixture.nativeElement.querySelector('app-sidebar .total .sum').textContent;
  // Excluir, on the row or on the form, and then on the confirmation. Gives back what it sends.
  const askToDelete = async (): Promise<TestRequest> => {
    await inPage('Excluir');
    // The buttons of the dialog answer only once it is drawn.
    await fixture.whenStable();
    await click('Excluir', 'mat-dialog-container');
    const deletion = await request('/api/v1/transactions/t1');
    expect(deletion.request.method).toBe('DELETE');
    return deletion;
  };
  // Deletes the only transaction on screen, which leaves the page where it was.
  const deleteLunch = async (): Promise<void> => (await askToDelete()).flush(null);
  // On a phone, from the list to the form of its transaction.
  const openFormOnPhone = async (url = filtered): Promise<void> => {
    screen.resize(390);
    await openList(url, 1);
    await edit(false);
    await receiveForm(true);
  };
  const form = '/transactions/t1/edit?accountId=a1&type=EXPENSE&page=2';

  it('asks for the balances again once a transaction is deleted', async () => {
    await openList();
    expect(total()).toBe('R$\u00a00,00');

    await deleteLunch();
    // Deleting does not change pages, so only the deletion itself can tell the menu.
    (await request('/api/v1/accounts')).flush([{ ...wallet, currentBalance: 10.5 }]);
    await receiveList();

    expect(total()).toBe('R$\u00a010,50');
    expect(location.path()).toBe(filtered);
  });

  it('keeps the page in use when the balances fail to load after a deletion', async () => {
    await openList();
    const notice = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('app-sidebar [role="alert"]');

    await deleteLunch();
    (await request('/api/v1/accounts')).flush(null, { status: 500, statusText: 'Error' });
    await receiveList();

    expect(notice()!.textContent).toContain('Os saldos não carregaram.');
    expect(total()).toBe('R$\u00a00,00');
    expect(fixture.nativeElement.querySelector('.content table')).not.toBeNull();

    await click('Tentar de novo', 'app-sidebar');
    (await request('/api/v1/accounts')).flush([{ ...wallet, currentBalance: 10.5 }]);
    await fixture.whenStable();

    expect(notice()).toBeNull();
    expect(total()).toBe('R$\u00a010,50');
  });

  it('filters the list by an account chosen in the drawer, which closes', async () => {
    screen.resize(900);
    await openList('/transactions');
    const drawer: MatSidenav = fixture.debugElement.query(
      By.directive(MatSidenav),
    ).componentInstance;
    expect(drawer.opened).toBe(false);

    fixture.nativeElement.querySelector('button[aria-label="Menu e contas"]').click();
    await fixture.whenStable();
    expect(drawer.opened).toBe(true);
    fixture.nativeElement.querySelector('app-sidebar a[href="/transactions?accountId=a1"]').click();

    expect(await receiveList()).toEqual({ accountId: 'a1', page: '0', size: '20' });
    expect(drawer.opened).toBe(false);
  });

  it('saves what "Anotar" opens on a phone, without asking for balances it does not show', async () => {
    screen.resize(390);
    await openList('/transactions', 1);

    await click('Anotar', 'app-tabs');
    await receiveForm(false);
    expect(location.path()).toBe('/transactions/new');
    fillNew();
    await inPage('Salvar');
    (await request('/api/v1/transactions')).flush({ ...lunch, id: 't2' });
    // Only the list asks for the accounts: afterEach fails if a menu did too.
    await receiveNames();
    await receiveList();

    expect(location.path()).toBe('/transactions');
  });

  it('opens the clean list from the menu, on the filtered list', async () => {
    await openList();

    await menu();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it('opens the clean list from the menu, on the form', async () => {
    await openList();
    await inPage('Editar');
    await receiveForm(true);

    await menu();
    await receiveNames();

    expect(await receiveList()).toEqual({ page: '0', size: '20' });
    expect(location.path()).toBe('/transactions');
  });

  it.each([
    ['on the clean list', '/transactions'],
    ['on its second page', '/transactions?page=2'],
  ])('drops what was typed and not applied when the menu is clicked %s', async (_, url) => {
    await openList(url);
    const from: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[formControlName=from]',
    );
    from.value = '2026-01-01';
    from.dispatchEvent(new Event('input'));

    await menu();
    if (url !== '/transactions') {
      await receiveList();
    }
    await fixture.whenStable();

    expect(from.value).toBe('');
    expect(location.path()).toBe('/transactions');
  });
});
