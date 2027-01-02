import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { authInterceptor } from '../../core/http/auth.interceptor';
import { fakeScreen } from '../../shared/screen.fake';

// The whole app, on the list of transactions and what opens over it.
describe('the transaction list in the app', () => {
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
  const november = '/transactions?month=2026-11&type=EXPENSE&q=lun';
  const days = (from: string, to: string) => ({ from, to, page: '0', size: '100' });
  const askedForNovember = days('2026-11-01', '2026-11-30');
  const askedForDecember = days('2026-12-01', '2026-12-31');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15));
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
    vi.useRealTimers();
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));
  // The accounts and the categories, which name things.
  const receiveNames = async (): Promise<void> => {
    (await request('/api/v1/accounts')).flush([wallet]);
    (await request('/api/v1/categories')).flush([food]);
  };
  // Answers the list, and tells what it asked for.
  const receiveList = async (items: object[] = [lunch]): Promise<Record<string, string>> => {
    const list = await vi.waitFor(() =>
      api.expectOne((r) => r.method === 'GET' && r.url === '/api/v1/transactions'),
    );
    list.flush({ items, page: 0, size: 100, totalElements: items.length, totalPages: 1 });
    await fixture.whenStable();
    return Object.fromEntries(new URL(list.request.urlWithParams, 'http://localhost').searchParams);
  };
  const open = async (url: string): Promise<void> => {
    location.go(url);
    fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  };
  const openList = async (url = november): Promise<void> => {
    await open(url);
    await receiveNames();
    await receiveList();
  };

  // A link or a button, by its name or what is written on it.
  const click = async (label: string, within = 'app-root, body'): Promise<void> => {
    const found = await vi.waitFor(() => {
      const element = [...document.querySelector(within)!.querySelectorAll('a, button')].find(
        (item) => (item.getAttribute('aria-label') ?? item.textContent!.trim()).endsWith(label),
      );
      expect(element).toBeDefined();
      return element as HTMLElement;
    });
    found.click();
  };
  const menu = (): Promise<void> => click('Lançamentos', 'app-sidebar');
  const row = (): HTMLButtonElement => fixture.nativeElement.querySelector('.content li .row');
  const openSheet = async (part = '.name'): Promise<void> => {
    fixture.nativeElement.querySelector(`.content li ${part}`).click();
    await receiveNames();
    await receiveList([]);
  };
  // A click of the test, like a tap on an iPhone, leaves the row without the focus.
  const onTheRow = (): Promise<void> =>
    vi.waitFor(() => {
      expect(document.querySelector('app-entry-sheet')).toBeNull();
      expect(document.activeElement).toBe(row());
    });

  it.each(['.name', '.value', '.account'])(
    'opens the sheet from a touch on the %s of a row, and "back" closes it over the same list',
    async (part) => {
      screen.resize(390);
      await openList();

      await openSheet(part);
      expect(document.querySelector('app-entry-sheet h2')!.textContent).toContain('Lunch');

      location.back();

      await onTheRow();
      expect(location.path()).toBe(november);
    },
  );

  it('gives the focus back to the row after "Salvar", also when the reload moves it', async () => {
    screen.resize(390);
    await openList();
    await openSheet();
    const key = document.querySelector<HTMLElement>('app-entry-sheet .keys button')!;
    key.click();
    await fixture.whenStable();

    document.querySelector<HTMLElement>('app-entry-sheet .bottom button')!.click();
    const moved = { ...lunch, amount: 105.01, transactionDate: '2026-11-03' };
    (await request('/api/v1/transactions/t1')).flush(moved);
    await onTheRow();
    const before = row();
    await receiveList([moved]);

    // Drawn anew, under its new day.
    expect(row()).not.toBe(before);
    await onTheRow();
    expect(location.path()).toBe(november);
  });

  it('closes the confirmation along with the sheet on "back", and deletes nothing', async () => {
    screen.resize(390);
    await open(november);
    // Archived, which is what is asked about.
    (await request('/api/v1/accounts')).flush([{ ...wallet, active: false }]);
    (await request('/api/v1/categories')).flush([food]);
    await receiveList();
    await openSheet();
    document.querySelector<HTMLElement>('app-entry-sheet .remove')!.click();
    await vi.waitFor(() =>
      expect(document.querySelector('app-delete-transaction-dialog')).not.toBeNull(),
    );

    location.back();

    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(row()));
    expect(location.path()).toBe(november);
  });

  // Old links to the form, which is gone.
  it.each([
    ['a computer', 1280],
    ['a phone', 390],
  ])('opens the list of the same month at the address of the old form, on %s', async (_, width) => {
    screen.resize(width);
    await open('/transactions/t9/edit?month=2026-11&type=EXPENSE&q=lun');
    await receiveNames();

    expect(await receiveList()).toEqual(askedForNovember);
    expect(location.path()).toBe(november);
  });

  it.each([
    ['a computer', 1280, true],
    ['a phone', 390, false],
  ])(
    'brings back the search with the back button of the browser, on %s',
    async (_, width, table) => {
      screen.resize(width);
      await openList();
      await TestBed.inject(Router).navigateByUrl('/accounts');
      (await request('/api/v1/accounts')).flush([wallet]);

      location.back();
      await receiveNames();

      expect(await receiveList()).toEqual(askedForNovember);
      const found = (selector: string): HTMLElement =>
        fixture.nativeElement.querySelector(selector);
      expect((found('input[type=search]') as HTMLInputElement).value).toBe('lun');
      expect(found('[aria-pressed=true]').textContent!.trim()).toBe('Saídas');
      // The title of a phone leaves the current year out.
      expect(found(table ? '.month' : 'h1').textContent!.trim()).toBe(
        table ? 'Novembro 2026' : 'Novembro',
      );
      expect(location.path()).toBe(november);
    },
  );

  // Open with the focus on its field, and then closed by Esc, which leaves it on the button of the menu.
  const closePhraseWindow = async (): Promise<void> => {
    await vi.waitFor(() =>
      expect(document.activeElement?.closest('app-phrase-dialog input')).toBeTruthy(),
    );
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await vi.waitFor(() => {
      expect(document.querySelector('app-phrase-dialog')).toBeNull();
      expect(document.activeElement).toBe(document.querySelector('app-sidebar .add'));
    });
  };

  // Answers all that is being asked for, and tells what it was.
  const answerAll = (): string[] =>
    api
      .match(() => true)
      .map((asked) => {
        const { url } = asked.request;
        const page = { items: [lunch], page: 0, size: 100, totalElements: 1, totalPages: 1 };
        asked.flush(
          url.endsWith('accounts') ? [wallet] : url.endsWith('categories') ? [food] : page,
        );
        return url;
      });
  // What the window asks for when it opens.
  const windowAsks = ['/api/v1/accounts', '/api/v1/categories', '/api/v1/transactions'];

  it('writes from the pencil over the list, which stays and shows the new row', async () => {
    screen.resize(390);
    await openList();

    await click('Anotar', 'app-tabs');
    await vi.waitFor(() => expect(document.querySelector('app-entry-sheet')).not.toBeNull());
    expect(answerAll()).toEqual(windowAsks);
    await fixture.whenStable();
    await click('1', 'app-entry-sheet .keys');
    await fixture.whenStable();
    await click('Anotar', 'app-entry-sheet .bottom');
    const post = await request('/api/v1/transactions');
    expect(post.request.body).toMatchObject({ description: 'Food', amount: 0.01 });
    post.flush({ ...lunch, id: 't2' });

    await receiveList([lunch, { ...lunch, id: 't2' }]);
    await vi.waitFor(() => expect(document.querySelector('app-entry-sheet')).toBeNull());
    expect(location.path()).toBe(november);
    expect(fixture.nativeElement.querySelectorAll('.content li.fresh').length).toBe(1);
  });

  // Old links, and the way back from the account form.
  it.each(['/transactions/new', '/transactions/new?month=2026-11&type=EXPENSE'])(
    'opens the list with "Anote numa frase" at %s, on a computer',
    async (url) => {
      await open(url);
      await vi.waitFor(() =>
        expect(document.querySelector('app-transactions-page')).not.toBeNull(),
      );
      // Those of the window and those of the list.
      expect(answerAll().length).toBe(6);

      await closePhraseWindow();
      expect(location.path()).toBe(url.replace('/new', ''));
    },
  );

  it('opens "Anote numa frase" over the list, without leaving it nor asking again', async () => {
    await open(november);
    await receiveNames();
    await receiveList([]);

    // The one of the empty month: the field above has a button of the same name.
    fixture.nativeElement.querySelector('.content .nothing a').click();

    await vi.waitFor(() => expect(document.querySelector('app-phrase-dialog')).not.toBeNull());
    // Only those of the window: the list was not loaded again.
    expect(answerAll()).toEqual(windowAsks);
    await closePhraseWindow();
    expect(location.path()).toBe(november);
  });

  it('opens the current month from the menu, on another one', async () => {
    await openList();

    await menu();

    expect(await receiveList()).toEqual(askedForDecember);
    expect(location.path()).toBe('/transactions');
  });
});
