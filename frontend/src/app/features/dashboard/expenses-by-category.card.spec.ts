import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CategoryExpense } from './dashboard.service';
import { ExpensesByCategoryCard } from './expenses-by-category.card';

describe('ExpensesByCategoryCard', () => {
  let fixture: ComponentFixture<ExpensesByCategoryCard>;

  const food: CategoryExpense = { categoryId: 'c1', name: 'Food', color: '#e53935', total: 1200 };
  const bills: CategoryExpense = { categoryId: 'c2', name: 'Bills', color: '#43a047', total: 600 };
  const fun: CategoryExpense = { categoryId: 'c3', name: 'Fun', color: '#1e88e5', total: 200 };

  const text = (): string => fixture.nativeElement.textContent;
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const rows = (): string[][] =>
    all('li').map((row) =>
      [...row.querySelectorAll('.name, .value, .share')].map((cell) => cell.textContent!.trim()),
    );
  // As wide as written on each bar, in percent of the line.
  const bars = (): number[] => all('li .bar').map((bar) => parseFloat(bar.style.width));
  const show = async (expenses: CategoryExpense[]): Promise<void> => {
    fixture.componentRef.setInput('expenses', expenses);
    await fixture.whenStable();
  };
  const create = async (expenses: CategoryExpense[]): Promise<void> => {
    fixture = TestBed.createComponent(ExpensesByCategoryCard);
    await show(expenses);
  };

  it('lists name, value in BRL and percentage of each category, in the order received', async () => {
    await create([food, bills, fun]);

    expect(rows()).toEqual([
      ['Food', 'R$\u00a01.200,00', '60%'],
      ['Bills', 'R$\u00a0600,00', '30%'],
      ['Fun', 'R$\u00a0200,00', '10%'],
    ]);
  });

  it('gives the percentages one decimal place', async () => {
    await create([food, { ...bills, total: 1200 }, { ...fun, total: 1200 }]);

    expect(rows().map((row) => row[2])).toEqual(['33,3%', '33,3%', '33,3%']);
  });

  // Not to the sum of all, which would leave every bar short when there are many categories.
  it('draws each bar in proportion to the largest category', async () => {
    await create([food, bills, fun]);

    const [first, second, third] = bars();
    expect(first).toBe(100);
    expect(second).toBe(50);
    expect(third).toBeCloseTo(16.67, 1);
  });

  // The API sends the largest first, but the bars do not count on it.
  it('measures each bar against the largest, wherever it comes', async () => {
    await create([fun, food, bills]);

    const [first, second, third] = bars();
    expect(first).toBeCloseTo(16.67, 1);
    expect(second).toBe(100);
    expect(third).toBe(50);
  });

  it('draws the bars thin, in the color of the data, and never too short to be seen', async () => {
    await create([food, { ...fun, total: 0.01 }]);
    const bar = all('li .bar')[1];

    // jsdom works out no color from a variable, so this one is read from the rule of the bar.
    const rules = [...document.styleSheets].flatMap((sheet) => [
      ...sheet.cssRules,
    ]) as CSSStyleRule[];
    const background = rules
      .filter((rule) => rule.selectorText && bar.matches(rule.selectorText))
      .map((rule) => rule.style.getPropertyValue('background'));
    expect(background.filter(Boolean)).toEqual(['var(--dado)']);
    expect(getComputedStyle(bar).height).toBe('4px');
    expect(getComputedStyle(bar).minWidth).toBe('4px');
  });

  it('gives the categories no color of their own, and the bars nothing to read', async () => {
    await create([food, bills, fun]);

    expect(all('li *').filter((part) => part.style.backgroundColor || part.style.color)).toEqual(
      [],
    );
    expect(all('li .bar').map((bar) => [bar.getAttribute('aria-hidden'), bar.textContent])).toEqual(
      [
        ['true', ''],
        ['true', ''],
        ['true', ''],
      ],
    );
  });

  // Without it Safari does not call a list without bullets a list.
  it('is a list to a screen reader, with no drawing on a canvas', async () => {
    await create([food]);

    expect(all('ul')[0].getAttribute('role')).toBe('list');
    expect(all('canvas')).toEqual([]);
  });

  it('says there are no expenses, in place of the list', async () => {
    await create([]);

    expect(text()).toContain('Nenhum gasto neste mês.');
    expect(all('ul')).toEqual([]);
  });

  it('follows the expenses when they change', async () => {
    await create([food, fun]);

    await show([bills]);

    expect(rows()).toEqual([['Bills', 'R$\u00a0600,00', '100%']]);
    expect(bars()).toEqual([100]);
  });
});
