import type { ChartConfiguration } from 'chart.js';

// Stands in for chart.js in the tests: jsdom cannot draw on a canvas. A spec takes it with
//   vi.mock('chart.js', () => import('<path>/chart-js.fake'));
// It keeps what it was given, to be looked at, and behaves like the library where that matters.
export class Chart {
  // The ids of what was registered.
  static readonly registered: string[] = [];
  // Every chart created, the destroyed ones too. A spec empties it before each test.
  static readonly made: Chart[] = [];

  static get shown(): Chart[] {
    return Chart.made.filter((chart) => !chart.destroyed);
  }

  static register(...parts: { id: string }[]): void {
    Chart.registered.push(...parts.map((part) => part.id));
  }

  readonly type: string;
  data: ChartConfiguration['data'];
  options: NonNullable<ChartConfiguration['options']>;
  updates = 0;
  destroyed = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    config: ChartConfiguration,
  ) {
    if (Chart.shown.some((chart) => chart.canvas === canvas)) {
      throw new Error('Canvas is already in use.');
    }
    this.type = (config as { type: string }).type;
    this.data = config.data;
    this.options = config.options ?? {};
    // The library writes into the options it gets.
    this.options.plugins ??= {};
    Chart.made.push(this);
  }

  update(): void {
    this.updates++;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

export const ArcElement = { id: 'arc' };
export const BarController = { id: 'barController' };
export const BarElement = { id: 'bar' };
export const CategoryScale = { id: 'category' };
export const DoughnutController = { id: 'doughnutController' };
export const Legend = { id: 'legend' };
export const LinearScale = { id: 'linear' };
export const Tooltip = { id: 'tooltip' };
