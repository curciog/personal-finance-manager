import { MediaMatcher } from '@angular/cdk/layout';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chart as FakeChart } from './chart-js.fake';
import { ChartComponent, ChartData, ChartOptions } from './chart.component';

vi.mock('chart.js', () => import('./chart-js.fake'));

describe('ChartComponent', () => {
  let fixture: ComponentFixture<ChartComponent>;

  const january: ChartData = { labels: ['January'], datasets: [{ data: [10] }] };
  const february: ChartData = { labels: ['February'], datasets: [{ data: [20] }] };

  const canvas = (): HTMLCanvasElement => fixture.nativeElement.querySelector('canvas');
  // The one on screen: there must be exactly one.
  const chart = (): FakeChart => {
    expect(FakeChart.shown.length).toBe(1);
    return FakeChart.shown[0];
  };
  const set = async (name: string, value: unknown): Promise<void> => {
    fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  };
  const create = async (options: ChartOptions = {}): Promise<void> => {
    fixture = TestBed.createComponent(ChartComponent);
    fixture.componentRef.setInput('data', january);
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('description', 'Expenses by category');
    await fixture.whenStable();
  };

  beforeEach(() => {
    FakeChart.made.length = 0;
  });

  it('registers the parts of a bar chart, and no others', () => {
    expect([...FakeChart.registered].sort()).toEqual([
      'bar',
      'barController',
      'category',
      'legend',
      'linear',
      'tooltip',
    ]);
  });

  it('gives a bar chart its data and canvas', async () => {
    await create();

    expect(chart().type).toBe('bar');
    expect(chart().data).toEqual(january);
    expect(chart().canvas).toBe(canvas());
  });

  // Without it the library formats the numbers of the axis in the language of the browser.
  it.each(['en-US', 'pt-BR'])('gives the library the language of the app, %s', async (locale) => {
    TestBed.overrideProvider(LOCALE_ID, { useValue: locale });
    await create();
    expect(chart().options.locale).toBe(locale);

    await set('options', { indexAxis: 'y' });

    expect(chart().options.locale).toBe(locale);
  });

  // A canvas does not take the font of the page by itself.
  it('writes in the font of the app', async () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = 'canvas { font-family: Inter }';

    await create();

    expect(chart().options.font).toEqual({ family: 'Inter' });
    style.remove();
  });

  it('describes the chart on the canvas, as an image', async () => {
    await create();
    expect(canvas().getAttribute('role')).toBe('img');
    expect(canvas().getAttribute('aria-label')).toBe('Expenses by category');

    await set('description', 'Income and expenses');

    expect(canvas().getAttribute('aria-label')).toBe('Income and expenses');
  });

  it('updates the same chart when the data changes', async () => {
    await create();
    const first = chart();

    await set('data', february);

    expect(chart()).toBe(first);
    expect(first.data).toEqual(february);
    expect(first.updates).toBe(1);
  });

  it('applies new options', async () => {
    await create();

    await set('options', { indexAxis: 'y' });

    expect(chart().options).toMatchObject({ indexAxis: 'y' });
  });

  it('does not write into the options it receives', async () => {
    const options: ChartOptions = { animation: false };

    await create(options);

    expect(options).toEqual({ animation: false });
  });

  it('does not move for who asks for less motion', async () => {
    const matchMedia = (query: string) => ({ matches: query.includes('reduced-motion') });
    TestBed.overrideProvider(MediaMatcher, { useValue: { matchMedia } });

    await create();

    expect(chart().options.animation).toBe(false);
  });

  it('destroys the chart when it leaves the screen', async () => {
    await create();
    const drawn = chart();

    fixture.destroy();

    expect(drawn.destroyed).toBe(true);
  });
});
