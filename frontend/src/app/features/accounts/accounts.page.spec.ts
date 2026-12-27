import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { fakeScreen } from '../../shared/screen.fake';
import { Account } from './account.service';
import { AccountsPage } from './accounts.page';

describe('AccountsPage', () => {
  let fixture: ComponentFixture<AccountsPage>;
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
  const savings: Account = { ...wallet, id: '2', name: 'Savings', type: 'SAVINGS', active: false };

  const text = (): string => fixture.nativeElement.textContent;
  const rows = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row) => row.textContent);
  const buttons = (): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll('tbody button'),
  ];

  const links = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('a')].map((link) => link.getAttribute('href'));

  const receiveAccounts = async (accounts: Account[]): Promise<void> => {
    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();
  };

  beforeEach(() => {
    screen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    fixture = TestBed.createComponent(AccountsPage);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  describe('on a small screen', () => {
    const items = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('li')];
    const parts = (item: HTMLElement, selector: string): string[] =>
      [...item.querySelectorAll(selector)].map((part) =>
        part.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const table = (): HTMLElement | null => fixture.nativeElement.querySelector('table');

    beforeEach(() => screen.resize(390));

    it('lists the accounts, with name and current balance first', async () => {
      await receiveAccounts([wallet, { ...savings, currentBalance: -20 }]);

      expect(table()).toBeNull();
      expect(items().map((item) => item.parentElement!.tagName)).toEqual(['UL', 'UL']);
      expect(parts(items()[0], '.main > *')).toEqual(['Wallet', 'Current balance: R$ 1.234,56']);
      expect(parts(items()[0], '.details > *')).toEqual([
        'Cash',
        'Initial balance: R$ 10,50',
        'Active',
      ]);
      expect(parts(items()[1], '.main > *')).toEqual(['Savings', 'Current balance: -R$ 20,00']);
      expect(parts(items()[1], '.details > *')).toEqual([
        'Savings',
        'Initial balance: R$ 10,50',
        'Inactive',
      ]);
    });

    it('keeps the description with the name', async () => {
      await receiveAccounts([{ ...wallet, description: 'In my pocket' }]);

      expect(parts(items()[0], '.main .description')).toEqual(['In my pocket']);
    });

    it('has the Edit and Deactivate of each account, and they work', async () => {
      await receiveAccounts([wallet, savings]);

      const actions = items()[0].querySelectorAll('.item-actions > *');
      expect(actions[0].getAttribute('href')).toBe('/accounts/1/edit');
      (actions[1] as HTMLButtonElement).click();
      api.expectOne('/api/v1/accounts/1/deactivate').flush({ ...wallet, active: false });
      await fixture.whenStable();

      expect(parts(items()[0], '.details > *')).toContain('Inactive');
      expect(parts(items()[0], '.item-actions > *')).toEqual(['Edit', 'Reactivate']);
    });

    it.each([
      [768, false],
      [769, true],
    ])('at %s px shows a table: %s', async (width, isTable) => {
      screen.resize(width);
      await receiveAccounts([wallet]);

      expect(table() !== null).toBe(isTable);
      expect(items().length).toBe(isTable ? 0 : 1);
    });
  });

  it('shows the accounts received from the API', async () => {
    await receiveAccounts([wallet, savings]);

    expect(rows().length).toBe(2);
    expect(rows()[0]).toContain('Wallet');
    expect(rows()[0]).toContain('Cash');
    expect(rows()[0]).toContain('R$\u00a010,50');
    expect(rows()[0]).toContain('Active');
    expect(rows()[1]).toContain('Savings');
    expect(rows()[1]).toContain('Inactive');
  });

  it('shows the current balance in the column after the initial balance', async () => {
    await receiveAccounts([wallet, { ...savings, currentBalance: -20 }]);
    const cells = (selector: string): string[] =>
      [...fixture.nativeElement.querySelectorAll(selector)].map((cell) => cell.textContent.trim());

    expect(cells('th').slice(2, 4)).toEqual(['Initial balance', 'Current balance']);
    expect(cells('tbody tr:nth-child(1) td').slice(2, 4)).toEqual([
      'R$\u00a010,50',
      'R$\u00a01.234,56',
    ]);
    expect(cells('tbody tr:nth-child(2) td').slice(2, 4)).toEqual([
      'R$\u00a010,50',
      '-R$\u00a020,00',
    ]);
  });

  it('shows a message when there are no accounts', async () => {
    await receiveAccounts([]);

    expect(text()).toContain('You do not have any accounts yet.');
    expect(text()).not.toContain('Could not load your accounts.');
  });

  it.each([
    ['there are accounts', [wallet, savings]],
    ['the list is empty', []],
  ])('links to the new account page when %s', async (_, accounts) => {
    await receiveAccounts(accounts);

    expect(links()).toContain('/accounts/new');
  });

  it('links each row to its edit page', async () => {
    await receiveAccounts([wallet, savings]);

    expect(links()).toEqual(['/accounts/new', '/accounts/1/edit', '/accounts/2/edit']);
  });

  it('shows an error instead of the empty message when loading fails', async () => {
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(text()).toContain('Could not load your accounts.');
    expect(text()).not.toContain('You do not have any accounts yet.');
  });

  it('sends only one request when the button is clicked twice', async () => {
    await receiveAccounts([wallet, savings]);
    const [button] = buttons();
    button.click();
    button.click();

    expect(api.match('/api/v1/accounts/1/deactivate')).toHaveLength(1);
  });

  it('disables only the button of the account being updated', async () => {
    await receiveAccounts([wallet, savings]);
    buttons()[0].click();
    await fixture.whenStable();

    expect(buttons().map((button) => button.disabled)).toEqual([true, false]);
    api.expectOne('/api/v1/accounts/1/deactivate');
  });

  it('updates only the row of the deactivated account', async () => {
    await receiveAccounts([wallet, savings]);
    const savingsRow = rows()[1];
    buttons()[0].click();
    api.expectOne('/api/v1/accounts/1/deactivate').flush({ ...wallet, active: false });
    await fixture.whenStable();

    expect(rows()[0]).toContain('Inactive');
    expect(rows()[0]).toContain('Reactivate');
    expect(rows()[1]).toBe(savingsRow);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false]);
  });

  it('warns and releases the button when the update fails', async () => {
    await receiveAccounts([wallet, savings]);
    const openSnackBar = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    buttons()[1].click();
    api
      .expectOne('/api/v1/accounts/2/activate')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(openSnackBar).toHaveBeenCalledWith(
      'Could not reactivate the account. Please try again.',
      'Close',
      { duration: 5000 },
    );
    expect(fixture.componentInstance.accounts()).toEqual([wallet, savings]);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false]);
  });
});
