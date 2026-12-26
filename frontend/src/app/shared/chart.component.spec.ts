import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart } from 'chart.js';
import { ChartComponent, ChartData, ChartOptions, ChartType } from './chart.component';

// jsdom cannot draw. With a context that accepts everything, the library itself runs.
function drawNothing(this: HTMLCanvasElement) {
  const canvas = this;
  return new Proxy({} as Record<string | symbol, unknown>, {
    get: (context, key) => {
      if (key === 'canvas') {
        return canvas;
      }
      return key in context ? context[key] : () => ({ width: 0 });
    },
  });
}

// jsdom lacks it, and the library uses it to follow the size of the screen.
class NoResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

describe('ChartComponent', () => {
  let fixture: ComponentFixture<ChartComponent>;

  const january: ChartData = { labels: ['January'], datasets: [{ data: [10] }] };
  const february: ChartData = { labels: ['February'], datasets: [{ data: [20] }] };
  const still: ChartOptions = { animation: false };

  const canvas = (): HTMLCanvasElement => fixture.nativeElement.querySelector('canvas');
  const chart = () => Chart.getChart(canvas())!;
  const set = async (name: string, value: unknown): Promise<void> => {
    fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  };
  const create = async (type: ChartType, options: ChartOptions = still): Promise<void> => {
    fixture = TestBed.createComponent(ChartComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('data', january);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('description', 'Expenses by category');
    await fixture.whenStable();
  };

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', NoResizeObserver);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(drawNothing as never);
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // The library throws for a type whose parts are not registered.
  it.each(['bar', 'doughnut'] as const)('draws a %s chart with the data', async (type) => {
    await create(type);

    expect((chart().config as { type: ChartType }).type).toBe(type);
    expect(chart().data.labels).toEqual(['January']);
    expect(chart().data.datasets[0].data).toEqual([10]);
    expect(chart().legend).toBeDefined();
    expect(chart().tooltip).toBeDefined();
  });

  it('describes the chart on the canvas, as an image', async () => {
    await create('bar');
    expect(canvas().getAttribute('role')).toBe('img');
    expect(canvas().getAttribute('aria-label')).toBe('Expenses by category');

    await set('description', 'Income and expenses');

    expect(canvas().getAttribute('aria-label')).toBe('Income and expenses');
  });

  it('updates the same chart when the data changes', async () => {
    await create('bar');
    const first = chart();
    const update = vi.spyOn(first, 'update');

    await set('data', february);

    expect(chart()).toBe(first);
    expect(update).toHaveBeenCalled();
    expect(first.data.labels).toEqual(['February']);
  });

  it('applies new options', async () => {
    await create('bar');

    await set('options', { ...still, indexAxis: 'y' });

    expect(chart().options.indexAxis).toBe('y');
  });

  it('draws another chart when the type changes', async () => {
    await create('bar');
    const destroy = vi.spyOn(chart(), 'destroy');

    await set('type', 'doughnut');

    expect(destroy).toHaveBeenCalled();
    expect((chart().config as { type: ChartType }).type).toBe('doughnut');
  });

  it('does not write into the options it receives', async () => {
    const options: ChartOptions = { animation: false };

    await create('bar', options);

    expect(options).toEqual({ animation: false });
  });

  it('destroys the chart when it leaves the screen', async () => {
    await create('doughnut');
    const element = canvas();
    const destroy = vi.spyOn(chart(), 'destroy');

    fixture.destroy();

    expect(destroy).toHaveBeenCalled();
    expect(Chart.getChart(element)).toBeUndefined();
    expect(Object.keys(Chart.instances)).toEqual([]);
  });
});
