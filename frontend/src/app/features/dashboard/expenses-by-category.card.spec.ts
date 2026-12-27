import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart as FakeChart } from '../../shared/chart-js.fake';
import { CategoryExpense } from './dashboard.service';
import { ExpensesByCategoryCard } from './expenses-by-category.card';

vi.mock('chart.js', () => import('../../shared/chart-js.fake'));

describe('ExpensesByCategoryCard', () => {
  let fixture: ComponentFixture<ExpensesByCategoryCard>;

  const food: CategoryExpense = { categoryId: 'c1', name: 'Food', color: '#e53935', total: 1200 };
  // The same color as Food, as two categories can have.
  const bills: CategoryExpense = { categoryId: 'c2', name: 'Bills', color: '#e53935', total: 600 };
  const fun: CategoryExpense = { categoryId: 'c3', name: 'Fun', color: '#1e88e5', total: 200 };

  const text = (): string => fixture.nativeElement.textContent;
  const rows = (): string[][] =>
    [...fixture.nativeElement.querySelectorAll('li')].map((row) =>
      [...row.querySelectorAll('span:not(.color)')].map((cell) => cell.textContent.trim()),
    );
  const chart = (): FakeChart | undefined => FakeChart.shown[0];
  const show = async (expenses: CategoryExpense[]): Promise<void> => {
    fixture.componentRef.setInput('expenses', expenses);
    await fixture.whenStable();
  };
  const create = async (expenses: CategoryExpense[]): Promise<void> => {
    fixture = TestBed.createComponent(ExpensesByCategoryCard);
    await show(expenses);
  };

  beforeEach(() => {
    FakeChart.made.length = 0;
  });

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

  it('marks each name with the color of its category, hidden from screen readers', async () => {
    await create([food, bills, fun]);

    const marks: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('li .color')];
    expect(marks.map((mark) => mark.style.backgroundColor)).toEqual([
      'rgb(229, 57, 53)',
      'rgb(229, 57, 53)',
      'rgb(30, 136, 229)',
    ]);
    expect(marks.map((mark) => mark.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
  });

  it('draws a doughnut with the colors of the categories, without a legend of its own', async () => {
    await create([food, fun]);

    expect(chart()!.type).toBe('doughnut');
    expect(chart()!.data).toEqual({
      labels: ['Food', 'Fun'],
      datasets: [{ data: [1200, 200], backgroundColor: ['#e53935', '#1e88e5'] }],
    });
    expect(chart()!.options.plugins!.legend!.display).toBe(false);
    expect(chart()!.canvas.getAttribute('aria-label')).toContain(
      'The list that follows has the values.',
    );
  });

  it('shows the values in BRL when hovering the chart', async () => {
    await create([food]);

    const label = chart()!.options.plugins!.tooltip!.callbacks!.label as unknown as (item: {
      raw: number;
    }) => string;

    expect(label({ raw: 1200 })).toBe(' R$\u00a01.200,00');
  });

  it('says there are no expenses, in place of the chart', async () => {
    await create([]);

    expect(text()).toContain('No expenses in this month.');
    expect(chart()).toBeUndefined();
    expect(fixture.nativeElement.querySelector('ul')).toBeNull();
  });

  it('follows the expenses when they change', async () => {
    await create([food, fun]);

    await show([bills]);

    expect(rows()).toEqual([['Bills', 'R$\u00a0600,00', '100%']]);
    expect(chart()!.data.labels).toEqual(['Bills']);
  });

  it('destroys the chart when the expenses run out, and when it leaves the screen', async () => {
    await create([food]);
    const first = chart()!;

    await show([]);
    expect(first.destroyed).toBe(true);

    await show([fun]);
    const second = chart()!;
    fixture.destroy();
    expect(second.destroyed).toBe(true);
  });
});
