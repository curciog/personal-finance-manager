import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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

  afterEach(() => api.verify());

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
        '/settings',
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

    it('shows that the balances are loading, without a total that would be wrong', async () => {
      await open();

      expect(written(find('app-sidebar [role="status"]')!)).toBe('Carregando as contas...');
      expect(find('app-sidebar .total .sum')).toBeNull();
      await receive([]);
      expect(find('app-sidebar [role="status"]')).toBeNull();
      expect(total()).toBe('R$\u00a00,00');
    });

    it('offers to ask again when the balances do not arrive', async () => {
      await open();
      api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Error' });
      await fixture.whenStable();

      expect(written(find('app-sidebar [role="alert"] p')!)).toBe('As contas não carregaram.');
      expect(find('app-sidebar .total .sum')).toBeNull();

      find('app-sidebar [role="alert"] button')!.click();
      await receive([wallet]);

      expect(find('app-sidebar [role="alert"]')).toBeNull();
      expect(total()).toBe('R$\u00a01.234,56');
    });

    it.each([
      ['/', 'Resumo'],
      ['/transactions?type=EXPENSE&page=2', 'Lançamentos'],
      ['/transactions/new', 'Lançamentos'],
      ['/accounts', 'Saldo nas contas'],
      ['/accounts/a1/edit', 'Saldo nas contas'],
      ['/accounts/new', 'Adicionar conta'],
      ['/settings', 'Ajustes'],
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

      find('app-sidebar a[href="/accounts"]')!.click();
      await vi.waitFor(() => expect(current()).toEqual(['Saldo nas contas R$\u00a00,00']));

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

    it('signs out from the foot of the menu', async () => {
      await open();
      await receive([]);

      find('app-sidebar button[type="button"]')!.click();
      api.expectOne('/api/v1/auth/logout').flush(null);

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));
    });
  });

  it('keeps the bar and the menu of before on a phone, without asking for balances', async () => {
    await open('/', 390);

    expect(find('app-sidebar')).toBeNull();
    expect(find('mat-toolbar button[aria-label="Abrir menu"]')).not.toBeNull();
    expect(all('mat-nav-list a').map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/accounts',
      '/categories',
      '/transactions',
    ]);

    // The window is widened.
    screen.resize(1280);
    await fixture.whenStable();

    expect(find('mat-toolbar')).toBeNull();
    await receive([wallet]);
    expect(total()).toBe('R$\u00a01.234,56');
  });
});
