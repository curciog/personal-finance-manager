import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSidenav } from '@angular/material/sidenav';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { Account, AccountData, AccountService } from '../features/accounts/account.service';
import { TransactionData, TransactionService } from '../features/transactions/transaction.service';
import { fakeScreen } from '../shared/screen.fake';
import { ShellLayout } from './shell.layout';

@Component({ template: '' })
class BlankPage {}

describe('ShellLayout', () => {
  let fixture: ComponentFixture<ShellLayout>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  const wallet: Account = {
    id: '1',
    name: 'Wallet',
    description: null,
    type: 'CASH',
    initialBalance: 10.5,
    currentBalance: 1234.56,
    active: true,
  };
  const account = (name: string, currentBalance: number, active = true): Account => ({
    ...wallet,
    id: name,
    name,
    currentBalance,
    active,
  });

  const open = async (url = '/', width = 1280): Promise<void> => {
    screen = fakeScreen(width);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: BlankPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    api = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(ShellLayout);
    await fixture.whenStable();
  };
  const receive = async (accounts: Account[]): Promise<void> => {
    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();
  };

  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  // Joins only the spaces and line breaks of the template. The one after R$ does not break the line,
  // and stays as it is.
  const written = (element: Element): string => element.textContent!.replace(/[ \n]+/g, ' ').trim();
  const balances = (): string[] => all('app-sidebar li').map(written);
  const total = (): string => written(find('app-sidebar .total .sum')!);
  const current = (): string[] => all('app-sidebar [aria-current]').map(written);

  const drawer = (): MatSidenav =>
    fixture.debugElement.query(By.directive(MatSidenav)).componentInstance;
  const menuButton = (): HTMLElement | null => find('button[aria-label="Menu e contas"]');
  const pressEsc = async (): Promise<void> => {
    find('app-sidebar a')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await fixture.whenStable();
  };
  const resize = async (width: number): Promise<void> => {
    screen.resize(width);
    await fixture.whenStable();
  };

  describe.each([769, 1180])('at %s px, where the sidebar is a drawer', (width) => {
    const openDrawer = async (url = '/'): Promise<void> => {
      await open(url, width);
      await receive([wallet]);
      menuButton()!.click();
      await fixture.whenStable();
      expect(drawer().opened).toBe(true);
    };

    it('keeps it closed until the button at the top of the page is used', async () => {
      await open('/', width);
      await receive([wallet]);

      expect(drawer().opened).toBe(false);
      expect(drawer().mode).toBe('over');
      expect(find('mat-sidenav-content > :first-child')).toBe(menuButton());
      // The bar of the phone is not there, and the menu is the sidebar, with its balances.
      expect(find('mat-toolbar')).toBeNull();
      expect(find('mat-nav-list')).toBeNull();
      expect(total()).toBe('R$\u00a01.234,56');

      menuButton()!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(true);
    });

    it('closes on Esc', async () => {
      await openDrawer();

      await pressEsc();

      expect(drawer().opened).toBe(false);
    });

    it('closes on a click outside', async () => {
      await openDrawer();

      find('.mat-drawer-backdrop')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
    });

    it.each(['/', '/transactions', '/accounts', '/transactions?accountId=1', '/accounts/new'])(
      'closes when "%s" is chosen',
      async (address) => {
        await openDrawer();

        find(`app-sidebar a[href="${address}"]`)!.click();
        await fixture.whenStable();

        expect(drawer().opened).toBe(false);
        await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(address));
      },
    );

    it('closes when "Ajustes" is chosen, which opens the accounts', async () => {
      await openDrawer();

      find('app-sidebar .foot a')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/accounts'));
    });

    it('closes when the screen already shown is chosen', async () => {
      await openDrawer('/accounts');

      find('app-sidebar .foot a')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
    });

    it('closes on the way out', async () => {
      await openDrawer();

      find('app-sidebar .foot button')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
      api.expectOne('/api/v1/auth/logout').flush(null);
    });

    it('stays open while the balances are asked for again', async () => {
      await open('/', width);
      api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Error' });
      await fixture.whenStable();
      menuButton()!.click();
      await fixture.whenStable();

      find('app-sidebar [role="alert"] button')!.click();
      await receive([wallet]);

      expect(drawer().opened).toBe(true);
    });
  });

  describe('when the width of the window changes', () => {
    it('keeps the sidebar beside the page on a wide screen, whatever is pressed', async () => {
      await open('/', 1181);
      await receive([]);

      expect(drawer().mode).toBe('side');
      expect(drawer().opened).toBe(true);
      expect(menuButton()).toBeNull();

      await pressEsc();
      find('app-sidebar a[href="/transactions"]')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(true);
    });

    it('puts the sidebar away when narrowed, and brings it back when widened', async () => {
      await open('/', 1280);
      await receive([]);

      await resize(1000);
      expect(drawer().opened).toBe(false);
      expect(menuButton()).not.toBeNull();

      menuButton()!.click();
      await fixture.whenStable();
      await resize(1280);

      expect(drawer().opened).toBe(true);
      expect(drawer().mode).toBe('side');
      expect(menuButton()).toBeNull();
    });
  });

  // The drawing of an item: which one, its size and the width of its line. Null without one.
  const drawing = (item: Element): [string, string, string] | null => {
    const icon = item.querySelector('app-icon');
    if (!icon) {
      return null;
    }
    const svg = icon.querySelector('svg')!;
    // A shape that is not of SVG is not drawn, and Material's own icons are not used on the menu.
    expect(svg.firstElementChild!.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    return [icon.getAttribute('name')!, svg.style.width, svg.getAttribute('stroke-width')!];
  };
  const drawings = (selector: string): [string, ReturnType<typeof drawing>][] =>
    all(selector).map((item) => [written(item), drawing(item)]);

  it('draws on the sidebar the icons of the kit, and none on the accounts', async () => {
    await open('/');
    await receive([wallet]);

    expect(drawings('app-sidebar a, app-sidebar button')).toEqual([
      ['Resumo', ['summary', '16px', '1.4']],
      ['Lançamentos', ['transactions', '16px', '1.4']],
      ['Saldo nas contas R$\u00a01.234,56', null],
      ['Wallet R$\u00a01.234,56', null],
      ['Adicionar conta', null],
      ['Ajustes', ['settings', '16px', '1.4']],
      ['Sair', ['signOut', '16px', '1.4']],
    ]);
    expect(all('mat-icon')).toEqual([]);
  });

  it('draws on the button of the drawer the drawer, and names it', async () => {
    await open('/', 900);
    await receive([]);

    const button = find('button[aria-label="Menu e contas"]')!;
    expect(drawing(button)).toEqual(['drawer', '16px', '1.4']);
    expect(all('mat-icon')).toEqual([]);
  });

  it('draws on a phone larger icons, and only the name on "Anotar"', async () => {
    await open('/', 375);

    expect(drawings('app-tabs a')).toEqual([
      ['Resumo', ['summary', '20px', '1.3']],
      ['Lançamentos', ['transactions', '20px', '1.3']],
      ['Contas', ['accounts', '20px', '1.3']],
      ['Anotar', null],
    ]);
    expect(drawing(find('mat-toolbar button[aria-label="Sair"]')!)).toEqual([
      'signOut',
      '20px',
      '1.3',
    ]);
    expect(all('mat-icon')).toEqual([]);
  });

  describe('on a computer', () => {
    it('has, from top to bottom, the two screens, the balances and the way out', async () => {
      await open();
      await receive([wallet, account('Savings', 100)]);

      expect(all('app-sidebar a, app-sidebar button').map(written)).toEqual([
        'Resumo',
        'Lançamentos',
        'Saldo nas contas R$\u00a01.334,56',
        'Wallet R$\u00a01.234,56',
        'Savings R$\u00a0100,00',
        'Adicionar conta',
        'Ajustes',
        'Sair',
      ]);
      expect(all('app-sidebar a').map((link) => link.getAttribute('href'))).toEqual([
        '/',
        '/transactions',
        '/accounts',
        '/transactions?accountId=1',
        '/transactions?accountId=Savings',
        '/accounts/new',
        '/accounts',
      ]);
    });

    it('draws the brand in the page, on the cover, instead of a bar at the top', async () => {
      await open();
      await receive([]);

      expect(find('app-sidebar')!.classList).toContain('capa');
      // The drawing comes before the menu, and takes its color from the style.
      const brand = find('app-sidebar > :first-child')!;
      expect(brand.tagName.toLowerCase()).toBe('svg');
      expect(brand.getAttribute('aria-label')).toBe('Lápis');
      expect(brand.getAttribute('fill')).toBe('currentColor');
      expect(brand.querySelectorAll('path').length).toBe(9);
      expect(find('mat-toolbar')).toBeNull();
      expect(find('mat-nav-list')).toBeNull();
    });

    it('lists the accounts in use, and the archived ones in one line that the total counts', async () => {
      await open();
      await receive([wallet, account('Old bank', -20, false), account('Older', 50, false)]);

      expect(balances()).toEqual(['Wallet R$\u00a01.234,56', 'Arquivadas R$\u00a030,00']);
      expect(total()).toBe('R$\u00a01.264,56');
      // Unlike an account in use, the line opens nothing.
      expect(all('app-sidebar li a').length).toBe(1);
    });

    it.each<[string, number[]]>([
      ['there are no archived accounts', []],
      ['they are empty', [0, 0]],
      ['what they have cancels out', [20, -20]],
      // In fractions, this sum is a little under zero.
      ['the cents cancel out', [-0.1, -0.2, 0.3]],
    ])('has no line for the archived accounts when %s', async (_, left) => {
      await open();
      await receive([wallet, ...left.map((balance, i) => account(`Old ${i}`, balance, false))]);

      expect(balances()).toEqual(['Wallet R$\u00a01.234,56']);
      expect(total()).toBe('R$\u00a01.234,56');
    });

    it('does not show a total of nothing as negative', async () => {
      await open();
      // In fractions, this sum is a little under zero.
      await receive([account('A', -0.1), account('B', -0.2), account('C', 0.3)]);

      expect(total()).toBe('R$\u00a00,00');
    });

    const bars = (): number => all('app-sidebar .bar').length;
    const notice = (): HTMLElement | null => find('app-sidebar [role="alert"]');
    const tryAgain = (): void => notice()!.querySelector('button')!.click();
    const fail = async (status = 500): Promise<void> => {
      api.expectOne('/api/v1/accounts').flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();
    };
    // Everything on the menu that does not depend on the balances.
    const rest = ['/', '/transactions', '/accounts', '/accounts/new', '/accounts'];
    const links = (): (string | null)[] =>
      all('app-sidebar a').map((link) => link.getAttribute('href'));

    it('shows grey bars in the place of the values while the first ones are on the way', async () => {
      await open();

      // One for the total, and a name and a value on each of the three rows.
      expect(bars()).toBe(7);
      expect(find('app-sidebar ul')!.getAttribute('aria-hidden')).toBe('true');
      expect(written(find('app-sidebar [role="status"]')!)).toBe('Carregando os saldos...');
      expect(find('app-sidebar .total .sum')).toBeNull();
      expect(links()).toEqual(rest);
      await receive([]);

      expect(bars()).toBe(0);
      expect(find('app-sidebar [role="status"]')).toBeNull();
      expect(total()).toBe('R$\u00a00,00');
    });

    it('says that the balances did not load, and offers to ask again', async () => {
      await open();
      await fail();

      expect(written(notice()!.querySelector('p')!)).toBe('Os saldos não carregaram.');
      expect(written(notice()!.querySelector('button')!)).toBe('Tentar de novo');
      // Bars would say they are still on the way.
      expect(bars()).toBe(0);
      expect(find('app-sidebar .total .sum')).toBeNull();
      // The rest of the menu stays.
      expect(links()).toEqual(rest);
      expect(all('app-sidebar .foot button').map(written)).toEqual(['Sair']);

      tryAgain();
      await fixture.whenStable();
      expect(notice()).toBeNull();
      expect(bars()).toBe(7);
      await receive([wallet]);

      expect(total()).toBe('R$\u00a01.234,56');
    });

    it('keeps the old balances when the new ones do not arrive', async () => {
      await open();
      await receive([wallet]);

      TestBed.inject(AccountService).deactivate('1').subscribe();
      api.expectOne('/api/v1/accounts/1/deactivate').flush(null);
      await fixture.whenStable();
      expect(bars()).toBe(0);
      await fail();

      expect(written(notice()!.querySelector('p')!)).toBe('Os saldos não carregaram.');
      expect(total()).toBe('R$\u00a01.234,56');
      expect(balances()).toEqual(['Wallet R$\u00a01.234,56']);

      tryAgain();
      await fixture.whenStable();
      expect(notice()).toBeNull();
      expect(total()).toBe('R$\u00a01.234,56');
      expect(bars()).toBe(0);
      await receive([{ ...wallet, currentBalance: 50 }]);

      expect(total()).toBe('R$\u00a050,00');
    });

    it.each([
      ['/', 'Resumo'],
      ['/transactions?type=EXPENSE&page=2', 'Lançamentos'],
      ['/transactions/new', 'Lançamentos'],
      // The three pages of Ajustes, and their forms.
      ['/accounts', 'Ajustes'],
      ['/accounts?from=bookmark', 'Ajustes'],
      ['/accounts/a1/edit', 'Ajustes'],
      ['/categories', 'Ajustes'],
      ['/categories/new', 'Ajustes'],
      ['/categories/c1/edit', 'Ajustes'],
      ['/settings', 'Ajustes'],
      // It has its own item.
      ['/accounts/new', 'Adicionar conta'],
    ])('marks on %s only "%s" as the current screen', async (url, label) => {
      await open(url);
      await receive([]);

      await vi.waitFor(() => {
        expect(current().length).toBe(1);
        expect(current()[0]).toContain(label);
      });
    });

    it('moves the mark with the screen', async () => {
      await open('/accounts/new');
      await receive([]);
      await vi.waitFor(() => expect(current()).toEqual(['Adicionar conta']));

      find('app-sidebar .total')!.click();
      await vi.waitFor(() => expect(current()).toEqual(['Ajustes']));

      find('app-sidebar a[href="/transactions"]')!.click();
      await vi.waitFor(() => expect(current()).toEqual(['Lançamentos']));
    });

    const link = (id: string): HTMLElement =>
      find(`app-sidebar a[href="/transactions?accountId=${id}"]`)!;
    // The screen being shown, and then the account the list is filtered by.
    const marked = (): [string, string | null][] =>
      all('app-sidebar [aria-current]').map((element) => [
        written(element),
        element.getAttribute('aria-current'),
      ]);

    it.each(['/transactions?accountId=1', '/transactions?accountId=1&type=EXPENSE&page=2'])(
      'marks on %s the account the list is filtered by, apart from the screen',
      async (url) => {
        await open(url);
        await receive([wallet, account('Savings', 100)]);

        await vi.waitFor(() =>
          expect(marked()).toEqual([
            ['Lançamentos', 'page'],
            ['Wallet R$\u00a01.234,56', 'true'],
          ]),
        );
      },
    );

    it.each(['/transactions', '/transactions?accountId=other', '/accounts'])(
      'marks no account on %s',
      async (url) => {
        await open(url);
        await receive([wallet]);

        await vi.waitFor(() => expect(current().length).toBe(1));
        expect(link('1').hasAttribute('aria-current')).toBe(false);
      },
    );

    it('opens the list filtered by the account that is clicked, and moves the mark', async () => {
      await open('/');
      await receive([wallet, account('Savings', 100)]);
      const address = (): string => TestBed.inject(Router).url;

      link('1').click();
      await vi.waitFor(() => expect(link('1').getAttribute('aria-current')).toBe('true'));
      expect(address()).toBe('/transactions?accountId=1');

      link('Savings').click();
      await vi.waitFor(() => expect(link('Savings').getAttribute('aria-current')).toBe('true'));
      expect(link('1').hasAttribute('aria-current')).toBe(false);
      expect(address()).toBe('/transactions?accountId=Savings');

      find('app-sidebar a[href="/transactions"]')!.click();
      await vi.waitFor(() => expect(link('Savings').hasAttribute('aria-current')).toBe(false));
      expect(address()).toBe('/transactions');
    });

    const accounts = (): AccountService => TestBed.inject(AccountService);
    const transactions = (): TransactionService => TestBed.inject(TransactionService);
    const anAccount = {} as AccountData;
    const aTransaction = {} as TransactionData;

    it.each<[string, () => Observable<unknown>, string]>([
      ['adding an account', () => accounts().create(anAccount), '/api/v1/accounts'],
      ['changing an account', () => accounts().update('1', anAccount), '/api/v1/accounts/1'],
      ['archiving an account', () => accounts().deactivate('1'), '/api/v1/accounts/1/deactivate'],
      ['using one again', () => accounts().activate('1'), '/api/v1/accounts/1/activate'],
      ['adding a transaction', () => transactions().create(aTransaction), '/api/v1/transactions'],
      ['changing one', () => transactions().update('t1', aTransaction), '/api/v1/transactions/t1'],
      ['deleting one', () => transactions().delete('t1'), '/api/v1/transactions/t1'],
    ])('asks for the balances again after %s', async (_, save, url) => {
      await open();
      await receive([wallet]);

      save().subscribe();
      // Not before the change is saved, when the balance is still the old one.
      api.expectNone({ method: 'GET', url: '/api/v1/accounts' });
      api.expectOne(url).flush(null);
      await fixture.whenStable();
      // The old balance stays on screen until the new one arrives.
      expect(total()).toBe('R$\u00a01.234,56');
      await receive([{ ...wallet, currentBalance: 50 }]);

      expect(total()).toBe('R$\u00a050,00');
    });

    // 0 is a request that never got an answer. What is gone was deleted elsewhere.
    it.each([0, 404, 500, 503])(
      'asks for the balances again when a change fails with %s, which leaves them in doubt',
      async (status) => {
        await open();
        await receive([wallet]);

        transactions()
          .delete('t1')
          .subscribe({ error: () => undefined });
        api.expectOne('/api/v1/transactions/t1').flush(null, { status, statusText: 'Error' });

        await receive([{ ...wallet, currentBalance: 50 }]);
        expect(total()).toBe('R$\u00a050,00');
      },
    );

    it.each([400, 409, 429])(
      'does not ask again when the API refuses a change with %s',
      async (status) => {
        await open();
        await receive([wallet]);

        accounts()
          .create(anAccount)
          .subscribe({ error: () => undefined });
        api
          .expectOne({ method: 'POST', url: '/api/v1/accounts' })
          .flush(null, { status, statusText: 'Error' });
        await fixture.whenStable();

        api.expectNone('/api/v1/accounts');
      },
    );

    it('signs out from the foot of the menu', async () => {
      await open();
      await receive([]);

      find('app-sidebar .foot button')!.click();
      api.expectOne('/api/v1/auth/logout').flush(null);

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));
    });
  });

  // jsdom lays nothing out, so what can be checked is the rule that keeps the page in its place.
  it.each([375, 1280])(
    'does not let the padding push the end of a page away, at %s px',
    async (width) => {
      await open('/', width);
      if (width > 768) {
        await receive([]);
      }

      expect(getComputedStyle(find('mat-sidenav-content')!).boxSizing).toBe('border-box');
    },
  );

  describe('on a phone', () => {
    const label = (tab: Element): string => written(tab);
    const currentTabs = (): string[] => all('app-tabs [aria-current]').map(label);

    it.each([375, 768])(
      'has the tabs at the bottom instead of the sidebar, at %s px',
      async (width) => {
        await open('/', width);

        expect(all('app-tabs a').map((tab) => [label(tab), tab.getAttribute('href')])).toEqual([
          ['Resumo', '/'],
          ['Lançamentos', '/transactions'],
          ['Contas', '/accounts'],
          ['Anotar', '/transactions/new'],
        ]);
        expect(fixture.nativeElement.lastElementChild.tagName).toBe('APP-TABS');
        expect(find('mat-sidenav')).toBeNull();
        expect(find('app-sidebar')).toBeNull();
        expect(menuButton()).toBeNull();
        // afterEach fails if the balances were asked for.
      },
    );

    it('keeps at the top the way to the settings and the way out', async () => {
      await open('/', 375);

      expect(find('mat-toolbar a.user')!.getAttribute('href')).toBe('/settings');
      expect(find('mat-toolbar button[aria-label="Sair"]')).not.toBeNull();
    });

    it.each([
      ['/', 'Resumo'],
      ['/transactions', 'Lançamentos'],
      ['/transactions?accountId=1&page=2', 'Lançamentos'],
      ['/transactions/t1/edit', 'Lançamentos'],
      ['/transactions/new', 'Anotar'],
      ['/accounts', 'Contas'],
      ['/accounts/new', 'Contas'],
      ['/accounts/a1/edit', 'Contas'],
      // Categories and the profile are inside Contas.
      ['/categories', 'Contas'],
      ['/categories/new', 'Contas'],
      ['/categories/c1/edit', 'Contas'],
      ['/settings', 'Contas'],
    ])('marks on %s only the tab "%s"', async (url, tab) => {
      await open(url, 375);

      await vi.waitFor(() => expect(currentTabs()).toEqual([tab]));
    });

    it('opens a new transaction with "Anotar", and moves the mark', async () => {
      await open('/transactions', 375);

      find('app-tabs a[href="/transactions/new"]')!.click();

      await vi.waitFor(() => expect(currentTabs()).toEqual(['Anotar']));
      expect(TestBed.inject(Router).url).toBe('/transactions/new');
    });

    it('takes an open drawer away with the window narrowed to a phone', async () => {
      await open('/', 900);
      await receive([wallet]);
      menuButton()!.click();
      await fixture.whenStable();

      await resize(375);

      expect(find('mat-sidenav')).toBeNull();
      expect(find('.mat-drawer-backdrop.mat-drawer-shown')).toBeNull();
      expect(find('app-tabs')).not.toBeNull();

      await resize(1280);

      expect(find('app-tabs')).toBeNull();
      expect(find('mat-toolbar')).toBeNull();
      await receive([wallet]);
      expect(drawer().opened).toBe(true);
      expect(total()).toBe('R$\u00a01.234,56');
    });
  });
});
