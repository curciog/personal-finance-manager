import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart as FakeChart } from '../../shared/chart-js.fake';
import { fakeScreen } from '../../shared/screen.fake';
import { MonthlyTotal } from './dashboard.service';
import { MonthlyTotalsCard } from './monthly-totals.card';

vi.mock('chart.js', () => import('../../shared/chart-js.fake'));

describe('MonthlyTotalsCard', () => {
  let fixture: ComponentFixture<MonthlyTotalsCard>;

  const zeros: MonthlyTotal[] = [
    '2025-08',
    '2025-09',
    '2025-10',
    '2025-11',
    '2025-12',
    '2026-01',
  ].map((month) => ({ month, income: 0, expense: 0 }));
  const totals: MonthlyTotal[] = zeros.map((total, index) => ({
    ...total,
    income: 1000 + index,
    expense: index * 10,
  }));
  const names = ['ago. 2025', 'set. 2025', 'out. 2025', 'nov. 2025', 'dez. 2025', 'jan. 2026'];

  const text = (): string => fixture.nativeElement.textContent;
  const table = (): HTMLTableElement | null => fixture.nativeElement.querySelector('table');
  const rows = (): string[][] =>
    [...table()!.querySelectorAll('tr')].map((row) =>
      [...row.querySelectorAll('th, td')].map((cell) => cell.textContent!.trim()),
    );
  const chart = (): FakeChart | undefined => FakeChart.shown[0];
  const show = async (value: MonthlyTotal[]): Promise<void> => {
    fixture.componentRef.setInput('totals', value);
    await fixture.whenStable();
  };
  const create = async (value: MonthlyTotal[]): Promise<void> => {
    fixture = TestBed.createComponent(MonthlyTotalsCard);
    await show(value);
  };

  // Made-up colors, which the chart can only have read from the variables of the app.
  const root = document.documentElement.style;
  const paint = (income: string, expense: string, text: string, line: string): void => {
    root.setProperty('--app-income-color', income);
    root.setProperty('--app-expense-color', expense);
    root.setProperty('--tinta-2', text);
    root.setProperty('--linha', line);
  };
  // Where each color went: the two bars, the legend and the axes, and the lines of both axes.
  const colors = () => {
    const { data, options } = chart()!;
    const { x, y } = options.scales as Record<
      string,
      Record<'ticks' | 'grid' | 'border', { color: string }>
    >;
    return {
      bars: data.datasets.map((dataset) => dataset.backgroundColor),
      text: [options.plugins!.legend!.labels!.color, x['ticks'].color, y['ticks'].color],
      lines: [x['grid'].color, x['border'].color, y['grid'].color, y['border'].color],
    };
  };
  const painted = (income: string, expense: string, text: string, line: string) => ({
    bars: [income, expense],
    text: Array(3).fill(text),
    lines: Array(4).fill(line),
  });
  let screen: ReturnType<typeof fakeScreen>;

  beforeEach(() => {
    screen = fakeScreen();
    TestBed.configureTestingModule({ providers: [screen.provider] });
    FakeChart.made.length = 0;
    paint('#111111', '#222222', '#333333', '#444444');
  });
  afterEach(() => {
    root.cssText = '';
    document.documentElement.removeAttribute('data-tema');
  });

  it('takes the colors of its bars, texts and lines from the theme', async () => {
    await create(totals);

    expect(colors()).toEqual(painted('#111111', '#222222', '#333333', '#444444'));
  });

  it('draws again, in the new colors, when the system changes its theme', async () => {
    await create(totals);
    const drawn = chart()!;

    paint('#555555', '#666666', '#777777', '#888888');
    screen.darken();
    await fixture.whenStable();

    // The same chart, told to draw again.
    expect(chart()).toBe(drawn);
    expect(drawn.updates).toBe(1);
    expect(colors()).toEqual(painted('#555555', '#666666', '#777777', '#888888'));

    paint('#111111', '#222222', '#333333', '#444444');
    screen.darken(false);
    await fixture.whenStable();

    expect(colors()).toEqual(painted('#111111', '#222222', '#333333', '#444444'));
  });

  it('draws again when a theme is forced on the page, and when it is no longer', async () => {
    await create(totals);

    paint('#555555', '#666666', '#777777', '#888888');
    document.documentElement.setAttribute('data-tema', 'escuro');

    await vi.waitFor(() =>
      expect(colors()).toEqual(painted('#555555', '#666666', '#777777', '#888888')),
    );

    paint('#111111', '#222222', '#333333', '#444444');
    document.documentElement.removeAttribute('data-tema');

    await vi.waitFor(() =>
      expect(colors()).toEqual(painted('#111111', '#222222', '#333333', '#444444')),
    );
  });

  it('keeps the months and the values when the theme changes', async () => {
    await create(totals);
    const values = () => ({
      months: chart()!.data.labels,
      values: chart()!.data.datasets.map((dataset) => dataset.data),
    });
    const before = values();

    paint('#555555', '#666666', '#777777', '#888888');
    screen.darken();
    await fixture.whenStable();

    expect(values()).toEqual(before);
  });

  it('draws in the colors of the theme chosen while there was no chart', async () => {
    await create(zeros);

    paint('#555555', '#666666', '#777777', '#888888');
    screen.darken();
    await show(totals);

    expect(colors()).toEqual(painted('#555555', '#666666', '#777777', '#888888'));
  });

  it('stops watching the theme once it leaves the screen', async () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    await create(totals);
    const call = observe.mock.calls.findIndex(([, options]) =>
      options?.attributeFilter?.includes('data-tema'),
    );
    const disconnect = vi.spyOn(observe.mock.contexts[call] as MutationObserver, 'disconnect');
    observe.mockRestore();
    expect(screen.watchesTheme()).toBe(true);

    fixture.destroy();

    expect(screen.watchesTheme()).toBe(false);
    expect(disconnect).toHaveBeenCalled();
  });

  it('draws income beside expenses, in their colors, month by month, with a legend', async () => {
    await create(totals);

    expect(chart()!.type).toBe('bar');
    expect(chart()!.data).toEqual({
      labels: names,
      datasets: [
        {
          label: 'Receita',
          data: [1000, 1001, 1002, 1003, 1004, 1005],
          backgroundColor: '#111111',
        },
        { label: 'Gasto', data: [0, 10, 20, 30, 40, 50], backgroundColor: '#222222' },
      ],
    });
    expect(chart()!.options.plugins!.legend?.display).not.toBe(false);
    expect(chart()!.canvas.getAttribute('aria-label')).toContain(
      'A tabela a seguir traz os valores.',
    );
  });

  it('shows the values in BRL when hovering the chart', async () => {
    await create(totals);

    const label = chart()!.options.plugins!.tooltip!.callbacks!.label as unknown as (item: {
      dataset: { label: string };
      raw: number;
    }) => string;

    expect(label({ dataset: { label: 'Receita' }, raw: 1234.5 })).toBe(
      ' Receita: R$\u00a01.234,50',
    );
  });

  it('gives screen readers a table with the same numbers', async () => {
    await create(totals);

    expect(rows()).toEqual([
      ['Mês', 'Receita', 'Gasto'],
      ...names.map((name, index) => [name, `R$\u00a01.00${index},00`, `R$\u00a0${index * 10},00`]),
    ]);
    expect(table()!.parentElement!.classList).toContain('screen-reader-only');
  });

  it('says so, in place of the chart and the table, when the six months are zero', async () => {
    await create(zeros);

    expect(text()).toContain('Nenhuma receita ou gasto nesses seis meses.');
    expect(chart()).toBeUndefined();
    expect(table()).toBeNull();
  });

  it.each(['income', 'expense'])('draws the chart for a single %s', async (kind) => {
    await create(zeros.map((total, index) => (index === 0 ? { ...total, [kind]: 0.01 } : total)));

    expect(chart()).toBeDefined();
    expect(text()).not.toContain('Nenhuma receita ou gasto');
  });

  it('follows the totals when they change', async () => {
    await create(zeros);

    await show(totals);

    expect(chart()!.data.labels).toEqual(names);
    expect(rows().length).toBe(7);
  });

  it('destroys the chart when the totals run out, and when it leaves the screen', async () => {
    await create(totals);
    const first = chart()!;

    await show(zeros);
    expect(first.destroyed).toBe(true);

    await show(totals);
    const second = chart()!;
    fixture.destroy();
    expect(second.destroyed).toBe(true);
  });
});
