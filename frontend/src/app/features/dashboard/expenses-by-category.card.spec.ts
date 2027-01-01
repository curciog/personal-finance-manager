import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CategoryExpense } from './dashboard.service';
import { ExpensesByCategoryCard } from './expenses-by-category.card';

registerLocaleData(localePt);

describe('ExpensesByCategoryCard', () => {
  let fixture: ComponentFixture<ExpensesByCategoryCard>;
  let api: HttpTestingController;

  const food: CategoryExpense = { categoryId: 'c1', name: 'Food', color: '#EF6C00', total: 1200 };
  const bills: CategoryExpense = { categoryId: 'c2', name: 'Bills', color: '#123456', total: 600 };
  const fun: CategoryExpense = { categoryId: 'c3', name: 'Fun', color: '#8e24aa', total: 200 };
  const categories = [
    { id: 'c1', icon: 'restaurant' },
    { id: 'c2', icon: 'receipt_long' },
  ];

  const text = (selector: string): string =>
    fixture.nativeElement.querySelector(selector).textContent.replace(/\s+/g, ' ').trim();
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const rows = (): string[][] =>
    all('li').map((row) =>
      [...row.querySelectorAll('.name, .value')].map((cell) => cell.textContent!.trim()),
    );
  // How each drawing of the list begins.
  const drawings = (): string[] =>
    all('li path').map((path) => path.getAttribute('d')!.split(/[ a-zA-Z]/)[1]);
  const slices = (): string[][] =>
    all('.band span').map((slice) => [slice.style.flexGrow, slice.style.getPropertyValue('--c')]);

  const show = async (expenses: CategoryExpense[], current = true): Promise<void> => {
    fixture.componentRef.setInput('expenses', expenses);
    fixture.componentRef.setInput('month', '2026-12');
    fixture.componentRef.setInput('current', current);
    await fixture.whenStable();
  };
  const receiveCategories = async (): Promise<void> => {
    api.expectOne('/api/v1/categories').flush(categories);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    });
    fixture = TestBed.createComponent(ExpensesByCategoryCard);
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('names the month and what was spent in it so far', async () => {
    await show([food, bills, fun]);
    await receiveCategories();

    expect(text('h2')).toBe('Para onde foi em dezembro');
    expect(text('.total')).toBe('R$ 2.000,00');
    expect(text('.until')).toBe('gastos até hoje');
  });

  it('names a past month instead of today', async () => {
    await show([food], false);
    await receiveCategories();

    expect(text('.until')).toBe('gastos em dezembro');
  });

  it('lists the name and value of each category, in the order received', async () => {
    await show([food, bills, fun]);
    await receiveCategories();

    expect(rows()).toEqual([
      ['Food', '1.200,00'],
      ['Bills', '600,00'],
      ['Fun', '200,00'],
    ]);
    // Without it Safari does not call a list without bullets a list.
    expect(all('ul')[0].getAttribute('role')).toBe('list');
  });

  it('draws the band in the share and color of each, with nothing to read', async () => {
    await show([food, bills, fun]);
    await receiveCategories();

    expect(slices()).toEqual([
      ['60', 'var(--alimentacao)'],
      ['30', '#123456'],
      ['10', 'var(--lazer)'],
    ]);
    expect(all('.band')[0].getAttribute('aria-hidden')).toBe('true');
    expect(all('.band')[0].textContent!.trim()).toBe('');
  });

  it.each([
    [12, 12, 'c12'],
    [40, 12, 'Demais categorias'],
  ])('draws %i categories in %i slices, and lists them all', async (count, drawn, last) => {
    await show(
      Array.from({ length: count }, (_, i) => ({
        categoryId: `c${i + 1}`,
        name: `c${i + 1}`,
        color: '#123456',
        total: 10,
      })),
    );
    await receiveCategories();

    const slices = all('.band span');
    expect(slices.length).toBe(drawn);
    expect(slices.at(-1)!.title).toBe(last);
    // Nothing is left out of the band.
    const shares = slices.reduce((sum, slice) => sum + Number(slice.style.flexGrow), 0);
    expect(shares).toBeCloseTo(100);
    expect(rows().length).toBe(count);
  });

  it('draws the icon of each from the list of categories, and Outros for one not in it', async () => {
    await show([food, bills, fun]);
    await receiveCategories();

    // Alimentação, Contas da casa and Outros.
    expect(drawings()).toEqual(['7', '13', '6']);
  });

  it('draws Outros, and keeps names and values, when the list of categories fails', async () => {
    await show([food, bills]);

    api.expectOne('/api/v1/categories').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(drawings()).toEqual(['6', '6']);
    expect(rows()).toEqual([
      ['Food', '1.200,00'],
      ['Bills', '600,00'],
    ]);
  });

  it('says there are no expenses, in place of the band and the list', async () => {
    await show([]);
    await receiveCategories();

    expect(text('.empty')).toBe('Nenhum gasto neste mês.');
    expect(all('.spent, .band, ul')).toEqual([]);
  });

  it('follows the expenses when they change, without asking for the categories again', async () => {
    await show([food, fun]);
    await receiveCategories();

    await show([bills]);

    expect(rows()).toEqual([['Bills', '600,00']]);
    expect(slices()).toEqual([['100', '#123456']]);
    expect(drawings()).toEqual(['13']);
  });
});
