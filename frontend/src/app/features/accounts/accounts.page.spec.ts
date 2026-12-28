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
    // Those of the page itself, without the tabs to the other pages of Ajustes.
    [...fixture.nativeElement.querySelectorAll('a')]
      .filter((link) => !link.closest('app-settings-tabs'))
      .map((link) => link.getAttribute('href'));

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
      expect(parts(items()[0], '.main > *')).toEqual(['Wallet', 'Saldo hoje: R$ 1.234,56']);
      expect(parts(items()[0], '.details > *')).toEqual(['Dinheiro', 'Saldo inicial: R$ 10,50']);
      expect(parts(items()[1], '.main > *')).toEqual([
        'Savings Arquivada',
        'Saldo hoje: -R$ 20,00',
      ]);
      expect(parts(items()[1], '.details > *')).toEqual(['Poupança', 'Saldo inicial: R$ 10,50']);
      expect(items().map((item) => item.classList.contains('archived'))).toEqual([false, true]);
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

      // Archived like the other one, it keeps its place before it.
      expect(parts(items()[0], '.mark')).toEqual(['Arquivada']);
      expect(parts(items()[0], '.item-actions > *')).toEqual(['Editar', 'Voltar a usar']);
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
    expect(rows()[0]).toContain('Dinheiro');
    expect(rows()[0]).toContain('R$\u00a010,50');
    expect(rows()[0]).not.toContain('Arquivada');
    expect(rows()[1]).toContain('Savings');
    expect(rows()[1]).toContain('Poupança');
    expect(rows()[1]).toContain('Arquivada');
  });

  it.each([
    ['a table', 1280, 'tbody tr', '.one-line'],
    ['a list', 390, 'li', '.name'],
  ])('puts the archived accounts at the end of %s', async (_, width, row, name) => {
    screen.resize(width);
    const old: Account = { ...savings, id: '3', name: 'Attic' };
    const bank: Account = { ...wallet, id: '4', name: 'Bank' };
    // By name, as the API sends them.
    await receiveAccounts([old, bank, savings, wallet]);

    const found = [...fixture.nativeElement.querySelectorAll(row)] as HTMLElement[];
    expect(
      found.map((item) => [
        item.querySelector(name)!.textContent!.replace('Arquivada', '').trim(),
        item.classList.contains('archived'),
        item.querySelector('.mark')?.textContent!.trim(),
      ]),
    ).toEqual([
      ['Bank', false, undefined],
      ['Wallet', false, undefined],
      ['Attic', true, 'Arquivada'],
      ['Savings', true, 'Arquivada'],
    ]);
  });

  it('moves an account to the end once it is archived', async () => {
    const bank: Account = { ...wallet, id: '4', name: 'Bank' };
    await receiveAccounts([bank, wallet]);

    buttons()[0].click();
    api.expectOne('/api/v1/accounts/4/deactivate').flush({ ...bank, active: false });
    await fixture.whenStable();

    expect(rows()[0]).toContain('Wallet');
    expect(rows()[1]).toContain('Bank');
    expect(rows()[1]).toContain('Arquivada');
  });

  it('has no column for what is in use or archived', async () => {
    await receiveAccounts([wallet, savings]);

    const titles = [...fixture.nativeElement.querySelectorAll('th')] as HTMLElement[];
    expect(titles.map((title) => title.textContent!.trim())).toEqual([
      'Nome',
      'Tipo',
      'Saldo inicial',
      'Saldo hoje',
      'Ações',
    ]);
    expect(text()).not.toContain('Em uso');
  });

  it('shows the current balance in the column after the initial balance', async () => {
    await receiveAccounts([wallet, { ...savings, currentBalance: -20 }]);
    const cells = (selector: string): string[] =>
      [...fixture.nativeElement.querySelectorAll(selector)].map((cell) => cell.textContent.trim());

    expect(cells('th').slice(2, 4)).toEqual(['Saldo inicial', 'Saldo hoje']);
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

    expect(text()).toContain('Nenhuma conta ainda. Comece pelo banco que você mais usa.');
    expect(text()).not.toContain('As contas não carregaram.');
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

    expect(text()).toContain('As contas não carregaram.');
    expect(text()).not.toContain('Nenhuma conta ainda. Comece pelo banco que você mais usa.');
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

    expect(rows()[0]).toContain('Arquivada');
    expect(rows()[0]).toContain('Voltar a usar');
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
      'A conta não voltou para a lista. Tente de novo.',
      'Fechar',
      { duration: 5000 },
    );
    expect(fixture.componentInstance.accounts()).toEqual([wallet, savings]);
    expect(buttons().map((button) => button.disabled)).toEqual([false, false]);
  });
});
