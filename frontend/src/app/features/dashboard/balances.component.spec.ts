import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HiddenValues } from '../../core/hidden-values';
import { BalancesComponent } from './balances.component';

describe('BalancesComponent', () => {
  let fixture: ComponentFixture<BalancesComponent>;
  let api: HttpTestingController;

  const account = (name: string, currentBalance: number, active = true) => ({
    id: name,
    name,
    currentBalance,
    active,
  });
  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const total = (): string => find('.total')!.textContent!.trim();
  // Each name with its balance.
  const rows = (): string[] =>
    [...fixture.nativeElement.querySelectorAll('dt')].map(
      (name: HTMLElement) => `${name.textContent} ${name.nextElementSibling!.textContent}`,
    );

  const receive = async (...accounts: object[]): Promise<void> => {
    api.expectOne('/api/v1/accounts').flush(accounts);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(BalancesComponent);
    fixture.componentRef.setInput('total', 17483.85);
    api = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => api.verify());

  it('shows the total and the balance of each account in use, the largest first', async () => {
    await receive(account('Carteira', -85), account('Itaú', 4042.6), account('Velha', 0, false));

    expect(find('app-stone h2')!.textContent).toBe('Nas suas contas hoje');
    expect(total()).toBe('R$\u00a017.483,85');
    expect(rows()).toEqual(['Itaú 4.042,60', 'Carteira -85,00']);
    expect(find('a')).toBeNull();
  });

  it('tells the style how wide the total is, and nothing of it while hidden', async () => {
    await receive();
    const ems = (): string => find('.total')!.style.getPropertyValue('--ems');
    // 1.4, and five figures and a dot.
    expect(Number(ems())).toBeCloseTo(4.49);

    fixture.componentRef.setInput('total', 1234567.89);
    await fixture.whenStable();
    expect(Number(ems())).toBeCloseTo(5.9);

    TestBed.inject(HiddenValues).toggle();
    await fixture.whenStable();
    expect(ems()).toBe('');

    TestBed.inject(HiddenValues).toggle();
  });

  it('keeps the minus sign of a negative total before the currency', async () => {
    fixture.componentRef.setInput('total', -50);
    await receive();

    expect(total()).toBe('-R$\u00a050,00');
  });

  it('shows all of four accounts, without a link', async () => {
    await receive(account('A', 4), account('B', 3), account('C', 2), account('D', 1));

    expect(rows().length).toBe(4);
    expect(find('a')).toBeNull();
  });

  it('shows the four largest of more than four, and a link to Contas', async () => {
    await receive(
      account('A', 1),
      account('B', 50),
      account('C', 40),
      account('D', 30),
      account('E', 20),
    );

    expect(rows()).toEqual(['B 50,00', 'C 40,00', 'D 30,00', 'E 20,00']);
    expect(find('a')!.textContent).toBe('Ver todas');
    expect(find('a')!.getAttribute('href')).toBe('/accounts');
  });

  it('adds up the archived accounts on a line of their own', async () => {
    await receive(account('A', 1), account('Old', 10.5, false), account('Older', 2, false));

    expect(rows()).toEqual(['A 1,00', 'Arquivadas 12,50']);
  });

  it('adds up, with the archived ones, to the total', async () => {
    fixture.componentRef.setInput('total', 100.3);
    await receive(account('A', 100.1), account('B', -20.2), account('Old', 20.4, false));

    const cents = [...fixture.nativeElement.querySelectorAll('dd')].map((balance: HTMLElement) =>
      Math.round(Number(balance.textContent!.replace(/\./g, '').replace(',', '.')) * 100),
    );
    expect(cents.reduce((sum, value) => sum + value)).toBe(10030);
    expect(total()).toBe('R$\u00a0100,30');
  });

  it('keeps the line of the archived after the four largest of many accounts', async () => {
    await receive(
      account('A', -5),
      account('Old', 999, false),
      account('B', 0),
      account('C', 3),
      account('D', 2),
      account('E', 1),
    );

    expect(rows()).toEqual(['C 3,00', 'D 2,00', 'E 1,00', 'B 0,00', 'Arquivadas 999,00']);
    expect(find('a')!.textContent).toBe('Ver todas');
  });

  it('has no line for archived accounts that cancel out', async () => {
    await receive(account('X', 0.1, false), account('Y', 0.2, false), account('Z', -0.3, false));

    expect(rows()).toEqual([]);
  });

  it('keeps the total when the accounts fail, and loads them on Try again', async () => {
    api.expectOne('/api/v1/accounts').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(total()).toBe('R$\u00a017.483,85');
    expect(find('[role=alert] p')!.textContent).toBe('As contas não carregaram.');

    find('button')!.click();
    await receive(account('A', 1));

    expect(find('[role=alert]')).toBeNull();
    expect(rows()).toEqual(['A 1,00']);
  });
});
